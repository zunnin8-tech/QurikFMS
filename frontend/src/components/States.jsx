export function Spinner({ label = "Loading…" }) {
  return (
    <div className="flex flex-col items-center justify-center py-20 gap-3">
      <div className="h-9 w-9 rounded-full border-4 border-indigo-500 border-t-transparent animate-spin" />
      <p className="text-slate-400 font-medium text-sm">{label}</p>
    </div>
  );
}

export function EmptyState({ icon: Icon, title, subtitle, action }) {
  return (
    <div className="flex flex-col items-center justify-center py-16 text-center">
      {Icon && (
        <div className="h-14 w-14 rounded-2xl bg-slate-100 flex items-center justify-center mb-4">
          <Icon className="h-7 w-7 text-slate-400" />
        </div>
      )}
      <p className="font-display text-lg font-bold text-slate-900">{title}</p>
      {subtitle && <p className="text-slate-500 font-medium text-sm mt-1 max-w-sm">{subtitle}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
