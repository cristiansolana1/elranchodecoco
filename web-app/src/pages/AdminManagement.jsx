import React, { useState, useEffect, useCallback } from "react";
import { useAuth } from "../hooks/useAuth";
import {
  obtenerUrlGoogleCalendar,
  obtenerPaginaReservas,
  actualizarReserva,
  crearReserva,
  buscarClientes,
  obtenerPagosReserva,
  registrarPagoReserva,
  registrarDevolucionSena
} from "../services/firebase";
import {
  crearDetallesReservaGoogle,
  extraerIdCalendario,
  GOOGLE_CALENDAR_ID,
  generarEnlaceGoogleCalendar
} from "../services/googleCalendar";
import { formatearImporte } from "../utils/formatters";
import { formatearFechaAdmin, formatearHoraAdmin, obtenerFechaLocal } from "../utils/dateUtils";

const RESERVAS_POR_PAGINA = 20;

const obtenerNombreCliente = (cliente) =>
  `${cliente.firstName || ""} ${cliente.lastName || ""}`.trim() || cliente.id;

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

const AdminManagement = () => {
  const { isAdmin, user } = useAuth();

  const [googleCalendarId, setGoogleCalendarId] = useState(GOOGLE_CALENDAR_ID);
  const [googleCalendarReady, setGoogleCalendarReady] = useState(false);
  const [googleCalendarConfigError, setGoogleCalendarConfigError] = useState(false);
  const [todasLasReservas, setTodasLasReservas] = useState([]);
  const [cursoresPaginas, setCursoresPaginas] = useState([null]);
  const [paginaActual, setPaginaActual] = useState(1);
  const [siguienteCursor, setSiguienteCursor] = useState(null);
  const [hayMasReservas, setHayMasReservas] = useState(false);
  const [cargandoReservas, setCargandoReservas] = useState(true);
  const [cargandoDatos, setCargandoDatos] = useState(true);
  const [filtrosFormulario, setFiltrosFormulario] = useState({
    startDateKey: "",
    endDateKey: "",
    status: ""
  });
  const [filtrosAplicados, setFiltrosAplicados] = useState({
    startDateKey: "",
    endDateKey: "",
    status: "",
    userId: ""
  });
  const [busquedaFiltroCliente, setBusquedaFiltroCliente] = useState("");
  const [clienteFiltroSeleccionado, setClienteFiltroSeleccionado] = useState(null);
  const [clientesFiltroEncontrados, setClientesFiltroEncontrados] = useState([]);
  const [buscandoFiltroCliente, setBuscandoFiltroCliente] = useState(false);
  const [errorBusquedaFiltroCliente, setErrorBusquedaFiltroCliente] = useState("");
  const [busquedaCliente, setBusquedaCliente] = useState("");
  const [clientesEncontrados, setClientesEncontrados] = useState([]);
  const [clienteSeleccionado, setClienteSeleccionado] = useState(null);
  const [buscandoClientes, setBuscandoClientes] = useState(false);
  const [errorBusquedaCliente, setErrorBusquedaCliente] = useState("");
  const [mensaje, setMensaje] = useState("");
  const [loading, setLoading] = useState(false);
  const [nuevaReserva, setNuevaReserva] = useState(() => ({
    userId: "",
    date: obtenerFechaLocal(new Date()),
    startTime: "09:00",
    endTime: "15:00",
    totalArs: "",
    notes: ""
  }));
  const [isModalOpen, setIsModalOpen] = useState(false);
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

  useEffect(() => {
    if (!isAdmin) return undefined;
    let active = true;
    obtenerUrlGoogleCalendar()
      .then((url) => {
        if (active && url) setGoogleCalendarId(extraerIdCalendario(url));
      })
      .catch((error) => {
        console.error("No se pudo cargar el calendario destino de Google:", error);
        if (active) {
          setGoogleCalendarConfigError(true);
          setMensaje("No se pudo cargar la configuración del calendario destino.");
        }
      })
      .finally(() => {
        if (active) setGoogleCalendarReady(true);
      });
    return () => {
      active = false;
    };
  }, [isAdmin]);

  const cargarPaginaReservas = useCallback(async (cursor, pagina, filtros) => {
    setCargandoReservas(true);
    try {
      const result = await obtenerPaginaReservas({
        pageSize: RESERVAS_POR_PAGINA,
        cursor,
        ...filtros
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
      await cargarPaginaReservas(null, 1, filtrosAplicados);
    } finally {
      setCargandoDatos(false);
    }
  }, [cargarPaginaReservas, filtrosAplicados]);



  useEffect(() => {
    if (isAdmin) cargarDatos();
  }, [isAdmin, cargarDatos]);

  useEffect(() => {
    const termino = busquedaFiltroCliente.trim();
    if (clienteFiltroSeleccionado || termino.length < 3) {
      setClientesFiltroEncontrados([]);
      setBuscandoFiltroCliente(false);
      setErrorBusquedaFiltroCliente("");
      return undefined;
    }

    let active = true;
    const timeoutId = window.setTimeout(async () => {
      setBuscandoFiltroCliente(true);
      setErrorBusquedaFiltroCliente("");
      try {
        const results = await buscarClientes(termino);
        if (active) setClientesFiltroEncontrados(results);
      } catch (error) {
        console.error("Error al buscar clientes para filtrar reservas:", error);
        if (active) {
          setClientesFiltroEncontrados([]);
          setErrorBusquedaFiltroCliente("No se pudieron buscar clientes. Intenta nuevamente.");
        }
      } finally {
        if (active) setBuscandoFiltroCliente(false);
      }
    }, 350);

    return () => {
      active = false;
      window.clearTimeout(timeoutId);
    };
  }, [busquedaFiltroCliente, clienteFiltroSeleccionado]);

  useEffect(() => {
    const termino = busquedaCliente.trim();
    if (clienteSeleccionado || termino.length < 3) {
      setClientesEncontrados([]);
      setBuscandoClientes(false);
      setErrorBusquedaCliente("");
      return undefined;
    }

    let active = true;
    const timeoutId = window.setTimeout(async () => {
      setBuscandoClientes(true);
      setErrorBusquedaCliente("");
      try {
        const results = await buscarClientes(termino);
        if (active) setClientesEncontrados(results);
      } catch (error) {
        console.error("Error al buscar clientes:", error);
        if (active) {
          setClientesEncontrados([]);
          setErrorBusquedaCliente("No se pudieron buscar clientes. Intenta nuevamente.");
        }
      } finally {
        if (active) setBuscandoClientes(false);
      }
    }, 350);

    return () => {
      active = false;
      window.clearTimeout(timeoutId);
    };
  }, [busquedaCliente, clienteSeleccionado]);

  const handleCambiarEstadoReserva = async (bookingId, nuevoEstado) => {
    setLoading(true);
    try {
      await actualizarReserva(bookingId, { status: nuevoEstado, updatedAt: Date.now() });
      setMensaje(`Reserva actualizada a estado: ${nuevoEstado}`);
      setTodasLasReservas((current) => current.map((booking) =>
        booking.id === bookingId ? { ...booking, status: nuevoEstado, updatedAt: Date.now() } : booking
      ));
    } catch (err) {
      setMensaje("Error al actualizar reserva: " + err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleCrearReserva = async (event) => {
    event.preventDefault();
    const cliente = clienteSeleccionado?.id === nuevaReserva.userId ? clienteSeleccionado : null;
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
    const duracionMinutos = endMinutes - startMinutes;
    if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())
      || startDate.getTime() <= Date.now()
      || startMinutes < 9 * 60
      || endMinutes > 21 * 60
      || duracionMinutos < 6 * 60
      || duracionMinutos % 60 !== 0) {
      setMensaje("La reserva debe durar al menos 6 horas (se permiten horas extras enteras) dentro del horario de 09:00 a 21:00.");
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
        totalArs: importe,
        notes: nuevaReserva.notes.trim(),
        status: "CONFIRMADA",
        createdBy: user.uid,
        createdAt: Date.now(),
        updatedAt: Date.now()
      });
      setMensaje("Reserva creada y asignada al cliente.");
      setClienteSeleccionado(null);
      setBusquedaCliente("");
      setClientesEncontrados([]);
      setNuevaReserva((current) => ({
        ...current,
        userId: "",
        totalArs: "",
        notes: ""
      }));
      setIsModalOpen(false);
      await cargarPaginaReservas(null, 1, filtrosAplicados);
    } catch (err) {
      console.error("Error al crear reserva:", err);
      setMensaje(err.message === "La fecha ya está ocupada o bloqueada."
        ? "La fecha seleccionada ya está ocupada o bloqueada."
        : "No se pudo crear la reserva: " + err.message);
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
    const evento = crearDetallesReservaGoogle(reserva);
    const url = generarEnlaceGoogleCalendar({
      title: evento.title,
      startDate: reserva.startDate,
      endDate: reserva.endDate,
      details: evento.details,
      location: "El Rancho de Coco",
      calendarId: googleCalendarId
    });
    window.open(url, "_blank");
  };

  const irPaginaAnterior = () => {
    if (paginaActual <= 1) return;
    cargarPaginaReservas(cursoresPaginas[paginaActual - 2], paginaActual - 1, filtrosAplicados);
  };

  const irPaginaSiguiente = () => {
    if (!hayMasReservas || !siguienteCursor) return;
    cargarPaginaReservas(siguienteCursor, paginaActual + 1, filtrosAplicados);
  };

  const aplicarFiltrosReservas = (event) => {
    event.preventDefault();
    const { startDateKey, endDateKey } = filtrosFormulario;
    if (startDateKey && endDateKey && startDateKey > endDateKey) {
      setMensaje("La fecha desde no puede ser posterior a la fecha hasta.");
      return;
    }
    if (busquedaFiltroCliente.trim() && !clienteFiltroSeleccionado) {
      setMensaje("Selecciona un cliente de los resultados para filtrar sus reservas.");
      return;
    }

    setMensaje("");
    setCursoresPaginas([null]);
    setPaginaActual(1);
    setSiguienteCursor(null);
    setHayMasReservas(false);
    setTodasLasReservas([]);
    setFiltrosAplicados({
      ...filtrosFormulario,
      userId: clienteFiltroSeleccionado?.id || ""
    });
  };

  const limpiarFiltrosReservas = () => {
    setMensaje("");
    setFiltrosFormulario({ startDateKey: "", endDateKey: "", status: "" });
    setBusquedaFiltroCliente("");
    setClienteFiltroSeleccionado(null);
    setClientesFiltroEncontrados([]);
    setCursoresPaginas([null]);
    setPaginaActual(1);
    setSiguienteCursor(null);
    setHayMasReservas(false);
    setTodasLasReservas([]);
    setFiltrosAplicados({ startDateKey: "", endDateKey: "", status: "", userId: "" });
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
          <p className="text-sm text-gray-500">Gestión global de reservas</p>
        </div>
        <button
          type="button"
          onClick={() => setIsModalOpen(true)}
          className="px-4 py-2 bg-purple-700 text-white font-bold text-sm rounded-xl hover:bg-purple-800 transition-colors shadow-sm flex items-center gap-1.5 self-start md:self-auto"
        >
          <span>➕</span>
          <span>Nueva Reserva</span>
        </button>
      </header>

      {mensaje && (
        <div className="p-3 bg-purple-50 border border-purple-200 text-purple-800 rounded text-sm">
          {mensaje}
        </div>
      )}

      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto">
          <div className="bg-white p-6 rounded-2xl shadow-xl border border-gray-100 max-w-2xl w-full space-y-4 relative my-8">
            <div className="flex items-center justify-between border-b border-gray-100 pb-3">
              <div>
                <h2 className="text-lg font-bold text-gray-900">Cargar y asignar reserva</h2>
                <p className="text-xs text-gray-500 mt-0.5">
                  La reserva quedará vinculada a la cuenta del cliente y visible en sus próximas reservas (Formato 24hs).
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="w-8 h-8 rounded-xl bg-gray-100 text-gray-600 hover:bg-gray-200 flex items-center justify-center font-bold text-sm"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCrearReserva} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="text-xs font-semibold text-gray-700 space-y-1 sm:col-span-2">
                <span>Cliente</span>
                <div className="relative">
                  <input
                    type="search"
                    required
                    autoComplete="off"
                    value={clienteSeleccionado
                      ? `${obtenerNombreCliente(clienteSeleccionado)}${clienteSeleccionado.whatsapp ? ` · ${clienteSeleccionado.whatsapp}` : ""}`
                      : busquedaCliente}
                    onChange={(event) => {
                      setBusquedaCliente(event.target.value);
                      setClienteSeleccionado(null);
                      setClientesEncontrados([]);
                      setBuscandoClientes(event.target.value.trim().length >= 3);
                      setNuevaReserva((current) => ({ ...current, userId: "" }));
                    }}
                    placeholder="Buscar por nombre o teléfono"
                    aria-label="Buscar cliente por nombre o teléfono"
                    aria-autocomplete="list"
                    aria-expanded={!clienteSeleccionado && clientesEncontrados.length > 0}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
                  />
                  {!clienteSeleccionado && clientesEncontrados.length > 0 && (
                    <ul
                      role="listbox"
                      className="absolute z-20 mt-1 max-h-56 w-full overflow-y-auto rounded-lg border border-gray-200 bg-white py-1 shadow-lg"
                    >
                      {clientesEncontrados.map((cliente) => (
                        <li key={cliente.id} role="option" aria-selected="false">
                          <button
                            type="button"
                            onClick={() => {
                              setClienteSeleccionado(cliente);
                              setNuevaReserva((current) => ({ ...current, userId: cliente.id }));
                              setClientesEncontrados([]);
                              setErrorBusquedaCliente("");
                            }}
                            className="w-full px-3 py-2 text-left text-sm hover:bg-purple-50"
                          >
                            <span className="block font-semibold text-gray-800">{obtenerNombreCliente(cliente)}</span>
                            {cliente.whatsapp && <span className="block text-xs text-gray-500">{cliente.whatsapp}</span>}
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
                {clienteSeleccionado && (
                  <span className="block text-xs text-emerald-700">
                    Cliente seleccionado: {obtenerNombreCliente(clienteSeleccionado)}
                  </span>
                )}
                {buscandoClientes && (
                  <span role="status" className="block text-xs text-purple-700">Buscando clientes...</span>
                )}
                {errorBusquedaCliente && (
                  <span role="alert" className="block text-xs text-rose-700">{errorBusquedaCliente}</span>
                )}
                {!clienteSeleccionado && busquedaCliente.trim().length > 0 && busquedaCliente.trim().length < 3 && (
                  <span className="block text-xs text-gray-500">Escribe al menos 3 caracteres para buscar.</span>
                )}
                {!clienteSeleccionado
                  && !buscandoClientes
                  && !errorBusquedaCliente
                  && busquedaCliente.trim().length >= 3
                  && clientesEncontrados.length === 0 && (
                    <span className="block text-xs text-gray-500">No se encontraron clientes.</span>
                  )}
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
                <span>Hora inicio (24hs: 09:00 - 15:00)</span>
                <input
                  type="time"
                  required
                  min="09:00"
                  max="15:00"
                  step="3600"
                  value={nuevaReserva.startTime}
                  onChange={(event) => setNuevaReserva((current) => ({ ...current, startTime: event.target.value }))}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
                />
              </label>

              <label className="text-xs font-semibold text-gray-700 space-y-1">
                <span>Hora fin (24hs, mín. 6hs)</span>
                <input
                  type="time"
                  required
                  min={nuevaReserva.startTime
                    ? `${String(Number(nuevaReserva.startTime.slice(0, 2)) + 6).padStart(2, "0")}:${nuevaReserva.startTime.slice(3, 5)}`
                    : "15:00"}
                  max="21:00"
                  step="3600"
                  value={nuevaReserva.endTime}
                  onChange={(event) => setNuevaReserva((current) => ({ ...current, endTime: event.target.value }))}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
                />
              </label>

              <label className="text-xs font-semibold text-gray-700 space-y-1 sm:col-span-2">
                <span>Detalle para la reserva (opcional)</span>
                <textarea
                  rows={2}
                  maxLength={500}
                  value={nuevaReserva.notes}
                  onChange={(event) => setNuevaReserva((current) => ({ ...current, notes: event.target.value }))}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
                />
              </label>

              <div className="sm:col-span-2 flex justify-end gap-2 pt-2 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 bg-gray-100 text-gray-700 rounded-lg text-sm font-bold hover:bg-gray-200"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="px-4 py-2 bg-purple-700 text-white rounded-lg text-sm font-bold hover:bg-purple-800 disabled:opacity-50"
                >
                  {loading ? "Guardando..." : "Crear y asignar reserva"}
                </button>
              </div>
            </form>
          </div>
      </div>
    )}

      {/* Lista de Reservas Registradas */}
      <div className="bg-white p-5 rounded-xl shadow border border-gray-200">
        <h2 className="text-lg font-bold text-gray-800 mb-4">Reservas registradas</h2>

        <form onSubmit={aplicarFiltrosReservas} className="mb-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
          <label className="text-xs font-semibold text-gray-700 space-y-1">
            <span>Desde</span>
            <input
              type="date"
              value={filtrosFormulario.startDateKey}
              onChange={(event) => setFiltrosFormulario((current) => ({ ...current, startDateKey: event.target.value }))}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
            />
          </label>
          <label className="text-xs font-semibold text-gray-700 space-y-1">
            <span>Hasta</span>
            <input
              type="date"
              value={filtrosFormulario.endDateKey}
              onChange={(event) => setFiltrosFormulario((current) => ({ ...current, endDateKey: event.target.value }))}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
            />
          </label>
          <label className="text-xs font-semibold text-gray-700 space-y-1">
            <span>Estado</span>
            <select
              value={filtrosFormulario.status}
              onChange={(event) => setFiltrosFormulario((current) => ({ ...current, status: event.target.value }))}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
            >
              <option value="">Todos</option>
              {Object.entries(estadoEtiquetas).map(([status, label]) => (
                <option key={status} value={status}>{label}</option>
              ))}
            </select>
          </label>
          <label className="text-xs font-semibold text-gray-700 space-y-1">
            <span>Cliente</span>
            <div className="relative">
              <input
                type="search"
                autoComplete="off"
                value={clienteFiltroSeleccionado
                  ? `${obtenerNombreCliente(clienteFiltroSeleccionado)}${clienteFiltroSeleccionado.whatsapp ? ` · ${clienteFiltroSeleccionado.whatsapp}` : ""}`
                  : busquedaFiltroCliente}
                onChange={(event) => {
                  setBusquedaFiltroCliente(event.target.value);
                  setClienteFiltroSeleccionado(null);
                  setClientesFiltroEncontrados([]);
                }}
                placeholder="Nombre o teléfono"
                aria-label="Filtrar reservas por cliente"
                aria-autocomplete="list"
                aria-expanded={!clienteFiltroSeleccionado && clientesFiltroEncontrados.length > 0}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
              />
              {!clienteFiltroSeleccionado && clientesFiltroEncontrados.length > 0 && (
                <ul role="listbox" className="absolute z-20 mt-1 max-h-56 w-full overflow-y-auto rounded-lg border border-gray-200 bg-white py-1 shadow-lg">
                  {clientesFiltroEncontrados.map((cliente) => (
                    <li key={cliente.id} role="option" aria-selected="false">
                      <button
                        type="button"
                        onClick={() => {
                          setClienteFiltroSeleccionado(cliente);
                          setBusquedaFiltroCliente("");
                          setClientesFiltroEncontrados([]);
                          setErrorBusquedaFiltroCliente("");
                        }}
                        className="w-full px-3 py-2 text-left text-sm hover:bg-purple-50"
                      >
                        <span className="block font-semibold text-gray-800">{obtenerNombreCliente(cliente)}</span>
                        {cliente.whatsapp && <span className="block text-xs text-gray-500">{cliente.whatsapp}</span>}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            {buscandoFiltroCliente && <span role="status" className="block text-xs text-purple-700">Buscando clientes...</span>}
            {errorBusquedaFiltroCliente && <span role="alert" className="block text-xs text-rose-700">{errorBusquedaFiltroCliente}</span>}
          </label>
          <div className="flex gap-2">
            <button type="submit" disabled={cargandoReservas} className="px-3 py-2 bg-purple-700 text-white rounded-lg text-sm font-medium hover:bg-purple-800 disabled:opacity-50">
              Filtrar
            </button>
            <button type="button" onClick={limpiarFiltrosReservas} disabled={cargandoReservas} className="px-3 py-2 border rounded-lg text-sm font-medium hover:bg-gray-50 disabled:opacity-50">
              Limpiar
            </button>
          </div>
        </form>

        {cargandoReservas && todasLasReservas.length === 0 ? (
          <p role="status" className="text-sm text-gray-500">Cargando reservas...</p>
        ) : todasLasReservas.length === 0 ? (
          <p className="text-sm text-gray-500 italic">
            {Object.values(filtrosAplicados).some(Boolean)
              ? "No hay reservas que coincidan con los filtros."
              : "Todavía no hay reservas registradas."}
          </p>
        ) : (
          <div className="space-y-4">
            {/* Vista Móvil (Cards) */}
            <div className="block md:hidden space-y-3">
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
                const hoyKey = obtenerFechaLocal(new Date());
                const resDateKey = res.dateKey || (!Number.isNaN(startDate.getTime()) ? obtenerFechaLocal(startDate) : "");
                const esHoy = resDateKey === hoyKey;

                return (
                  <div key={res.id} className={`bg-white p-4 rounded-xl shadow-xs border border-gray-200 space-y-3 ${esHoy ? "border-l-4 border-l-purple-700 bg-purple-50/30" : ""}`}>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-gray-900 text-sm">{clientLabel}</span>
                          {esHoy && <span className="px-1.5 py-0.5 bg-purple-700 text-white text-[10px] font-black uppercase rounded">Hoy</span>}
                        </div>
                        {res.clientWhatsapp && <span className="text-xs text-gray-500 block">{res.clientWhatsapp}</span>}
                      </div>
                      <span className={`px-2 py-1 rounded text-xs font-bold ${status === "CONFIRMADA" ? "bg-green-100 text-green-800" : status === "FINALIZADA" ? "bg-slate-100 text-slate-700" : status === "CANCELADA" ? "bg-red-100 text-red-800" : "bg-yellow-100 text-yellow-800"}`}>
                        {estadoEtiquetas[status] || status}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-xs bg-gray-50 p-2.5 rounded-lg border border-gray-100">
                      <div>
                        <span className="text-gray-400 block">Fecha</span>
                        <span className="font-semibold text-gray-800">{Number.isNaN(startDate.getTime()) ? "—" : formatearFechaAdmin(startDate)}</span>
                      </div>
                      <div>
                        <span className="text-gray-400 block">Horario</span>
                        <span className="font-semibold text-gray-800">{Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime()) ? "—" : `${formatearHoraAdmin(startDate)} a ${formatearHoraAdmin(endDate)} hs`}</span>
                      </div>
                      <div>
                        <span className="text-gray-400 block">Total</span>
                        <span className="font-semibold text-gray-800">{formatearImporte(res.totalArs)}</span>
                      </div>
                      <div>
                        <span className="text-gray-400 block">Pagado / Saldo</span>
                        <span className="font-semibold text-emerald-700">{formatearImporte(paidArs)} · Saldo {formatearImporte(balanceArs)}</span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      {status === "PENDIENTE" && (
                        <button
                          onClick={() => handleCambiarEstadoReserva(res.id, "CONFIRMADA")}
                          disabled={loading}
                          className="px-2.5 py-1 bg-green-600 text-white text-xs rounded-lg font-medium hover:bg-green-700 disabled:opacity-50"
                        >
                          Confirmar
                        </button>
                      )}
                      {status !== "CANCELADA" && status !== "FINALIZADA" && (
                        <button
                          onClick={() => handleCambiarEstadoReserva(res.id, "CANCELADA")}
                          disabled={loading}
                          className="px-2.5 py-1 bg-rose-600 text-white text-xs rounded-lg font-medium hover:bg-rose-700 disabled:opacity-50"
                        >
                          Cancelar
                        </button>
                      )}
                      {status === "CONFIRMADA" && isPast && (
                        <button
                          onClick={() => handleCambiarEstadoReserva(res.id, "FINALIZADA")}
                          disabled={loading}
                          className="px-2.5 py-1 bg-slate-600 text-white text-xs rounded-lg font-medium hover:bg-slate-700 disabled:opacity-50"
                        >
                          Finalizar
                        </button>
                      )}
                      {status === "CONFIRMADA" && (
                        <button
                          onClick={() => abrirEnlaceSyncGoogleCalendar(res)}
                          disabled={!googleCalendarReady || googleCalendarConfigError}
                          className="px-2.5 py-1 bg-blue-600 text-white text-xs rounded-lg font-medium hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
                          title="Añadir este evento a tu Google Calendar"
                        >
                          📅 G. Calendar
                        </button>
                      )}
                      <button
                        onClick={() => handleTogglePagos(res.id)}
                        className="px-2.5 py-1 bg-purple-100 text-purple-800 text-xs rounded-lg font-medium hover:bg-purple-200"
                      >
                        {expandedBookingId === res.id ? "Cerrar pagos" : "Pagos"}
                      </button>
                    </div>

                    {expandedBookingId === res.id && (
                      <div className="mt-3 p-3 bg-gray-50 rounded-xl border border-gray-200 space-y-4">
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
                          <div className="grid grid-cols-1 gap-3">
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
                    )}
                  </div>
                );
              })}
            </div>

            {/* Vista Desktop (Tabla) */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-sm text-gray-600">
                <thead className="bg-gray-50 text-xs font-semibold text-gray-500 uppercase border-b">
                  <tr>
                    <th className="p-3">Cliente</th>
                    <th className="p-3">Fecha</th>
                    <th className="p-3">Desde y hasta</th>
                    <th className="p-3">Total</th>
                    <th className="p-3">Estado</th>
                    <th className="p-3">Gestión</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {todasLasReservas.map((res) => {
                    const payments = pagosPorReserva[res.id] || [];
                    const paidArs = Number(res.paidArs || 0);
                    const balanceArs = Math.max(0, Number(res.totalArs || 0) - paidArs);
                    const status = String(res.status || "PENDIENTE").toUpperCase();
                    const startDate = new Date(res.startDate);
                    const endDate = new Date(res.endDate);
                    const clientLabel = res.clientName || res.userEmail || res.userId;
                    const isPast = endDate.getTime() < Date.now();
                    const hoyKey = obtenerFechaLocal(new Date());
                    const resDateKey = res.dateKey || (!Number.isNaN(startDate.getTime()) ? obtenerFechaLocal(startDate) : "");
                    const esHoy = resDateKey === hoyKey;

                    return (
                      <React.Fragment key={res.id}>
                        <tr className={`hover:bg-gray-50 ${esHoy ? "bg-purple-50/70 font-medium border-l-4 border-purple-600" : ""}`}>
                          <td className="p-3 font-medium text-gray-800">
                            {clientLabel}
                            {res.clientWhatsapp && <span className="block text-xs text-gray-500">{res.clientWhatsapp}</span>}
                            {esHoy && <span className="inline-block px-1.5 py-0.5 bg-purple-700 text-white text-[10px] font-black uppercase rounded mt-1">Hoy</span>}
                          </td>
                          <td className="p-3 font-medium text-gray-800">
                            {Number.isNaN(startDate.getTime()) ? "—" : formatearFechaAdmin(startDate)}
                          </td>
                          <td className="p-3 text-gray-600">
                            {Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime()) ? "—" : `${formatearHoraAdmin(startDate)} a ${formatearHoraAdmin(endDate)} hs`}
                          </td>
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
                                  disabled={!googleCalendarReady || googleCalendarConfigError}
                                  className="px-2 py-1 bg-blue-600 text-white text-xs rounded hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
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
                            <td colSpan="6" className="p-4">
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

export default AdminManagement;
