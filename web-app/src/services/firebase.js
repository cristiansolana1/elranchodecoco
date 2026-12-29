// Servicio de Firebase con modo demo local cuando no hay configuración.
import { initializeApp } from "firebase/app";
import {
  getAuth,
  signOut,
  GoogleAuthProvider,
  signInWithPopup,
  onAuthStateChanged as fbOnAuthStateChanged
} from "firebase/auth";
import {
  getFirestore,
  collection,
  addDoc,
  getDocs,
  getDoc,
  query,
  where,
  doc,
  setDoc,
  runTransaction,
  writeBatch
} from "firebase/firestore";

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID
};

const configuredValues = Object.values(firebaseConfig).filter(Boolean);
const isFirebaseConfigured = configuredValues.length === Object.keys(firebaseConfig).length;

if (configuredValues.length > 0 && !isFirebaseConfigured) {
  throw new Error("La configuración de Firebase está incompleta. Revisa las variables VITE_FIREBASE_* en web-app/.env.");
}

let app = null;
let authInstance = null;
let dbInstance = null;

if (isFirebaseConfigured) {
  app = initializeApp(firebaseConfig);
  authInstance = getAuth(app);
  dbInstance = getFirestore(app);
}

export const auth = authInstance;
export const db = dbInstance;

const obtenerClaveFecha = (timestamp) => {
  const date = new Date(timestamp);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
};

// --- MOCK STORAGE BACKEND (Para funcionamiento 100% offline / sin configurar Firebase) ---
const getMockBookings = () => {
  try {
    const data = localStorage.getItem("rancho_mock_bookings");
    return data ? JSON.parse(data) : [];
  } catch { return []; }
};

const saveMockBookings = (bookings) => {
  try { localStorage.setItem("rancho_mock_bookings", JSON.stringify(bookings)); } catch {}
};

const getMockBlockedDates = () => {
  try {
    const data = localStorage.getItem("rancho_mock_blocked");
    return data ? JSON.parse(data) : [];
  } catch { return []; }
};

const saveMockBlockedDates = (dates) => {
  try { localStorage.setItem("rancho_mock_blocked", JSON.stringify(dates)); } catch {}
};

// Usuario mock en memoria/localStorage
let mockCurrentUser = null;
try {
  const savedUser = localStorage.getItem("rancho_mock_user");
  if (savedUser) mockCurrentUser = JSON.parse(savedUser);
} catch {}

export const iniciarSesionConGoogle = async () => {
  if (auth) {
    const provider = new GoogleAuthProvider();
    return await signInWithPopup(auth, provider);
  }
  // Mock Google login with prompt for custom email
  let email = "cliente@gmail.com";
  try {
    const inputEmail = window.prompt("Modo Demo (Sin Firebase configurado): Ingresa tu correo electrónico:", localStorage.getItem("rancho_mock_email") || "cliente@gmail.com");
    if (inputEmail && inputEmail.trim()) {
      email = inputEmail.trim();
      localStorage.setItem("rancho_mock_email", email);
    }
  } catch {}

  const uid = "mock-" + email.replace(/[^a-zA-Z0-9]/g, "_");
  mockCurrentUser = { uid, email, displayName: email.split("@")[0] };
  localStorage.setItem("rancho_mock_user", JSON.stringify(mockCurrentUser));
  return { user: mockCurrentUser };
};

export const cerrarSesion = async () => {
  if (auth) {
    return await signOut(auth);
  }
  mockCurrentUser = null;
  localStorage.removeItem("rancho_mock_user");
};

export const obtenerUsuarioActual = () => {
  if (auth) return auth.currentUser;
  return mockCurrentUser;
};

// Sobrescribir onAuthStateChanged para soportar modo mock si auth es null
export const onAuthStateChangedCustom = (authObj, callback) => {
  if (authObj) {
    return fbOnAuthStateChanged(authObj, callback);
  }
  // En modo mock, llamamos inmediatamente con el usuario guardado
  callback(mockCurrentUser);
  return () => {};
};

