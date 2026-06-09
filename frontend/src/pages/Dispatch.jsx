import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import api from "../lib/api";
import PageHeader from "../components/PageHeader";
import { Spinner, EmptyState } from "../components/States";
import { Modal, Field, Input, Select, Btn, Badge } from "../components/Kit";
import { fmtNum, fmtDate, todayStr } from "../lib/format";
import { Plus, Truck } from "lucide-react";

export default function Dispatch() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ lot_id: "", customer: "", quantity: "", method: "Courier", date: todayStr() });

  const { data: rows, isLoading } = useQuery({ queryKey: ["dispatch"], queryFn: async () => (await api.get("/dispatch")).data });
  const { data: lots } = useQuery({ queryKey: ["lots"], queryFn: async () => (await api.get("/lots")).data });
  const lotMap = Object.fromEntries((lots || []).map((l) => [l.id, l]));

  const create = useMutation({
    mutationFn: async (p) => (await api.post("/dispatch", p)).data,
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["dispatch"] }); qc.invalidateQueries({ queryKey: ["dashboard"] }); toast.success("Dispatch recorded"); setOpen(false); },
    onError: (e) => toast.error(e.response?.data?.detail || "Failed"),
  });

  const submit = () => {
    if (!f.lot_id) return toast.error("Select a lot");
    const lot = lotMap[f.lot_id];
    create.mutate({ lot_id: f.lot_id, customer: f.customer, article_name: lot?.article_name || "", quantity: Number(f.quantity || 0), method: f.method, date: f.date });
  };

  return (
    <div>
      <PageHeader title="Dispatch" subtitle="Shipments to customers" action={<Btn data-testid="new-dispatch-button" onClick={() => setOpen(true)}><Plus className="h-4 w-4" /> Add Dispatch</Btn>} />
      {isLoading ? <Spinner /> : (rows || []).length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200"><EmptyState icon={Truck} title="No dispatches" subtitle="Record shipments once lots are packed." /></div>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto shadow-sm">
          <table className="w-full text-sm">
            <thead><tr className="bg-slate-50 text-left text-[11px] font-bold uppercase tracking-wider text-slate-500">
              {["Lot", "Customer", "Article", "Qty", "Method", "Date"].map((c) => <th key={c} className="py-3 px-4">{c}</th>)}
            </tr></thead>
            <tbody>
              {rows.map((d) => (
                <tr key={d.id} className="border-t border-slate-100 hover:bg-slate-50">
                  <td className="py-3 px-4"><Link to={`/lots/${d.lot_id}`} className="font-bold text-indigo-600">{lotMap[d.lot_id]?.lot_number || "—"}</Link></td>
                  <td className="py-3 px-4 font-semibold text-slate-700">{d.customer || "—"}</td>
                  <td className="py-3 px-4 text-slate-600">{d.article_name || "—"}</td>
                  <td className="py-3 px-4 font-bold text-slate-900">{fmtNum(d.quantity)}</td>
                  <td className="py-3 px-4"><Badge color="violet">{d.method}</Badge></td>
                  <td className="py-3 px-4 text-slate-500">{fmtDate(d.date || d.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title="Add Dispatch"
        footer={<><Btn variant="ghost" onClick={() => setOpen(false)}>Cancel</Btn><Btn data-testid="submit-dispatch" onClick={submit}>Save</Btn></>}>
        <div className="space-y-4">
          <Field label="Lot">
            <Select data-testid="dispatch-lot" value={f.lot_id} onChange={(e) => setF({ ...f, lot_id: e.target.value })}>
              <option value="">Select lot</option>
              {(lots || []).map((l) => <option key={l.id} value={l.id}>{l.lot_number} — {l.article_name}</option>)}
            </Select>
          </Field>
          <Field label="Customer"><Input value={f.customer} onChange={(e) => setF({ ...f, customer: e.target.value })} /></Field>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Quantity"><Input type="number" value={f.quantity} onChange={(e) => setF({ ...f, quantity: e.target.value })} /></Field>
            <Field label="Method"><Select value={f.method} onChange={(e) => setF({ ...f, method: e.target.value })}><option>Courier</option><option>Cargo</option><option>By Hand</option><option>Transport</option></Select></Field>
          </div>
          <Field label="Date"><Input type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field>
        </div>
      </Modal>
    </div>
  );
}
