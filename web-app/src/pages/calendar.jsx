import React, { useState, useEffect, useCallback, useRef, useMemo } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../hooks/useAuth";
import {
  obtenerReservasDelPeriodo,
  bloquearFecha,
  liberarFecha,
  obtenerFechasBloqueadas,
  obtenerNumeroWhatsApp,
  registrarConsultaWhatsApp,
  obtenerConsultasPeriodo,
  obtenerConfigDolar,
  obtenerConfiguracionNegocio
} from "../services/firebase";
import {
  calcularPresupuesto,
  generarEnlaceWhatsApp,
  formatARS,
  CONFIG_BASE
} from "../services/pricingEngine";

const PENDING_CALENDAR_DATE_KEY = "rancho_pending_calendar_date";

const OPCIONES_HORA_INICIO = ["09:00", "10:00", "11:00", "12:00", "13:00", "14:00", "15:00"];

const obtenerOpcionesHoraFin = (start, permiteHoraExtra = true) => {
  const startHour = parseInt(String(start || "09:00").split(":")[0], 10);
  const minEndHour = startHour + 6;
  const maxEndHour = 21;

  const opciones = [];
  for (let h = minEndHour; h <= maxEndHour; h++) {
    const extra = h - minEndHour;
    if (extra > 0 && !permiteHoraExtra) break;
    opciones.push({
      time: `${h.toString().padStart(2, "0")}:00`,
      totalHours: h - startHour,
      extraHours: extra
    });
  }
  return opciones;
};

const obtenerClaveFecha = (fecha) =>
  `${fecha.getFullYear()}-${(fecha.getMonth() + 1).toString().padStart(2, "0")}-${fecha.getDate().toString().padStart(2, "0")}`;

export function combinarResultadosDisponibilidad(results, cached = {}) {
  let reservasPeriodo = cached.reservas || [];
  let bloqueosPeriodo = cached.fechasBloqueadas || [];
  let consultasMap = cached.consultasPeriodo || {};
  const failedSources = [];
  const availabilityErrors = [];
  const sources = ["bloqueos", "reservas", "consultas"];

  results.forEach((result, index) => {
    if (result.status === "rejected") {
      failedSources.push(sources[index]);
      if (index < 2) availabilityErrors.push(sources[index]);
      return;
    }

    const value = result.value || [];
    if (index === 0) bloqueosPeriodo = value;
    if (index === 1) reservasPeriodo = value;
    if (index === 2) consultasMap = result.value || {};
  });

  return { reservasPeriodo, bloqueosPeriodo, consultasMap, failedSources, availabilityErrors };
}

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

export function puedeNavegarAlMes(fechaBase, offset, today = new Date(), maxMonthsAhead = 6) {
  const mesDestino = new Date(fechaBase.getFullYear(), fechaBase.getMonth() + offset, 1);
  const mesActual = new Date(today.getFullYear(), today.getMonth(), 1);
  const mesMaximo = new Date(today.getFullYear(), today.getMonth() + maxMonthsAhead, 1);
  return mesDestino >= mesActual && mesDestino <= mesMaximo;
}

export function generarDiasDelMes(
  fechaBase,
  reservasList = [],
  fechasBloqueadasList = [],
  {
    showPrices = false,
    availabilityLoadedSuccessfully = false,
    today = new Date(),
    bnaRate = CONFIG_BASE.bnaDollarRate,
    baseRentUsd = CONFIG_BASE.baseRentUsd,
    cleaningFeeUsd = CONFIG_BASE.cleaningFeeUsd,
    depositRegularArs = CONFIG_BASE.depositRegularArs,
    depositFiestasArs = CONFIG_BASE.depositFiestasArs,
    minRentFloorUsd = CONFIG_BASE.minRentFloorUsd,
    consultasMap = {}
  } = {}
) {
  const año = fechaBase.getFullYear();
  const mes = fechaBase.getMonth();

  const primerDia = new Date(año, mes, 1);
  const diaSemana = (primerDia.getDay() + 6) % 7;

  const dias = [];
  for (let i = 0; i < diaSemana; i++) {
    dias.push(null);
  }

  const totalDias = new Date(año, mes + 1, 0).getDate();
  const hoyStr = obtenerClaveFecha(today);
  const inicioHoy = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
  const bloqueosPorFecha = new Set(fechasBloqueadasList.flatMap((fecha) => [fecha.date, fecha.id]).filter(Boolean));
  const reservasPorFecha = new Map();
  const inicioMes = new Date(año, mes, 1);
  const finMes = new Date(año, mes + 1, 0);

  reservasList.forEach((reserva) => {
    if (reserva.status === "CANCELADA" || reserva.status === "FINALIZADA") return;

    const inicioReserva = new Date(reserva.startDate);
    const finReserva = new Date(reserva.endDate);
    if (isNaN(inicioReserva.getTime()) || isNaN(finReserva.getTime())) return;
    inicioReserva.setHours(0, 0, 0, 0);
    finReserva.setHours(0, 0, 0, 0);
    if (inicioReserva > finReserva || finReserva < inicioMes || inicioReserva > finMes) return;

    const primerDia = new Date(Math.max(inicioReserva.getTime(), inicioMes.getTime()));
    const ultimoDia = new Date(Math.min(finReserva.getTime(), finMes.getTime()));
    for (const fecha = primerDia; fecha <= ultimoDia; fecha.setDate(fecha.getDate() + 1)) {
      const key = obtenerClaveFecha(fecha);
      if (!reservasPorFecha.has(key)) reservasPorFecha.set(key, reserva);
    }
  });

  for (let d = 1; d <= totalDias; d++) {
    const fechaObj = new Date(año, mes, d);
    const key = `${año}-${(mes + 1).toString().padStart(2, '0')}-${d.toString().padStart(2, '0')}`;
    const timeDia = fechaObj.getTime();
    if (timeDia < inicioHoy) {
      dias.push(null);
      continue;
    }

    const esBloqueadoFirestore = bloqueosPorFecha.has(key);
    const reservaRelacionada = reservasPorFecha.get(key);

    let estado = "disponible";
    let fuente = null;

    if (esBloqueadoFirestore) {
      estado = "bloqueado";
      fuente = "Administración";
    } else if (reservaRelacionada) {
      estado = reservaRelacionada.status === "CONFIRMADA" ? "reservado" : "pendiente";
    } else if (!availabilityLoadedSuccessfully) {
      estado = "desconocido";
    } else {
      estado = "consultar";
    }

    let presupuestoDia = null;
    if (showPrices && (estado === "disponible" || estado === "consultar")) {
      const inquiriesCount = consultasMap[key] || 0;
      presupuestoDia = calcularPresupuesto(fechaObj, {
        bnaRate,
        baseRentUsd,
        cleaningFeeUsd,
        depositRegularArs,
        depositFiestasArs,
        minRentFloorUsd,
        inquiriesCount
      });
    }

    dias.push({
      dia: d,
      fecha: key,
      fechaObj,
      estado,
      fuente,
      reserva: reservaRelacionada,
      isToday: key === hoyStr,
      presupuesto: presupuestoDia
    });
  }

  return dias;
}

