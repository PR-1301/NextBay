import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AppShell } from "./components/AppShell";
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

function ProtectedApp() {
  const { user } = useApp();
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  return <AppShell />;
}

function DefaultAppRedirect() {
  const { user } = useApp();
  if (!user) return <Navigate to="/login" replace />;
  return <Navigate to={user.role === "factory" ? "/app/line-down" : "/app/requests"} replace />;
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
          <Route path="/app" element={<ProtectedApp />}>
            <Route index element={<DefaultAppRedirect />} />
            <Route path="line-down" element={<LineDownPage />} />
            <Route path="requests" element={<DealerRequestsPage />} />
            <Route path="stock" element={<StockPage />} />
            <Route path="handover" element={<HandoverPage />} />
            <Route path="loans" element={<LoansPage />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AppProvider>
  );
}
