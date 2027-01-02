import React, { lazy, Suspense } from "react";
import { BrowserRouter as Router, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider } from "./services/authContext";
import Layout from "./components/Layout";

function lazyRetry(importFn) {
  return lazy(async () => {
    try {
      return await importFn();
    } catch (error) {
      const pageLoadedKey = "app_reload_for_chunk_failure";
      const hasReloaded = sessionStorage.getItem(pageLoadedKey);
      if (!hasReloaded) {
        sessionStorage.setItem(pageLoadedKey, "true");
        window.location.reload();
        return { default: () => null };
      }
      sessionStorage.removeItem(pageLoadedKey);
      throw error;
    }
  });
}

const Login = lazyRetry(() => import("./pages/Login"));
const Register = lazyRetry(() => import("./pages/Register"));
const Home = lazyRetry(() => import("./pages/Home"));
const Calendar = lazyRetry(() => import("./pages/Calendar"));
const MyBookings = lazyRetry(() => import("./pages/MyBookings"));
const AdminManagement = lazyRetry(() => import("./pages/AdminManagement"));
const AdminSettings = lazyRetry(() => import("./pages/AdminSettings"));
const AdminDashboard = lazyRetry(() => import("./pages/AdminDashboard"));

function App() {
  return (
    <Router future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <AuthProvider>
        <Suspense fallback={<div role="status" className="p-4 text-center text-sm text-gray-600">Cargando...</div>}>
          <Routes>
            <Route element={<Layout />}>
              <Route path="/login" element={<Login />} />
              <Route path="/register" element={<Register />} />
              <Route path="/calendar" element={<Calendar />} />
              <Route path="/mis-reservas" element={<MyBookings />} />
              <Route path="/admin" element={<AdminManagement />} />
              <Route path="/admin/dashboard" element={<AdminDashboard />} />
              <Route path="/admin/perfil" element={<Navigate to="/admin/dashboard" replace />} />
              <Route path="/admin/ajustes" element={<AdminSettings />} />
              <Route path="/" element={<Home />} />
            </Route>
          </Routes>
        </Suspense>
      </AuthProvider>
    </Router>
  );
}

export default App;
