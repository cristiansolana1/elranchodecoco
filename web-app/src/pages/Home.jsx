import React, { useEffect, useState } from "react";
import Calendar from "./calendar";
import { CONFIG_BASE } from "../services/pricingEngine";
import { obtenerNumeroWhatsApp } from "../services/firebase";
import { useAuth } from "../hooks/useAuth";

const icons = {
  pool: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true" className="h-6 w-6">
      <path strokeLinecap="round" d="M3 15c1.5 0 1.5 1 3 1s1.5-1 3-1 1.5 1 3 1 1.5-1 3-1 1.5 1 3 1 1.5-1 3-1M3 19c1.5 0 1.5 1 3 1s1.5-1 3-1 1.5 1 3 1 1.5-1 3-1 1.5 1 3 1 1.5-1 3-1" />
      <path d="M7 12V8a5 5 0 0110 0v4M9 8h6" />
    </svg>
  ),
  grill: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true" className="h-6 w-6">
      <path strokeLinecap="round" d="M5 8h14M7 8l-2 10h14L17 8M12 18v3M8 21h8M8 12h8" />
    </svg>
  ),
  music: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true" className="h-6 w-6">
      <path strokeLinecap="round" strokeLinejoin="round" d="M9 18V5l10-2v13M9 9l10-2M6 21a3 3 0 100-6 3 3 0 000 6zm10-2a3 3 0 100-6 3 3 0 000 6z" />
    </svg>
  ),
};

