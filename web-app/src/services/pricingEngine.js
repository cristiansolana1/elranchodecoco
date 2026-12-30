// Motor de Precios Dinámico para Salón de Eventos El Rancho de Coco
// Basado en la especificación oficial (reglas_y_matriz_de_precios_el_rancho_de_coco.md)

export const CONFIG_BASE = {
  baseRentUsd: 200,
  cleaningFeeUsd: 20,
  bnaDollarRate: 1630, // Dólar BNA Oficial de referencia
  roundingTotalArs: 5000,
  roundingExtraHrArs: 1000,
  depositRegularArs: 50000,
  depositFiestasArs: 100000,
  minRentFloorUsd: 100, // Límite mínimo de alquiler ($100 USD + $20 USD limpieza = $120 USD)
  whatsappNumber: "5493886000000" // Número de contacto oficial para reservas
};

// Mapa de Feriados Nacionales (formato MM-DD)
const FERIADOS_NACIONALES = [
  "01-01", // Año Nuevo
  "02-08", "02-09", // Carnaval (referencia 2027)
  "03-24", "03-25", "03-26", // Memoria / Semana Santa
  "04-02", // Malvinas
  "05-01", // Día del Trabajo
  "05-25", // Revolución de Mayo
  "06-17", "06-20", // Güemes / Belgrano
  "07-09", // Independencia
  "08-16", // San Martín
  "10-11", // Diversidad Cultural
  "11-22", // Soberanía Nacional
  "12-08", // Inmaculada Concepción
  "12-24", "12-25", "12-31" // Fiestas
];

/**
 * Formatea un número como moneda en Pesos Argentinos (ej: $520.000)
 */
export function formatARS(amount) {
  if (isNaN(amount) || amount === null) return "$0";
  return new Intl.NumberFormat("es-AR", {
    style: "currency",
    currency: "ARS",
    maximumFractionDigits: 0
  }).format(amount);
}

/**
 * Calcula el presupuesto dinámico completo para una fecha dada
 */
