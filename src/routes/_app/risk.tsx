import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { PageTitle, fieldClass } from "@/components/bits";

export const Route = createFileRoute("/_app/risk")({ component: RiskPage });

function RiskPage() {
  const [balance, setBalance] = useState("");
  const [risk, setRisk] = useState("");
  const [stop, setStop] = useState("");
  const [pip, setPip] = useState("");

  const size = useMemo(() => {
    const cash = Number(balance);
    const pct = Number(risk);
    const stopPips = Number(stop);
    const pipValue = Number(pip);
    if (
      ![cash, pct, stopPips, pipValue].every((n) => Number.isFinite(n) && n > 0)
    )
      return null;
    const riskCash = cash * (pct / 100);
    const perUnit = stopPips * pipValue;
    if (pct > 100 || !Number.isFinite(riskCash / perUnit) || perUnit <= 0)
      return null;
    return { riskCash, units: riskCash / perUnit };
  }, [balance, risk, stop, pip]);

  return (
    <main className="rise px-5 pt-8">
      <PageTitle>Risk calculator</PageTitle>
      <p className="mt-2 text-sm text-muted">
        Enter your own balance and a risk percentage up to 100. Estimates
        exclude fees and slippage.
      </p>
      <div className="mt-5 space-y-2">
        <label className="block text-sm text-muted">
          Balance
          <input
            className={`${fieldClass} mt-1`}
            inputMode="decimal"
            value={balance}
            onChange={(e) => setBalance(e.target.value)}
          />
        </label>
        <label className="block text-sm text-muted">
          Risk %
          <input
            className={`${fieldClass} mt-1`}
            inputMode="decimal"
            value={risk}
            onChange={(e) => setRisk(e.target.value)}
          />
        </label>
        <label className="block text-sm text-muted">
          Stop distance (pips)
          <input
            className={`${fieldClass} mt-1`}
            inputMode="decimal"
            value={stop}
            onChange={(e) => setStop(e.target.value)}
          />
        </label>
        <label className="block text-sm text-muted">
          Value of 1 pip per unit
          <input
            className={`${fieldClass} mt-1`}
            inputMode="decimal"
            value={pip}
            onChange={(e) => setPip(e.target.value)}
          />
        </label>
      </div>
      <div className="mt-6 rounded-2xl bg-field p-4">
        {size ? (
          <>
            <p className="text-sm text-muted">Cash at risk</p>
            <p className="text-2xl font-semibold tabular-nums">
              {size.riskCash.toLocaleString("en-US", {
                maximumFractionDigits: 2,
              })}
            </p>
            <p className="mt-3 text-sm text-muted">Position units</p>
            <p className="text-2xl font-semibold tabular-nums">
              {size.units.toLocaleString("en-US", { maximumFractionDigits: 4 })}
            </p>
          </>
        ) : (
          <p className="text-sm text-muted">
            Enter positive numbers and a risk of 100% or less.
          </p>
        )}
      </div>
    </main>
  );
}
