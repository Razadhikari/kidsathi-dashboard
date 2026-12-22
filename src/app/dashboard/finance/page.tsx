"use client";

import { useEffect, useState } from "react";
import DuesTab from "@/components/finance/DuesTab";
import ExpensesTab from "@/components/finance/ExpensesTab";
import OverviewTab from "@/components/finance/OverviewTab";
import YearTab from "@/components/finance/YearTab";
import { errorStyle, muted, smallInput } from "@/components/ui";
import { api } from "@/lib/api";
import { errorText } from "@/lib/errors";
import { BS_MONTHS, type Today } from "@/lib/fees";

type Tab = "overview" | "expenses" | "dues" | "year";

const TABS: { value: Tab; label: string }[] = [
  { value: "overview", label: "Overview" },
  { value: "expenses", label: "Expenses" },
  { value: "dues", label: "Dues" },
  { value: "year", label: "Year report" },
];

export default function FinancePage() {
  const [tab, setTab] = useState<Tab>("overview");
  const [today, setToday] = useState<Today | null>(null);
  const [year, setYear] = useState(0);
  const [month, setMonth] = useState(0);
  const [error, setError] = useState("");

  useEffect(() => {
    api<Today>("/api/v1/calendar/today/")
      .then((t) => {
        setToday(t);
        setYear(t.bs_year);
        setMonth(t.bs_month);
      })
      .catch((err) => setError(errorText(err)));
  }, []);

  const showMonth = tab === "overview" || tab === "expenses";

  return (
    <div className="flex flex-col gap-6 max-w-6xl">
      <div>
        <h1 className="text-3xl font-extrabold">Finance · आर्थिक</h1>
        <p className={muted}>
          Money in (fees received), money out (expenses), profit or loss and unpaid dues.
          {today && ` Today: ${today.bs} BS.`}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {TABS.map((t) => (
          <button key={t.value} onClick={() => setTab(t.value)}
            className={`h-10 px-4 rounded-lg font-bold ${tab === t.value ? "bg-[#1F2A5C] text-white" : "bg-white border border-[#E7E1D6]"}`}>
            {t.label}
          </button>
        ))}
        {showMonth && today && (
          <div className="flex gap-2 ml-auto">
            <select className={smallInput} aria-label="Month" value={month} onChange={(e) => setMonth(Number(e.target.value))}>
              {BS_MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
            </select>
            <select className={smallInput} aria-label="Year" value={year} onChange={(e) => setYear(Number(e.target.value))}>
              {[today.bs_year - 2, today.bs_year - 1, today.bs_year].map((y) => <option key={y} value={y}>{y}</option>)}
            </select>
          </div>
        )}
      </div>

      {error && <p className={errorStyle}>{error}</p>}

      {today && tab === "overview" && <OverviewTab year={year} month={month} onOpen={setTab} />}
      {today && tab === "expenses" && <ExpensesTab year={year} month={month} today={today} />}
      {today && tab === "dues" && <DuesTab />}
      {today && tab === "year" && <YearTab today={today} />}
    </div>
  );
}
