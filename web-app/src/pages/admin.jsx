import React, { useState, useEffect, useCallback } from "react";
import { useAuth } from "../hooks/useAuth";
import {
  bloquearFecha,
  liberarFecha,
  obtenerFechasBloqueadas,
  obtenerReservas,
  actualizarReserva,
  eliminarReserva
} from "../services/firebase";
import {
  obtenerEventosGoogleCalendar,
  generarEnlaceGoogleCalendar
} from "../services/googleCalendar";

const Admin = () => {
  const { isAdmin } = useAuth();

  const [mesActual, setMesActual] = useState(new Date());
  const [diasMes, setDiasMes] = useState([]);
  const [fechasBloqueadas, setFechasBloqueadas] = useState([]);
  const [todasLasReservas, setTodasLasReservas] = useState([]);
  const [googleEvents, setGoogleEvents] = useState([]);
  const [fechaSeleccionada, setFechaSeleccionada] = useState(null);
  const [mensaje, setMensaje] = useState("");
  const [loading, setLoading] = useState(false);

  const cargarDatos = useCallback(async () => {
    try {
      const bloq = await obtenerFechasBloqueadas();
      setFechasBloqueadas(bloq || []);

      const res = await obtenerReservas();
      setTodasLasReservas(res || []);

      const gEvents = await obtenerEventosGoogleCalendar();
      setGoogleEvents(gEvents || []);
    } catch (err) {
      console.error("Error al cargar datos en Admin:", err);
    }
  }, []);

  useEffect(() => {
    if (isAdmin) {
      cargarDatos();
      const intervalId = window.setInterval(cargarDatos, 5 * 60 * 1000);
      return () => window.clearInterval(intervalId);
    }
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

      const reservaRelacionada = todasLasReservas.find(r => {
        if (r.status === "CANCELADA") return false;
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
  }, [mesActual, fechasBloqueadas, todasLasReservas, googleEvents]);

  const cambiarMes = (offset) => {
    setMesActual(new Date(mesActual.getFullYear(), mesActual.getMonth() + offset, 1));
    setFechaSeleccionada(null);
    setMensaje("");
  };

  const handleBloquearFecha = async () => {
    if (!fechaSeleccionada) return;
    setLoading(true);
    try {
      await bloquearFecha(fechaSeleccionada.fecha, "Bloqueado desde panel Admin");
      setMensaje(`Fecha ${fechaSeleccionada.fecha} bloqueada correctamente.`);
      await cargarDatos();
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
      await cargarDatos();
    } catch (err) {
      setMensaje("Error al liberar fecha: " + err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleCambiarEstadoReserva = async (bookingId, nuevoEstado) => {
    setLoading(true);
    try {
      await actualizarReserva(bookingId, { status: nuevoEstado });
      setMensaje(`Reserva actualizada a estado: ${nuevoEstado}`);
      await cargarDatos();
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

  const handleEliminarReserva = async (bookingId) => {
    if (!window.confirm("¿Confirmas eliminar esta reserva?")) return;
    setLoading(true);
    try {
      await eliminarReserva(bookingId);
      setMensaje("Reserva eliminada.");
      await cargarDatos();
    } catch (err) {
      setMensaje("Error al eliminar reserva: " + err.message);
    } finally {
      setLoading(false);
    }
  };

  const abrirEnlaceSyncGoogleCalendar = (reserva) => {
    const url = generarEnlaceGoogleCalendar({
      title: `Reserva Rancho de Coco: ${reserva.userEmail || reserva.userId}`,
      startDate: reserva.startDate,
      endDate: reserva.endDate,
      details: `Reserva confirmada desde la Web.\nHuéspedes: ${reserva.numPeople}\nNotas: ${reserva.notes || 'Ninguna'}`,
      location: "El Rancho de Coco"
    });
    window.open(url, "_blank");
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
                  <p><span className="text-gray-500">Cliente:</span> {fechaSeleccionada.reserva.userEmail || fechaSeleccionada.reserva.userId}</p>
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
        <h2 className="text-lg font-bold text-gray-800 mb-4">Todas las Solicitudes de Reserva ({todasLasReservas.length})</h2>

        {todasLasReservas.length === 0 ? (
          <p className="text-sm text-gray-500 italic">No hay reservas registradas en el sistema.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm text-gray-600">
              <thead className="bg-gray-50 text-xs font-semibold text-gray-500 uppercase border-b">
                <tr>
                  <th className="p-3">Cliente</th>
                  <th className="p-3">Desde</th>
                  <th className="p-3">Hasta</th>
                  <th className="p-3">Personas</th>
                  <th className="p-3">Estado</th>
                  <th className="p-3">Acciones / Sincronización</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {todasLasReservas.map((res) => {
                  const desde = new Date(res.startDate).toLocaleDateString('es-MX');
                  const hasta = new Date(res.endDate).toLocaleDateString('es-MX');

                  return (
                    <tr key={res.id} className="hover:bg-gray-50">
                      <td className="p-3 font-medium text-gray-800">{res.userEmail || res.userId}</td>
                      <td className="p-3">{desde}</td>
                      <td className="p-3">{hasta}</td>
                      <td className="p-3">{res.numPeople}</td>
                      <td className="p-3">
                        <span className={`px-2 py-1 rounded text-xs font-bold ${res.status === 'CONFIRMADA' ? 'bg-green-100 text-green-800' : res.status === 'PENDIENTE' ? 'bg-yellow-100 text-yellow-800' : 'bg-red-100 text-red-800'}`}>
                          {res.status}
                        </span>
                      </td>
                      <td className="p-3">
                        <div className="flex flex-wrap items-center gap-2">
                          {res.status !== "CONFIRMADA" && (
                            <button
                              onClick={() => handleCambiarEstadoReserva(res.id, "CONFIRMADA")}
                              className="px-2 py-1 bg-green-600 text-white text-xs rounded hover:bg-green-700"
                            >
                              Aprobar
                            </button>
                          )}
                          {res.status !== "CANCELADA" && (
                            <button
                              onClick={() => handleCambiarEstadoReserva(res.id, "CANCELADA")}
                              className="px-2 py-1 bg-yellow-600 text-white text-xs rounded hover:bg-yellow-700"
                            >
                              Rechazar
                            </button>
                          )}
                          <button
                            onClick={() => abrirEnlaceSyncGoogleCalendar(res)}
                            className="px-2 py-1 bg-blue-600 text-white text-xs rounded hover:bg-blue-700 flex items-center gap-1"
                            title="Añadir este evento a tu Google Calendar"
                          >
                            📅 Sincronizar GCal
                          </button>
                          <button
                            onClick={() => handleEliminarReserva(res.id)}
                            className="px-2 py-1 bg-red-600 text-white text-xs rounded hover:bg-red-700"
                          >
                            Eliminar
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

export default Admin;
