import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import { ErrorBoundary } from './components/common/ErrorBoundary';

// Auth & Error Pages (loaded eagerly for fast entry)
import Login from './pages/Login';
import Register from './pages/Register';
import { NotFound, Unauthorized } from './pages/NotFound';

// Student Pages (lazy-loaded chunks)
const StudentDashboard = lazy(() => import('./pages/StudentDashboard'));
const SubmitGrievance = lazy(() => import('./pages/SubmitGrievance'));
const SubmissionSuccess = lazy(() => import('./pages/SubmissionSuccess'));
const MyGrievances = lazy(() => import('./pages/MyGrievances'));
const GrievanceDetails = lazy(() => import('./pages/GrievanceDetails'));
const RateExperience = lazy(() => import('./pages/RateExperience'));
const StudentNotifications = lazy(() => import('./pages/StudentNotifications'));
const StudentProfile = lazy(() => import('./pages/StudentProfile'));

// Authority Pages (lazy-loaded chunks)
const AuthorityDashboard = lazy(() => import('./pages/AuthorityDashboard'));
const GrievanceQueue = lazy(() => import('./pages/GrievanceQueue'));
const Workspace = lazy(() => import('./pages/Workspace'));
const ResolutionWorkspace = lazy(() => import('./pages/ResolutionWorkspace'));
const EscalationWorkspace = lazy(() => import('./pages/EscalationWorkspace'));
const DuplicateReview = lazy(() => import('./pages/DuplicateReview'));
const InformationRequest = lazy(() => import('./pages/InformationRequest'));
const AuthorityAnalytics = lazy(() => import('./pages/AuthorityAnalytics'));
const AuthorityNotifications = lazy(() =>
  import('./pages/AuthorityNotifications').then((m) => ({ default: m.AuthorityNotifications }))
);
const AuthoritySettings = lazy(() =>
  import('./pages/AuthorityNotifications').then((m) => ({ default: m.AuthoritySettings }))
);

// Admin Pages (lazy-loaded chunks)
const AdminDashboard = lazy(() => import('./pages/AdminDashboard'));
const AdminAnalytics = lazy(() => import('./pages/AdminAnalytics'));
const SystemInsights = lazy(() => import('./pages/SystemInsights'));
const InstitutionalIssues = lazy(() =>
  import('./pages/InstitutionalIssues').then((m) => ({ default: m.InstitutionalIssues }))
);
const InstitutionalIssueDetail = lazy(() =>
  import('./pages/InstitutionalIssueDetail').then((m) => ({ default: m.InstitutionalIssueDetail }))
);
const AdminUsers = lazy(() =>
  import('./pages/AdminUsers').then((m) => ({ default: m.AdminUsers }))
);
const AdminDepartments = lazy(() =>
  import('./pages/AdminDepartments').then((m) => ({ default: m.AdminDepartments }))
);
const AdminCategories = lazy(() =>
  import('./pages/AdminCategories').then((m) => ({ default: m.AdminCategories }))
);
const AdminSLA = lazy(() =>
  import('./pages/AdminSLA').then((m) => ({ default: m.AdminSLA }))
);
const AdminAuditLogs = lazy(() =>
  import('./pages/AdminAuditLogs').then((m) => ({ default: m.AdminAuditLogs }))
);
const AdminSettings = lazy(() =>
  import('./pages/AdminAuditLogs').then((m) => ({ default: m.AdminSettings }))
);

const AuthLoadingScreen: React.FC<{ label?: string }> = ({ label = 'Loading workspace...' }) => (
  <div
    className="flex items-center justify-center min-h-screen w-full bg-canvas text-ink"
    role="status"
    aria-label={label}
  >
    <div className="flex items-center gap-3 px-4 py-3 bg-surface border border-line rounded-panel">
      <Loader2 className="w-4 h-4 animate-spin text-student" aria-hidden="true" />
      <span className="text-sm text-muted">{label}</span>
    </div>
  </div>
);

const ProtectedRoute: React.FC<{
  children: React.ReactNode;
  allowedRoles?: Array<'student' | 'authority' | 'admin'>;
}> = ({ children, allowedRoles }) => {
  const { user, isAuthenticated, isLoading } = useAuth();

  if (isLoading) return <AuthLoadingScreen label="Verifying session..." />;

  if (!isAuthenticated || !user) {
    return <Navigate to="/login" replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return <Navigate to="/unauthorized" replace />;
  }

  return <>{children}</>;
};

const RootRedirect: React.FC = () => {
  const { isAuthenticated, user, isLoading } = useAuth();

  if (isLoading) return <AuthLoadingScreen label="Checking session..." />;

  if (isAuthenticated && user) {
    if (user.role === 'admin') return <Navigate to="/admin/dashboard" replace />;
    if (user.role === 'authority') return <Navigate to="/authority/dashboard" replace />;
    return <Navigate to="/student/dashboard" replace />;
  }
  return <Navigate to="/login" replace />;
};

