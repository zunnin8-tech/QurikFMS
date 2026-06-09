import { Scissors, Sparkles, Shirt, Wind, PackageCheck, Truck, Brush } from "lucide-react";
import { fmtNum } from "../lib/format";

const STAGES = [
  { key: "Cutting", icon: Scissors },
  { key: "Embroidery", icon: Brush },
  { key: "Stitching", icon: Sparkles },
  { key: "Clipping", icon: Wind },
  { key: "Packing", icon: PackageCheck },
  { key: "Dispatched", icon: Truck },
];

export default function LotTimeline({ tracking = {}, planned = 0 }) {
  // Determine current stage = last stage with qty > 0
  let lastActive = -1;
  STAGES.forEach((s, i) => {
    if ((tracking[s.key] || 0) > 0) lastActive = i;
  });

  return (
    <div className="w-full overflow-x-auto">
      <div className="flex items-start min-w-[640px] sm:min-w-0">
        {STAGES.map((s, i) => {
          const qty = tracking[s.key] || 0;
          const prevQty = i === 0 ? planned : tracking[STAGES[i - 1].key] || 0;
          const loss = i > 0 && prevQty > 0 && qty > 0 ? prevQty - qty : 0;
          const done = i <= lastActive;
          const current = i === lastActive;
          const Icon = s.icon;
          return (
            <div key={s.key} className="flex-1 flex flex-col items-center relative" data-testid={`lot-stage-${s.key.toLowerCase()}`}>
              {/* connector */}
              {i > 0 && (
                <div
                  className={`absolute top-5 right-1/2 left-[-50%] h-1 rounded-full ${
                    done ? "bg-indigo-600" : "bg-slate-200"
                  }`}
                />
              )}
              <div
                className={`relative z-10 h-10 w-10 rounded-full flex items-center justify-center transition-all ${
                  done ? "bg-indigo-600 text-white" : "bg-slate-100 text-slate-400"
                } ${current ? "ring-4 ring-indigo-100" : ""}`}
              >
                <Icon className="h-[18px] w-[18px]" />
              </div>
              <p className={`mt-2 text-[11px] font-bold ${done ? "text-slate-900" : "text-slate-400"}`}>{s.key}</p>
              <p className={`text-sm font-extrabold tabular-nums ${done ? "text-indigo-600" : "text-slate-300"}`}>
                {fmtNum(qty)}
              </p>
              {loss > 0 && (
                <p className="text-[10px] font-bold text-rose-500">-{fmtNum(loss)} loss</p>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
