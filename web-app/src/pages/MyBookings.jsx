import React, { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../hooks/useAuth";
import { obtenerReservasUsuario, obtenerPagosReserva, obtenerNumeroWhatsApp } from "../services/firebase";
import { CONFIG_BASE } from "../services/pricingEngine";
import UserProfileCard from "../components/profile/UserProfileCard";
import EditProfileModal from "../components/profile/EditProfileModal";
import { formatearImporte } from "../utils/formatters";
import {
  obtenerTimestamp,
  obtenerInicioReserva,
  obtenerFinReserva,
  formatearFecha,
  formatearHora
} from "../utils/dateUtils";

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

const paymentStatusStyles = {
  Pagado: "bg-emerald-50 text-emerald-800 border-emerald-200",
  "Pago parcial": "bg-amber-50 text-amber-800 border-amber-200",
  "Pendiente de pago": "bg-rose-50 text-rose-800 border-rose-200",
  "No informado": "bg-gray-50 text-gray-700 border-gray-200"
};

const MyBookings = () => {
  const { user, loading: authLoading, updateProfile } = useAuth();
  const [reservas, setReservas] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [paymentsByBooking, setPaymentsByBooking] = useState({});
  const [expandedBookingId, setExpandedBookingId] = useState(null);
  const [loadingPaymentsId, setLoadingPaymentsId] = useState(null);
  const [whatsappNumber, setWhatsappNumber] = useState(CONFIG_BASE.whatsappNumber);

  // Estado para la pestaña activa ("proximas" o "historial")
  const [activeTab, setActiveTab] = useState("proximas");

  // Estado para la edición de perfil
  const [isEditingProfile, setIsEditingProfile] = useState(false);
  const [profileError, setProfileError] = useState("");
  const [profileSuccess, setProfileSuccess] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);

  useEffect(() => {
    let active = true;
    obtenerNumeroWhatsApp().then((num) => {
      if (active && num) setWhatsappNumber(num);
    });
    return () => { active = false; };
  }, []);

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
  }, [user]);

  const handleOpenEditProfile = () => {
    setProfileError("");
    setIsEditingProfile(true);
  };

  const handleSaveProfile = async (profileData) => {
    setSavingProfile(true);
    setProfileError("");
    setProfileSuccess("");

    try {
      await updateProfile(profileData);
      setProfileSuccess("¡Datos de contacto actualizados con éxito!");
      setIsEditingProfile(false);
      setTimeout(() => setProfileSuccess(""), 4000);
    } catch (err) {
      setProfileError(err.message || "Error al actualizar los datos.");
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

  const handleWhatsAppBooking = (reserva) => {
    const fechaStr = formatearFecha(obtenerInicioReserva(reserva), { day: 'numeric', month: 'long', year: 'numeric' });
    const text = encodeURIComponent(`Hola! Quisiera consultar sobre mi reserva para el ${fechaStr} en El Rancho de Coco.`);
    window.open(`https://wa.me/${whatsappNumber}?text=${text}`, "_blank");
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

    const paymentBadgeStyle = paymentStatusStyles[paymentStatus] || paymentStatusStyles["No informado"];

    return (
      <article
        key={reserva.id}
        className="bg-white p-5 rounded-2xl border border-gray-100 shadow-xs space-y-4 transition-all hover:border-purple-200"
      >
        <header className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 border-b border-gray-50 pb-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border uppercase ${badgeClass}`}>
                {statusLabel}
              </span>
              <span className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border uppercase ${paymentBadgeStyle}`}>
                {paymentStatus}
              </span>
            </div>
            <h3 className="text-base font-bold text-gray-900 mt-2 capitalize">
              {formatearFecha(fechaInicio, {
                weekday: "long",
                day: "numeric",
                month: "long",
                year: "numeric"
              })}
            </h3>
            <p className="text-xs text-gray-500 mt-1">
              ⏱️ {formatearHora(fechaInicio)}
              {" – "}
              {formatearHora(fechaFin)} hs
            </p>
          </div>
          <div className="text-left sm:text-right">
            <span className="text-[10px] text-gray-400 block font-medium">Total acordado</span>
            <span className="text-base font-black text-purple-900">{formatearImporte(totalArs)}</span>
          </div>
        </header>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-gray-600 bg-gray-50/70 p-3 rounded-xl">
          {reserva.numPeople && (
            <p><span className="font-semibold text-gray-700">👥 Personas:</span> {reserva.numPeople}</p>
          )}
          {reserva.notes && (
            <p className="sm:col-span-2"><span className="font-semibold text-gray-700">📝 Detalle:</span> {reserva.notes}</p>
          )}
          <p><span className="font-semibold text-gray-700">💵 Pagado neto:</span> {formatearImporte(paidArs)}</p>
          <p><span className="font-semibold text-gray-700">⏳ Saldo pendiente:</span> {formatearImporte(saldoArs)}</p>
        </div>

        {/* Acciones Rápidas Directas (Mobile & Desktop Friendly) */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2 pt-2 border-t border-gray-100">
          <button
            type="button"
            onClick={() => alternarPagos(reserva.id)}
            className="px-4 py-2.5 bg-purple-50 hover:bg-purple-100 text-purple-900 text-xs font-bold rounded-xl transition-colors flex items-center justify-center gap-1.5 min-h-11"
          >
            <span>💳</span>
            <span>{expandedBookingId === reserva.id ? "Ocultar pagos y saldo" : "Ver pagos y saldo"}</span>
          </button>

          <button
            type="button"
            onClick={() => handleWhatsAppBooking(reserva)}
            className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl transition-colors flex items-center justify-center gap-1.5 shadow-2xs min-h-11"
          >
            <span>💬</span>
            <span>Consultar por WhatsApp</span>
          </button>
        </div>

        {expandedBookingId === reserva?.id || expandedBookingId === reserva.id && (
          <div className="pt-2">
            {expandedBookingId === reserva.id && (
              <div className="bg-purple-50/40 p-4 rounded-xl border border-purple-100 space-y-3">
                <h4 className="text-xs font-bold text-gray-800">Pagos y devoluciones registrados</h4>
                {loadingPaymentsId === reserva.id ? (
                  <p role="status" className="text-xs text-gray-500 animate-pulse">Cargando pagos...</p>
                ) : paymentsByBooking[reserva.id]?.length ? (
                  <ul className="divide-y divide-purple-100">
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
                  <p className="text-xs text-gray-500 italic">Aún no hay pagos ni devoluciones registrados.</p>
                )}
              </div>
            )}
          </div>
        )}
      </article>
    );
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6 pb-12">
      <header className="bg-white p-5 rounded-2xl shadow-xs border border-gray-100">
        <h1 className="text-xl font-black text-gray-900">Mis Reservas</h1>
        <p className="text-xs text-gray-500 mt-0.5">
          Consulta las reservas y los pagos que el administrador asignó a tu cuenta.
        </p>
      </header>

      {/* Tarjeta de Perfil Modularizada */}
      <UserProfileCard user={user} onEditProfile={handleOpenEditProfile} />

      {/* Mensaje de éxito al actualizar perfil */}
      {profileSuccess && (
        <div role="status" className="p-3.5 bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-xl text-sm font-semibold flex items-center gap-2">
          <span>✅</span>
          <span>{profileSuccess}</span>
        </div>
      )}

      {/* Modal de Edición de Perfil Modularizado */}
      <EditProfileModal
        isOpen={isEditingProfile}
        onClose={() => setIsEditingProfile(false)}
        user={user}
        onSave={handleSaveProfile}
        saving={savingProfile}
        error={profileError}
      />

      {error && (
        <div role="alert" className="p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl text-sm">
          {error}
        </div>
      )}

      {/* Pestañas de Navegación (Tabs) Optimizado para Celulares */}
      <div className="flex bg-gray-100 p-1 rounded-2xl gap-1">
        <button
          type="button"
          onClick={() => setActiveTab("proximas")}
          className={`flex-1 py-3 px-4 text-xs font-bold rounded-xl transition-all min-h-11 flex items-center justify-center gap-2 ${activeTab === "proximas" ? 'bg-white text-purple-950 shadow-sm' : 'text-gray-600 hover:text-gray-900'}`}
        >
          <span>📅 Próximas reservas</span>
          <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${activeTab === "proximas" ? 'bg-purple-100 text-purple-900' : 'bg-gray-200 text-gray-700'}`}>
            {proximas.length}
          </span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("historial")}
          className={`flex-1 py-3 px-4 text-xs font-bold rounded-xl transition-all min-h-11 flex items-center justify-center gap-2 ${activeTab === "historial" ? 'bg-white text-purple-950 shadow-sm' : 'text-gray-600 hover:text-gray-900'}`}
        >
          <span>📋 Historial</span>
          <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${activeTab === "historial" ? 'bg-purple-100 text-purple-900' : 'bg-gray-200 text-gray-700'}`}>
            {historial.length}
          </span>
        </button>
      </div>

      {/* Contenido según Pestaña Activa */}
      {activeTab === "proximas" ? (
        <section className="space-y-3">
          {proximas.length
            ? proximas.map(renderReserva)
            : (
              <div className="bg-white p-6 rounded-2xl border border-gray-100 text-center space-y-3">
                <span className="text-3xl">🌴</span>
                <p className="text-sm text-gray-600 font-medium">No tienes reservas próximas asignadas.</p>
                <Link
                  to="/calendar"
                  className="inline-block px-4 py-2.5 bg-purple-700 text-white text-xs font-bold rounded-xl hover:bg-purple-800 transition-colors shadow-xs"
                >
                  📅 Ver disponibilidad y reservar
                </Link>
              </div>
            )}
        </section>
      ) : (
        <section className="space-y-3">
          {historial.length
            ? historial.map(renderReserva)
            : <p className="bg-white p-5 rounded-2xl border border-gray-100 text-sm text-gray-500 italic text-center">Todavía no tienes reservas en el historial.</p>}
        </section>
      )}

    </div>
  );
};

export default MyBookings;
