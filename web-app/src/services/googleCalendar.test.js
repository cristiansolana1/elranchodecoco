import { describe, expect, it } from "vitest";
import { extraerGoogleCalendarId, parseICalEvents } from "./googleCalendar";

describe("extraerGoogleCalendarId", () => {
  it("extrae el identificador de un enlace incrustado", () => {
    expect(extraerGoogleCalendarId(
      "https://calendar.google.com/calendar/embed?src=eventos%40example.com"
    )).toBe("eventos@example.com");
  });

  it("extrae el identificador de un enlace iCal público", () => {
    expect(extraerGoogleCalendarId(
      "https://calendar.google.com/calendar/ical/eventos%40example.com/public/basic.ics"
    )).toBe("eventos@example.com");
  });

  it("rechaza enlaces que no pertenecen a Google Calendar", () => {
    expect(() => extraerGoogleCalendarId("https://example.com/calendar")).toThrow(
      "El enlace debe pertenecer a calendar.google.com."
    );
  });
});

describe("parseICalEvents", () => {
  it("extrae eventos de un feed iCal basico", () => {
    const ical = [
      "BEGIN:VCALENDAR",
      "BEGIN:VEVENT",
      "DTSTART;VALUE=DATE:20270324",
      "DTEND;VALUE=DATE:20270325",
      "SUMMARY:Reservado",
      "DESCRIPTION:Evento privado",
      "END:VEVENT",
      "END:VCALENDAR"
    ].join("\r\n");

    const events = parseICalEvents(ical);

    expect(events).toHaveLength(1);
    expect(events[0].summary).toBe("Reservado");
    expect(events[0].dateKeys).toContain("2027-03-24");
  });

  it("devuelve una lista vacia ante contenido invalido", () => {
    expect(parseICalEvents("")).toEqual([]);
  });

  it("ignora eventos cancelados", () => {
    const ical = [
      "BEGIN:VCALENDAR",
      "BEGIN:VEVENT",
      "UID:evento-cancelado",
      "DTSTART;VALUE=DATE:20270324",
      "DTEND;VALUE=DATE:20270325",
      "STATUS:CANCELLED",
      "SUMMARY:Cancelado",
      "END:VEVENT",
      "END:VCALENDAR"
    ].join("\r\n");

    expect(parseICalEvents(ical)).toEqual([]);
  });

  it("une líneas plegadas y conserva el UID", () => {
    const ical = [
      "BEGIN:VCALENDAR",
      "BEGIN:VEVENT",
      "UID:evento-123",
      "DTSTART;VALUE=DATE:20270324",
      "DTEND;VALUE=DATE:20270325",
      "SUMMARY:Reserva ",
      " confirmada",
      "END:VEVENT",
      "END:VCALENDAR"
    ].join("\r\n");

    const events = parseICalEvents(ical);

    expect(events).toHaveLength(1);
    expect(events[0].id).toBe("evento-123");
    expect(events[0].summary).toBe("Reserva confirmada");
  });
});
