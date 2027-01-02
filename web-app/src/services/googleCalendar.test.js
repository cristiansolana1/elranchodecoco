import { describe, expect, it } from "vitest";
import {
  crearDetallesReservaGoogle,
  extraerIdCalendario,
  generarEnlaceGoogleCalendar,
  generarArchivoICal,
  formatFechaICal,
  GOOGLE_CALENDAR_ID
} from "./googleCalendar";

describe("generarEnlaceGoogleCalendar", () => {
  it("genera un enlace para agregar manualmente una reserva", () => {
    const url = generarEnlaceGoogleCalendar({
      title: "Reserva Rancho de Coco",
      startDate: new Date("2027-01-16T09:00:00"),
      endDate: new Date("2027-01-16T15:00:00"),
      details: "Reserva confirmada",
      location: "El Rancho de Coco"
    });

    expect(url).toMatch(/^https:\/\/calendar\.google\.com\/calendar\/render\?/);
    expect(url).toContain("action=TEMPLATE");
    expect(url).toContain("Reserva+Rancho+de+Coco");
    expect(url).toContain(encodeURIComponent(GOOGLE_CALENDAR_ID));
  });

  it("usa el ID del calendario configurado en la URL", () => {
    const calendarId = "reservas@example.com";
    const extractedId = extraerIdCalendario(
      `https://calendar.google.com/calendar/embed?src=${encodeURIComponent(calendarId)}`
    );
    const url = generarEnlaceGoogleCalendar({
      title: "Reserva",
      startDate: new Date("2027-01-16T09:00:00"),
      endDate: new Date("2027-01-16T15:00:00"),
      calendarId: extractedId
    });

    expect(extractedId).toBe(calendarId);
    expect(url).toContain(`src=${encodeURIComponent(calendarId)}`);
  });

  it("rechaza URLs que no sean de Google Calendar", () => {
    expect(() => extraerIdCalendario("https://example.com/calendar")).toThrow(
      "La URL debe pertenecer a calendar.google.com."
    );
  });

  it("incluye persona, teléfono, horarios, total y saldo en el evento", () => {
    const reserva = {
      clientName: "Ana Pérez",
      clientWhatsapp: "5493881234567",
      startDate: new Date("2027-01-16T12:00:00Z").getTime(),
      endDate: new Date("2027-01-16T18:00:00Z").getTime(),
      totalArs: 520000,
      paidArs: 150000,
      numPeople: 20,
      notes: "Cumpleaños"
    };

    const evento = crearDetallesReservaGoogle(reserva);

    expect(evento.title).toBe("Reserva Rancho de Coco - Ana Pérez");
    expect(evento.details).toContain("Persona que alquila: Ana Pérez");
    expect(evento.details).toContain("Número de teléfono: 5493881234567");
    expect(evento.details).toContain("Hora de inicio:");
    expect(evento.details).toContain("Hora de fin:");
    expect(evento.details).toContain("Monto total:");
    expect(evento.details).toContain("Saldo pendiente:");
    expect(evento.details).not.toContain("Huéspedes:");
  });
});

describe("generarArchivoICal", () => {
  it("genera una estructura de calendario iCal (.ics) RFC 5545 válida", () => {
    const reservas = [
      {
        id: "booking-101",
        clientName: "Carlos Gómez",
        clientWhatsapp: "5493886543210",
        startDate: new Date("2027-02-20T09:00:00Z").getTime(),
        endDate: new Date("2027-02-20T15:00:00Z").getTime(),
        totalArs: 300000,
        paidArs: 100000,
        status: "CONFIRMADA"
      }
    ];

    const icalContent = generarArchivoICal(reservas);

    expect(icalContent).toContain("BEGIN:VCALENDAR");
    expect(icalContent).toContain("VERSION:2.0");
    expect(icalContent).toContain("PRODID:-//El Rancho de Coco//Sistema de Reservas//ES");
    expect(icalContent).toContain("BEGIN:VEVENT");
    expect(icalContent).toContain("SUMMARY:Reserva Rancho de Coco - Carlos Gómez");
    expect(icalContent).toContain("STATUS:CONFIRMED");
    expect(icalContent).toContain("END:VEVENT");
    expect(icalContent).toContain("END:VCALENDAR");
  });

  it("formatea correctamente las fechas a ISO sin separadores especiales para iCal", () => {
    const iso = formatFechaICal(new Date("2027-03-15T12:30:00.000Z"));
    expect(iso).toBe("20270315T123000Z");
  });
});

