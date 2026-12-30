// Google Calendar Integration Service for El Rancho de Coco
import { obtenerLinkCalendario } from "./firebase";

export const GOOGLE_CALENDAR_ID = "hm0nbrpkr03tjhhhgg3ht2epb8@group.calendar.google.com";
export const GOOGLE_CALENDAR_ENCODED = encodeURIComponent(GOOGLE_CALENDAR_ID);
export const GOOGLE_CALENDAR_LINK = `https://calendar.google.com/calendar/embed?src=${GOOGLE_CALENDAR_ENCODED}&ctz=America%2FArgentina%2FBuenos_Aires`;
const GOOGLE_CALENDAR_HOST = "calendar.google.com";

/**
 * URL iCal pública de Google Calendar
 */
export const ICAL_URL = `https://calendar.google.com/calendar/ical/${GOOGLE_CALENDAR_ENCODED}/public/basic.ics`;

const EVENTS_CACHE_KEY = "elranchodecoco_google_calendar_events";
const EVENTS_CACHE_MAX_AGE_MS = 5 * 60 * 1000;
const eventsRequests = new Map();

const esIdGoogleCalendarValido = (value) =>
  typeof value === "string" && /^[^@\s/?#]+@[^@\s/?#]+$/.test(value);

export function extraerGoogleCalendarId(calendarLink) {
  if (typeof calendarLink !== "string" || !calendarLink.trim()) {
    throw new Error("Ingresa un enlace de Google Calendar válido.");
  }

  const value = calendarLink.trim();
  if (!value.includes("://")) {
    if (esIdGoogleCalendarValido(value)) return value;
    throw new Error("Ingresa un enlace de Google Calendar válido.");
  }

  let url;
  try {
    url = new URL(value);
  } catch {
    throw new Error("Ingresa un enlace de Google Calendar válido.");
  }

  if (url.protocol !== "https:" || url.hostname !== GOOGLE_CALENDAR_HOST) {
    throw new Error("El enlace debe pertenecer a calendar.google.com.");
  }

  const icalPath = url.pathname.match(/\/calendar\/ical\/([^/]+)\/public\/basic\.ics$/i);
  let idFromLink = url.searchParams.get("src");
  if (!idFromLink && icalPath) {
    try {
      idFromLink = decodeURIComponent(icalPath[1]);
    } catch {
      throw new Error("El enlace contiene un identificador de calendario inválido.");
    }
  }
  if (esIdGoogleCalendarValido(idFromLink)) return idFromLink;

  const cid = url.searchParams.get("cid");
  if (cid && typeof atob === "function") {
    try {
      const base64 = cid.replace(/-/g, "+").replace(/_/g, "/");
      const decoded = atob(base64 + "=".repeat((4 - base64.length % 4) % 4));
      if (esIdGoogleCalendarValido(decoded)) return decoded;
    } catch {
      // El enlace no contiene un identificador cid válido.
    }
  }

  throw new Error("El enlace no contiene un identificador de calendario de Google válido.");
}

/**
 * Función para parsear texto de un feed .ics (iCal)
 * Extrae eventos con fechas inicio/fin y título
 */
export function parseICalEvents(icalData) {
  if (!icalData || typeof icalData !== "string") return [];

  const events = [];
  const unfoldedData = icalData
    .replace(/\r\n[ \t]+/g, "")
    .replace(/\n[ \t]+/g, "");
  const vevents = unfoldedData.split("BEGIN:VEVENT");

  for (let i = 1; i < vevents.length; i++) {
    const block = vevents[i].split("END:VEVENT")[0];
    if (!block) continue;

    // Extraer campos
    const dtstartMatch = block.match(/DTSTART(?:;VALUE=DATE|;TZID=[^:]+)?:([^\r\n]+)/);
    const dtendMatch = block.match(/DTEND(?:;VALUE=DATE|;TZID=[^:]+)?:([^\r\n]+)/);
    const summaryMatch = block.match(/SUMMARY:([^\r\n]+)/);
    const descriptionMatch = block.match(/DESCRIPTION:([^\r\n]+)/);
    const uidMatch = block.match(/UID:([^\r\n]+)/);
    const statusMatch = block.match(/STATUS:([^\r\n]+)/);

    if (statusMatch && statusMatch[1].trim().toUpperCase() === "CANCELLED") continue;

    if (dtstartMatch) {
      const rawStart = dtstartMatch[1].trim();
      const rawEnd = dtendMatch ? dtendMatch[1].trim() : rawStart;
      const summary = summaryMatch ? summaryMatch[1].trim() : "Ocupado";
      const description = descriptionMatch ? descriptionMatch[1].trim() : "";

      const startDateObj = parseICalDate(rawStart);
      const endDateObj = parseICalDate(rawEnd);

      if (startDateObj && endDateObj && !isNaN(startDateObj.getTime()) && !isNaN(endDateObj.getTime())) {
        const dateKeys = [];
        const startMs = startDateObj.getTime();
        const endMs = endDateObj.getTime();

        const curr = new Date(startMs);
        curr.setHours(0,0,0,0);

        const isAllDay = /^[0-9]{8}$/.test(rawEnd);
        const endLimit = new Date(isAllDay ? endMs - (24 * 60 * 60 * 1000) : endMs);
        endLimit.setHours(23,59,59,999);

        // Límite de seguridad de 90 días por evento para evitar bucles infinitos
        let count = 0;
        while (curr <= endLimit && count < 90) {
          const key = `${curr.getFullYear()}-${(curr.getMonth() + 1).toString().padStart(2, '0')}-${curr.getDate().toString().padStart(2, '0')}`;
          dateKeys.push(key);
          curr.setDate(curr.getDate() + 1);
          count++;
        }

        events.push({
          id: uidMatch ? uidMatch[1].trim() : `gcal-${i}`,
          summary,
          description,
          startDate: startMs,
          endDate: endMs,
          dateKeys,
          isGoogleCalendar: true
        });
      }
    }
  }

  return events;
}

/**
 * Convierte formatos iCal (ej: 20261129T110000Z o 20261129) a objeto Date
 */
function parseICalDate(str) {
  if (!str) return null;
  const cleanStr = str.replace(/[^0-9TZ]/g, "");

  // Formato YYYYMMDD
  if (cleanStr.length === 8) {
    const y = parseInt(cleanStr.substring(0, 4), 10);
    const m = parseInt(cleanStr.substring(4, 6), 10) - 1;
    const d = parseInt(cleanStr.substring(6, 8), 10);
    return new Date(y, m, d);
  }

  // Formato YYYYMMDDTHHMMSSZ o similar
  if (cleanStr.length >= 15) {
    const y = parseInt(cleanStr.substring(0, 4), 10);
    const m = parseInt(cleanStr.substring(4, 6), 10) - 1;
    const d = parseInt(cleanStr.substring(6, 8), 10);
    const h = parseInt(cleanStr.substring(9, 11), 10) || 12;
    const min = parseInt(cleanStr.substring(11, 13), 10) || 0;

    if (cleanStr.endsWith('Z')) {
      return new Date(Date.UTC(y, m, d, h, min));
    }
    return new Date(y, m, d, h, min);
  }

  return null;
}

/**
 * Obtiene eventos públicos de Google Calendar mediante la URL iCal usando proxies CORS seguros de respaldo
 * con timeout de 5 segundos por proxy, incluyendo la lectura del contenido.
 */
export async function obtenerEventosGoogleCalendar({ force = false } = {}) {
  const configuredLink = await obtenerLinkCalendario();
  const calendarId = configuredLink ? extraerGoogleCalendarId(configuredLink) : GOOGLE_CALENDAR_ID;
  const encodedCalendarId = encodeURIComponent(calendarId);
  const icalUrl = `https://${GOOGLE_CALENDAR_HOST}/calendar/ical/${encodedCalendarId}/public/basic.ics`;
  const cacheKey = `${EVENTS_CACHE_KEY}:${calendarId}`;
  const proxies = [
    `https://api.allorigins.win/raw?url=${encodeURIComponent(icalUrl)}`,
    `https://corsproxy.io/?${encodeURIComponent(icalUrl)}`
  ];

  try {
    const cached = JSON.parse(localStorage.getItem(cacheKey) || "null");
    if (!force && cached?.timestamp && Date.now() - cached.timestamp < EVENTS_CACHE_MAX_AGE_MS) {
      return cached.events || [];
    }
  } catch {
    // Sin caché local disponible.
  }

  const existingRequest = eventsRequests.get(cacheKey);
  if (existingRequest) return existingRequest;

  const request = (async () => {
    const proxyRequests = proxies.map(async (proxyUrl) => {
      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 5000);
        const cacheBuster = proxyUrl.includes("?") ? `&` : `?`;
        try {
          const response = await fetch(`${proxyUrl}${cacheBuster}_=${Date.now()}`, { signal: controller.signal });
          if (!response.ok) throw new Error(`Proxy respondió con ${response.status}`);
          const text = await response.text();
          if (!text.includes("BEGIN:VCALENDAR")) throw new Error("La respuesta no contiene un calendario iCal.");
          return text;
        } finally {
          clearTimeout(timeoutId);
        }
      } catch (err) {
        throw new Error(err.message);
      }
    });

    try {
      const text = await Promise.any(proxyRequests);
      const events = parseICalEvents(text);
      try {
        localStorage.setItem(cacheKey, JSON.stringify({ timestamp: Date.now(), events }));
      } catch {
        // El navegador puede bloquear el almacenamiento local.
      }
      return events;
    } catch {
      // Todos los proxies fallaron.
    }
    try {
      const cached = JSON.parse(localStorage.getItem(cacheKey) || "null");
      if (cached?.events) return cached.events;
    } catch {
      // Sin caché local disponible.
    }
    throw new Error("No se pudo consultar el calendario público de Google.");
  })();

  eventsRequests.set(cacheKey, request);
  try {
    return await request;
  } finally {
    if (eventsRequests.get(cacheKey) === request) eventsRequests.delete(cacheKey);
  }
}

/**
 * Genera un enlace directo para añadir un evento a Google Calendar
 */
export function generarEnlaceGoogleCalendar({ title, startDate, endDate, details, location = "El Rancho de Coco" }) {
  const startISO = new Date(startDate).toISOString().replace(/-|:|\.\d\d\d/g, "");
  const endISO = new Date(endDate).toISOString().replace(/-|:|\.\d\d\d/g, "");

  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: title,
    dates: `${startISO}/${endISO}`,
    details: details || "",
    location: location,
    src: GOOGLE_CALENDAR_ID
  });

  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}