export const crearReserva = async (booking) => {
  if (db) {
    const bookingRef = doc(collection(db, "bookings"));
    const dateKey = booking.dateKey || obtenerClaveFecha(booking.startDate);
    const availabilityRef = doc(db, "blockedDates", dateKey);
    await runTransaction(db, async (transaction) => {
      const availability = await transaction.get(availabilityRef);
      if (availability.exists()) {
        throw new Error("La fecha ya está ocupada o bloqueada.");
      }
      transaction.set(bookingRef, { ...booking, dateKey });
      // Publish only the date lock; keep customer details inside the protected booking.
      transaction.set(availabilityRef, {
        date: dateKey,
        reason: "Reserva confirmada",
        bookingId: bookingRef.id,
        createdAt: Date.now()
      });
    });
    return bookingRef.id;
  }

  const dateKey = booking.dateKey || obtenerClaveFecha(booking.startDate);
  const blocked = getMockBlockedDates();
  if (blocked.some((item) => item.date === dateKey || item.id === dateKey)) {
    throw new Error("La fecha ya está ocupada o bloqueada.");
  }
  const bookings = getMockBookings();
  const newBooking = { id: "booking-" + Date.now(), ...booking, dateKey };
  bookings.push(newBooking);
  saveMockBookings(bookings);
  blocked.push({
    id: dateKey,
    date: dateKey,
    reason: "Reserva confirmada",
    bookingId: newBooking.id
  });
  saveMockBlockedDates(blocked);
  return newBooking.id;
};

const normalizarRol = (role) =>
  String(role || "").trim().toLowerCase() === "admin" ? "admin" : "client";

export const normalizarPerfilesYObtenerClientes = async () => {
  if (db) {
    const snapshot = await getDocs(collection(db, "users"));
    const profiles = snapshot.docs.map(userDoc => ({
      id: userDoc.id,
      ref: userDoc.ref,
      data: userDoc.data()
    }));
    const profilesToNormalize = profiles.filter((profile) =>
      profile.data.role !== normalizarRol(profile.data.role)
    );

    // Keep batches below Firestore's 500-write limit when repairing legacy profiles.
    for (let offset = 0; offset < profilesToNormalize.length; offset += 450) {
      const batch = writeBatch(db);
      profilesToNormalize.slice(offset, offset + 450).forEach((profile) => {
        batch.update(profile.ref, {
          role: normalizarRol(profile.data.role),
          updatedAt: Date.now()
        });
      });
      await batch.commit();
    }

    return profiles
      .filter(profile => normalizarRol(profile.data.role) === "client")
      .map(({ id, data }) => ({ ...data, id, role: "client" }))
      .sort((a, b) => `${a.lastName || ""} ${a.firstName || ""}`.localeCompare(`${b.lastName || ""} ${b.firstName || ""}`));
  }

  try {
    const profiles = JSON.parse(localStorage.getItem("rancho_mock_profiles") || "{}");
    Object.keys(profiles).forEach((userId) => {
      profiles[userId].role = normalizarRol(profiles[userId].role);
    });
    localStorage.setItem("rancho_mock_profiles", JSON.stringify(profiles));
    return Object.entries(profiles)
      .filter(([, profile]) => profile.role === "client")
      .map(([id, profile]) => ({ id, ...profile }))
      .sort((a, b) => `${a.lastName || ""} ${a.firstName || ""}`.localeCompare(`${b.lastName || ""} ${b.firstName || ""}`));
  } catch {
    return [];
  }
};

export const obtenerReservas = async (userId) => {
  if (db) {
    const bookingsRef = collection(db, "bookings");
    const q = userId ? query(bookingsRef, where("userId", "==", userId)) : bookingsRef;
    const snapshot = await getDocs(q);
    return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
  }
  const bookings = getMockBookings();
  return userId ? bookings.filter(b => b.userId === userId) : bookings;
};

export const actualizarReserva = async (bookingId, data) => {
  if (db) {
    const bookingRef = doc(db, "bookings", bookingId);
    await runTransaction(db, async (transaction) => {
      const bookingSnapshot = await transaction.get(bookingRef);
      if (!bookingSnapshot.exists()) {
        throw new Error("No se encontró la reserva.");
      }

      const booking = bookingSnapshot.data();
      const dateKey = booking.dateKey || obtenerClaveFecha(booking.startDate);
      const availabilityRef = doc(db, "blockedDates", dateKey);
      const needsAvailability = data.status === "CONFIRMADA" || data.status === "CANCELADA";
      const availabilitySnapshot = needsAvailability
        ? await transaction.get(availabilityRef)
        : null;

      if (data.status === "CONFIRMADA") {
        if (availabilitySnapshot.exists() && availabilitySnapshot.data().bookingId !== bookingId) {
          throw new Error("La fecha ya está ocupada o bloqueada.");
        }
        transaction.set(availabilityRef, {
          date: dateKey,
          reason: "Reserva confirmada",
          bookingId,
          createdAt: Date.now()
        });
      } else if (data.status === "CANCELADA"
        && availabilitySnapshot.exists()
        && availabilitySnapshot.data().bookingId === bookingId) {
        // Release only this booking's lock; manual blocks and other bookings remain untouched.
        transaction.delete(availabilityRef);
      }

      transaction.update(bookingRef, data);
    });
    return;
  }
  const bookings = getMockBookings();
  const index = bookings.findIndex(b => b.id === bookingId);
  if (index !== -1) {
    const updatedBooking = { ...bookings[index], ...data };
    const dateKey = updatedBooking.dateKey || obtenerClaveFecha(updatedBooking.startDate);
    let blocked = getMockBlockedDates();
    if (data.status === "CONFIRMADA") {
      const existing = blocked.find((item) => item.date === dateKey || item.id === dateKey);
      if (existing && existing.bookingId !== bookingId) {
        throw new Error("La fecha ya está ocupada o bloqueada.");
      }
      if (!existing) {
        blocked.push({ id: dateKey, date: dateKey, reason: "Reserva confirmada", bookingId });
      }
    } else if (data.status === "CANCELADA") {
      blocked = blocked.filter(
        (item) => item.date !== dateKey || item.bookingId !== bookingId
      );
    }
    bookings[index] = updatedBooking;
    saveMockBookings(bookings);
    saveMockBlockedDates(blocked);
  }
};

