import React, { useState, useEffect, useCallback, useRef } from "react";
import { useAuth } from "../hooks/useAuth";
import {
  bloquearFecha,
  liberarFecha,
  obtenerFechasBloqueadas,
  obtenerPaginaReservas,
  obtenerReservasDelPeriodo,
  actualizarReserva,
  crearReserva,
  obtenerClientes,
  obtenerPagosReserva,
  registrarPagoReserva,
  registrarDevolucionSena
} from "../services/firebase";
import {
  obtenerEventosGoogleCalendar,
  generarEnlaceGoogleCalendar
} from "../services/googleCalendar";

const obtenerFechaLocal = (date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

const obtenerRangoMes = (date) => ({
  startDateKey: obtenerFechaLocal(new Date(date.getFullYear(), date.getMonth(), 1)),
  endDateKey: obtenerFechaLocal(new Date(date.getFullYear(), date.getMonth() + 1, 0))
});

const RESERVAS_POR_PAGINA = 20;

const formatearImporte = (value) => `$${Number(value || 0).toLocaleString("es-AR")}`;

const obtenerDevolucionesPendientes = (payment, payments) => {
  const devolucionesRegistradas = payments
    .filter((item) => item.type === "DEVOLUCION_SENA" && item.sourcePaymentId === payment.id)
    .reduce((total, item) => total + Number(item.amountArs || 0), 0);
  const devoluciones = Math.max(Number(payment.refundedArs || 0), devolucionesRegistradas);
  return Math.max(0, Number(payment.amountArs || 0) - devoluciones);
};

const estadoEtiquetas = {
  CONFIRMADA: "Confirmada",
  PENDIENTE: "Pendiente",
  CANCELADA: "Cancelada",
  FINALIZADA: "Finalizada"
};

const Admin = () => {
  const { isAdmin, user } = useAuth();

  const [mesActual, setMesActual] = useState(new Date());
  const mesActualRef = useRef(mesActual);
  const availabilityRequestId = useRef(0);
  const [diasMes, setDiasMes] = useState([]);
  const [fechasBloqueadas, setFechasBloqueadas] = useState([]);
  const [reservasDelMes, setReservasDelMes] = useState([]);
  const [todasLasReservas, setTodasLasReservas] = useState([]);
  const [cursoresPaginas, setCursoresPaginas] = useState([null]);
  const [paginaActual, setPaginaActual] = useState(1);
  const [siguienteCursor, setSiguienteCursor] = useState(null);
  const [hayMasReservas, setHayMasReservas] = useState(false);
  const [cargandoReservas, setCargandoReservas] = useState(true);
  const [cargandoDatos, setCargandoDatos] = useState(true);
  const [clientes, setClientes] = useState([]);
  const [clientesLoading, setClientesLoading] = useState(true);
  const [clientesError, setClientesError] = useState("");
  const [googleEvents, setGoogleEvents] = useState([]);
  const [fechaSeleccionada, setFechaSeleccionada] = useState(null);
  const [mensaje, setMensaje] = useState("");
  const [loading, setLoading] = useState(false);
  const [nuevaReserva, setNuevaReserva] = useState(() => ({
    userId: "",
    date: obtenerFechaLocal(new Date()),
    startTime: "09:00",
    endTime: "15:00",
    totalArs: "",
    numPeople: "",
    notes: ""
  }));
  const [expandedBookingId, setExpandedBookingId] = useState(null);
  const [pagosPorReserva, setPagosPorReserva] = useState({});
  const [cargandoPagosReserva, setCargandoPagosReserva] = useState(null);
  const [pagoForm, setPagoForm] = useState(() => ({
    type: "PAGO",
    amountArs: "",
    date: obtenerFechaLocal(new Date()),
    method: "Transferencia",
    sourcePaymentId: "",
    note: ""
  }));

  const cargarDisponibilidad = useCallback(async (mes) => {
    const requestId = ++availabilityRequestId.current;
    const { startDateKey, endDateKey } = obtenerRangoMes(mes);
    const results = await Promise.allSettled([
      obtenerFechasBloqueadas(startDateKey, endDateKey),
      obtenerReservasDelPeriodo(startDateKey, endDateKey),
      obtenerEventosGoogleCalendar()
    ]);
    if (requestId !== availabilityRequestId.current) return;
    const erroresCarga = [];

    if (results[0].status === "fulfilled") {
      setFechasBloqueadas(results[0].value);
    } else {
      console.error("Error al cargar fechas bloqueadas:", results[0].reason);
      erroresCarga.push("fechas bloqueadas");
    }

    if (results[1].status === "fulfilled") {
      setReservasDelMes(results[1].value);
    } else {
      console.error("Error al cargar reservas del mes:", results[1].reason);
      erroresCarga.push("reservas");
    }

    if (results[2].status === "fulfilled") {
      setGoogleEvents(results[2].value || []);
    } else {
      console.error("Error al cargar eventos de Google Calendar:", results[2].reason);
      erroresCarga.push("Google Calendar");
    }

    if (erroresCarga.length > 0) {
      setMensaje(`No se pudieron cargar ${erroresCarga.join(", ")}. Reintenta la actualización.`);
    }
  }, []);

  const cargarClientes = useCallback(async () => {
    setClientesLoading(true);
    setClientesError("");
    try {
      setClientes(await obtenerClientes());
    } catch (error) {
      console.error("Error al cargar clientes:", error);
      setClientes([]);
      setClientesError(error?.message || "No se pudieron consultar los perfiles de clientes.");
    } finally {
      setClientesLoading(false);
    }
  }, []);

  const cargarPaginaReservas = useCallback(async (cursor, pagina) => {
    setCargandoReservas(true);
    try {
      const result = await obtenerPaginaReservas({
        pageSize: RESERVAS_POR_PAGINA,
        cursor
      });
      setTodasLasReservas(result.bookings);
      setSiguienteCursor(result.nextCursor);
      setHayMasReservas(result.hasMore);
      setPaginaActual(pagina);
      setCursoresPaginas((current) => {
        const updated = current.slice(0, pagina - 1);
        updated[pagina - 1] = cursor;
        return updated;
      });
    } catch (error) {
      console.error("Error al cargar la página de reservas:", error);
      setMensaje("No se pudieron cargar las reservas. Reintenta la actualización.");
    } finally {
      setCargandoReservas(false);
    }
  }, []);

  const cargarDatos = useCallback(async () => {
    setCargandoDatos(true);
    try {
      await Promise.all([
        cargarDisponibilidad(mesActualRef.current),
        cargarClientes(),
        cargarPaginaReservas(null, 1)
      ]);
    } finally {
      setCargandoDatos(false);
    }
  }, [cargarClientes, cargarDisponibilidad, cargarPaginaReservas]);

  useEffect(() => {
    if (isAdmin) cargarDatos();
  }, [isAdmin, cargarDatos]);

  // Generar cuadrícula del calendario
  useEffect(() => {
    const año = mesActual.getFullYear();
    const mes = mesActual.getMonth();

    const primerDia = new Date(año, mes, 1);
    const diaSemana = (primerDia.getDay() + 6) % 7;

    const dias = [];
    for (let i = 0; i < diaSemana; i++) {
      dias.push(null);
    }
    
    const totalDias = new Date(año, mes + 1, 0).getDate();

    for (let d = 1; d <= totalDias; d++) {
      const fechaObj = new Date(año, mes, d);
      const key = `${año}-${(mes + 1).toString().padStart(2, '0')}-${d.toString().padStart(2, '0')}`;
      const timeDia = fechaObj.getTime();

      const esBloqueadoFirestore = fechasBloqueadas.some(f => f.date === key || f.id === key);
      const gEventRelacionado = googleEvents.find(ge => ge.dateKeys && ge.dateKeys.includes(key));

      const reservaRelacionada = reservasDelMes.find(r => {
        if (r.status === "CANCELADA" || r.status === "FINALIZADA") return false;
        const inicio = new Date(r.startDate).setHours(0,0,0,0);
        const fin = new Date(r.endDate).setHours(23,59,59,999);
        return timeDia >= inicio && timeDia <= fin;
      });

      let estado = "disponible";
      let fuente = null;

      if (gEventRelacionado) {
        estado = "ocupado";
        fuente = "Google Calendar";
      } else if (esBloqueadoFirestore) {
        estado = "ocupado";
        fuente = "Admin (Web)";
      } else if (reservaRelacionada) {
        estado = reservaRelacionada.status === "CONFIRMADA" ? "ocupado" : "pendiente";
        fuente = reservaRelacionada.status === "CONFIRMADA" ? "Reserva confirmada" : "Web App";
      }

      dias.push({
        dia: d,
        fecha: key,
        fechaObj,
        estado,
        fuente,
        gEvent: gEventRelacionado,
        reserva: reservaRelacionada
      });
    }

    setDiasMes(dias);
  }, [mesActual, fechasBloqueadas, reservasDelMes, googleEvents]);

  const cambiarMes = (offset) => {
    const nuevoMes = new Date(mesActual.getFullYear(), mesActual.getMonth() + offset, 1);
    mesActualRef.current = nuevoMes;
    setMesActual(nuevoMes);
    cargarDisponibilidad(nuevoMes);
    setFechaSeleccionada(null);
    setMensaje("");
  };

  const handleBloquearFecha = async () => {
    if (!fechaSeleccionada) return;
    setLoading(true);
    try {
      await bloquearFecha(fechaSeleccionada.fecha, "Bloqueado desde panel Admin");
      setMensaje(`Fecha ${fechaSeleccionada.fecha} bloqueada correctamente.`);
      await cargarDisponibilidad(mesActualRef.current);
    } catch (err) {
      setMensaje("Error al bloquear fecha: " + err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleLiberarFecha = async () => {
    if (!fechaSeleccionada) return;
    setLoading(true);
    try {
      await liberarFecha(fechaSeleccionada.fecha);
      setMensaje(`Fecha ${fechaSeleccionada.fecha} liberada correctamente.`);
      await cargarDisponibilidad(mesActualRef.current);
    } catch (err) {
      setMensaje("Error al liberar fecha: " + err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleCambiarEstadoReserva = async (bookingId, nuevoEstado) => {
    setLoading(true);
    try {
      await actualizarReserva(bookingId, { status: nuevoEstado, updatedAt: Date.now() });
      setMensaje(`Reserva actualizada a estado: ${nuevoEstado}`);
      setTodasLasReservas((current) => current.map((booking) =>
        booking.id === bookingId ? { ...booking, status: nuevoEstado, updatedAt: Date.now() } : booking
      ));
      await cargarDisponibilidad(mesActualRef.current);
      if (nuevoEstado === "CONFIRMADA") {
        const reservaConfirmada = todasLasReservas.find((reserva) => reserva.id === bookingId);
        if (reservaConfirmada) abrirEnlaceSyncGoogleCalendar({ ...reservaConfirmada, status: nuevoEstado });
      }
    } catch (err) {
      setMensaje("Error al actualizar reserva: " + err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleCrearReserva = async (event) => {
    event.preventDefault();
    const cliente = clientes.find((item) => item.id === nuevaReserva.userId);
    const importe = Number(nuevaReserva.totalArs);
    const startDate = new Date(`${nuevaReserva.date}T${nuevaReserva.startTime}:00`);
    const endDate = new Date(`${nuevaReserva.date}T${nuevaReserva.endTime}:00`);

    if (!cliente) {
      setMensaje("Selecciona un cliente registrado.");
      return;
    }
    if (!Number.isFinite(importe) || importe <= 0) {
      setMensaje("Ingresa un importe total mayor a cero.");
      return;
    }
    const startMinutes = startDate.getHours() * 60 + startDate.getMinutes();
    const endMinutes = endDate.getHours() * 60 + endDate.getMinutes();
    if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())
      || startDate.getTime() <= Date.now()
      || startMinutes < 9 * 60
      || endMinutes > 21 * 60
      || endDate.getTime() - startDate.getTime() !== 6 * 60 * 60 * 1000) {
      setMensaje("La reserva debe ser futura y durar 6 horas dentro del horario de 09:00 a 21:00.");
      return;
    }

    const fechaOcupada = reservasDelMes.some((booking) => {
      if (booking.status === "CANCELADA") return false;
      return Number(booking.startDate) < endDate.getTime()
        && Number(booking.endDate) > startDate.getTime();
    });
    const fechaBloqueada = fechasBloqueadas.some((item) => item.date === nuevaReserva.date || item.id === nuevaReserva.date);
    const fechaEnGoogle = googleEvents.some((item) => item.dateKeys?.includes(nuevaReserva.date));
    if (fechaOcupada || fechaBloqueada || fechaEnGoogle) {
      setMensaje("La fecha seleccionada ya está ocupada o bloqueada.");
      return;
    }

    setLoading(true);
    try {
      await crearReserva({
        userId: cliente.id,
        clientName: `${cliente.firstName || ""} ${cliente.lastName || ""}`.trim(),
        clientWhatsapp: cliente.whatsapp || "",
        propertyId: "el-rancho-de-coco",
        dateKey: nuevaReserva.date,
        startDate: startDate.getTime(),
        endDate: endDate.getTime(),
        ...(nuevaReserva.numPeople ? { numPeople: Number(nuevaReserva.numPeople) } : {}),
        totalArs: importe,
        notes: nuevaReserva.notes.trim(),
        status: "CONFIRMADA",
        createdBy: user.uid,
        createdAt: Date.now(),
        updatedAt: Date.now()
      });
      setMensaje("Reserva creada y asignada al cliente.");
      setNuevaReserva((current) => ({
        ...current,
        userId: "",
        totalArs: "",
        numPeople: "",
        notes: ""
      }));
      await Promise.all([
        cargarPaginaReservas(null, 1),
        cargarDisponibilidad(mesActualRef.current)
      ]);
    } catch (err) {
      console.error("Error al crear reserva:", err);
      setMensaje("No se pudo crear la reserva: " + err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleTogglePagos = async (bookingId) => {
    if (expandedBookingId === bookingId) {
      setExpandedBookingId(null);
      return;
    }

    setExpandedBookingId(bookingId);
    if (Object.prototype.hasOwnProperty.call(pagosPorReserva, bookingId)) return;

    setCargandoPagosReserva(bookingId);
    try {
      const payments = await obtenerPagosReserva(bookingId);
      setPagosPorReserva((current) => ({ ...current, [bookingId]: payments }));
    } catch (err) {
      console.error("Error al cargar pagos de la reserva:", err);
      setMensaje("No se pudieron cargar los pagos de esta reserva.");
    } finally {
      setCargandoPagosReserva(null);
    }
  };

  const handleRegistrarPago = async (event, booking) => {
    event.preventDefault();
    const amountArs = Number(pagoForm.amountArs);
    const paidArs = Number(booking.paidArs || 0);
    const balanceArs = Math.max(0, Number(booking.totalArs || 0) - paidArs);
    const isRefund = pagoForm.type === "DEVOLUCION_SENA";
    const sourcePayment = (pagosPorReserva[booking.id] || []).find(
      (payment) => payment.id === pagoForm.sourcePaymentId && payment.type !== "DEVOLUCION_SENA"
    );
    const refundableArs = sourcePayment
      ? obtenerDevolucionesPendientes(sourcePayment, pagosPorReserva[booking.id] || [])
      : 0;
    const availableArs = isRefund ? Math.min(refundableArs, paidArs) : balanceArs;

    if (isRefund && !sourcePayment) {
      setMensaje("Selecciona el pago de seña que se va a devolver.");
      return;
    }
    if (!Number.isFinite(amountArs) || amountArs <= 0 || amountArs > availableArs) {
      setMensaje(isRefund
        ? `La devolución debe ser mayor a cero y no superar el importe disponible de ${formatearImporte(availableArs)}.`
        : `El pago debe ser mayor a cero y no superar el saldo de ${formatearImporte(balanceArs)}.`);
      return;
    }

    setLoading(true);
    try {
      const movement = {
        amountArs,
        date: pagoForm.date,
        method: pagoForm.method,
        note: pagoForm.note.trim(),
        createdBy: user.uid,
        ...(isRefund ? { sourcePaymentId: pagoForm.sourcePaymentId } : {})
      };
      const paymentId = isRefund
        ? await registrarDevolucionSena(booking.id, movement)
        : await registrarPagoReserva(booking.id, movement);
      const payment = {
        id: paymentId,
        type: isRefund ? "DEVOLUCION_SENA" : "PAGO",
        amountArs,
        date: pagoForm.date,
        method: pagoForm.method,
        ...(isRefund ? { sourcePaymentId: pagoForm.sourcePaymentId } : {}),
        note: pagoForm.note.trim(),
        createdBy: user.uid,
        createdAt: Date.now()
      };
      setPagosPorReserva((current) => ({
        ...current,
        [booking.id]: [...(current[booking.id] || []), payment]
      }));
      setTodasLasReservas((current) => current.map((currentBooking) =>
        currentBooking.id === booking.id
          ? {
            ...currentBooking,
            paidArs: Number(currentBooking.paidArs || 0) + (isRefund ? -amountArs : amountArs)
          }
          : currentBooking
      ));
      setPagoForm((current) => ({ ...current, amountArs: "", note: "" }));
      setMensaje(isRefund ? "Devolución de seña registrada correctamente." : "Pago registrado correctamente.");
    } catch (err) {
      console.error("Error al registrar pago:", err);
      setMensaje("No se pudo registrar el pago: " + err.message);
    } finally {
      setLoading(false);
    }
  };

  const abrirEnlaceSyncGoogleCalendar = (reserva) => {
    const url = generarEnlaceGoogleCalendar({
      title: `Reserva Rancho de Coco: ${reserva.clientName || reserva.userEmail || reserva.userId}`,
      startDate: reserva.startDate,
      endDate: reserva.endDate,
      details: `Reserva confirmada desde la Web.\nHuéspedes: ${reserva.numPeople}\nNotas: ${reserva.notes || 'Ninguna'}`,
      location: "El Rancho de Coco"
    });
    window.open(url, "_blank");
  };

  const irPaginaAnterior = () => {
    if (paginaActual <= 1) return;
    cargarPaginaReservas(cursoresPaginas[paginaActual - 2], paginaActual - 1);
  };

  const irPaginaSiguiente = () => {
    if (!hayMasReservas || !siguienteCursor) return;
    cargarPaginaReservas(siguienteCursor, paginaActual + 1);
  };

  if (!isAdmin) {
    return (
      <div className="p-8 max-w-md mx-auto text-center">
        <div className="bg-red-50 border border-red-200 text-red-700 p-6 rounded-xl">
          <h2 className="text-xl font-bold mb-2">Acceso Restringido</h2>
          <p className="text-sm">Solo los usuarios con perfil de administrador pueden acceder a este panel.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="p-4 max-w-5xl mx-auto space-y-8">
      <header className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-800">Panel de Administración</h1>
          <p className="text-sm text-gray-500">Gestión global de reservas y sincronización con Google Calendar</p>
          <button
            type="button"
            onClick={cargarDatos}
            disabled={cargandoDatos}
            className="mt-3 px-3 py-1.5 border border-purple-200 text-purple-800 rounded hover:bg-purple-50 disabled:opacity-50 text-sm font-medium"
          >
            {cargandoDatos ? "Actualizando..." : "Actualizar datos"}
          </button>
        </div>

        <div className="flex items-center gap-4 bg-white px-4 py-2 rounded-lg border shadow-sm">
          <button
            onClick={() => cambiarMes(-1)}
            className="px-3 py-1 border border-gray-300 rounded hover:bg-gray-100 font-bold"
          >
            &larr;
          </button>
          <span className="text-lg font-semibold text-gray-800 min-w-[160px] text-center capitalize">
            {mesActual.toLocaleDateString('es-MX', { month: 'long', year: 'numeric' })}
          </span>
          <button
            onClick={() => cambiarMes(1)}
            className="px-3 py-1 border border-gray-300 rounded hover:bg-gray-100 font-bold"
          >
            &rarr;
          </button>
        </div>
      </header>

      {mensaje && (
        <div className="p-3 bg-purple-50 border border-purple-200 text-purple-800 rounded text-sm">
          {mensaje}
        </div>
      )}

      <section className="bg-white p-5 rounded-xl shadow border border-gray-200 space-y-4">
        <div>
          <h2 className="text-lg font-bold text-gray-800">Cargar y asignar reserva</h2>
          <p className="text-xs text-gray-500 mt-1">
            La reserva quedará vinculada a la cuenta del cliente y visible en sus próximas reservas.
          </p>
        </div>

        {clientesLoading ? (
          <p role="status" className="p-3 bg-purple-50 border border-purple-200 text-purple-900 rounded-lg text-sm">
            Cargando perfiles de clientes...
          </p>
        ) : clientesError ? (
          <p role="alert" className="p-3 bg-rose-50 border border-rose-200 text-rose-900 rounded-lg text-sm">
            No se pudieron cargar o normalizar los clientes: {clientesError}
          </p>
        ) : clientes.length === 0 ? (
          <p className="p-3 bg-amber-50 border border-amber-200 text-amber-900 rounded-lg text-sm">
            No hay perfiles en Firestore para asignar. Cada cliente necesita un documento en la colección users con su UID de Firebase.
          </p>
        ) : (
          <form onSubmit={handleCrearReserva} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <label className="text-xs font-semibold text-gray-700 space-y-1">
              <span>Cliente</span>
              <select
                required
                value={nuevaReserva.userId}
                onChange={(event) => setNuevaReserva((current) => ({ ...current, userId: event.target.value }))}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
              >
                <option value="">Selecciona un cliente</option>
                {clientes.map((cliente) => (
                  <option key={cliente.id} value={cliente.id}>
                    {`${cliente.firstName || ""} ${cliente.lastName || ""}`.trim() || cliente.id}
                    {cliente.whatsapp ? ` · ${cliente.whatsapp}` : ""}
                  </option>
                ))}
              </select>
            </label>

            <label className="text-xs font-semibold text-gray-700 space-y-1">
              <span>Fecha</span>
              <input
                type="date"
                required
                min={obtenerFechaLocal(new Date())}
                value={nuevaReserva.date}
                onChange={(event) => setNuevaReserva((current) => ({ ...current, date: event.target.value }))}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
              />
            </label>

            <label className="text-xs font-semibold text-gray-700 space-y-1">
              <span>Hora de inicio</span>
              <input
                type="time"
                required
                value={nuevaReserva.startTime}
                onChange={(event) => setNuevaReserva((current) => ({ ...current, startTime: event.target.value }))}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
              />
            </label>

            <label className="text-xs font-semibold text-gray-700 space-y-1">
              <span>Hora de fin (bloque de 6 horas)</span>
              <input
                type="time"
                required
                value={nuevaReserva.endTime}
                onChange={(event) => setNuevaReserva((current) => ({ ...current, endTime: event.target.value }))}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
              />
            </label>

            <label className="text-xs font-semibold text-gray-700 space-y-1">
              <span>Total acordado (ARS)</span>
              <input
                type="number"
                required
                min="1"
                step="1"
                value={nuevaReserva.totalArs}
                onChange={(event) => setNuevaReserva((current) => ({ ...current, totalArs: event.target.value }))}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
              />
            </label>

            <label className="text-xs font-semibold text-gray-700 space-y-1">
              <span>Cantidad de personas (opcional)</span>
              <input
                type="number"
                min="1"
                max="25"
                value={nuevaReserva.numPeople}
                onChange={(event) => setNuevaReserva((current) => ({ ...current, numPeople: event.target.value }))}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
              />
            </label>

            <label className="text-xs font-semibold text-gray-700 space-y-1 sm:col-span-2 lg:col-span-3">
              <span>Detalle para la reserva (opcional)</span>
              <textarea
                rows={2}
                maxLength={500}
                value={nuevaReserva.notes}
                onChange={(event) => setNuevaReserva((current) => ({ ...current, notes: event.target.value }))}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
              />
            </label>

            <div className="sm:col-span-2 lg:col-span-3">
              <button
                type="submit"
                disabled={loading}
                className="px-4 py-2 bg-purple-700 text-white rounded-lg text-sm font-bold hover:bg-purple-800 disabled:opacity-50"
              >
                {loading ? "Guardando..." : "Crear y asignar reserva"}
              </button>
            </div>
          </form>
        )}
      </section>

      {/* Secciones en Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Vista Calendario de Fechas (2 columnas) */}
        <div className="lg:col-span-2 bg-white p-4 rounded-xl shadow border border-gray-200">
          <h2 className="text-md font-bold text-gray-700 mb-3">Vista de Disponibilidad Unificada</h2>

          <div className="grid grid-cols-7 gap-1 text-center font-bold text-xs text-gray-500 mb-2">
            <div>Lun</div>
            <div>Mar</div>
            <div>Mié</div>
            <div>Jue</div>
            <div>Vie</div>
            <div>Sáb</div>
            <div>Dom</div>
          </div>

          <div className="grid grid-cols-7 gap-1" style={{ minHeight: "280px" }}>
            {diasMes.map((diaItem, idx) => {
              if (!diaItem) {
                return <div key={`empty-${idx}`} className="bg-gray-50 rounded h-12"></div>;
              }

              const isSelected = fechaSeleccionada?.fecha === diaItem.fecha;

              let bgClass = "bg-green-50 text-green-900 hover:bg-green-100 border-green-200";
              if (diaItem.estado === "ocupado") {
                bgClass = "bg-red-100 text-red-900 border-red-300 font-semibold";
              } else if (diaItem.estado === "pendiente") {
                bgClass = "bg-yellow-100 text-yellow-900 border-yellow-300 font-semibold";
              }

              return (
                <button
                  key={diaItem.fecha}
                  onClick={() => setFechaSeleccionada(diaItem)}
                  className={`h-12 border rounded-lg flex flex-col items-center justify-center transition-all ${bgClass} ${isSelected ? 'ring-2 ring-purple-600 font-bold' : ''}`}
                >
                  <span className="text-sm">{diaItem.dia}</span>
                  {diaItem.fuente === "Google Calendar" && <span className="text-[9px] text-blue-700 font-bold">Google</span>}
                  {diaItem.estado === "pendiente" && <span className="text-[10px] text-yellow-700">Pend</span>}
                  {diaItem.estado === "ocupado" && <span className="text-[10px] text-red-700">Ocupado</span>}
                </button>
              );
            })}
          </div>
        </div>

        {/* Panel lateral de Acciones sobre Día seleccionado */}
        <div className="bg-white p-5 rounded-xl shadow border border-gray-200">
          <h3 className="text-lg font-bold text-gray-800 mb-4">
            {fechaSeleccionada ? `Día: ${fechaSeleccionada.fecha}` : "Selecciona un día"}
          </h3>

          {fechaSeleccionada ? (
            <div className="space-y-4 text-sm">
              <p className="text-gray-600">
                Estado: <span className="font-semibold uppercase">{fechaSeleccionada.estado}</span>
                {fechaSeleccionada.fuente && <span className="ml-1 text-xs text-gray-500">({fechaSeleccionada.fuente})</span>}
              </p>

              {fechaSeleccionada.reserva && (
                <div className="p-3 bg-gray-50 border rounded space-y-2">
                  <p className="font-semibold text-gray-800">Detalles de Reserva Web:</p>
                  <p><span className="text-gray-500">Cliente:</span> {fechaSeleccionada.reserva.clientName || fechaSeleccionada.reserva.userEmail || fechaSeleccionada.reserva.userId}</p>
                  <p><span className="text-gray-500">Huéspedes:</span> {fechaSeleccionada.reserva.numPeople}</p>
                  {fechaSeleccionada.reserva.notes && <p><span className="text-gray-500">Notas:</span> {fechaSeleccionada.reserva.notes}</p>}
                  <p><span className="text-gray-500">Estado:</span> {fechaSeleccionada.reserva.status}</p>

                  <button
                    onClick={() => abrirEnlaceSyncGoogleCalendar(fechaSeleccionada.reserva)}
                    className="w-full mt-2 px-3 py-1.5 bg-blue-600 text-white rounded text-xs font-semibold hover:bg-blue-700 transition-colors flex items-center justify-center gap-1"
                  >
                    📅 Añadir a Google Calendar
                  </button>
                </div>
              )}

              {fechaSeleccionada.gEvent && (
                <div className="p-3 bg-blue-50 border border-blue-200 rounded space-y-1 text-blue-900">
                  <p className="font-semibold">Evento de Google Calendar:</p>
                  <p className="text-xs font-bold">{fechaSeleccionada.gEvent.summary}</p>
                  {fechaSeleccionada.gEvent.description && <p className="text-xs">{fechaSeleccionada.gEvent.description}</p>}
                </div>
              )}

              {fechaSeleccionada.reserva ? (
                <p className="pt-2 text-xs text-gray-500">
                  La disponibilidad de esta fecha se gestiona desde la reserva. Para liberarla, cancela la reserva en el listado.
                </p>
              ) : (
                <div className="pt-2 flex flex-col gap-2">
                  {fechaSeleccionada.estado === "ocupado" && fechaSeleccionada.fuente === "Admin (Web)" ? (
                    <button
                      onClick={handleLiberarFecha}
                      disabled={loading}
                      className="w-full py-2 bg-green-600 text-white rounded font-medium hover:bg-green-700 transition-colors"
                    >
                      Liberar Fecha en Web
                    </button>
                  ) : (
                    <button
                      onClick={handleBloquearFecha}
                      disabled={loading}
                      className="w-full py-2 bg-gray-700 text-white rounded font-medium hover:bg-gray-800 transition-colors"
                    >
                      Bloquear Fecha en Web
                    </button>
                  )}
                </div>
              )}
            </div>
          ) : (
            <p className="text-gray-400 text-sm italic">
              Haz clic sobre un día del calendario para gestionarlo o sincronizarlo.
            </p>
          )}
        </div>
      </div>

      {/* Lista de Reservas Registradas */}
      <div className="bg-white p-5 rounded-xl shadow border border-gray-200">
        <h2 className="text-lg font-bold text-gray-800 mb-4">Reservas registradas</h2>

        {cargandoReservas && todasLasReservas.length === 0 ? (
          <p role="status" className="text-sm text-gray-500">Cargando reservas...</p>
        ) : todasLasReservas.length === 0 ? (
          <p className="text-sm text-gray-500 italic">Todavía no hay reservas registradas.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm text-gray-600">
              <thead className="bg-gray-50 text-xs font-semibold text-gray-500 uppercase border-b">
                <tr>
                  <th className="p-3">Cliente</th>
                  <th className="p-3">Desde</th>
                  <th className="p-3">Hasta</th>
                  <th className="p-3">Personas</th>
                  <th className="p-3">Total</th>
                  <th className="p-3">Estado</th>
                  <th className="p-3">Gestión</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {todasLasReservas.map((res) => {
                  const payments = pagosPorReserva[res.id] || [];
                  const paidArs = Number(res.paidArs || 0);
                  const paymentsForRefund = payments
                    .filter((payment) => payment.type !== "DEVOLUCION_SENA")
                    .map((payment) => ({
                      ...payment,
                      refundableArs: Math.min(obtenerDevolucionesPendientes(payment, payments), paidArs)
                    }))
                    .filter((payment) => payment.refundableArs > 0);
                  const balanceArs = Math.max(0, Number(res.totalArs || 0) - paidArs);
                  const status = String(res.status || "PENDIENTE").toUpperCase();
                  const startDate = new Date(res.startDate);
                  const endDate = new Date(res.endDate);
                  const clientLabel = res.clientName || res.userEmail || res.userId;
                  const isPast = endDate.getTime() < Date.now();

                  return (
                    <React.Fragment key={res.id}>
                      <tr className="hover:bg-gray-50">
                        <td className="p-3 font-medium text-gray-800">
                          {clientLabel}
                          {res.clientWhatsapp && <span className="block text-xs text-gray-500">{res.clientWhatsapp}</span>}
                        </td>
                        <td className="p-3">
                          {Number.isNaN(startDate.getTime()) ? "—" : startDate.toLocaleString("es-AR")}
                        </td>
                        <td className="p-3">
                          {Number.isNaN(endDate.getTime()) ? "—" : endDate.toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit" })}
                        </td>
                        <td className="p-3">{res.numPeople || "—"}</td>
                        <td className="p-3">{formatearImporte(res.totalArs)}</td>
                        <td className="p-3">
                          <span className={`px-2 py-1 rounded text-xs font-bold ${status === "CONFIRMADA" ? "bg-green-100 text-green-800" : status === "FINALIZADA" ? "bg-slate-100 text-slate-700" : status === "CANCELADA" ? "bg-red-100 text-red-800" : "bg-yellow-100 text-yellow-800"}`}>
                            {estadoEtiquetas[status] || status}
                          </span>
                          <span className="block text-[11px] text-gray-500 mt-1">
                            Pagado {formatearImporte(paidArs)} · Saldo {formatearImporte(balanceArs)}
                          </span>
                        </td>
                        <td className="p-3">
                          <div className="flex flex-wrap items-center gap-2">
                            {status === "PENDIENTE" && (
                              <button
                                onClick={() => handleCambiarEstadoReserva(res.id, "CONFIRMADA")}
                                disabled={loading}
                                className="px-2 py-1 bg-green-600 text-white text-xs rounded hover:bg-green-700 disabled:opacity-50"
                              >
                                Confirmar
                              </button>
                            )}
                            {status !== "CANCELADA" && status !== "FINALIZADA" && (
                              <button
                                onClick={() => handleCambiarEstadoReserva(res.id, "CANCELADA")}
                                disabled={loading}
                                className="px-2 py-1 bg-rose-600 text-white text-xs rounded hover:bg-rose-700 disabled:opacity-50"
                              >
                                Cancelar
                              </button>
                            )}
                            {status === "CONFIRMADA" && isPast && (
                              <button
                                onClick={() => handleCambiarEstadoReserva(res.id, "FINALIZADA")}
                                disabled={loading}
                                className="px-2 py-1 bg-slate-600 text-white text-xs rounded hover:bg-slate-700 disabled:opacity-50"
                              >
                                Finalizar
                              </button>
                            )}
                            {status === "CONFIRMADA" && (
                              <button
                                onClick={() => abrirEnlaceSyncGoogleCalendar(res)}
                                className="px-2 py-1 bg-blue-600 text-white text-xs rounded hover:bg-blue-700"
                                title="Añadir este evento a tu Google Calendar"
                              >
                                📅 Google Calendar
                              </button>
                            )}
                            <button
                              onClick={() => handleTogglePagos(res.id)}
                              className="px-2 py-1 bg-purple-100 text-purple-800 text-xs rounded hover:bg-purple-200"
                            >
                              {expandedBookingId === res.id ? "Cerrar pagos" : "Pagos"}
                            </button>
                          </div>
                        </td>
                      </tr>
                      {expandedBookingId === res.id && (
                        <tr className="bg-gray-50">
                          <td colSpan="7" className="p-4">
                            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                              <div className="space-y-2">
                                <h3 className="font-bold text-gray-800 text-sm">Historial de pagos y devoluciones</h3>
                                {cargandoPagosReserva === res.id ? (
                                  <p role="status" className="text-xs text-gray-500">Cargando pagos...</p>
                                ) : payments.length === 0 ? (
                                  <p className="text-xs text-gray-500">No hay pagos cargados.</p>
                                ) : (
                                  <ul className="divide-y divide-gray-200">
                                    {payments
                                      .slice()
                                      .sort((a, b) => String(a.date).localeCompare(String(b.date)))
                                      .map((payment) => (
                                      <li key={payment.id} className="py-2 flex justify-between gap-3 text-xs">
                                        <span>
                                          {payment.date} · {payment.type === "DEVOLUCION_SENA" ? "Devolución de seña" : payment.method}
                                          {payment.type === "DEVOLUCION_SENA" && payment.method ? ` · ${payment.method}` : ""}
                                          {payment.note ? ` · ${payment.note}` : ""}
                                        </span>
                                        <span className={`font-bold ${payment.type === "DEVOLUCION_SENA" ? "text-rose-700" : ""}`}>
                                          {payment.type === "DEVOLUCION_SENA" ? "− " : "+ "}
                                          {formatearImporte(payment.amountArs)}
                                        </span>
                                      </li>
                                    ))}
                                  </ul>
                                )}
                                <p className="text-xs font-semibold text-gray-700">
                                  Total pagado neto: {formatearImporte(paidArs)} · Saldo: {formatearImporte(balanceArs)}
                                </p>
                              </div>

                              <form onSubmit={(event) => handleRegistrarPago(event, res)} className="space-y-3">
                                <h3 className="font-bold text-gray-800 text-sm">
                                  {pagoForm.type === "DEVOLUCION_SENA" ? "Registrar devolución de seña" : "Informar un pago"}
                                </h3>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                  <label className="text-xs font-semibold text-gray-700 space-y-1">
                                    <span>Movimiento</span>
                                    <select
                                      value={pagoForm.type}
                                      onChange={(event) => setPagoForm((current) => ({
                                        ...current,
                                        type: event.target.value,
                                        sourcePaymentId: "",
                                        amountArs: ""
                                      }))}
                                      className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
                                    >
                                      <option value="PAGO">Pago recibido</option>
                                      <option value="DEVOLUCION_SENA">Devolución de seña</option>
                                    </select>
                                  </label>
                                  {pagoForm.type === "DEVOLUCION_SENA" && (
                                    <label className="text-xs font-semibold text-gray-700 space-y-1">
                                      <span>Pago de seña a devolver</span>
                                      <select
                                        required
                                        value={pagoForm.sourcePaymentId}
                                        onChange={(event) => setPagoForm((current) => ({
                                          ...current,
                                          sourcePaymentId: event.target.value,
                                          amountArs: ""
                                        }))}
                                        className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
                                      >
                                        <option value="">Seleccionar pago</option>
                                        {paymentsForRefund.map((payment) => (
                                            <option key={payment.id} value={payment.id}>
                                              {payment.date} · {payment.method} · Disponible {formatearImporte(payment.refundableArs)}
                                            </option>
                                          ))}
                                      </select>
                                      {paymentsForRefund.length === 0 && (
                                        <span className="block text-[11px] text-gray-500">
                                          No hay pagos disponibles para devolver.
                                        </span>
                                      )}
                                    </label>
                                  )}
                                  <label className="text-xs font-semibold text-gray-700 space-y-1">
                                    <span>Importe (ARS)</span>
                                    <input
                                      type="number"
                                      min="1"
                                      max={pagoForm.type === "DEVOLUCION_SENA"
                                        ? paymentsForRefund.find((payment) => payment.id === pagoForm.sourcePaymentId)?.refundableArs || 0
                                        : balanceArs}
                                      step="1"
                                      required
                                      disabled={loading || (pagoForm.type === "DEVOLUCION_SENA"
                                        ? !pagoForm.sourcePaymentId || paidArs <= 0
                                        : balanceArs <= 0)}
                                      value={pagoForm.amountArs}
                                      onChange={(event) => setPagoForm((current) => ({ ...current, amountArs: event.target.value }))}
                                      className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
                                    />
                                  </label>
                                  <label className="text-xs font-semibold text-gray-700 space-y-1">
                                    <span>{pagoForm.type === "DEVOLUCION_SENA" ? "Fecha de devolución" : "Fecha de pago"}</span>
                                    <input
                                      type="date"
                                      required
                                      value={pagoForm.date}
                                      onChange={(event) => setPagoForm((current) => ({ ...current, date: event.target.value }))}
                                      className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
                                    />
                                  </label>
                                  <label className="text-xs font-semibold text-gray-700 space-y-1">
                                    <span>{pagoForm.type === "DEVOLUCION_SENA" ? "Medio de devolución" : "Medio"}</span>
                                    <select
                                      value={pagoForm.method}
                                      onChange={(event) => setPagoForm((current) => ({ ...current, method: event.target.value }))}
                                      className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
                                    >
                                      <option>Transferencia</option>
                                      <option>Efectivo</option>
                                      <option>Otro</option>
                                    </select>
                                  </label>
                                  <label className="text-xs font-semibold text-gray-700 space-y-1">
                                    <span>Referencia / nota (opcional)</span>
                                    <input
                                      maxLength="200"
                                      value={pagoForm.note}
                                      onChange={(event) => setPagoForm((current) => ({ ...current, note: event.target.value }))}
                                      className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
                                    />
                                  </label>
                                </div>
                                <button
                                  type="submit"
                                  disabled={loading || (pagoForm.type === "DEVOLUCION_SENA"
                                    ? !pagoForm.sourcePaymentId || paidArs <= 0
                                    : balanceArs <= 0)}
                                  className="px-3 py-2 bg-purple-700 text-white rounded-lg text-xs font-bold hover:bg-purple-800 disabled:opacity-50"
                                >
                                  {pagoForm.type === "DEVOLUCION_SENA" ? "Registrar devolución" : "Registrar pago"}
                                </button>
                              </form>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <div className="mt-4 flex items-center justify-between">
          <button
            type="button"
            onClick={irPaginaAnterior}
            disabled={cargandoReservas || paginaActual <= 1}
            className="px-3 py-1.5 border rounded text-sm disabled:opacity-40"
          >
            Anterior
          </button>
          <span className="text-xs text-gray-500">Página {paginaActual}</span>
          <button
            type="button"
            onClick={irPaginaSiguiente}
            disabled={cargandoReservas || !hayMasReservas}
            className="px-3 py-1.5 border rounded text-sm disabled:opacity-40"
          >
            Siguiente
          </button>
        </div>
      </div>
    </div>
  );
};

export default Admin;
