import { describe, expect, it } from "vitest";
import { calcularPresupuesto, generarEnlaceWhatsApp } from "./pricingEngine";

describe("calcularPresupuesto", () => {
  it("calcula temporada media con fecha valida", () => {
    const presupuesto = calcularPresupuesto("2027-03-24");

    expect(presupuesto).not.toBeNull();
    expect(presupuesto.categoriaNombre).toBe("Temporada Media");
    expect(presupuesto.depositArs).toBe(50000);
  });

  it("rechaza una fecha invalida", () => {
    expect(calcularPresupuesto("fecha-invalida")).toBeNull();
  });

  it("aplica tarifa de fiesta principal", () => {
    const presupuesto = calcularPresupuesto("2027-12-25");

    expect(presupuesto.categoriaNombre).toBe("Súper Pico Fiestas");
    expect(presupuesto.depositArs).toBe(100000);
    expect(presupuesto.permiteHoraExtra).toBe(false);
  });

  it("usa el número de WhatsApp configurado al generar el enlace", () => {
    const presupuesto = calcularPresupuesto("2027-03-24");
    const enlace = generarEnlaceWhatsApp(presupuesto, "", "+54 9 388 1234567");

    expect(enlace).toMatch(/^https:\/\/wa\.me\/5493881234567\?text=/);
  });
});
