import { useState } from "react";
import { useParams, Link } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import api from "../lib/api";
import LotTimeline from "../components/LotTimeline";
import { Spinner } from "../components/States";
import { Modal, Field, Input, Select, Btn, Badge, RowActions } from "../components/Kit";
import { fmtNum, fmtDate, todayStr } from "../lib/format";
import { ArrowLeft, Plus, Scissors, Brush, Sparkles, Wind, Truck } from "lucide-react";

function Section({ title, icon: Icon, onAdd, addLabel, children, testId }) {
  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm" data-testid={testId}>
      <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
        <div className="flex items-center gap-2.5">
          <Icon className="h-5 w-5 text-indigo-600" />
          <h3 className="font-display font-bold text-slate-900">{title}</h3>
        </div>
        {onAdd && (
          <Btn variant="ghost" onClick={onAdd} className="!py-2 !px-3 text-xs">
            <Plus className="h-3.5 w-3.5" /> {addLabel}
          </Btn>
        )}
      </div>
      <div className="p-5">{children}</div>
    </div>
  );
}

function Table({ cols, rows, render }) {
  if (!rows || rows.length === 0) return <p className="text-sm text-slate-400 font-medium py-2">No entries yet.</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left text-[11px] font-bold uppercase tracking-wider text-slate-400 border-b border-slate-100">
            {cols.map((c) => <th key={c} className="py-2 pr-4">{c}</th>)}
          </tr>
        </thead>
        <tbody>{rows.map(render)}</tbody>
      </table>
    </div>
  );
}

