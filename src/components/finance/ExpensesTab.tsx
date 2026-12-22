"use client";

import { type FormEvent, useCallback, useEffect, useState } from "react";
import Modal from "@/components/Modal";
import NepaliInput from "@/components/NepaliInput";
import { card, errorStyle, input, label, muted, primaryButton, secondaryButton } from "@/components/ui";
import { api, type Paged } from "@/lib/api";
import { errorText } from "@/lib/errors";
import { BS_MONTHS, METHODS, npr, type Today } from "@/lib/fees";
import type { Expense, ExpenseCategory } from "@/lib/finance";

const smallButton = "h-9 px-3 rounded-lg font-bold text-sm";

type Props = { year: number; month: number; today: Today };

export default function ExpensesTab({ year, month, today }: Props) {
  const [expenses, setExpenses] = useState<Expense[] | null>(null);
  const [categories, setCategories] = useState<ExpenseCategory[]>([]);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<Expense | "new" | null>(null);
  const [managing, setManaging] = useState(false);

  const load = useCallback(async () => {
    const q = new URLSearchParams({ bs_year: String(year), bs_month: String(month), page_size: "500" });
    const [list, cats] = await Promise.all([
      api<Paged<Expense>>(`/api/v1/expenses/?${q}`),
      api<ExpenseCategory[]>("/api/v1/expense-categories/"),
    ]);
    setExpenses(list.results);
    setCategories(cats);
    setError("");
  }, [year, month]);

  useEffect(() => {
    load().catch((err) => setError(errorText(err)));
  }, [load]);

  async function remove(e: Expense) {
    if (!window.confirm(`Delete this expense of ${npr(e.amount)} (${e.category_name})?`)) return;
    try {
      await api(`/api/v1/expenses/${e.id}/`, { method: "DELETE" });
      await load();
    } catch (err) {
      setError(errorText(err));
    }
  }

  const total = (expenses ?? []).reduce((sum, e) => sum + Number(e.amount), 0);
  const period = `${BS_MONTHS[month - 1]} ${year}`;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <button className={primaryButton} onClick={() => setEditing("new")}>+ Add expense</button>
        <button className={secondaryButton} onClick={() => setManaging(true)}>Categories</button>
        {expenses && (
          <p className={`${muted} ml-auto`}>
            {period}: <strong className="text-[#1F2A5C]">{npr(total)}</strong> in {expenses.length} expense(s)
          </p>
        )}
      </div>

      {error && <p className={errorStyle}>{error}</p>}

      {!expenses ? (
        <p className={muted}>Loading…</p>
      ) : expenses.length === 0 ? (
        <div className={card}>
          <p className={muted}>No expenses recorded for {period}. Add rent, salaries, bills or materials with “+ Add expense”.</p>
        </div>
      ) : (
        <div className={`${card} p-0 overflow-x-auto`}>
          <table className="w-full text-sm">
            <thead className="text-left text-[#5B6170] border-b border-[#E7E1D6]">
              <tr>
                <th className="p-3">Date (BS)</th>
                <th className="p-3">Category</th>
                <th className="p-3">Paid to / note</th>
                <th className="p-3">Method</th>
                <th className="p-3 text-right">Amount</th>
                <th className="p-3" />
              </tr>
            </thead>
            <tbody>
              {expenses.map((e) => (
                <tr key={e.id} className="border-b border-[#F0EBE2] last:border-0 align-top">
                  <td className="p-3 whitespace-nowrap tabular-nums">{e.spent_on_bs_display ?? e.spent_on}</td>
                  <td className="p-3">
                    <div className="font-semibold">{e.category_name}</div>
                    {e.category_name_ne && <div className="text-[#5B6170]">{e.category_name_ne}</div>}
                  </td>
                  <td className="p-3">
                    <div>{e.paid_to || "—"}</div>
                    {e.description && <div className="text-[#5B6170]">{e.description}</div>}
                    {e.reference && <div className="text-[#5B6170]">Ref: {e.reference}</div>}
                  </td>
                  <td className="p-3 whitespace-nowrap">{e.method_label}</td>
                  <td className="p-3 text-right font-bold tabular-nums whitespace-nowrap">{npr(e.amount)}</td>
                  <td className="p-3 whitespace-nowrap text-right">
                    <button className={`${smallButton} bg-[#F3ECDF] mr-1`} onClick={() => setEditing(e)}>Edit</button>
                    <button className={`${smallButton} text-[#B4233C]`} onClick={() => remove(e)}>Delete</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {editing && (
        <ExpenseForm
          expense={editing === "new" ? null : editing}
          categories={categories}
          todayBs={today.bs}
          onClose={() => setEditing(null)}
          onSaved={async () => {
            setEditing(null);
            await load();
          }}
        />
      )}
      {managing && (
        <CategoriesDialog
          categories={categories}
          onClose={() => setManaging(false)}
          onChanged={() => load().catch((err) => setError(errorText(err)))}
        />
      )}
    </div>
  );
}

function ExpenseForm(props: {
  expense: Expense | null;
  categories: ExpenseCategory[];
  todayBs: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const e = props.expense;
  const choices = props.categories.filter((c) => c.is_active || c.id === e?.category);
  const [form, setForm] = useState({
    category: e?.category ?? "",
    amount: e?.amount ?? "",
    spent_on_bs: e?.spent_on_bs_display ?? props.todayBs,
    method: e?.method ?? "cash",
    paid_to: e?.paid_to ?? "",
    description: e?.description ?? "",
    reference: e?.reference ?? "",
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const set = (k: keyof typeof form, v: string) => setForm((f) => ({ ...f, [k]: v }));

  async function submit(ev: FormEvent) {
    ev.preventDefault();
    if (!form.category || !form.amount) {
      setError("Choose a category and enter the amount.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      await api(e ? `/api/v1/expenses/${e.id}/` : "/api/v1/expenses/", { method: e ? "PATCH" : "POST", json: form });
      props.onSaved();
    } catch (err) {
      setError(errorText(err));
      setSaving(false);
    }
  }

  return (
    <Modal title={e ? "Edit expense" : "Add expense · खर्च थप्नुहोस्"} onClose={props.onClose}>
      <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        <label className={label}>
          Category · शीर्षक
          <select className={input} value={form.category} onChange={(x) => set("category", x.target.value)}>
            <option value="">Choose…</option>
            {choices.map((c) => (
              <option key={c.id} value={c.id}>{c.name}{c.name_ne ? ` · ${c.name_ne}` : ""}</option>
            ))}
          </select>
        </label>
        <label className={label}>
          Amount (NPR) · रकम
          <input className={input} type="number" inputMode="decimal" min="0.01" step="0.01" value={form.amount}
            onChange={(x) => set("amount", x.target.value)} />
        </label>
        <label className={label}>
          Date (BS) · मिति
          <input className={input} value={form.spent_on_bs} placeholder="2083-09-07"
            onChange={(x) => set("spent_on_bs", x.target.value)} />
          <span className="text-xs font-normal text-[#5B6170]">Nepali date, YYYY-MM-DD. Today is {props.todayBs}.</span>
        </label>
        <label className={label}>
          Paid by · भुक्तानी माध्यम
          <select className={input} value={form.method} onChange={(x) => set("method", x.target.value)}>
            {METHODS.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
          </select>
        </label>
        <label className={label}>
          Paid to · कसलाई
          <input className={input} value={form.paid_to} maxLength={150} placeholder="e.g. landlord, shop, staff name"
            onChange={(x) => set("paid_to", x.target.value)} />
        </label>
        <label className={label}>
          Bill / reference no.
          <input className={input} value={form.reference} maxLength={100} onChange={(x) => set("reference", x.target.value)} />
        </label>
        <label className={`${label} sm:col-span-2`}>
          Note · विवरण
          <input className={input} value={form.description} maxLength={255} placeholder="e.g. Poush rent, art paper and crayons"
            onChange={(x) => set("description", x.target.value)} />
        </label>
        {error && <p className={`${errorStyle} sm:col-span-2`}>{error}</p>}
        <div className="flex gap-2 sm:col-span-2">
          <button className={primaryButton} disabled={saving}>{saving ? "Saving…" : "Save"}</button>
          <button type="button" className={secondaryButton} onClick={props.onClose}>Cancel</button>
        </div>
      </form>
    </Modal>
  );
}

function CategoriesDialog(props: { categories: ExpenseCategory[]; onClose: () => void; onChanged: () => void }) {
  const [name, setName] = useState("");
  const [nameNe, setNameNe] = useState("");
  const [error, setError] = useState("");

  async function add(ev: FormEvent) {
    ev.preventDefault();
    if (!name.trim()) return;
    setError("");
    try {
      await api("/api/v1/expense-categories/", { method: "POST", json: { name, name_ne: nameNe } });
      setName("");
      setNameNe("");
      props.onChanged();
    } catch (err) {
      setError(errorText(err));
    }
  }

  async function toggle(c: ExpenseCategory) {
    setError("");
    try {
      await api(`/api/v1/expense-categories/${c.id}/`, { method: "PATCH", json: { is_active: !c.is_active } });
      props.onChanged();
    } catch (err) {
      setError(errorText(err));
    }
  }

  async function remove(c: ExpenseCategory) {
    if (!window.confirm(`Delete the category “${c.name}”?`)) return;
    setError("");
    try {
      await api(`/api/v1/expense-categories/${c.id}/`, { method: "DELETE" });
      props.onChanged();
    } catch (err) {
      setError(errorText(err));
    }
  }

  return (
    <Modal title="Expense categories" onClose={props.onClose}>
      <div className="flex flex-col gap-5">
        <form onSubmit={add} className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] items-start">
          <label className={label}>
            New category
            <input className={input} value={name} maxLength={80} placeholder="e.g. Uniforms" onChange={(e) => setName(e.target.value)} />
          </label>
          <div className={label}>
            In Nepali
            <NepaliInput value={nameNe} onChange={setNameNe} fromEnglish={name} placeholder="जस्तै पोशाक" />
          </div>
          <button className={`${primaryButton} sm:mt-6`}>Add</button>
        </form>
        {error && <p className={errorStyle}>{error}</p>}
        <ul className="flex flex-col divide-y divide-[#F0EBE2]">
          {props.categories.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center gap-2 py-2">
              <span className={`font-semibold ${c.is_active ? "" : "text-[#8F97A8] line-through"}`}>{c.name}</span>
              {c.name_ne && <span className="text-[#5B6170]">· {c.name_ne}</span>}
              <span className="ml-auto flex gap-1">
                <button className={`${smallButton} bg-[#F3ECDF]`} onClick={() => toggle(c)}>
                  {c.is_active ? "Turn off" : "Turn on"}
                </button>
                <button className={`${smallButton} text-[#B4233C]`} onClick={() => remove(c)}>Delete</button>
              </span>
            </li>
          ))}
        </ul>
        <p className={muted}>Categories that already have expenses can’t be deleted. Turn them off to hide them from the form.</p>
        <div><button className={secondaryButton} onClick={props.onClose}>Done</button></div>
      </div>
    </Modal>
  );
}
