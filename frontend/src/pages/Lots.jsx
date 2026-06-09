import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import api from "../lib/api";
import PageHeader from "../components/PageHeader";
import LotTimeline from "../components/LotTimeline";
import { Spinner, EmptyState } from "../components/States";
import { Modal, Field, Input, Select, Btn, Badge, RowActions } from "../components/Kit";
import { fmtNum, fmtDate } from "../lib/format";
import { Plus, Layers } from "lucide-react";

const blank = { article_id: "", color: "", department: "", sizes: "", planned_quantity: "", status: "Active" };

export default function Lots() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(blank);

  const { data: lots, isLoading } = useQuery({ queryKey: ["lots"], queryFn: async () => (await api.get("/lots")).data });
  const { data: articles } = useQuery({ queryKey: ["articles"], queryFn: async () => (await api.get("/articles")).data });

  const close = () => { setOpen(false); setEditing(null); setForm(blank); };
  const save = useMutation({
    mutationFn: async (payload) => editing ? (await api.put(`/lots/${editing}`, payload)).data : (await api.post("/lots", payload)).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["lots"] });
      qc.invalidateQueries({ queryKey: ["dashboard"] });
      toast.success(editing ? "Lot updated" : "Lot created");
      close();
    },
    onError: (e) => toast.error(e.response?.data?.detail || "Failed to save lot"),
  });
  const del = useMutation({
    mutationFn: async (id) => (await api.delete(`/lots/${id}`)).data,
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["lots"] }); qc.invalidateQueries({ queryKey: ["dashboard"] }); toast.success("Lot deleted"); },
    onError: (e) => toast.error(e.response?.data?.detail || "Failed"),
  });
  const openEdit = (lot, e) => {
    e.preventDefault(); e.stopPropagation();
    setEditing(lot.id);
    setForm({ article_id: lot.article_id || "", color: lot.color || "", department: lot.department || "", sizes: (lot.sizes || []).join(", "), planned_quantity: lot.planned_quantity, status: lot.status || "Active" });
    setOpen(true);
  };
  const onDelete = (lot, e) => {
    e.preventDefault(); e.stopPropagation();
    if (window.confirm(`Delete ${lot.lot_number}? This removes the lot.`)) del.mutate(lot.id);
  };

  const submit = () => {
    const art = (articles || []).find((a) => a.id === form.article_id);
    save.mutate({
      article_id: form.article_id,
      article_number: art?.article_number || "",
      article_name: art?.name || "",
      department: form.department || art?.department || "",
      color: form.color,
      sizes: form.sizes ? form.sizes.split(",").map((s) => s.trim()).filter(Boolean) : art?.sizes || [],
      planned_quantity: Number(form.planned_quantity || 0),
      status: form.status,
    });
  };

  const statusColor = (s) => (s === "Active" ? "emerald" : s === "Completed" ? "indigo" : "amber");

  return (
    <div>
      <PageHeader
        title="Production Lots"
        subtitle="The heart of production — every run is tracked stage by stage"
        action={
          <Btn data-testid="new-lot-button" onClick={() => { setForm(blank); setEditing(null); setOpen(true); }}>
            <Plus className="h-4 w-4" /> New Lot
          </Btn>
        }
      />

      {isLoading ? (
        <Spinner />
      ) : (lots || []).length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200">
          <EmptyState
            icon={Layers}
            title="No lots yet"
            subtitle="Create a production lot to begin cutting, stitching and tracking."
            action={<Btn onClick={() => setOpen(true)}><Plus className="h-4 w-4" /> New Lot</Btn>}
          />
        </div>
      ) : (
        <div className="space-y-4">
          {lots.map((lot) => (
            <Link
              key={lot.id}
              to={`/lots/${lot.id}`}
              data-testid={`lot-card-${lot.lot_number}`}
              className="block bg-white rounded-2xl border border-slate-200 p-5 shadow-sm hover:shadow-md hover:border-indigo-200 transition-all"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 mb-5">
                <div className="flex items-center gap-3 flex-wrap">
                  <span className="font-display font-extrabold text-slate-900 text-lg">{lot.lot_number}</span>
                  <Badge color={statusColor(lot.status)}>{lot.status}</Badge>
                  <span className="text-sm font-semibold text-slate-600">{lot.article_name || "—"}</span>
                  {lot.color && <span className="text-xs font-bold text-slate-400">• {lot.color}</span>}
                  {lot.department && <span className="text-xs font-bold text-slate-400">• {lot.department}</span>}
                </div>
                <div className="text-right flex items-center gap-3">
                  <div>
                    <p className="text-xs font-bold text-slate-500">Planned {fmtNum(lot.planned_quantity)} pcs</p>
                    <p className="text-[11px] text-slate-400">{fmtDate(lot.created_at)}</p>
                  </div>
                  <RowActions testId={`lot-${lot.lot_number}`} onEdit={(e) => openEdit(lot, e)} onDelete={(e) => onDelete(lot, e)} />
                </div>
              </div>
              <LotTimeline tracking={lot.tracking} planned={lot.planned_quantity} />
            </Link>
          ))}
        </div>
      )}

      <Modal
        open={open}
        onClose={close}
        title={editing ? "Edit Production Lot" : "New Production Lot"}
        footer={
          <>
            <Btn variant="ghost" onClick={close}>Cancel</Btn>
            <Btn data-testid="submit-lot" onClick={submit} disabled={save.isPending}>{editing ? "Save Lot" : "Create Lot"}</Btn>
          </>
        }
      >
        <div className="space-y-4">
          <Field label="Article">
            <Select data-testid="lot-article" value={form.article_id} onChange={(e) => setForm({ ...form, article_id: e.target.value })}>
              <option value="">Select article</option>
              {(articles || []).map((a) => (
                <option key={a.id} value={a.id}>{a.article_number} — {a.name}</option>
              ))}
            </Select>
          </Field>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Color"><Input data-testid="lot-color" value={form.color} onChange={(e) => setForm({ ...form, color: e.target.value })} placeholder="e.g. Black" /></Field>
            <Field label="Department"><Input value={form.department} onChange={(e) => setForm({ ...form, department: e.target.value })} placeholder="e.g. Kurti & Coat" /></Field>
          </div>
          <Field label="Sizes (comma separated)"><Input value={form.sizes} onChange={(e) => setForm({ ...form, sizes: e.target.value })} placeholder="24-34, 16-24, 32-38" /></Field>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Planned Quantity"><Input data-testid="lot-planned" type="number" value={form.planned_quantity} onChange={(e) => setForm({ ...form, planned_quantity: e.target.value })} placeholder="500" /></Field>
            <Field label="Status">
              <Select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                <option>Active</option><option>On Hold</option><option>Completed</option>
              </Select>
            </Field>
          </div>
        </div>
      </Modal>
    </div>
  );
}
