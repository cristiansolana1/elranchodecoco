// scripts/cron-update-dollar.js
// Script ejecutable por GitHub Actions / Cron los martes para actualizar la cotización del dólar en Firestore.

async function runDollarCron() {
  console.log("🕒 [CRON] Iniciando actualización de dólar desde DolarAPI...");

  try {
    const res = await fetch("https://dolarapi.com/v1/dolares");
    if (!res.ok) {
      throw new Error(`Error en DolarAPI: status ${res.status} ${res.statusText}`);
    }

    const data = await res.json();
    const oficial = data.find(d => d.casa === "oficial")?.venta || 0;
    const blue = data.find(d => d.casa === "blue")?.venta || 0;

    const valoresValidos = [oficial, blue].filter(v => v > 0);
    const promedio = valoresValidos.length > 0
      ? Number((valoresValidos.reduce((acc, v) => acc + v, 0) / valoresValidos.length).toFixed(2))
      : 0;

    const fechaFormateada = new Date().toLocaleString("es-AR", {
      timeZone: "America/Argentina/Jujuy",
      hour12: false
    });

    console.log(`📊 Dólar Oficial: $${oficial} ARS`);
    console.log(`📊 Dólar Blue: $${blue} ARS`);
    console.log(`📈 Promedio Calculado: $${promedio} ARS`);
    console.log(`📅 Fecha/Hora: ${fechaFormateada}`);

    if (!process.env.FIREBASE_SERVICE_ACCOUNT_KEY) {
      console.warn("\n⚠️ Advertencia: FIREBASE_SERVICE_ACCOUNT_KEY no está configurada.");
      console.warn("   Para actualizar Firestore en producción, configura este secreto en tu repositorio GitHub.");
      console.log("✅ Simulación en modo dry-run completada con éxito.\n");
      return;
    }

    const { initializeApp, cert, getApps } = await import("firebase-admin/app");
    const { getFirestore } = await import("firebase-admin/firestore");

    const serviceAccount = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_KEY);
    if (!getApps().length) {
      initializeApp({ credential: cert(serviceAccount) });
    }
    const db = getFirestore();

    await db.doc("propertyConfig/dollar").set({
      tasaOficial: oficial,
      tasaBlue: blue,
      promedioCalculado: promedio,
      ultimaActualizacion: fechaFormateada,
      updatedAt: Date.now(),
      actualizadoPor: "Cron Automático (GitHub Actions - Martes)"
    }, { merge: true });

    console.log("✅ ¡Firestore actualizado correctamente en propertyConfig/dollar!");

  } catch (error) {
    console.error("❌ Error durante la ejecución del cron:", error);
    process.exit(1);
  }
}

runDollarCron();
