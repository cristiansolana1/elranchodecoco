import React, { useState, useEffect, useCallback, useRef } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../hooks/useAuth";
import {
  crearReserva,
  obtenerReservas,
  bloquearFecha,
  liberarFecha,
  obtenerFechasBloqueadas,
  obtenerNumeroWhatsApp
} from "../services/firebase";
import { obtenerEventosGoogleCalendar } from "../services/googleCalendar";
import {
  calcularPresupuesto,
  generarEnlaceWhatsApp,
  CONFIG_BASE
} from "../services/pricingEngine";

const PENDING_CALENDAR_DATE_KEY = "rancho_pending_calendar_date";

const obtenerClaveFecha = (fecha) =>
  `${fecha.getFullYear()}-${(fecha.getMonth() + 1).toString().padStart(2, "0")}-${fecha.getDate().toString().padStart(2, "0")}`;

const estadoVisiblePorEstado = {
  disponible: "disponible",
  consultar: "disponible",
  desconocido: "bloqueado",
  pendiente: "bloqueado",
  reservado: "reservado",
  bloqueado: "bloqueado"
};

export function obtenerEstadoVisible(estado) {
  return estadoVisiblePorEstado[estado] || "bloqueado";
}

const etiquetasEstado = {
  disponible: "Disponible",
  reservado: "Reservado",
  bloqueado: "Bloqueado"
};

const etiquetasCortasEstado = {
  disponible: "Disp.",
  reservado: "Reserv.",
  bloqueado: "Bloq."
};

export function puedeNavegarAlMes(fechaBase, offset, today = new Date()) {
  const mesDestino = new Date(fechaBase.getFullYear(), fechaBase.getMonth() + offset, 1);
  const mesActual = new Date(today.getFullYear(), today.getMonth(), 1);
  return mesDestino >= mesActual;
}

export function generarDiasDelMes(
  fechaBase,
  reservasList = [],
  fechasBloqueadasList = [],
  googleEventsList = [],
  { isAdmin = false, availabilityLoadedSuccessfully = false, today = new Date() } = {}
) {
  const año = fechaBase.getFullYear();
  const mes = fechaBase.getMonth();

  const primerDia = new Date(año, mes, 1);
  const diaSemana = (primerDia.getDay() + 6) % 7; // Lunes=0, Dom=6

  const dias = [];
  for (let i = 0; i < diaSemana; i++) {
    dias.push(null);
  }

  const totalDias = new Date(año, mes + 1, 0).getDate();
  const hoyStr = obtenerClaveFecha(today);
  const inicioHoy = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();

  for (let d = 1; d <= totalDias; d++) {
    const fechaObj = new Date(año, mes, d);
    const key = `${año}-${(mes + 1).toString().padStart(2, '0')}-${d.toString().padStart(2, '0')}`;
    const timeDia = fechaObj.getTime();
    if (timeDia < inicioHoy) {
      dias.push(null);
      continue;
    }

    const esBloqueadoFirestore = fechasBloqueadasList.some(f => f.date === key || f.id === key);
    const gEventRelacionado = googleEventsList.find(ge => ge.dateKeys && ge.dateKeys.includes(key));
    const reservaRelacionada = reservasList.find(r => {
      if (r.status === "CANCELADA") return false;
      const inicio = new Date(r.startDate).setHours(0,0,0,0);
      const fin = new Date(r.endDate).setHours(23,59,59,999);
      return timeDia >= inicio && timeDia <= fin;
    });

    let estado = "disponible";
    let fuente = null;

    if (gEventRelacionado) {
      estado = "bloqueado";
      fuente = "Google Calendar";
    } else if (esBloqueadoFirestore) {
      estado = "bloqueado";
      fuente = "Administración";
    } else if (reservaRelacionada) {
      estado = reservaRelacionada.status === "CONFIRMADA" ? "reservado" : "pendiente";
    } else if (!availabilityLoadedSuccessfully) {
      estado = "desconocido";
    } else if (!isAdmin) {
      estado = "consultar";
    }

    dias.push({
      dia: d,
      fecha: key,
      fechaObj,
      estado,
      fuente,
      gEvent: gEventRelacionado,
      reserva: reservaRelacionada,
      isToday: key === hoyStr
    });
  }

  return dias;
}

