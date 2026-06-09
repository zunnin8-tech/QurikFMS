import { BrowserRouter, Routes, Route, Navigate, useLocation } from "react-router-dom";
import { Toaster } from "sonner";
import { AuthProvider, useAuth } from "./context/AuthContext";
import AuthCallback from "./components/AuthCallback";
import Layout from "./components/Layout";
import { Spinner } from "./components/States";
import Login from "./pages/Login";
import Dashboard from "./pages/Dashboard";
import Lots from "./pages/Lots";
import LotDetail from "./pages/LotDetail";
import Cutting from "./pages/Cutting";
import Stitching from "./pages/Stitching";
import FabricInventory from "./pages/FabricInventory";
import Accessories from "./pages/Accessories";
import Workers from "./pages/Workers";
import Payroll from "./pages/Payroll";
import WorkerLedger from "./pages/WorkerLedger";
import PieceRates from "./pages/PieceRates";
import Dispatch from "./pages/Dispatch";
import Expenses from "./pages/Expenses";
import MasterData from "./pages/MasterData";
import Users from "./pages/Users";

function Protected({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <div className="min-h-screen flex items-center justify-center"><Spinner label="Loading workspace…" /></div>;
  if (!user) return <Navigate to="/" replace />;
  return <Layout>{children}</Layout>;
}

function PublicHome() {
  const { user, loading } = useAuth();
  if (loading) return <div className="min-h-screen flex items-center justify-center"><Spinner /></div>;
  if (user) return <Navigate to="/dashboard" replace />;
  return <Login />;
}

function AppRouter() {
  const location = useLocation();
  if (location.hash?.includes("session_id=")) return <AuthCallback />;

  return (
    <Routes>
      <Route path="/" element={<PublicHome />} />
      <Route path="/dashboard" element={<Protected><Dashboard /></Protected>} />
      <Route path="/lots" element={<Protected><Lots /></Protected>} />
      <Route path="/lots/:id" element={<Protected><LotDetail /></Protected>} />
      <Route path="/cutting" element={<Protected><Cutting /></Protected>} />
      <Route path="/stitching" element={<Protected><Stitching /></Protected>} />
      <Route path="/fabric" element={<Protected><FabricInventory /></Protected>} />
      <Route path="/accessories" element={<Protected><Accessories /></Protected>} />
      <Route path="/workers" element={<Protected><Workers /></Protected>} />
      <Route path="/payroll" element={<Protected><Payroll /></Protected>} />
      <Route path="/payroll/:workerId" element={<Protected><WorkerLedger /></Protected>} />
      <Route path="/piece-rates" element={<Protected><PieceRates /></Protected>} />
      <Route path="/dispatch" element={<Protected><Dispatch /></Protected>} />
      <Route path="/expenses" element={<Protected><Expenses /></Protected>} />
      <Route path="/master-data" element={<Protected><MasterData /></Protected>} />
      <Route path="/users" element={<Protected><Users /></Protected>} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <AppRouter />
        <Toaster position="top-right" richColors />
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
