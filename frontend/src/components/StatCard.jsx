export default function StatCard({ icon: Icon, label, value, accent = "indigo", sub, testId }) {
  const accents = {
    indigo: "bg-indigo-50 text-indigo-600",
    emerald: "bg-emerald-50 text-emerald-600",
    amber: "bg-amber-50 text-amber-600",
    rose: "bg-rose-50 text-rose-600",
    sky: "bg-sky-50 text-sky-600",
    violet: "bg-violet-50 text-violet-600",
  };
  return (
    <div
      data-testid={testId}
      className="bg-white rounded-2xl border border-slate-200 p-5 shadow-[0_2px_10px_-3px_rgba(0,0,0,0.05)] hover:shadow-lg hover:-translate-y-0.5 transition-all"
    >
      <div className="flex items-start justify-between">
        <div className={`h-11 w-11 rounded-xl flex items-center justify-center ${accents[accent]}`}>
          <Icon className="h-5 w-5" />
        </div>
      </div>
      <p className="mt-4 font-display text-3xl font-extrabold tracking-tight text-slate-900 tabular-nums">{value}</p>
      <p className="text-xs font-bold uppercase tracking-wider text-slate-400 mt-1">{label}</p>
      {sub && <p className="text-xs font-semibold text-slate-500 mt-1">{sub}</p>}
    </div>
  );
}
