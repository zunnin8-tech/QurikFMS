import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import api from "../lib/api";
import PageHeader from "../components/PageHeader";
import StatCard from "../components/StatCard";
import { Spinner, EmptyState } from "../components/States";
import { Modal, Field, Input, Select, Btn } from "../components/Kit";
import { fmtPKR } from "../lib/format";
import { Wallet, TrendingUp, TrendingDown, Users } from "lucide-react";

export default function Payroll() {
  const { data, isLoading } = useQuery({ queryKey: ["payroll"], queryFn: async () => (await api.get("/payroll/summary")).data });

  if (isLoading) return <Spinner />;
  const rows = data || [];
  const totalEarned = rows.reduce((a, r) => a + r.earned, 0);
  const totalPaid = rows.reduce((a, r) => a + r.paid_advance, 0);
  const totalBalance = rows.reduce((a, r) => a + r.balance, 0);

  return (
    <div>
      <PageHeader title="Payroll & Worker Ledgers" subtitle="Auto earnings, advances and outstanding balances" />
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 mb-6">
        <StatCard icon={TrendingUp} label="Total Earned" value={fmtPKR(totalEarned)} accent="emerald" />
        <StatCard icon={TrendingDown} label="Advances / Paid" value={fmtPKR(totalPaid)} accent="amber" />
        <StatCard icon={Wallet} label="Outstanding Balance" value={fmtPKR(totalBalance)} accent="rose" />
        <StatCard icon={Users} label="Workers" value={rows.length} accent="indigo" />
      </div>

      {rows.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200"><EmptyState icon={Wallet} title="No workers" subtitle="Add workers to generate ledgers." /></div>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto shadow-sm">
          <table className="w-full text-sm">
            <thead><tr className="bg-slate-50 text-left text-[11px] font-bold uppercase tracking-wider text-slate-500">
              {["Worker", "Department", "Earned", "Paid / Advance", "Balance", ""].map((c) => <th key={c} className="py-3 px-4">{c}</th>)}
            </tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.worker_id} className="border-t border-slate-100 hover:bg-slate-50">
                  <td className="py-3 px-4 font-bold text-slate-900">{r.name}</td>
                  <td className="py-3 px-4 text-slate-600">{r.department || "—"}</td>
                  <td className="py-3 px-4 font-semibold text-emerald-600">{fmtPKR(r.earned)}</td>
                  <td className="py-3 px-4 font-semibold text-amber-600">{fmtPKR(r.paid_advance)}</td>
                  <td className="py-3 px-4 font-extrabold text-slate-900">{fmtPKR(r.balance)}</td>
                  <td className="py-3 px-4"><Link to={`/payroll/${r.worker_id}`} className="text-indigo-600 font-bold text-xs hover:text-indigo-700" data-testid={`view-ledger-${r.worker_id}`}>View Ledger →</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
