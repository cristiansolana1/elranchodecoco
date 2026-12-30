import React, { lazy, Suspense } from "react";
import { BrowserRouter as Router, Routes, Route } from "react-router-dom";
import { AuthProvider } from "./services/authContext";
import Layout from "./components/Layout";

const Login = lazy(() => import("./pages/login"));
const Register = lazy(() => import("./pages/register"));
const Home = lazy(() => import("./pages/Home"));
const Calendar = lazy(() => import("./pages/calendar"));
const MyBookings = lazy(() => import("./pages/MyBookings"));
const Admin = lazy(() => import("./pages/admin"));
const AdminSettings = lazy(() => import("./pages/adminSettings"));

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
              <Route path="/admin" element={<Admin />} />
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
