import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import api from "../lib/api";
import PageHeader from "../components/PageHeader";
import { Spinner, EmptyState } from "../components/States";
import { Modal, Field, Input, Select, Btn, RowActions } from "../components/Kit";
import { fmtNum, fmtDate, fmtPKR, todayStr } from "../lib/format";
import { Plus, Sparkles } from "lucide-react";

const blankS = { lot_id: "", worker_id: "", assigned_qty: "", completed_qty: "", rejected_qty: "", missing_qty: "", piece_rate: "", date: todayStr() };

export default function Stitching() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [f, setF] = useState(blankS);

  const { data: rows, isLoading } = useQuery({ queryKey: ["stitching"], queryFn: async () => (await api.get("/stitching")).data });
  const { data: lots } = useQuery({ queryKey: ["lots"], queryFn: async () => (await api.get("/lots")).data });
  const { data: workers } = useQuery({ queryKey: ["workers"], queryFn: async () => (await api.get("/workers")).data });

  const lotMap = Object.fromEntries((lots || []).map((l) => [l.id, l]));

  const invalidate = () => { qc.invalidateQueries({ queryKey: ["stitching"] }); qc.invalidateQueries({ queryKey: ["dashboard"] }); qc.invalidateQueries({ queryKey: ["payroll"] }); };
  const close = () => { setOpen(false); setEditing(null); setF(blankS); };
  const save = useMutation({
    mutationFn: async (p) => editing ? (await api.put(`/stitching/${editing}`, p)).data : (await api.post("/stitching", p)).data,
    onSuccess: () => { invalidate(); toast.success(editing ? "Stitching updated — earnings synced" : "Stitching saved — earnings credited"); close(); },
    onError: (e) => toast.error(e.response?.data?.detail || "Failed"),
  });
  const del = useMutation({
    mutationFn: async (id) => (await api.delete(`/stitching/${id}`)).data,
    onSuccess: () => { invalidate(); toast.success("Stitching deleted — earnings reversed"); },
    onError: (e) => toast.error(e.response?.data?.detail || "Failed"),
  });
  const openEdit = (s) => { setEditing(s.id); setF({ lot_id: s.lot_id, worker_id: s.worker_id, assigned_qty: s.assigned_qty, completed_qty: s.completed_qty, rejected_qty: s.rejected_qty, missing_qty: s.missing_qty, piece_rate: s.piece_rate, date: (s.date || "").slice(0, 10) }); setOpen(true); };

  const submit = () => {
    if (!f.lot_id || !f.worker_id) return toast.error("Select lot and worker");
    const lot = lotMap[f.lot_id]; const w = (workers || []).find((x) => x.id === f.worker_id);
    save.mutate({
      lot_id: f.lot_id, worker_id: f.worker_id, worker_name: w?.name || "", article_name: lot?.article_name || "",
      assigned_qty: Number(f.assigned_qty || 0), completed_qty: Number(f.completed_qty || 0),
      rejected_qty: Number(f.rejected_qty || 0), missing_qty: Number(f.missing_qty || 0),
      piece_rate: Number(f.piece_rate || 0), date: f.date,
    });
  };

  const earnings = Number(f.completed_qty || 0) * Number(f.piece_rate || 0);

  return (
    <div>
      <PageHeader title="Stitching Production" subtitle="Track output and auto-calculate piece-rate earnings" action={<Btn data-testid="new-stitching-button" onClick={() => { setF(blankS); setEditing(null); setOpen(true); }}><Plus className="h-4 w-4" /> Add Stitching</Btn>} />
      {isLoading ? <Spinner /> : (rows || []).length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200"><EmptyState icon={Sparkles} title="No stitching records" subtitle="Add stitching production to credit worker earnings automatically." /></div>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto shadow-sm">
          <table className="w-full text-sm">
            <thead><tr className="bg-slate-50 text-left text-[11px] font-bold uppercase tracking-wider text-slate-500">
              {["Lot", "Worker", "Assigned", "Completed", "Rejected", "Rate", "Earnings", "Date", ""].map((c) => <th key={c} className="py-3 px-4">{c}</th>)}
            </tr></thead>
            <tbody>
              {rows.map((s) => (
                <tr key={s.id} className="border-t border-slate-100 hover:bg-slate-50">
                  <td className="py-3 px-4"><Link to={`/lots/${s.lot_id}`} className="font-bold text-indigo-600">{lotMap[s.lot_id]?.lot_number || "—"}</Link></td>
                  <td className="py-3 px-4 font-semibold text-slate-700">{s.worker_name}</td>
                  <td className="py-3 px-4 text-slate-600">{fmtNum(s.assigned_qty)}</td>
                  <td className="py-3 px-4 font-bold text-slate-900">{fmtNum(s.completed_qty)}</td>
                  <td className="py-3 px-4 text-rose-600 font-semibold">{fmtNum(s.rejected_qty)}</td>
                  <td className="py-3 px-4 text-slate-600">Rs.{fmtNum(s.piece_rate)}</td>
                  <td className="py-3 px-4 font-bold text-emerald-600">{fmtPKR(s.earnings)}</td>
                  <td className="py-3 px-4 text-slate-500">{fmtDate(s.date || s.created_at)}</td>
                  <td className="py-3 px-4"><RowActions testId={`stitching-${s.id}`} onEdit={() => openEdit(s)} onDelete={() => window.confirm("Delete this stitching record? Worker earnings will be reversed.") && del.mutate(s.id)} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal open={open} onClose={close} title={editing ? "Edit Stitching Production" : "Add Stitching Production"} wide
        footer={<><Btn variant="ghost" onClick={close}>Cancel</Btn><Btn data-testid="submit-stitching" onClick={submit}>Save</Btn></>}>
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <Field label="Lot">
              <Select data-testid="stitching-lot" value={f.lot_id} onChange={(e) => setF({ ...f, lot_id: e.target.value })}>
                <option value="">Select lot</option>
                {(lots || []).map((l) => <option key={l.id} value={l.id}>{l.lot_number}</option>)}
              </Select>
            </Field>
            <Field label="Worker">
              <Select data-testid="stitching-worker" value={f.worker_id} onChange={(e) => setF({ ...f, worker_id: e.target.value })}>
                <option value="">Select worker</option>
                {(workers || []).map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
              </Select>
            </Field>
            <Field label="Assigned Qty"><Input type="number" value={f.assigned_qty} onChange={(e) => setF({ ...f, assigned_qty: e.target.value })} /></Field>
            <Field label="Completed Qty"><Input type="number" value={f.completed_qty} onChange={(e) => setF({ ...f, completed_qty: e.target.value })} /></Field>
            <Field label="Rejected Qty"><Input type="number" value={f.rejected_qty} onChange={(e) => setF({ ...f, rejected_qty: e.target.value })} /></Field>
            <Field label="Missing Qty"><Input type="number" value={f.missing_qty} onChange={(e) => setF({ ...f, missing_qty: e.target.value })} /></Field>
            <Field label="Piece Rate (Rs.)"><Input type="number" step="0.01" value={f.piece_rate} onChange={(e) => setF({ ...f, piece_rate: e.target.value })} /></Field>
            <Field label="Date"><Input type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field>
          </div>
          <div className="bg-emerald-50 border border-emerald-200 rounded-lg px-4 py-3">
            <p className="text-xs font-bold uppercase tracking-wider text-emerald-700">Auto Earnings</p>
            <p className="font-display text-xl font-extrabold text-emerald-700">{fmtPKR(earnings)}</p>
          </div>
        </div>
      </Modal>
    </div>
  );
}