export function calcularPresupuesto(fechaInput, options = {}) {
  const {
    bnaRate = CONFIG_BASE.bnaDollarRate,
    baseRentUsd = CONFIG_BASE.baseRentUsd,
    cleaningFeeUsd = CONFIG_BASE.cleaningFeeUsd,
    depositRegularArs = CONFIG_BASE.depositRegularArs,
    depositFiestasArs = CONFIG_BASE.depositFiestasArs,
    minRentFloorUsd = CONFIG_BASE.minRentFloorUsd,
    inquiriesCount = 0,
    hasInquiriesLessThan7Days = false,
    todayOverride = null
  } = options;

  let fecha;
  if (typeof fechaInput === "string" && /^\d{4}-\d{2}-\d{2}$/.test(fechaInput)) {
    const [year, month, day] = fechaInput.split("-").map(Number);
    fecha = new Date(year, month - 1, day);
  } else {
    fecha = new Date(fechaInput);
  }
  if (isNaN(fecha.getTime())) return null;

  const mes = fecha.getMonth() + 1; // 1 to 12
  const diaMes = fecha.getDate();
  const diaSemana = fecha.getDay(); // 0=Dom, 1=Lun, ..., 6=Sáb
  const esFinde = diaSemana === 0 || diaSemana === 5 || diaSemana === 6; // Vie, Sáb, Dom

  const mmdd = `${mes.toString().padStart(2, '0')}-${diaMes.toString().padStart(2, '0')}`;
  const esFeriado = FERIADOS_NACIONALES.includes(mmdd);

  // 1. Identificar Categoría de Temporada
  let seasonFactor = 1.0;
  let categoriaNombre = "Temporada Media";
  let esFiestaEspecial = false;
  let permiteHoraExtra = true;
  let depositArs = depositRegularArs;

  if (mmdd === "12-25" || mmdd === "01-01") {
    // Súper Pico Fiestas
    seasonFactor = 2.0; // +100%
    categoriaNombre = "Súper Pico Fiestas";
    esFiestaEspecial = true;
    permiteHoraExtra = false;
    depositArs = depositFiestasArs;
  } else if (mmdd === "12-24" || mmdd === "12-31") {
    // Súper Pico Vísperas
    seasonFactor = 1.75; // +75%
    categoriaNombre = "Súper Pico Vísperas";
    esFiestaEspecial = true;
    permiteHoraExtra = false;
    depositArs = depositFiestasArs;
  } else if (mes === 12 || mes === 1 || mes === 2) {
    // Verano
    if (esFinde || esFeriado) {
      seasonFactor = 1.5; // +50%
      categoriaNombre = "Pico Verano (Fin de Semana / Feriado)";
    } else {
      seasonFactor = 1.15; // +15%
      categoriaNombre = "Verano (Entre Semana)";
    }
  } else if (mes >= 6 && mes <= 8) {
    // Invierno
    if (esFinde || esFeriado) {
      seasonFactor = 0.75; // -25%
      categoriaNombre = "Invierno (Fin de Semana / Feriado)";
    } else {
      seasonFactor = 0.65; // -35%
      categoriaNombre = "Invierno (Entre Semana)";
    }
  } else {
    // Temporada Media (Mar-May, Sep-Nov)
    seasonFactor = 1.0; // 0%
    categoriaNombre = "Temporada Media";
  }

  // 2. Calcular Factor de Anticipación (Lead Time) e Incremento por Consultas (+1% cada 2 consultas)
  let leadTimeFactor = 1.0;
  let validityHours = 48;

  const countNumerico = Number(inquiriesCount) || 0;
  const inquiryIncreasePercent = Math.floor(Math.max(0, countNumerico) / 2) * 1;
  const inquiryFactor = 1.0 + (inquiryIncreasePercent / 100);

  if (!esFiestaEspecial) {
    let hoy;
    if (todayOverride) {
      if (typeof todayOverride === "string" && /^\d{4}-\d{2}-\d{2}$/.test(todayOverride)) {
        const [y, m, d] = todayOverride.split("-").map(Number);
        hoy = new Date(y, m - 1, d);
      } else {
        hoy = new Date(todayOverride);
      }
    } else {
      hoy = new Date();
    }
    hoy.setHours(0,0,0,0);
    const fechaEvento = new Date(fecha);
    fechaEvento.setHours(0,0,0,0);

    const diffTime = fechaEvento.getTime() - hoy.getTime();
    const daysInAdvance = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

    if (daysInAdvance > 45) {
      leadTimeFactor = 0.90; // -10% por reserva anticipada
    } else if (daysInAdvance < 7) {
      validityHours = 24;
      if (esFinde || esFeriado) {
        leadTimeFactor = 0.90; // -10% último minuto finde
      } else {
        leadTimeFactor = 0.85; // -15% último minuto semana
      }
    }
  } else {
    validityHours = 24;
  }

  // 3. Aplicar Fórmula de Alquiler en USD y Tope Mínimo (-50%)
  const rawRentUsd = baseRentUsd * seasonFactor * leadTimeFactor * inquiryFactor;
  const rentUsd = Math.max(rawRentUsd, minRentFloorUsd);
  const totalUsd = rentUsd + cleaningFeeUsd;

  // 4. Conversión a ARS y Redondeo MROUND(total, 5000)
  const rawTotalArs = totalUsd * bnaRate;
  const totalArs = Math.floor(rawTotalArs / CONFIG_BASE.roundingTotalArs + 0.5) * CONFIG_BASE.roundingTotalArs;
  const balanceArs = Math.max(0, totalArs - depositArs);

  // 5. Hora Extra Opcional (20% del valor hora, redondeado a $1.000)
  let extraHourArs = 0;
  if (permiteHoraExtra) {
    const hourlyRentUsd = rentUsd / 6;
    const rawExtraHrArs = (hourlyRentUsd * 0.20) * bnaRate;
    extraHourArs = Math.floor(rawExtraHrArs / CONFIG_BASE.roundingExtraHrArs + 0.5) * CONFIG_BASE.roundingExtraHrArs;
  }

  // Formato ISO de la fecha
  const fechaIso = `${fecha.getFullYear()}-${(fecha.getMonth() + 1).toString().padStart(2, '0')}-${fecha.getDate().toString().padStart(2, '0')}`;
  const fechaLegible = fecha.toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

  return {
    fechaIso,
    fechaLegible,
    categoriaNombre,
    bnaRate,
    inquiriesCount: countNumerico,
    inquiryIncreasePercent,
    inquiryFactor,
    timeSlot: "09:00 a 21:00 hs (Bloque de 6 hs diurno)",
    totalArs,
    totalArsFormatted: formatARS(totalArs),
    depositArs,
    depositArsFormatted: formatARS(depositArs),
    balanceArs,
    balanceArsFormatted: formatARS(balanceArs),
    extraHourArs,
    extraHourArsFormatted: formatARS(extraHourArs),
    permiteHoraExtra,
    validityHours,
    includes: [
      "Uso exclusivo del predio diurno",
      "Pileta habilitada",
      "Parrillas y quincho",
      "Parlante con Bluetooth",
      "Wi-Fi de alta velocidad",
      "Baños independientes (Damas/Caballeros)",
      "Servicio de limpieza previo y posterior"
    ],
    restrictions: [
      "Prohibido el ingreso de envases o vajilla de vidrio en la zona de pileta",
      "No incluye vajilla",
      "Alquiler únicamente en horario diurno (09:00 a 21:00 hs)"
    ]
  };
}