const Calendar = ({ showHeader = true }) => {
  const { user, loading: authLoading } = useAuth();
  const isAdmin = user?.role === "admin";

  const [mesActual, setMesActual] = useState(new Date());
  const [hoyActual, setHoyActual] = useState(() => new Date());
  const [diasMes, setDiasMes] = useState(() => generarDiasDelMes(new Date()));
  const [seleccionado, setSeleccionado] = useState(null);
  const [reservas, setReservas] = useState([]);
  const [fechasBloqueadas, setFechasBloqueadas] = useState([]);
  const [googleEvents, setGoogleEvents] = useState([]);
  const [whatsappNumber, setWhatsappNumber] = useState(CONFIG_BASE.whatsappNumber);
  // Formulario de reserva & presupuesto dinámico
  const [notes, setNotes] = useState("");
  const [presupuestoActual, setPresupuestoActual] = useState(null);
  const [mensajeStatus, setMensajeStatus] = useState("");
  const [loadingAction, setLoadingAction] = useState(false);
  const [loadingAvailability, setLoadingAvailability] = useState(true);
  const [availabilityError, setAvailabilityError] = useState("");
  const [focusFechaPendiente, setFocusFechaPendiente] = useState(null);
  const dayButtonRefs = useRef(new Map());

  useEffect(() => {
    let active = true;
    obtenerNumeroWhatsApp()
      .then((number) => {
        if (active && number) setWhatsappNumber(number);
      })
      .catch((error) => {
        console.error("No se pudo cargar el número de WhatsApp:", error);
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const ahora = new Date();
    const proximoDia = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate() + 1);
    const timer = window.setTimeout(() => setHoyActual(new Date()), proximoDia.getTime() - ahora.getTime() + 50);
    return () => window.clearTimeout(timer);
  }, [hoyActual]);

  const cargarDatos = useCallback(async () => {
    setLoadingAvailability(true);
    setAvailabilityError("");
    const results = await Promise.allSettled([
      obtenerFechasBloqueadas(),
      user ? obtenerReservas(isAdmin ? null : user.uid) : Promise.resolve([]),
      obtenerEventosGoogleCalendar()
    ]);
    const errors = [];

    results.forEach((result, index) => {
      if (result.status === "rejected") {
        const source = ["bloqueos", "reservas", "Google Calendar"][index];
        console.error(`No se pudo cargar ${source}:`, result.reason);
        errors.push(source);
        return;
      }

      const value = result.value || [];
      if (index === 0) setFechasBloqueadas(value);
      if (index === 1) setReservas(value);
      if (index === 2) setGoogleEvents(value);
    });

    if (errors.length > 0) {
      setAvailabilityError("No pudimos verificar toda la disponibilidad. Actualiza para volver a intentarlo.");
    }
    setLoadingAvailability(false);
  }, [user, isAdmin]);

  useEffect(() => {
    if (!authLoading) cargarDatos();
  }, [authLoading, cargarDatos]);

  // Recalcular días del mes al cambiar mes, reservas, bloqueos o eventos de Google
  useEffect(() => {
    const nuevosDias = generarDiasDelMes(mesActual, reservas, fechasBloqueadas, googleEvents, {
      isAdmin,
      availabilityLoadedSuccessfully: !loadingAvailability && !availabilityError,
      today: hoyActual
    });
    setDiasMes(nuevosDias);
    setSeleccionado((current) =>
      current ? nuevosDias.find((day) => day?.fecha === current.fecha) || null : null
    );
  }, [mesActual, reservas, fechasBloqueadas, googleEvents, isAdmin, loadingAvailability, availabilityError, hoyActual]);

  useEffect(() => {
    if (authLoading || loadingAvailability) return;
    const pendingDate = sessionStorage.getItem(PENDING_CALENDAR_DATE_KEY);
    if (!pendingDate) return;
    if (pendingDate < obtenerClaveFecha(hoyActual)) {
      sessionStorage.removeItem(PENDING_CALENDAR_DATE_KEY);
      return;
    }
    const pendingDay = diasMes.find((day) => day?.fecha === pendingDate);
    if (pendingDay) {
      setSeleccionado(pendingDay);
      sessionStorage.removeItem(PENDING_CALENDAR_DATE_KEY);
    }
  }, [authLoading, loadingAvailability, diasMes, hoyActual]);

  useEffect(() => {
    if (!focusFechaPendiente) return;
    const button = dayButtonRefs.current.get(focusFechaPendiente);
    if (button) {
      button.focus();
      setFocusFechaPendiente(null);
    }
  }, [diasMes, focusFechaPendiente]);

  // Actualizar presupuesto al seleccionar fecha
  useEffect(() => {
    if (seleccionado && seleccionado.fechaObj) {
      const presupuesto = calcularPresupuesto(seleccionado.fechaObj);
      setPresupuestoActual(presupuesto);
    } else {
      setPresupuestoActual(null);
    }
  }, [seleccionado]);

  const cambiarMes = (offset) => {
    if (!puedeNavegarAlMes(mesActual, offset)) return;
    const nuevoMes = new Date(mesActual.getFullYear(), mesActual.getMonth() + offset, 1);
    setMesActual(nuevoMes);
    setSeleccionado(null);
    setMensajeStatus("");
  };

  const handleSeleccionar = (diaItem) => {
    if (!diaItem) return;
    if (user) {
      sessionStorage.removeItem(PENDING_CALENDAR_DATE_KEY);
    } else {
      sessionStorage.setItem(PENDING_CALENDAR_DATE_KEY, diaItem.fecha);
    }
    setSeleccionado(diaItem);
    setMensajeStatus("");
  };

  const handleNavegacionTeclado = (event, diaItem) => {
    const desplazamientos = {
      ArrowLeft: -1,
      ArrowRight: 1,
      ArrowUp: -7,
      ArrowDown: 7
    };
    let fechaDestino = new Date(diaItem.fechaObj);

    if (desplazamientos[event.key]) {
      fechaDestino.setDate(fechaDestino.getDate() + desplazamientos[event.key]);
    } else if (event.key === "Home" || event.key === "End") {
      const desdeLunes = (fechaDestino.getDay() + 6) % 7;
      fechaDestino.setDate(fechaDestino.getDate() - desdeLunes + (event.key === "End" ? 6 : 0));
    } else {
      return;
    }

    event.preventDefault();
    const hoy = new Date();
    const inicioHoy = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());
    if (fechaDestino < inicioHoy) {
      if (event.key === "Home") {
        fechaDestino = inicioHoy;
      } else {
        return;
      }
    }
    const desplazamientoMeses =
      (fechaDestino.getFullYear() - mesActual.getFullYear()) * 12 +
      fechaDestino.getMonth() - mesActual.getMonth();
    if (!puedeNavegarAlMes(mesActual, desplazamientoMeses, hoy)) {
      return;
    }
    const fechaDestinoKey = obtenerClaveFecha(fechaDestino);
    if (fechaDestino.getMonth() !== mesActual.getMonth() || fechaDestino.getFullYear() !== mesActual.getFullYear()) {
      setFocusFechaPendiente(fechaDestinoKey);
      setMesActual(new Date(fechaDestino.getFullYear(), fechaDestino.getMonth(), 1));
      setSeleccionado(null);
      return;
    }
    dayButtonRefs.current.get(fechaDestinoKey)?.focus();
  };

  const handleIrAHoy = () => {
    const hoy = new Date();
    setHoyActual(hoy);
    setMesActual(hoy);
    setSeleccionado(null);
    setMensajeStatus("");
  };

  const handleSolicitarReserva = async (e) => {
    e.preventDefault();
    if (!user) {
      setMensajeStatus("Debes iniciar sesión para solicitar una reserva.");
      return;
    }
    if (!seleccionado || !presupuestoActual) return;
    if (seleccionado.isPast || seleccionado.estado === "desconocido") return;

    setLoadingAction(true);
    try {
      await crearReserva({
        userId: user.uid,
        userEmail: user.email,
        propertyId: "elranchodecoco",
        startDate: seleccionado.fechaObj.getTime(),
        endDate: seleccionado.fechaObj.getTime() + (6 * 60 * 60 * 1000), // Bloque 6hs
        notes: notes.trim(),
        totalArs: presupuestoActual.totalArs,
        depositArs: presupuestoActual.depositArs,
        balanceArs: presupuestoActual.balanceArs,
        status: "PENDIENTE",
        createdAt: new Date().getTime()
      });

      setMensajeStatus("Solicitud registrada. Te confirmaremos la fecha.");
      setNotes("");
      await cargarDatos();
    } catch (err) {
      console.error(err);
      setMensajeStatus("Error al solicitar reserva: " + err.message);
    } finally {
      setLoadingAction(false);
    }
  };

  const handleToggleBloqueoAdmin = async () => {
    if (!seleccionado || !isAdmin) return;
    setLoadingAction(true);

    try {
      if (seleccionado.estado === "bloqueado") {
        await liberarFecha(seleccionado.fecha);
        setMensajeStatus(`Fecha ${seleccionado.fecha} liberada.`);
      } else {
        await bloquearFecha(seleccionado.fecha, "Bloqueado por Administrador");
        setMensajeStatus(`Fecha ${seleccionado.fecha} bloqueada.`);
      }
      await cargarDatos();
    } catch (err) {
      console.error(err);
      setMensajeStatus("Error al cambiar estado de fecha: " + err.message);
    } finally {
      setLoadingAction(false);
    }
  };

  const mesAnteriorDeshabilitado = !puedeNavegarAlMes(mesActual, -1, hoyActual);

  return (
    <div className="p-4 max-w-4xl mx-auto space-y-6">
      {/* Header opcional */}
      {showHeader && (
        <header className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
          <div>
            <span className="text-xs font-bold tracking-wider text-purple-700 uppercase bg-purple-50 px-2.5 py-1 rounded-full">
              Salón de Eventos
            </span>
            <h1 className="text-2xl font-black text-gray-900 mt-2">El Rancho de Coco</h1>
            <p className="text-sm text-gray-500 mt-1">
              Alquiler diurno (09:00 a 21:00 hs) • Pileta, quincho y parrillas en Ledesma, Jujuy
            </p>
          </div>
        </header>
      )}

      <>
      {/* Navegación de Meses + Ir a Hoy */}
        <div className="flex flex-wrap items-center justify-between bg-white px-4 sm:px-5 py-3.5 rounded-2xl border border-gray-100 shadow-sm gap-3">
            <button
              type="button"
              onClick={() => cambiarMes(-1)}
              aria-label="Mes anterior"
              title={mesAnteriorDeshabilitado ? "No se pueden consultar meses anteriores" : "Ver mes anterior"}
              disabled={mesAnteriorDeshabilitado}
              className="min-h-11 px-2 sm:px-3 border border-gray-200 rounded-xl hover:bg-gray-50 font-bold text-xs text-gray-700 transition-colors disabled:cursor-not-allowed disabled:opacity-40"
            >
              &larr; <span>Anterior</span>
            </button>
            <div className="flex items-center gap-2 sm:gap-3">
              <h2 className="text-base font-black text-gray-800 capitalize" aria-live="polite">
                {mesActual.toLocaleDateString('es-AR', { month: 'long', year: 'numeric' })}
              </h2>
              <button
                type="button"
                onClick={handleIrAHoy}
                className="min-h-11 text-xs bg-purple-50 text-purple-700 font-bold px-3 rounded-lg hover:bg-purple-100 transition-colors"
              >
                Hoy
              </button>
        </div>
            <button
              type="button"
              onClick={() => cambiarMes(1)}
              aria-label="Mes siguiente"
              className="min-h-11 px-2 sm:px-3 border border-gray-200 rounded-xl hover:bg-gray-50 font-bold text-xs text-gray-700 transition-colors"
            >
              <span>Siguiente</span> &rarr;
            </button>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3" aria-live="polite">
            <p role="status" className="text-sm text-gray-600">
              {loadingAvailability
                ? "Consultando fechas..."
                : isAdmin
                  ? "Disponibilidad actualizada."
                  : "Las fechas requieren confirmación."}
            </p>
            <button
              type="button"
              onClick={cargarDatos}
              disabled={loadingAvailability}
              className="min-h-11 px-4 rounded-xl border border-purple-200 text-purple-800 font-bold text-sm hover:bg-purple-50 disabled:opacity-50"
            >
              {loadingAvailability ? "Actualizando..." : "Actualizar disponibilidad"}
            </button>
          </div>
          {availabilityError && (
            <div role="alert" className="p-4 rounded-xl border border-amber-300 bg-amber-50 text-amber-950 text-sm">
              {availabilityError} Las fechas sin verificar no se muestran como disponibles.
            </div>
          )}

          {/* Leyenda de colores refinada */}
          <div className="grid grid-cols-3 gap-2 sm:gap-3 bg-white p-3 sm:p-4 rounded-2xl border border-gray-100 shadow-sm text-xs sm:text-sm font-semibold text-gray-700">
            <div className="flex items-center gap-2">
              <span className="w-3.5 h-3.5 shrink-0 rounded-full bg-emerald-500 shadow-sm inline-block" aria-hidden="true"></span>
              <span>Disponible</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-3.5 h-3.5 shrink-0 rounded-full bg-rose-500 shadow-sm inline-block" aria-hidden="true"></span>
              <span>Reservado</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-3.5 h-3.5 shrink-0 rounded-full bg-gray-500 shadow-sm inline-block" aria-hidden="true"></span>
              <span>Bloqueado</span>
            </div>
          </div>

          {/* Grilla del Calendario */}
          <div role="region" aria-label="Calendario de disponibilidad">
          <p id="calendar-keyboard-help" className="sr-only">
            Usa las flechas para moverte por los días, Inicio o Fin para ir al inicio o al final de la semana, y Enter para elegir una fecha.
          </p>
          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-3 sm:p-5">
            <div className="grid grid-cols-7 gap-1 sm:gap-2 text-center font-bold text-xs text-gray-600 mb-3">
              <div aria-label="Lunes">Lun</div>
              <div aria-label="Martes">Mar</div>
              <div aria-label="Miércoles">Mié</div>
              <div aria-label="Jueves">Jue</div>
              <div aria-label="Viernes">Vie</div>
              <div aria-label="Sábado">Sáb</div>
              <div aria-label="Domingo">Dom</div>
            </div>

            <div className="grid grid-cols-7 gap-1 sm:gap-2" style={{ minHeight: "300px" }}>
              {diasMes.map((diaItem, index) => {
                if (!diaItem) {
                  return <div key={`empty-${index}`} aria-hidden="true" className="bg-gray-50/50 rounded-xl h-12 sm:h-14"></div>;
                }

                const isSelected = seleccionado?.fecha === diaItem.fecha;
                const estadoVisible = obtenerEstadoVisible(diaItem.estado);
                const bgClass = {
                  disponible: "bg-emerald-50 hover:bg-emerald-100 border-emerald-300 text-emerald-950",
                  reservado: "bg-rose-50 hover:bg-rose-100 border-rose-300 text-rose-950",
                  bloqueado: "bg-gray-100 border-gray-300 text-gray-700"
                }[estadoVisible];
                const fechaLegible = diaItem.fechaObj.toLocaleDateString("es-AR", {
                  weekday: "long",
                  day: "numeric",
                  month: "long",
                  year: "numeric"
                });

                return (
                  <button
                    key={diaItem.fecha}
                    type="button"
                    ref={(element) => {
                      if (element) dayButtonRefs.current.set(diaItem.fecha, element);
                      else dayButtonRefs.current.delete(diaItem.fecha);
                    }}
                    onClick={() => handleSeleccionar(diaItem)}
                    onKeyDown={(event) => handleNavegacionTeclado(event, diaItem)}
                    aria-label={`${fechaLegible}: ${etiquetasEstado[estadoVisible]}${diaItem.fuente ? `, ${diaItem.fuente}` : ""}${diaItem.isToday ? ", hoy" : ""}`}
                    title={etiquetasEstado[estadoVisible]}
                    aria-pressed={isSelected}
                    aria-describedby="calendar-keyboard-help"
                    className={`min-w-0 h-12 sm:h-14 border rounded-xl flex flex-col items-center justify-center relative transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-purple-700 focus-visible:ring-offset-2 ${bgClass} ${isSelected ? 'ring-2 ring-purple-700 ring-offset-2 font-bold shadow-md' : ''} ${diaItem.isToday ? 'border-2 border-purple-700' : ''}`}
                  >
                    <span className="text-sm font-bold">{diaItem.dia}</span>
                    <span aria-hidden="true" className="max-w-full truncate px-0.5 text-[8px] sm:text-[9px] font-bold">
                      {etiquetasCortasEstado[estadoVisible]}
                    </span>
                    {diaItem.isToday && (
                      <span aria-hidden="true" className="absolute top-0.5 right-1 text-[7px] font-black uppercase">
                        Hoy
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
          </div>

          {/* Panel de presupuesto y reserva en vivo */}
          {seleccionado && presupuestoActual && (
            <div className="p-6 bg-white rounded-2xl shadow-lg border border-purple-100 space-y-6 transition-all animate-fade-in">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b pb-4 gap-2">
                <div>
                  <span className="text-xs font-bold text-purple-700 bg-purple-50 px-2.5 py-1 rounded-md uppercase">
                    {presupuestoActual.categoriaNombre}
                  </span>
                  <h3 className="text-xl font-black text-gray-900 mt-2">
                    {presupuestoActual.fechaLegible}
                  </h3>
                  <p className="text-xs text-gray-500 mt-0.5">
                    ⏱️ Horario diurno: {presupuestoActual.timeSlot}
                  </p>
                  <p className="mt-2 text-sm font-bold text-purple-800">
                    {etiquetasEstado[obtenerEstadoVisible(seleccionado.estado)]}
                  </p>
                </div>
                <div className="text-left sm:text-right">
                  <span className="text-xs text-gray-400 block font-medium">Total Estancia (6 hs)</span>
                  <span className="text-2xl font-black text-purple-900">{presupuestoActual.totalArsFormatted}</span>
                </div>
              </div>

              {/* Desglose Limpio de Precios (Regla de Oro: Sin porcentajes ni fórmulas) */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 bg-gray-50 p-4 rounded-xl border border-gray-100 text-sm">
                <div>
                  <span className="text-xs text-gray-500 block font-medium">Seña / Depósito de Garantía</span>
                  <span className="font-bold text-gray-800 text-base">{presupuestoActual.depositArsFormatted}</span>
                  <span className="text-[11px] text-gray-400 block">Bloquea fecha / Reintegrable</span>
                </div>
                <div>
                  <span className="text-xs text-gray-500 block font-medium">Saldo restante en el predio</span>
                  <span className="font-bold text-gray-800 text-base">{presupuestoActual.balanceArsFormatted}</span>
                  <span className="text-[11px] text-gray-400 block">A abonar al ingresar</span>
                </div>
                <div>
                  <span className="text-xs text-gray-500 block font-medium">Validez del presupuesto</span>
                  <span className="font-bold text-purple-700 text-base">{presupuestoActual.validityHours} horas</span>
                  <span className="text-[11px] text-gray-400 block">Para confirmar la seña</span>
                </div>
              </div>

              {/* Servicios incluidos y restricciones */}
              <div className="space-y-2 text-xs text-gray-600 bg-purple-50/50 p-4 rounded-xl border border-purple-100">
                <p className="font-bold text-purple-900">✨ Incluye:</p>
                <ul className="list-disc list-inside grid grid-cols-1 sm:grid-cols-2 gap-1">
                  {presupuestoActual.includes.map((inc, i) => (
                    <li key={i}>{inc}</li>
                  ))}
                </ul>
                <p className="font-bold text-rose-800 mt-2">⚠️ Restricciones:</p>
                <ul className="list-disc list-inside text-rose-700">
                  {presupuestoActual.restrictions.map((res, i) => (
                    <li key={i}>{res}</li>
                  ))}
                </ul>
              </div>

              {mensajeStatus && (
                <div role="status" aria-live="polite" className="p-3.5 bg-purple-50 border border-purple-200 text-purple-900 text-sm font-medium rounded-xl">
                  {mensajeStatus}
                </div>
              )}

              {isAdmin ? (
                <div className="flex items-center gap-4 pt-2">
                  <button
                    type="button"
                    disabled={loadingAction || loadingAvailability || seleccionado.estado === "desconocido" || seleccionado.isPast}
                    onClick={handleToggleBloqueoAdmin}
                    className={`px-5 py-2.5 rounded-xl text-white font-bold text-sm transition-colors shadow-sm ${seleccionado.estado === 'bloqueado' ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-rose-600 hover:bg-rose-700'}`}
                  >
                    {seleccionado.estado === 'bloqueado' ? 'Liberar Fecha en Web' : 'Bloquear Fecha en Web'}
                  </button>
                  {seleccionado.estado === "desconocido" && (
                    <button
                      type="button"
                      onClick={cargarDatos}
                      className="px-4 py-2.5 rounded-xl border border-purple-200 text-purple-800 font-bold text-sm"
                    >
                      Reintentar consulta
                    </button>
                  )}
                </div>
              ) : ["bloqueado", "pendiente", "reservado", "pasado"].includes(seleccionado.estado) ? (
                <div className="p-4 bg-gray-50 border rounded-xl text-center text-sm text-gray-700">
                  {seleccionado.estado === "pasado"
                    ? "No se pueden solicitar fechas pasadas."
                    : seleccionado.fuente === "Google Calendar"
                      ? "Esta fecha se encuentra reservada o bloqueada en el Google Calendar oficial."
                      : "Esta fecha no está disponible para nuevas solicitudes."}
                </div>
              ) : seleccionado.estado === "desconocido" ? (
                <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl space-y-3 text-sm text-amber-950">
                  <p>No pudimos verificar esta fecha. Actualiza el calendario o consulta por WhatsApp antes de continuar.</p>
                  <div className="flex flex-col sm:flex-row gap-3">
                    <button
                      type="button"
                      onClick={cargarDatos}
                      disabled={loadingAvailability}
                      className="min-h-11 px-4 rounded-xl border border-amber-300 font-bold disabled:opacity-50"
                    >
                      {loadingAvailability ? "Actualizando..." : "Reintentar consulta"}
                    </button>
                    <a
                      href={generarEnlaceWhatsApp(presupuestoActual, notes, whatsappNumber)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-11 px-4 rounded-xl bg-emerald-700 text-white font-bold flex items-center justify-center"
                    >
                      Consultar por WhatsApp
                    </a>
                  </div>
                </div>
              ) : !user ? (
                <div className="p-4 bg-sky-50 border border-sky-200 rounded-xl space-y-3 text-sm text-sky-950">
                  <p>La disponibilidad se confirma al revisar la solicitud. Inicia sesión para pedir esta fecha; aún no queda reservada.</p>
                  <div className="flex flex-col sm:flex-row gap-3">
                    <Link
                      to="/login"
                      className="min-h-11 px-4 rounded-xl bg-purple-700 text-white font-bold flex items-center justify-center"
                    >
                      Iniciar sesión para solicitar
                    </Link>
                    <a
                      href={generarEnlaceWhatsApp(presupuestoActual, notes, whatsappNumber)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-11 px-4 rounded-xl bg-emerald-700 text-white font-bold flex items-center justify-center"
                    >
                      Consultar por WhatsApp
                    </a>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleSolicitarReserva} className="space-y-4 max-w-lg">
                  {seleccionado.estado === "consultar" && (
                    <p className="p-3 rounded-xl bg-sky-50 border border-sky-200 text-sky-950 text-sm">
                      Las reservas de otros clientes son privadas. Confirmaremos la disponibilidad al revisar tu solicitud; enviarla no reserva la fecha.
                    </p>
                  )}
                  <div>
                    <label htmlFor="calendar-notes" className="block text-xs font-bold text-gray-700 mb-1">
                      Notas o requerimientos especiales (opcional)
                    </label>
                    <textarea
                      id="calendar-notes"
                      rows={2}
                      maxLength={500}
                      value={notes}
                      onChange={(event) => setNotes(event.target.value)}
                      placeholder="Ej: Cumpleaños familiar, horario aproximado de llegada..."
                      className="w-full px-3.5 py-2.5 border rounded-xl focus:ring-2 focus:ring-purple-500 text-sm"
                    />
                    <p className="mt-1 text-xs text-gray-500">{notes.length}/500 caracteres</p>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-3 pt-2">
                    <button
                      type="submit"
                      disabled={loadingAction || loadingAvailability}
                      className="flex-1 min-h-11 px-5 py-3 bg-purple-700 text-white font-bold text-sm rounded-xl hover:bg-purple-800 transition-colors shadow-sm disabled:opacity-50"
                    >
                      {loadingAction ? "Enviando..." : "Solicitar fecha (pendiente de confirmación)"}
                    </button>
                    <a
                      href={generarEnlaceWhatsApp(presupuestoActual, notes, whatsappNumber)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex-1 min-h-11 px-5 py-3 bg-emerald-700 text-white font-bold text-sm rounded-xl hover:bg-emerald-800 transition-colors shadow-sm text-center flex items-center justify-center gap-2"
                    >
                      💬 Consultar por WhatsApp
                    </a>
                  </div>
                </form>
              )}
            </div>
          )}
      </>
    </div>
  );
};

export default Calendar;
