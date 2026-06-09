import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import api from "../lib/api";
import PageHeader from "../components/PageHeader";
import StatCard from "../components/StatCard";
import { Spinner, EmptyState } from "../components/States";
import { Modal, Field, Input, Btn, Badge, RowActions } from "../components/Kit";
import { fmtNum, fmtPKR, fmtDate, todayStr } from "../lib/format";
import { Plus, Boxes } from "lucide-react";

const blankFab = { purchase_date: todayStr(), supplier: "", fabric_type: "", color: "", gsm: "", lot_number: "", quantity: "", rate: "" };

export default function FabricInventory() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [f, setF] = useState(blankFab);

  const { data: purchases, isLoading } = useQuery({ queryKey: ["fabric-purchases"], queryFn: async () => (await api.get("/fabric/purchases")).data });
  const { data: stock } = useQuery({ queryKey: ["fabric-stock"], queryFn: async () => (await api.get("/fabric/stock")).data });

  const invalidate = () => { qc.invalidateQueries({ queryKey: ["fabric-purchases"] }); qc.invalidateQueries({ queryKey: ["fabric-stock"] }); qc.invalidateQueries({ queryKey: ["dashboard"] }); };
  const close = () => { setOpen(false); setEditing(null); setF(blankFab); };
  const save = useMutation({
    mutationFn: async (p) => editing ? (await api.put(`/fabric/purchases/${editing}`, p)).data : (await api.post("/fabric/purchases", p)).data,
    onSuccess: () => { invalidate(); toast.success(editing ? "Purchase updated" : "Purchase recorded"); close(); },
    onError: (e) => toast.error(e.response?.data?.detail || "Failed"),
  });
  const del = useMutation({
    mutationFn: async (id) => (await api.delete(`/fabric/purchases/${id}`)).data,
    onSuccess: () => { invalidate(); toast.success("Purchase deleted"); },
    onError: (e) => toast.error(e.response?.data?.detail || "Failed"),
  });
  const openEdit = (p) => { setEditing(p.id); setF({ purchase_date: (p.purchase_date || "").slice(0, 10), supplier: p.supplier || "", fabric_type: p.fabric_type, color: p.color || "", gsm: p.gsm || "", lot_number: p.lot_number || "", quantity: p.quantity, rate: p.rate }); setOpen(true); };

  const submit = () => {
    if (!f.fabric_type) return toast.error("Fabric type required");
    save.mutate({ ...f, quantity: Number(f.quantity || 0), rate: Number(f.rate || 0) });
  };

  const totalStock = (stock || []).reduce((a, s) => a + s.current_stock, 0);

  return (
    <div>
      <PageHeader title="Fabric Inventory" subtitle="Purchases & real-time stock (purchased − consumed)" action={<Btn data-testid="new-fabric-button" onClick={() => { setF(blankFab); setEditing(null); setOpen(true); }}><Plus className="h-4 w-4" /> Add Purchase</Btn>} />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
        <StatCard icon={Boxes} label="Current Stock (yds)" value={fmtNum(totalStock)} accent="sky" />
        <StatCard icon={Boxes} label="Fabric Types" value={fmtNum((stock || []).length)} accent="indigo" />
        <StatCard icon={Boxes} label="Total Purchases" value={fmtNum((purchases || []).length)} accent="emerald" />
      </div>

      <h2 className="font-display text-xl font-bold text-slate-900 mb-3">Live Stock</h2>
      <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto shadow-sm mb-8">
        {(stock || []).length === 0 ? <EmptyState icon={Boxes} title="No stock yet" subtitle="Add a purchase to build stock." /> : (
          <table className="w-full text-sm">
            <thead><tr className="bg-slate-50 text-left text-[11px] font-bold uppercase tracking-wider text-slate-500">
              {["Fabric", "Color", "Purchased", "Consumed", "Current Stock"].map((c) => <th key={c} className="py-3 px-4">{c}</th>)}
            </tr></thead>
            <tbody>
              {stock.map((s, i) => (
                <tr key={i} className="border-t border-slate-100 hover:bg-slate-50">
                  <td className="py-3 px-4 font-bold text-slate-900">{s.fabric_type}</td>
                  <td className="py-3 px-4 text-slate-600">{s.color || "—"}</td>
                  <td className="py-3 px-4 text-slate-600">{fmtNum(s.purchased)} yds</td>
                  <td className="py-3 px-4 text-slate-600">{fmtNum(s.consumed)} yds</td>
                  <td className="py-3 px-4"><Badge color={s.current_stock > 0 ? "emerald" : "rose"}>{fmtNum(s.current_stock)} yds</Badge></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <h2 className="font-display text-xl font-bold text-slate-900 mb-3">Purchase History</h2>
      {isLoading ? <Spinner /> : (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto shadow-sm">
          {(purchases || []).length === 0 ? <EmptyState icon={Boxes} title="No purchases" /> : (
            <table className="w-full text-sm">
              <thead><tr className="bg-slate-50 text-left text-[11px] font-bold uppercase tracking-wider text-slate-500">
                {["Date", "Supplier", "Fabric", "Color", "GSM", "Lot#", "Qty (yds)", "Rate", "Total", ""].map((c) => <th key={c} className="py-3 px-4">{c}</th>)}
              </tr></thead>
              <tbody>
                {purchases.map((p) => (
                  <tr key={p.id} className="border-t border-slate-100 hover:bg-slate-50">
                    <td className="py-3 px-4 text-slate-500">{fmtDate(p.purchase_date || p.created_at)}</td>
                    <td className="py-3 px-4 font-semibold text-slate-700">{p.supplier || "—"}</td>
                    <td className="py-3 px-4 font-bold text-slate-900">{p.fabric_type}</td>
                    <td className="py-3 px-4 text-slate-600">{p.color || "—"}</td>
                    <td className="py-3 px-4 text-slate-600">{p.gsm || "—"}</td>
                    <td className="py-3 px-4 text-slate-600">{p.lot_number || "—"}</td>
                    <td className="py-3 px-4 font-semibold text-slate-700">{fmtNum(p.quantity)}</td>
                    <td className="py-3 px-4 text-slate-600">Rs.{fmtNum(p.rate)}</td>
                    <td className="py-3 px-4 font-bold text-slate-900">{fmtPKR(p.total_cost)}</td>
                    <td className="py-3 px-4"><RowActions testId={`fabric-${p.id}`} onEdit={() => openEdit(p)} onDelete={() => window.confirm("Delete this purchase?") && del.mutate(p.id)} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      <Modal open={open} onClose={close} title={editing ? "Edit Fabric Purchase" : "Fabric Purchase"} wide
        footer={<><Btn variant="ghost" onClick={close}>Cancel</Btn><Btn data-testid="submit-fabric" onClick={submit}>Save</Btn></>}>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Purchase Date"><Input type="date" value={f.purchase_date} onChange={(e) => setF({ ...f, purchase_date: e.target.value })} /></Field>
          <Field label="Supplier"><Input value={f.supplier} onChange={(e) => setF({ ...f, supplier: e.target.value })} /></Field>
          <Field label="Fabric Type"><Input data-testid="fabric-type" value={f.fabric_type} onChange={(e) => setF({ ...f, fabric_type: e.target.value })} /></Field>
          <Field label="Color"><Input value={f.color} onChange={(e) => setF({ ...f, color: e.target.value })} /></Field>
          <Field label="GSM"><Input value={f.gsm} onChange={(e) => setF({ ...f, gsm: e.target.value })} /></Field>
          <Field label="Lot Number"><Input value={f.lot_number} onChange={(e) => setF({ ...f, lot_number: e.target.value })} /></Field>
          <Field label="Quantity (yds)"><Input type="number" value={f.quantity} onChange={(e) => setF({ ...f, quantity: e.target.value })} /></Field>
          <Field label="Rate (Rs./yd)"><Input type="number" step="0.01" value={f.rate} onChange={(e) => setF({ ...f, rate: e.target.value })} /></Field>
        </div>
        <div className="mt-4 bg-slate-50 border border-slate-200 rounded-lg px-4 py-3">
          <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Total Cost</p>
          <p className="font-display text-xl font-extrabold text-slate-900">{fmtPKR(Number(f.quantity || 0) * Number(f.rate || 0))}</p>
        </div>
      </Modal>
    </div>
  );
}