/**
 * Genera el enlace directo a WhatsApp con el mensaje pre-completado y limpio (sin mostrar porcentajes ni fórmulas)
 */
export function generarEnlaceWhatsApp(
  presupuesto,
  clienteNotes = "",
  whatsappNumber = CONFIG_BASE.whatsappNumber,
  timeOptions = {}
) {
  if (!presupuesto) return "#";

  const {
    startTime = "09:00",
    endTime = "15:00",
    extraHours = 0
  } = timeOptions;

  const extraHoursTotalArs = extraHours * (presupuesto.extraHourArs || 0);
  const totalConExtraArs = presupuesto.totalArs + extraHoursTotalArs;
  const saldoConExtraArs = Math.max(0, totalConExtraArs - presupuesto.depositArs);
  const durationHours = 6 + extraHours;

  const textLines = [
    `🌴 *Consulta de Reserva — El Rancho de Coco*`,
    ``,
    `📅 *Fecha solicitada:* ${presupuesto.fechaLegible}`,
    `⏰ *Horario solicitado:* ${startTime} a ${endTime} hs (${durationHours} hs total${extraHours > 0 ? ` · ${extraHours} hr${extraHours > 1 ? "s" : ""} extra` : ""})`,
    ``,
    `💵 *Alquiler Estancia (6 hs):* ${presupuesto.totalArsFormatted}`,
    extraHours > 0 ? `⏱️ *Horas extras (${extraHours} hr${extraHours > 1 ? "s" : ""}):* ${formatARS(extraHoursTotalArs)}` : null,
    extraHours > 0 ? `💰 *Presupuesto Total Estimado:* ${formatARS(totalConExtraArs)}` : null,
    `🔒 *Seña / Depósito de garantía:* ${presupuesto.depositArsFormatted}`,
    `💳 *Saldo a abonar en el predio:* ${formatARS(saldoConExtraArs)}`,
    ``,
    `⏳ *Validez del presupuesto:* ${presupuesto.validityHours} horas`,
    clienteNotes ? `📝 *Comentarios:* ${clienteNotes}` : null,
    ``,
    `¡Hola! Quisiera confirmar la disponibilidad para realizar la reserva en el horario de ${startTime} a ${endTime} hs.`
  ].filter(line => line !== null && line !== undefined && line !== false);

  const fullText = textLines.join("\n");
  const destination = String(whatsappNumber).replace(/\D/g, "") || CONFIG_BASE.whatsappNumber;
  return `https://wa.me/${destination}?text=${encodeURIComponent(fullText)}`;
}
