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
  getDocs,
  getDoc,
  query,
  where,
  orderBy,
  startAfter,
  startAt,
  endAt,
  limit,
  doc,
  setDoc,
  writeBatch,
  runTransaction,
  increment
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

const PROPERTY_CONFIG_CACHE_MS = 7 * 24 * 60 * 60 * 1000; // Caché semanal (7 días / 168hs)
const propertyConfigCache = new Map();
const profileRequests = new Map();
const CLIENT_SEARCH_INDEX_VERSION = 1;
const CLIENT_SEARCH_CACHE_MS = 30 * 1000;
const CLIENT_SEARCH_RESULT_LIMIT = 5;
const clientSearchCache = new Map();
let clientSearchIndexPromise = null;

const obtenerDocumentoConfig = async (configId) => {
  if (!db) return null;

  const cached = propertyConfigCache.get(configId);
  if (cached?.pending) return cached.pending;
  if (cached && cached.expiresAt > Date.now()) return cached.value;

  // Intentar leer de localStorage (caché diario persistente entre recargas)
  try {
    const localItem = localStorage.getItem(`rancho_config_cache_${configId}`);
    if (localItem) {
      const parsed = JSON.parse(localItem);
      if (parsed && parsed.expiresAt > Date.now() && parsed.value) {
        propertyConfigCache.set(configId, { value: parsed.value, expiresAt: parsed.expiresAt });
        return parsed.value;
      }
    }
  } catch {
    // Ignorar errores de almacenamiento local
  }

  const entry = { pending: null, expiresAt: 0 };
  const pending = getDoc(doc(db, "propertyConfig", configId))
    .then((snapshot) => snapshot.exists() ? snapshot.data() : null)
    .then((value) => {
      if (propertyConfigCache.get(configId) === entry) {
        const expiresAt = Date.now() + PROPERTY_CONFIG_CACHE_MS;
        propertyConfigCache.set(configId, { value, expiresAt });
        try {
          localStorage.setItem(`rancho_config_cache_${configId}`, JSON.stringify({ value, expiresAt }));
        } catch {}
      }
      return value;
    })
    .catch((error) => {
      if (propertyConfigCache.get(configId) === entry) propertyConfigCache.delete(configId);
      throw error;
    });

  entry.pending = pending;
  propertyConfigCache.set(configId, entry);
  return pending;
};

const invalidarDocumentoConfig = (configId) => {
  propertyConfigCache.delete(configId);
  try {
    localStorage.removeItem(`rancho_config_cache_${configId}`);
  } catch {}
};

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

