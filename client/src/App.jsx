import React, { createContext, useContext, useMemo, useState, useEffect } from "react";
import { Navigate, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import { AnimatePresence } from "framer-motion";
import { Toaster } from "react-hot-toast";
import { api } from "./services/api";

import PortalSelector from "./pages/PortalSelector";
import StudentLogin from "./pages/StudentLogin";
import CounselorLogin from "./pages/CounselorLogin";
import AdminLogin from "./pages/AdminLogin";
import SuperAdminLogin from "./pages/SuperAdminLogin";

import Student from "./pages/Student";
import Counselor from "./pages/Counselor";
import Admin from "./pages/Admin";
import SuperAdmin from "./pages/SuperAdmin";

const AuthCtx = createContext(null);

export function useAuth() {
  return useContext(AuthCtx);
}

function readRole() {
  return localStorage.getItem("nexcareer_role") || "";
}

function writeRole(role) {
  if (!role) {
    localStorage.removeItem("nexcareer_role");
    localStorage.removeItem("nexcareer_token");
  } else {
    localStorage.setItem("nexcareer_role", role);
  }
}

function HomeRedirect() {
  const role = readRole();
  if (role === "STUDENT") return <Navigate to="/student/dashboard" replace />;
  if (role === "COUNSELOR") return <Navigate to="/counselor/monitoring" replace />;
  if (role === "ADMIN") return <Navigate to="/admin/overview" replace />;
  if (role === "SUPER_ADMIN") return <Navigate to="/super-admin/overview" replace />;
  return <Navigate to="/login" replace />;
}

function Protected({ allow = [], children }) {
  const role = readRole();
  if (!role) return <Navigate to="/login" replace />;
  if (allow.length && !allow.includes(role)) return <Navigate to="/" replace />;
  return children;
}

export default function App() {
  const location = useLocation();
  const navigate = useNavigate();

  const [roleState, setRoleState] = useState(readRole());

  const auth = useMemo(() => {
    return {
      role: roleState,
      login: async (email, password) => {
        const data = await api.auth.login(email, password);
        setRoleState(data.role);
        navigate("/", { replace: true });
        return data;
      },
      register: async (name, email, password, role) => {
        const data = await api.auth.register(name, email, password, role);
        // Do not auto-login; account is pending approval
        return data;
      },
      loginAs: (role) => {
        writeRole(role);
        localStorage.setItem("nexcareer_token", `mock_token_${role.toLowerCase()}`);
        setRoleState(role);
        navigate("/", { replace: true });
      },
      logout: () => {
        api.auth.logout();
        writeRole("");
        setRoleState("");
        navigate("/login", { replace: true });
      },
    };
  }, [roleState, navigate]);

  useEffect(() => {
    const handleUnauthorized = () => {
      auth.logout();
    };
    window.addEventListener("nexcareer_unauthorized", handleUnauthorized);
    return () => window.removeEventListener("nexcareer_unauthorized", handleUnauthorized);
  }, [auth]);

  return (
    <AuthCtx.Provider value={auth}>
      <Toaster position="top-right" />
      <AnimatePresence mode="wait">
        <Routes location={location} key={location.pathname}>
          {/* Root redirect */}
          <Route path="/" element={<HomeRedirect />} />

          {/* Portal selector (entry point) */}
          <Route path="/login" element={<PortalSelector />} />

          {/* Role-specific login portals */}
          <Route path="/login/student" element={<StudentLogin />} />
          <Route path="/login/counselor" element={<CounselorLogin />} />
          <Route path="/login/admin" element={<AdminLogin />} />
          <Route path="/login/super-admin" element={<SuperAdminLogin />} />

          {/* Protected app routes */}
          <Route
            path="/student/:view?"
            element={
              <Protected allow={["STUDENT"]}>
                <Student />
              </Protected>
            }
          />

          <Route
            path="/counselor/:view?"
            element={
              <Protected allow={["COUNSELOR"]}>
                <Counselor />
              </Protected>
            }
          />

          <Route
            path="/admin/:view?"
            element={
              <Protected allow={["ADMIN"]}>
                <Admin />
              </Protected>
            }
          />

          <Route
            path="/super-admin/:view?"
            element={
              <Protected allow={["SUPER_ADMIN"]}>
                <SuperAdmin />
              </Protected>
            }
          />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AnimatePresence>
    </AuthCtx.Provider>
  );
}