import { lazy, Suspense } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AppShell } from "./components/AppShell";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { RouteTitle } from "./components/RouteTitle";
import { ApprovalGate } from "./pages/ApprovalGate";
import { IntroSplash } from "./components/IntroSplash";
import { PageTransition } from "./components/PageTransition";
import { AppProvider } from "./context/AppContext";
import { useApp } from "./context/useApp";
import { LandingPage } from "./pages/LandingPage";
import { LoginPage } from "./pages/LoginPage";
import { SignupPage } from "./pages/SignupPage";

// Screens behind sign-in load on demand, so the landing and sign-in pages stay light.
const AdminLoginPage = lazy(() => import("./pages/AdminLoginPage").then((m) => ({ default: m.AdminLoginPage })));
const AdminPage = lazy(() => import("./pages/AdminPage").then((m) => ({ default: m.AdminPage })));
const DealerRequestsPage = lazy(() => import("./pages/DealerRequestsPage").then((m) => ({ default: m.DealerRequestsPage })));
const HandoverPage = lazy(() => import("./pages/HandoverPage").then((m) => ({ default: m.HandoverPage })));
const LineDownPage = lazy(() => import("./pages/LineDownPage").then((m) => ({ default: m.LineDownPage })));
const LoansPage = lazy(() => import("./pages/LoansPage").then((m) => ({ default: m.LoansPage })));
const StockPage = lazy(() => import("./pages/StockPage").then((m) => ({ default: m.StockPage })));
const RiskPage = lazy(() => import("./pages/RiskPage").then((m) => ({ default: m.RiskPage })));
const DemoPage = lazy(() => import("./pages/DemoPage").then((m) => ({ default: m.DemoPage })));
const NotificationsPage = lazy(() => import("./pages/NotificationsPage").then((m) => ({ default: m.NotificationsPage })));
const later = (page) => <Suspense fallback={<PageSkeleton />}>{page}</Suspense>;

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
      <ErrorBoundary>
      <BrowserRouter>
        <RouteTitle />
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
          <Route path="/demo" element={later(<DemoPage />)} />
          {/* Hidden admin pages: not linked from anywhere in the app */}
          <Route path="/admin/login" element={later(<AdminLoginPage />)} />
          <Route path="/admin" element={later(<AdminPage />)} />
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
                  {later(<LineDownPage />)}
                </FactoryOnly>
              } />
            <Route path="requests" element={later(<DealerRequestsPage />)} />
            <Route path="stock" element={later(<StockPage />)} />
            <Route path="handover" element={later(<HandoverPage />)} />
            <Route path="loans" element={later(<LoansPage />)} />
            <Route path="risk" element={later(<RiskPage />)} />
            <Route path="notifications" element={later(<NotificationsPage />)} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
      </ErrorBoundary>
    </AppProvider>
  );
}