export default function LotDetail() {
  const { id } = useParams();
  const qc = useQueryClient();
  const [modal, setModal] = useState(null); // 'cutting' | 'embroidery' | 'stitching' | 'stage' | 'dispatch'

  const { data: lot, isLoading } = useQuery({ queryKey: ["lot", id], queryFn: async () => (await api.get(`/lots/${id}`)).data });
  const { data: workers } = useQuery({ queryKey: ["workers"], queryFn: async () => (await api.get("/workers")).data });

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["lot", id] });
    qc.invalidateQueries({ queryKey: ["lots"] });
    qc.invalidateQueries({ queryKey: ["dashboard"] });
  };

  const delEntry = async (endpoint, entryId, label) => {
    if (!window.confirm(`Delete this ${label} entry?`)) return;
    try {
      await api.delete(`/${endpoint}/${entryId}`);
      toast.success(`${label} deleted`);
      refresh();
    } catch (e) {
      toast.error(e.response?.data?.detail || "Failed");
    }
  };

  if (isLoading) return <Spinner />;
  if (!lot) return <p>Lot not found</p>;

  return (
    <div>
      <Link to="/lots" className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-500 hover:text-slate-900 mb-4">
        <ArrowLeft className="h-4 w-4" /> Back to lots
      </Link>

      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm mb-6">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="font-display text-3xl font-extrabold tracking-tight text-slate-900">{lot.lot_number}</h1>
            <Badge color={lot.status === "Active" ? "emerald" : "indigo"}>{lot.status}</Badge>
          </div>
          <div className="text-sm font-semibold text-slate-500">
            {lot.article_name} {lot.color && `• ${lot.color}`} {lot.department && `• ${lot.department}`} • Planned {fmtNum(lot.planned_quantity)} pcs
          </div>
        </div>
        <LotTimeline tracking={lot.tracking} planned={lot.planned_quantity} />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <Section title="Cutting" icon={Scissors} addLabel="Add Cutting" onAdd={() => setModal("cutting")} testId="section-cutting">
          <Table
            cols={["Master", "Pieces", "Fabric Used", "Date", ""]}
            rows={lot.cutting}
            render={(c) => (
              <tr key={c.id} className="border-b border-slate-50">
                <td className="py-2 pr-4 font-semibold text-slate-700">{c.cutting_master || "—"}</td>
                <td className="py-2 pr-4 font-bold text-slate-900">{fmtNum(c.total_pieces)}</td>
                <td className="py-2 pr-4 text-slate-600">{fmtNum(c.fabric_consumed)} yds</td>
                <td className="py-2 pr-4 text-slate-500">{fmtDate(c.date || c.created_at)}</td>
                <td className="py-2 pr-4"><RowActions onDelete={() => delEntry("cutting", c.id, "cutting")} /></td>
              </tr>
            )}
          />
        </Section>

        <Section title="Embroidery" icon={Brush} addLabel="Add Record" onAdd={() => setModal("embroidery")} testId="section-embroidery">
          <Table
            cols={["Vendor", "Sent", "Received", "Rejected", "Date", ""]}
            rows={lot.embroidery}
            render={(e) => (
              <tr key={e.id} className="border-b border-slate-50">
                <td className="py-2 pr-4 font-semibold text-slate-700">{e.vendor || "—"}</td>
                <td className="py-2 pr-4 text-slate-600">{fmtNum(e.sent_qty)}</td>
                <td className="py-2 pr-4 font-bold text-slate-900">{fmtNum(e.received_qty)}</td>
                <td className="py-2 pr-4 text-rose-600 font-semibold">{fmtNum(e.rejected_qty)}</td>
                <td className="py-2 pr-4 text-slate-500">{fmtDate(e.date || e.created_at)}</td>
                <td className="py-2 pr-4"><RowActions onDelete={() => delEntry("embroidery", e.id, "embroidery")} /></td>
              </tr>
            )}
          />
        </Section>

        <Section title="Stitching" icon={Sparkles} addLabel="Add Stitching" onAdd={() => setModal("stitching")} testId="section-stitching">
          <Table
            cols={["Worker", "Done", "Rejected", "Rate", "Earnings", ""]}
            rows={lot.stitching}
            render={(s) => (
              <tr key={s.id} className="border-b border-slate-50">
                <td className="py-2 pr-4 font-semibold text-slate-700">{s.worker_name || "—"}</td>
                <td className="py-2 pr-4 font-bold text-slate-900">{fmtNum(s.completed_qty)}</td>
                <td className="py-2 pr-4 text-rose-600 font-semibold">{fmtNum(s.rejected_qty)}</td>
                <td className="py-2 pr-4 text-slate-600">Rs.{fmtNum(s.piece_rate)}</td>
                <td className="py-2 pr-4 font-bold text-emerald-600">Rs.{fmtNum(s.earnings)}</td>
                <td className="py-2 pr-4"><RowActions onDelete={() => delEntry("stitching", s.id, "stitching")} /></td>
              </tr>
            )}
          />
        </Section>

        <Section title="Clipping & Packing" icon={Wind} addLabel="Add Stage" onAdd={() => setModal("stage")} testId="section-stage">
          <Table
            cols={["Stage", "Received", "Completed", "Rejected", "Date", ""]}
            rows={lot.stages}
            render={(s) => (
              <tr key={s.id} className="border-b border-slate-50">
                <td className="py-2 pr-4"><Badge color="sky">{s.stage}</Badge></td>
                <td className="py-2 pr-4 text-slate-600">{fmtNum(s.received_qty)}</td>
                <td className="py-2 pr-4 font-bold text-slate-900">{fmtNum(s.completed_qty)}</td>
                <td className="py-2 pr-4 text-rose-600 font-semibold">{fmtNum(s.rejected_qty)}</td>
                <td className="py-2 pr-4 text-slate-500">{fmtDate(s.date || s.created_at)}</td>
                <td className="py-2 pr-4"><RowActions onDelete={() => delEntry("stages", s.id, "stage")} /></td>
              </tr>
            )}
          />
        </Section>

        <Section title="Dispatch" icon={Truck} addLabel="Add Dispatch" onAdd={() => setModal("dispatch")} testId="section-dispatch">
          <Table
            cols={["Customer", "Qty", "Method", "Date", ""]}
            rows={lot.dispatch}
            render={(d) => (
              <tr key={d.id} className="border-b border-slate-50">
                <td className="py-2 pr-4 font-semibold text-slate-700">{d.customer || "—"}</td>
                <td className="py-2 pr-4 font-bold text-slate-900">{fmtNum(d.quantity)}</td>
                <td className="py-2 pr-4"><Badge>{d.method}</Badge></td>
                <td className="py-2 pr-4 text-slate-500">{fmtDate(d.date || d.created_at)}</td>
                <td className="py-2 pr-4"><RowActions onDelete={() => delEntry("dispatch", d.id, "dispatch")} /></td>
              </tr>
            )}
          />
        </Section>
      </div>

      {modal === "cutting" && <CuttingModal lot={lot} onClose={() => setModal(null)} onDone={refresh} />}
      {modal === "embroidery" && <EmbroideryModal lot={lot} onClose={() => setModal(null)} onDone={refresh} />}
      {modal === "stitching" && <StitchingModal lot={lot} workers={workers || []} onClose={() => setModal(null)} onDone={refresh} />}
      {modal === "stage" && <StageModal lot={lot} onClose={() => setModal(null)} onDone={refresh} />}
      {modal === "dispatch" && <DispatchModal lot={lot} onClose={() => setModal(null)} onDone={refresh} />}
    </div>
  );
}

