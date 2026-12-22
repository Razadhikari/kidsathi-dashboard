"use client";

import { Fragment, useCallback, useEffect, useState } from "react";
import { card, errorStyle, muted, primaryButton } from "@/components/ui";
import { api } from "@/lib/api";
import { errorText } from "@/lib/errors";
import { npr } from "@/lib/fees";
import { type Dues, type ReminderResult, SKIP_REASON } from "@/lib/finance";

export default function DuesTab() {
  const [dues, setDues] = useState<Dues | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [open, setOpen] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    setDues(await api<Dues>("/api/v1/finance/dues/"));
  }, []);

  useEffect(() => {
    load().catch((err) => setError(errorText(err)));
  }, [load]);

  const children = dues?.children ?? [];
  const allPicked = children.length > 0 && children.every((c) => picked.has(c.child));

  function toggle(id: string) {
    setPicked((p) => {
      const next = new Set(p);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function remind(ids: string[]) {
    if (ids.length === 0) return;
    if (!window.confirm(`Send a fee reminder SMS to the parents of ${ids.length} child(ren)?`)) return;
    setSending(true);
    setError("");
    setNotice("");
    try {
      const r = await api<ReminderResult>("/api/v1/finance/dues/remind/", { method: "POST", json: { children: ids } });
      const skipped = r.skipped.map((s) => `${s.child_name} (${SKIP_REASON[s.reason]})`).join(", ");
      setNotice(`Sent ${r.sent} reminder(s).` + (skipped ? ` Not sent: ${skipped}.` : ""));
      setPicked(new Set());
    } catch (err) {
      setError(errorText(err));
    } finally {
      setSending(false);
    }
  }

  if (!dues) return error ? <p className={errorStyle}>{error}</p> : <p className={muted}>Loading…</p>;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className={card}>
          <div className="text-sm font-semibold text-[#5B6170]">Total unpaid · जम्मा बाँकी</div>
          <div className="text-2xl font-extrabold">{npr(dues.total_due)}</div>
          <div className="text-sm text-[#5B6170]">{children.length} child(ren)</div>
        </div>
        <button className={`${primaryButton} ml-auto`} disabled={sending || picked.size === 0} onClick={() => remind([...picked])}>
          {sending ? "Sending…" : `Send SMS reminder (${picked.size})`}
        </button>
      </div>
      <p className={muted}>Parents get a polite SMS in their language with the amount and months. Each child’s parent gets at most one reminder per day.</p>

      {error && <p className={errorStyle}>{error}</p>}
      {notice && <p className="text-sm text-[#17432F] font-semibold">{notice}</p>}

      {children.length === 0 ? (
        <div className={card}><p className={muted}>🎉 No unpaid fees. Every bill is paid.</p></div>
      ) : (
        <div className={`${card} p-0 overflow-x-auto`}>
          <table className="w-full text-sm">
            <thead className="text-left text-[#5B6170] border-b border-[#E7E1D6]">
              <tr>
                <th className="p-3 w-10">
                  <input type="checkbox" aria-label="Pick all" checked={allPicked}
                    onChange={() => setPicked(allPicked ? new Set() : new Set(children.map((c) => c.child)))} />
                </th>
                <th className="p-3">Child</th>
                <th className="p-3">Parent</th>
                <th className="p-3">Unpaid months</th>
                <th className="p-3 text-right">Owes</th>
                <th className="p-3" />
              </tr>
            </thead>
            <tbody>
              {children.map((c) => (
                <Fragment key={c.child}>
                  <tr className="border-b border-[#F0EBE2] align-top">
                    <td className="p-3">
                      <input type="checkbox" aria-label={`Pick ${c.child_name}`} checked={picked.has(c.child)} onChange={() => toggle(c.child)} />
                    </td>
                    <td className="p-3">
                      <div className="font-semibold">{c.child_name}</div>
                      <div className="text-[#5B6170]">{[c.child_name_ne, c.classroom].filter(Boolean).join(" · ")}</div>
                    </td>
                    <td className="p-3">
                      <div>{c.guardian_name || "—"}</div>
                      {c.guardian_phone && <a className="text-[#1F2A5C] underline" href={`tel:${c.guardian_phone}`}>{c.guardian_phone}</a>}
                    </td>
                    <td className="p-3">
                      <div>{c.months} month(s), since {c.oldest_period}</div>
                      {c.overdue_since && (
                        <span className="inline-block mt-1 px-2 py-0.5 rounded-full text-xs font-bold bg-[#F9ECE7] text-[#8A3B12]">
                          ⚠ Overdue since {c.overdue_since}
                        </span>
                      )}
                    </td>
                    <td className="p-3 text-right font-bold tabular-nums whitespace-nowrap">{npr(c.total_due)}</td>
                    <td className="p-3 text-right whitespace-nowrap">
                      <button className="h-9 px-3 rounded-lg font-bold text-sm bg-[#F3ECDF]" onClick={() => setOpen(open === c.child ? null : c.child)}>
                        {open === c.child ? "Hide bills" : "Bills"}
                      </button>
                    </td>
                  </tr>
                  {open === c.child && (
                    <tr className="border-b border-[#F0EBE2] bg-[#FBF7F0]">
                      <td />
                      <td colSpan={5} className="p-3">
                        <ul className="flex flex-col gap-1">
                          {c.invoices.map((i) => (
                            <li key={i.id} className="flex flex-wrap gap-3">
                              <span className="font-semibold">{i.number}</span>
                              <span>{i.period}</span>
                              <span className="tabular-nums">{npr(i.balance)} left</span>
                              {i.overdue && <span className="text-[#8A3B12] font-semibold">overdue</span>}
                            </li>
                          ))}
                        </ul>
                        <p className="text-[#5B6170] mt-2">Record a payment under Fees & invoices → Invoices.</p>
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
