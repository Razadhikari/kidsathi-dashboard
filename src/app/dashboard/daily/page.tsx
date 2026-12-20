"use client";

import { type FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import Modal from "@/components/Modal";
import { card, errorStyle, input, label, muted, primaryButton, secondaryButton, textarea } from "@/components/ui";
import { api, type Paged } from "@/lib/api";
import { errorText } from "@/lib/errors";
import { type Child, type Classroom, fullName } from "@/lib/types";

/* ---------- types & constants ---------- */

type AgendaKind = "meal" | "activity" | "rest" | "outdoor" | "event" | "other";
type CareKind = "meal" | "nap" | "toilet" | "mood" | "note";

type AgendaItem = {
  id: string;
  classroom: string | null;
  date: string;
  start_time: string; // "09:00:00"
  end_time: string | null;
  kind: AgendaKind;
  title: string;
  description: string;
};

type CareLog = {
  id: string;
  child: string;
  child_name: string;
  date: string;
  time: string;
  end_time: string | null;
  kind: CareKind;
  details: string;
};

const AGENDA_KINDS: { value: AgendaKind; label: string; color: string }[] = [
  { value: "activity", label: "Activity", color: "#1F2A5C" },
  { value: "meal", label: "Meal / snack", color: "#E9A23B" },
  { value: "rest", label: "Rest / nap", color: "#7A6FB0" },
  { value: "outdoor", label: "Outdoor", color: "#2E7D5B" },
  { value: "event", label: "Event", color: "#C46A3A" },
  { value: "other", label: "Other", color: "#5B6170" },
];

const AGENDA_IDEAS: { title: string; kind: AgendaKind; start: string; end: string }[] = [
  { title: "Arrival & free play", kind: "activity", start: "08:30", end: "09:00" },
  { title: "Morning circle", kind: "activity", start: "09:00", end: "09:20" },
  { title: "Montessori work cycle", kind: "activity", start: "09:20", end: "10:30" },
  { title: "Snack", kind: "meal", start: "10:30", end: "10:50" },
  { title: "Outdoor play", kind: "outdoor", start: "10:50", end: "11:30" },
  { title: "Lunch (tiffin)", kind: "meal", start: "12:00", end: "12:30" },
  { title: "Rest time", kind: "rest", start: "12:30", end: "13:30" },
  { title: "Story & songs", kind: "activity", start: "13:30", end: "14:00" },
];

const CARE: { kind: CareKind; icon: string; label: string; ideas: string[]; hasEnd?: boolean }[] = [
  { kind: "meal", icon: "🍽", label: "Meal", ideas: ["Ate all", "Ate most", "Ate a little", "Did not eat"] },
  { kind: "nap", icon: "😴", label: "Nap", ideas: ["Slept well", "Short nap", "Did not sleep"], hasEnd: true },
  { kind: "toilet", icon: "🚽", label: "Toilet", ideas: ["Toilet – dry", "Diaper changed", "Accident – clothes changed"] },
  { kind: "mood", icon: "😊", label: "Mood", ideas: ["Happy", "Calm", "Tired", "Upset", "Not feeling well"] },
  { kind: "note", icon: "📝", label: "Note for parents", ideas: [] },
];

const kindColor = (k: string) => AGENDA_KINDS.find((a) => a.value === k)?.color ?? "#5B6170";
const hhmm = (t: string | null) => (t ? t.slice(0, 5) : "");
const isoDay = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
// The school is in Nepal: "today" and "now" are Nepal time, whatever the browser's clock or time zone says.
const NEPAL_TZ = "Asia/Kathmandu";
const nepalToday = () => new Intl.DateTimeFormat("en-CA", { timeZone: NEPAL_TZ }).format(new Date());
const nowHHMM = () =>
  new Intl.DateTimeFormat("en-GB", { timeZone: NEPAL_TZ, hour: "2-digit", minute: "2-digit", hour12: false })
    .format(new Date())
    .slice(0, 5);
const shiftDay = (iso: string, days: number) => {
  const d = new Date(`${iso}T12:00:00`);
  d.setDate(d.getDate() + days);
  return isoDay(d);
};

/* ---------- page ---------- */

export default function DailyLogPage() {
  const [day, setDay] = useState(nepalToday());
  const [classrooms, setClassrooms] = useState<Classroom[]>([]);
  const [roomId, setRoomId] = useState("");
  const [kids, setKids] = useState<Child[]>([]);
  const [agenda, setAgenda] = useState<AgendaItem[]>([]);
  const [logs, setLogs] = useState<CareLog[]>([]);
  const [bs, setBs] = useState("");
  const [editingItem, setEditingItem] = useState<AgendaItem | Partial<AgendaItem> | null>(null);
  const [logFor, setLogFor] = useState<{ kind: CareKind; children: Child[] } | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    Promise.all([
      api<Paged<Classroom>>("/api/v1/classrooms/?page_size=200"),
      api<Paged<Child>>("/api/v1/children/?page_size=500"),
    ])
      .then(([rooms, children]) => {
        setClassrooms(rooms.results);
        setKids(children.results);
        setRoomId((cur) => cur || rooms.results[0]?.id || "");
      })
      .catch((err) => setError(errorText(err)));
  }, []);

  const loadDay = useCallback(async () => {
    try {
      const [a, c] = await Promise.all([
        api<Paged<AgendaItem>>(`/api/v1/agenda/?date=${day}&page_size=200`),
        api<Paged<CareLog>>(`/api/v1/care-logs/?date=${day}&page_size=1000`),
      ]);
      setAgenda(a.results);
      setLogs(c.results);
      setError("");
    } catch (err) {
      setError(errorText(err));
    }
  }, [day]);

  useEffect(() => {
    loadDay();
  }, [loadDay]);

  // BS date for the header (the calendar endpoint knows today; for other days we show AD only)
  useEffect(() => {
    if (day !== nepalToday()) {
      setBs("");
      return;
    }
    api<{ bs: string; bs_month_name: string; bs_month_name_ne: string }>("/api/v1/calendar/today/")
      .then((c) => setBs(`${c.bs_month_name_ne} ${Number(c.bs.slice(8, 10))}, ${c.bs.slice(0, 4)} · ${c.bs_month_name}`))
      .catch(() => setBs(""));
  }, [day]);

  const roomKids = useMemo(
    () =>
      kids
        .filter((k) => k.classroom === roomId)
        .sort((a, b) => fullName(a).localeCompare(fullName(b))),
    [kids, roomId],
  );
  const dayPlan = useMemo(
    () =>
      agenda
        .filter((a) => a.classroom === roomId || a.classroom === null)
        .sort((a, b) => a.start_time.localeCompare(b.start_time)),
    [agenda, roomId],
  );
  const logsOf = (childId: string) =>
    logs.filter((l) => l.child === childId).sort((a, b) => a.time.localeCompare(b.time));

  async function deleteItem(item: AgendaItem) {
    if (!window.confirm(`Delete “${item.title}” from the day plan?`)) return;
    try {
      await api(`/api/v1/agenda/${item.id}/`, { method: "DELETE" });
      await loadDay();
    } catch (err) {
      setError(errorText(err));
    }
  }

  async function deleteLog(log: CareLog) {
    if (!window.confirm(`Delete this ${log.kind} entry for ${log.child_name}?`)) return;
    try {
      await api(`/api/v1/care-logs/${log.id}/`, { method: "DELETE" });
      await loadDay();
    } catch (err) {
      setError(errorText(err));
    }
  }

  /** Copy the class's plan from the previous day that has one (looks back up to 7 days). */
  async function copyPreviousPlan() {
    setBusy(true);
    setError("");
    try {
      for (let back = 1; back <= 7; back++) {
        const prev = shiftDay(day, -back);
        const r = await api<Paged<AgendaItem>>(`/api/v1/agenda/?date=${prev}&classroom=${roomId}&page_size=200`);
        if (r.results.length) {
          for (const it of r.results) {
            await api("/api/v1/agenda/", {
              method: "POST",
              json: {
                classroom: roomId,
                date: day,
                start_time: hhmm(it.start_time),
                end_time: it.end_time ? hhmm(it.end_time) : null,
                kind: it.kind,
                title: it.title,
                description: it.description,
              },
            });
          }
          await loadDay();
          return;
        }
      }
      setError("No plan found for this class in the last 7 days.");
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  const roomName = classrooms.find((r) => r.id === roomId)?.name ?? "";

  return (
    <div className="flex flex-col gap-6 max-w-6xl">
      <div>
        <h1 className="text-3xl font-extrabold">Daily log</h1>
        <p className={muted}>What happens today, for each class and child. Parents see it on the Today screen of the app.</p>
      </div>

      {/* date + class */}
      <div className="flex flex-wrap items-end gap-3">
        <div className="flex items-center gap-1">
          <button className={secondaryButton} onClick={() => setDay(shiftDay(day, -1))} title="Previous day">
            ←
          </button>
          <input type="date" className={`${input} w-44`} value={day} onChange={(e) => e.target.value && setDay(e.target.value)} />
          <button className={secondaryButton} onClick={() => setDay(shiftDay(day, 1))} title="Next day">
            →
          </button>
          {day !== nepalToday() && (
            <button className={secondaryButton} onClick={() => setDay(nepalToday())}>
              Today
            </button>
          )}
        </div>
        <label className={`${label} w-60`}>
          Class
          <select className={input} value={roomId} onChange={(e) => setRoomId(e.target.value)}>
            {classrooms.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
        </label>
        {bs && <p className="pb-2 text-lg font-bold text-[#1F2A5C]">{bs}</p>}
      </div>

      {error && <p className={errorStyle}>{error}</p>}
      {classrooms.length === 0 && <p className={muted}>Create a class first (Classrooms).</p>}

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_1.3fr] gap-6 items-start">
        {/* ---------- day plan ---------- */}
        <div className={`${card} flex flex-col gap-3`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xl font-extrabold">Day plan · {roomName}</h2>
            <div className="flex gap-2">
              <button className={secondaryButton} disabled={busy || !roomId} onClick={copyPreviousPlan}>
                {busy ? "Copying…" : "Copy previous plan"}
              </button>
              <button
                className={primaryButton}
                disabled={!roomId}
                onClick={() => setEditingItem({ start_time: nowHHMM(), kind: "activity", classroom: roomId })}
              >
                + Add
              </button>
            </div>
          </div>

          {dayPlan.length === 0 && (
            <div className="flex flex-col gap-2">
              <p className={muted}>No plan for this day yet. Quick add:</p>
              <div className="flex flex-wrap gap-2">
                {AGENDA_IDEAS.map((idea) => (
                  <button
                    key={idea.title}
                    onClick={() =>
                      setEditingItem({
                        title: idea.title,
                        kind: idea.kind,
                        start_time: idea.start,
                        end_time: idea.end,
                        classroom: roomId,
                      })
                    }
                    className="rounded-full border border-[#E7E1D6] bg-white px-3 py-1 text-sm hover:border-[#1F2A5C]"
                  >
                    {idea.start} {idea.title}
                  </button>
                ))}
              </div>
            </div>
          )}

          {dayPlan.map((it) => (
            <div key={it.id} className="flex items-start gap-3 border-b border-[#F3EEE5] pb-2">
              <div className="w-16 pt-0.5 font-bold">
                {hhmm(it.start_time)}
                {it.end_time && <div className="text-xs font-normal text-gray-500">{hhmm(it.end_time)}</div>}
              </div>
              <span className="mt-2 h-3 w-3 flex-none rounded-full" style={{ background: kindColor(it.kind) }} />
              <div className="flex-1">
                <p className="font-bold">
                  {it.title}
                  {it.classroom === null && <span className={`${muted} text-xs`}> · whole school</span>}
                </p>
                {it.description && <p className="text-sm">{it.description}</p>}
              </div>
              <button className="px-2 text-sm font-bold text-[#1F2A5C]" onClick={() => setEditingItem(it)}>
                Edit
              </button>
              <button className="px-2 text-sm text-red-700" onClick={() => deleteItem(it)}>
                ✕
              </button>
            </div>
          ))}
        </div>

        {/* ---------- children ---------- */}
        <div className={`${card} flex flex-col gap-3`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xl font-extrabold">Children ({roomKids.length})</h2>
            <button
              className={secondaryButton}
              disabled={roomKids.length === 0}
              onClick={() => setLogFor({ kind: "meal", children: roomKids })}
            >
              🍽 Meal for whole class
            </button>
          </div>
          {roomKids.length === 0 && <p className={muted}>No children in this class.</p>}

          {roomKids.map((k) => {
            const childLogs = logsOf(k.id);
            return (
              <div key={k.id} className="border-b border-[#F3EEE5] pb-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-bold">{fullName(k)}</p>
                  <div className="flex flex-wrap gap-1">
                    {CARE.map((c) => (
                      <button
                        key={c.kind}
                        title={c.label}
                        onClick={() => setLogFor({ kind: c.kind, children: [k] })}
                        className="h-9 rounded-lg border border-[#E7E1D6] bg-white px-2 text-sm hover:border-[#1F2A5C]"
                      >
                        {c.icon} <span className="hidden md:inline">{c.label === "Note for parents" ? "Note" : c.label}</span>
                      </button>
                    ))}
                  </div>
                </div>
                {childLogs.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {childLogs.map((l) => (
                      <span
                        key={l.id}
                        className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-sm ${
                          l.kind === "note" ? "bg-[#FCEFD7]" : "bg-[#EEF0F7]"
                        }`}
                      >
                        {CARE.find((c) => c.kind === l.kind)?.icon} {hhmm(l.time)}
                        {l.end_time && `–${hhmm(l.end_time)}`} {l.details}
                        <button className="ml-1 text-red-700" title="Delete" onClick={() => deleteLog(l)}>
                          ✕
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {editingItem && (
        <AgendaForm
          item={editingItem}
          day={day}
          roomId={roomId}
          onClose={() => setEditingItem(null)}
          onSaved={async () => {
            setEditingItem(null);
            await loadDay();
          }}
        />
      )}
      {logFor && (
        <CareForm
          kind={logFor.kind}
          kids={logFor.children}
          day={day}
          onClose={() => setLogFor(null)}
          onSaved={async () => {
            setLogFor(null);
            await loadDay();
          }}
        />
      )}
    </div>
  );
}

/* ---------- agenda form ---------- */

function AgendaForm(props: {
  item: AgendaItem | Partial<AgendaItem>;
  day: string;
  roomId: string;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const { item, day, roomId, onClose, onSaved } = props;
  const [form, setForm] = useState({
    title: item.title ?? "",
    kind: (item.kind ?? "activity") as AgendaKind,
    start_time: hhmm(item.start_time ?? "09:00"),
    end_time: hhmm(item.end_time ?? null),
    description: item.description ?? "",
    wholeSchool: item.classroom === null,
  });
  const [error, setError] = useState("");

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError("");
    const json = {
      title: form.title,
      kind: form.kind,
      start_time: form.start_time,
      end_time: form.end_time || null,
      description: form.description,
      classroom: form.wholeSchool ? null : roomId,
      date: day,
    };
    try {
      if (item.id) await api(`/api/v1/agenda/${item.id}/`, { method: "PATCH", json });
      else await api("/api/v1/agenda/", { method: "POST", json });
      await onSaved();
    } catch (err) {
      setError(errorText(err));
    }
  }

  return (
    <Modal title={item.id ? "Edit day plan item" : "Add to day plan"} onClose={onClose}>
      <form onSubmit={submit} className="grid grid-cols-1 md:grid-cols-2 gap-4 max-w-2xl">
        <label className={`${label} md:col-span-2`}>
          What
          <input className={input} required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
        </label>
        <label className={label}>
          Starts
          <input type="time" className={input} required value={form.start_time} onChange={(e) => setForm({ ...form, start_time: e.target.value })} />
        </label>
        <label className={label}>
          Ends (optional)
          <input type="time" className={input} value={form.end_time} onChange={(e) => setForm({ ...form, end_time: e.target.value })} />
        </label>
        <label className={label}>
          Type
          <select className={input} value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value as AgendaKind })}>
            {AGENDA_KINDS.map((k) => (
              <option key={k.value} value={k.value}>
                {k.label}
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-2 h-11 self-end">
          <input type="checkbox" checked={form.wholeSchool} onChange={(e) => setForm({ ...form, wholeSchool: e.target.checked })} />
          For the whole school (all classes)
        </label>
        <label className={`${label} md:col-span-2`}>
          Details for parents (optional)
          <textarea
            className={textarea}
            rows={3}
            placeholder="e.g. Today we learned the colours with colour tablets."
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
          />
        </label>
        {error && <p className={`${errorStyle} md:col-span-2`}>{error}</p>}
        <div className="md:col-span-2 flex justify-end gap-2">
          <button type="button" className={secondaryButton} onClick={onClose}>
            Cancel
          </button>
          <button className={primaryButton}>Save</button>
        </div>
      </form>
    </Modal>
  );
}

/* ---------- care log form (one child, or many at once) ---------- */

function CareForm(props: {
  kind: CareKind;
  kids: Child[];
  day: string;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const { kids: forKids, day, onClose, onSaved } = props;
  const [kind, setKind] = useState<CareKind>(props.kind);
  const [time, setTime] = useState(nowHHMM());
  const [endTime, setEndTime] = useState("");
  const [details, setDetails] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const info = CARE.find((c) => c.kind === kind)!;

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (kind === "note" && !details.trim()) {
      setError("Write the note for the parents.");
      return;
    }
    setSaving(true);
    setError("");
    const failed: string[] = [];
    for (const k of forKids) {
      try {
        await api("/api/v1/care-logs/", {
          method: "POST",
          json: { child: k.id, date: day, time, end_time: info.hasEnd && endTime ? endTime : null, kind, details },
        });
      } catch (err) {
        failed.push(`${fullName(k)}: ${errorText(err)}`);
      }
    }
    if (failed.length) {
      setError(failed.join(" · "));
      setSaving(false);
      return;
    }
    await onSaved();
  }

  const who = forKids.length === 1 ? fullName(forKids[0]) : `all ${forKids.length} children`;

  return (
    <Modal title={`${info.icon} ${info.label} · ${who}`} onClose={onClose}>
      <form onSubmit={submit} className="flex flex-col gap-4 max-w-xl">
        {forKids.length === 1 && (
          <div className="flex flex-wrap gap-2">
            {CARE.map((c) => (
              <button
                type="button"
                key={c.kind}
                onClick={() => {
                  setKind(c.kind);
                  setDetails("");
                }}
                className={`rounded-lg border px-3 py-1 text-sm ${kind === c.kind ? "border-[#1F2A5C] bg-[#1F2A5C] text-white" : "border-[#E7E1D6] bg-white"}`}
              >
                {c.icon} {c.label}
              </button>
            ))}
          </div>
        )}
        <div className="flex flex-wrap gap-4">
          <label className={`${label} w-36`}>
            Time
            <input type="time" className={input} required value={time} onChange={(e) => setTime(e.target.value)} />
          </label>
          {info.hasEnd && (
            <label className={`${label} w-36`}>
              Until
              <input type="time" className={input} value={endTime} onChange={(e) => setEndTime(e.target.value)} />
            </label>
          )}
        </div>
        {info.ideas.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {info.ideas.map((idea) => (
              <button
                type="button"
                key={idea}
                onClick={() => setDetails(idea)}
                className={`rounded-full border px-3 py-1 text-sm ${details === idea ? "border-[#1F2A5C] bg-[#EEF0F7]" : "border-[#E7E1D6] bg-white"}`}
              >
                {idea}
              </button>
            ))}
          </div>
        )}
        <label className={label}>
          {kind === "note" ? "Note for the parents" : "Details (optional)"}
          <textarea
            className={textarea}
            rows={kind === "note" ? 4 : 2}
            maxLength={500}
            placeholder={kind === "meal" ? "e.g. Dal bhat · ate most" : kind === "note" ? "e.g. Aarav painted a lovely picture today!" : ""}
            value={details}
            onChange={(e) => setDetails(e.target.value)}
          />
        </label>
        {error && <p className={errorStyle}>{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" className={secondaryButton} onClick={onClose}>
            Cancel
          </button>
          <button className={primaryButton} disabled={saving}>
            {saving ? "Saving…" : forKids.length > 1 ? `Save for ${forKids.length} children` : "Save"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
