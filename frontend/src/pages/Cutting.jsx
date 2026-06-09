import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import api from "../lib/api";
import PageHeader from "../components/PageHeader";
import { Spinner, EmptyState } from "../components/States";
import { Modal, Field, Input, Select, Btn, RowActions } from "../components/Kit";
import { fmtNum, fmtDate, todayStr } from "../lib/format";
import { Plus, Scissors } from "lucide-react";

export default function Cutting() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const sizesDefault = ["24-34", "16-24", "32-38"];
  const [f, setF] = useState({ lot_id: "", cutting_master: "", fabric_type: "", color: "", consumption_per_piece: "", date: todayStr(), sb: { "24-34": "", "16-24": "", "32-38": "" } });

  const { data: rows, isLoading } = useQuery({ queryKey: ["cutting"], queryFn: async () => (await api.get("/cutting")).data });
  const { data: lots } = useQuery({ queryKey: ["lots"], queryFn: async () => (await api.get("/lots")).data });

  const lotMap = Object.fromEntries((lots || []).map((l) => [l.id, l]));

  const create = useMutation({
    mutationFn: async (p) => (await api.post("/cutting", p)).data,
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["cutting"] }); qc.invalidateQueries({ queryKey: ["dashboard"] }); toast.success("Cutting added — fabric stock updated"); setOpen(false); },
    onError: (e) => toast.error(e.response?.data?.detail || "Failed"),
  });

  const del = useMutation({
    mutationFn: async (id) => (await api.delete(`/cutting/${id}`)).data,
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["cutting"] }); qc.invalidateQueries({ queryKey: ["dashboard"] }); toast.success("Cutting deleted — stock restored"); },
    onError: (e) => toast.error(e.response?.data?.detail || "Failed"),
  });

  const submit = () => {
    if (!f.lot_id) return toast.error("Select a lot");
    const lot = lotMap[f.lot_id];
    create.mutate({
      lot_id: f.lot_id, article_name: lot?.article_name || "", fabric_type: f.fabric_type, color: f.color,
      cutting_master: f.cutting_master, date: f.date, consumption_per_piece: Number(f.consumption_per_piece || 0),
      size_breakdown: sizesDefault.map((s) => ({ size: s, qty: Number(f.sb[s] || 0) })).filter((x) => x.qty > 0),
    });
  };

  return (
    <div>
      <PageHeader title="Cutting" subtitle="Cut pieces & auto fabric consumption" action={<Btn data-testid="new-cutting-button" onClick={() => setOpen(true)}><Plus className="h-4 w-4" /> Add Cutting</Btn>} />
      {isLoading ? <Spinner /> : (rows || []).length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200"><EmptyState icon={Scissors} title="No cutting records" subtitle="Add a cutting entry to consume fabric and feed the lot." /></div>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto shadow-sm">
          <table className="w-full text-sm">
            <thead><tr className="bg-slate-50 text-left text-[11px] font-bold uppercase tracking-wider text-slate-500">
              {["Lot", "Master", "Fabric", "Pieces", "Fabric Used", "Date", ""].map((c) => <th key={c} className="py-3 px-4">{c}</th>)}
            </tr></thead>
            <tbody>
              {rows.map((c) => (
                <tr key={c.id} className="border-t border-slate-100 hover:bg-slate-50">
                  <td className="py-3 px-4"><Link to={`/lots/${c.lot_id}`} className="font-bold text-indigo-600">{lotMap[c.lot_id]?.lot_number || "—"}</Link></td>
                  <td className="py-3 px-4 font-semibold text-slate-700">{c.cutting_master || "—"}</td>
                  <td className="py-3 px-4 text-slate-600">{c.fabric_type} {c.color && `• ${c.color}`}</td>
                  <td className="py-3 px-4 font-bold text-slate-900">{fmtNum(c.total_pieces)}</td>
                  <td className="py-3 px-4 text-slate-600">{fmtNum(c.fabric_consumed)} yds</td>
                  <td className="py-3 px-4 text-slate-500">{fmtDate(c.date || c.created_at)}</td>
                  <td className="py-3 px-4"><RowActions testId={`cutting-${c.id}`} onDelete={() => window.confirm("Delete this cutting record? Fabric stock will be restored.") && del.mutate(c.id)} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title="Add Cutting" wide
        footer={<><Btn variant="ghost" onClick={() => setOpen(false)}>Cancel</Btn><Btn data-testid="submit-cutting" onClick={submit}>Save</Btn></>}>
        <div className="space-y-4">
          <Field label="Lot">
            <Select data-testid="cutting-lot" value={f.lot_id} onChange={(e) => setF({ ...f, lot_id: e.target.value })}>
              <option value="">Select lot</option>
              {(lots || []).map((l) => <option key={l.id} value={l.id}>{l.lot_number} — {l.article_name}</option>)}
            </Select>
          </Field>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Cutting Master"><Input value={f.cutting_master} onChange={(e) => setF({ ...f, cutting_master: e.target.value })} /></Field>
            <Field label="Date"><Input type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field>
            <Field label="Fabric Type"><Input value={f.fabric_type} onChange={(e) => setF({ ...f, fabric_type: e.target.value })} /></Field>
            <Field label="Color"><Input value={f.color} onChange={(e) => setF({ ...f, color: e.target.value })} /></Field>
          </div>
          <Field label="Consumption per piece (yds)"><Input type="number" step="0.01" value={f.consumption_per_piece} onChange={(e) => setF({ ...f, consumption_per_piece: e.target.value })} placeholder="1.5" /></Field>
          <div className="grid grid-cols-3 gap-3">
            {sizesDefault.map((s) => (
              <Field key={s} label={s}><Input type="number" value={f.sb[s]} onChange={(e) => setF({ ...f, sb: { ...f.sb, [s]: e.target.value } })} placeholder="0" /></Field>
            ))}
          </div>
        </div>
      </Modal>
    </div>
  );
}
