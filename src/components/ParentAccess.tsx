"use client";

import { useState } from "react";
import { card, errorStyle, input, label, muted, primaryButton, secondaryButton } from "@/components/ui";
import { api } from "@/lib/api";
import { errorText } from "@/lib/errors";
import { type Child, type Guardian, RELATIONS } from "@/lib/types";

const relationLabel = (v: string) => RELATIONS.find((r) => r.value === v)?.label ?? v;

/**
 * The parents who can log in to the KidSathi app for this child.
 * Adding a parent creates their login and sends them an SMS invite; the invite can be sent again.
 */
export default function ParentAccess({ child }: { child: Child }) {
  const [guardians, setGuardians] = useState<Guardian[]>(child.guardians ?? []);
  const [form, setForm] = useState({ full_name: "", phone_number: "", relation: "mother", is_primary: false });
  const [sent, setSent] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");

  async function reload() {
    const fresh = await api<Child>(`/api/v1/children/${child.id}/`);
    setGuardians(fresh.guardians ?? []);
  }

  async function add() {
    if (!form.full_name.trim() || !form.phone_number.trim()) {
      setError("Write the parent's name and mobile number.");
      return;
    }
    setBusy("add");
    setError("");
    setInfo("");
    try {
      await api(`/api/v1/children/${child.id}/guardians/`, { method: "POST", json: form });
      await reload();
      setInfo(`${form.full_name} can now log in to the app. An SMS invite was sent to ${form.phone_number}.`);
      setForm({ full_name: "", phone_number: "", relation: "mother", is_primary: false });
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy("");
    }
  }

  async function resend(g: Guardian) {
    setBusy(g.user_id);
    setError("");
    setInfo("");
    try {
      await api(`/api/v1/children/${child.id}/guardians/${g.user_id}/invite/`, { method: "POST" });
      setSent((s) => ({ ...s, [g.user_id]: true }));
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy("");
    }
  }

  async function remove(g: Guardian) {
    const who = `${g.full_name || "this parent"} (${g.phone_number})`;
    if (
      !window.confirm(
        `Remove app access for ${who}?\n\nThey will no longer see this child in the KidSathi app, and they leave ` +
          "this child's message conversations. You can add them again later.",
      )
    )
      return;
    setBusy(g.user_id);
    setError("");
    setInfo("");
    try {
      await api(`/api/v1/children/${child.id}/guardians/${g.user_id}/`, { method: "DELETE" });
      await reload();
      setInfo(`${g.full_name || "The parent"} no longer has access to this child.`);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy("");
    }
  }

  return (
    <div className={`${card} mt-6 flex flex-col gap-4`}>
      <div>
        <h3 className="text-xl font-extrabold">Parents & app access</h3>
        <p className={muted}>
          These people can log in to the KidSathi app with their mobile number and see this child. Adding someone sends
          them an SMS invite.
        </p>
      </div>

      {guardians.length === 0 && <p className={muted}>Nobody can log in for this child yet.</p>}
      {guardians.map((g) => (
        <div key={g.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-[#F3EEE5] pb-3">
          <div>
            <p className="font-bold">
              {g.full_name || "Parent"} <span className={muted}>· {relationLabel(g.relation)}</span>
              {g.is_primary && (
                <span className="ml-2 rounded-full bg-[#FCEFD7] px-2 py-0.5 text-xs font-bold text-[#8A5A10]">
                  Main contact
                </span>
              )}
            </p>
            <a className="text-[#1F2A5C] hover:underline" href={`tel:${g.phone_number}`}>
              📞 {g.phone_number}
            </a>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={secondaryButton} disabled={busy === g.user_id} onClick={() => resend(g)}>
              {sent[g.user_id] ? "✓ Invite sent" : busy === g.user_id ? "Please wait…" : "📩 Send invite SMS again"}
            </button>
            <button
              type="button"
              className="h-11 rounded-lg px-4 font-bold text-red-700 hover:bg-red-50"
              disabled={busy === g.user_id}
              onClick={() => remove(g)}
            >
              Remove access
            </button>
          </div>
        </div>
      ))}

      <div className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
        <label className={label}>
          Parent's name
          <input
            className={input}
            value={form.full_name}
            onChange={(e) => setForm({ ...form, full_name: e.target.value })}
          />
        </label>
        <label className={label}>
          Mobile number
          <input
            className={input}
            placeholder="98XXXXXXXX"
            value={form.phone_number}
            onChange={(e) => setForm({ ...form, phone_number: e.target.value })}
          />
        </label>
        <label className={label}>
          Relation
          <select className={input} value={form.relation} onChange={(e) => setForm({ ...form, relation: e.target.value })}>
            {RELATIONS.map((r) => (
              <option key={r.value} value={r.value}>
                {r.label}
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-2 h-11">
          <input
            type="checkbox"
            checked={form.is_primary}
            onChange={(e) => setForm({ ...form, is_primary: e.target.checked })}
          />
          Main contact
        </label>
      </div>
      {error && <p className={errorStyle}>{error}</p>}
      {info && <p className="rounded-lg bg-[#E6F2EC] px-3 py-2 text-[#17432F]">✓ {info}</p>}
      <div>
        <button type="button" className={primaryButton} disabled={busy === "add"} onClick={add}>
          {busy === "add" ? "Adding…" : "+ Add parent & send SMS invite"}
        </button>
      </div>
    </div>
  );
}
