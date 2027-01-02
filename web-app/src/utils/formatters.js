/**
 * Formatea un valor numérico a moneda en pesos argentinos (ARS).
 * @param {number|string} value - Importe a formatear.
 * @returns {string} Importe formateado (ej. $150.000).
 */
export const formatearImporte = (value) =>
  `$${Number(value || 0).toLocaleString("es-AR")}`;

/**
 * Formatea un número de teléfono o WhatsApp para visualización pública.
 * @param {string|number} num - Número de teléfono.
 * @returns {string} Teléfono formateado.
 */
export const formatPhoneDisplay = (num) => {
  const clean = String(num || "").replace(/\D/g, "");
  if (clean.length >= 10) {
    return `+${clean.slice(0, 2)} ${clean.slice(2, 4)} ${clean.slice(4, 7)}-${clean.slice(7)}`;
  }
  return num;
};
