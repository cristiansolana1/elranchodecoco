/**
 * Utilidades centralizadas para manipulación y formato de fechas, horas y marcas de tiempo.
 */

export const mesesNombres = [
  "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
  "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"
];

/**
 * Obtiene el timestamp en milisegundos desde una fecha u objeto string.
 */
export const obtenerTimestamp = (value) => {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value === "number") return value;
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const date = new Date(Number(value.slice(0, 4)), Number(value.slice(5, 7)) - 1, Number(value.slice(8, 10)));
    return date.getTime();
  }
  const timestamp = new Date(value).getTime();
  return Number.isNaN(timestamp) ? null : timestamp;
};

export const obtenerInicioReserva = (booking) => booking?.startDate ?? booking?.date;
export const obtenerFinReserva = (booking) => booking?.endDate ?? booking?.startDate ?? booking?.date;

/**
 * Formatea una fecha según la zona horaria de Argentina (Jujuy / UTC).
 */
export const formatearFecha = (value, options = {}) => {
  if (value === null || value === undefined || value === "") return "Fecha no disponible";
  const isDateOnly = typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);
  const date = isDateOnly
    ? new Date(Date.UTC(Number(value.slice(0, 4)), Number(value.slice(5, 7)) - 1, Number(value.slice(8, 10)), 12))
    : new Date(value);
  return Number.isNaN(date.getTime())
    ? "Fecha no disponible"
    : date.toLocaleDateString("es-AR", {
      ...options,
      timeZone: isDateOnly ? "UTC" : "America/Argentina/Jujuy"
    });
};

/**
 * Formatea la hora para visualización.
 */
export const formatearHora = (value) => {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) return "Horario no especificado";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "—"
    : date.toLocaleTimeString("es-AR", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
      timeZone: "America/Argentina/Jujuy"
    });
};

export const formatearFechaAdmin = (date) => {
  if (!date || Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("es-AR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "America/Argentina/Jujuy"
  });
};

export const formatearHoraAdmin = (date) => {
  if (!date || Number.isNaN(date.getTime())) return "—";
  return date.toLocaleTimeString("es-AR", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "America/Argentina/Jujuy"
  });
};

export const obtenerFechaLocal = (date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