const App: React.FC = () => {
  return (
    <ErrorBoundary>
      <BrowserRouter>
        <AuthProvider>
          <ToastProvider>
            <Suspense fallback={<AuthLoadingScreen />}>
              <Routes>
                {/* Public Auth Routes */}
                <Route path="/login" element={<Login />} />
                <Route path="/register" element={<Register />} />
                <Route path="/" element={<RootRedirect />} />

                {/* Student Portal Routes */}
                <Route
                  path="/student/dashboard"
                  element={
                    <ProtectedRoute allowedRoles={['student', 'admin']}>
                      <StudentDashboard />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/student/submit"
                  element={
                    <ProtectedRoute allowedRoles={['student', 'admin']}>
                      <SubmitGrievance />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/student/success"
                  element={
                    <ProtectedRoute allowedRoles={['student', 'admin']}>
                      <SubmissionSuccess />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/student/grievances"
                  element={
                    <ProtectedRoute allowedRoles={['student', 'admin']}>
                      <MyGrievances />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/student/grievance/:id"
                  element={
                    <ProtectedRoute allowedRoles={['student', 'authority', 'admin']}>
                      <GrievanceDetails />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/student/rate/:id"
                  element={
                    <ProtectedRoute allowedRoles={['student', 'admin']}>
                      <RateExperience />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/student/notifications"
                  element={
                    <ProtectedRoute allowedRoles={['student', 'admin']}>
                      <StudentNotifications />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/student/profile"
                  element={
                    <ProtectedRoute allowedRoles={['student', 'admin']}>
                      <StudentProfile />
                    </ProtectedRoute>
                  }
                />

                {/* Authority Portal Routes */}
                <Route
                  path="/authority/dashboard"
                  element={
                    <ProtectedRoute allowedRoles={['authority', 'admin']}>
                      <AuthorityDashboard />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/authority/queue"
                  element={
                    <ProtectedRoute allowedRoles={['authority', 'admin']}>
                      <GrievanceQueue />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/authority/workspace/:id"
                  element={
                    <ProtectedRoute allowedRoles={['authority', 'admin']}>
                      <Workspace />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/authority/workspace/:id/resolve"
                  element={
                    <ProtectedRoute allowedRoles={['authority', 'admin']}>
                      <ResolutionWorkspace />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/authority/workspace/:id/escalate"
                  element={
                    <ProtectedRoute allowedRoles={['authority', 'admin']}>
                      <EscalationWorkspace />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/authority/workspace/:id/duplicate"
                  element={
                    <ProtectedRoute allowedRoles={['authority', 'admin']}>
                      <DuplicateReview />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/authority/request-info"
                  element={
                    <ProtectedRoute allowedRoles={['authority', 'admin']}>
                      <InformationRequest />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/authority/analytics"
                  element={
                    <ProtectedRoute allowedRoles={['authority', 'admin']}>
                      <AuthorityAnalytics />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/authority/notifications"
                  element={
                    <ProtectedRoute allowedRoles={['authority', 'admin']}>
                      <AuthorityNotifications />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/authority/settings"
                  element={
                    <ProtectedRoute allowedRoles={['authority', 'admin']}>
                      <AuthoritySettings />
                    </ProtectedRoute>
                  }
                />

                {/* Admin Command Center Routes */}
                <Route
                  path="/admin/dashboard"
                  element={
                    <ProtectedRoute allowedRoles={['admin']}>
                      <AdminDashboard />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/admin/analytics"
                  element={
                    <ProtectedRoute allowedRoles={['admin']}>
                      <AdminAnalytics />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/admin/insights"
                  element={
                    <ProtectedRoute allowedRoles={['admin']}>
                      <SystemInsights />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/admin/issues"
                  element={
                    <ProtectedRoute allowedRoles={['admin']}>
                      <InstitutionalIssues />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/admin/issues/:id"
                  element={
                    <ProtectedRoute allowedRoles={['admin']}>
                      <InstitutionalIssueDetail />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/admin/users"
                  element={
                    <ProtectedRoute allowedRoles={['admin']}>
                      <AdminUsers />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/admin/departments"
                  element={
                    <ProtectedRoute allowedRoles={['admin']}>
                      <AdminDepartments />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/admin/categories"
                  element={
                    <ProtectedRoute allowedRoles={['admin']}>
                      <AdminCategories />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/admin/sla"
                  element={
                    <ProtectedRoute allowedRoles={['admin']}>
                      <AdminSLA />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/admin/audit-logs"
                  element={
                    <ProtectedRoute allowedRoles={['admin']}>
                      <AdminAuditLogs />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/admin/settings"
                  element={
                    <ProtectedRoute allowedRoles={['admin']}>
                      <AdminSettings />
                    </ProtectedRoute>
                  }
                />

                {/* Error Routes */}
                <Route path="/unauthorized" element={<Unauthorized />} />
                <Route path="*" element={<NotFound />} />
              </Routes>
            </Suspense>
          </ToastProvider>
        </AuthProvider>
      </BrowserRouter>
    </ErrorBoundary>
  );
};

export default App;
