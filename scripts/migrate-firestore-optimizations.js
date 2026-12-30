const PAGE_SIZE = 400;

const normalizarRol = (role) =>
  String(role || "").trim().toLowerCase() === "admin" ? "admin" : "client";

const obtenerFechaClave = (value) => {
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  if (value === null || value === undefined) return null;

  const date = typeof value.toDate === "function"
    ? value.toDate()
    : new Date(value);
  if (Number.isNaN(date.getTime())) return null;

  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Argentina/Jujuy",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map(({ type, value: part }) => [type, part]));
  return `${values.year}-${values.month}-${values.day}`;
};

async function migrar() {
  if (!process.env.FIREBASE_SERVICE_ACCOUNT_KEY) {
    throw new Error("Configura FIREBASE_SERVICE_ACCOUNT_KEY con la cuenta de servicio de Firebase.");
  }

  const { initializeApp, cert, getApps } = await import("firebase-admin/app");
  const { FieldPath, getFirestore } = await import("firebase-admin/firestore");
  const serviceAccount = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_KEY);
  if (!getApps().length) initializeApp({ credential: cert(serviceAccount) });

  const db = getFirestore();
  let usersUpdated = 0;
  let bookingsUpdated = 0;

  let cursor = null;
  while (true) {
    let usersQuery = db.collection("users")
      .orderBy(FieldPath.documentId())
      .limit(PAGE_SIZE);
    if (cursor) usersQuery = usersQuery.startAfter(cursor);
    const users = await usersQuery.get();
    if (users.empty) break;

    const batch = db.batch();
    let updatesInBatch = 0;
    users.docs.forEach((userDoc) => {
      const role = normalizarRol(userDoc.data().role);
      if (userDoc.data().role !== role) {
        batch.update(userDoc.ref, { role, updatedAt: Date.now() });
        usersUpdated += 1;
        updatesInBatch += 1;
      }
    });
    if (updatesInBatch > 0) await batch.commit();
    cursor = users.docs[users.docs.length - 1];
  }

  cursor = null;
  while (true) {
    let bookingsQuery = db.collection("bookings")
      .orderBy(FieldPath.documentId())
      .limit(PAGE_SIZE);
    if (cursor) bookingsQuery = bookingsQuery.startAfter(cursor);
    const bookings = await bookingsQuery.get();
    if (bookings.empty) break;

    const batch = db.batch();
    let updatesInBatch = 0;
    for (const bookingDoc of bookings.docs) {
      const booking = bookingDoc.data();
      const updates = {};
      const dateKey = booking.dateKey || obtenerFechaClave(booking.startDate ?? booking.date);
      if (dateKey && !booking.dateKey) updates.dateKey = dateKey;

      if (typeof booking.paidArs !== "number" || !Number.isFinite(booking.paidArs)) {
        const payments = await bookingDoc.ref.collection("payments").get();
        const paidArs = payments.docs.reduce((total, paymentDoc) => {
          const amount = Number(paymentDoc.data().amountArs || 0);
          return Number.isFinite(amount) ? total + amount : total;
        }, 0);
        updates.paidArs = Math.round(paidArs * 100) / 100;
      }

      if (Object.keys(updates).length > 0) {
        batch.update(bookingDoc.ref, updates);
        updatesInBatch += 1;
        bookingsUpdated += 1;
      }
    }

    if (updatesInBatch > 0) await batch.commit();
    cursor = bookings.docs[bookings.docs.length - 1];
  }

  console.log(`Migración completa. Perfiles actualizados: ${usersUpdated}; reservas actualizadas: ${bookingsUpdated}.`);
}

migrar().catch((error) => {
  console.error("Falló la migración de Firestore:", error);
  process.exitCode = 1;
});
