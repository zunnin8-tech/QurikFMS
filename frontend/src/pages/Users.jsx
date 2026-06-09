import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import api from "../lib/api";
import PageHeader from "../components/PageHeader";
import { Spinner, EmptyState } from "../components/States";
import { Select, Badge } from "../components/Kit";
import { fmtDate } from "../lib/format";
import { ShieldCheck } from "lucide-react";

const ROLES = ["Admin", "Factory Manager", "Store Keeper", "Accountant", "Production Supervisor", "Worker"];

export default function Users() {
  const qc = useQueryClient();
  const { data, isLoading, error } = useQuery({ queryKey: ["users"], queryFn: async () => (await api.get("/users")).data });
  const update = useMutation({
    mutationFn: async ({ id, role }) => (await api.put(`/users/${id}/role`, { role })).data,
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["users"] }); toast.success("Role updated"); },
    onError: (e) => toast.error(e.response?.data?.detail || "Failed"),
  });

  if (isLoading) return <Spinner />;
  if (error) return <div className="bg-white rounded-2xl border border-slate-200"><EmptyState icon={ShieldCheck} title="Admins only" subtitle="You need the Admin role to manage users." /></div>;

  return (
    <div>
      <PageHeader title="Users & Roles" subtitle="Assign access levels to your team" />
      <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto shadow-sm">
        <table className="w-full text-sm">
          <thead><tr className="bg-slate-50 text-left text-[11px] font-bold uppercase tracking-wider text-slate-500">
            {["User", "Email", "Joined", "Role"].map((c) => <th key={c} className="py-3 px-4">{c}</th>)}
          </tr></thead>
          <tbody>
            {(data || []).map((u) => (
              <tr key={u.user_id} data-testid={`user-row-${u.user_id}`} className="border-t border-slate-100 hover:bg-slate-50">
                <td className="py-3 px-4">
                  <div className="flex items-center gap-3">
                    {u.picture ? <img src={u.picture} alt="" className="h-8 w-8 rounded-full" /> : <div className="h-8 w-8 rounded-full bg-indigo-500 flex items-center justify-center text-white font-bold text-xs">{u.name?.[0]}</div>}
                    <span className="font-bold text-slate-900">{u.name}</span>
                  </div>
                </td>
                <td className="py-3 px-4 text-slate-600">{u.email}</td>
                <td className="py-3 px-4 text-slate-500">{fmtDate(u.created_at)}</td>
                <td className="py-3 px-4">
                  <Select data-testid={`role-select-${u.user_id}`} value={u.role} onChange={(e) => update.mutate({ id: u.user_id, role: e.target.value })} className="!w-48">
                    {ROLES.map((r) => <option key={r}>{r}</option>)}
                  </Select>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
