import React, { useState, useEffect } from "react";

const EditProfileModal = ({ isOpen, onClose, user, onSave, saving, error }) => {
  const [phoneInput, setPhoneInput] = useState("");
  const [firstNameInput, setFirstNameInput] = useState("");
  const [lastNameInput, setLastNameInput] = useState("");
  const [localError, setLocalError] = useState("");

  useEffect(() => {
    if (isOpen) {
      setPhoneInput(user?.whatsapp || "");
      setFirstNameInput(user?.firstName || "");
      setLastNameInput(user?.lastName || "");
      setLocalError("");
    }
  }, [isOpen, user]);

  if (!isOpen) return null;

  const handleSubmit = (e) => {
    e.preventDefault();
    const cleanPhone = phoneInput.trim();
    const digitsOnly = cleanPhone.replace(/\D/g, "");
    if (!cleanPhone || digitsOnly.length < 8) {
      setLocalError("Por favor ingresa un número de teléfono o WhatsApp válido (mínimo 8 dígitos).");
      return;
    }
    setLocalError("");
    onSave({
      whatsapp: cleanPhone,
      firstName: firstNameInput.trim() || user?.firstName || "",
      lastName: lastNameInput.trim() || user?.lastName || ""
    });
  };

  const displayError = localError || error;

  return (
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
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 p-2 min-w-10 min-h-10 rounded-xl hover:bg-gray-100 flex items-center justify-center text-lg"
            aria-label="Cerrar modal"
          >
            ✕
          </button>
        </div>

        {displayError && (
          <div role="alert" className="p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl text-xs font-medium">
            {displayError}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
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
              onClick={onClose}
              disabled={saving}
              className="w-full sm:w-auto px-4 py-3 sm:py-2.5 text-xs font-bold text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-xl transition-colors min-h-12 sm:min-h-10"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="w-full sm:w-auto px-5 py-3 sm:py-2.5 text-xs font-bold text-white bg-purple-700 hover:bg-purple-800 rounded-xl transition-colors shadow-xs disabled:opacity-50 min-h-12 sm:min-h-10"
            >
              {saving ? "Guardando..." : "Guardar cambios"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default EditProfileModal;
