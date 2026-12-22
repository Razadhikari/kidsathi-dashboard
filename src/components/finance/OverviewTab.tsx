"use client";

import { useEffect, useState } from "react";
import { card, errorStyle, muted } from "@/components/ui";
import { api } from "@/lib/api";
import { errorText } from "@/lib/errors";
import { npr } from "@/lib/fees";
import { EXPENSE_COLOR, INCOME_COLOR, type MonthSummary } from "@/lib/finance";

type Props = { year: number; month: number; onOpen: (tab: "expenses" | "dues") => void };

export default function OverviewTab({ year, month, onOpen }: Props) {
  const [data, setData] = useState<MonthSummary | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let live = true;
    api<MonthSummary>(`/api/v1/finance/summary/?bs_year=${year}&bs_month=${month}`)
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
  }, [year, month]);

  if (error) return <p className={errorStyle}>{error}</p>;
  if (!data) return <p className={muted}>Loading…</p>;

  const net = Number(data.net);
  const collectedPct = Number(data.billed) > 0 ? Math.round((Number(data.billed_collected) / Number(data.billed)) * 100) : null;

  return (
    <div className="flex flex-col gap-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Tile title="Money in · आम्दानी" value={npr(data.income)} note={`${data.payments_count} fee payment(s)`} swatch={INCOME_COLOR} />
        <Tile title="Money out · खर्च" value={npr(data.expenses)} note={`${data.expenses_count} expense(s)`} swatch={EXPENSE_COLOR} />
        <Tile
          title={net >= 0 ? "Profit · नाफा" : "Loss · नोक्सान"}
          value={npr(Math.abs(net))}
          note={`${data.period} · ${data.period_ne}`}
          tone={net >= 0 ? "good" : "bad"}
        />
        <Tile
          title="Unpaid dues · बाँकी"
          value={npr(data.outstanding_dues)}
          note="All months, all children"
          action={Number(data.outstanding_dues) > 0 ? { text: "See who owes →", onClick: () => onOpen("dues") } : undefined}
        />
      </div>

      <div className={card}>
        <h2 className="text-lg font-bold">{data.period} bills</h2>
        {Number(data.billed) === 0 ? (
          <p className={muted}>No invoices for this month yet. Create them under Fees & invoices.</p>
        ) : (
          <>
            <p className={muted}>
              Billed {npr(data.billed)} · collected {npr(data.billed_collected)}
              {collectedPct !== null && ` (${collectedPct}%)`}
            </p>
            <div className="mt-3 h-3 rounded-full bg-[#F0EFEC] overflow-hidden" role="img" aria-label={`${collectedPct}% of this month's bills collected`}>
              <div className="h-full rounded-full" style={{ width: `${Math.min(collectedPct ?? 0, 100)}%`, background: INCOME_COLOR }} />
            </div>
          </>
        )}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Breakdown
          title="Money in by payment method"
          empty="No fee payments recorded this month."
          color={INCOME_COLOR}
          rows={data.income_by_method.map((r) => ({ key: r.method, name: r.label, amount: r.amount }))}
        />
        <Breakdown
          title="Money out by category"
          empty="No expenses recorded this month."
          color={EXPENSE_COLOR}
          rows={data.expenses_by_category.map((r) => ({ key: r.category, name: r.name, sub: r.name_ne, amount: r.amount }))}
          action={{ text: "Add expense →", onClick: () => onOpen("expenses") }}
        />
      </div>
    </div>
  );
}

function Tile(props: {
  title: string;
  value: string;
  note: string;
  swatch?: string;
  tone?: "good" | "bad";
  action?: { text: string; onClick: () => void };
}) {
  const toneStyle = props.tone === "good" ? "text-[#17432F]" : props.tone === "bad" ? "text-[#8A3B12]" : "";
  return (
    <div className={card}>
      <div className="flex items-center gap-2 text-sm font-semibold text-[#5B6170]">
        {props.swatch && <span className="w-3 h-3 rounded-sm" style={{ background: props.swatch }} aria-hidden="true" />}
        {props.tone === "good" && <span aria-hidden="true">▲</span>}
        {props.tone === "bad" && <span aria-hidden="true">▼</span>}
        {props.title}
      </div>
      <div className={`mt-1 text-2xl font-extrabold ${toneStyle}`}>{props.value}</div>
      <div className="text-sm text-[#5B6170]">{props.note}</div>
      {props.action && (
        <button onClick={props.action.onClick} className="mt-2 text-sm font-bold text-[#1F2A5C] hover:underline">
          {props.action.text}
        </button>
      )}
    </div>
  );
}

function Breakdown(props: {
  title: string;
  empty: string;
  color: string;
  rows: { key: string; name: string; sub?: string; amount: string }[];
  action?: { text: string; onClick: () => void };
}) {
  const max = Math.max(...props.rows.map((r) => Number(r.amount)), 1);
  return (
    <div className={card}>
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-lg font-bold">{props.title}</h2>
        {props.action && (
          <button onClick={props.action.onClick} className="text-sm font-bold text-[#1F2A5C] hover:underline">
            {props.action.text}
          </button>
        )}
      </div>
      {props.rows.length === 0 ? (
        <p className={`${muted} mt-2`}>{props.empty}</p>
      ) : (
        <ul className="mt-3 flex flex-col gap-3">
          {props.rows.map((r) => (
            <li key={r.key}>
              <div className="flex justify-between gap-2 text-sm">
                <span className="font-semibold">
                  {r.name} {r.sub && <span className="font-normal text-[#5B6170]">· {r.sub}</span>}
                </span>
                <span className="font-bold tabular-nums">{npr(r.amount)}</span>
              </div>
              <div className="mt-1 h-2 rounded-full bg-[#F0EFEC]">
                <div className="h-full rounded-full" style={{ width: `${(Number(r.amount) / max) * 100}%`, background: props.color }} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
