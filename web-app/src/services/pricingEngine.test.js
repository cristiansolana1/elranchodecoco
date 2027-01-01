import { describe, expect, it } from "vitest";
import { calcularPresupuesto, generarEnlaceWhatsApp } from "./pricingEngine";

describe("calcularPresupuesto - Matriz de Precios Oficial", () => {
  const defaultRate = 1630; // Dólar BNA de referencia

  it("calcula Súper Pico Fiestas (25/12)", () => {
    const p = calcularPresupuesto("2027-12-25", { bnaRate: defaultRate });
    expect(p.categoriaNombre).toBe("Súper Pico Fiestas");
    expect(p.totalArs).toBe(685000);
    expect(p.depositArs).toBe(100000);
    expect(p.permiteHoraExtra).toBe(true);
    expect(p.extraHourArs).toBeGreaterThan(0);
  });

  it("calcula Súper Pico Vísperas (24/12)", () => {
    const p = calcularPresupuesto("2027-12-24", { bnaRate: defaultRate });
    expect(p.categoriaNombre).toBe("Súper Pico Vísperas");
    expect(p.totalArs).toBe(603000);
    expect(p.depositArs).toBe(100000);
    expect(p.permiteHoraExtra).toBe(true);
    expect(p.extraHourArs).toBeGreaterThan(0);
  });

  it("calcula Pico Verano (Fin de Semana - Sábado 16/01/2027)", () => {
    const p = calcularPresupuesto("2027-01-16", { bnaRate: defaultRate, todayOverride: "2027-01-06" });
    expect(p.categoriaNombre).toContain("Pico Verano");
    expect(p.totalArs).toBe(522000);
    expect(p.depositArs).toBe(50000);
    expect(p.extraHourArs).toBe(16000);
  });

  it("calcula Verano Entre Semana (Miércoles 13/01/2027)", () => {
    const p = calcularPresupuesto("2027-01-13", { bnaRate: defaultRate, todayOverride: "2027-01-03" });
    expect(p.categoriaNombre).toContain("Verano (Entre Semana)");
    expect(p.totalArs).toBe(407000);
    expect(p.depositArs).toBe(50000);
    expect(p.extraHourArs).toBe(12000);
  });

  it("calcula Temporada Media (Miércoles 24/03/2027)", () => {
    const p = calcularPresupuesto("2027-03-24", { bnaRate: defaultRate, todayOverride: "2027-03-14" });
    expect(p.categoriaNombre).toBe("Temporada Media");
    expect(p.totalArs).toBe(359000);
    expect(p.depositArs).toBe(50000);
    expect(p.extraHourArs).toBe(11000);
  });

  it("calcula Invierno Fin de Semana (Domingo 18/07/2027)", () => {
    const p = calcularPresupuesto("2027-07-18", { bnaRate: defaultRate, todayOverride: "2027-07-08" });
    expect(p.categoriaNombre).toContain("Invierno (Fin de Semana");
    expect(p.totalArs).toBe(277000);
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

  it("incluye el horario de inicio y fin seleccionado en el mensaje de WhatsApp", () => {
    const presupuesto = calcularPresupuesto("2027-03-24", { todayOverride: "2027-03-14" });
    const enlace = generarEnlaceWhatsApp(presupuesto, "Comentario de prueba", "+54 9 388 1234567", {
      startTime: "11:00",
      endTime: "17:00",
      extraHours: 0
    });

    const decoded = decodeURIComponent(enlace);
    expect(decoded).toContain("11:00 a 17:00 hs (6 hs total)");
    expect(decoded).toContain("Comentario de prueba");
  });

  it("calcula y muestra el total estimado con horas extras en el mensaje de WhatsApp", () => {
    const presupuesto = calcularPresupuesto("2027-01-16", { bnaRate: defaultRate, todayOverride: "2027-01-06" }); // extraHourArs: 16000
    const enlace = generarEnlaceWhatsApp(presupuesto, "", "+54 9 388 1234567", {
      startTime: "10:00",
      endTime: "18:00",
      extraHours: 2
    });

    const decoded = decodeURIComponent(enlace);
    expect(decoded).toContain("10:00 a 18:00 hs (8 hs total · 2 hrs extra)");
    expect(decoded).toContain("Horas extras (2 hrs):");
    expect(decoded).toContain("Presupuesto Total Estimado:");
  });

  it("aplica +1% de incremento por cada 2 consultas acumuladas sobre la fecha", () => {
    const base = calcularPresupuesto("2027-03-24", { bnaRate: defaultRate, todayOverride: "2027-03-14", inquiriesCount: 0 });
    const c1 = calcularPresupuesto("2027-03-24", { bnaRate: defaultRate, todayOverride: "2027-03-14", inquiriesCount: 1 });
    const c2 = calcularPresupuesto("2027-03-24", { bnaRate: defaultRate, todayOverride: "2027-03-14", inquiriesCount: 2 });
    const c3 = calcularPresupuesto("2027-03-24", { bnaRate: defaultRate, todayOverride: "2027-03-14", inquiriesCount: 3 });
    const c4 = calcularPresupuesto("2027-03-24", { bnaRate: defaultRate, todayOverride: "2027-03-14", inquiriesCount: 4 });
    const c5 = calcularPresupuesto("2027-03-24", { bnaRate: defaultRate, todayOverride: "2027-03-14", inquiriesCount: 5 });
    const c10 = calcularPresupuesto("2027-03-24", { bnaRate: defaultRate, todayOverride: "2027-03-14", inquiriesCount: 10 });

    expect(base.inquiryIncreasePercent).toBe(0);
    expect(c1.inquiryIncreasePercent).toBe(0);
    expect(c2.inquiryIncreasePercent).toBe(1);
    expect(c3.inquiryIncreasePercent).toBe(1);
    expect(c4.inquiryIncreasePercent).toBe(2);
    expect(c5.inquiryIncreasePercent).toBe(2);
    expect(c10.inquiryIncreasePercent).toBe(5);

    expect(c2.totalArs).toBeGreaterThanOrEqual(base.totalArs);
    expect(c4.totalArs).toBeGreaterThanOrEqual(c2.totalArs);
  });
});
