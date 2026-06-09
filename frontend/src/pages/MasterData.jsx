import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import api from "../lib/api";
import PageHeader from "../components/PageHeader";
import { Spinner, EmptyState } from "../components/States";
import { Modal, Field, Input, Select, Btn, Badge } from "../components/Kit";
import { fmtPKR } from "../lib/format";
import { Plus, Trash2, Settings, Layers, Shirt, Building2 } from "lucide-react";

const TABS = [
  { key: "departments", label: "Departments", icon: Layers },
  { key: "articles", label: "Articles", icon: Shirt },
  { key: "vendors", label: "Vendors", icon: Building2 },
  { key: "vendor-categories", label: "Vendor Categories", icon: Settings },
];

export default function MasterData() {
  const [tab, setTab] = useState("departments");
  return (
    <div>
      <PageHeader title="Master Data" subtitle="Departments, articles, vendors & categories" />
      <div className="flex gap-2 flex-wrap mb-6">
        {TABS.map((t) => (
          <button key={t.key} data-testid={`tab-${t.key}`} onClick={() => setTab(t.key)}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-bold transition-all ${tab === t.key ? "bg-slate-900 text-white" : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"}`}>
            <t.icon className="h-4 w-4" /> {t.label}
          </button>
        ))}
      </div>
      {tab === "departments" && <SimpleList endpoint="departments" title="Department" />}
      {tab === "vendor-categories" && <SimpleList endpoint="vendor-categories" title="Vendor Category" />}
      {tab === "articles" && <Articles />}
      {tab === "vendors" && <Vendors />}
    </div>
  );
}

function SimpleList({ endpoint, title }) {
  const qc = useQueryClient();
  const [name, setName] = useState("");
  const { data, isLoading } = useQuery({ queryKey: [endpoint], queryFn: async () => (await api.get(`/${endpoint}`)).data });
  const create = useMutation({ mutationFn: async (p) => (await api.post(`/${endpoint}`, p)).data, onSuccess: () => { qc.invalidateQueries({ queryKey: [endpoint] }); toast.success("Added"); setName(""); }, onError: (e) => toast.error(e.response?.data?.detail || "Failed") });
  const del = useMutation({ mutationFn: async (id) => (await api.delete(`/${endpoint}/${id}`)).data, onSuccess: () => { qc.invalidateQueries({ queryKey: [endpoint] }); toast.success("Deleted"); } });

  if (isLoading) return <Spinner />;
  return (
    <div className="max-w-xl">
      <div className="flex gap-2 mb-4">
        <Input data-testid={`${endpoint}-input`} value={name} onChange={(e) => setName(e.target.value)} placeholder={`New ${title.toLowerCase()}`} />
        <Btn data-testid={`add-${endpoint}`} onClick={() => name ? create.mutate({ name, order: (data || []).length }) : toast.error("Name required")}><Plus className="h-4 w-4" /> Add</Btn>
      </div>
      <div className="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100 shadow-sm">
        {(data || []).length === 0 ? <EmptyState icon={Settings} title="Nothing yet" /> : data.map((d) => (
          <div key={d.id} className="flex items-center justify-between px-4 py-3">
            <span className="font-semibold text-slate-800">{d.name}</span>
            <button onClick={() => del.mutate(d.id)} className="text-slate-400 hover:text-rose-600"><Trash2 className="h-4 w-4" /></button>
          </div>
        ))}
      </div>
    </div>
  );
}

const artBlank = { article_number: "", name: "", department: "", category: "", sizes: "", piece_rate: "", fabric_type: "", description: "" };

function Articles() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [f, setF] = useState(artBlank);
  const { data, isLoading } = useQuery({ queryKey: ["articles"], queryFn: async () => (await api.get("/articles")).data });
  const { data: departments } = useQuery({ queryKey: ["departments"], queryFn: async () => (await api.get("/departments")).data });

  const create = useMutation({
    mutationFn: async (p) => (await api.post("/articles", p)).data,
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["articles"] }); toast.success("Article added"); setOpen(false); setF(artBlank); },
    onError: (e) => toast.error(e.response?.data?.detail || "Failed"),
  });
  const del = useMutation({ mutationFn: async (id) => (await api.delete(`/articles/${id}`)).data, onSuccess: () => { qc.invalidateQueries({ queryKey: ["articles"] }); toast.success("Deleted"); } });

  const submit = () => {
    if (!f.article_number || !f.name) return toast.error("Number & name required");
    create.mutate({ ...f, piece_rate: Number(f.piece_rate || 0), sizes: f.sizes ? f.sizes.split(",").map((s) => s.trim()).filter(Boolean) : [] });
  };

  if (isLoading) return <Spinner />;
  return (
    <div>
      <div className="flex justify-end mb-4"><Btn data-testid="new-article-button" onClick={() => setOpen(true)}><Plus className="h-4 w-4" /> Add Article</Btn></div>
      {(data || []).length === 0 ? <div className="bg-white rounded-2xl border border-slate-200"><EmptyState icon={Shirt} title="No articles" subtitle="Add articles like K101 Ladies Kurti." /></div> : (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto shadow-sm">
          <table className="w-full text-sm">
            <thead><tr className="bg-slate-50 text-left text-[11px] font-bold uppercase tracking-wider text-slate-500">
              {["Article#", "Name", "Department", "Category", "Sizes", "Piece Rate", ""].map((c) => <th key={c} className="py-3 px-4">{c}</th>)}
            </tr></thead>
            <tbody>
              {data.map((a) => (
                <tr key={a.id} className="border-t border-slate-100 hover:bg-slate-50">
                  <td className="py-3 px-4 font-bold text-indigo-600">{a.article_number}</td>
                  <td className="py-3 px-4 font-semibold text-slate-800">{a.name}</td>
                  <td className="py-3 px-4 text-slate-600">{a.department || "—"}</td>
                  <td className="py-3 px-4 text-slate-600">{a.category || "—"}</td>
                  <td className="py-3 px-4 text-slate-500">{(a.sizes || []).join(", ") || "—"}</td>
                  <td className="py-3 px-4 font-bold text-slate-900">{fmtPKR(a.piece_rate)}</td>
                  <td className="py-3 px-4"><button onClick={() => del.mutate(a.id)} className="text-slate-400 hover:text-rose-600"><Trash2 className="h-4 w-4" /></button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title="Add Article" wide
        footer={<><Btn variant="ghost" onClick={() => setOpen(false)}>Cancel</Btn><Btn data-testid="submit-article" onClick={submit}>Save</Btn></>}>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Article Number"><Input data-testid="article-number" value={f.article_number} onChange={(e) => setF({ ...f, article_number: e.target.value })} placeholder="K101" /></Field>
          <Field label="Article Name"><Input data-testid="article-name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="Ladies Kurti" /></Field>
          <Field label="Department"><Select value={f.department} onChange={(e) => setF({ ...f, department: e.target.value })}><option value="">Select</option>{(departments || []).map((d) => <option key={d.id}>{d.name}</option>)}</Select></Field>
          <Field label="Category"><Input value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })} /></Field>
          <Field label="Sizes (comma)"><Input value={f.sizes} onChange={(e) => setF({ ...f, sizes: e.target.value })} placeholder="24-34, 16-24" /></Field>
          <Field label="Piece Rate (Rs.)"><Input type="number" value={f.piece_rate} onChange={(e) => setF({ ...f, piece_rate: e.target.value })} /></Field>
          <Field label="Fabric Type"><Input value={f.fabric_type} onChange={(e) => setF({ ...f, fabric_type: e.target.value })} /></Field>
          <div className="col-span-2"><Field label="Description"><Input value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></Field></div>
        </div>
      </Modal>
    </div>
  );
}

const venBlank = { name: "", phone: "", cnic: "", category: "", address: "" };
function Vendors() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [f, setF] = useState(venBlank);
  const { data, isLoading } = useQuery({ queryKey: ["vendors"], queryFn: async () => (await api.get("/vendors")).data });
  const { data: cats } = useQuery({ queryKey: ["vendor-categories"], queryFn: async () => (await api.get("/vendor-categories")).data });
  const create = useMutation({ mutationFn: async (p) => (await api.post("/vendors", p)).data, onSuccess: () => { qc.invalidateQueries({ queryKey: ["vendors"] }); toast.success("Vendor added"); setOpen(false); setF(venBlank); }, onError: (e) => toast.error(e.response?.data?.detail || "Failed") });
  const del = useMutation({ mutationFn: async (id) => (await api.delete(`/vendors/${id}`)).data, onSuccess: () => { qc.invalidateQueries({ queryKey: ["vendors"] }); toast.success("Deleted"); } });

  if (isLoading) return <Spinner />;
  return (
    <div>
      <div className="flex justify-end mb-4"><Btn data-testid="new-vendor-button" onClick={() => setOpen(true)}><Plus className="h-4 w-4" /> Add Vendor</Btn></div>
      {(data || []).length === 0 ? <div className="bg-white rounded-2xl border border-slate-200"><EmptyState icon={Building2} title="No vendors" /></div> : (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto shadow-sm">
          <table className="w-full text-sm">
            <thead><tr className="bg-slate-50 text-left text-[11px] font-bold uppercase tracking-wider text-slate-500">
              {["Name", "Phone", "CNIC", "Category", ""].map((c) => <th key={c} className="py-3 px-4">{c}</th>)}
            </tr></thead>
            <tbody>
              {data.map((v) => (
                <tr key={v.id} className="border-t border-slate-100 hover:bg-slate-50">
                  <td className="py-3 px-4 font-bold text-slate-900">{v.name}</td>
                  <td className="py-3 px-4 text-slate-600">{v.phone || "—"}</td>
                  <td className="py-3 px-4 text-slate-600">{v.cnic || "—"}</td>
                  <td className="py-3 px-4"><Badge color="indigo">{v.category || "—"}</Badge></td>
                  <td className="py-3 px-4"><button onClick={() => del.mutate(v.id)} className="text-slate-400 hover:text-rose-600"><Trash2 className="h-4 w-4" /></button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Modal open={open} onClose={() => setOpen(false)} title="Add Vendor"
        footer={<><Btn variant="ghost" onClick={() => setOpen(false)}>Cancel</Btn><Btn data-testid="submit-vendor" onClick={() => f.name ? create.mutate(f) : toast.error("Name required")}>Save</Btn></>}>
        <div className="space-y-4">
          <Field label="Name"><Input data-testid="vendor-name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Phone"><Input value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></Field>
            <Field label="CNIC"><Input value={f.cnic} onChange={(e) => setF({ ...f, cnic: e.target.value })} /></Field>
          </div>
          <Field label="Category"><Select value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })}><option value="">Select</option>{(cats || []).map((c) => <option key={c.id}>{c.name}</option>)}<option>Fabric Supplier</option></Select></Field>
          <Field label="Address"><Input value={f.address} onChange={(e) => setF({ ...f, address: e.target.value })} /></Field>
        </div>
      </Modal>
    </div>
  );
}
