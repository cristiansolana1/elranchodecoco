import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import Calendar from "./calendar";
import { useAuth } from "../hooks/useAuth";
import { CONFIG_BASE } from "../services/pricingEngine";
import { obtenerNumeroWhatsApp } from "../services/firebase";

const icons = {
  pool: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true" className="h-5 w-5">
      <path strokeLinecap="round" d="M3 15c1.5 0 1.5 1 3 1s1.5-1 3-1 1.5 1 3 1 1.5-1 3-1 1.5 1 3 1 1.5-1 3-1M3 19c1.5 0 1.5 1 3 1s1.5-1 3-1 1.5 1 3 1 1.5-1 3-1 1.5 1 3 1 1.5-1 3-1" />
      <path d="M7 12V8a5 5 0 0110 0v4M9 8h6" />
    </svg>
  ),
  grill: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true" className="h-5 w-5">
      <path strokeLinecap="round" d="M5 8h14M7 8l-2 10h14L17 8M12 18v3M8 21h8M8 12h8" />
    </svg>
  ),
  music: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true" className="h-5 w-5">
      <path strokeLinecap="round" strokeLinejoin="round" d="M9 18V5l10-2v13M9 9l10-2M6 21a3 3 0 100-6 3 3 0 000 6zm10-2a3 3 0 100-6 3 3 0 000 6z" />
    </svg>
  ),
};

const Home = () => {
  const { user } = useAuth();
  const [whatsappNumber, setWhatsappNumber] = useState(CONFIG_BASE.whatsappNumber);

  useEffect(() => {
    let active = true;
    obtenerNumeroWhatsApp().then((num) => {
      if (active && num) setWhatsappNumber(num);
    });
    return () => { active = false; };
  }, []);

  return (
    <div className="space-y-6 pb-12">
      {/* Barra de Contexto e Identidad Ultra-Compacta para Visitantes */}
      {!user && (
        <div className="bg-gradient-to-r from-purple-950 via-purple-900 to-indigo-950 text-white px-4 py-2.5 rounded-xl text-xs font-medium flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 border border-purple-800/50 shadow-xs">
          <div className="flex items-center gap-2">
            <span className="text-base">🌴</span>
            <span>
              <strong className="font-bold text-white">El Rancho de Coco:</strong> Predio exclusivo con pileta y quincho en Ledesma, Jujuy (Alquiler diurno 6h).
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <a
              href={`https://wa.me/${whatsappNumber}`}
              target="_blank"
              rel="noopener noreferrer"
              className="bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold px-3 py-1.5 rounded-lg transition-colors flex items-center gap-1 shadow-2xs"
            >
              💬 Consultar por WhatsApp
            </a>
            <Link
              to="/login"
              className="bg-white/15 hover:bg-white/25 text-purple-100 text-[11px] font-bold px-3 py-1.5 rounded-lg transition-colors border border-white/10"
            >
              Iniciar sesión
            </Link>
          </div>
        </div>
      )}

      {/* VISTA PRINCIPAL: Calendario Interactivo */}
      <section id="disponibilidad" className="bg-white p-2 sm:p-4 rounded-2xl border border-gray-100 shadow-sm scroll-mt-20">
        <Calendar showHeader={false} />
      </section>

      {/* Servicios e Instalaciones Incluidas */}
      <section className="max-w-4xl mx-auto px-2">
        <div className="text-center mb-5">
          <h2 className="text-lg font-bold text-gray-900">¿Qué incluye tu alquiler?</h2>
          <p className="text-xs text-gray-500">Todo lo necesario para pasar una jornada agradable</p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-white p-4 rounded-xl shadow-xs border border-gray-100 space-y-2">
            <div className="w-9 h-9 bg-purple-50 text-purple-700 rounded-lg flex items-center justify-center">
              {icons.pool}
            </div>
            <h3 className="text-sm font-bold text-gray-900">Pileta & Solarium</h3>
            <p className="text-xs text-gray-500 leading-relaxed">Zona de pileta habilitada para disfrutar al aire libre.</p>
          </div>

          <div className="bg-white p-4 rounded-xl shadow-xs border border-gray-100 space-y-2">
            <div className="w-9 h-9 bg-purple-50 text-purple-700 rounded-lg flex items-center justify-center">
              {icons.grill}
            </div>
            <h3 className="text-sm font-bold text-gray-900">Quincho & Parrillas</h3>
            <p className="text-xs text-gray-500 leading-relaxed">Parrillas equipadas y espacio cubierto para asados.</p>
          </div>

          <div className="bg-white p-4 rounded-xl shadow-xs border border-gray-100 space-y-2">
            <div className="w-9 h-9 bg-purple-50 text-purple-700 rounded-lg flex items-center justify-center">
              {icons.music}
            </div>
            <h3 className="text-sm font-bold text-gray-900">Música & Wi-Fi</h3>
            <p className="text-xs text-gray-500 leading-relaxed">Parlantes con Bluetooth y conexión Wi-Fi de alta velocidad.</p>
          </div>
        </div>
      </section>

      {/* Normas importantes */}
      <section className="max-w-4xl mx-auto px-4 bg-amber-50/80 border border-amber-200/80 p-4 rounded-xl text-xs text-amber-900 space-y-2">
        <p className="font-bold text-xs text-amber-950 flex items-center gap-1.5">
          <span className="w-5 h-5 shrink-0 flex items-center justify-center rounded-full bg-amber-200 text-amber-900 text-[10px] font-black" aria-hidden="true">!</span>
          Normas importantes del predio
        </p>
        <ul className="list-disc list-inside space-y-0.5 pl-1 font-medium text-amber-900/90 text-[11px]">
          <li>Alquiler en <strong>bloques diurnos de 6 horas</strong> (09:00 a 21:00 hs). No nocturno.</li>
          <li><strong>Prohibido el uso de vajilla de vidrio</strong> en la zona de pileta.</li>
          <li>El alquiler no incluye vajilla.</li>
        </ul>
      </section>
    </div>
  );
};

export default Home;
