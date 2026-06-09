import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import api from "../lib/api";
import PageHeader from "../components/PageHeader";
import { Spinner, EmptyState } from "../components/States";
import { Modal, Field, Input, Select, Btn, Badge, RowActions } from "../components/Kit";
import { fmtDate } from "../lib/format";
import { Plus, Users as UsersIcon, Search, Wallet } from "lucide-react";

const blank = { name: "", father_name: "", phone: "", cnic: "", address: "", department: "", designation: "", joining_date: "", active: true };

export default function Workers() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [f, setF] = useState(blank);
  const [search, setSearch] = useState("");

  const { data: workers, isLoading } = useQuery({ queryKey: ["workers", search], queryFn: async () => (await api.get("/workers", { params: search ? { search } : {} })).data });
  const { data: departments } = useQuery({ queryKey: ["departments"], queryFn: async () => (await api.get("/departments")).data });

  const mut = useMutation({
    mutationFn: async (p) => editing ? (await api.put(`/workers/${editing}`, p)).data : (await api.post("/workers", p)).data,
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["workers"] }); toast.success(editing ? "Worker updated" : "Worker added"); close(); },
    onError: (e) => toast.error(e.response?.data?.detail || "Failed"),
  });

  const close = () => { setOpen(false); setEditing(null); setF(blank); };
  const openEdit = (w) => { setEditing(w.id); setF({ ...blank, ...w }); setOpen(true); };

  const del = useMutation({
    mutationFn: async (id) => (await api.delete(`/workers/${id}`)).data,
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["workers"] }); qc.invalidateQueries({ queryKey: ["payroll"] }); toast.success("Worker deleted"); },
    onError: (e) => toast.error(e.response?.data?.detail || "Failed"),
  });

  return (
    <div>
      <PageHeader title="Worker Management" subtitle="Full worker records — search by name, phone or CNIC" action={<Btn data-testid="new-worker-button" onClick={() => { setF(blank); setEditing(null); setOpen(true); }}><Plus className="h-4 w-4" /> Add Worker</Btn>} />

      <div className="relative mb-4 max-w-md">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
        <Input data-testid="worker-search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name / phone / CNIC" className="pl-9" />
      </div>

      {isLoading ? <Spinner /> : (workers || []).length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200"><EmptyState icon={UsersIcon} title="No workers" subtitle="Add your workforce to start tracking production & payroll." /></div>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto shadow-sm">
          <table className="w-full text-sm">
            <thead><tr className="bg-slate-50 text-left text-[11px] font-bold uppercase tracking-wider text-slate-500">
              {["Name", "Phone", "CNIC", "Department", "Designation", "Joined", "Status", ""].map((c) => <th key={c} className="py-3 px-4">{c}</th>)}
            </tr></thead>
            <tbody>
              {workers.map((w) => (
                <tr key={w.id} data-testid={`worker-row-${w.id}`} className="border-t border-slate-100 hover:bg-slate-50">
                  <td className="py-3 px-4 font-bold text-slate-900">{w.name}</td>
                  <td className="py-3 px-4 text-slate-600">{w.phone || "—"}</td>
                  <td className="py-3 px-4 text-slate-600">{w.cnic || "—"}</td>
                  <td className="py-3 px-4 text-slate-600">{w.department || "—"}</td>
                  <td className="py-3 px-4 text-slate-600">{w.designation || "—"}</td>
                  <td className="py-3 px-4 text-slate-500">{w.joining_date ? fmtDate(w.joining_date) : "—"}</td>
                  <td className="py-3 px-4"><Badge color={w.active ? "emerald" : "slate"}>{w.active ? "Active" : "Inactive"}</Badge></td>
                  <td className="py-3 px-4">
                    <div className="flex items-center gap-1">
                      <Link to={`/payroll/${w.id}`} className="p-1.5 rounded-md text-indigo-600 hover:bg-indigo-50" title="Ledger"><Wallet className="h-4 w-4" /></Link>
                      <RowActions testId={`worker-${w.id}`} onEdit={() => openEdit(w)} onDelete={() => window.confirm(`Delete worker "${w.name}"? This cannot be undone.`) && del.mutate(w.id)} />
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal open={open} onClose={close} title={editing ? "Edit Worker" : "Add Worker"} wide
        footer={<><Btn variant="ghost" onClick={close}>Cancel</Btn><Btn data-testid="submit-worker" onClick={() => f.name ? mut.mutate(f) : toast.error("Name required")}>Save</Btn></>}>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Name"><Input data-testid="worker-name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
          <Field label="Father Name"><Input value={f.father_name} onChange={(e) => setF({ ...f, father_name: e.target.value })} /></Field>
          <Field label="Phone"><Input value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></Field>
          <Field label="CNIC"><Input value={f.cnic} onChange={(e) => setF({ ...f, cnic: e.target.value })} /></Field>
          <Field label="Department">
            <Select value={f.department} onChange={(e) => setF({ ...f, department: e.target.value })}>
              <option value="">Select</option>
              {(departments || []).map((d) => <option key={d.id}>{d.name}</option>)}
            </Select>
          </Field>
          <Field label="Designation"><Input value={f.designation} onChange={(e) => setF({ ...f, designation: e.target.value })} /></Field>
          <Field label="Joining Date"><Input type="date" value={f.joining_date} onChange={(e) => setF({ ...f, joining_date: e.target.value })} /></Field>
          <Field label="Status">
            <Select value={f.active ? "1" : "0"} onChange={(e) => setF({ ...f, active: e.target.value === "1" })}>
              <option value="1">Active</option><option value="0">Inactive</option>
            </Select>
          </Field>
          <div className="col-span-2"><Field label="Address"><Input value={f.address} onChange={(e) => setF({ ...f, address: e.target.value })} /></Field></div>
        </div>
      </Modal>
    </div>
  );
}
