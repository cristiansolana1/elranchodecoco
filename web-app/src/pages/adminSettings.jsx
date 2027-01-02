import React, { useEffect, useState } from "react";
import { useAuth } from "../hooks/useAuth";
import {
  guardarNumeroWhatsApp,
  obtenerNumeroWhatsApp,
  guardarUrlGoogleCalendar,
  obtenerUrlGoogleCalendar,
  guardarConfigDolar,
  obtenerConfigDolar,
  guardarConfiguracionNegocio,
  obtenerConfiguracionNegocio
} from "../services/firebase";
import { CONFIG_BASE } from "../services/pricingEngine";
import { extraerIdCalendario, GOOGLE_CALENDAR_ID } from "../services/googleCalendar";

const AdminSettings = () => {
  const { isAdmin } = useAuth();
  const [whatsappNumber, setWhatsappNumber] = useState(CONFIG_BASE.whatsappNumber);
  const [calendarUrl, setCalendarUrl] = useState(`https://calendar.google.com/calendar/embed?src=${encodeURIComponent(GOOGLE_CALENDAR_ID)}`);

  // Estados para Dólar y Promedio
  const [tasaOficial, setTasaOficial] = useState("");
  const [tasaBlue, setTasaBlue] = useState("");
  const [promedioCalculado, setPromedioCalculado] = useState("");
  const [ultimaActualizacion, setUltimaActualizacion] = useState("");

  // Estados para Reglas de Negocio / Precios Base
  const [baseRentUsd, setBaseRentUsd] = useState(CONFIG_BASE.baseRentUsd);
  const [cleaningFeeUsd, setCleaningFeeUsd] = useState(CONFIG_BASE.cleaningFeeUsd);
  const [depositRegularArs, setDepositRegularArs] = useState(CONFIG_BASE.depositRegularArs);
  const [depositFiestasArs, setDepositFiestasArs] = useState(CONFIG_BASE.depositFiestasArs);

  const [message, setMessage] = useState("");
  const [loadingNumber, setLoadingNumber] = useState(true);
  const [loadingCalendarUrl, setLoadingCalendarUrl] = useState(true);
  const [loadingDollar, setLoadingDollar] = useState(true);
  const [loadingPricing, setLoadingPricing] = useState(true);

  const [savingNumber, setSavingNumber] = useState(false);
  const [savingCalendarUrl, setSavingCalendarUrl] = useState(false);
  const [savingDollar, setSavingDollar] = useState(false);
  const [savingPricing, setSavingPricing] = useState(false);
  const [fetchingApi, setFetchingApi] = useState(false);
  const [settingsLoaded, setSettingsLoaded] = useState(false);

  useEffect(() => {
    if (!isAdmin) return;

    let active = true;

    // Cargar WhatsApp
    obtenerNumeroWhatsApp()
      .then((number) => {
        if (active && number) setWhatsappNumber(number);
        if (active) setSettingsLoaded(true);
      })
      .catch((error) => {
        console.error("No se pudo cargar el número de WhatsApp:", error);
      })
      .finally(() => {
        if (active) setLoadingNumber(false);
      });

    obtenerUrlGoogleCalendar()
      .then((url) => {
        if (active && url) setCalendarUrl(url);
      })
      .catch((error) => {
        console.error("No se pudo cargar la URL de Google Calendar:", error);
      })
      .finally(() => {
        if (active) setLoadingCalendarUrl(false);
      });

    // Cargar Configuración de Dólar
    obtenerConfigDolar()
      .then((config) => {
        if (active && config) {
          setTasaOficial(config.tasaOficial ?? "");
          setTasaBlue(config.tasaBlue ?? "");
          setPromedioCalculado(config.promedioCalculado ?? "");
          setUltimaActualizacion(config.ultimaActualizacion ?? "");
        }
      })
      .catch((error) => {
        console.error("No se pudo cargar la configuración del dólar:", error);
      })
      .finally(() => {
        if (active) setLoadingDollar(false);
      });

    // Cargar Configuración de Precios y Reglas de Negocio
    obtenerConfiguracionNegocio()
      .then((pricing) => {
        if (active && pricing) {
          setBaseRentUsd(pricing.baseRentUsd ?? CONFIG_BASE.baseRentUsd);
          setCleaningFeeUsd(pricing.cleaningFeeUsd ?? CONFIG_BASE.cleaningFeeUsd);
          setDepositRegularArs(pricing.depositRegularArs ?? CONFIG_BASE.depositRegularArs);
          setDepositFiestasArs(pricing.depositFiestasArs ?? CONFIG_BASE.depositFiestasArs);
        }
      })
      .catch((error) => {
        console.error("No se pudo cargar la configuración de precios:", error);
      })
      .finally(() => {
        if (active) setLoadingPricing(false);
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

  const handleSaveCalendarUrl = async (event) => {
    event.preventDefault();
    let calendarId;
    try {
      calendarId = extraerIdCalendario(calendarUrl);
    } catch (error) {
      setMessage(error.message);
      return;
    }

    setSavingCalendarUrl(true);
    try {
      await guardarUrlGoogleCalendar(calendarUrl.trim());
      setMessage(`Calendario destino guardado correctamente (${calendarId}).`);
    } catch (error) {
      setMessage("Error al guardar el calendario destino: " + error.message);
    } finally {
      setSavingCalendarUrl(false);
    }
  };

  // Función para consultar DolarAPI automáticamente
  const handleFetchDolarAPI = async () => {
    setFetchingApi(true);
    setMessage("");
    try {
      const response = await fetch("https://dolarapi.com/v1/dolares");
      if (!response.ok) throw new Error("No se pudo conectar con DolarAPI");

      const data = await response.json();

      const oficial = data.find(d => d.casa === "oficial")?.venta || 0;
      const blue = data.find(d => d.casa === "blue")?.venta || 0;

      setTasaOficial(oficial);
      setTasaBlue(blue);

      const valoresValidos = [oficial, blue].filter(v => v > 0);
      const promedio = valoresValidos.length > 0
        ? valoresValidos.reduce((acc, v) => acc + v, 0) / valoresValidos.length
        : 0;

      const promedioRedondeado = Number(promedio.toFixed(2));
      setPromedioCalculado(promedioRedondeado);

      const fechaActual = new Date().toLocaleString("es-AR", { hour12: false, timeZone: "America/Argentina/Jujuy" });
      setUltimaActualizacion(fechaActual);

      setMessage("Cotización obtenida y promedio calculated exitosamente desde DolarAPI.");
    } catch (error) {
      setMessage("Error al obtener cotización automática: " + error.message);
    } finally {
      setFetchingApi(false);
    }
  };

  const handleSaveDollarSettings = async (event) => {
    event.preventDefault();
    setSavingDollar(true);
    try {
      const payload = {
        tasaOficial: Number(tasaOficial) || 0,
        tasaBlue: Number(tasaBlue) || 0,
        promedioCalculado: Number(promedioCalculado) || 0,
        ultimaActualizacion: ultimaActualizacion || new Date().toLocaleString("es-AR", { hour12: false, timeZone: "America/Argentina/Jujuy" })
      };
      await guardarConfigDolar(payload);
      setMessage("Configuración del dólar guardada correctamente.");
    } catch (error) {
      setMessage("Error al guardar la cotización del dólar: " + error.message);
    } finally {
      setSavingDollar(false);
    }
  };

  const handleSavePricingSettings = async (event) => {
    event.preventDefault();
    const pricing = {
      baseRentUsd: Number(baseRentUsd),
      cleaningFeeUsd: Number(cleaningFeeUsd),
      depositRegularArs: Number(depositRegularArs),
      depositFiestasArs: Number(depositFiestasArs)
    };

    if (
      !Number.isFinite(pricing.baseRentUsd) ||
      pricing.baseRentUsd <= 0 ||
      !Number.isFinite(pricing.cleaningFeeUsd) ||
      pricing.cleaningFeeUsd <= 0 ||
      !Number.isFinite(pricing.depositRegularArs) ||
      pricing.depositRegularArs < 10000 ||
      !Number.isFinite(pricing.depositFiestasArs) ||
      pricing.depositFiestasArs <= 0
    ) {
      setMessage("Alquiler Base y Limpieza deben ser mayores a 0; Seña Regular debe ser al menos $10.000 y Seña Fiestas mayor a 0.");
      return;
    }

    setSavingPricing(true);
    try {
      await guardarConfiguracionNegocio(pricing);
      setMessage("Matriz de precios y reglas de negocio actualizadas correctamente.");
    } catch (error) {
      setMessage("Error al guardar la configuración de precios: " + error.message);
    } finally {
      setSavingPricing(false);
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
        <p className="text-sm text-gray-500 mt-1">Configura parámetros económicos, cotización, contacto y calendario del establecimiento.</p>
      </header>

      {message && (
        <div role="status" className="p-3 bg-purple-50 border border-purple-200 text-purple-800 rounded text-sm">
          {message}
        </div>
      )}

      {/* Sección Cotización y Promedio del Dólar */}
      <section className="bg-white p-5 rounded-xl shadow border border-gray-200">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-4 gap-3">
          <div>
            <h2 className="text-lg font-bold text-gray-800 mb-1">Cotización del Dólar y Promedio</h2>
            <p className="text-sm text-gray-500">
              Sincroniza automáticamente los valores desde DolarAPI o ajústalos manualmente.
            </p>
          </div>
          <button
            type="button"
            onClick={handleFetchDolarAPI}
            disabled={fetchingApi}
            className="px-4 py-2.5 bg-emerald-600 text-white rounded-xl font-bold text-sm hover:bg-emerald-700 transition-colors disabled:opacity-50 flex items-center gap-2"
          >
            {fetchingApi ? "Consultando..." : "🔄 Actualizar desde DolarAPI"}
          </button>
        </div>

        <form onSubmit={handleSaveDollarSettings} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="tasa-oficial" className="block text-xs font-bold text-gray-700 uppercase mb-1">
                Cotización Dólar Oficial
              </label>
              <input
                id="tasa-oficial"
                type="number"
                step="0.01"
                value={tasaOficial}
                onChange={(e) => setTasaOficial(e.target.value)}
                placeholder="0.00"
                className="w-full px-4 py-3 border border-gray-300 rounded-xl text-gray-900 text-sm focus:ring-2 focus:ring-purple-600 focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="tasa-blue" className="block text-xs font-bold text-gray-700 uppercase mb-1">
                Cotización Dólar Blue
              </label>
              <input
                id="tasa-blue"
                type="number"
                step="0.01"
                value={tasaBlue}
                onChange={(e) => setTasaBlue(e.target.value)}
                placeholder="0.00"
                className="w-full px-4 py-3 border border-gray-300 rounded-xl text-gray-900 text-sm focus:ring-2 focus:ring-purple-600 focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="promedio-calculado" className="block text-xs font-bold text-gray-700 uppercase mb-1">
                Promedio Dólar Calculado
              </label>
              <input
                id="promedio-calculado"
                type="number"
                step="0.01"
                value={promedioCalculado}
                onChange={(e) => setPromedioCalculado(e.target.value)}
                placeholder="0.00"
                className="w-full px-4 py-3 border border-emerald-300 bg-emerald-50 rounded-xl text-emerald-900 font-bold text-sm focus:ring-2 focus:ring-emerald-600 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center pt-2 gap-3">
            <p className="text-xs text-gray-500">
              📅 Última actualización: <span className="font-semibold text-gray-700">{ultimaActualizacion || "Sin registro"}</span>
            </p>
            <button
              type="submit"
              disabled={savingDollar || loadingDollar}
              className="px-5 py-3 bg-purple-700 text-white rounded-xl font-bold hover:bg-purple-800 transition-colors disabled:opacity-50 text-sm"
            >
              {savingDollar ? "Guardando..." : "Guardar Cotización"}
            </button>
          </div>
        </form>
      </section>

      <section className="bg-white p-5 rounded-xl shadow border border-gray-200">
        <h2 className="text-lg font-bold text-gray-800 mb-1">Google Calendar destino</h2>
        <p className="text-sm text-gray-500 mb-4">
          Define a qué calendario se dirigirá el botón «Añadir a Google Calendar». La aplicación no leerá ni sincronizará eventos.
        </p>
        <form onSubmit={handleSaveCalendarUrl} className="flex flex-col sm:flex-row gap-3 sm:items-end">
          <div className="flex-1">
            <label htmlFor="google-calendar-url" className="block text-xs font-bold text-gray-700 uppercase mb-1">
              URL de Google Calendar
            </label>
            <input
              id="google-calendar-url"
              type="url"
              autoComplete="url"
              required
              value={calendarUrl}
              onChange={(event) => setCalendarUrl(event.target.value)}
              placeholder="https://calendar.google.com/calendar/embed?src=..."
              disabled={loadingCalendarUrl || savingCalendarUrl}
              className="w-full px-4 py-3 border border-gray-300 rounded-xl text-gray-900 text-sm focus:ring-2 focus:ring-purple-600 focus:outline-none disabled:bg-gray-100"
            />
            <p className="text-xs text-gray-400 mt-1">Acepta enlaces de Google Calendar con ID incluido (src o cid).</p>
          </div>
          <button
            type="submit"
            disabled={loadingCalendarUrl || savingCalendarUrl}
            className="min-h-11 px-5 py-3 bg-purple-700 text-white rounded-xl font-bold hover:bg-purple-800 transition-colors disabled:opacity-50"
          >
            {loadingCalendarUrl ? "Cargando..." : savingCalendarUrl ? "Guardando..." : "Guardar calendario"}
          </button>
        </form>
      </section>

      {/* Sección Parámetros Base y Matriz de Precios */}
      <section className="bg-white p-5 rounded-xl shadow border border-gray-200">
        <h2 className="text-lg font-bold text-gray-800 mb-1">Parámetros Base y Reglas de Precios</h2>
        <p className="text-sm text-gray-500 mb-4">
          Configura los valores base en USD y montos de seña según las reglas del establecimiento.
        </p>
        <form onSubmit={handleSavePricingSettings} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
            <div>
              <label htmlFor="base-rent-usd" className="block text-xs font-bold text-gray-700 uppercase mb-1">
                Alquiler Base (USD)
              </label>
              <input
                id="base-rent-usd"
                type="number"
                min="1"
                step="1"
                required
                value={baseRentUsd}
                onChange={(e) => setBaseRentUsd(e.target.value)}
                className="w-full px-4 py-3 border border-gray-300 rounded-xl text-gray-900 text-sm focus:ring-2 focus:ring-purple-600 focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="cleaning-fee-usd" className="block text-xs font-bold text-gray-700 uppercase mb-1">
                Limpieza Fija (USD)
              </label>
              <input
                id="cleaning-fee-usd"
                type="number"
                min="1"
                step="1"
                required
                value={cleaningFeeUsd}
                onChange={(e) => setCleaningFeeUsd(e.target.value)}
                className="w-full px-4 py-3 border border-gray-300 rounded-xl text-gray-900 text-sm focus:ring-2 focus:ring-purple-600 focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="deposit-regular-ars" className="block text-xs font-bold text-gray-700 uppercase mb-1">
                Seña Regular (ARS)
              </label>
              <input
                id="deposit-regular-ars"
                type="number"
                min="10000"
                step="1"
                required
                value={depositRegularArs}
                onChange={(e) => setDepositRegularArs(e.target.value)}
                className="w-full px-4 py-3 border border-gray-300 rounded-xl text-gray-900 text-sm focus:ring-2 focus:ring-purple-600 focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="deposit-fiestas-ars" className="block text-xs font-bold text-gray-700 uppercase mb-1">
                Seña Fiestas (ARS)
              </label>
              <input
                id="deposit-fiestas-ars"
                type="number"
                min="1"
                step="1"
                required
                value={depositFiestasArs}
                onChange={(e) => setDepositFiestasArs(e.target.value)}
                className="w-full px-4 py-3 border border-gray-300 rounded-xl text-gray-900 text-sm focus:ring-2 focus:ring-purple-600 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={savingPricing || loadingPricing}
              className="px-5 py-3 bg-purple-700 text-white rounded-xl font-bold hover:bg-purple-800 transition-colors disabled:opacity-50 text-sm"
            >
              {savingPricing ? "Guardando..." : "Guardar Parámetros de Precios"}
            </button>
          </div>
        </form>
      </section>

      {/* Sección WhatsApp */}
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

    </div>
  );
};

export default AdminSettings;
