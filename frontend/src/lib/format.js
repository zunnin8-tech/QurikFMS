export const fmtPKR = (n) => {
  const num = Number(n || 0);
  return "Rs. " + num.toLocaleString("en-PK", { maximumFractionDigits: 0 });
};

export const fmtNum = (n) => Number(n || 0).toLocaleString("en-PK", { maximumFractionDigits: 1 });

export const fmtDate = (d) => {
  if (!d) return "—";
  try {
    return new Date(d).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
  } catch {
    return d;
  }
};

export const todayStr = () => new Date().toISOString().slice(0, 10);