export const obtenerPagosReserva = async (bookingId) => {
  if (db) {
    const snapshot = await getDocs(collection(db, "bookings", bookingId, "payments"));
    return snapshot.docs.map(paymentDoc => ({ id: paymentDoc.id, ...paymentDoc.data() }));
  }

  try {
    const payments = JSON.parse(localStorage.getItem("rancho_mock_payments") || "{}");
    return payments[bookingId] || [];
  } catch {
    return [];
  }
};

export const registrarPagoReserva = async (bookingId, payment) => {
  if (!Number.isFinite(Number(payment.amountArs)) || Number(payment.amountArs) <= 0) {
    throw new Error("El importe del pago debe ser mayor a cero.");
  }

  const paymentData = {
    ...payment,
    amountArs: Number(payment.amountArs),
    createdAt: Date.now()
  };

  if (db) {
    const paymentRef = await addDoc(collection(db, "bookings", bookingId, "payments"), paymentData);
    return paymentRef.id;
  }

  const payments = JSON.parse(localStorage.getItem("rancho_mock_payments") || "{}");
  const bookingPayments = payments[bookingId] || [];
  const id = `payment-${Date.now()}`;
  payments[bookingId] = [...bookingPayments, { id, ...paymentData }];
  localStorage.setItem("rancho_mock_payments", JSON.stringify(payments));
  return id;
};

export const bloquearFecha = async (dateId, reason) => {
  if (db) {
    const blockedRef = doc(db, "blockedDates", dateId);
    await runTransaction(db, async (transaction) => {
      const current = await transaction.get(blockedRef);
      if (current.exists() && current.data().bookingId) {
        throw new Error("Esta fecha pertenece a una reserva. Cancela la reserva para liberarla.");
      }
      transaction.set(blockedRef, { date: dateId, reason, createdAt: Date.now() });
    });
    return;
  }
  const allBlocked = getMockBlockedDates();
  const current = allBlocked.find((item) => item.date === dateId || item.id === dateId);
  if (current?.bookingId) {
    throw new Error("Esta fecha pertenece a una reserva. Cancela la reserva para liberarla.");
  }
  const blocked = allBlocked.filter(b => b.date !== dateId);
  blocked.push({ id: dateId, date: dateId, reason });
  saveMockBlockedDates(blocked);
};

export const liberarFecha = async (dateId) => {
  if (db) {
    const blockedRef = doc(db, "blockedDates", dateId);
    await runTransaction(db, async (transaction) => {
      const current = await transaction.get(blockedRef);
      if (current.exists() && current.data().bookingId) {
        throw new Error("Cancela la reserva asociada desde el listado para conservar su historial.");
      }
      transaction.delete(blockedRef);
    });
    return;
  }
  const allBlocked = getMockBlockedDates();
  const current = allBlocked.find((item) => item.date === dateId || item.id === dateId);
  if (current?.bookingId) {
    throw new Error("Cancela la reserva asociada desde el listado para conservar su historial.");
  }
  const blocked = allBlocked.filter(b => b.date !== dateId && b.id !== dateId);
  saveMockBlockedDates(blocked);
};

export const obtenerFechasBloqueadas = async () => {
  if (db) {
    const snapshot = await getDocs(collection(db, "blockedDates"));
    return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
  }
  return getMockBlockedDates();
};

export const obtenerNumeroWhatsApp = async () => {
  if (db) {
    const snapshot = await getDoc(doc(db, "propertyConfig", "contact"));
    if (!snapshot.exists()) return null;
    const number = snapshot.data().whatsappNumber;
    return typeof number === "string" && /^\d{8,15}$/.test(number) ? number : null;
  }
  return localStorage.getItem("rancho_mock_whatsapp");
};

