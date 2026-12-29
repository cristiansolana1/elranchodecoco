import React, { createContext, useState, useEffect } from "react";
import { auth, cerrarSesion, iniciarSesionConGoogle, onAuthStateChangedCustom, obtenerPerfilUsuario, guardarPerfilUsuario } from "./firebase";

// Crear contexto de autenticación
export const AuthContext = createContext({
  user: null,
  loginWithGoogle: () => iniciarSesionConGoogle(),
  logout: () => cerrarSesion(),
  updateProfile: () => {},
  loading: true,
  isAdmin: false,
});

// Componente Provider
export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const isAdmin = user?.role === "admin";

  useEffect(() => {
    const timer = setTimeout(() => {
      setLoading((prevLoading) => {
        if (prevLoading) {
          return false;
        }
        return prevLoading;
      });
    }, 1500);

    const unsubscribe = onAuthStateChangedCustom(auth, async (currentUser) => {
      clearTimeout(timer);
      if (currentUser) {
        let profile = null;
        try {
          profile = await obtenerPerfilUsuario(currentUser.uid);
        } catch (error) {
          console.error("No se pudo cargar el perfil del usuario desde Firebase:", error);
        }
        setUser({ ...currentUser, ...(profile || {}) });
      } else {
        setUser(null);
      }
      setLoading(false);
    });

    return () => {
      clearTimeout(timer);
      if (typeof unsubscribe === "function") unsubscribe();
    };
  }, []);

  const loginWithGoogle = async () => {
    try {
      const res = await iniciarSesionConGoogle();
      const firebaseUser = res.user || res;
      const profile = await obtenerPerfilUsuario(firebaseUser.uid);
      const combined = { ...firebaseUser, ...(profile || {}) };
      setUser(combined);
      return { user: combined, profileExists: !!profile };
    } catch (error) {
      throw new Error(error.message || "Error al iniciar sesión con Google");
    }
  };

  const updateProfile = async (profileData) => {
    if (!user) return;
    await guardarPerfilUsuario(user.uid, profileData);
    setUser((prev) => ({ ...prev, ...profileData, role: prev.role || "client" }));
  };

  const logout = async () => {
    try {
      await cerrarSesion();
      setUser(null);
    } catch (error) {
      throw new Error("Error al cerrar sesión");
    }
  };

  return (
    <AuthContext.Provider value={{ user, loginWithGoogle, logout, updateProfile, loading, isAdmin }}>
      {children}
    </AuthContext.Provider>
  );
};