function CuttingModal({ lot, onClose, onDone }) {
  const sizes = lot.sizes?.length ? lot.sizes : ["S", "M", "L"];
  const [f, setF] = useState({
    cutting_master: "", fabric_type: lot.fabric_type || "", color: lot.color || "",
    consumption_per_piece: "", date: todayStr(),
    sb: Object.fromEntries(sizes.map((s) => [s, ""])),
  });
  const save = async () => {
    try {
      await api.post("/cutting", {
        lot_id: lot.id, article_name: lot.article_name, fabric_type: f.fabric_type, color: f.color,
        cutting_master: f.cutting_master, date: f.date,
        consumption_per_piece: Number(f.consumption_per_piece || 0),
        size_breakdown: sizes.map((s) => ({ size: s, qty: Number(f.sb[s] || 0) })).filter((x) => x.qty > 0),
      });
      toast.success("Cutting added — fabric stock updated");
      onDone(); onClose();
    } catch (e) { toast.error(e.response?.data?.detail || "Failed"); }
  };
  return (
    <Modal open title="Add Cutting" onClose={onClose} wide
      footer={<><Btn variant="ghost" onClick={onClose}>Cancel</Btn><Btn data-testid="submit-cutting" onClick={save}>Save</Btn></>}>
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-4">
          <Field label="Cutting Master"><Input value={f.cutting_master} onChange={(e) => setF({ ...f, cutting_master: e.target.value })} /></Field>
          <Field label="Date"><Input type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field>
          <Field label="Fabric Type"><Input value={f.fabric_type} onChange={(e) => setF({ ...f, fabric_type: e.target.value })} /></Field>
          <Field label="Color"><Input value={f.color} onChange={(e) => setF({ ...f, color: e.target.value })} /></Field>
        </div>
        <Field label="Consumption per piece (yds)"><Input type="number" step="0.01" value={f.consumption_per_piece} onChange={(e) => setF({ ...f, consumption_per_piece: e.target.value })} placeholder="e.g. 1.5" /></Field>
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Size Breakdown</span>
          <div className="grid grid-cols-3 gap-3 mt-2">
            {sizes.map((s) => (
              <Field key={s} label={s}>
                <Input type="number" value={f.sb[s]} onChange={(e) => setF({ ...f, sb: { ...f.sb, [s]: e.target.value } })} placeholder="0" />
              </Field>
            ))}
          </div>
        </div>
      </div>
    </Modal>
  );
}