const Home = () => {
  const { user, loading } = useAuth();
  const [whatsappNumber, setWhatsappNumber] = useState(CONFIG_BASE.whatsappNumber);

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

  const calendarSection = (
    <section id="disponibilidad" className="bg-gradient-to-b from-gray-50 to-white py-8 rounded-3xl border border-gray-100 shadow-sm scroll-mt-24">
      <div className="max-w-4xl mx-auto px-4 mb-4 text-center">
        <span className="text-xs font-bold text-purple-700 uppercase tracking-wider bg-purple-50 px-3 py-1 rounded-full">
          Calendario de fechas
        </span>
        <h2 className="text-2xl sm:text-3xl font-black text-gray-900 mt-2">
          Consulta fechas y reserva tu día
        </h2>
        <p className="text-sm text-gray-500 mt-1">
          Selecciona una fecha para consultar disponibilidad, calcular el presupuesto y solicitar tu estancia.
        </p>
      </div>
      <Calendar showHeader={false} />
    </section>
  );

  return (
    <div className="space-y-12 pb-16">
      {!loading && !user && (
        <>
          {/* Hero Section */}
          <section className="relative isolate min-h-[440px] flex items-center text-white rounded-3xl shadow-xl overflow-hidden">
            <img
              src="https://images.unsplash.com/photo-1575429198097-0414ec08e8cd?auto=format&fit=crop&w=1600&q=85"
              alt="Pileta y espacio exterior para eventos"
              className="absolute inset-0 h-full w-full object-cover"
              loading="eager"
              decoding="async"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-purple-950/95 via-purple-900/85 to-indigo-950/55"></div>
            <div className="relative z-10 max-w-3xl px-6 py-12 sm:px-10 lg:px-14 space-y-6">
              <span className="inline-flex bg-white/10 text-purple-100 text-xs font-black tracking-widest uppercase px-4 py-1.5 rounded-full border border-white/20 backdrop-blur-sm">
                Salón de Eventos & Predio Exclusivo
              </span>
              <h1 className="text-4xl sm:text-6xl font-black tracking-tight leading-[1.05]">
                El Rancho de Coco
              </h1>
              <p className="text-lg sm:text-xl text-purple-50 max-w-2xl font-medium">
                Disfruta de un espacio único con pileta, quincho y parrillas en Libertador General San Martín (Ledesma), Jujuy.
              </p>
              <div className="flex flex-col sm:flex-row gap-3 pt-2">
                <a href="#disponibilidad" className="min-h-12 inline-flex items-center justify-center px-6 rounded-xl bg-white text-purple-900 font-black shadow-lg hover:bg-purple-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-purple-900">
                  Consultar disponibilidad
                </a>
                <a href={`https://wa.me/${whatsappNumber}`} target="_blank" rel="noopener noreferrer" className="min-h-12 inline-flex items-center justify-center px-6 rounded-xl border border-white/30 bg-white/10 text-white font-bold backdrop-blur hover:bg-white/20">
                  Hablar por WhatsApp
                </a>
              </div>
              <div className="flex flex-wrap gap-2 pt-1 text-xs font-bold text-purple-100">
                <span className="bg-black/20 px-3 py-2 rounded-xl border border-white/10">Horario diurno · bloques de 6 h</span>
                <span className="bg-black/20 px-3 py-2 rounded-xl border border-white/10">Pileta habilitada</span>
                <span className="bg-black/20 px-3 py-2 rounded-xl border border-white/10">Wi-Fi y Bluetooth</span>
              </div>
            </div>
          </section>
        </>
      )}

      {!loading && user && calendarSection}

      {/* Servicios e Instalaciones */}
      <section className="max-w-6xl mx-auto px-4">
        <div className="text-center mb-8">
          <h2 className="text-2xl font-black text-gray-900">¿Qué incluye tu alquiler?</h2>
          <p className="text-sm text-gray-500">Todo lo necesario para pasar un día inolvidable con familia o amigos</p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
          <div className="bg-white p-5 sm:p-6 rounded-2xl shadow-sm border border-gray-100 space-y-3 hover:-translate-y-1 hover:shadow-md transition-all">
            <div className="w-11 h-11 bg-purple-50 text-purple-700 rounded-xl flex items-center justify-center">
              {icons.pool}
            </div>
            <h3 className="font-bold text-gray-900">Pileta & Solarium</h3>
            <p className="text-xs text-gray-500 leading-relaxed">Zona de pileta habilitada para disfrutar al aire libre durante todo el día.</p>
          </div>

          <div className="bg-white p-5 sm:p-6 rounded-2xl shadow-sm border border-gray-100 space-y-3 hover:-translate-y-1 hover:shadow-md transition-all">
            <div className="w-11 h-11 bg-purple-50 text-purple-700 rounded-xl flex items-center justify-center">
              {icons.grill}
            </div>
            <h3 className="font-bold text-gray-900">Quincho & Parrillas</h3>
            <p className="text-xs text-gray-500 leading-relaxed">Parrillas totalmente equipadas y espacio cubierto para tus asados y reuniones.</p>
          </div>

          <div className="bg-white p-5 sm:p-6 rounded-2xl shadow-sm border border-gray-100 space-y-3 hover:-translate-y-1 hover:shadow-md transition-all">
            <div className="w-11 h-11 bg-purple-50 text-purple-700 rounded-xl flex items-center justify-center">
              {icons.music}
            </div>
            <h3 className="font-bold text-gray-900">Música & Conectividad</h3>
            <p className="text-xs text-gray-500 leading-relaxed">Parlantes con Bluetooth para ambientar tu evento y Wi-Fi de alta velocidad.</p>
          </div>
        </div>
        <p className="mt-5 text-center text-sm text-gray-600">
          <span className="font-bold text-purple-800">También incluido:</span> limpieza previa y posterior, y baños independientes.
        </p>
      </section>

      {(!user || loading) && calendarSection}

      {/* Normas y Restricciones importantes */}
      <section className="max-w-4xl mx-auto px-4 sm:px-6 bg-amber-50 border border-amber-200 p-5 sm:p-6 rounded-2xl text-xs text-amber-900 space-y-3">
        <p className="font-black text-sm text-amber-950 flex items-center gap-2">
          <span className="w-8 h-8 shrink-0 flex items-center justify-center rounded-full bg-amber-200" aria-hidden="true">!</span>
          Normas importantes del predio
        </p>
        <ul className="list-disc list-inside space-y-1 pl-1 font-medium">
          <li>El predio se alquila en <strong>bloques diurnos de 6 horas</strong>, dentro del horario disponible de 09:00 a 21:00 hs. No se alquila de noche.</li>
          <li>Está <strong>estrictamente prohibido el ingreso de envases o vajilla de vidrio</strong> en la zona de pileta (por seguridad de todos).</li>
          <li>El alquiler <strong>no incluye vajilla</strong> (puedes traer la propia o descartables).</li>
        </ul>
      </section>
    </div>
  );
};

export default Home;