const Calendar = ({
  showHeader = true,
  refreshKey = 0,
  onAddGoogleCalendar,
  googleCalendarReady = false,
  googleCalendarConfigError = false
}) => {
  const { user, loading: authLoading } = useAuth();
  const isAdmin = user?.role === "admin";
  const mostrarPrecios = true;

  const [mesActual, setMesActual] = useState(new Date());
  const [hoyActual, setHoyActual] = useState(() => new Date());
  const [seleccionado, setSeleccionado] = useState(null);
  const [reservas, setReservas] = useState([]);
  const [fechasBloqueadas, setFechasBloqueadas] = useState([]);
  const [whatsappNumber, setWhatsappNumber] = useState(CONFIG_BASE.whatsappNumber);
  const [bnaRate, setBnaRate] = useState(() => {
    try {
      const cached = localStorage.getItem("rancho_config_cache_dollar");
      if (cached) {
        const parsed = JSON.parse(cached);
        if (parsed?.value?.promedioCalculado) return parsed.value.promedioCalculado;
      }
    } catch {}
    return CONFIG_BASE.bnaDollarRate;
  });

  const [pricingConfig, setPricingConfig] = useState(() => {
    try {
      const cached = localStorage.getItem("rancho_config_cache_pricing");
      if (cached) {
        const parsed = JSON.parse(cached);
        if (parsed?.value) return { ...CONFIG_BASE, ...parsed.value };
      }
    } catch {}
    return {
      baseRentUsd: CONFIG_BASE.baseRentUsd,
      cleaningFeeUsd: CONFIG_BASE.cleaningFeeUsd,
      depositRegularArs: CONFIG_BASE.depositRegularArs,
      depositFiestasArs: CONFIG_BASE.depositFiestasArs,
      minRentFloorUsd: CONFIG_BASE.minRentFloorUsd
    };
  });

  const [notes, setNotes] = useState("");
  const [presupuestoActual, setPresupuestoActual] = useState(null);
  const [startTime, setStartTime] = useState("09:00");
  const [endTime, setEndTime] = useState("15:00");
  const [consultasPeriodo, setConsultasPeriodo] = useState({});
  const [mensajeStatus, setMensajeStatus] = useState("");
  const [loadingAction, setLoadingAction] = useState(false);
  const [whatsappLoading, setWhatsappLoading] = useState(false);
  const [loadingAvailability, setLoadingAvailability] = useState(true);
  const [availabilityUsingCache, setAvailabilityUsingCache] = useState(false);
  const [availabilityError, setAvailabilityError] = useState("");
  const [pricingError, setPricingError] = useState("");
  const [focusFechaPendiente, setFocusFechaPendiente] = useState(null);
  const dayButtonRefs = useRef(new Map());
  const availabilityRequestId = useRef(0);
  const availabilityCache = useRef(new Map());
  const presupuestoRef = useRef(null);
  const [desplazarAPresupuesto, setDesplazarAPresupuesto] = useState(false);

  useEffect(() => {
    setStartTime("09:00");
    setEndTime("15:00");
  }, [seleccionado]);

  const opcionesFin = useMemo(() => {
    return obtenerOpcionesHoraFin(startTime, presupuestoActual?.permiteHoraExtra);
  }, [startTime, presupuestoActual?.permiteHoraExtra]);

  const selectedEndOption = useMemo(() => {
    return opcionesFin.find((opt) => opt.time === endTime) || opcionesFin[0] || { totalHours: 6, extraHours: 0, time: "15:00" };
  }, [opcionesFin, endTime]);

  const extraHoursCount = selectedEndOption.extraHours || 0;
  const extraHoursTotalArs = extraHoursCount * (presupuestoActual?.extraHourArs || 0);
  const grandTotalArs = (presupuestoActual?.totalArs || 0) + extraHoursTotalArs;
  const balanceConExtraArs = Math.max(0, grandTotalArs - (presupuestoActual?.depositArs || 0));

  const timeOptions = useMemo(() => ({
    startTime,
    endTime: selectedEndOption.time || endTime,
    extraHours: extraHoursCount
  }), [startTime, selectedEndOption, endTime, extraHoursCount]);

  const handleStartChange = (newStart) => {
    setStartTime(newStart);
    const validOptions = obtenerOpcionesHoraFin(newStart, presupuestoActual?.permiteHoraExtra);
    const isValid = validOptions.some((opt) => opt.time === endTime);
    if (!isValid) {
      setEndTime(validOptions[0].time);
    }
  };

  useEffect(() => {
    if (authLoading) return undefined;

    let active = true;
    obtenerConfigDolar()
      .then((config) => {
        if (active && config && config.promedioCalculado) {
          setBnaRate(config.promedioCalculado);
        }
      })
      .catch((error) => {
        console.error("No se pudo cargar la configuración del dólar:", error);
      });

    obtenerConfiguracionNegocio()
      .then((pricing) => {
        if (active && pricing) {
          setPricingConfig((prev) => ({ ...prev, ...pricing }));
        }
      })
      .catch((error) => {
        console.error("No se pudo cargar la configuración de precios:", error);
      });

    return () => {
      active = false;
    };
  }, [authLoading, user]);

  useEffect(() => {
    const ahora = new Date();
    const proximoDia = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate() + 1);
    const timer = window.setTimeout(() => setHoyActual(new Date()), proximoDia.getTime() - ahora.getTime() + 50);
    return () => window.clearTimeout(timer);
  }, [hoyActual]);

  const cargarDatos = useCallback(async (force = false) => {
    const requestId = ++availabilityRequestId.current;
    setLoadingAvailability(true);
    setAvailabilityError("");
    setPricingError("");
    const startDateKey = obtenerClaveFecha(new Date(mesActual.getFullYear(), mesActual.getMonth(), 1));
    const endDateKey = obtenerClaveFecha(new Date(mesActual.getFullYear(), mesActual.getMonth() + 1, 0));
    const cacheKey = `${startDateKey}:${endDateKey}:${isAdmin ? "admin" : user?.uid || "public"}`;
    const cached = availabilityCache.current.get(cacheKey);
    const AVAILABILITY_CACHE_MS = 15 * 60 * 1000; // Caché de 15 minutos para la disponibilidad del mes
    if (!force && cached && Date.now() - cached.timestamp < AVAILABILITY_CACHE_MS) {
      setFechasBloqueadas(cached.fechasBloqueadas);
      setReservas(cached.reservas);
      setConsultasPeriodo(cached.consultasPeriodo);
      setAvailabilityUsingCache(false);
      setLoadingAvailability(false);
      return;
    }

    setAvailabilityUsingCache(Boolean(cached));
    setFechasBloqueadas(cached?.fechasBloqueadas || []);
    setReservas(cached?.reservas || []);
    setConsultasPeriodo(cached?.consultasPeriodo || {});
    const results = await Promise.allSettled([
      obtenerFechasBloqueadas(startDateKey, endDateKey),
      user ? obtenerReservasDelPeriodo(startDateKey, endDateKey, isAdmin ? null : user.uid) : Promise.resolve([]),
      obtenerConsultasPeriodo(startDateKey, endDateKey)
    ]);
    if (requestId !== availabilityRequestId.current) return;

    results.forEach((result, index) => {
      if (result.status === "rejected") {
        const source = ["bloqueos", "reservas", "consultas"][index];
        console.error(`No se pudo cargar ${source}:`, result.reason);
      }
    });

    const {
      reservasPeriodo,
      bloqueosPeriodo,
      consultasMap,
      failedSources,
      availabilityErrors
    } = combinarResultadosDisponibilidad(results, cached);

    setFechasBloqueadas(bloqueosPeriodo);
    setReservas(reservasPeriodo);
    setConsultasPeriodo(consultasMap);
    setAvailabilityUsingCache(Boolean(cached && failedSources.length > 0));

    if (failedSources.length === 0) {
      availabilityCache.current.set(cacheKey, {
        timestamp: Date.now(),
        fechasBloqueadas: bloqueosPeriodo,
        reservas: reservasPeriodo,
        consultasPeriodo: consultasMap,
      });
    }

    if (availabilityErrors.length > 0) {
      setAvailabilityError("No pudimos verificar toda la disponibilidad. Actualiza para volver a intentarlo.");
    }
    if (failedSources.includes("consultas")) {
      setPricingError("No pudimos actualizar los ajustes por consultas. Los precios pueden no reflejar las consultas más recientes.");
    }
    setLoadingAvailability(false);

  }, [user, isAdmin, mesActual]);

  useEffect(() => {
    if (!authLoading) cargarDatos();
    return () => {
      availabilityRequestId.current += 1;
    };
  }, [authLoading, cargarDatos, refreshKey]);

  const diasMes = useMemo(() => generarDiasDelMes(mesActual, reservas, fechasBloqueadas, {
    showPrices: mostrarPrecios,
    availabilityLoadedSuccessfully: !loadingAvailability && !availabilityError,
    today: hoyActual,
    bnaRate,
    consultasMap: consultasPeriodo,
    ...pricingConfig
  }), [mesActual, reservas, fechasBloqueadas, mostrarPrecios, loadingAvailability, availabilityError, hoyActual, bnaRate, consultasPeriodo, pricingConfig]);

  useEffect(() => {
    setSeleccionado((current) => {
      if (!current) return null;
      return diasMes.find((day) => day?.fecha === current.fecha) || null;
    });
  }, [diasMes]);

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
      setDesplazarAPresupuesto(true);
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

  useEffect(() => {
    if (seleccionado && seleccionado.fechaObj) {
      const inquiriesCount = consultasPeriodo[seleccionado.fecha] || 0;
      const presupuesto = calcularPresupuesto(seleccionado.fechaObj, { bnaRate, inquiriesCount, ...pricingConfig });
      setPresupuestoActual(presupuesto);
    } else {
      setPresupuestoActual(null);
    }
  }, [seleccionado, bnaRate, pricingConfig, consultasPeriodo]);

  useEffect(() => {
    if (!desplazarAPresupuesto || !presupuestoActual || !presupuestoRef.current) return;

    const frameId = window.requestAnimationFrame(() => {
      const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches === true;
      presupuestoRef.current?.scrollIntoView({
        behavior: reduceMotion ? "auto" : "smooth",
        block: "start"
      });
      setDesplazarAPresupuesto(false);
    });

    return () => window.cancelAnimationFrame(frameId);
  }, [desplazarAPresupuesto, presupuestoActual, seleccionado]);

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
    setDesplazarAPresupuesto(true);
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

  const handleWhatsAppClick = async (presupuesto) => {
    if (!presupuesto || whatsappLoading) return;
    const whatsappWindow = window.open("about:blank", "_blank");
    if (!whatsappWindow) {
      setMensajeStatus("No se pudo abrir WhatsApp. Permite las ventanas emergentes e inténtalo de nuevo.");
      return;
    }

    whatsappWindow.opener = null;
    setWhatsappLoading(true);
    try {
      const [numberResult, inquiryResult] = await Promise.allSettled([
        obtenerNumeroWhatsApp(),
        registrarConsultaWhatsApp(presupuesto.fechaIso)
      ]);

      if (numberResult.status === "rejected") {
        console.error("No se pudo cargar el número de WhatsApp:", numberResult.reason);
      }
      if (inquiryResult.status === "rejected") {
        console.error("Error al registrar consulta WhatsApp:", inquiryResult.reason);
      }

      const number = numberResult.status === "fulfilled" && numberResult.value
        ? numberResult.value
        : whatsappNumber;
      if (numberResult.status === "fulfilled" && numberResult.value) {
        setWhatsappNumber(numberResult.value);
      }

      const url = generarEnlaceWhatsApp(presupuesto, notes, number, timeOptions);
      whatsappWindow.location.href = url;
    } finally {
      setWhatsappLoading(false);
    }
  };

  const handleToggleBloqueoAdmin = async () => {
    if (!seleccionado || !isAdmin || seleccionado.reserva || loadingAvailability || availabilityError) return;
    setLoadingAction(true);

    try {
      if (seleccionado.estado === "bloqueado") {
        await liberarFecha(seleccionado.fecha);
        setMensajeStatus(`Fecha ${seleccionado.fecha} liberada.`);
      } else {
        await bloquearFecha(seleccionado.fecha, "Bloqueado por Administrador");
        setMensajeStatus(`Fecha ${seleccionado.fecha} bloqueada.`);
      }
      await cargarDatos(true);
    } catch (err) {
      console.error(err);
      setMensajeStatus("Error al cambiar estado de fecha: " + err.message);
    } finally {
      setLoadingAction(false);
    }
  };

  const mesAnteriorDeshabilitado = !puedeNavegarAlMes(mesActual, -1, hoyActual);
  const mesSiguienteDeshabilitado = !puedeNavegarAlMes(mesActual, 1, hoyActual);
  const mesSiguiente = new Date(mesActual.getFullYear(), mesActual.getMonth() + 1, 1);
  const etiquetaMesSiguiente = mesSiguiente.toLocaleDateString("es-AR", {
    month: "long",
    year: "numeric"
  });

  return (
    <div className="p-2 sm:p-4 max-w-4xl mx-auto space-y-4">
      {showHeader && (
        <header className="bg-white p-4 rounded-2xl shadow-xs border border-gray-100">
          <h1 className="text-xl font-bold text-gray-900">Calendario de Disponibilidad</h1>
          <p className="text-xs text-gray-500 mt-0.5">
            Alquiler diurno (09:00 a 21:00 hs) • Pileta, quincho y parrillas en Ledesma
          </p>
        </header>
      )}

      <>
        {(() => {
          const validDays = diasMes.filter(d => d !== null);
          const occupiedDays = validDays.filter(d => d.estado === "reservado" || d.estado === "bloqueado");
          const occupancy = validDays.length > 0 ? (occupiedDays.length / validDays.length) * 100 : 0;
          if (!loadingAvailability && !availabilityError && occupancy >= 40) {
            return (
              <div className="bg-gradient-to-r from-amber-500 to-orange-600 text-white p-3.5 px-4 rounded-2xl shadow-md flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs sm:text-sm font-bold animate-fade-in">
                <div className="flex items-center gap-2.5">
                  <span className="text-lg">🔥</span>
                  <span>¡Alta demanda este mes! Ya hay un {Math.round(occupancy)}% de ocupación. Quedan pocos días libres.</span>
                </div>
                <button
                  type="button"
                  onClick={() => cambiarMes(1)}
                  disabled={mesSiguienteDeshabilitado}
                  aria-label={`Ver disponibilidad de ${etiquetaMesSiguiente}`}
                  title={mesSiguienteDeshabilitado ? "No hay más meses disponibles para consultar" : `Ver ${etiquetaMesSiguiente}`}
                  className="bg-white/25 px-2.5 py-1 rounded-xl text-[11px] uppercase tracking-wider shrink-0 transition-colors hover:bg-white/35 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white disabled:cursor-not-allowed disabled:opacity-60"
                >
                  Próximo mes: {etiquetaMesSiguiente}
                </button>
              </div>
            );
          }
          return null;
        })()}

      <div className="flex flex-col sm:flex-row items-center sm:justify-between bg-white px-4 sm:px-5 py-3.5 rounded-2xl border border-gray-100 shadow-sm gap-3">
        <div className="flex items-center justify-between sm:justify-start gap-3 w-full sm:w-auto">
          <h2 className="text-base font-black text-gray-800 capitalize" aria-live="polite">
            {mesActual.toLocaleDateString('es-AR', { month: 'long', year: 'numeric' })}
          </h2>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleIrAHoy}
              className="min-h-11 text-xs bg-purple-50 text-purple-700 font-bold px-3 rounded-lg hover:bg-purple-100 transition-colors"
            >
              Hoy
            </button>
            {loadingAvailability && (
              <span role="status" aria-live="polite" className="text-[11px] text-purple-600 font-semibold animate-pulse">
                {availabilityUsingCache ? "Datos guardados · verificando..." : "Verificando..."}
              </span>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 sm:flex items-center gap-2 w-full sm:w-auto">
          <button
            type="button"
            onClick={() => cambiarMes(-1)}
            aria-label="Mes anterior"
            title={mesAnteriorDeshabilitado ? "No se pueden consultar meses anteriores" : "Ver mes anterior"}
            disabled={mesAnteriorDeshabilitado}
            className="min-h-11 px-3 border border-gray-200 rounded-xl hover:bg-gray-50 font-bold text-xs text-gray-700 transition-colors disabled:cursor-not-allowed disabled:opacity-40 flex items-center justify-center gap-1"
          >
            &larr; <span>Anterior</span>
          </button>
          <button
            type="button"
            onClick={() => cambiarMes(1)}
            aria-label="Mes siguiente"
            title={mesSiguienteDeshabilitado ? "Solo es posible reservar hasta 6 meses hacia adelante" : "Ver mes siguiente"}
            disabled={mesSiguienteDeshabilitado}
            className="min-h-11 px-3 border border-gray-200 rounded-xl hover:bg-gray-50 font-bold text-xs text-gray-700 transition-colors disabled:cursor-not-allowed disabled:opacity-40 flex items-center justify-center gap-1"
          >
            <span>Siguiente</span> &rarr;
          </button>
        </div>
      </div>

          {(availabilityError || pricingError) && (
            <div role="alert" className="p-3.5 px-4 rounded-xl border border-amber-200 bg-amber-50 text-amber-950 text-xs font-medium flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <span>
                {availabilityError && <>⚠️ {availabilityError} Las fechas sin verificar no se muestran como disponibles.</>}
                {pricingError && <> {availabilityError ? " " : "⚠️ "}{pricingError}</>}
                {availabilityUsingCache && " Se conserva la información guardada de la última consulta."}
              </span>
              <button
                type="button"
                onClick={() => cargarDatos(true)}
                disabled={loadingAvailability}
                className="shrink-0 px-3 py-1.5 rounded-lg bg-amber-200 hover:bg-amber-300 text-amber-950 font-bold text-xs transition-colors"
              >
                {loadingAvailability ? "Reintentando..." : "Reintentar conexión"}
              </button>
            </div>
          )}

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
              {(() => {
                const validPrices = diasMes.filter(d => d && d.presupuesto).map(d => d.presupuesto.balanceArs);
                const minPrice = validPrices.length ? Math.min(...validPrices) : 0;
                const maxPrice = validPrices.length ? Math.max(...validPrices) : 0;
                const priceRange = maxPrice - minPrice;

                return diasMes.map((diaItem, index) => {
                  if (!diaItem) {
                    return <div key={`empty-${index}`} aria-hidden="true" className="bg-gray-50/50 rounded-xl h-12 sm:h-14"></div>;
                  }

                  const isSelected = seleccionado?.fecha === diaItem.fecha;
                  const estadoVisible = obtenerEstadoVisible(diaItem.estado);

                  let bgClass = {
                    disponible: "bg-emerald-50 hover:bg-emerald-100 border-emerald-300 text-emerald-950",
                    reservado: "bg-rose-50 hover:bg-rose-100 border-rose-300 text-rose-950",
                    bloqueado: "bg-gray-100 border-gray-300 text-gray-700"
                  }[estadoVisible];

                  if (mostrarPrecios && diaItem.presupuesto && estadoVisible === "disponible") {
                    const total = diaItem.presupuesto.balanceArs;
                    if (priceRange > 0) {
                      const ratio = (total - minPrice) / priceRange;
                      if (ratio <= 0.33) {
                        bgClass = "bg-emerald-100 hover:bg-emerald-200 border-emerald-400 text-emerald-950";
                      } else if (ratio <= 0.66) {
                        bgClass = "bg-amber-50 hover:bg-amber-100 border-amber-200 text-amber-950";
                      } else {
                        bgClass = "bg-orange-100 hover:bg-orange-200 border-orange-300 text-orange-950";
                      }
                    }
                  }

                  const fechaLegible = diaItem.fechaObj.toLocaleDateString("es-AR", {
                    weekday: "long",
                    day: "numeric",
                    month: "long",
                    year: "numeric"
                  });
                  const estadoAccesible = diaItem.estado === "consultar"
                    ? "consultar disponibilidad"
                    : diaItem.estado === "desconocido"
                      ? "disponibilidad sin verificar"
                      : etiquetasEstado[estadoVisible];

                  return (
                    <div key={diaItem.fecha} className="relative group">
                      <button
                        type="button"
                        ref={(element) => {
                          if (element) dayButtonRefs.current.set(diaItem.fecha, element);
                          else dayButtonRefs.current.delete(diaItem.fecha);
                        }}
                        onClick={() => handleSeleccionar(diaItem)}
                        onKeyDown={(event) => handleNavegacionTeclado(event, diaItem)}
                        aria-label={`${fechaLegible}: ${estadoAccesible}${diaItem.presupuesto ? `, saldo sin seña ${diaItem.presupuesto.balanceArsFormatted}` : ""}${diaItem.fuente ? `, ${diaItem.fuente}` : ""}${diaItem.isToday ? ", hoy" : ""}`}
                        title={mostrarPrecios
                          ? diaItem.presupuesto && estadoVisible === "disponible"
                            ? `Saldo sin seña: ${diaItem.presupuesto.balanceArsFormatted} (Total: ${diaItem.presupuesto.totalArsFormatted})`
                            : diaItem.estado === "desconocido" ? "Disponibilidad sin verificar" : "Fecha no disponible"
                          : `${etiquetasEstado[estadoVisible]}${diaItem.presupuesto ? ` - ${diaItem.presupuesto.balanceArsFormatted}` : ""}`}
                        aria-pressed={isSelected}
                        aria-describedby="calendar-keyboard-help"
                        className={`w-full min-w-0 h-14 sm:h-16 border rounded-xl flex flex-col items-center justify-center p-1 relative transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-purple-700 focus-visible:ring-offset-2 ${bgClass} ${isSelected ? 'ring-2 ring-purple-700 ring-offset-2 font-bold shadow-md' : ''} ${diaItem.isToday ? 'border-2 border-purple-700' : ''}`}
                      >
                        <span className="text-xs sm:text-sm font-bold">{diaItem.dia}</span>
                        {mostrarPrecios && diaItem.presupuesto && estadoVisible === "disponible" ? (
                          <span className="text-[9px] sm:text-[10px] font-black text-purple-950 bg-white/95 px-1.5 py-0.5 rounded-md shadow-2xs mt-0.5">
                            ${Math.round(diaItem.presupuesto.balanceArs / 1000)}k
                          </span>
                        ) : !mostrarPrecios ? (
                          <span aria-hidden="true" className="text-[8px] sm:text-[9px] font-semibold text-gray-500 mt-0.5">
                            {etiquetasCortasEstado[estadoVisible]}
                          </span>
                        ) : null}
                        {diaItem.isToday && (
                          <span aria-hidden="true" className="absolute top-0.5 right-1 text-[7px] font-black uppercase">
                            Hoy
                          </span>
                        )}
                      </button>

                      {mostrarPrecios && diaItem.presupuesto && estadoVisible === "disponible" && (
                        <div className="absolute bottom-full left-1/2 transform -translate-x-1/2 mb-2 hidden sm:group-hover:block z-50 w-48 p-2 bg-gray-900/95 backdrop-blur-xs text-white text-xs rounded-xl shadow-2xl pointer-events-none text-center border border-gray-700">
                          <p className="font-bold text-emerald-300 text-sm">{diaItem.presupuesto.balanceArsFormatted}</p>
                          <p className="text-[10px] text-gray-300 mt-0.5">Saldo sin seña (en predio)</p>
                          <p className="text-[9px] text-gray-400 capitalize mt-0.5 truncate">{diaItem.presupuesto.categoriaNombre}</p>
                          <p className="text-[9px] text-purple-300 mt-1 font-medium">Click para seleccionar</p>
                          <div className="absolute top-full left-1/2 transform -translate-x-1/2 -mt-px border-4 border-transparent border-t-gray-900"></div>
                        </div>
                      )}
                    </div>
                  );
                });
              })()}
            </div>
          </div>
          </div>

          {seleccionado && seleccionado.estado === "bloqueado" && (
            <div
              ref={presupuestoRef}
              id="informacion-precios"
              role="region"
              aria-label="Información de fecha bloqueada"
              className="p-6 bg-white rounded-2xl shadow-lg border border-purple-100 space-y-6 transition-all animate-fade-in scroll-mt-24 scroll-mb-28"
            >
              <div className="space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b pb-4 gap-2">
                  <div>
                    <span className="text-xs font-bold text-gray-700 bg-gray-100 px-2.5 py-1 rounded-md uppercase">
                      Fecha Bloqueada
                    </span>
                    <h3 className="text-xl font-black text-gray-900 mt-2">
                      {seleccionado.fechaObj.toLocaleDateString("es-AR", {
                        weekday: "long",
                        year: "numeric",
                        month: "long",
                        day: "numeric"
                      })}
                    </h3>
                    <p className="mt-2 text-sm font-bold text-gray-600">
                      ⚠️ Esta fecha se encuentra bloqueada por la administración y no muestra datos de alquiler ni tarifas.
                    </p>
                  </div>
                </div>

                {isAdmin ? (
                  <div className="flex items-center gap-4 pt-2">
                    <button
                      type="button"
                      disabled={loadingAction || loadingAvailability || Boolean(availabilityError)}
                      onClick={handleToggleBloqueoAdmin}
                      className="px-5 py-2.5 rounded-xl text-white font-bold text-sm bg-emerald-600 hover:bg-emerald-700 transition-colors shadow-sm"
                    >
                      Liberar Fecha en Web
                    </button>
                    {mensajeStatus && (
                      <div role="status" aria-live="polite" className="p-3.5 bg-purple-50 border border-purple-200 text-purple-900 text-sm font-medium rounded-xl">
                        {mensajeStatus}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="p-4 bg-gray-50 border rounded-xl text-center text-sm text-gray-700">
                    Esta fecha no está disponible para solicitudes de alquiler.
                  </div>
                )}
              </div>
            </div>
          )}

          {seleccionado && seleccionado.estado !== "bloqueado" && presupuestoActual && (
            <div
              ref={presupuestoRef}
              id="informacion-precios"
              role="region"
              aria-label="Información de precios y reserva"
              className="p-6 bg-white rounded-2xl shadow-lg border border-purple-100 space-y-6 transition-all animate-fade-in scroll-mt-24 scroll-mb-28"
            >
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
                  <span className="text-xs text-gray-400 block font-medium">Total Alquiler + Seña ({6 + extraHoursCount} hs)</span>
                  <span className="text-2xl font-black text-purple-900">{formatARS(grandTotalArs)}</span>
                </div>
              </div>

              <div className="bg-purple-50/70 p-4 rounded-xl border border-purple-100 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-xs font-bold text-purple-900 uppercase tracking-wider flex items-center gap-1.5">
                    ⏰ Selección de Horario del Evento
                  </h4>
                  <span className="text-[11px] text-purple-700 font-medium bg-purple-100 px-2.5 py-0.5 rounded-full">
                    Límite diurno: 09:00 a 21:00 hs
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                  <label className="block text-xs font-semibold text-gray-700 space-y-1">
                    <span>Hora de inicio</span>
                    <select
                      value={startTime}
                      onChange={(e) => handleStartChange(e.target.value)}
                      className="w-full px-3 py-2 border border-gray-300 rounded-xl bg-white text-gray-800 font-bold focus:ring-2 focus:ring-purple-500 focus:outline-none text-sm"
                    >
                      {OPCIONES_HORA_INICIO.map((h) => (
                        <option key={h} value={h}>{h} hs</option>
                      ))}
                    </select>
                  </label>

                  <label className="block text-xs font-semibold text-gray-700 space-y-1">
                    <span>Hora de fin</span>
                    <select
                      value={endTime}
                      onChange={(e) => setEndTime(e.target.value)}
                      className="w-full px-3 py-2 border border-gray-300 rounded-xl bg-white text-gray-800 font-bold focus:ring-2 focus:ring-purple-500 focus:outline-none text-sm"
                    >
                      {opcionesFin.map((opcion) => (
                        <option key={opcion.time} value={opcion.time}>
                          {opcion.time} hs ({opcion.totalHours} hs total{opcion.extraHours > 0 ? ` · +${opcion.extraHours} hr${opcion.extraHours > 1 ? "s" : ""} extra` : ""})
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                {extraHoursCount > 0 && (
                  <div className="p-2.5 bg-purple-100/90 border border-purple-200 rounded-lg text-xs text-purple-950 flex flex-wrap justify-between gap-2 font-medium">
                    <span>Alquiler base 6 hs ({presupuestoActual.totalArsFormatted}) + {extraHoursCount} hr{extraHoursCount > 1 ? "s" : ""} extra ({formatARS(extraHoursTotalArs)})</span>
                    <span className="font-bold text-purple-900">Total + Seña: {formatARS(grandTotalArs)}</span>
                  </div>
                )}
                {presupuestoActual.inquiriesCount > 10 && (
                  <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-950 flex items-center font-medium">
                    <span>🔥 Ajuste por alta demanda ({presupuestoActual.inquiriesCount} consultas previas en esta fecha)</span>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 bg-gray-50 p-4 rounded-xl border border-gray-100 text-sm">
                <div>
                  <span className="text-xs text-gray-500 block font-medium">Seña / Depósito de Garantía</span>
                  <span className="font-bold text-gray-800 text-base">{presupuestoActual.depositArsFormatted}</span>
                  <span className="text-[11px] text-gray-400 block">Bloquea fecha / Reintegrable</span>
                </div>
                <div>
                  <span className="text-xs text-gray-500 block font-medium">Saldo restante</span>
                  <span className="font-bold text-gray-800 text-base">{formatARS(balanceConExtraArs)}</span>
                  <span className="text-[11px] text-gray-400 block">Cancelar antes de evento</span>
                </div>
                <div>
                  <span className="text-xs text-gray-500 block font-medium">Validez del presupuesto</span>
                  <span className="font-bold text-purple-700 text-base">{presupuestoActual.validityHours} horas</span>
                  <span className="text-[11px] text-gray-400 block">Para confirmar la seña</span>
                </div>
                <div>
                  <span className="text-xs text-gray-500 block font-medium">Hora extra opcional</span>
                  <span className="font-bold text-gray-800 text-base">
                    {presupuestoActual.permiteHoraExtra
                      ? `${presupuestoActual.extraHourArsFormatted} por hora`
                      : "No disponible"}
                  </span>
                  <span className="text-[11px] text-gray-400 block">
                    {presupuestoActual.permiteHoraExtra
                      ? "Importe adicional, no incluido en el total"
                      : "No disponible para esta fecha"}
                  </span>
                </div>
              </div>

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
                  {seleccionado.reserva ? (
                    <div className="flex flex-wrap items-center gap-3">
                      <p className="text-xs text-gray-500">
                        Gestiona esta fecha desde el listado de reservas para conservar el historial.
                      </p>
                      {onAddGoogleCalendar && (
                        <button
                          type="button"
                          disabled={!googleCalendarReady || googleCalendarConfigError}
                          onClick={() => onAddGoogleCalendar(seleccionado.reserva)}
                          className="px-4 py-2 rounded-xl bg-blue-600 text-white font-bold text-sm hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          {!googleCalendarReady ? "Cargando calendario..." : "Añadir a Google Calendar"}
                        </button>
                      )}
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={loadingAction || loadingAvailability || Boolean(availabilityError) || seleccionado.estado === "desconocido" || seleccionado.isPast}
                      onClick={handleToggleBloqueoAdmin}
                      className={`px-5 py-2.5 rounded-xl text-white font-bold text-sm transition-colors shadow-sm ${seleccionado.estado === 'bloqueado' ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-rose-600 hover:bg-rose-700'}`}
                    >
                      {seleccionado.estado === 'bloqueado' ? 'Liberar Fecha en Web' : 'Bloquear Fecha en Web'}
                    </button>
                  )}
                  {seleccionado.estado === "desconocido" && (
                    <button
                      type="button"
                      onClick={() => cargarDatos(true)}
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
                    <button
                      type="button"
                      disabled={whatsappLoading}
                      onClick={() => handleWhatsAppClick(presupuestoActual)}
                      className="min-h-11 px-4 rounded-xl bg-emerald-700 text-white font-bold flex items-center justify-center gap-2 disabled:opacity-50"
                    >
                      {whatsappLoading && <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></span>}
                      {whatsappLoading ? "Generando..." : "Consultar por WhatsApp"}
                    </button>
                  </div>
                </div>
              ) : !user ? (
                <div className="p-4 bg-sky-50 border border-sky-200 rounded-xl space-y-3 text-sm text-sky-950">
                  <p>Inicia sesión para consultar las reservas vinculadas a tu cuenta.</p>
                  <div className="flex flex-col sm:flex-row gap-3">
                    <Link
                      to="/login"
                      className="min-h-11 px-4 rounded-xl bg-purple-700 text-white font-bold flex items-center justify-center"
                    >
                      Iniciar sesión
                    </Link>
                    <button
                      type="button"
                      disabled={whatsappLoading}
                      onClick={() => handleWhatsAppClick(presupuestoActual)}
                      className="min-h-11 px-4 rounded-xl bg-emerald-700 text-white font-bold flex items-center justify-center gap-2 disabled:opacity-50"
                    >
                      {whatsappLoading && <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></span>}
                      {whatsappLoading ? "Generando..." : "Consultar por WhatsApp"}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-4 max-w-lg">
                  {seleccionado.estado === "consultar" && (
                    <p className="p-3 rounded-xl bg-sky-50 border border-sky-200 text-sky-950 text-sm">
                      Esta consulta por WhatsApp no crea una reserva en el sistema. Administración cargará y asignará la reserva para que puedas verla en Mis Reservas.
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

                  <div className="pt-2">
                    <button
                      type="button"
                      disabled={whatsappLoading}
                      onClick={() => handleWhatsAppClick(presupuestoActual)}
                      className="w-full min-h-11 px-5 py-3.5 bg-emerald-700 text-white font-bold text-sm rounded-xl hover:bg-emerald-800 transition-colors shadow-sm text-center flex items-center justify-center gap-2 disabled:opacity-50"
                    >
                      {whatsappLoading && <span className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin"></span>}
                      {whatsappLoading ? "Generando presupuesto..." : "💬 Consultar por WhatsApp con Presupuesto"}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
      </>

      {seleccionado && seleccionado.estado !== "bloqueado" && presupuestoActual && (
        <div className="fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-purple-200 p-3 px-4 shadow-2xl sm:hidden flex items-center justify-between gap-3">
          <div>
            <span className="text-[10px] text-gray-500 block uppercase font-bold">Fecha Seleccionada</span>
            <span className="text-xs font-black text-gray-900 capitalize truncate block max-w-[160px]">
              {presupuestoActual.fechaLegible}
            </span>
            <span className="text-sm font-black text-purple-900 block">
              {formatARS(grandTotalArs)}
            </span>
          </div>
          <div>
            <button
              type="button"
              disabled={whatsappLoading}
              onClick={() => handleWhatsAppClick(presupuestoActual)}
              aria-label="Consultar por WhatsApp"
              className="px-4 py-2.5 bg-emerald-600 text-white font-bold text-xs rounded-xl shadow-sm flex items-center gap-1.5 disabled:opacity-50"
            >
              {whatsappLoading && <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin"></span>}
              {whatsappLoading ? "Abriendo..." : "💬 Consultar por WhatsApp"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default Calendar;
