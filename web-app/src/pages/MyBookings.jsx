import React, { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../hooks/useAuth";
import { obtenerReservas, obtenerNumeroWhatsApp } from "../services/firebase";
import { CONFIG_BASE } from "../services/pricingEngine";

const estadoEstilos = {
  CONFIRMADA: "bg-emerald-100 text-emerald-800 border-emerald-200",
  PENDIENTE: "bg-amber-100 text-amber-800 border-amber-200",
  CANCELADA: "bg-rose-100 text-rose-800 border-rose-200"
};

const estadoEtiquetas = {
  CONFIRMADA: "Reserva Confirmada",
  PENDIENTE: "Solicitud Pendiente",
  CANCELADA: "Reserva Cancelada"
};

const MyBookings = () => {
  const { user, loading: authLoading } = useAuth();
  const [reservas, setReservas] = useState([]);
  const [loading, setLoading] = useState(true);
  const [whatsappNumber, setWhatsappNumber] = useState(CONFIG_BASE.whatsappNumber);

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
      setLoading(false);
      return;
    }

    obtenerReservas(user.uid)
      .then((data) => {
        if (active) {
          setReservas(data || []);
          setLoading(false);
        }
      })
      .catch((err) => {
        console.error("Error al cargar reservas del usuario:", err);
        if (active) setLoading(false);
      });

    return () => { active = false; };
  }, [user]);

  if (authLoading || loading) {
    return (
      <div className="max-w-4xl mx-auto p-6 text-center text-gray-500">
        <p className="animate-pulse text-sm font-medium">Cargando tus solicitudes y reservas...</p>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="max-w-md mx-auto my-12 p-6 bg-white rounded-2xl shadow-sm border border-gray-100 text-center space-y-4">
        <h2 className="text-xl font-bold text-gray-900">Inicia sesión para ver tus reservas</h2>
        <p className="text-xs text-gray-500">
          Debes acceder a tu cuenta para consultar el historial y estado de tus fechas solicitadas.
        </p>
        <Link
          to="/login"
          className="inline-block px-5 py-2.5 bg-purple-700 text-white text-xs font-bold rounded-xl hover:bg-purple-800 transition-colors"
        >
          Iniciar sesión
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6 pb-12">
      <header className="bg-white p-5 rounded-2xl shadow-xs border border-gray-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-black text-gray-900">Mis Solicitudes y Reservas</h1>
          <p className="text-xs text-gray-500 mt-0.5">
            Consulta el estado de las fechas que has solicitado para tus eventos.
          </p>
        </div>
        <Link
          to="/"
          className="shrink-0 px-4 py-2 bg-purple-50 text-purple-700 hover:bg-purple-100 text-xs font-bold rounded-xl transition-colors text-center"
        >
          + Nueva Reserva
        </Link>
      </header>

      {reservas.length === 0 ? (
        <div className="bg-white p-8 rounded-2xl border border-gray-100 text-center space-y-3 shadow-xs">
          <span className="text-3xl block">📅</span>
          <h2 className="text-base font-bold text-gray-800">No tienes reservas registradas</h2>
          <p className="text-xs text-gray-500 max-w-sm mx-auto">
            Aún no has enviado consultas o reservas. Explora el calendario para consultar disponibilidad y calcular tu presupuesto.
          </p>
          <div className="pt-2">
            <Link
              to="/"
              className="inline-block px-5 py-2.5 bg-purple-700 text-white text-xs font-bold rounded-xl hover:bg-purple-800 transition-colors shadow-xs"
            >
              Ver Disponibilidad y Tarifas
            </Link>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {reservas.map((reserva) => {
            const fechaObj = new Date(reserva.startDate || reserva.date);
            const fechaFormateada = !isNaN(fechaObj.getTime())
              ? fechaObj.toLocaleDateString("es-AR", {
                  weekday: "long",
                  day: "numeric",
                  month: "long",
                  year: "numeric"
                })
              : (reserva.startDate || reserva.date);

            const statusKey = (reserva.status || "PENDIENTE").toUpperCase();
            const badgeClass = estadoEstilos[statusKey] || estadoEstilos.PENDIENTE;
            const statusLabel = estadoEtiquetas[statusKey] || "Solicitud Registrada";

            const mensajeWa = `Hola! Quisiera consultar sobre mi reserva para el día ${fechaFormateada} (ID: ${reserva.id}).`;

            return (
              <div
                key={reserva.id}
                className="bg-white p-5 rounded-2xl border border-gray-100 shadow-xs space-y-3 hover:border-purple-200 transition-colors"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-gray-50 pb-3">
                  <div>
                    <span className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border uppercase ${badgeClass}`}>
                      {statusLabel}
                    </span>
                    <h3 className="text-base font-bold text-gray-900 mt-1.5 capitalize">
                      {fechaFormateada}
                    </h3>
                  </div>
                  {reserva.totalArs && (
                    <div className="text-left sm:text-right">
                      <span className="text-[10px] text-gray-400 block font-medium">Presupuesto Estimado</span>
                      <span className="text-base font-black text-purple-900">
                        ${Number(reserva.totalArs).toLocaleString("es-AR")}
                      </span>
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-gray-600">
                  <div>
                    <span className="font-semibold text-gray-700 block">⏱️ Turno:</span>
                    <span>Horario diurno (bloque de 6 hs)</span>
                  </div>
                  {reserva.notes && (
                    <div>
                      <span className="font-semibold text-gray-700 block">📝 Notas:</span>
                      <span className="italic">{reserva.notes}</span>
                    </div>
                  )}
                </div>

                <div className="pt-2 flex justify-end">
                  <a
                    href={`https://wa.me/${whatsappNumber}?text=${encodeURIComponent(mensajeWa)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3.5 py-2 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 border border-emerald-200 text-xs font-bold rounded-xl transition-colors flex items-center gap-1.5"
                  >
                    💬 Consultar por WhatsApp
                  </a>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default MyBookings;