export const guardarNumeroWhatsApp = async (whatsappNumber) => {
  if (db) {
    await setDoc(doc(db, "propertyConfig", "contact"), {
      whatsappNumber,
      updatedAt: new Date().getTime()
    }, { merge: true });
    return;
  }
  localStorage.setItem("rancho_mock_whatsapp", whatsappNumber);
};

export const obtenerLinkCalendario = async () => {
  if (db) {
    const snapshot = await getDoc(doc(db, "propertyConfig", "contact"));
    if (!snapshot.exists()) return null;
    const calendarUrl = snapshot.data().calendarUrl;
    return typeof calendarUrl === "string" && calendarUrl.trim() ? calendarUrl.trim() : null;
  }
  return localStorage.getItem("rancho_mock_calendar_url");
};

export const guardarLinkCalendario = async (calendarUrl) => {
  if (db) {
    await setDoc(doc(db, "propertyConfig", "contact"), {
      calendarUrl,
      updatedAt: new Date().getTime()
    }, { merge: true });
    return;
  }
  localStorage.setItem("rancho_mock_calendar_url", calendarUrl);
};

export const obtenerConfigDolar = async () => {
  if (db) {
    const snapshot = await getDoc(doc(db, "propertyConfig", "dollar"));
    if (!snapshot.exists()) return null;
    return snapshot.data();
  }
  try {
    const data = localStorage.getItem("rancho_mock_dollar_config");
    return data ? JSON.parse(data) : null;
  } catch { return null; }
};

export const guardarConfigDolar = async (dollarConfig) => {
  if (db) {
    await setDoc(doc(db, "propertyConfig", "dollar"), {
      ...dollarConfig,
      updatedAt: new Date().getTime()
    }, { merge: true });
    return;
  }
  localStorage.setItem("rancho_mock_dollar_config", JSON.stringify({
    ...dollarConfig,
    updatedAt: new Date().getTime()
  }));
};

export const obtenerConfiguracionNegocio = async () => {
  if (db) {
    const snapshot = await getDoc(doc(db, "propertyConfig", "pricing"));
    if (!snapshot.exists()) return null;
    return snapshot.data();
  }
  try {
    const data = localStorage.getItem("rancho_mock_pricing_config");
    return data ? JSON.parse(data) : null;
  } catch { return null; }
};

export const guardarConfiguracionNegocio = async (pricingConfig) => {
  if (db) {
    await setDoc(doc(db, "propertyConfig", "pricing"), {
      ...pricingConfig,
      updatedAt: new Date().getTime()
    }, { merge: true });
    return;
  }
  localStorage.setItem("rancho_mock_pricing_config", JSON.stringify({
    ...pricingConfig,
    updatedAt: new Date().getTime()
  }));
};

export const guardarPerfilUsuario = async (userId, profileData) => {
  if (db) {
    const profileRef = doc(db, "users", userId);
    const profileSnapshot = await getDoc(profileRef);
    const role = profileSnapshot.exists() ? profileSnapshot.data().role : null;
    await setDoc(profileRef, {
      ...profileData,
      role: role || "client",
      updatedAt: new Date().getTime()
    }, { merge: true });
    return;
  }
  try {
    const profiles = JSON.parse(localStorage.getItem("rancho_mock_profiles") || "{}");
    profiles[userId] = {
      ...profiles[userId],
      ...profileData,
      role: profiles[userId]?.role || "client",
      updatedAt: new Date().getTime()
    };
    localStorage.setItem("rancho_mock_profiles", JSON.stringify(profiles));
  } catch {}
};

export const obtenerPerfilUsuario = async (userId) => {
  if (db) {
    const docSnap = await getDoc(doc(db, "users", userId));
    return docSnap.exists() ? docSnap.data() : null;
  }
  try {
    const profiles = JSON.parse(localStorage.getItem("rancho_mock_profiles") || "{}");
    return profiles[userId] || null;
  } catch {
    return null;
  }
};

export const registrarConsultaWhatsApp = async (dateKey) => {
  if (db) {
    try {
      const ref = doc(db, "inquiries", dateKey);
      const snap = await getDoc(ref);
      const currentCount = snap.exists() ? (snap.data().count || 0) : 0;
      await setDoc(ref, {
        date: dateKey,
        count: currentCount + 1
      }, { merge: true });
    } catch (err) {
      console.error("Error registrando consulta de WhatsApp:", err);
    }
    return;
  }
  try {
    const inquiries = JSON.parse(localStorage.getItem("rancho_mock_inquiries") || "{}");
    inquiries[dateKey] = {
      date: dateKey,
      count: (inquiries[dateKey]?.count || 0) + 1
    };
    localStorage.setItem("rancho_mock_inquiries", JSON.stringify(inquiries));
  } catch {}
};


