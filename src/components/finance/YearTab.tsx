"use client";

import { useEffect, useState } from "react";
import { card, errorStyle, muted, smallInput } from "@/components/ui";
import { api } from "@/lib/api";
import { errorText } from "@/lib/errors";
import { npr, type Today } from "@/lib/fees";
import { EXPENSE_COLOR, INCOME_COLOR, fiscalYearOf, type YearMonth, type YearReport } from "@/lib/finance";

const CHART_HEIGHT = 220;

/** Round the top of the axis up to a tidy number: 87,300 → 1,00,000. */
function niceMax(value: number) {
  if (value <= 0) return 1000;
  const step = 10 ** Math.floor(Math.log10(value));
  return Math.ceil(value / step) * step;
}

const short = (n: number) =>
  n >= 100000 ? `${(n / 100000).toLocaleString("en-IN", { maximumFractionDigits: 1 })} lakh` : n.toLocaleString("en-IN");

export default function YearTab({ today }: { today: Today }) {
  const current = fiscalYearOf(today.bs_year, today.bs_month);
  const [fy, setFy] = useState(current);
  const [data, setData] = useState<YearReport | null>(null);
  const [error, setError] = useState("");
  const [hover, setHover] = useState<number | null>(null);

  useEffect(() => {
    let live = true;
    api<YearReport>(`/api/v1/finance/year/?fiscal_year=${fy}`)
      .then((d) => {
        if (!live) return;
        setData(d);
        setError("");
      })
      .catch((err) => {
        if (live) setError(errorText(err));
      });
    return () => {
      live = false;
    };
  }, [fy]);

  const net = Number(data?.net ?? 0);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <label className="text-sm font-semibold flex items-center gap-2">
          Fiscal year · आर्थिक वर्ष
          <select className={smallInput} value={fy} onChange={(e) => setFy(Number(e.target.value))}>
            {[current, current - 1, current - 2].map((y) => (
              <option key={y} value={y}>{y}/{String(y + 1).slice(-2)}</option>
            ))}
          </select>
        </label>
        <span className={muted}>Shrawan → Asar</span>
      </div>

      {error && <p className={errorStyle}>{error}</p>}
      {!data ? (
        !error && <p className={muted}>Loading…</p>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            <Total title="Money in" value={data.income} swatch={INCOME_COLOR} />
            <Total title="Money out" value={data.expenses} swatch={EXPENSE_COLOR} />
            <div className={card}>
              <div className="text-sm font-semibold text-[#5B6170]">
                {net >= 0 ? "▲ Profit" : "▼ Loss"} {data.label}
              </div>
              <div className={`text-2xl font-extrabold ${net >= 0 ? "text-[#17432F]" : "text-[#8A3B12]"}`}>{npr(Math.abs(net))}</div>
            </div>
          </div>

          <Chart months={data.months} hover={hover} setHover={setHover} />

          <div className={`${card} p-0 overflow-x-auto`}>
            <table className="w-full text-sm">
              <caption className="sr-only">Money in and out per month, fiscal year {data.label}</caption>
              <thead className="text-left text-[#5B6170] border-b border-[#E7E1D6]">
                <tr>
                  <th className="p-3">Month</th>
                  <th className="p-3 text-right">Money in</th>
                  <th className="p-3 text-right">Money out</th>
                  <th className="p-3 text-right">Profit / loss</th>
                </tr>
              </thead>
              <tbody>
                {data.months.map((m) => {
                  const n = Number(m.net);
                  return (
                    <tr key={m.period} className="border-b border-[#F0EBE2] last:border-0">
                      <td className="p-3">{m.period} <span className="text-[#5B6170]">· {m.month_name_ne}</span></td>
                      <td className="p-3 text-right tabular-nums">{npr(m.income)}</td>
                      <td className="p-3 text-right tabular-nums">{npr(m.expenses)}</td>
                      <td className={`p-3 text-right tabular-nums font-semibold ${n < 0 ? "text-[#8A3B12]" : ""}`}>
                        {n < 0 ? "−" : ""}{npr(Math.abs(n))}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}

function Total({ title, value, swatch }: { title: string; value: string; swatch: string }) {
  return (
    <div className={card}>
      <div className="flex items-center gap-2 text-sm font-semibold text-[#5B6170]">
        <span className="w-3 h-3 rounded-sm" style={{ background: swatch }} aria-hidden="true" />
        {title}
      </div>
      <div className="text-2xl font-extrabold">{npr(value)}</div>
    </div>
  );
}

/** Grouped bars: money in (blue) and money out (orange) per month, one shared axis. */
function Chart({ months, hover, setHover }: { months: YearMonth[]; hover: number | null; setHover: (i: number | null) => void }) {
  const top = niceMax(Math.max(...months.flatMap((m) => [Number(m.income), Number(m.expenses)])));
  const ticks = [top, top / 2, 0];
  const h = (v: string) => Math.max((Number(v) / top) * CHART_HEIGHT, Number(v) > 0 ? 2 : 0);

  return (
    <div className={card}>
      <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
        <h2 className="text-lg font-bold">Money in vs money out</h2>
        <div className="flex gap-4 text-sm" aria-hidden="true">
          <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-sm" style={{ background: INCOME_COLOR }} />Money in</span>
          <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-sm" style={{ background: EXPENSE_COLOR }} />Money out</span>
        </div>
      </div>
      <div className="flex gap-2" role="img" aria-label="Bar chart of money in and money out per month. The same numbers are in the table below.">
        {/* y axis */}
        <div className="relative w-16 shrink-0 text-xs text-[#5B6170]" style={{ height: CHART_HEIGHT }}>
          {ticks.map((t) => (
            <span key={t} className="absolute right-1 -translate-y-1/2 tabular-nums" style={{ top: CHART_HEIGHT - (t / top) * CHART_HEIGHT }}>
              {short(t)}
            </span>
          ))}
        </div>
        <div className="flex-1 min-w-0 overflow-x-auto">
          <div className="relative min-w-[560px]">
            {ticks.map((t) => (
              <div key={t} className="absolute left-0 right-0 border-t border-[#EFEAE1]" style={{ top: CHART_HEIGHT - (t / top) * CHART_HEIGHT }} />
            ))}
            <div className="relative flex items-end" style={{ height: CHART_HEIGHT }}>
              {months.map((m, i) => (
                <div
                  key={m.period}
                  className={`relative flex-1 h-full flex items-end justify-center gap-[2px] rounded-t-md ${hover === i ? "bg-[#F6F2EA]" : ""}`}
                  onMouseEnter={() => setHover(i)}
                  onMouseLeave={() => setHover(null)}
                  onFocus={() => setHover(i)}
                  onBlur={() => setHover(null)}
                  tabIndex={0}
                  aria-label={`${m.period}: money in ${npr(m.income)}, money out ${npr(m.expenses)}`}
                >
                  <div className="w-[38%] max-w-5 rounded-t" style={{ height: h(m.income), background: INCOME_COLOR }} />
                  <div className="w-[38%] max-w-5 rounded-t" style={{ height: h(m.expenses), background: EXPENSE_COLOR }} />
                  {hover === i && (
                    <div className={`absolute z-10 top-1 w-48 rounded-xl bg-white border border-[#E7E1D6] shadow-lg p-3 text-sm pointer-events-none ${i < 2 ? "left-0" : i > 9 ? "right-0" : "left-1/2 -translate-x-1/2"}`}>
                      <div className="font-bold mb-1">{m.period}</div>
                      <Row color={INCOME_COLOR} name="Money in" value={npr(m.income)} />
                      <Row color={EXPENSE_COLOR} name="Money out" value={npr(m.expenses)} />
                      <div className="mt-1 pt-1 border-t border-[#F0EBE2] flex justify-between">
                        <span>{Number(m.net) < 0 ? "Loss" : "Profit"}</span>
                        <span className="font-bold tabular-nums">{npr(Math.abs(Number(m.net)))}</span>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
            <div className="flex border-t border-[#C9C2B4]">
              {months.map((m) => (
                <div key={m.period} className="flex-1 text-center text-xs text-[#5B6170] pt-1">{m.month_name.slice(0, 3)}</div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function Row({ color, name, value }: { color: string; name: string; value: string }) {
  return (
    <div className="flex justify-between gap-2">
      <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm" style={{ background: color }} />{name}</span>
      <span className="tabular-nums">{value}</span>
    </div>
  );
}
