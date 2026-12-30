import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const firestoreMocks = vi.hoisted(() => ({
  db: null,
  collection: vi.fn((...args) => ({ args })),
  getDocs: vi.fn(),
  limit: vi.fn((count) => ({ type: "limit", count })),
  orderBy: vi.fn((field, direction) => ({ type: "orderBy", field, direction })),
  query: vi.fn((reference, ...constraints) => ({ reference, constraints })),
  startAfter: vi.fn((cursor) => ({ type: "startAfter", cursor })),
  where: vi.fn((field, operator, value) => ({ type: "where", field, operator, value }))
}));

vi.mock("firebase/firestore", async (importOriginal) => {
  const firestore = await importOriginal();
  return {
    ...firestore,
    collection: firestoreMocks.collection,
    getDocs: firestoreMocks.getDocs,
    getFirestore: () => firestoreMocks.db,
    limit: firestoreMocks.limit,
    orderBy: firestoreMocks.orderBy,
    query: firestoreMocks.query,
    startAfter: firestoreMocks.startAfter,
    where: firestoreMocks.where
  };
});

import {
  obtenerPagosReserva,
  obtenerReservasUsuario,
  obtenerUrlGoogleCalendar,
  buscarClientes,
  obtenerPaginaReservas,
  guardarPerfilUsuario,
  guardarUrlGoogleCalendar,
  registrarDevolucionSena,
  registrarPagoReserva
} from "./firebase";

