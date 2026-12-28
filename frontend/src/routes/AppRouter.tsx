import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { DashboardLayout, PublicLayout, RootLayout } from '@/components/layout';
import {
  AdminAIIntelligencePage,
  AdminComplaintDetailPage,
  AdminComplaintsPage,
  AdminDashboardPage,
  AdminDuplicateReviewPage,
  AdminNotificationsPage,
  AdminProfilePage,
  AdminReportsPage,
  AnalyticsHotspotsPage,
  CategoryManagementPage,
  DepartmentManagementPage,
  OfficerManagementPage,
  PriorityEscalationPage,
  UserManagementPage,
} from '@/pages/admin';
import {
  AdminLoginPage,
  LoginPage,
  OfficerLoginPage,
  RegisterPage,
} from '@/pages/auth';
import {
  CitizenComplaintDetailPage,
  CitizenDashboardPage,
  CitizenNotificationsPage,
  CitizenProfilePage,
  MyComplaintsPage,
  SubmitComplaintPage,
  TrackComplaintPage,
} from '@/pages/citizen';
import {
  AssignedComplaintsPage,
  DepartmentComplaintsPage,
  OfficerComplaintDetailPage,
  OfficerDashboardPage,
  OfficerDuplicateReviewPage,
  OfficerNotificationsPage,
  OfficerProfilePage,
} from '@/pages/officer';
import {
  AboutPage,
  AccessDeniedPage,
  ContactPage,
  HomePage,
  HowItWorksPage,
  NotFoundPage,
  PrivacyPolicyPage,
  TermsConditionsPage,
} from '@/pages/public';
import { ProtectedRoute } from './ProtectedRoute';

export function AppRouter() {
  return (
    <HashRouter>
      <Routes>
        <Route element={<RootLayout />}>
          {/* Public Citizen Website Routes */}
          <Route element={<PublicLayout />}>
            <Route path="/" element={<HomePage />} />
            <Route path="/about" element={<AboutPage />} />
            <Route path="/how-it-works" element={<HowItWorksPage />} />
            <Route path="/contact" element={<ContactPage />} />
            <Route path="/privacy-policy" element={<PrivacyPolicyPage />} />
            <Route path="/terms" element={<TermsConditionsPage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/access-denied" element={<AccessDeniedPage />} />
            <Route path="/auth/login" element={<Navigate to="/login" replace />} />
            <Route path="/auth/register" element={<Navigate to="/register" replace />} />
            <Route path="/signup" element={<Navigate to="/register" replace />} />
          </Route>

          {/* Direct Portal Entry Login Routes (Not linked publicly) */}
          <Route path="/admin/login" element={<AdminLoginPage />} />
          <Route path="/officer/login" element={<OfficerLoginPage />} />

          {/* Protected Citizen Portal */}
          <Route
            path="/citizen"
            element={
              <ProtectedRoute allowedRoles={['citizen']}>
                <DashboardLayout />
              </ProtectedRoute>
            }
          >
            <Route index element={<Navigate to="/citizen/dashboard" replace />} />
            <Route path="dashboard" element={<CitizenDashboardPage />} />
            <Route path="complaints/new" element={<SubmitComplaintPage />} />
            <Route path="complaints" element={<MyComplaintsPage />} />
            <Route path="complaints/:id" element={<CitizenComplaintDetailPage />} />
            <Route path="track" element={<TrackComplaintPage />} />
            <Route path="notifications" element={<CitizenNotificationsPage />} />
            <Route path="profile" element={<CitizenProfilePage />} />
          </Route>

          {/* Protected Officer Portal */}
          <Route
            path="/officer"
            element={
              <ProtectedRoute allowedRoles={['officer']}>
                <DashboardLayout />
              </ProtectedRoute>
            }
          >
            <Route index element={<Navigate to="/officer/dashboard" replace />} />
            <Route path="dashboard" element={<OfficerDashboardPage />} />
            <Route path="assigned-complaints" element={<AssignedComplaintsPage />} />
            <Route path="department-complaints" element={<DepartmentComplaintsPage />} />
            <Route path="duplicates" element={<OfficerDuplicateReviewPage />} />
            <Route path="complaints/:id" element={<OfficerComplaintDetailPage />} />
            <Route path="notifications" element={<OfficerNotificationsPage />} />
            <Route path="profile" element={<OfficerProfilePage />} />
          </Route>

          {/* Protected Admin Portal */}
          <Route
            path="/admin"
            element={
              <ProtectedRoute allowedRoles={['admin']}>
                <DashboardLayout />
              </ProtectedRoute>
            }
          >
            <Route index element={<Navigate to="/admin/dashboard" replace />} />
            <Route path="dashboard" element={<AdminDashboardPage />} />
            <Route path="complaints" element={<AdminComplaintsPage />} />
            <Route path="complaints/:id" element={<AdminComplaintDetailPage />} />
            <Route path="ai-center" element={<AdminAIIntelligencePage />} />
            <Route path="duplicates" element={<AdminDuplicateReviewPage />} />
            <Route path="users" element={<UserManagementPage />} />
            <Route path="officers" element={<OfficerManagementPage />} />
            <Route path="departments" element={<DepartmentManagementPage />} />
            <Route path="categories" element={<CategoryManagementPage />} />
            <Route path="escalations" element={<PriorityEscalationPage />} />
            <Route path="analytics" element={<AnalyticsHotspotsPage />} />
            <Route path="reports" element={<AdminReportsPage />} />
            <Route path="notifications" element={<AdminNotificationsPage />} />
            <Route path="profile" element={<AdminProfilePage />} />
          </Route>

          {/* 404 Catch-all */}
          <Route element={<PublicLayout />}>
            <Route path="*" element={<NotFoundPage />} />
          </Route>
        </Route>
      </Routes>
    </HashRouter>
  );
}
