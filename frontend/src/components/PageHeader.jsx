export default function PageHeader({ title, subtitle, action }) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 mb-6">
      <div>
        <h1 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tighter text-slate-900">{title}</h1>
        {subtitle && <p className="text-slate-500 font-medium mt-1">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}
