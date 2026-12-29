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
  updateDoc,
  deleteDoc,
  setDoc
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
    const docRef = await addDoc(collection(db, "bookings"), booking);
    return docRef.id;
  }
  // Mock create booking
  const bookings = getMockBookings();
  const newBooking = { id: "booking-" + Date.now(), ...booking };
  bookings.push(newBooking);
  saveMockBookings(bookings);
  return newBooking.id;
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
    await updateDoc(doc(db, "bookings", bookingId), data);
    return;
  }
  const bookings = getMockBookings();
  const index = bookings.findIndex(b => b.id === bookingId);
  if (index !== -1) {
    bookings[index] = { ...bookings[index], ...data };
    saveMockBookings(bookings);
  }
};

export const eliminarReserva = async (bookingId) => {
  if (db) {
    await deleteDoc(doc(db, "bookings", bookingId));
    return;
  }
  const bookings = getMockBookings().filter(b => b.id !== bookingId);
  saveMockBookings(bookings);
};

export const bloquearFecha = async (dateId, reason) => {
  if (db) {
    await setDoc(doc(db, "blockedDates", dateId), { date: dateId, reason, createdAt: new Date() });
    return;
  }
  const blocked = getMockBlockedDates().filter(b => b.date !== dateId);
  blocked.push({ id: dateId, date: dateId, reason });
  saveMockBlockedDates(blocked);
};

export const liberarFecha = async (dateId) => {
  if (db) {
    await deleteDoc(doc(db, "blockedDates", dateId));
    return;
  }
  const blocked = getMockBlockedDates().filter(b => b.date !== dateId && b.id !== dateId);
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