const getMockPayments = () => {
  try {
    const payments = JSON.parse(localStorage.getItem("rancho_mock_payments") || "{}");
    return payments && typeof payments === "object" ? payments : {};
  } catch {
    return {};
  }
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
    const dateKey = booking.dateKey || obtenerClaveFecha(booking.startDate);
    const availabilityRef = doc(db, "blockedDates", dateKey);
    const bookingRef = doc(collection(db, "bookings"));

    const bookingsOnDate = await getDocs(query(
      collection(db, "bookings"),
      where("dateKey", "==", dateKey)
    ));
    const hasOverlappingBooking = bookingsOnDate.docs.some((bookingDoc) => {
      const existing = bookingDoc.data();
      if (["CANCELADA", "FINALIZADA"].includes(String(existing.status || "").toUpperCase())) {
        return false;
      }
      return Number(existing.startDate) < Number(booking.endDate)
        && Number(existing.endDate) > Number(booking.startDate);
    });
    if (hasOverlappingBooking) {
      throw new Error("La fecha ya está ocupada o bloqueada.");
    }

    await runTransaction(db, async (transaction) => {
      const availability = await transaction.get(availabilityRef);
      if (availability.exists()) {
        throw new Error("La fecha ya está ocupada o bloqueada.");
      }

      transaction.set(bookingRef, { ...booking, dateKey, paidArs: Number(booking.paidArs || 0) });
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
  const hasOverlappingBooking = bookings.some((existing) => {
    const existingDateKey = existing.dateKey || (existing.startDate ? obtenerClaveFecha(existing.startDate) : existing.date);
    if (existingDateKey !== dateKey
      || ["CANCELADA", "FINALIZADA"].includes(String(existing.status || "").toUpperCase())) {
      return false;
    }
    return Number(existing.startDate) < Number(booking.endDate)
      && Number(existing.endDate) > Number(booking.startDate);
  });
  if (hasOverlappingBooking) {
    throw new Error("La fecha ya está ocupada o bloqueada.");
  }
  const newBooking = { id: "booking-" + Date.now(), ...booking, dateKey, paidArs: Number(booking.paidArs || 0) };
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

const normalizarTextoBusqueda = (value) => String(value || "")
  .normalize("NFD")
  .replace(/[\u0300-\u036f]/g, "")
  .trim()
  .replace(/\s+/g, " ")
  .toLowerCase();

const crearCamposBusquedaCliente = ({ firstName = "", lastName = "", whatsapp = "" }) => ({
  searchName: normalizarTextoBusqueda(`${firstName} ${lastName}`),
  searchNameReverse: normalizarTextoBusqueda(`${lastName} ${firstName}`),
  searchPhone: String(whatsapp).replace(/\D/g, "")
});

const asegurarIndiceBusquedaClientes = () => {
  if (!db) return Promise.resolve();
  if (clientSearchIndexPromise) return clientSearchIndexPromise;

  clientSearchIndexPromise = (async () => {
    const markerRef = doc(db, "propertyConfig", "clientSearchIndex");
    const marker = await getDoc(markerRef);
    if (marker.exists() && marker.data().version >= CLIENT_SEARCH_INDEX_VERSION) return;

    let lastProfile = null;
    let pageSize = 400;
    while (pageSize === 400) {
      const constraints = [
        where("role", "==", "client"),
        orderBy("role"),
        ...(lastProfile ? [startAfter(lastProfile)] : []),
        limit(400)
      ];
      const snapshot = await getDocs(query(collection(db, "users"), ...constraints));
      pageSize = snapshot.docs.length;
      if (pageSize === 0) break;

      const updates = snapshot.docs
        .filter((userDoc) => {
          const current = userDoc.data();
          return typeof current.searchName !== "string"
            || typeof current.searchNameReverse !== "string"
            || typeof current.searchPhone !== "string";
        })
        .map((userDoc) => ({
          ref: userDoc.ref,
          fields: crearCamposBusquedaCliente(userDoc.data())
        }));
      const batch = writeBatch(db);
      updates.forEach(({ ref, fields }) => batch.set(ref, fields, { merge: true }));
      if (updates.length > 0) await batch.commit();
      lastProfile = snapshot.docs[snapshot.docs.length - 1];
    }

    await setDoc(markerRef, {
      version: CLIENT_SEARCH_INDEX_VERSION,
      indexedAt: Date.now()
    });
  })().catch((error) => {
    clientSearchIndexPromise = null;
    throw error;
  });

  return clientSearchIndexPromise;
};

const compararClientes = (a, b) =>
  `${a.lastName || ""} ${a.firstName || ""}`.localeCompare(`${b.lastName || ""} ${b.firstName || ""}`);

export const buscarClientes = async (value) => {
  const rawSearch = String(value || "").trim();
  const normalizedName = normalizarTextoBusqueda(rawSearch);
  const normalizedPhone = rawSearch.replace(/\D/g, "");
  const isPhoneSearch = /^[+\d\s().-]+$/.test(rawSearch) && normalizedPhone.length >= 3;
  const searchTerm = isPhoneSearch ? normalizedPhone : normalizedName;
  if (searchTerm.length < 3) return [];

  const cacheKey = `${isPhoneSearch ? "phone" : "name"}:${searchTerm}`;
  const cached = clientSearchCache.get(cacheKey);
  if (cached && Date.now() - cached.timestamp < CLIENT_SEARCH_CACHE_MS) return cached.clients;

  if (db) {
    await asegurarIndiceBusquedaClientes();
    const searchField = isPhoneSearch ? "searchPhone" : null;
    const searchFields = searchField ? [searchField] : ["searchName", "searchNameReverse"];
    const snapshots = await Promise.all(searchFields.map((field) => getDocs(query(
      collection(db, "users"),
      where("role", "==", "client"),
      orderBy(field),
      startAt(searchTerm),
      endAt(`${searchTerm}\uf8ff`),
      limit(CLIENT_SEARCH_RESULT_LIMIT)
    ))));
    const clientsById = new Map();
    snapshots.forEach((snapshot) => snapshot.docs.forEach((userDoc) => {
      clientsById.set(userDoc.id, { ...userDoc.data(), id: userDoc.id, role: "client" });
    }));
    const clients = Array.from(clientsById.values()).sort(compararClientes);
    clientSearchCache.set(cacheKey, { clients, timestamp: Date.now() });
    if (clientSearchCache.size > 50) clientSearchCache.delete(clientSearchCache.keys().next().value);
    return clients;
  }

  const profiles = JSON.parse(localStorage.getItem("rancho_mock_profiles") || "{}");
  const clients = Object.entries(profiles)
    .filter(([, profile]) => normalizarRol(profile.role) === "client")
    .map(([id, profile]) => ({ id, ...profile, ...crearCamposBusquedaCliente(profile) }))
    .filter((profile) => isPhoneSearch
      ? profile.searchPhone.startsWith(searchTerm)
      : profile.searchName.startsWith(searchTerm) || profile.searchNameReverse.startsWith(searchTerm))
    .sort(compararClientes)
    .slice(0, CLIENT_SEARCH_RESULT_LIMIT * (isPhoneSearch ? 1 : 2));
  clientSearchCache.set(cacheKey, { clients, timestamp: Date.now() });
  if (clientSearchCache.size > 50) clientSearchCache.delete(clientSearchCache.keys().next().value);
  return clients;
};

export const obtenerPaginaReservas = async ({
  pageSize = 20,
  cursor = null,
  startDateKey = null,
  endDateKey = null,
  status = null,
  userId = null
} = {}) => {
  if (startDateKey && endDateKey && startDateKey > endDateKey) {
    throw new Error("El rango de fechas para consultar reservas no es válido.");
  }

  if (db) {
    const constraints = [];
    if (userId) constraints.push(where("userId", "==", userId));
    if (status) constraints.push(where("status", "==", status));
    if (startDateKey) constraints.push(where("dateKey", ">=", startDateKey));
    if (endDateKey) constraints.push(where("dateKey", "<=", endDateKey));
    constraints.push(orderBy("dateKey", "desc"));
    if (cursor) constraints.push(startAfter(cursor));
    constraints.push(limit(pageSize + 1));

    const snapshot = await getDocs(query(collection(db, "bookings"), ...constraints));
    const pageDocs = snapshot.docs.slice(0, pageSize);
    return {
      bookings: pageDocs.map(bookingDoc => ({ id: bookingDoc.id, ...bookingDoc.data() })),
      hasMore: snapshot.docs.length > pageSize,
      nextCursor: snapshot.docs.length > pageSize ? pageDocs[pageDocs.length - 1] : null
    };
  }

  const bookings = getMockBookings();
  const mockPayments = getMockPayments();
  const filtered = bookings
    .map((booking) => {
      const dateKey = booking.dateKey || (booking.startDate ? obtenerClaveFecha(booking.startDate) : booking.date);
      const payments = mockPayments[booking.id] || [];
      const paidArs = payments.reduce((total, payment) => {
        const amount = Number(payment.amountArs || 0);
        const signedAmount = payment.type === "DEVOLUCION_SENA" ? -amount : amount;
        return Number.isFinite(signedAmount) ? total + signedAmount : total;
      }, 0);
      return { ...booking, dateKey, paidArs: Number(booking.paidArs ?? paidArs) };
    })
    .filter((booking) =>
      (!startDateKey || booking.dateKey >= startDateKey)
      && (!endDateKey || booking.dateKey <= endDateKey)
      && (!status || String(booking.status || "PENDIENTE").toUpperCase() === status)
      && (!userId || booking.userId === userId)
    )
    .sort((a, b) => String(b.dateKey || "").localeCompare(String(a.dateKey || "")));
  const startIndex = cursor || 0;
  const page = filtered.slice(startIndex, startIndex + pageSize);
  const nextIndex = startIndex + page.length;
  return {
    bookings: page,
    hasMore: nextIndex < filtered.length,
    nextCursor: nextIndex < filtered.length ? nextIndex : null
  };
};

export const obtenerReservasUsuario = async (userId) => {
  if (!userId) return [];

  if (db) {
    const snapshot = await getDocs(query(
      collection(db, "bookings"),
      where("userId", "==", userId)
    ));
    return snapshot.docs.map(bookingDoc => ({ id: bookingDoc.id, ...bookingDoc.data() }));
  }

  const mockPayments = getMockPayments();
  return getMockBookings()
    .filter(booking => booking.userId === userId)
    .map((booking) => {
      const payments = mockPayments[booking.id] || [];
      const paidArs = payments.reduce((total, payment) => {
        const amount = Number(payment.amountArs || 0);
        const signedAmount = payment.type === "DEVOLUCION_SENA" ? -amount : amount;
        return Number.isFinite(signedAmount) ? total + signedAmount : total;
      }, 0);
      return { ...booking, paidArs: Number(booking.paidArs ?? paidArs) };
    });
};

export const obtenerReservasDelPeriodo = async (startDateKey, endDateKey, userId = null) => {
  if (!startDateKey || !endDateKey || startDateKey > endDateKey) {
    throw new Error("El rango de fechas para consultar reservas no es válido.");
  }

  if (db) {
    const constraints = [
      where("dateKey", ">=", startDateKey),
      where("dateKey", "<=", endDateKey)
    ];
    if (userId) constraints.push(where("userId", "==", userId));
    constraints.push(orderBy("dateKey"));
    const snapshot = await getDocs(query(collection(db, "bookings"), ...constraints));
    return snapshot.docs.map(bookingDoc => ({ id: bookingDoc.id, ...bookingDoc.data() }));
  }

  return getMockBookings().filter((booking) => {
    const dateKey = booking.dateKey || (booking.startDate ? obtenerClaveFecha(booking.startDate) : booking.date);
    return dateKey >= startDateKey && dateKey <= endDateKey && (!userId || booking.userId === userId);
  });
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
    type: "PAGO",
    amountArs: Number(payment.amountArs),
    createdAt: Date.now()
  };

  if (db) {
    const bookingRef = doc(db, "bookings", bookingId);
    const paymentRef = doc(collection(db, "bookings", bookingId, "payments"));
    await runTransaction(db, async (transaction) => {
      const bookingSnapshot = await transaction.get(bookingRef);
      if (!bookingSnapshot.exists()) {
        throw new Error("No se encontró la reserva.");
      }

      const booking = bookingSnapshot.data();
      const paidArs = Number(booking.paidArs || 0);
      const balanceArs = Math.max(0, Number(booking.totalArs || 0) - paidArs);
      if (paymentData.amountArs > balanceArs) {
        throw new Error(`El pago supera el saldo disponible de $${balanceArs.toLocaleString("es-AR")}.`);
      }

      const isSena = paymentData.type === "SENA" || paymentData.concept?.toLowerCase().includes("seña") || paymentData.type === "ANTICIPO";
      const senaPaidArs = Number(booking.senaPaidArs || 0);
      const newSenaPaidArs = isSena ? senaPaidArs + paymentData.amountArs : senaPaidArs;

      transaction.set(paymentRef, paymentData);
      transaction.update(bookingRef, {
        paidArs: paidArs + paymentData.amountArs,
        senaPaidArs: newSenaPaidArs
      });
    });
    return paymentRef.id;
  }

  const payments = JSON.parse(localStorage.getItem("rancho_mock_payments") || "{}");
  const bookingPayments = payments[bookingId] || [];
  const id = `payment-${Date.now()}`;
  payments[bookingId] = [...bookingPayments, { id, ...paymentData }];
  localStorage.setItem("rancho_mock_payments", JSON.stringify(payments));
  const bookings = getMockBookings();
  const bookingIndex = bookings.findIndex(booking => booking.id === bookingId);
  if (bookingIndex !== -1) {
    bookings[bookingIndex] = {
      ...bookings[bookingIndex],
      paidArs: Number(bookings[bookingIndex].paidArs || 0) + paymentData.amountArs
    };
    saveMockBookings(bookings);
  }
  return id;
};

export const registrarDevolucionSena = async (bookingId, refund) => {
  const amountArs = Number(refund.amountArs);
  if (!Number.isFinite(amountArs) || amountArs <= 0) {
    throw new Error("El importe de la devolución debe ser mayor a cero.");
  }
  if (typeof refund.sourcePaymentId !== "string" || !refund.sourcePaymentId) {
    throw new Error("Selecciona el pago de seña que se va a devolver.");
  }

  const refundData = {
    ...refund,
    type: "DEVOLUCION_SENA",
    amountArs,
    createdAt: Date.now()
  };

  if (db) {
    const bookingRef = doc(db, "bookings", bookingId);
    const paymentsRef = collection(db, "bookings", bookingId, "payments");
    const refundRef = doc(paymentsRef);
    await runTransaction(db, async (transaction) => {
      const bookingSnapshot = await transaction.get(bookingRef);
      if (!bookingSnapshot.exists()) {
        throw new Error("No se encontró la reserva.");
      }

      const originalPaymentRef = doc(paymentsRef, refundData.sourcePaymentId);
      const originalPaymentSnapshot = await transaction.get(originalPaymentRef);
      if (!originalPaymentSnapshot.exists() || originalPaymentSnapshot.data().type === "DEVOLUCION_SENA") {
        throw new Error("No se encontró el pago original de la seña.");
      }

      const originalPayment = originalPaymentSnapshot.data();
      const refundedArs = Number(originalPayment.refundedArs || 0);
      const refundableArs = Math.max(0, Number(originalPayment.amountArs || 0) - refundedArs);
      const paidArs = Number(bookingSnapshot.data().paidArs || 0);

      if (amountArs > refundableArs || amountArs > paidArs) {
        throw new Error(`La devolución no puede superar el importe disponible de ${Math.min(refundableArs, paidArs).toLocaleString("es-AR")} ARS.`);
      }

      const senaPaidArs = Number(bookingSnapshot.data().senaPaidArs || 0);

      transaction.set(refundRef, refundData);
      transaction.update(originalPaymentRef, { refundedArs: refundedArs + amountArs });
      transaction.update(bookingRef, {
        paidArs: paidArs - amountArs,
        senaPaidArs: Math.max(0, senaPaidArs - amountArs)
      });
    });
    return refundRef.id;
  }

  const payments = getMockPayments();
  const bookingPayments = payments[bookingId] || [];
  const originalPayment = bookingPayments.find((payment) => payment.id === refundData.sourcePaymentId);
  if (!originalPayment || originalPayment.type === "DEVOLUCION_SENA") {
    throw new Error("No se encontró el pago original de la seña.");
  }

  const refundedArs = Number(originalPayment.refundedArs || 0);
  const refundableArs = Math.max(0, Number(originalPayment.amountArs || 0) - refundedArs);
  const bookings = getMockBookings();
  const bookingIndex = bookings.findIndex((booking) => booking.id === bookingId);
  if (bookingIndex === -1) {
    throw new Error("No se encontró la reserva.");
  }
  const paidArs = Number(bookings[bookingIndex].paidArs || 0);

  if (amountArs > refundableArs || amountArs > paidArs) {
    throw new Error(`La devolución no puede superar el importe disponible de ${Math.min(refundableArs, paidArs).toLocaleString("es-AR")} ARS.`);
  }

  const id = `refund-${Date.now()}`;
  payments[bookingId] = [
    ...bookingPayments.map((payment) => payment.id === refundData.sourcePaymentId
      ? { ...payment, refundedArs: refundedArs + amountArs }
      : payment),
    { id, ...refundData }
  ];
  localStorage.setItem("rancho_mock_payments", JSON.stringify(payments));
  bookings[bookingIndex] = { ...bookings[bookingIndex], paidArs: paidArs - amountArs };
  saveMockBookings(bookings);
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

export const obtenerFechasBloqueadas = async (startDateKey, endDateKey) => {
  if (!startDateKey || !endDateKey || startDateKey > endDateKey) {
    throw new Error("El rango de fechas para consultar bloqueos no es válido.");
  }

  if (db) {
    const snapshot = await getDocs(query(
      collection(db, "blockedDates"),
      where("date", ">=", startDateKey),
      where("date", "<=", endDateKey),
      orderBy("date")
    ));
    return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
  }
  return getMockBlockedDates().filter((blocked) => {
    const dateKey = blocked.date || blocked.id;
    return dateKey >= startDateKey && dateKey <= endDateKey;
  });
};

export const obtenerNumeroWhatsApp = async () => {
  if (db) {
    const config = await obtenerDocumentoConfig("contact");
    const number = config?.whatsappNumber;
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
    invalidarDocumentoConfig("contact");
    return;
  }
  localStorage.setItem("rancho_mock_whatsapp", whatsappNumber);
};

export const obtenerUrlGoogleCalendar = async () => {
  if (db) {
    const config = await obtenerDocumentoConfig("contact");
    const calendarUrl = config?.calendarUrl;
    return typeof calendarUrl === "string" && calendarUrl.trim() ? calendarUrl.trim() : null;
  }
  return localStorage.getItem("rancho_mock_calendar_url");
};

export const guardarUrlGoogleCalendar = async (calendarUrl) => {
  if (db) {
    await setDoc(doc(db, "propertyConfig", "contact"), {
      calendarUrl,
      updatedAt: new Date().getTime()
    }, { merge: true });
    invalidarDocumentoConfig("contact");
    return;
  }
  localStorage.setItem("rancho_mock_calendar_url", calendarUrl);
};

export const obtenerConfigDolar = async () => {
  if (db) {
    return obtenerDocumentoConfig("dollar");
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
    invalidarDocumentoConfig("dollar");
    return;
  }
  localStorage.setItem("rancho_mock_dollar_config", JSON.stringify({
    ...dollarConfig,
    updatedAt: new Date().getTime()
  }));
};

export const obtenerConfiguracionNegocio = async () => {
  if (db) {
    return obtenerDocumentoConfig("pricing");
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
    invalidarDocumentoConfig("pricing");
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
    const mergedProfile = { ...(profileSnapshot.exists() ? profileSnapshot.data() : {}), ...profileData };
    await setDoc(profileRef, {
      ...profileData,
      ...crearCamposBusquedaCliente(mergedProfile),
      role: role || "client",
      updatedAt: new Date().getTime()
    }, { merge: true });
    clientSearchCache.clear();
    return;
  }
  const profiles = JSON.parse(localStorage.getItem("rancho_mock_profiles") || "{}");
  const mergedProfile = {
    ...profiles[userId],
    ...profileData
  };
  profiles[userId] = {
    ...mergedProfile,
    ...crearCamposBusquedaCliente(mergedProfile),
    role: profiles[userId]?.role || "client",
    updatedAt: new Date().getTime()
  };
  localStorage.setItem("rancho_mock_profiles", JSON.stringify(profiles));
  clientSearchCache.clear();
};

export const obtenerPerfilUsuario = async (userId) => {
  if (db) {
    if (profileRequests.has(userId)) return profileRequests.get(userId);

    const request = getDoc(doc(db, "users", userId))
      .then(docSnap => docSnap.exists() ? docSnap.data() : null)
      .finally(() => profileRequests.delete(userId));
    profileRequests.set(userId, request);
    return request;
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
      await setDoc(ref, {
        date: dateKey,
        count: increment(1)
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

export const obtenerConsultasFecha = async (dateKey) => {
  if (db) {
    try {
      const ref = doc(db, "inquiries", dateKey);
      const snap = await getDoc(ref);
      if (snap.exists()) {
        return Number(snap.data().count || 0);
      }
      return 0;
    } catch (err) {
      console.error("Error al obtener consultas de la fecha:", err);
      return 0;
    }
  }
  try {
    const inquiries = JSON.parse(localStorage.getItem("rancho_mock_inquiries") || "{}");
    return Number(inquiries[dateKey]?.count || 0);
  } catch {
    return 0;
  }
};

const CONSULTAS_CACHE_MS = 7 * 24 * 60 * 60 * 1000; // Caché semanal (7 días / 168hs) para consultas de demanda

export const obtenerConsultasPeriodo = async (startDateKey, endDateKey) => {
  const cacheKey = `rancho_inquiries_cache_${startDateKey}_${endDateKey}`;
  try {
    const cached = localStorage.getItem(cacheKey);
    if (cached) {
      const parsed = JSON.parse(cached);
      if (parsed && parsed.expiresAt > Date.now() && parsed.result) {
        return parsed.result;
      }
    }
  } catch {}

  if (db) {
    const q = query(
      collection(db, "inquiries"),
      where("date", ">=", startDateKey),
      where("date", "<=", endDateKey)
    );
    const querySnap = await getDocs(q);
    const result = {};
    querySnap.forEach((docSnap) => {
      const data = docSnap.data();
      if (data.date) {
        result[data.date] = Number(data.count || 0);
      }
    });
    try {
      localStorage.setItem(cacheKey, JSON.stringify({ result, expiresAt: Date.now() + CONSULTAS_CACHE_MS }));
    } catch {}
    return result;
  }
  const inquiries = JSON.parse(localStorage.getItem("rancho_mock_inquiries") || "{}");
  const result = {};
  Object.keys(inquiries).forEach((dateKey) => {
    if (dateKey >= startDateKey && dateKey <= endDateKey) {
      result[dateKey] = Number(inquiries[dateKey]?.count || 0);
    }
  });
  return result;
};


