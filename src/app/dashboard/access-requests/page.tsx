"use client";

import { type FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import Modal from "@/components/Modal";
import { card, errorStyle, input, label, muted, primaryButton, secondaryButton } from "@/components/ui";
import { api, type Paged } from "@/lib/api";
import { errorText } from "@/lib/errors";
import { type Child, fullName, RELATIONS } from "@/lib/types";

type AccessRequest = {
  id: string;
  phone_number: string;
  full_name: string;
  child_name: string;
  relation: string;
  message: string;
  status: "pending" | "approved" | "rejected";
  handled_by_name: string | null;
  handled_at: string | null;
  approved_child_id: string | null;
  created_at: string;
};

type Status = AccessRequest["status"];

const TABS: { value: Status; label: string }[] = [
  { value: "pending", label: "⏳ Waiting" },
  { value: "approved", label: "✅ Approved" },
  { value: "rejected", label: "✖ Rejected" },
];

const when = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "";

const relationLabel = (v: string) => RELATIONS.find((r) => r.value === v)?.label ?? v;

/** Parents whose number the school hasn't registered ask to join from the app. Admins check and decide. */
export default function AccessRequestsPage() {
  const [tab, setTab] = useState<Status>("pending");
  const [rows, setRows] = useState<AccessRequest[]>([]);
  const [kids, setKids] = useState<Child[]>([]);
  const [approving, setApproving] = useState<AccessRequest | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const r = await api<Paged<AccessRequest>>(`/api/v1/access-requests/?status=${tab}&page_size=200`);
      setRows(r.results);
      setError("");
    } catch (err) {
      setError(errorText(err));
    } finally {
      setLoading(false);
    }
  }, [tab]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    api<Paged<Child>>("/api/v1/children/?page_size=500")
      .then((r) => setKids(r.results))
      .catch(() => undefined);
  }, []);

  async function reject(r: AccessRequest) {
    if (!window.confirm(`Reject the request from ${r.full_name} (${r.phone_number})? They will not get access.`)) return;
    try {
      await api(`/api/v1/access-requests/${r.id}/reject/`, { method: "POST" });
      await load();
    } catch (err) {
      setError(errorText(err));
    }
  }

  const childName = (id: string | null) => {
    const c = kids.find((k) => k.id === id);
    return c ? fullName(c) : "";
  };

  return (
    <div className="flex flex-col gap-6 max-w-5xl">
      <div>
        <h1 className="text-3xl font-extrabold">Parent requests</h1>
        <p className={muted}>
          Parents whose mobile number isn’t registered yet can ask for access from the KidSathi app.
          <b> Call the parent to check before approving.</b> Approving creates their login, links them to the child and
          sends them an SMS.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {TABS.map((t) => (
          <button
            key={t.value}
            onClick={() => setTab(t.value)}
            className={`h-10 px-4 rounded-lg font-bold ${tab === t.value ? "bg-[#1F2A5C] text-white" : "bg-white border border-[#E7E1D6]"}`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {error && <p className={errorStyle}>{error}</p>}
      {loading && <p className={muted}>Loading…</p>}
      {!loading && rows.length === 0 && (
        <div className={`${card} text-center`}>
          <p className={muted}>{tab === "pending" ? "No requests waiting. 🎉" : "Nothing here yet."}</p>
        </div>
      )}

      {rows.map((r) => (
        <div key={r.id} className={`${card} flex flex-wrap items-start justify-between gap-4`}>
          <div className="flex flex-col gap-1">
            <p className="text-lg font-bold">
              {r.full_name} <span className={muted}>· {relationLabel(r.relation)}</span>
            </p>
            <a className="font-bold text-[#1F2A5C] hover:underline" href={`tel:${r.phone_number}`}>
              📞 {r.phone_number}
            </a>
            <p>
              Child (as the parent wrote it): <b>{r.child_name}</b>
            </p>
            {r.message && <p className="italic">“{r.message}”</p>}
            <p className={muted}>
              Asked {when(r.created_at)}
              {r.handled_at && ` · ${r.status} by ${r.handled_by_name ?? "admin"} ${when(r.handled_at)}`}
              {r.status === "approved" && r.approved_child_id && ` · linked to ${childName(r.approved_child_id)}`}
            </p>
          </div>
          {r.status === "pending" && (
            <div className="flex gap-2">
              <button className={secondaryButton} onClick={() => reject(r)}>
                Reject
              </button>
              <button className={primaryButton} onClick={() => setApproving(r)}>
                Approve…
              </button>
            </div>
          )}
        </div>
      ))}

      {approving && (
        <ApproveDialog
          request={approving}
          kids={kids}
          onClose={() => setApproving(null)}
          onDone={async () => {
            setApproving(null);
            await load();
          }}
        />
      )}
    </div>
  );
}

function ApproveDialog(props: { request: AccessRequest; kids: Child[]; onClose: () => void; onDone: () => Promise<void> }) {
  const { request, kids, onClose, onDone } = props;
  const [search, setSearch] = useState(request.child_name.split(" ")[0] ?? "");
  const [child, setChild] = useState("");
  const [relation, setRelation] = useState(request.relation || "other");
  const [isPrimary, setIsPrimary] = useState(false);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const matches = useMemo(() => {
    const q = search.trim().toLowerCase();
    return kids.filter((k) => !q || `${fullName(k)} ${k.full_name_ne ?? ""}`.toLowerCase().includes(q));
  }, [kids, search]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!child) {
      setError("Choose the child this parent belongs to.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      await api(`/api/v1/access-requests/${request.id}/approve/`, {
        method: "POST",
        json: { child, relation, is_primary: isPrimary },
      });
      await onDone();
    } catch (err) {
      setError(errorText(err));
      setSaving(false);
    }
  }

  return (
    <Modal title={`Approve ${request.full_name}`} onClose={onClose}>
      <form onSubmit={submit} className="flex flex-col gap-4 max-w-2xl">
        <p className={muted}>
          {request.full_name} ({request.phone_number}) says their child is <b>{request.child_name}</b>. Choose the right
          child:
        </p>
        <input className={input} placeholder="Search child" value={search} onChange={(e) => setSearch(e.target.value)} />
        <div className="max-h-64 overflow-y-auto flex flex-col gap-1">
          {matches.map((k) => (
            <label
              key={k.id}
              className={`flex items-center gap-2 rounded-lg border px-3 py-2 cursor-pointer ${
                child === k.id ? "border-[#1F2A5C] bg-[#EEF0F7]" : "border-[#E7E1D6] bg-white"
              }`}
            >
              <input type="radio" name="child" checked={child === k.id} onChange={() => setChild(k.id)} />
              <span className="font-bold">{fullName(k)}</span>
              {k.full_name_ne && <span className={muted}>{k.full_name_ne}</span>}
              {k.guardians?.length ? (
                <span className={`${muted} ml-auto text-sm`}>
                  parents: {k.guardians.map((g) => g.full_name || g.phone_number).join(", ")}
                </span>
              ) : null}
            </label>
          ))}
          {matches.length === 0 && <p className={muted}>No child matches. Clear the search to see everyone.</p>}
        </div>
        <div className="flex flex-wrap items-end gap-4">
          <label className={`${label} w-48`}>
            Relation
            <select className={input} value={relation} onChange={(e) => setRelation(e.target.value)}>
              {RELATIONS.map((r) => (
                <option key={r.value} value={r.value}>
                  {r.label}
                </option>
              ))}
            </select>
          </label>
          <label className="flex items-center gap-2 h-11">
            <input type="checkbox" checked={isPrimary} onChange={(e) => setIsPrimary(e.target.checked)} />
            Main contact
          </label>
        </div>
        {error && <p className={errorStyle}>{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" className={secondaryButton} onClick={onClose}>
            Cancel
          </button>
          <button className={primaryButton} disabled={saving}>
            {saving ? "Approving…" : "Approve & send SMS invite"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
