import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("firebase/firestore", async (importOriginal) => {
  const firestore = await importOriginal();
  return { ...firestore, getFirestore: () => null };
});

import {
  obtenerPagosReserva,
  obtenerReservasUsuario,
  obtenerUrlGoogleCalendar,
  buscarClientes,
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
