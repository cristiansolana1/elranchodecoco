// Servicio para crear enlaces externos hacia Google Calendar.
// La aplicación no lee ni sincroniza eventos desde Google Calendar.
export const GOOGLE_CALENDAR_ID = "hm0nbrpkr03tjhhhgg3ht2epb8@group.calendar.google.com";

const esIdCalendarioValido = (value) =>
  typeof value === "string" && /^[^@\s/?#]+@[^@\s/?#]+$/.test(value);

export function extraerIdCalendario(calendarLink) {
  if (typeof calendarLink !== "string" || !calendarLink.trim()) {
    throw new Error("Ingresa una URL o ID de Google Calendar válido.");
  }

  const value = calendarLink.trim();
  if (!value.includes("://")) {
    if (esIdCalendarioValido(value)) return value;
    throw new Error("Ingresa una URL o ID de Google Calendar válido.");
  }

  let url;
  try {
    url = new URL(value);
  } catch {
    throw new Error("Ingresa una URL o ID de Google Calendar válido.");
  }

  if (url.protocol !== "https:" || url.hostname !== "calendar.google.com") {
    throw new Error("La URL debe pertenecer a calendar.google.com.");
  }

  const idFromQuery = url.searchParams.get("src");
  if (esIdCalendarioValido(idFromQuery)) return idFromQuery;

  const icalPath = url.pathname.match(/\/calendar\/ical\/([^/]+)\/public\/basic\.ics$/i);
  if (icalPath) {
    const idFromPath = decodeURIComponent(icalPath[1]);
    if (esIdCalendarioValido(idFromPath)) return idFromPath;
  }

  const cid = url.searchParams.get("cid");
  if (cid && typeof atob === "function") {
    try {
      const base64 = cid.replace(/-/g, "+").replace(/_/g, "/");
      const decoded = atob(base64 + "=".repeat((4 - base64.length % 4) % 4));
      if (esIdCalendarioValido(decoded)) return decoded;
    } catch {
      // Continúa con el mensaje de URL inválida.
    }
  }

  throw new Error("La URL no contiene un ID de calendario de Google válido.");
}

export function generarEnlaceGoogleCalendar({
  title,
  startDate,
  endDate,
  details,
  location = "El Rancho de Coco",
  calendarId = GOOGLE_CALENDAR_ID
}) {
  const startISO = new Date(startDate).toISOString().replace(/-|:|\.\d\d\d/g, "");
  const endISO = new Date(endDate).toISOString().replace(/-|:|\.\d\d\d/g, "");

  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: title,
    dates: `${startISO}/${endISO}`,
    details: details || "",
    location: location,
    ctz: "America/Argentina/Buenos_Aires",
    src: calendarId
  });

  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

const formatARS = (amount) =>
  new Intl.NumberFormat("es-AR", {
    style: "currency",
    currency: "ARS",
    maximumFractionDigits: 0
  }).format(Number(amount) || 0);

export function formatHoraReserva(timestamp) {
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return "Horario no disponible";
  return new Intl.DateTimeFormat("es-AR", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "America/Argentina/Buenos_Aires"
  }).format(date);
}

export function crearDetallesReservaGoogle(reserva) {
  const persona = reserva.clientName || reserva.userEmail || reserva.userId || "Cliente";
  const telefono = reserva.clientWhatsapp || "No informado";
  const inicio = formatHoraReserva(reserva.startDate);
  const fin = formatHoraReserva(reserva.endDate);
  const montoTotal = Number(reserva.totalArs || 0);
  const pagado = Number(reserva.paidArs || 0);
  const saldo = Math.max(0, montoTotal - pagado);

  return {
    title: `Reserva Rancho de Coco - ${persona}`,
    details: [
      "Reserva confirmada",
      `Persona que alquila: ${persona}`,
      `Número de teléfono: ${telefono}`,
      `Hora de inicio: ${inicio} hs`,
      `Hora de fin: ${fin} hs`,
      `Monto total: ${formatARS(montoTotal)}`,
      `Saldo pendiente: ${formatARS(saldo)}`,
      `Notas: ${reserva.notes || "Ninguna"}`
    ].join("\n")
  };
}
