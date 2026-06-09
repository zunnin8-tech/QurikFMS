import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import api from "../lib/api";
import PageHeader from "../components/PageHeader";
import { Spinner, EmptyState } from "../components/States";
import { Modal, Field, Input, Select, Btn, Badge, RowActions } from "../components/Kit";
import { fmtNum } from "../lib/format";
import { Plus, Package, ArrowUpRight, ArrowDownRight } from "lucide-react";

const TYPES = ["Labels", "Tags", "Stickers", "Poly Bags", "Buttons", "Threads", "Packaging Material"];

export default function Accessories() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [txn, setTxn] = useState(null); // accessory for txn
  const [f, setF] = useState({ name: "", type: "Labels", unit: "pcs" });
  const [tf, setTf] = useState({ txn_type: "purchase", quantity: "", rate: "", note: "" });

  const { data: items, isLoading } = useQuery({ queryKey: ["accessories"], queryFn: async () => (await api.get("/accessories")).data });

  const create = useMutation({
    mutationFn: async (p) => (await api.post("/accessories", p)).data,
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["accessories"] }); toast.success("Accessory added"); setOpen(false); setF({ name: "", type: "Labels", unit: "pcs" }); },
    onError: (e) => toast.error(e.response?.data?.detail || "Failed"),
  });

  const addTxn = useMutation({
    mutationFn: async ({ id, p }) => (await api.post(`/accessories/${id}/txn`, p)).data,
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["accessories"] }); toast.success("Stock updated"); setTxn(null); setTf({ txn_type: "purchase", quantity: "", rate: "", note: "" }); },
    onError: (e) => toast.error(e.response?.data?.detail || "Failed"),
  });

  const del = useMutation({
    mutationFn: async (id) => (await api.delete(`/accessories/${id}`)).data,
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["accessories"] }); toast.success("Accessory deleted"); },
    onError: (e) => toast.error(e.response?.data?.detail || "Failed"),
  });

  return (
    <div>
      <PageHeader title="Accessories Inventory" subtitle="Labels, tags, buttons, threads & packaging" action={<Btn data-testid="new-accessory-button" onClick={() => setOpen(true)}><Plus className="h-4 w-4" /> Add Item</Btn>} />
      {isLoading ? <Spinner /> : (items || []).length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200"><EmptyState icon={Package} title="No accessories" subtitle="Add an item, then record purchases and issues." /></div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {items.map((it) => (
            <div key={it.id} data-testid={`accessory-${it.id}`} className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
              <div className="flex items-start justify-between mb-3">
                <div>
                  <p className="font-display font-bold text-slate-900">{it.name}</p>
                  <Badge color="indigo">{it.type}</Badge>
                </div>
                <div className="text-right">
                  <p className="font-display text-2xl font-extrabold text-slate-900">{fmtNum(it.remaining)}</p>
                  <p className="text-[11px] font-bold uppercase text-slate-400">{it.unit} left</p>
                </div>
              </div>
              <div className="flex justify-between text-xs font-semibold text-slate-500 mb-4">
                <span className="text-emerald-600">In {fmtNum(it.purchased)}</span>
                <span className="text-rose-500">Out {fmtNum(it.issued)}</span>
              </div>
              <div className="flex gap-2">
                <Btn variant="ghost" className="flex-1 !py-2" onClick={() => { setTxn(it); setTf({ txn_type: "purchase", quantity: "", rate: "", note: "" }); }}>
                  <ArrowUpRight className="h-3.5 w-3.5 text-emerald-600" /> Purchase
                </Btn>
                <Btn variant="ghost" className="flex-1 !py-2" onClick={() => { setTxn(it); setTf({ txn_type: "issue", quantity: "", rate: "", note: "" }); }}>
                  <ArrowDownRight className="h-3.5 w-3.5 text-rose-500" /> Issue
                </Btn>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title="Add Accessory"
        footer={<><Btn variant="ghost" onClick={() => setOpen(false)}>Cancel</Btn><Btn data-testid="submit-accessory" onClick={() => f.name ? create.mutate(f) : toast.error("Name required")}>Save</Btn></>}>
        <div className="space-y-4">
          <Field label="Name"><Input data-testid="accessory-name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="e.g. Main Label" /></Field>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Type"><Select value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })}>{TYPES.map((t) => <option key={t}>{t}</option>)}</Select></Field>
            <Field label="Unit"><Input value={f.unit} onChange={(e) => setF({ ...f, unit: e.target.value })} /></Field>
          </div>
        </div>
      </Modal>

      <Modal open={!!txn} onClose={() => setTxn(null)} title={`${tf.txn_type === "purchase" ? "Purchase" : "Issue"} — ${txn?.name || ""}`}
        footer={<><Btn variant="ghost" onClick={() => setTxn(null)}>Cancel</Btn><Btn data-testid="submit-txn" onClick={() => tf.quantity ? addTxn.mutate({ id: txn.id, p: { ...tf, quantity: Number(tf.quantity), rate: Number(tf.rate || 0) } }) : toast.error("Quantity required")}>Save</Btn></>}>
        <div className="space-y-4">
          <Field label="Quantity"><Input data-testid="txn-quantity" type="number" value={tf.quantity} onChange={(e) => setTf({ ...tf, quantity: e.target.value })} /></Field>
          {tf.txn_type === "purchase" && <Field label="Rate (Rs.)"><Input type="number" step="0.01" value={tf.rate} onChange={(e) => setTf({ ...tf, rate: e.target.value })} /></Field>}
          <Field label="Note"><Input value={tf.note} onChange={(e) => setTf({ ...tf, note: e.target.value })} /></Field>
        </div>
      </Modal>
    </div>
  );
}
