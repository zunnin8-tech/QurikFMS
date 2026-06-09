import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import api from "../lib/api";
import PageHeader from "../components/PageHeader";
import StatCard from "../components/StatCard";
import { Spinner, EmptyState } from "../components/States";
import { Modal, Field, Input, Select, Btn, Badge, RowActions } from "../components/Kit";
import { fmtPKR, fmtDate, todayStr } from "../lib/format";
import { Plus, Receipt } from "lucide-react";

const CATS = ["Electricity", "Gas", "Rent", "Salaries", "Transport", "Maintenance", "Miscellaneous"];

const blankExp = { category: "Electricity", amount: "", date: todayStr(), note: "" };

export default function Expenses() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [f, setF] = useState(blankExp);

  const { data: rows, isLoading } = useQuery({ queryKey: ["expenses"], queryFn: async () => (await api.get("/expenses")).data });

  const close = () => { setOpen(false); setEditing(null); setF(blankExp); };
  const save = useMutation({
    mutationFn: async (p) => editing ? (await api.put(`/expenses/${editing}`, p)).data : (await api.post("/expenses", p)).data,
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["expenses"] }); qc.invalidateQueries({ queryKey: ["dashboard"] }); toast.success(editing ? "Expense updated" : "Expense added"); close(); },
    onError: (e) => toast.error(e.response?.data?.detail || "Failed"),
  });
  const del = useMutation({
    mutationFn: async (id) => (await api.delete(`/expenses/${id}`)).data,
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["expenses"] }); qc.invalidateQueries({ queryKey: ["dashboard"] }); toast.success("Expense deleted"); },
    onError: (e) => toast.error(e.response?.data?.detail || "Failed"),
  });
  const openEdit = (r) => { setEditing(r.id); setF({ category: r.category, amount: r.amount, date: (r.date || "").slice(0, 10), note: r.note || "" }); setOpen(true); };

  const total = (rows || []).reduce((a, r) => a + r.amount, 0);

  return (
    <div>
      <PageHeader title="Expenses" subtitle="Overheads needed for accurate profit & costing" action={<Btn data-testid="new-expense-button" onClick={() => { setF(blankExp); setEditing(null); setOpen(true); }}><Plus className="h-4 w-4" /> Add Expense</Btn>} />
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
        <StatCard icon={Receipt} label="Total Expenses" value={fmtPKR(total)} accent="rose" />
        <StatCard icon={Receipt} label="Entries" value={(rows || []).length} accent="indigo" />
        <StatCard icon={Receipt} label="Categories" value={new Set((rows || []).map((r) => r.category)).size} accent="amber" />
      </div>
      {isLoading ? <Spinner /> : (rows || []).length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200"><EmptyState icon={Receipt} title="No expenses" subtitle="Track electricity, rent, transport and more." /></div>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto shadow-sm">
          <table className="w-full text-sm">
            <thead><tr className="bg-slate-50 text-left text-[11px] font-bold uppercase tracking-wider text-slate-500">
              {["Date", "Category", "Note", "Amount", ""].map((c) => <th key={c} className="py-3 px-4">{c}</th>)}
            </tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-t border-slate-100 hover:bg-slate-50">
                  <td className="py-3 px-4 text-slate-500">{fmtDate(r.date || r.created_at)}</td>
                  <td className="py-3 px-4"><Badge color="rose">{r.category}</Badge></td>
                  <td className="py-3 px-4 text-slate-600">{r.note || "—"}</td>
                  <td className="py-3 px-4 font-extrabold text-slate-900">{fmtPKR(r.amount)}</td>
                  <td className="py-3 px-4"><RowActions testId={`expense-${r.id}`} onEdit={() => openEdit(r)} onDelete={() => window.confirm("Delete this expense?") && del.mutate(r.id)} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal open={open} onClose={close} title={editing ? "Edit Expense" : "Add Expense"}
        footer={<><Btn variant="ghost" onClick={close}>Cancel</Btn><Btn data-testid="submit-expense" onClick={() => f.amount ? save.mutate({ ...f, amount: Number(f.amount) }) : toast.error("Amount required")}>Save</Btn></>}>
        <div className="space-y-4">
          <Field label="Category"><Select value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })}>{CATS.map((c) => <option key={c}>{c}</option>)}</Select></Field>
          <Field label="Amount (Rs.)"><Input data-testid="expense-amount" type="number" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} /></Field>
          <Field label="Date"><Input type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field>
          <Field label="Note"><Input value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></Field>
        </div>
      </Modal>
    </div>
  );
}
