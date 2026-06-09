import { useState } from "react";
import { useParams, Link } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import api from "../lib/api";
import StatCard from "../components/StatCard";
import { Spinner, EmptyState } from "../components/States";
import { Modal, Field, Input, Select, Btn, Badge, RowActions } from "../components/Kit";
import { fmtPKR, fmtDate, todayStr } from "../lib/format";
import { ArrowLeft, Plus, TrendingUp, TrendingDown, Wallet } from "lucide-react";

export default function WorkerLedger() {
  const { workerId } = useParams();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ type: "debit", category: "Advance", amount: "", note: "", date: todayStr() });

  const { data, isLoading } = useQuery({ queryKey: ["ledger", workerId], queryFn: async () => (await api.get(`/workers/${workerId}/ledger`)).data });
  const { data: workers } = useQuery({ queryKey: ["workers"], queryFn: async () => (await api.get("/workers")).data });
  const worker = (workers || []).find((w) => w.id === workerId);

  const create = useMutation({
    mutationFn: async (p) => (await api.post("/ledger", p)).data,
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["ledger", workerId] }); qc.invalidateQueries({ queryKey: ["payroll"] }); qc.invalidateQueries({ queryKey: ["dashboard"] }); toast.success("Ledger entry added"); setOpen(false); },
    onError: (e) => toast.error(e.response?.data?.detail || "Failed"),
  });

  const submit = () => {
    if (!f.amount) return toast.error("Amount required");
    create.mutate({ worker_id: workerId, type: f.type, category: f.category, amount: Number(f.amount), note: f.note, date: f.date });
  };

  if (isLoading) return <Spinner />;
  const d = data || { entries: [], credit: 0, debit: 0, balance: 0 };

  return (
    <div>
      <Link to="/payroll" className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-500 hover:text-slate-900 mb-4"><ArrowLeft className="h-4 w-4" /> Back to payroll</Link>

      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 mb-6">
        <div>
          <h1 className="font-display text-3xl font-extrabold tracking-tight text-slate-900">{worker?.name || "Worker"}</h1>
          <p className="text-slate-500 font-medium">{worker?.designation} {worker?.department && `• ${worker.department}`}</p>
        </div>
        <Btn data-testid="new-ledger-button" onClick={() => setOpen(true)}><Plus className="h-4 w-4" /> Add Entry</Btn>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
        <StatCard icon={TrendingUp} label="Total Credit (Earned)" value={fmtPKR(d.credit)} accent="emerald" />
        <StatCard icon={TrendingDown} label="Total Debit (Advance/Paid)" value={fmtPKR(d.debit)} accent="amber" />
        <StatCard icon={Wallet} label="Balance Due" value={fmtPKR(d.balance)} accent="indigo" />
      </div>

      {d.entries.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200"><EmptyState icon={Wallet} title="No ledger entries" subtitle="Production earnings appear here automatically; add advances or payments manually." /></div>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto shadow-sm">
          <table className="w-full text-sm">
            <thead><tr className="bg-slate-50 text-left text-[11px] font-bold uppercase tracking-wider text-slate-500">
              {["Date", "Type", "Category", "Note", "Credit", "Debit", ""].map((c) => <th key={c} className="py-3 px-4">{c}</th>)}
            </tr></thead>
            <tbody>
              {d.entries.map((e) => (
                <tr key={e.id} className="border-t border-slate-100 hover:bg-slate-50">
                  <td className="py-3 px-4 text-slate-500">{fmtDate(e.date || e.created_at)}</td>
                  <td className="py-3 px-4"><Badge color={e.type === "credit" ? "emerald" : "amber"}>{e.type}</Badge></td>
                  <td className="py-3 px-4 font-semibold text-slate-700">{e.category}</td>
                  <td className="py-3 px-4 text-slate-500">{e.note || "—"}</td>
                  <td className="py-3 px-4 font-bold text-emerald-600">{e.type === "credit" ? fmtPKR(e.amount) : "—"}</td>
                  <td className="py-3 px-4 font-bold text-amber-600">{e.type === "debit" ? fmtPKR(e.amount) : "—"}</td>
                  <td className="py-3 px-4">
                    {e.ref_id ? <span className="text-[10px] font-bold uppercase text-slate-300" title="Auto from stitching — edit in Stitching">Auto</span>
                      : <RowActions testId={`ledger-${e.id}`} onDelete={() => window.confirm("Delete this ledger entry?") && del.mutate(e.id)} />}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title="Ledger Entry"
        footer={<><Btn variant="ghost" onClick={() => setOpen(false)}>Cancel</Btn><Btn data-testid="submit-ledger" onClick={submit}>Save</Btn></>}>
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <Field label="Type">
              <Select data-testid="ledger-type" value={f.type} onChange={(e) => setF({ ...f, type: e.target.value, category: e.target.value === "credit" ? "Bonus" : "Advance" })}>
                <option value="debit">Debit (pay out)</option>
                <option value="credit">Credit (add earning)</option>
              </Select>
            </Field>
            <Field label="Category">
              <Select value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })}>
                {f.type === "debit" ? (
                  <><option>Advance</option><option>Salary Payment</option><option>Other Deduction</option></>
                ) : (
                  <><option>Bonus</option><option>Production Earnings</option><option>Adjustment</option></>
                )}
              </Select>
            </Field>
          </div>
          <Field label="Amount (Rs.)"><Input data-testid="ledger-amount" type="number" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} /></Field>
          <Field label="Note"><Input value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></Field>
          <Field label="Date"><Input type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field>
        </div>
      </Modal>
    </div>
  );
}
