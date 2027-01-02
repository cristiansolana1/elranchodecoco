import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const firestoreMocks = vi.hoisted(() => ({
  db: null,
  collection: vi.fn((...args) => ({ args })),
  doc: vi.fn((...args) => ({ type: "doc", args, id: args.length === 1 ? "booking-new" : args[2] })),
  getDocs: vi.fn(),
  limit: vi.fn((count) => ({ type: "limit", count })),
  orderBy: vi.fn((field, direction) => ({ type: "orderBy", field, direction })),
  query: vi.fn((reference, ...constraints) => ({ reference, constraints })),
  runTransaction: vi.fn(async (_database, callback) => callback({
    get: firestoreMocks.transactionGet,
    set: firestoreMocks.transactionSet
  })),
  startAfter: vi.fn((cursor) => ({ type: "startAfter", cursor })),
  transactionGet: vi.fn(),
  transactionSet: vi.fn(),
  where: vi.fn((field, operator, value) => ({ type: "where", field, operator, value }))
}));

vi.mock("firebase/firestore", async (importOriginal) => {
  const firestore = await importOriginal();
  return {
    ...firestore,
    collection: firestoreMocks.collection,
    getDocs: firestoreMocks.getDocs,
    getFirestore: () => firestoreMocks.db,
    doc: firestoreMocks.doc,
    limit: firestoreMocks.limit,
    orderBy: firestoreMocks.orderBy,
    query: firestoreMocks.query,
    runTransaction: firestoreMocks.runTransaction,
    startAfter: firestoreMocks.startAfter,
    where: firestoreMocks.where
  };
});

import {
  crearReserva,
  obtenerPagosReserva,
  obtenerReservasUsuario,
  obtenerConsultasPeriodo,
  obtenerUrlGoogleCalendar,
  buscarClientes,
  obtenerPaginaReservas,
  guardarPerfilUsuario,
  guardarUrlGoogleCalendar,
  registrarDevolucionSena,
  registrarPagoReserva
} from "./firebase";

describe("obtenerConsultasPeriodo", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("rejects invalid local data instead of treating it as an empty result", async () => {
    vi.stubGlobal("localStorage", {
      getItem: () => "{"
    });

    await expect(obtenerConsultasPeriodo("2026-06-01", "2026-06-30")).rejects.toThrow();
  });
});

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

describe("crearReserva en modo local", () => {
  let values;

  beforeEach(() => {
    values = new Map([
      ["rancho_mock_bookings", JSON.stringify([{
        id: "booking-existing",
        dateKey: "2026-12-30",
        startDate: new Date("2026-12-30T09:00:00").getTime(),
        endDate: new Date("2026-12-30T15:00:00").getTime(),
        status: "PENDIENTE"
      }])],
      ["rancho_mock_blocked", "[]"]
    ]);
    vi.stubGlobal("localStorage", {
      getItem: (key) => values.get(key) || null,
      setItem: (key, value) => values.set(key, value)
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("rechaza solapamientos activos aunque no exista un bloqueo del día", async () => {
    await expect(crearReserva({
      dateKey: "2026-12-30",
      startDate: new Date("2026-12-30T12:00:00").getTime(),
      endDate: new Date("2026-12-30T18:00:00").getTime(),
      status: "CONFIRMADA"
    })).rejects.toThrow("La fecha ya está ocupada o bloqueada.");

    expect(JSON.parse(values.get("rancho_mock_bookings"))).toHaveLength(1);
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

describe("crearReserva en Firestore", () => {
  let crearReservaFirestore;

  beforeEach(async () => {
    vi.resetModules();
    firestoreMocks.db = {};
    firestoreMocks.doc.mockClear();
    firestoreMocks.query.mockClear();
    firestoreMocks.getDocs.mockReset();
    firestoreMocks.runTransaction.mockClear();
    firestoreMocks.transactionGet.mockReset();
    firestoreMocks.transactionSet.mockReset();
    ({ crearReserva: crearReservaFirestore } = await import("./firebase"));
  });

  afterEach(() => {
    firestoreMocks.db = null;
  });

  const booking = {
    dateKey: "2026-12-30",
    startDate: new Date("2026-12-30T09:00:00").getTime(),
    endDate: new Date("2026-12-30T15:00:00").getTime(),
    status: "CONFIRMADA"
  };

  it("rechaza una reserva que se superpone con otra reserva activa del día", async () => {
    firestoreMocks.getDocs.mockResolvedValueOnce({
      docs: [{
        data: () => ({
          startDate: booking.startDate + 60 * 60 * 1000,
          endDate: booking.endDate + 60 * 60 * 1000,
          status: "PENDIENTE"
        })
      }]
    });

    await expect(crearReservaFirestore(booking)).rejects.toThrow("La fecha ya está ocupada o bloqueada.");

    expect(firestoreMocks.transactionSet).not.toHaveBeenCalled();
    expect(firestoreMocks.getDocs.mock.calls[0][0].constraints).toContainEqual({
      type: "where",
      field: "dateKey",
      operator: "==",
      value: booking.dateKey
    });
  });

  it("rechaza un bloqueo del día sin consultar las reservas", async () => {
    firestoreMocks.getDocs.mockResolvedValueOnce({ docs: [] });
    firestoreMocks.transactionGet.mockResolvedValueOnce({ exists: () => true });

    await expect(crearReservaFirestore(booking)).rejects.toThrow("La fecha ya está ocupada o bloqueada.");

    expect(firestoreMocks.transactionGet).toHaveBeenCalledTimes(1);
    expect(firestoreMocks.transactionSet).not.toHaveBeenCalled();
  });

  it("ignora reservas canceladas y escribe reserva y bloqueo en una sola transacción", async () => {
    firestoreMocks.getDocs.mockResolvedValueOnce({
      docs: ["CANCELADA", "FINALIZADA"].map((status) => ({
        data: () => ({
          startDate: booking.startDate,
          endDate: booking.endDate,
          status
        })
      }))
    });
    firestoreMocks.transactionGet.mockResolvedValueOnce({ exists: () => false });

    await expect(crearReservaFirestore(booking)).resolves.toBe("booking-new");

    expect(firestoreMocks.transactionSet).toHaveBeenCalledTimes(2);
  });
});
