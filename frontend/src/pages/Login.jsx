import { Scissors } from "lucide-react";

// REMINDER: DO NOT HARDCODE THE URL, OR ADD ANY FALLBACKS OR REDIRECT URLS, THIS BREAKS THE AUTH
export default function Login() {
  const handleLogin = () => {
    const redirectUrl = window.location.origin + "/dashboard";
    window.location.href = `https://auth.emergentagent.com/?redirect=${encodeURIComponent(redirectUrl)}`;
  };

  return (
    <div className="min-h-screen relative flex items-center justify-center p-4">
      <div
        className="absolute inset-0 bg-cover bg-center"
        style={{
          backgroundImage:
            "url(https://images.unsplash.com/photo-1770196009760-bead9eb10514?crop=entropy&cs=srgb&fm=jpg&q=85&w=1920)",
        }}
      />
      <div className="absolute inset-0 bg-slate-950/70 backdrop-blur-[2px]" />

      <div className="relative w-full max-w-md animate-fade-in-up">
        <div className="bg-white/95 backdrop-blur-xl rounded-3xl shadow-2xl border border-white/20 p-8 sm:p-10">
          <div className="flex items-center gap-3 mb-8">
            <div className="h-12 w-12 rounded-2xl bg-indigo-600 flex items-center justify-center shadow-lg shadow-indigo-600/30">
              <Scissors className="h-6 w-6 text-white" />
            </div>
            <div>
              <h1 className="font-display text-2xl font-extrabold tracking-tight text-slate-900">Quirk Apparel</h1>
              <p className="text-xs font-bold uppercase tracking-[0.2em] text-indigo-600">Factory ERP</p>
            </div>
          </div>

          <h2 className="font-display text-3xl font-extrabold tracking-tighter text-slate-900 mb-2">
            Run your factory floor.
          </h2>
          <p className="text-slate-500 font-medium mb-8">
            Production lots, fabric inventory, piece-rate payroll and real-time lot tracking — all in one place.
          </p>

          <button
            data-testid="google-login-button"
            onClick={handleLogin}
            className="w-full flex items-center justify-center gap-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold py-3.5 transition-all hover:shadow-lg active:scale-[0.99]"
          >
            <img src="https://www.gstatic.com/firebasejs/ui/2.0.0/images/auth/google.svg" alt="" className="h-5 w-5 bg-white rounded-full p-0.5" />
            Continue with Google
          </button>

          <p className="text-xs text-slate-400 mt-6 text-center font-medium">
            The first account to sign in becomes the Admin (Owner).
          </p>
        </div>

        <div className="grid grid-cols-3 gap-3 mt-4">
          {["Lot Tracking", "Piece-Rate Payroll", "Live Inventory"].map((t) => (
            <div key={t} className="bg-white/10 backdrop-blur-md border border-white/15 rounded-xl px-3 py-3 text-center">
              <p className="text-[11px] font-bold text-white/90">{t}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
