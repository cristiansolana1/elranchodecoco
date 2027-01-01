import React, { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../hooks/useAuth";
import { obtenerPaginaReservas, obtenerPagosReserva } from "../services/firebase";

const formatearImporte = (value) =>
  `$${Number(value || 0).toLocaleString("es-AR")}`;

const mesesNombres = [
  "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
  "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"
];

const AdminProfile = () => {
  const { isAdmin, loading: authLoading } = useAuth();
  const [reservas, setReservas] = useState([]);
  const [paymentsMap, setPaymentsMap] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);

  const currentYear = new Date().getFullYear();
  const [selectedYear, setSelectedYear] = useState(currentYear);

  useEffect(() => {
    let active = true;
    if (!isAdmin) {
      setLoading(false);
      return () => { active = false; };
    }

    setLoading(true);
    setError("");

    const cargarDatosAdmin = async () => {
      try {
        const resultado = await obtenerPaginaReservas({ pageSize: 500 });
        const bookings = resultado.bookings || [];

        if (active) {
          setReservas(bookings);
          const pMap = {};
          await Promise.all(
            bookings.map(async (b) => {
              try {
                const payments = await obtenerPagosReserva(b.id);
                pMap[b.id] = payments;
              } catch (e) {
                pMap[b.id] = [];
              }
            })
          );
          if (active) setPaymentsMap(pMap);
        }
      } catch (err) {
        console.error("Error al cargar datos globales para el perfil de admin:", err);
        if (active) setError("No se pudieron cargar las estadísticas globales.");
      } finally {
        if (active) setLoading(false);
      }
    };

    cargarDatosAdmin();
    return () => { active = false; };
  }, [isAdmin, refreshKey]);

  const availableYears = React.useMemo(() => {
    const yearsSet = new Set([currentYear]);
    reservas.forEach((b) => {
      const dateStr = b.dateKey || b.startDate || b.date;
      if (dateStr) {
        const d = new Date(dateStr.length === 10 && !dateStr.includes("T") ? `${dateStr}T12:00:00` : dateStr);
        const y = d.getFullYear();
        if (!Number.isNaN(y)) yearsSet.add(y);
      }
    });
    return Array.from(yearsSet).sort((a, b) => b - a);
  }, [reservas, currentYear]);

  const resumenGlobal = React.useMemo(() => {
    let cantidadEventos = 0;
    let totalRecaudado = 0;
    let totalSena = 0;
    const desgloseMensual = Array(12).fill(0).map(() => ({ eventos: 0, ingresosSinSena: 0, recaudado: 0 }));

    reservas.forEach((b) => {
      const dateStr = b.dateKey || b.startDate || b.date;
      if (!dateStr) return;
      const d = new Date(dateStr.length === 10 && !dateStr.includes("T") ? `${dateStr}T12:00:00` : dateStr);
      const y = d.getFullYear();
      const m = d.getMonth();
      const status = String(b.status || "").toUpperCase();

      if (y === selectedYear && (status === "CONFIRMADA" || status === "FINALIZADA")) {
        cantidadEventos++;
        const paid = Number(b.paidArs || 0);
        totalRecaudado += paid;

        const payments = paymentsMap[b.id] || [];
        const senaPagada = payments.reduce((sum, p) => {
          const amt = Number(p.amountArs || 0);
          const isSena = p.type === "SENA" || p.concept?.toLowerCase().includes("seña") || p.type === "ANTICIPO";
          if (p.type === "DEVOLUCION_SENA") return sum - amt;
          return isSena ? sum + amt : sum;
        }, 0);

        const señaEfectiva = payments.length > 0 && senaPagada > 0
          ? senaPagada
          : (paid > 0 ? Math.min(paid, Number(b.totalArs || 0) * 0.3) : 0);

        totalSena += señaEfectiva;
        const sinSena = Math.max(0, paid - señaEfectiva);

        desgloseMensual[m].eventos++;
        desgloseMensual[m].recaudado += paid;
        desgloseMensual[m].ingresosSinSena += sinSena;
      }
    });

    const ingresosSinSena = Math.max(0, totalRecaudado - totalSena);
    return { cantidadEventos, totalRecaudado, totalSena, ingresosSinSena, desgloseMensual };
  }, [reservas, paymentsMap, selectedYear]);

  if (authLoading || loading) {
    return (
      <div className="max-w-5xl mx-auto p-6 text-center text-gray-500">
        <p className="animate-pulse text-sm font-medium">Cargando panel de administración...</p>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="max-w-md mx-auto my-12 p-6 bg-white rounded-2xl shadow-sm border border-gray-100 text-center space-y-4">
        <h2 className="text-xl font-bold text-gray-900">Acceso restringido</h2>
        <p className="text-xs text-gray-500">Esta sección es exclusiva para administradores del salón.</p>
        <Link
          to="/"
          className="inline-block px-5 py-2.5 bg-purple-700 text-white text-xs font-bold rounded-xl hover:bg-purple-800 transition-colors"
        >
          Volver al inicio
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto space-y-6 pb-12">
      {/* Header del Perfil Admin */}
      <header className="bg-white p-6 rounded-2xl shadow-xs border border-gray-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 rounded-2xl bg-purple-900 text-white font-black flex items-center justify-center text-xl shadow-sm">
            👑
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-black text-gray-900">Perfil de Administrador</h1>
              <span className="text-[10px] font-black uppercase tracking-wider text-purple-700 bg-purple-50 px-2 py-0.5 rounded-md border border-purple-200">
                SuperAdmin
              </span>
            </div>
            <p className="text-xs text-gray-500 mt-0.5">
              Gestión centralizada del salón y estadísticas financieras globales.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setRefreshKey((c) => c + 1)}
            disabled={loading}
            className="px-4 py-2 bg-purple-50 text-purple-700 hover:bg-purple-100 text-xs font-bold rounded-xl transition-colors"
          >
            Actualizar datos
          </button>
        </div>
      </header>

      {/* Pestañas de Acceso Rápido Administrativo */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <Link
          to="/admin"
          className="bg-white p-4 rounded-2xl border border-gray-100 shadow-xs hover:border-purple-300 transition-all flex items-center justify-between group"
        >
          <div>
            <span className="text-[10px] font-bold uppercase text-purple-700 block">Gestión</span>
            <h3 className="text-sm font-bold text-gray-900 mt-0.5">Panel de Reservas</h3>
            <p className="text-[11px] text-gray-500 mt-0.5">Crear, confirmar y registrar pagos</p>
          </div>
          <span className="w-9 h-9 rounded-xl bg-purple-50 text-purple-700 flex items-center justify-center font-bold group-hover:bg-purple-900 group-hover:text-white transition-colors">
            ⚡
          </span>
        </Link>

        <Link
          to="/admin/ajustes"
          className="bg-white p-4 rounded-2xl border border-gray-100 shadow-xs hover:border-purple-300 transition-all flex items-center justify-between group"
        >
          <div>
            <span className="text-[10px] font-bold uppercase text-purple-700 block">Configuración</span>
            <h3 className="text-sm font-bold text-gray-900 mt-0.5">Ajustes y Tarifas</h3>
            <p className="text-[11px] text-gray-500 mt-0.5">Precios, horarios y WhatsApp</p>
          </div>
          <span className="w-9 h-9 rounded-xl bg-purple-50 text-purple-700 flex items-center justify-center font-bold group-hover:bg-purple-900 group-hover:text-white transition-colors">
            ⚙
          </span>
        </Link>

        <Link
          to="/calendar"
          className="bg-white p-4 rounded-2xl border border-gray-100 shadow-xs hover:border-purple-300 transition-all flex items-center justify-between group"
        >
          <div>
            <span className="text-[10px] font-bold uppercase text-purple-700 block">Vista Pública</span>
            <h3 className="text-sm font-bold text-gray-900 mt-0.5">Calendario General</h3>
            <p className="text-[11px] text-gray-500 mt-0.5">Ver disponibilidad del salón</p>
          </div>
          <span className="w-9 h-9 rounded-xl bg-purple-50 text-purple-700 flex items-center justify-center font-bold group-hover:bg-purple-900 group-hover:text-white transition-colors">
            📅
          </span>
        </Link>
      </div>

      {error && (
        <div role="alert" className="p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl text-sm">
          {error}
        </div>
      )}

      {/* Resumen Financiero y Estadístico Global del Salón */}
      <section className="bg-white p-6 rounded-2xl shadow-xs border border-gray-100 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-gray-50 pb-4">
          <div>
            <h2 className="text-lg font-black text-gray-900">Resumen Financiero Global del Salón</h2>
            <p className="text-xs text-gray-500 mt-0.5">
              Métricas consolidadas de todos los clientes para el año seleccionado.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <label htmlFor="admin-year-select" className="text-xs font-bold text-gray-700">Año:</label>
            <select
              id="admin-year-select"
              value={selectedYear}
              onChange={(e) => setSelectedYear(Number(e.target.value))}
              className="px-3.5 py-2 bg-gray-50 border border-gray-300 rounded-xl text-xs font-bold text-gray-900 focus:ring-2 focus:ring-purple-700 focus:outline-none"
            >
              {availableYears.map((year) => (
                <option key={year} value={year}>{year}</option>
              ))}
            </select>
          </div>
        </div>

        {/* Tarjetas KPI Globales */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-purple-50/60 p-5 rounded-2xl border border-purple-100 flex items-center justify-between">
            <div>
              <span className="text-[11px] font-bold text-purple-700 uppercase tracking-wider">Total Eventos Alquilados</span>
              <h3 className="text-3xl font-black text-purple-950 mt-1">{resumenGlobal.cantidadEventos}</h3>
              <p className="text-[11px] text-purple-600 mt-1">Reservas confirmadas / finalizadas</p>
            </div>
            <div className="w-12 h-12 rounded-2xl bg-purple-200/70 text-purple-900 flex items-center justify-center text-xl">
              🎉
            </div>
          </div>

          <div className="bg-emerald-50/60 p-5 rounded-2xl border border-emerald-100 flex items-center justify-between">
            <div>
              <span className="text-[11px] font-bold text-emerald-700 uppercase tracking-wider">Ingresos sin Seña (Netos)</span>
              <h3 className="text-2xl font-black text-emerald-950 mt-1">{formatearImporte(resumenGlobal.ingresosSinSena)}</h3>
              <p className="text-[11px] text-emerald-600 mt-1">Total recaudado menos componente de seña</p>
            </div>
            <div className="w-12 h-12 rounded-2xl bg-emerald-200/70 text-emerald-900 flex items-center justify-center text-xl">
              💵
            </div>
          </div>

          <div className="bg-blue-50/60 p-5 rounded-2xl border border-blue-100 flex items-center justify-between">
            <div>
              <span className="text-[11px] font-bold text-blue-700 uppercase tracking-wider">Recaudación Total</span>
              <h3 className="text-2xl font-black text-blue-950 mt-1">{formatearImporte(resumenGlobal.totalRecaudado)}</h3>
              <p className="text-[11px] text-blue-600 mt-1">Incluyendo señas y pagos parciales</p>
            </div>
            <div className="w-12 h-12 rounded-2xl bg-blue-200/70 text-blue-900 flex items-center justify-center text-xl">
              📊
            </div>
          </div>
        </div>

        {/* Desglose Mensual Global */}
        <div className="space-y-3 pt-4 border-t border-gray-100">
          <h3 className="text-sm font-bold text-gray-800">Desglose Mensual ({selectedYear})</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-gray-50 text-gray-700 uppercase font-bold border-b border-gray-200">
                  <th className="p-3">Mes</th>
                  <th className="p-3 text-center">Eventos</th>
                  <th className="p-3 text-right">Ingresos sin Seña</th>
                  <th className="p-3 text-right">Recaudado Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {resumenGlobal.desgloseMensual.map((mesData, index) => (
                  <tr key={index} className="hover:bg-gray-50/80 transition-colors">
                    <td className="p-3 font-semibold text-gray-900">{mesesNombres[index]}</td>
                    <td className="p-3 text-center font-bold text-purple-900">{mesData.eventos}</td>
                    <td className="p-3 text-right font-bold text-emerald-800">{formatearImporte(mesData.ingresosSinSena)}</td>
                    <td className="p-3 text-right font-semibold text-gray-700">{formatearImporte(mesData.recaudado)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </div>
  );
};

export default AdminProfile;