function EmbroideryModal({ lot, onClose, onDone }) {
  const [f, setF] = useState({ vendor: "", sent_qty: "", received_qty: "", rejected_qty: "", reason: "", date: todayStr() });
  const save = async () => {
    try {
      await api.post("/embroidery", { lot_id: lot.id, vendor: f.vendor, sent_qty: Number(f.sent_qty || 0), received_qty: Number(f.received_qty || 0), rejected_qty: Number(f.rejected_qty || 0), reason: f.reason, date: f.date });
      toast.success("Embroidery record saved");
      onDone(); onClose();
    } catch (e) { toast.error(e.response?.data?.detail || "Failed"); }
  };
  return (
    <Modal open title="Embroidery Record" onClose={onClose}
      footer={<><Btn variant="ghost" onClick={onClose}>Cancel</Btn><Btn data-testid="submit-embroidery" onClick={save}>Save</Btn></>}>
      <div className="space-y-4">
        <Field label="Vendor"><Input value={f.vendor} onChange={(e) => setF({ ...f, vendor: e.target.value })} /></Field>
        <div className="grid grid-cols-3 gap-4">
          <Field label="Sent Qty"><Input type="number" value={f.sent_qty} onChange={(e) => setF({ ...f, sent_qty: e.target.value })} /></Field>
          <Field label="Received Qty"><Input type="number" value={f.received_qty} onChange={(e) => setF({ ...f, received_qty: e.target.value })} /></Field>
          <Field label="Rejected Qty"><Input type="number" value={f.rejected_qty} onChange={(e) => setF({ ...f, rejected_qty: e.target.value })} /></Field>
        </div>
        <Field label="Reason (rejection)"><Input value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} /></Field>
        <Field label="Date"><Input type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field>
      </div>
    </Modal>
  );
}

