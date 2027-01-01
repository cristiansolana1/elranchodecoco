import React, { useState, useEffect } from "react";
import { Outlet, Link, useNavigate, useLocation } from "react-router-dom";
import { useAuth } from "../hooks/useAuth";
import { obtenerNumeroWhatsApp } from "../services/firebase";
import { CONFIG_BASE } from "../services/pricingEngine";

const Layout = () => {
  const { user, loading, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [whatsappNumber, setWhatsappNumber] = useState(CONFIG_BASE.whatsappNumber);

  useEffect(() => {
    let active = true;
    obtenerNumeroWhatsApp().then((num) => {
      if (active && num) setWhatsappNumber(num);
    });
    return () => { active = false; };
  }, []);

  const formatPhoneDisplay = (num) => {
    const clean = String(num || "").replace(/\D/g, "");
    if (clean.length >= 10) {
      return `+${clean.slice(0, 2)} ${clean.slice(2, 4)} ${clean.slice(4, 7)}-${clean.slice(7)}`;
    }
    return num;
  };

  const handleLogout = async () => {
    try {
      await logout();
      navigate("/login");
    } catch (err) {
      console.error("Error al cerrar sesión", err);
    }
  };

  const isAdmin = user?.role === "admin";
  const isDisponibilidad = location.pathname === "/" || location.pathname === "/calendar";
  const isMisReservas = location.pathname === "/mis-reservas";

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col font-sans">
      {/* Top Navigation Bar */}
      <nav className="bg-white sticky top-0 z-50 shadow-sm border-b border-gray-100">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">

            {/* Logo & Brand */}
            <div className="flex items-center gap-8">
              <Link to="/" className="flex items-center gap-2 group">
                <span className="w-10 h-10 bg-purple-100 rounded-2xl flex items-center justify-center text-xl group-hover:scale-105 transition-transform shadow-sm">
                  🌴
                </span>
                <div>
                  <span className="text-lg font-black tracking-tight text-purple-950 block leading-tight">
                    El Rancho de Coco
                  </span>
                  <span className="text-[10px] font-bold uppercase tracking-widest text-purple-600 block">
                    Salón de Eventos
                  </span>
                </div>
              </Link>

              {/* Desktop Nav Links */}
              <div className="hidden md:flex items-center gap-2 text-sm font-bold">
                <Link
                  to="/"
                  className={`px-3.5 py-2 rounded-xl transition-colors ${isDisponibilidad ? 'bg-purple-50 text-purple-900 font-black' : 'text-gray-600 hover:text-purple-900 hover:bg-gray-50'}`}
                >
                  📅 Disponibilidad
                </Link>

                {!isAdmin && user && (
                  <Link
                    to="/mis-reservas"
                    className={`px-3.5 py-2 rounded-xl transition-colors ${isMisReservas ? 'bg-purple-50 text-purple-900 font-black' : 'text-gray-600 hover:text-purple-900 hover:bg-gray-50'}`}
                  >
                    📋 Mis Reservas
                  </Link>
                )}

                {isAdmin && (
                  <>
                    <Link
                      to="/admin/perfil"
                      className={`px-3.5 py-2 rounded-xl transition-colors ${location.pathname === '/admin/perfil' ? 'bg-purple-900 text-white font-black' : 'text-purple-700 bg-purple-50 hover:bg-purple-100'}`}
                    >
                      👑 Perfil Admin
                    </Link>
                    <Link
                      to="/admin"
                      className={`px-3.5 py-2 rounded-xl transition-colors ${location.pathname === '/admin' ? 'bg-purple-900 text-white font-black' : 'text-purple-700 bg-purple-50 hover:bg-purple-100'}`}
                    >
                      ⚡ Panel Admin
                    </Link>
                    <Link
                      to="/admin/ajustes"
                      className={`px-3.5 py-2 rounded-xl transition-colors ${location.pathname === '/admin/ajustes' ? 'bg-purple-900 text-white font-black' : 'text-purple-700 bg-purple-50 hover:bg-purple-100'}`}
                    >
                      ⚙ Ajustes Admin
                    </Link>
                  </>
                )}
              </div>
            </div>

            {/* Right Auth Section (Desktop) */}
            <div className="hidden md:flex items-center gap-3">
              {loading ? (
                <span className="text-xs text-gray-400 font-medium animate-pulse">Cargando...</span>
              ) : user ? (
                <div className="flex items-center gap-3 bg-gray-50 px-3.5 py-2 rounded-2xl border border-gray-200/60">
                  <div className="w-8 h-8 rounded-xl bg-purple-700 text-white font-bold flex items-center justify-center text-xs shadow-sm">
                    {user.email ? user.email[0].toUpperCase() : "U"}
                  </div>
                  <div className="text-left">
                    <span className="text-xs font-bold text-gray-800 block truncate max-w-[140px]">
                      {user.email}
                    </span>
                    {isAdmin && <span className="text-[10px] font-black uppercase text-purple-700 block">Administrador</span>}
                  </div>
                  <button
                    onClick={handleLogout}
                    className="ml-2 text-xs text-red-600 hover:text-red-700 font-bold px-2.5 py-1.5 rounded-lg bg-red-50 hover:bg-red-100 transition-colors"
                    title="Cerrar sesión"
                  >
                    Salir
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <Link
                    to="/login"
                    className="text-sm font-bold text-gray-700 hover:text-purple-900 px-4 py-2 rounded-xl hover:bg-gray-50 transition-colors"
                  >
                    Iniciar sesión
                  </Link>
                  <Link
                    to="/register"
                    className="text-sm font-bold text-white bg-purple-700 hover:bg-purple-800 px-4 py-2.5 rounded-xl transition-colors shadow-sm hover:shadow"
                  >
                    Registrarse
                  </Link>
                </div>
              )}
            </div>

            {/* Mobile Menu Button */}
            <div className="md:hidden flex items-center">
              <button
                onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
                className="p-2 rounded-xl text-gray-700 hover:bg-gray-100 focus:outline-none"
                aria-label="Menú"
              >
                <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  {mobileMenuOpen ? (
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  ) : (
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
                  )}
                </svg>
              </button>
            </div>

          </div>
        </div>

        {/* Mobile Dropdown Menu */}
        {mobileMenuOpen && (
          <div className="md:hidden border-t border-gray-100 bg-white px-4 pt-3 pb-5 space-y-3 shadow-lg">
            <Link
              to="/"
              onClick={() => setMobileMenuOpen(false)}
              className={`block px-4 py-2.5 rounded-xl font-bold text-sm ${isDisponibilidad ? 'bg-purple-50 text-purple-900' : 'text-gray-800 hover:bg-purple-50'}`}
            >
              📅 Disponibilidad y Tarifas
            </Link>

            {!isAdmin && user && (
              <Link
                to="/mis-reservas"
                onClick={() => setMobileMenuOpen(false)}
                className={`block px-4 py-2.5 rounded-xl font-bold text-sm ${isMisReservas ? 'bg-purple-50 text-purple-900' : 'text-gray-800 hover:bg-purple-50'}`}
              >
                📋 Mis Reservas
              </Link>
            )}

            {isAdmin && (
              <>
                <Link
                  to="/admin/perfil"
                  onClick={() => setMobileMenuOpen(false)}
                  className={`block px-4 py-2.5 rounded-xl font-bold text-sm ${location.pathname === '/admin/perfil' ? 'text-white bg-purple-900' : 'text-purple-700 bg-purple-50 hover:bg-purple-100'}`}
                >
                  👑 Perfil Admin
                </Link>
                <Link
                  to="/admin"
                  onClick={() => setMobileMenuOpen(false)}
                  className={`block px-4 py-2.5 rounded-xl font-bold text-sm ${location.pathname === '/admin' ? 'text-white bg-purple-900' : 'text-purple-700 bg-purple-50 hover:bg-purple-100'}`}
                >
                  ⚡ Panel Admin
                </Link>
                <Link
                  to="/admin/ajustes"
                  onClick={() => setMobileMenuOpen(false)}
                  className={`block px-4 py-2.5 rounded-xl font-bold text-sm ${location.pathname === '/admin/ajustes' ? 'text-white bg-purple-900' : 'text-purple-700 bg-purple-50 hover:bg-purple-100'}`}
                >
                  ⚙ Ajustes Admin
                </Link>
              </>
            )}

            <div className="pt-3 border-t border-gray-100 space-y-2">
              {loading ? (
                <p className="text-xs text-gray-400 px-4">Cargando sesión...</p>
              ) : user ? (
                <div className="space-y-2">
                  <div className="px-4 py-2 bg-gray-50 rounded-xl">
                    <span className="text-xs font-bold text-gray-800 block truncate">{user.email}</span>
                    {isAdmin && <span className="text-[10px] font-black uppercase text-purple-700">Administrador</span>}
                  </div>
                  <button
                    onClick={() => { setMobileMenuOpen(false); handleLogout(); }}
                    className="w-full text-left px-4 py-2.5 rounded-xl font-bold text-sm text-red-600 bg-red-50 hover:bg-red-100"
                  >
                    Cerrar sesión
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <Link
                    to="/login"
                    onClick={() => setMobileMenuOpen(false)}
                    className="text-center text-sm font-bold text-gray-700 bg-gray-100 py-2.5 rounded-xl hover:bg-gray-200"
                  >
                    Iniciar sesión
                  </Link>
                  <Link
                    to="/register"
                    onClick={() => setMobileMenuOpen(false)}
                    className="text-center text-sm font-bold text-white bg-purple-700 py-2.5 rounded-xl hover:bg-purple-800 shadow-sm"
                  >
                    Registrarse
                  </Link>
                </div>
              )}
            </div>
          </div>
        )}
      </nav>

      {/* Main Content */}
      <main className="max-w-5xl mx-auto flex-1 w-full p-3 sm:p-5 lg:p-6">
        <Outlet />
      </main>

      {/* Footer */}
      <footer className="bg-white border-t border-gray-100 text-gray-600 text-xs mt-auto">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8 text-center items-center">
            {/* Column 1: Brand */}
            <div className="space-y-2 flex flex-col items-center">
              <div className="flex items-center justify-center gap-2">
                <span className="w-8 h-8 bg-purple-100 rounded-xl flex items-center justify-center text-lg">
                  🌴
                </span>
                <span className="text-base font-black tracking-tight text-purple-950">
                  El Rancho de Coco
                </span>
              </div>
              <p className="text-gray-500 font-medium max-w-xs">
                Salón de Eventos y Predio con Pileta para momentos inolvidables.
              </p>
            </div>

            {/* Column 2: Location & Google Maps */}
            <div className="space-y-2 flex flex-col items-center">
              <h3 className="font-bold text-gray-900 uppercase tracking-wider text-[11px] text-purple-900">
                Ubicación
              </h3>
              <p className="text-gray-600 max-w-xs">
                Libertador General San Martín (Ledesma), Jujuy, Argentina
              </p>
              <div>
                <a
                  href="https://maps.google.com/?q=El+Rancho+de+Coco+Libertador+General+San+Martin+Jujuy"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-purple-700 hover:text-purple-900 font-bold transition-colors bg-purple-50 hover:bg-purple-100 px-3.5 py-1.5 rounded-xl mt-1 shadow-2xs"
                >
                  📍 Ver en Google Maps
                </a>
              </div>
            </div>

            {/* Column 3: Contact & Social */}
            <div className="space-y-2 flex flex-col items-center">
              <h3 className="font-bold text-gray-900 uppercase tracking-wider text-[11px] text-purple-900">
                Contacto y Redes
              </h3>
              <p>
                <a
                  href={`https://wa.me/${whatsappNumber}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-emerald-700 hover:text-emerald-800 font-bold transition-colors bg-emerald-50 hover:bg-emerald-100 px-3.5 py-1.5 rounded-xl mt-0.5 shadow-2xs"
                >
                  💬 Chat de WhatsApp: {formatPhoneDisplay(whatsappNumber)}
                </a>
              </p>
              <p className="mt-1">
                <a
                  href="https://instagram.com/elranchodecoco.led"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-purple-700 hover:text-purple-900 font-bold transition-colors bg-purple-50 hover:bg-purple-100 px-3.5 py-1.5 rounded-xl shadow-2xs"
                >
                  📷 Instagram: @elranchodecoco.led
                </a>
              </p>
            </div>
          </div>

          {/* Bottom Bar */}
          <div className="border-t border-gray-100 mt-8 pt-6 text-center text-gray-400 text-[11px]">
            <p>© {new Date().getFullYear()} El Rancho de Coco. Todos los derechos reservados.</p>
          </div>
        </div>
      </footer>
    </div>
  );
};

export default Layout;
