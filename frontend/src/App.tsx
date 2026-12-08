import { useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { api } from './api/client';
import { AdminAccessPage } from './pages/AdminAccessPage';
import { AdminCatalogPage, AdminSyllabiPage } from './pages/AdminCatalogPage';
import { CounselorDashboardPage } from './pages/CounselorPages';
import { MeetingsPage, MessagesPage, NotificationPage } from './pages/RealtimePages';
import {
  StudentCareerPage,
  StudentDashboardPage,
  StudentInterestsPage,
  StudentMarketPage,
  StudentProfilePage,
  StudentRecommendationsPage,
  StudentSkillGapPage,
  StudentAssessmentsPage,
  StudentCounselingPage,
} from './pages/StudentPages';
import {
  ForgotPasswordPage,
  LoginPage,
  PendingApprovalPage,
  RegisterPage,
  ResetPasswordPage,
} from './pages/AuthPages';
import {
  SuperAdminAdminsPage,
  SuperAdminModelsPage,
  SuperAdminScraperPage,
  SuperAdminSystemPage,
} from './pages/SuperAdminPages';
import { useAuthStore } from './store/authStore';

function SessionRedirect() {
  const user = useAuthStore((state) => state.user);
  return <Navigate to={user ? (user.role === 'super_admin' ? '/super/models' : user.role === 'admin' ? '/admin/access' : user.role === 'counselor' ? '/counselor' : '/dashboard') : '/login'} replace />;
}

let initialRefreshPromise: Promise<{ access_token: string; user: Parameters<ReturnType<typeof useAuthStore.getState>['setSession']>[1] } | null> | null = null;

function getInitialRefresh() {
  if (!initialRefreshPromise) {
    initialRefreshPromise = api
      .post<{ access_token: string; user: Parameters<ReturnType<typeof useAuthStore.getState>['setSession']>[1] }>('/auth/refresh')
      .then(({ data }) => data)
      .catch(() => null);
  }
  return initialRefreshPromise;
}

export default function App() {
  const setSession = useAuthStore((state) => state.setSession);
  const [sessionReady, setSessionReady] = useState(false);

  useEffect(() => {
    let active = true;
    void getInitialRefresh().then((data) => {
      if (!active) return;
      if (data) setSession(data.access_token, data.user);
      setSessionReady(true);
    });
    return () => {
      active = false;
    };
  }, [setSession]);

  return (
    <BrowserRouter>
      {!sessionReady ? <main className="session-loading" aria-label="Loading session"><span /></main> : (
        <Routes>
          <Route path="/" element={<SessionRedirect />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />
          <Route path="/pending-approval" element={<PendingApprovalPage />} />
          <Route path="/admin/access" element={<AdminAccessPage />} />
          <Route path="/admin/courses" element={<AdminCatalogPage />} />
          <Route path="/admin/domains-skills" element={<AdminCatalogPage />} />
          <Route path="/admin/syllabi" element={<AdminSyllabiPage />} />
          <Route path="/dashboard" element={<StudentDashboardPage />} />
          <Route path="/profile" element={<StudentProfilePage />} />
          <Route path="/interests" element={<StudentInterestsPage />} />
          <Route path="/career" element={<StudentCareerPage />} />
          <Route path="/market" element={<StudentMarketPage />} />
          <Route path="/skill-gap" element={<StudentSkillGapPage />} />
          <Route path="/skill-gap/:careerId" element={<StudentSkillGapPage />} />
          <Route path="/recommendations" element={<StudentRecommendationsPage />} />
          <Route path="/assessments" element={<StudentAssessmentsPage />} />
          <Route path="/counseling" element={<StudentCounselingPage />} />
          <Route path="/counselor" element={<CounselorDashboardPage />} />
          <Route path="/notifications" element={<NotificationPage />} />
          <Route path="/messages" element={<MessagesPage />} />
          <Route path="/meetings" element={<MeetingsPage />} />
          <Route path="/super/models" element={<SuperAdminModelsPage />} />
          <Route path="/super/scraper" element={<SuperAdminScraperPage />} />
          <Route path="/super/system" element={<SuperAdminSystemPage />} />
          <Route path="/super/admins" element={<SuperAdminAdminsPage />} />
          <Route path="*" element={<SessionRedirect />} />
        </Routes>
      )}
    </BrowserRouter>
  );
}
