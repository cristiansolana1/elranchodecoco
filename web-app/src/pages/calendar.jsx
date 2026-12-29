import React, { useState, useEffect, useCallback } from "react";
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

// Función auxiliar pura para calcular los días del mes y su estado
function generarDiasDelMes(fechaBase, reservasList = [], fechasBloqueadasList = [], googleEventsList = []) {
  const año = fechaBase.getFullYear();
  const mes = fechaBase.getMonth();

  const primerDia = new Date(año, mes, 1);
  const diaSemana = (primerDia.getDay() + 6) % 7; // Lunes=0, Dom=6

  const dias = [];
  for (let i = 0; i < diaSemana; i++) {
    dias.push(null);
  }

  const totalDias = new Date(año, mes + 1, 0).getDate();
  const hoyStr = `${new Date().getFullYear()}-${(new Date().getMonth() + 1).toString().padStart(2, '0')}-${new Date().getDate().toString().padStart(2, '0')}`;

  for (let d = 1; d <= totalDias; d++) {
    const fechaObj = new Date(año, mes, d);
    const key = `${año}-${(mes + 1).toString().padStart(2, '0')}-${d.toString().padStart(2, '0')}`;
    const timeDia = fechaObj.getTime();

    const esBloqueadoFirestore = fechasBloqueadasList.some(f => f.date === key || f.id === key);
    const gEventRelacionado = googleEventsList.find(ge => ge.dateKeys && ge.dateKeys.includes(key));
    const reservaRelacionada = reservasList.find(r => {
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
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";

  const [mesActual, setMesActual] = useState(new Date());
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

  // Cargar datos en segundo plano no bloqueante
  const cargarDatos = useCallback(() => {
    obtenerFechasBloqueadas()
      .then(bloq => setFechasBloqueadas(bloq || []))
      .catch(err => console.warn("Firestore bloqueados info:", err));

    if (user) {
      obtenerReservas(isAdmin ? null : user.uid)
        .then(res => setReservas(res || []))
        .catch(err => console.warn("Firestore reservas info:", err));
    }

    obtenerEventosGoogleCalendar()
      .then(gEvents => setGoogleEvents(gEvents || []))
      .catch(err => console.warn("Google Calendar info:", err));
  }, [user, isAdmin]);

  useEffect(() => {
    cargarDatos();
  }, [cargarDatos]);

  // Recalcular días del mes al cambiar mes, reservas, bloqueos o eventos de Google
  useEffect(() => {
    const nuevosDias = generarDiasDelMes(mesActual, reservas, fechasBloqueadas, googleEvents);
    setDiasMes(nuevosDias);
  }, [mesActual, reservas, fechasBloqueadas, googleEvents]);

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
    const nuevoMes = new Date(mesActual.getFullYear(), mesActual.getMonth() + offset, 1);
    setMesActual(nuevoMes);
    setSeleccionado(null);
    setMensajeStatus("");
  };

  const handleSeleccionar = (diaItem) => {
    if (!diaItem) return;
    setSeleccionado(diaItem);
    setMensajeStatus("");
  };

  const handleIrAHoy = () => {
    const hoy = new Date();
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

      setMensajeStatus("¡Solicitud de reserva registrada con éxito! Estado: PENDIENTE");
      setNotes("");
      cargarDatos();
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
      cargarDatos();
    } catch (err) {
      console.error(err);
      setMensajeStatus("Error al cambiar estado de fecha: " + err.message);
    } finally {
      setLoadingAction(false);
    }
  };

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
        <div className="flex flex-wrap items-center justify-between bg-white px-5 py-3.5 rounded-2xl border border-gray-100 shadow-sm gap-3">
            <button
              onClick={() => cambiarMes(-1)}
              className="px-3.5 py-1.5 border border-gray-200 rounded-xl hover:bg-gray-50 font-bold text-xs text-gray-700 transition-colors"
            >
              &larr; Mes Anterior
            </button>
            <div className="flex items-center gap-3">
              <span className="text-base font-black text-gray-800 capitalize">
                {mesActual.toLocaleDateString('es-AR', { month: 'long', year: 'numeric' })}
              </span>
              <button
                onClick={handleIrAHoy}
                className="text-xs bg-purple-50 text-purple-700 font-bold px-2.5 py-1 rounded-lg hover:bg-purple-100 transition-colors"
              >
                Hoy
              </button>
        </div>
            <button
              onClick={() => cambiarMes(1)}
              className="px-3.5 py-1.5 border border-gray-200 rounded-xl hover:bg-gray-50 font-bold text-xs text-gray-700 transition-colors"
            >
              Mes Siguiente &rarr;
            </button>
          </div>

          {/* Leyenda de colores refinada */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-white p-4 rounded-2xl border border-gray-100 shadow-sm text-xs font-semibold text-gray-600">
            <div className="flex items-center gap-2">
              <span className="w-3.5 h-3.5 rounded-full bg-emerald-500 shadow-sm inline-block"></span>
              <span>Disponible</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-3.5 h-3.5 rounded-full bg-amber-400 shadow-sm inline-block"></span>
              <span>Pendiente</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-3.5 h-3.5 rounded-full bg-rose-500 shadow-sm inline-block"></span>
              <span>Reservado</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-3.5 h-3.5 rounded-full bg-gray-400 shadow-sm inline-block"></span>
              <span>Bloqueado (GCal / Admin)</span>
            </div>
          </div>

          {/* Grilla del Calendario */}
          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5">
            <div className="grid grid-cols-7 gap-2 text-center font-bold text-xs text-gray-400 mb-3">
              <div>Lun</div>
              <div>Mar</div>
              <div>Mié</div>
              <div>Jue</div>
              <div>Vie</div>
              <div>Sáb</div>
              <div>Dom</div>
            </div>

            <div className="grid grid-cols-7 gap-2" style={{ minHeight: "300px" }}>
              {diasMes.map((diaItem, index) => {
                if (!diaItem) {
                  return <div key={`empty-${index}`} className="bg-gray-50/50 rounded-xl h-14"></div>;
                }

                const isSelected = seleccionado?.fecha === diaItem.fecha;

                let bgClass = "bg-emerald-50/70 hover:bg-emerald-100/80 border-emerald-200/60 text-emerald-950";
                if (diaItem.estado === "bloqueado") {
                  bgClass = "bg-gray-100 border-gray-200 text-gray-400 opacity-60 cursor-not-allowed";
                } else if (diaItem.estado === "pendiente") {
                  bgClass = "bg-amber-50 hover:bg-amber-100 border-amber-200 text-amber-950 font-semibold";
                } else if (diaItem.estado === "reservado") {
                  bgClass = "bg-rose-50 hover:bg-rose-100 border-rose-200 text-rose-950 font-semibold";
                }

                return (
                  <button
                    key={diaItem.fecha}
                    type="button"
                    onClick={() => handleSeleccionar(diaItem)}
                    className={`h-14 border rounded-xl flex flex-col items-center justify-center relative transition-all hover:scale-105 active:scale-95 ${bgClass} ${isSelected ? 'ring-2 ring-purple-600 ring-offset-2 font-bold shadow-md' : ''} ${diaItem.isToday ? 'border-2 border-purple-600' : ''}`}
                  >
                    <span className="text-sm font-bold">{diaItem.dia}</span>
                    {diaItem.fuente === "Google Calendar" && <span className="text-[9px] text-blue-600 font-bold bg-blue-50 px-1 rounded">GCal</span>}
                    {diaItem.estado === 'pendiente' && <span className="text-[10px] text-amber-700 font-bold">Pend.</span>}
                    {diaItem.estado === 'reservado' && <span className="text-[10px] text-rose-700 font-bold">Res.</span>}
                  </button>
                );
              })}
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
                <div className="p-3.5 bg-purple-50 border border-purple-200 text-purple-900 text-sm font-medium rounded-xl">
                  {mensajeStatus}
                </div>
              )}

              {isAdmin ? (
                <div className="flex items-center gap-4 pt-2">
                  <button
                    type="button"
                    disabled={loadingAction}
                    onClick={handleToggleBloqueoAdmin}
                    className={`px-5 py-2.5 rounded-xl text-white font-bold text-sm transition-colors shadow-sm ${seleccionado.estado === 'bloqueado' ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-rose-600 hover:bg-rose-700'}`}
                  >
                    {seleccionado.estado === 'bloqueado' ? 'Liberar Fecha en Web' : 'Bloquear Fecha en Web'}
                  </button>
                </div>
              ) : (
                <div>
                  {seleccionado.estado === "disponible" ? (
                    <form onSubmit={handleSolicitarReserva} className="space-y-4 max-w-lg">
                      <div>
                        <label className="block text-xs font-bold text-gray-700 mb-1">Notas o requerimientos especiales (opcional)</label>
                        <textarea
                          rows={2}
                          value={notes}
                          onChange={(e) => setNotes(e.target.value)}
                          placeholder="Ej: Cumpleaños familiar, horario aproximado de llegada..."
                          className="w-full px-3.5 py-2.5 border rounded-xl focus:ring-2 focus:ring-purple-500 text-sm"
                        />
                      </div>

                      <div className="flex flex-col sm:flex-row gap-3 pt-2">
                        <button
                          type="submit"
                          disabled={loadingAction}
                          className="flex-1 px-5 py-3 bg-purple-700 text-white font-bold text-sm rounded-xl hover:bg-purple-800 transition-colors shadow-sm disabled:opacity-50"
                        >
                          {loadingAction ? "Enviando..." : "Solicitar Reserva en Web"}
                        </button>
                        <a
                          href={generarEnlaceWhatsApp(presupuestoActual, notes, whatsappNumber)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex-1 px-5 py-3 bg-emerald-600 text-white font-bold text-sm rounded-xl hover:bg-emerald-700 transition-colors shadow-sm text-center flex items-center justify-center gap-2"
                        >
                          💬 Consultar por WhatsApp
                        </a>
                      </div>
                    </form>
                  ) : (
                    <div className="p-4 bg-gray-50 border rounded-xl text-center text-sm text-gray-600 italic">
                      {seleccionado.fuente === "Google Calendar"
                        ? "Esta fecha se encuentra reservada o bloqueada en el Google Calendar oficial."
                        : "Esta fecha ya no se encuentra disponible para nuevas solicitudes."}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
      </>
    </div>
  );
};

export default Calendar;
