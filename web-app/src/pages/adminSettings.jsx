import React, { useEffect, useState } from "react";
import { useAuth } from "../hooks/useAuth";
import {
  guardarLinkCalendario,
  guardarNumeroWhatsApp,
  obtenerLinkCalendario,
  obtenerNumeroWhatsApp
} from "../services/firebase";
import {
  extraerGoogleCalendarId,
  GOOGLE_CALENDAR_LINK
} from "../services/googleCalendar";
import { CONFIG_BASE } from "../services/pricingEngine";

const AdminSettings = () => {
  const { isAdmin } = useAuth();
  const [whatsappNumber, setWhatsappNumber] = useState(CONFIG_BASE.whatsappNumber);
  const [calendarLink, setCalendarLink] = useState(GOOGLE_CALENDAR_LINK);
  const [message, setMessage] = useState("");
  const [loadingNumber, setLoadingNumber] = useState(true);
  const [loadingCalendarLink, setLoadingCalendarLink] = useState(true);
  const [savingNumber, setSavingNumber] = useState(false);
  const [savingCalendarLink, setSavingCalendarLink] = useState(false);
  const [settingsLoaded, setSettingsLoaded] = useState(false);

  useEffect(() => {
    if (!isAdmin) return;

    let active = true;
    obtenerNumeroWhatsApp()
      .then((number) => {
        if (active && number) setWhatsappNumber(number);
        if (active) setSettingsLoaded(true);
      })
      .catch((error) => {
        console.error("No se pudo cargar el número de WhatsApp:", error);
        if (active) setMessage("No se pudo cargar la configuración. Recarga la página para intentarlo nuevamente.");
      })
      .finally(() => {
        if (active) setLoadingNumber(false);
      });

    obtenerLinkCalendario()
      .then((link) => {
        if (active && link) setCalendarLink(link);
      })
      .catch((error) => {
        console.error("No se pudo cargar el enlace del calendario:", error);
        if (active) setMessage("No se pudo cargar el enlace del calendario. Recarga la página para intentarlo nuevamente.");
      })
      .finally(() => {
        if (active) setLoadingCalendarLink(false);
      });

    return () => {
      active = false;
    };
  }, [isAdmin]);

  const handleSaveWhatsappNumber = async (event) => {
    event.preventDefault();
    if (!/^\d{8,15}$/.test(whatsappNumber)) {
      setMessage("Ingresa entre 8 y 15 dígitos, incluyendo el código de país.");
      return;
    }

    setSavingNumber(true);
    try {
      await guardarNumeroWhatsApp(whatsappNumber);
      setMessage("Número de WhatsApp actualizado correctamente.");
    } catch (error) {
      setMessage("Error al guardar el número de WhatsApp: " + error.message);
    } finally {
      setSavingNumber(false);
    }
  };

  const handleSaveCalendarLink = async (event) => {
    event.preventDefault();
    try {
      extraerGoogleCalendarId(calendarLink);
    } catch (error) {
      setMessage(error.message);
      return;
    }

    const linkToSave = calendarLink.trim();
    setSavingCalendarLink(true);
    try {
      await guardarLinkCalendario(linkToSave);
      setCalendarLink(linkToSave);
      setMessage("Enlace de Google Calendar actualizado correctamente.");
    } catch (error) {
      setMessage("Error al guardar el enlace de Google Calendar: " + error.message);
    } finally {
      setSavingCalendarLink(false);
    }
  };

  if (!isAdmin) {
    return (
      <div className="p-8 max-w-md mx-auto text-center">
        <div className="bg-red-50 border border-red-200 text-red-700 p-6 rounded-xl">
          <h2 className="text-xl font-bold mb-2">Acceso Restringido</h2>
          <p className="text-sm">Solo los usuarios con perfil de administrador pueden acceder a estos ajustes.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="p-4 max-w-5xl mx-auto space-y-8">
      <header>
        <h1 className="text-2xl font-bold text-gray-800">Ajustes de administración</h1>
        <p className="text-sm text-gray-500 mt-1">Configura el contacto y el calendario del establecimiento.</p>
      </header>

      {message && (
        <div role="status" className="p-3 bg-purple-50 border border-purple-200 text-purple-800 rounded text-sm">
          {message}
        </div>
      )}

      <section className="bg-white p-5 rounded-xl shadow border border-gray-200">
        <h2 className="text-lg font-bold text-gray-800 mb-1">Contacto por WhatsApp</h2>
        <p className="text-sm text-gray-500 mb-4">
          Este número recibirá las consultas de los clientes. Incluye el código de país, solo con dígitos.
        </p>
        <form onSubmit={handleSaveWhatsappNumber} className="flex flex-col sm:flex-row gap-3 sm:items-end">
          <div className="flex-1">
            <label htmlFor="whatsapp-contact-number" className="block text-xs font-bold text-gray-700 uppercase mb-1">
              Número de WhatsApp
            </label>
            <input
              id="whatsapp-contact-number"
              type="tel"
              inputMode="numeric"
              autoComplete="tel"
              required
              minLength={8}
              maxLength={15}
              pattern="[0-9]{8,15}"
              title="Ingresa entre 8 y 15 dígitos, incluyendo el código de país."
              value={whatsappNumber}
              onChange={(event) => setWhatsappNumber(event.target.value.replace(/\D/g, ""))}
              placeholder="5493886000000"
              disabled={loadingNumber || !settingsLoaded}
              className="w-full px-4 py-3 border border-gray-300 rounded-xl text-gray-900 text-sm focus:ring-2 focus:ring-purple-600 focus:outline-none disabled:bg-gray-100"
            />
            <p className="text-xs text-gray-400 mt-1">Ejemplo Argentina: 5493886000000</p>
          </div>
          <button
            type="submit"
            disabled={loadingNumber || !settingsLoaded || savingNumber}
            className="min-h-11 px-5 py-3 bg-purple-700 text-white rounded-xl font-bold hover:bg-purple-800 transition-colors disabled:opacity-50"
          >
            {loadingNumber ? "Cargando..." : savingNumber ? "Guardando..." : "Guardar número"}
          </button>
        </form>
      </section>

      <section className="bg-white p-5 rounded-xl shadow border border-gray-200">
        <h2 className="text-lg font-bold text-gray-800 mb-1">Calendario vinculado</h2>
        <p className="text-sm text-gray-500 mb-4">
          Pega un enlace de Google Calendar (incrustado o iCal público). El calendario debe ser público para sincronizar sus eventos.
        </p>
        <form onSubmit={handleSaveCalendarLink} className="flex flex-col sm:flex-row gap-3 sm:items-end">
          <div className="flex-1">
            <label htmlFor="google-calendar-link" className="block text-xs font-bold text-gray-700 uppercase mb-1">
              Enlace de Google Calendar
            </label>
            <input
              id="google-calendar-link"
              type="url"
              autoComplete="url"
              required
              value={calendarLink}
              onChange={(event) => setCalendarLink(event.target.value)}
              placeholder="https://calendar.google.com/calendar/embed?src=..."
              disabled={loadingCalendarLink || savingCalendarLink}
              className="w-full px-4 py-3 border border-gray-300 rounded-xl text-gray-900 text-sm focus:ring-2 focus:ring-purple-600 focus:outline-none disabled:bg-gray-100"
            />
          </div>
          <button
            type="submit"
            disabled={loadingCalendarLink || savingCalendarLink}
            className="min-h-11 px-5 py-3 bg-purple-700 text-white rounded-xl font-bold hover:bg-purple-800 transition-colors disabled:opacity-50"
          >
            {loadingCalendarLink ? "Cargando..." : savingCalendarLink ? "Guardando..." : "Guardar calendario"}
          </button>
        </form>
      </section>
    </div>
  );
};

export default AdminSettings;
