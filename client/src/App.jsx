import { lazy, Suspense } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AppShell } from "./components/AppShell";
import { AdminLoginPage } from "./pages/AdminLoginPage";
import { AdminPage } from "./pages/AdminPage";
import { ApprovalGate } from "./pages/ApprovalGate";
import { IntroSplash } from "./components/IntroSplash";
import { PageTransition } from "./components/PageTransition";
import { AppProvider } from "./context/AppContext";
import { useApp } from "./context/useApp";
import { DealerRequestsPage } from "./pages/DealerRequestsPage";
import { HandoverPage } from "./pages/HandoverPage";
import { LandingPage } from "./pages/LandingPage";
import { LineDownPage } from "./pages/LineDownPage";
import { LoansPage } from "./pages/LoansPage";
import { LoginPage } from "./pages/LoginPage";
import { SignupPage } from "./pages/SignupPage";
import { StockPage } from "./pages/StockPage";
import { NotificationsPage } from "./pages/NotificationsPage";

const OverviewPage = lazy(() => import("./pages/OverviewPage").then((m) => ({ default: m.OverviewPage })));
const MonitorPage = lazy(() => import("./pages/MonitorPage").then((m) => ({ default: m.MonitorPage })));

function PageSkeleton() {
  return (
    <div className="page-skeleton" role="status" aria-label="Loading">
      <span className="skeleton skeleton--title" />
      <span className="skeleton skeleton--line" />
      <span className="skeleton skeleton--line skeleton--short" />
    </div>
  );
}

function ProtectedApp() {
  const { user, authBooting } = useApp();
  if (authBooting) {
    return <PageSkeleton />;
  }
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  if (user.unit?.approvalStatus && user.unit.approvalStatus !== "approved") {
    return <ApprovalGate />;
  }
  return <AppShell />;
}

function FactoryOnly({ children }) {
  const { user } = useApp();
  return user?.role === "dealer" ? <Navigate to="/app/requests" replace /> : children;
}

function DefaultAppRedirect() {
  const { user, authBooting } = useApp();
  if (authBooting) return <PageSkeleton />;
  if (!user) return <Navigate to="/login" replace />;
  return <Navigate to="/app/overview" replace />;
}

export default function App() {
  return (
    <AppProvider>
      <IntroSplash />
      <BrowserRouter>
        <Routes>
          <Route
            path="/"
            element={
              <PageTransition>
                <LandingPage />
              </PageTransition>
            }
          />
          <Route
            path="/login"
            element={
              <PageTransition>
                <LoginPage />
              </PageTransition>
            }
          />
          <Route
            path="/signup"
            element={
              <PageTransition>
                <SignupPage />
              </PageTransition>
            }
          />
          {/* Hidden admin pages: not linked from anywhere in the app */}
          <Route path="/admin/login" element={<AdminLoginPage />} />
          <Route path="/admin" element={<AdminPage />} />
          <Route path="/app" element={<ProtectedApp />}>
            <Route index element={<DefaultAppRedirect />} />
            <Route
              path="overview"
              element={
                <Suspense fallback={<PageSkeleton />}>
                  <OverviewPage />
                </Suspense>
              }
            />
            <Route
              path="monitor"
              element={
                <Suspense fallback={<PageSkeleton />}>
                  <MonitorPage />
                </Suspense>
              }
            />
            <Route path="line-down" element={
                <FactoryOnly>
                  <LineDownPage />
                </FactoryOnly>
              } />
            <Route path="requests" element={<DealerRequestsPage />} />
            <Route path="stock" element={<StockPage />} />
            <Route path="handover" element={<HandoverPage />} />
            <Route path="loans" element={<LoansPage />} />
            <Route path="notifications" element={<NotificationsPage />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AppProvider>
  );
}
