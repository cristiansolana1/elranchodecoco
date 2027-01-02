import React, { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../hooks/useAuth";
import { obtenerReservasUsuario, obtenerPagosReserva } from "../services/firebase";

const estadoEstilos = {
  CONFIRMADA: "bg-emerald-100 text-emerald-800 border-emerald-200",
  PENDIENTE: "bg-amber-100 text-amber-800 border-amber-200",
  FINALIZADA: "bg-slate-100 text-slate-700 border-slate-200",
  CANCELADA: "bg-rose-100 text-rose-800 border-rose-200"
};

const estadoEtiquetas = {
  CONFIRMADA: "Confirmada",
  PENDIENTE: "Pendiente",
  FINALIZADA: "Finalizada",
  CANCELADA: "Cancelada"
};

const obtenerTimestamp = (value) => {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value === "number") return value;
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const date = new Date(Number(value.slice(0, 4)), Number(value.slice(5, 7)) - 1, Number(value.slice(8, 10)));
    return date.getTime();
  }
  const timestamp = new Date(value).getTime();
  return Number.isNaN(timestamp) ? null : timestamp;
};

const obtenerInicioReserva = (booking) => booking.startDate ?? booking.date;
const obtenerFinReserva = (booking) => booking.endDate ?? booking.startDate ?? booking.date;

const formatearFecha = (value, options = {}) => {
  if (value === null || value === undefined || value === "") return "Fecha no disponible";
  const isDateOnly = typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);
  const date = isDateOnly
    ? new Date(Date.UTC(Number(value.slice(0, 4)), Number(value.slice(5, 7)) - 1, Number(value.slice(8, 10)), 12))
    : new Date(value);
  return Number.isNaN(date.getTime())
    ? "Fecha no disponible"
    : date.toLocaleDateString("es-AR", {
      ...options,
      timeZone: isDateOnly ? "UTC" : "America/Argentina/Jujuy"
    });
};

const formatearHora = (value) => {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) return "Horario no especificado";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "—"
    : date.toLocaleTimeString("es-AR", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
      timeZone: "America/Argentina/Jujuy"
    });
};

const formatearImporte = (value) =>
  `$${Number(value || 0).toLocaleString("es-AR")}`;

