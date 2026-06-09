import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import api from "../lib/api";
import { useAuth } from "../context/AuthContext";
import PageHeader from "../components/PageHeader";
import StatCard from "../components/StatCard";
import LotTimeline from "../components/LotTimeline";
import { Spinner, EmptyState } from "../components/States";
import { fmtPKR, fmtNum } from "../lib/format";
import { Layers, Activity, Boxes, Wallet, AlertTriangle, Truck, ArrowRight, Users } from "lucide-react";

export default function Dashboard() {
  const { user } = useAuth();
  const { data, isLoading } = useQuery({
    queryKey: ["dashboard"],
    queryFn: async () => (await api.get("/dashboard")).data,
  });

  if (isLoading) return <Spinner />;
  const d = data || {};

  return (
    <div>
      <PageHeader
        title={`Welcome, ${user?.name?.split(" ")[0] || "there"}`}
        subtitle="Live snapshot of your factory floor"
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-6">
        <StatCard testId="stat-active-lots" icon={Layers} label="Active Lots" value={fmtNum(d.active_lots)} accent="indigo" sub={`${fmtNum(d.completed_lots)} completed`} />
        <StatCard testId="stat-today-output" icon={Activity} label="Today's Output" value={fmtNum(d.today_output)} accent="emerald" sub={`${fmtNum(d.total_output)} total pcs`} />
        <StatCard testId="stat-fabric-stock" icon={Boxes} label="Fabric Stock (yds)" value={fmtNum(d.fabric_stock)} accent="sky" />
        <StatCard testId="stat-outstanding" icon={Wallet} label="Outstanding Payments" value={fmtPKR(d.outstanding_payments)} accent="amber" />
        <StatCard testId="stat-rejection" icon={AlertTriangle} label="Rejection %" value={`${fmtNum(d.rejection_pct)}%`} accent="rose" />
        <StatCard testId="stat-pending-dispatch" icon={Truck} label="Pending Dispatch" value={fmtNum(d.pending_dispatch)} accent="violet" sub={`${fmtNum(d.dispatched_qty)} dispatched`} />
        <StatCard testId="stat-workers" icon={Users} label="Workers" value={fmtNum(d.total_workers)} accent="indigo" />
        <StatCard testId="stat-expenses" icon={Wallet} label="Total Expenses" value={fmtPKR(d.total_expenses)} accent="rose" />
      </div>

      <div className="flex items-center justify-between mb-4">
        <h2 className="font-display text-xl font-bold text-slate-900">Recent Lots — Live Tracking</h2>
        <Link to="/lots" className="text-sm font-bold text-indigo-600 hover:text-indigo-700 flex items-center gap-1">
          View all <ArrowRight className="h-4 w-4" />
        </Link>
      </div>

      <div className="space-y-4">
        {(d.recent_lots || []).length === 0 && (
          <div className="bg-white rounded-2xl border border-slate-200">
            <EmptyState icon={Layers} title="No production lots yet" subtitle="Create your first lot to start tracking production stages." />
          </div>
        )}
        {(d.recent_lots || []).map((lot) => (
          <Link
            key={lot.id}
            to={`/lots/${lot.id}`}
            data-testid={`dashboard-lot-${lot.lot_number}`}
            className="block bg-white rounded-2xl border border-slate-200 p-5 shadow-sm hover:shadow-md hover:border-indigo-200 transition-all"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 mb-5">
              <div className="flex items-center gap-3">
                <span className="font-display font-extrabold text-slate-900">{lot.lot_number}</span>
                <span className="text-sm font-semibold text-slate-500">{lot.article_name || "—"}</span>
                {lot.color && <span className="text-xs font-bold text-slate-400">• {lot.color}</span>}
              </div>
              <span className="text-xs font-bold text-slate-500">Planned: {fmtNum(lot.planned_quantity)} pcs</span>
            </div>
            <LotTimeline tracking={lot.tracking} planned={lot.planned_quantity} />
          </Link>
        ))}
      </div>
    </div>
  );
}
