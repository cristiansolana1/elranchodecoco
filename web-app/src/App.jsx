import React from "react";
import { BrowserRouter as Router, Routes, Route } from "react-router-dom";
import { AuthProvider } from "./services/authContext";
import Login from "./pages/login";
import Register from "./pages/register";
import Home from "./pages/Home";
import Calendar from "./pages/calendar";
import MyBookings from "./pages/MyBookings";
import Admin from "./pages/admin";
import AdminSettings from "./pages/adminSettings";
import Layout from "./components/Layout";

function App() {
  return (
    <Router future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <AuthProvider>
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
      </AuthProvider>
    </Router>
  );
}

export default App;
