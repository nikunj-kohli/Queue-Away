import React, { lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './contexts/AuthContext.jsx';
import { QueueProvider } from './contexts/QueueContext.jsx';
import Layout from './components/Layout/Layout.jsx';

const Home = lazy(() => import('./components/Home/Home.jsx'));
const LoginForm = lazy(() => import('./components/Auth/LoginForm.jsx'));
const SignupForm = lazy(() => import('./components/Auth/SignupForm.jsx'));
const Dashboard = lazy(() => import('./components/Dashboard/Dashboard.jsx'));
const ProfilePage = lazy(() => import('./components/Profile/ProfilePage.jsx'));
const MessagesPage = lazy(() => import('./components/Messages/MessagesPage.jsx'));
const BusinessDirectory = lazy(() => import('./components/Businesses/BusinessDirectory.jsx'));
const ForgotPassword = lazy(() => import('./components/Auth/ForgotPassword.jsx'));
const ResetPassword = lazy(() => import('./components/Auth/ResetPassword.jsx'));

const ProtectedRoute = ({ children }) => {
  const { currentUser } = useAuth();
  return currentUser ? <>{children}</> : <Navigate to="/login" />;
};

const PublicRoute = ({ children }) => {
  const { currentUser } = useAuth();
  return !currentUser ? <>{children}</> : <Navigate to="/dashboard" />;
};

const AppContent = () => {
  return (
    <Layout>
      <Suspense
        fallback={
          <div className="min-h-[60vh] flex items-center justify-center text-sm" style={{ color: 'var(--text-secondary)' }}>
            Loading...
          </div>
        }
      >
        <Routes>
          <Route path="/" element={<Home />} />
          <Route
            path="/login"
            element={
              <PublicRoute>
                <LoginForm />
              </PublicRoute>
            }
          />
          <Route
            path="/signup"
            element={
              <PublicRoute>
                <SignupForm />
              </PublicRoute>
            }
          />
          <Route
            path="/forgot-password"
            element={
              <PublicRoute>
                <ForgotPassword />
              </PublicRoute>
            }
          />
          <Route
            path="/reset-password"
            element={
              <PublicRoute>
                <ResetPassword />
              </PublicRoute>
            }
          />
          <Route
            path="/dashboard"
            element={
              <ProtectedRoute>
                <Dashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/profile"
            element={
              <ProtectedRoute>
                <ProfilePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/messages"
            element={
              <ProtectedRoute>
                <MessagesPage />
              </ProtectedRoute>
            }
          />
          <Route path="/businesses" element={<BusinessDirectory />} />
        </Routes>
      </Suspense>
    </Layout>
  );
};

const App = () => {
  return (
    <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <AuthProvider>
        <QueueProvider>
          <AppContent />
        </QueueProvider>
      </AuthProvider>
    </BrowserRouter>
  );
};

export default App;