function StitchingModal({ lot, workers, onClose, onDone }) {
  const [f, setF] = useState({ worker_id: "", assigned_qty: "", completed_qty: "", rejected_qty: "", missing_qty: "", piece_rate: "", date: todayStr() });
  const save = async () => {
    if (!f.worker_id) return toast.error("Select a worker");
    const w = workers.find((x) => x.id === f.worker_id);
    try {
      await api.post("/stitching", {
        lot_id: lot.id, worker_id: f.worker_id, worker_name: w?.name || "", article_name: lot.article_name,
        assigned_qty: Number(f.assigned_qty || 0), completed_qty: Number(f.completed_qty || 0),
        rejected_qty: Number(f.rejected_qty || 0), missing_qty: Number(f.missing_qty || 0),
        piece_rate: Number(f.piece_rate || 0), date: f.date,
      });
      toast.success("Stitching saved — earnings credited to worker ledger");
      onDone(); onClose();
    } catch (e) { toast.error(e.response?.data?.detail || "Failed"); }
  };
  const earnings = Number(f.completed_qty || 0) * Number(f.piece_rate || 0);
  return (
    <Modal open title="Stitching Production" onClose={onClose} wide
      footer={<><Btn variant="ghost" onClick={onClose}>Cancel</Btn><Btn data-testid="submit-stitching" onClick={save}>Save</Btn></>}>
      <div className="space-y-4">
        <Field label="Worker">
          <Select data-testid="stitching-worker" value={f.worker_id} onChange={(e) => setF({ ...f, worker_id: e.target.value })}>
            <option value="">Select worker</option>
            {workers.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
          </Select>
        </Field>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Assigned Qty"><Input type="number" value={f.assigned_qty} onChange={(e) => setF({ ...f, assigned_qty: e.target.value })} /></Field>
          <Field label="Completed Qty"><Input type="number" value={f.completed_qty} onChange={(e) => setF({ ...f, completed_qty: e.target.value })} /></Field>
          <Field label="Rejected Qty"><Input type="number" value={f.rejected_qty} onChange={(e) => setF({ ...f, rejected_qty: e.target.value })} /></Field>
          <Field label="Missing Qty"><Input type="number" value={f.missing_qty} onChange={(e) => setF({ ...f, missing_qty: e.target.value })} /></Field>
          <Field label="Piece Rate (Rs.)"><Input type="number" step="0.01" value={f.piece_rate} onChange={(e) => setF({ ...f, piece_rate: e.target.value })} /></Field>
          <Field label="Date"><Input type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field>
        </div>
        <div className="bg-emerald-50 border border-emerald-200 rounded-lg px-4 py-3">
          <p className="text-xs font-bold uppercase tracking-wider text-emerald-700">Auto Earnings</p>
          <p className="font-display text-xl font-extrabold text-emerald-700">Rs. {earnings.toLocaleString()}</p>
        </div>
      </div>
    </Modal>
  );
}

function StageModal({ lot, onClose, onDone }) {
  const [f, setF] = useState({ stage: "Clipping", received_qty: "", completed_qty: "", rejected_qty: "", date: todayStr() });
  const save = async () => {
    try {
      await api.post("/stages", { lot_id: lot.id, stage: f.stage, received_qty: Number(f.received_qty || 0), completed_qty: Number(f.completed_qty || 0), rejected_qty: Number(f.rejected_qty || 0), date: f.date });
      toast.success(`${f.stage} record saved`);
      onDone(); onClose();
    } catch (e) { toast.error(e.response?.data?.detail || "Failed"); }
  };
  return (
    <Modal open title="Clipping / Packing" onClose={onClose}
      footer={<><Btn variant="ghost" onClick={onClose}>Cancel</Btn><Btn data-testid="submit-stage" onClick={save}>Save</Btn></>}>
      <div className="space-y-4">
        <Field label="Stage">
          <Select value={f.stage} onChange={(e) => setF({ ...f, stage: e.target.value })}>
            <option>Clipping</option><option>Packing</option>
          </Select>
        </Field>
        <div className="grid grid-cols-3 gap-4">
          <Field label="Received"><Input type="number" value={f.received_qty} onChange={(e) => setF({ ...f, received_qty: e.target.value })} /></Field>
          <Field label="Completed"><Input type="number" value={f.completed_qty} onChange={(e) => setF({ ...f, completed_qty: e.target.value })} /></Field>
          <Field label="Rejected"><Input type="number" value={f.rejected_qty} onChange={(e) => setF({ ...f, rejected_qty: e.target.value })} /></Field>
        </div>
        <Field label="Date"><Input type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field>
      </div>
    </Modal>
  );
}

function DispatchModal({ lot, onClose, onDone }) {
  const [f, setF] = useState({ customer: "", quantity: "", method: "Courier", date: todayStr() });
  const save = async () => {
    try {
      await api.post("/dispatch", { lot_id: lot.id, customer: f.customer, article_name: lot.article_name, quantity: Number(f.quantity || 0), method: f.method, date: f.date });
      toast.success("Dispatch recorded");
      onDone(); onClose();
    } catch (e) { toast.error(e.response?.data?.detail || "Failed"); }
  };
  return (
    <Modal open title="Dispatch" onClose={onClose}
      footer={<><Btn variant="ghost" onClick={onClose}>Cancel</Btn><Btn data-testid="submit-dispatch" onClick={save}>Save</Btn></>}>
      <div className="space-y-4">
        <Field label="Customer"><Input value={f.customer} onChange={(e) => setF({ ...f, customer: e.target.value })} /></Field>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Quantity"><Input type="number" value={f.quantity} onChange={(e) => setF({ ...f, quantity: e.target.value })} /></Field>
          <Field label="Method">
            <Select value={f.method} onChange={(e) => setF({ ...f, method: e.target.value })}>
              <option>Courier</option><option>Cargo</option><option>By Hand</option><option>Transport</option>
            </Select>
          </Field>
        </div>
        <Field label="Date"><Input type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field>
      </div>
    </Modal>
  );
}
