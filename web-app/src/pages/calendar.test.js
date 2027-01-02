import { describe, expect, it } from "vitest";
import {
  combinarResultadosDisponibilidad,
  generarDiasDelMes,
  obtenerEstadoVisible,
  puedeNavegarAlMes
} from "./Calendar";

describe("combinarResultadosDisponibilidad", () => {
  it("retains cached data for failed sources while applying successful results", () => {
    const cached = {
      fechasBloqueadas: [{ date: "2026-06-12" }],
      reservas: [{ id: "cached-booking" }],
      consultasPeriodo: { "2026-06-12": 2 }
    };
    const results = [
      { status: "fulfilled", value: [{ date: "2026-06-13" }] },
      { status: "rejected", reason: new Error("Network unavailable") },
      { status: "fulfilled", value: { "2026-06-13": 3 } }
    ];

    expect(combinarResultadosDisponibilidad(results, cached)).toEqual({
      bloqueosPeriodo: [{ date: "2026-06-13" }],
      reservasPeriodo: [{ id: "cached-booking" }],
      consultasMap: { "2026-06-13": 3 },
      failedSources: ["reservas"],
      availabilityErrors: ["reservas"]
    });
  });
});

describe("generarDiasDelMes", () => {
  const today = new Date(2026, 5, 10, 12);
  const month = new Date(2026, 5, 1);

  it("shows unverified public dates as consult rather than available", () => {
    const days = generarDiasDelMes(month, [], [], {
      today,
      isAdmin: false,
      availabilityLoadedSuccessfully: true
    });

    expect(days.find((day) => day?.fecha === "2026-06-11").estado).toBe("consultar");
  });

  it("shows the same date prices and availability to clients and admins", () => {
    const customerDays = generarDiasDelMes(month, [], [], {
      today,
      isAdmin: false,
      showPrices: true,
      availabilityLoadedSuccessfully: true
    });
    const adminDays = generarDiasDelMes(month, [], [], {
      today,
      isAdmin: true,
      showPrices: true,
      availabilityLoadedSuccessfully: true
    });

    expect(customerDays.find((day) => day?.fecha === "2026-06-11").presupuesto.totalArs).toBeGreaterThan(0);
    expect(adminDays.find((day) => day?.fecha === "2026-06-11").presupuesto.totalArs).toBeGreaterThan(0);
    expect(adminDays.find((day) => day?.fecha === "2026-06-11").estado)
      .toBe(customerDays.find((day) => day?.fecha === "2026-06-11").estado);
  });

  it("does not show dates as available when availability sources fail", () => {
    const days = generarDiasDelMes(month, [], [], {
      today,
      isAdmin: true,
      availabilityLoadedSuccessfully: false
    });

    expect(days.find((day) => day?.fecha === "2026-06-11").estado).toBe("desconocido");
  });

  it("omits past dates while retaining verified availability from today onward", () => {
    const days = generarDiasDelMes(month, [], [], {
      today,
      isAdmin: true,
      availabilityLoadedSuccessfully: true
    });

    expect(days.some((day) => day?.fecha === "2026-06-09")).toBe(false);
    expect(days.find((day) => day?.fecha === "2026-06-10").estado).toBe("consultar");
    expect(days.find((day) => day?.fecha === "2026-06-11").estado).toBe("consultar");
  });

  it("keeps confirmed bookings unavailable even when other public dates require confirmation", () => {
    const days = generarDiasDelMes(month, [{
      startDate: new Date(2026, 5, 12, 9).getTime(),
      endDate: new Date(2026, 5, 12, 15).getTime(),
      status: "CONFIRMADA"
    }], [], {
      today,
      isAdmin: false,
      availabilityLoadedSuccessfully: true
    });

    expect(days.find((day) => day?.fecha === "2026-06-12").estado).toBe("reservado");
  });

  it("indexes multi-day bookings without changing overlap precedence", () => {
    const days = generarDiasDelMes(month, [
      {
        startDate: new Date(2026, 5, 12, 9).getTime(),
        endDate: new Date(2026, 5, 14, 15).getTime(),
        status: "CONFIRMADA"
      },
      {
        startDate: new Date(2026, 5, 13, 9).getTime(),
        endDate: new Date(2026, 5, 13, 15).getTime(),
        status: "PENDIENTE"
      }
    ], [{ date: "2026-06-13" }], {
      today,
      isAdmin: true,
      availabilityLoadedSuccessfully: true
    });

    expect(days.find((day) => day?.fecha === "2026-06-12").estado).toBe("reservado");
    expect(days.find((day) => day?.fecha === "2026-06-13").estado).toBe("bloqueado");
    expect(days.find((day) => day?.fecha === "2026-06-14").estado).toBe("reservado");
  });

  it("does not keep finalized bookings blocking availability", () => {
    const days = generarDiasDelMes(month, [{
      startDate: new Date(2026, 5, 12, 9).getTime(),
      endDate: new Date(2026, 5, 12, 15).getTime(),
      status: "FINALIZADA"
    }], [], {
      today,
      isAdmin: true,
      availabilityLoadedSuccessfully: true
    });

    expect(days.find((day) => day?.fecha === "2026-06-12").estado).toBe("consultar");
  });

  it("does not permit navigating before the current month, including across a year boundary", () => {
    expect(puedeNavegarAlMes(month, -1, today)).toBe(false);
    expect(puedeNavegarAlMes(month, 1, today)).toBe(true);
    expect(puedeNavegarAlMes(new Date(2026, 11, 1), 1, new Date(2026, 11, 10))).toBe(true);
  });

  it("restricts month navigation to a 6-month horizon from today", () => {
    expect(puedeNavegarAlMes(month, 6, today)).toBe(true);
    expect(puedeNavegarAlMes(month, 7, today)).toBe(false);
  });

  it("shows blocked and pending dates with distinct states", () => {
    const days = generarDiasDelMes(month, [{
      startDate: new Date(2026, 5, 12, 9).getTime(),
      endDate: new Date(2026, 5, 12, 15).getTime(),
      status: "PENDIENTE"
    }], [{ date: "2026-06-11" }], {
      today,
      isAdmin: true,
      availabilityLoadedSuccessfully: true
    });

    expect(days.find((day) => day?.fecha === "2026-06-11").estado).toBe("bloqueado");
    expect(days.find((day) => day?.fecha === "2026-06-12").estado).toBe("pendiente");
  });

  it("exposes only available, reserved, and blocked date states", () => {
    const visibleStates = [
      obtenerEstadoVisible("disponible"),
      obtenerEstadoVisible("consultar"),
      obtenerEstadoVisible("desconocido"),
      obtenerEstadoVisible("pendiente"),
      obtenerEstadoVisible("reservado"),
      obtenerEstadoVisible("bloqueado")
    ];

    expect(new Set(visibleStates)).toEqual(new Set(["disponible", "reservado", "bloqueado"]));
  });
});