describe("registrarDevolucionSena", () => {
  beforeEach(() => {
    const values = new Map([
      ["rancho_mock_bookings", JSON.stringify([
        { id: "booking-1", userId: "client-1", totalArs: 200, paidArs: 0 }
      ])],
      ["rancho_mock_payments", "{}"]
    ]);
    vi.stubGlobal("localStorage", {
      getItem: (key) => values.get(key) || null,
      setItem: (key, value) => values.set(key, value)
    });

    describe("configuración de Google Calendar", () => {
      beforeEach(() => {
        const values = new Map();
        vi.stubGlobal("localStorage", {
          getItem: (key) => values.get(key) || null,
          setItem: (key, value) => values.set(key, value)
        });
      });

      afterEach(() => {
        vi.unstubAllGlobals();
      });

      it("guarda y recupera la URL destino en modo local", async () => {
        const calendarUrl = "https://calendar.google.com/calendar/embed?src=reservas%40example.com";

        await guardarUrlGoogleCalendar(calendarUrl);

        await expect(obtenerUrlGoogleCalendar()).resolves.toBe(calendarUrl);
      });
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("registra la devolución vinculada al pago original y reduce el neto cobrado", async () => {
    const sourcePaymentId = await registrarPagoReserva("booking-1", {
      amountArs: 100,
      date: "2026-12-29",
      method: "Transferencia",
      createdBy: "admin-1"
    });

    await registrarDevolucionSena("booking-1", {
      amountArs: 40,
      date: "2026-12-30",
      method: "Transferencia",
      sourcePaymentId,
      createdBy: "admin-1"
    });

    const payments = await obtenerPagosReserva("booking-1");
    const bookings = await obtenerReservasUsuario("client-1");
    const refund = payments.find((payment) => payment.type === "DEVOLUCION_SENA");
    const sourcePayment = payments.find((payment) => payment.id === sourcePaymentId);

    expect(refund).toMatchObject({ amountArs: 40, sourcePaymentId });
    expect(sourcePayment.refundedArs).toBe(40);
    expect(bookings[0].paidArs).toBe(60);
  });

  it("rechaza devoluciones acumuladas superiores al pago de origen", async () => {
    const sourcePaymentId = await registrarPagoReserva("booking-1", {
      amountArs: 100,
      date: "2026-12-29",
      method: "Transferencia",
      createdBy: "admin-1"
    });
    const refund = (amountArs) => registrarDevolucionSena("booking-1", {
      amountArs,
      date: "2026-12-30",
      method: "Transferencia",
      sourcePaymentId,
      createdBy: "admin-1"
    });

    await refund(60);
    await expect(refund(41)).rejects.toThrow("importe disponible de 40 ARS");

    const bookings = await obtenerReservasUsuario("client-1");
    expect(bookings[0].paidArs).toBe(40);
  });
});

describe("búsqueda de clientes", () => {
  let values;

  beforeEach(() => {
    values = new Map();
    vi.stubGlobal("localStorage", {
      getItem: (key) => values.get(key) || null,
      setItem: (key, value) => values.set(key, value)
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("normaliza nombre y teléfono al guardar y busca por ambos campos", async () => {
    await guardarPerfilUsuario("client-1", {
      firstName: "José",
      lastName: "Pérez",
      whatsapp: "+54 9 (388) 600-1234"
    });

    await expect(buscarClientes("PÉREZ")).resolves.toEqual([
      expect.objectContaining({ id: "client-1", searchNameReverse: "perez jose" })
    ]);
    await expect(buscarClientes("549388600")).resolves.toEqual([
      expect.objectContaining({ id: "client-1", searchPhone: "5493886001234" })
    ]);
    expect(JSON.parse(values.get("rancho_mock_profiles"))["client-1"]).toMatchObject({
      searchName: "jose perez",
      searchNameReverse: "perez jose",
      searchPhone: "5493886001234"
    });
  });

  it("ignora términos demasiado cortos", async () => {
    await expect(buscarClientes("jo")).resolves.toEqual([]);
  });
});

describe("paginación filtrada de reservas", () => {
  let values;

  beforeEach(() => {
    values = new Map([
      ["rancho_mock_bookings", JSON.stringify([
        { id: "booking-1", userId: "client-1", dateKey: "2026-12-10", status: "CONFIRMADA" },
        { id: "booking-2", userId: "client-1", dateKey: "2026-12-20", status: "CANCELADA" },
        { id: "booking-3", userId: "client-2", dateKey: "2026-12-15", status: "CONFIRMADA" },
        { id: "booking-4", userId: "client-1", dateKey: "2027-01-05", status: "CONFIRMADA" }
      ])],
      ["rancho_mock_payments", "{}"]
    ]);
    vi.stubGlobal("localStorage", {
      getItem: (key) => values.get(key) || null,
      setItem: (key, value) => values.set(key, value)
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("aplica rango, estado y cliente antes de paginar", async () => {
    const result = await obtenerPaginaReservas({
      pageSize: 1,
      startDateKey: "2026-12-01",
      endDateKey: "2026-12-31",
      status: "CONFIRMADA",
      userId: "client-1"
    });

    expect(result.bookings.map(({ id }) => id)).toEqual(["booking-1"]);
    expect(result.hasMore).toBe(false);
  });

  it("rechaza rangos de fechas invertidos", async () => {
    await expect(obtenerPaginaReservas({
      startDateKey: "2026-12-31",
      endDateKey: "2026-12-01"
    })).rejects.toThrow("El rango de fechas para consultar reservas no es válido.");
  });

  it("envía los filtros a Firestore antes de limitar la página", async () => {
    vi.resetModules();
    firestoreMocks.db = {};
    firestoreMocks.getDocs.mockResolvedValue({ docs: [] });
    const { obtenerPaginaReservas: obtenerPaginaReservasFirestore } = await import("./firebase");

    await obtenerPaginaReservasFirestore({
      pageSize: 10,
      cursor: { id: "cursor" },
      startDateKey: "2026-12-01",
      endDateKey: "2026-12-31",
      status: "CONFIRMADA",
      userId: "client-1"
    });

    const [, ...constraints] = firestoreMocks.query.mock.calls.at(-1);
    expect(constraints).toEqual(expect.arrayContaining([
      { type: "where", field: "userId", operator: "==", value: "client-1" },
      { type: "where", field: "status", operator: "==", value: "CONFIRMADA" },
      { type: "where", field: "dateKey", operator: ">=", value: "2026-12-01" },
      { type: "where", field: "dateKey", operator: "<=", value: "2026-12-31" },
      { type: "orderBy", field: "dateKey", direction: "desc" },
      { type: "startAfter", cursor: { id: "cursor" } },
      { type: "limit", count: 11 }
    ]));
  });

  afterEach(() => {
    firestoreMocks.db = null;
    firestoreMocks.getDocs.mockReset();
  });
});
