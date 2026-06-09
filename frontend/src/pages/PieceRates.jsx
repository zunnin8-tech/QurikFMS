import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import api from "../lib/api";
import PageHeader from "../components/PageHeader";
import { Spinner, EmptyState } from "../components/States";
import { Modal, Field, Input, Select, Btn, Badge } from "../components/Kit";
import { fmtPKR } from "../lib/format";
import { Plus, Tag, Trash2 } from "lucide-react";

const OPS = ["Stitching", "Cutting", "Embroidery", "Clipping", "Packing", "Button Kaj", "Printing", "Finishing"];

export default function PieceRates() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ operation: "Stitching", article_type: "", size_range: "", rate: "" });

  const { data: rates, isLoading } = useQuery({ queryKey: ["piece-rates"], queryFn: async () => (await api.get("/piece-rates")).data });

  const create = useMutation({
    mutationFn: async (p) => (await api.post("/piece-rates", p)).data,
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["piece-rates"] }); toast.success("Rate added"); setOpen(false); setF({ operation: "Stitching", article_type: "", size_range: "", rate: "" }); },
    onError: (e) => toast.error(e.response?.data?.detail || "Failed"),
  });
  const del = useMutation({
    mutationFn: async (id) => (await api.delete(`/piece-rates/${id}`)).data,
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["piece-rates"] }); toast.success("Deleted"); },
  });

  return (
    <div>
      <PageHeader title="Piece Rates" subtitle="Define rates per operation, article type and size range" action={<Btn data-testid="new-rate-button" onClick={() => setOpen(true)}><Plus className="h-4 w-4" /> Add Rate</Btn>} />
      {isLoading ? <Spinner /> : (rates || []).length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200"><EmptyState icon={Tag} title="No piece rates" subtitle="e.g. Size 24-34 suit = Rs.160 per piece" /></div>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto shadow-sm">
          <table className="w-full text-sm">
            <thead><tr className="bg-slate-50 text-left text-[11px] font-bold uppercase tracking-wider text-slate-500">
              {["Operation", "Article Type", "Size Range", "Rate / Piece", ""].map((c) => <th key={c} className="py-3 px-4">{c}</th>)}
            </tr></thead>
            <tbody>
              {rates.map((r) => (
                <tr key={r.id} className="border-t border-slate-100 hover:bg-slate-50">
                  <td className="py-3 px-4"><Badge color="indigo">{r.operation}</Badge></td>
                  <td className="py-3 px-4 font-semibold text-slate-700">{r.article_type || "—"}</td>
                  <td className="py-3 px-4 text-slate-600">{r.size_range || "—"}</td>
                  <td className="py-3 px-4 font-extrabold text-slate-900">{fmtPKR(r.rate)}</td>
                  <td className="py-3 px-4"><button onClick={() => del.mutate(r.id)} className="text-slate-400 hover:text-rose-600"><Trash2 className="h-4 w-4" /></button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title="Add Piece Rate"
        footer={<><Btn variant="ghost" onClick={() => setOpen(false)}>Cancel</Btn><Btn data-testid="submit-rate" onClick={() => f.rate ? create.mutate({ ...f, rate: Number(f.rate) }) : toast.error("Rate required")}>Save</Btn></>}>
        <div className="space-y-4">
          <Field label="Operation"><Select value={f.operation} onChange={(e) => setF({ ...f, operation: e.target.value })}>{OPS.map((o) => <option key={o}>{o}</option>)}</Select></Field>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Article Type"><Input value={f.article_type} onChange={(e) => setF({ ...f, article_type: e.target.value })} placeholder="suit / shirt" /></Field>
            <Field label="Size Range"><Input value={f.size_range} onChange={(e) => setF({ ...f, size_range: e.target.value })} placeholder="24-34" /></Field>
          </div>
          <Field label="Rate per piece (Rs.)"><Input data-testid="rate-amount" type="number" step="0.01" value={f.rate} onChange={(e) => setF({ ...f, rate: e.target.value })} placeholder="160" /></Field>
        </div>
      </Modal>
    </div>
  );
}
