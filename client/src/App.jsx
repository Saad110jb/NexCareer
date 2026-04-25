import React from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { AnimatePresence } from "framer-motion";

import AuthLayout from "./layouts/AuthLayout";
import DashboardLayout from "./layouts/DashboardLayout";
import CounselorLayout from "./layouts/CounselorLayout";

import LoginPage from "./pages/LoginPage";
import DashboardPage from "./pages/DashboardPage";
import ElectivesPage from "./pages/ElectivesPage";
import AssessmentLabPage from "./pages/AssessmentLabPage";

import CounselorLoginPage from "./pages/CounselorLoginPage";
import CounselorMonitoringPage from "./pages/CounselorMonitoringPage";
import CounselorLogsPage from "./pages/CounselorLogsPage";
import CounselorSchedulingPage from "./pages/CounselorSchedulingPage";

export default function App() {
  const location = useLocation();

  return (
    <AnimatePresence mode="wait">
      <Routes location={location} key={location.pathname}>
        {/* Auth */}
        <Route element={<AuthLayout />}>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/counselor/login" element={<CounselorLoginPage />} />
        </Route>

        {/* Student Dashboard */}
        <Route element={<DashboardLayout />}>
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/electives" element={<ElectivesPage />} />
          <Route path="/assessment-lab" element={<AssessmentLabPage />} />
          <Route path="/" element={<Navigate to="/dashboard" replace />} />
        </Route>

        {/* Counselor Portal */}
        <Route element={<CounselorLayout />}>
          <Route path="/counselor/monitoring" element={<CounselorMonitoringPage />} />
          <Route path="/counselor/logs" element={<CounselorLogsPage />} />
          <Route path="/counselor/scheduling" element={<CounselorSchedulingPage />} />
        </Route>

        {/* fallback */}
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Routes>
    </AnimatePresence>
  );
}