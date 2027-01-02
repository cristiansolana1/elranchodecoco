import React from "react";

const UserProfileCard = ({ user, onEditProfile }) => {
  const getInitial = () => {
    if (user?.firstName) return user.firstName[0].toUpperCase();
    if (user?.email) return user.email[0].toUpperCase();
    return "U";
  };

  const getDisplayName = () => {
    const fullName = `${user?.firstName || ""} ${user?.lastName || ""}`.trim();
    if (fullName) return fullName;
    return user?.displayName || "Usuario";
  };

  return (
    <section className="bg-white p-5 rounded-2xl shadow-xs border border-gray-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
      <div className="flex items-center gap-3.5">
        <div className="w-12 h-12 rounded-2xl bg-purple-100 text-purple-900 font-black flex items-center justify-center text-lg shadow-2xs shrink-0">
          {getInitial()}
        </div>
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-base font-bold text-gray-900">
              {getDisplayName()}
            </h2>
            {user?.role === "admin" && (
              <span className="text-[10px] font-black uppercase tracking-wider text-purple-700 bg-purple-50 px-2 py-0.5 rounded-md">
                Admin
              </span>
            )}
          </div>
          <p className="text-xs text-gray-500 font-medium truncate max-w-xs">{user?.email}</p>
          <div className="flex items-center gap-1.5 mt-1 text-xs text-gray-700">
            <span className="font-semibold text-gray-500">WhatsApp:</span>
            <span className="font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-lg border border-emerald-100">
              {user?.whatsapp ? user.whatsapp : "No especificado"}
            </span>
          </div>
        </div>
      </div>

      <button
        type="button"
        onClick={onEditProfile}
        className="px-4 py-2.5 bg-purple-900 text-white hover:bg-purple-950 text-xs font-bold rounded-xl transition-colors shadow-2xs flex items-center justify-center gap-2 shrink-0"
      >
        <span>📱</span>
        <span>Editar teléfono</span>
      </button>
    </section>
  );
};

export default UserProfileCard;
