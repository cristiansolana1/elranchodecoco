import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../hooks/useAuth";

const GoogleIcon = () => (
  <svg className="w-5 h-5" viewBox="0 0 24 24" aria-hidden="true">
    <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.66-5.17 3.66-9.17z"/>
    <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.13 0-5.78-2.11-6.73-4.96H1.19v3.15C3.17 21.3 7.23 24 12 24z"/>
    <path fill="#FBBC05" d="M5.27 14.24c-.25-.72-.38-1.49-.38-2.24s.13-1.52.38-2.24V6.6H1.19C.43 8.15 0 9.89 0 11.7s.43 3.55 1.19 5.1l4.08-2.56z"/>
    <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.23 0 3.17 2.7 1.19 6.6l4.08 3.15c.95-2.85 3.6-4.96 6.73-4.96z"/>
  </svg>
);

const Register = () => {
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [step, setStep] = useState(1); // 1: Google Auth, 2: Additional details (Nombre, Apellido, WhatsApp)
  const [tempUser, setTempUser] = useState(null);

  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [whatsapp, setWhatsapp] = useState("");

  const { loginWithGoogle, updateProfile } = useAuth();
  const navigate = useNavigate();

  const handleGoogleRegister = async () => {
    setError("");
    setLoading(true);
    try {
      const result = await loginWithGoogle();
      const user = result.user;

      if (user?.role === "admin") {
        navigate("/admin");
        return;
      }

      // If user already has profile completed, go straight to calendar
      if (result.profileExists && user?.firstName && user?.lastName && user?.whatsapp) {
        navigate("/calendar");
        return;
      }

      if (user?.displayName) {
        const parts = user.displayName.split(" ");
        if (parts.length > 0 && !firstName) setFirstName(parts[0]);
        if (parts.length > 1 && !lastName) setLastName(parts.slice(1).join(" "));
      }
      if (user?.firstName) setFirstName(user.firstName);
      if (user?.lastName) setLastName(user.lastName);
      if (user?.whatsapp) setWhatsapp(user.whatsapp);

      setTempUser(user);
      setStep(2);
    } catch (err) {
      setError(err.message || "No fue posible crear la cuenta con Google");
    } finally {
      setLoading(false);
    }
  };

  const handleCompleteRegister = async (e) => {
    e.preventDefault();
    if (!firstName.trim() || !lastName.trim() || !whatsapp.trim()) {
      setError("Por favor completa tu nombre, apellido y número de WhatsApp.");
      return;
    }

    setError("");
    setLoading(true);
    try {
      await updateProfile({
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        whatsapp: whatsapp.trim()
      });
      navigate("/calendar");
    } catch (err) {
      setError(err.message || "Error al guardar el perfil");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-lg p-8 max-w-md w-full border border-gray-100">
        <h1 className="text-2xl font-black text-gray-900 mb-2 text-center">Crear cuenta</h1>
        <p className="text-sm text-gray-500 text-center mb-6">
          {step === 1 ? "Google crea y protege tu cuenta automáticamente" : "Completa tus datos de contacto para reservas"}
        </p>

        {error && (
          <div role="alert" className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl mb-4 text-sm font-medium">
            {error}
          </div>
        )}

        {step === 1 ? (
          <>
            <button
              type="button"
              onClick={handleGoogleRegister}
              disabled={loading}
              className="w-full min-h-12 px-4 py-3 border border-gray-300 rounded-xl font-bold text-gray-700 bg-white hover:bg-gray-50 transition-colors flex items-center justify-center gap-3 shadow-sm disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-green-600"
            >
              <GoogleIcon />
              {loading ? "Conectando con Google..." : "Crear cuenta con Google"}
            </button>

            <p className="text-center mt-6 text-sm text-gray-500">
              ¿Ya tienes cuenta?{" "}
              <Link to="/login" className="text-green-600 font-bold hover:underline">
                Inicia sesión con Google
              </Link>
            </p>
          </>
        ) : (
          <form onSubmit={handleCompleteRegister} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-gray-700 uppercase mb-1">Correo electrónico</label>
              <input
                type="email"
                disabled
                value={tempUser?.email || ""}
                className="w-full px-4 py-3 bg-gray-100 border border-gray-200 rounded-xl text-gray-600 text-sm font-medium cursor-not-allowed"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-700 uppercase mb-1">Nombre *</label>
              <input
                type="text"
                required
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                placeholder="Ej. Juan"
                className="w-full px-4 py-3 border border-gray-300 rounded-xl text-gray-900 text-sm focus:ring-2 focus:ring-green-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-700 uppercase mb-1">Apellido *</label>
              <input
                type="text"
                required
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                placeholder="Ej. Pérez"
                className="w-full px-4 py-3 border border-gray-300 rounded-xl text-gray-900 text-sm focus:ring-2 focus:ring-green-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-700 uppercase mb-1">Número de WhatsApp *</label>
              <input
                type="tel"
                required
                value={whatsapp}
                onChange={(e) => setWhatsapp(e.target.value)}
                placeholder="Ej. +54 9 388 6000000"
                className="w-full px-4 py-3 border border-gray-300 rounded-xl text-gray-900 text-sm focus:ring-2 focus:ring-green-600 focus:outline-none"
              />
              <p className="text-xs text-gray-400 mt-1">Requerido para coordinar reservas y presupuestos por WhatsApp.</p>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full min-h-12 px-4 py-3 bg-green-600 text-white rounded-xl font-bold hover:bg-green-700 transition-colors shadow-sm disabled:opacity-50 mt-2"
            >
              {loading ? "Guardando..." : "Completar Registro"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
};

export default Register;