const MyBookings = () => {
  const { user, loading: authLoading, updateProfile } = useAuth();
  const [reservas, setReservas] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  const [paymentsByBooking, setPaymentsByBooking] = useState({});
  const [expandedBookingId, setExpandedBookingId] = useState(null);
  const [loadingPaymentsId, setLoadingPaymentsId] = useState(null);

  // Estado para la edición de perfil (Teléfono / WhatsApp)
  const [isEditingProfile, setIsEditingProfile] = useState(false);
  const [phoneInput, setPhoneInput] = useState("");
  const [firstNameInput, setFirstNameInput] = useState("");
  const [lastNameInput, setLastNameInput] = useState("");
  const [profileError, setProfileError] = useState("");
  const [profileSuccess, setProfileSuccess] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);

  // Carga optimizada de reservas (sin consultas innecesarias de pagos globales)
  useEffect(() => {
    let active = true;

    if (!user) {
      setReservas([]);
      setPaymentsByBooking({});
      setExpandedBookingId(null);
      setLoading(false);
      return () => { active = false; };
    }

    setLoading(true);
    setError("");
    setPaymentsByBooking({});
    setExpandedBookingId(null);

    const cargarReservas = async () => {
      try {
        const bookings = await obtenerReservasUsuario(user.uid);
        if (active) setReservas(bookings);
      } catch (loadError) {
        console.error("Error al cargar las reservas del usuario:", loadError);
        if (active) {
          setError("No pudimos cargar tus reservas. Intenta actualizar la página.");
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    cargarReservas();
    return () => { active = false; };
  }, [user, refreshKey]);

  const handleOpenEditProfile = () => {
    setPhoneInput(user?.whatsapp || "");
    setFirstNameInput(user?.firstName || "");
    setLastNameInput(user?.lastName || "");
    setProfileError("");
    setIsEditingProfile(true);
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    const cleanPhone = phoneInput.trim();
    const digitsOnly = cleanPhone.replace(/\D/g, "");
    if (!cleanPhone || digitsOnly.length < 8) {
      setProfileError("Por favor ingresa un número de teléfono o WhatsApp válido (mínimo 8 dígitos).");
      return;
    }

    setSavingProfile(true);
    setProfileError("");
    setProfileSuccess("");

    try {
      await updateProfile({
        whatsapp: cleanPhone,
        firstName: firstNameInput.trim() || user?.firstName || "",
        lastName: lastNameInput.trim() || user?.lastName || ""
      });
      setProfileSuccess("¡Número de teléfono actualizado con éxito!");
      setIsEditingProfile(false);
      setTimeout(() => setProfileSuccess(""), 4000);
    } catch (err) {
      setProfileError(err.message || "Error al actualizar el teléfono.");
    } finally {
      setSavingProfile(false);
    }
  };

  const alternarPagos = async (bookingId) => {
    if (expandedBookingId === bookingId) {
      setExpandedBookingId(null);
      return;
    }

    setExpandedBookingId(bookingId);
    if (Object.prototype.hasOwnProperty.call(paymentsByBooking, bookingId)) return;

    setLoadingPaymentsId(bookingId);
    try {
      const payments = await obtenerPagosReserva(bookingId);
      setPaymentsByBooking((current) => ({ ...current, [bookingId]: payments }));
    } catch (loadError) {
      console.error("Error al cargar los pagos de la reserva:", loadError);
      setError("No pudimos cargar los pagos de esta reserva.");
    } finally {
      setLoadingPaymentsId(null);
    }
  };

  if (authLoading || loading) {
    return (
      <div className="max-w-4xl mx-auto p-6 text-center text-gray-500">
        <p className="animate-pulse text-sm font-medium">Cargando tus reservas...</p>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="max-w-md mx-auto my-12 p-6 bg-white rounded-2xl shadow-sm border border-gray-100 text-center space-y-4">
        <h2 className="text-xl font-bold text-gray-900">Inicia sesión para ver tus reservas</h2>
        <p className="text-xs text-gray-500">Solo podrás consultar las reservas asignadas a tu cuenta.</p>
        <Link
          to="/login"
          className="inline-block px-5 py-2.5 bg-purple-700 text-white text-xs font-bold rounded-xl hover:bg-purple-800 transition-colors"
        >
          Iniciar sesión
        </Link>
      </div>
    );
  }

  const now = Date.now();
  const historialEstados = new Set(["CANCELADA", "FINALIZADA"]);
  const proximas = reservas
    .filter((booking) => {
      const endDate = obtenerTimestamp(obtenerFinReserva(booking));
      return !historialEstados.has(String(booking.status).toUpperCase()) && endDate !== null && endDate >= now;
    })
    .sort((a, b) => (obtenerTimestamp(obtenerInicioReserva(a)) || 0) - (obtenerTimestamp(obtenerInicioReserva(b)) || 0));
  const historial = reservas
    .filter((booking) => {
      const endDate = obtenerTimestamp(obtenerFinReserva(booking));
      return historialEstados.has(String(booking.status).toUpperCase()) || endDate === null || endDate < now;
    })
    .sort((a, b) => (obtenerTimestamp(obtenerInicioReserva(b)) || 0) - (obtenerTimestamp(obtenerInicioReserva(a)) || 0));

  const renderReserva = (reserva) => {
    const fechaInicio = obtenerInicioReserva(reserva);
    const fechaFin = reserva.endDate ?? fechaInicio;
    const statusKey = String(reserva.status || "PENDIENTE").toUpperCase();
    const badgeClass = estadoEstilos[statusKey] || estadoEstilos.PENDIENTE;
    const statusLabel = estadoEtiquetas[statusKey] || "Registrada";
    const totalArs = Number(reserva.totalArs || 0);
    const paidArs = Number(reserva.paidArs || 0);
    const saldoArs = Math.max(0, totalArs - paidArs);
    const paymentStatus = totalArs <= 0
      ? "No informado"
      : paidArs >= totalArs
        ? "Pagado"
        : paidArs > 0
          ? "Pago parcial"
          : "Pendiente de pago";

    return (
      <article
        key={reserva.id}
        className="bg-white p-5 rounded-2xl border border-gray-100 shadow-xs space-y-4"
      >
        <header className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 border-b border-gray-50 pb-3">
          <div>
            <span className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border uppercase ${badgeClass}`}>
              {statusLabel}
            </span>
            <h3 className="text-base font-bold text-gray-900 mt-2 capitalize">
              {formatearFecha(fechaInicio, {
                weekday: "long",
                day: "numeric",
                month: "long",
                year: "numeric"
              })}
            </h3>
            <p className="text-xs text-gray-500 mt-1">
              {formatearHora(fechaInicio)}
              {" – "}
              {formatearHora(fechaFin)}
            </p>
          </div>
          <div className="text-left sm:text-right">
            <span className="text-[10px] text-gray-400 block font-medium">Total acordado</span>
            <span className="text-base font-black text-purple-900">{formatearImporte(totalArs)}</span>
          </div>
        </header>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-gray-600">
          {reserva.numPeople && (
            <p><span className="font-semibold text-gray-700">Personas:</span> {reserva.numPeople}</p>
          )}
          {reserva.notes && (
            <p><span className="font-semibold text-gray-700">Detalle:</span> {reserva.notes}</p>
          )}
          <p><span className="font-semibold text-gray-700">Pagado neto:</span> {formatearImporte(paidArs)}</p>
          <p><span className="font-semibold text-gray-700">Saldo pendiente:</span> {formatearImporte(saldoArs)}</p>
          <p><span className="font-semibold text-gray-700">Estado del pago:</span> {paymentStatus}</p>
        </div>

        <div className="space-y-2">
          <button
            type="button"
            onClick={() => alternarPagos(reserva.id)}
            className="text-xs font-bold text-purple-800 hover:text-purple-950"
          >
            {expandedBookingId === reserva.id ? "Ocultar pagos" : "Ver pagos"}
          </button>
          {expandedBookingId === reserva.id && (
            <div>
              <h4 className="text-xs font-bold text-gray-800">Pagos y devoluciones registrados</h4>
              {loadingPaymentsId === reserva.id ? (
                <p role="status" className="text-xs text-gray-500">Cargando pagos...</p>
              ) : paymentsByBooking[reserva.id]?.length ? (
                <ul className="divide-y divide-gray-100">
                  {paymentsByBooking[reserva.id]
                    .slice()
                    .sort((a, b) => String(b.date).localeCompare(String(a.date)))
                    .map((payment) => (
                      <li key={payment.id} className="py-2 flex flex-wrap justify-between gap-2 text-xs">
                        <span className="text-gray-600">
                          {formatearFecha(payment.date)} · {payment.type === "DEVOLUCION_SENA" ? "Devolución de seña" : payment.method}
                          {payment.type === "DEVOLUCION_SENA" && payment.method ? ` · ${payment.method}` : ""}
                          {payment.note ? ` · ${payment.note}` : ""}
                        </span>
                        <span className={`font-bold ${payment.type === "DEVOLUCION_SENA" ? "text-rose-700" : "text-gray-800"}`}>
                          {payment.type === "DEVOLUCION_SENA" ? "− " : "+ "}
                          {formatearImporte(payment.amountArs)}
                        </span>
                      </li>
                    ))}
                </ul>
              ) : (
                <p className="text-xs text-gray-500">Aún no hay pagos ni devoluciones registrados.</p>
              )}
            </div>
          )}
        </div>
      </article>
    );
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6 pb-12">
      <header className="bg-white p-5 rounded-2xl shadow-xs border border-gray-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-black text-gray-900">Mis Reservas</h1>
          <p className="text-xs text-gray-500 mt-0.5">
            Consulta las reservas y los pagos que el administrador asignó a tu cuenta.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setRefreshKey((current) => current + 1)}
          disabled={loading}
          className="px-4 py-2 bg-purple-50 text-purple-700 hover:bg-purple-100 text-xs font-bold rounded-xl disabled:opacity-50"
        >
          {loading ? "Actualizando..." : "Actualizar"}
        </button>
      </header>

      {/* Tarjeta de Perfil y Datos de Contacto del Cliente */}
      <section className="bg-white p-5 rounded-2xl shadow-xs border border-gray-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-purple-100 text-purple-900 font-black flex items-center justify-center text-lg shadow-2xs shrink-0">
            {user?.firstName ? user.firstName[0].toUpperCase() : (user?.email ? user.email[0].toUpperCase() : "U")}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base font-bold text-gray-900">
                {user?.firstName || user?.lastName ? `${user.firstName || ""} ${user.lastName || ""}`.trim() : (user?.displayName || "Usuario")}
              </h2>
              {user?.role === "admin" && (
                <span className="text-[10px] font-black uppercase tracking-wider text-purple-700 bg-purple-50 px-2 py-0.5 rounded-md">
                  Admin
                </span>
              )}
            </div>
            <p className="text-xs text-gray-500 font-medium truncate max-w-xs">{user?.email}</p>
            <div className="flex items-center gap-1.5 mt-1 text-xs text-gray-700">
              <span className="font-semibold text-gray-500">WhatsApp:</span>
              <span className="font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-lg border border-emerald-100">
                {user?.whatsapp ? user.whatsapp : "No especificado"}
              </span>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={handleOpenEditProfile}
          className="px-4 py-2.5 bg-purple-900 text-white hover:bg-purple-950 text-xs font-bold rounded-xl transition-colors shadow-2xs flex items-center justify-center gap-2 shrink-0"
        >
          <span>📱</span>
          <span>Editar teléfono</span>
        </button>
      </section>

      {/* Mensaje de éxito al actualizar perfil */}
      {profileSuccess && (
        <div role="status" className="p-3.5 bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-xl text-sm font-semibold flex items-center gap-2">
          <span>✅</span>
          <span>{profileSuccess}</span>
        </div>
      )}

      {/* Modal de Edición de Perfil (Optimizado para Mobile & Desktop) */}
      {isEditingProfile && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-gray-900/60 backdrop-blur-xs overflow-y-auto min-h-full"
        >
          <div className="bg-white rounded-t-3xl sm:rounded-2xl shadow-xl border border-gray-100 max-w-md w-full p-5 sm:p-6 space-y-4 max-h-[90vh] sm:max-h-[85vh] overflow-y-auto my-0 sm:my-auto transform transition-all">
            <div className="flex items-center justify-between border-b border-gray-100 pb-3">
              <div>
                <h3 className="text-base sm:text-lg font-bold text-gray-900">Actualizar datos de contacto</h3>
                <p className="text-xs text-gray-500 mt-0.5">Mantén tu número de WhatsApp actualizado para coordinar reservas.</p>
              </div>
              <button
                type="button"
                onClick={() => setIsEditingProfile(false)}
                className="text-gray-400 hover:text-gray-600 p-2 min-w-10 min-h-10 rounded-xl hover:bg-gray-100 flex items-center justify-center text-lg"
                aria-label="Cerrar modal"
              >
                ✕
              </button>
            </div>

            {profileError && (
              <div role="alert" className="p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl text-xs font-medium">
                {profileError}
              </div>
            )}

            <form onSubmit={handleSaveProfile} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-gray-700 uppercase mb-1">
                  Número de WhatsApp / Teléfono *
                </label>
                <input
                  type="tel"
                  required
                  value={phoneInput}
                  onChange={(e) => setPhoneInput(e.target.value)}
                  placeholder="Ej. +54 9 388 6000000"
                  className="w-full px-4 py-3 border border-gray-300 rounded-xl text-gray-900 text-base sm:text-sm focus:ring-2 focus:ring-purple-700 focus:outline-none font-medium min-h-12"
                />
                <p className="text-[11px] text-gray-400 mt-1">
                  Este número se utiliza para vincular y confirmar tus reservas con la administración.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-gray-700 uppercase mb-1">Nombre</label>
                  <input
                    type="text"
                    value={firstNameInput}
                    onChange={(e) => setFirstNameInput(e.target.value)}
                    placeholder="Tu nombre"
                    className="w-full px-4 py-3 sm:py-2.5 border border-gray-300 rounded-xl text-gray-900 text-base sm:text-sm focus:ring-2 focus:ring-purple-700 focus:outline-none font-medium min-h-12 sm:min-h-10"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-700 uppercase mb-1">Apellido</label>
                  <input
                    type="text"
                    value={lastNameInput}
                    onChange={(e) => setLastNameInput(e.target.value)}
                    placeholder="Tu apellido"
                    className="w-full px-4 py-3 sm:py-2.5 border border-gray-300 rounded-xl text-gray-900 text-base sm:text-sm focus:ring-2 focus:ring-purple-700 focus:outline-none font-medium min-h-12 sm:min-h-10"
                  />
                </div>
              </div>

              <div className="flex flex-col-reverse sm:flex-row items-center justify-end gap-2 pt-3 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setIsEditingProfile(false)}
                  disabled={savingProfile}
                  className="w-full sm:w-auto px-4 py-3 sm:py-2.5 text-xs font-bold text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-xl transition-colors min-h-12 sm:min-h-10"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingProfile}
                  className="w-full sm:w-auto px-5 py-3 sm:py-2.5 text-xs font-bold text-white bg-purple-700 hover:bg-purple-800 rounded-xl transition-colors shadow-xs disabled:opacity-50 min-h-12 sm:min-h-10"
                >
                  {savingProfile ? "Guardando..." : "Guardar cambios"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {error && (
        <div role="alert" className="p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl text-sm">
          {error}
        </div>
      )}

      <section className="space-y-3">
        <h2 className="text-base font-bold text-gray-800">Próximas reservas ({proximas.length})</h2>
        {proximas.length
          ? proximas.map(renderReserva)
          : <p className="bg-white p-5 rounded-xl border border-gray-100 text-sm text-gray-500">No tienes reservas próximas asignadas.</p>}
      </section>

      <section className="space-y-3">
        <h2 className="text-base font-bold text-gray-800">Historial ({historial.length})</h2>
        {historial.length
          ? historial.map(renderReserva)
          : <p className="bg-white p-5 rounded-xl border border-gray-100 text-sm text-gray-500">Todavía no tienes reservas en el historial.</p>}
      </section>

    </div>
  );
};

export default MyBookings;
