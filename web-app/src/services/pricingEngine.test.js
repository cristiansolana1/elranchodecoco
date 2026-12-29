import { describe, expect, it } from "vitest";
import { calcularPresupuesto, generarEnlaceWhatsApp } from "./pricingEngine";

describe("calcularPresupuesto - Matriz de Precios Oficial", () => {
  const defaultRate = 1630; // Dólar BNA de referencia

  it("calcula Súper Pico Fiestas (25/12)", () => {
    const p = calcularPresupuesto("2027-12-25", { bnaRate: defaultRate });
    expect(p.categoriaNombre).toBe("Súper Pico Fiestas");
    expect(p.totalArs).toBe(685000);
    expect(p.depositArs).toBe(100000);
    expect(p.permiteHoraExtra).toBe(false);
  });

  it("calcula Súper Pico Vísperas (24/12)", () => {
    const p = calcularPresupuesto("2027-12-24", { bnaRate: defaultRate });
    expect(p.categoriaNombre).toBe("Súper Pico Vísperas");
    expect(p.totalArs).toBe(605000);
    expect(p.depositArs).toBe(100000);
    expect(p.permiteHoraExtra).toBe(false);
  });

  it("calcula Pico Verano (Fin de Semana - Sábado 16/01/2027)", () => {
    const p = calcularPresupuesto("2027-01-16", { bnaRate: defaultRate, todayOverride: "2027-01-06" });
    expect(p.categoriaNombre).toContain("Pico Verano");
    expect(p.totalArs).toBe(520000);
    expect(p.depositArs).toBe(50000);
    expect(p.extraHourArs).toBe(16000);
  });

  it("calcula Verano Entre Semana (Miércoles 13/01/2027)", () => {
    const p = calcularPresupuesto("2027-01-13", { bnaRate: defaultRate, todayOverride: "2027-01-03" });
    expect(p.categoriaNombre).toContain("Verano (Entre Semana)");
    expect(p.totalArs).toBe(405000);
    expect(p.depositArs).toBe(50000);
    expect(p.extraHourArs).toBe(12000);
  });

  it("calcula Temporada Media (Miércoles 24/03/2027)", () => {
    const p = calcularPresupuesto("2027-03-24", { bnaRate: defaultRate, todayOverride: "2027-03-14" });
    expect(p.categoriaNombre).toBe("Temporada Media");
    expect(p.totalArs).toBe(360000);
    expect(p.depositArs).toBe(50000);
    expect(p.extraHourArs).toBe(11000);
  });

  it("calcula Invierno Fin de Semana (Domingo 18/07/2027)", () => {
    const p = calcularPresupuesto("2027-07-18", { bnaRate: defaultRate, todayOverride: "2027-07-08" });
    expect(p.categoriaNombre).toContain("Invierno (Fin de Semana");
    expect(p.totalArs).toBe(275000);
    expect(p.depositArs).toBe(50000);
    expect(p.extraHourArs).toBe(8000);
  });

  it("calcula Invierno Entre Semana (Miércoles 14/07/2027)", () => {
    const p = calcularPresupuesto("2027-07-14", { bnaRate: defaultRate, todayOverride: "2027-07-04" });
    expect(p.categoriaNombre).toContain("Invierno (Entre Semana)");
    expect(p.totalArs).toBe(245000);
    expect(p.depositArs).toBe(50000);
    expect(p.extraHourArs).toBe(7000);
  });

  it("rechaza una fecha invalida", () => {
    expect(calcularPresupuesto("fecha-invalida")).toBeNull();
  });

  it("usa el número de WhatsApp configurado al generar el enlace", () => {
    const presupuesto = calcularPresupuesto("2027-03-24", { todayOverride: "2027-03-14" });
    const enlace = generarEnlaceWhatsApp(presupuesto, "", "+54 9 388 1234567");

    expect(enlace).toMatch(/^https:\/\/wa\.me\/5493881234567\?text=/);
  });
});
