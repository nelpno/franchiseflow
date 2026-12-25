import { Suspense } from "react";
import { useAuth } from "@/lib/AuthContext";
import { tela } from "@/lib/telas";

// Cada papel baixa só a sua Início (src/lib/telaDaLargada.js adianta a certa pelo cargo da última visita).
const AdminHoje = tela("AdminHoje");
const FranchiseeDashboard = tela("FranchiseeDashboard");

const DashboardFallback = () => (
  <div className="p-4 md:p-8 space-y-4 animate-pulse">
    <div className="h-8 w-48 bg-brand/10 rounded-md" />
    <div className="h-64 bg-brand/10 rounded-xl" />
  </div>
);

export default function Dashboard() {
  const { user } = useAuth();
  const veTelaAdmin = user?.role === "admin" || user?.role === "manager" || user?.role === "customer_success";

  return (
    <Suspense fallback={<DashboardFallback />}>
      {veTelaAdmin ? <AdminHoje /> : <FranchiseeDashboard />}
    </Suspense>
  );
}
