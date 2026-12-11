"use client";
import { Fragment, useEffect, useState, use } from "react";
import { supabase, Member, EventRow, EventFile, eventFileUrl } from "@/lib/supabase";
import { useAdmin } from "@/lib/useAdmin";
import ImportSheet from "./ImportSheet";
import { classesFor, className, CLASS_ORDER, MATCH_NAMES, ShootClass } from "@/lib/classes";

const BAYS = Array.from({ length: 10 }, (_, i) => [`${i + 1}A`, `${i + 1}B`]).flat();
const CARDS = [1, 2, 3, 4, 5];

type Card = { card: number; score: number; group_score: number; flys: number };
type Entry = {
  id: number;
  member_id: number;
  shoot_class: string;
  detail: number;
  bay: string;
  members: { name: string };
  scores: Card[];
};

type Result = {
  shoot_class: string;
  position: number;
  name: string;
  detail: number;
  bay: string;
  total_score: number;
  total_group: number;
  total_flys: number;
  total_points: number;
};

// Saved values for an entry as strings keyed s1..s5 (score), g1..g5 (group), f1..f5 (flys)
function baseline(entry: Entry): Record<string, string> {
  const v: Record<string, string> = {};
  for (const c of CARDS) {
    const card = entry.scores?.find((s) => s.card === c);
    v[`s${c}`] = String(card?.score ?? 0);
    v[`g${c}`] = String(card?.group_score ?? 0);
    v[`f${c}`] = String(card?.flys ?? 0);
  }
  return v;
}

// One compact row per shooter: five cards of Score / Group / Flys, live totals, Save.
function ScoreRow({
  entry, onSaved, onRemove, onEdit, onError,
}: {
  entry: Entry;
  onSaved: () => void;
  onRemove: (id: number) => void;
  onEdit: (id: number) => void;
  onError: (msg: string) => void;
}) {
  const saved = baseline(entry);
  const [vals, setVals] = useState<Record<string, string>>(saved);
  const [saving, setSaving] = useState(false);

  const num = (k: string) => Number(vals[k] || 0);
  const total = (p: string) => CARDS.reduce((t, c) => t + num(`${p}${c}`), 0);
  const dirty = Object.keys(saved).some((k) => Number(vals[k] || 0) !== Number(saved[k]));

  async function save() {
    setSaving(true);
    const rows = CARDS.map((c) => ({
      entry_id: entry.id,
      card: c,
      score: num(`s${c}`),
      group_score: num(`g${c}`),
      flys: Math.round(num(`f${c}`)),
    }));
    const { error } = await supabase.from("scores").upsert(rows, { onConflict: "entry_id,card" });
    setSaving(false);
    if (error) onError(error.message); else { onError(""); onSaved(); }
  }

  const cell = (k: string, i: number) => (
    <td key={k} className={`mini-cell${i === 0 ? " sep" : ""}`}>
      <input
        className="mini"
        type="number"
        step="any"
        inputMode="decimal"
        value={vals[k]}
        aria-label={`${entry.members.name} card ${k.slice(1)} ${k[0] === "s" ? "score" : k[0] === "g" ? "group" : "flys"}`}
        onFocus={(e) => e.target.select()}
        onChange={(e) => setVals({ ...vals, [k]: e.target.value })}
        onKeyDown={(e) => { if (e.key === "Enter") save(); }}
      />
    </td>
  );

  return (
    <tr className={dirty ? "dirty" : ""}>
      <td className="bay"><strong>{entry.bay}</strong> <span className="muted small">D{entry.detail}</span></td>
      <td className="name">{entry.members.name} <span className="muted small">{entry.shoot_class}</span></td>
      {CARDS.map((c) => (
        <Fragment key={c}>
          {cell(`s${c}`, 0)}
          {cell(`g${c}`, 1)}
          {cell(`f${c}`, 2)}
        </Fragment>
      ))}
      <td className="num sep tot"><strong>{total("s")}</strong></td>
      <td className="num tot">{total("g")}</td>
      <td className="num tot"><strong>{total("s") + total("g")}</strong></td>
      <td className="num tot">{total("f")}</td>
      <td className="actions">
        <button type="button" className={dirty ? "" : "secondary"} disabled={!dirty || saving} onClick={save}>
          {saving ? "…" : dirty ? "Save" : "Saved"}
        </button>
        <button type="button" className="secondary icon" aria-label={`Edit ${entry.members.name}`} title="Edit shooter, class, detail or target" onClick={() => onEdit(entry.id)}>✎</button>
        <button type="button" className="danger icon" aria-label={`Remove ${entry.members.name}`} onClick={() => onRemove(entry.id)}>✕</button>
      </td>
    </tr>
  );
}

// Inline editor for an entered shooter: change member, class, detail or bay / target.
function EntryEditor({
  entry, members, allowed, onClose, onSaved, onError,
}: {
  entry: Entry;
  members: Member[];
  allowed: ShootClass[];
  onClose: () => void;
  onSaved: () => void;
  onError: (msg: string) => void;
}) {
  const [memberId, setMemberId] = useState(String(entry.member_id));
  const [cls, setCls] = useState<ShootClass>(entry.shoot_class as ShootClass);
  const [detail, setDetail] = useState(String(entry.detail));
  const [bay, setBay] = useState(entry.bay);
  async function save() {
    const { error } = await supabase.from("entries").update({
      member_id: Number(memberId), shoot_class: cls, detail: Number(detail) || 1, bay: bay.trim().toUpperCase(),
    }).eq("id", entry.id);
    if (error) return onError(error.message.includes("duplicate")
      ? "That shooter is already entered in this class, or that bay or target is taken in this detail."
      : error.message);
    onError(""); onClose(); onSaved();
  }
  const classes = allowed.includes(cls) ? allowed : [...allowed, cls];
  return (
    <tr className="dirty">
      <td colSpan={22}>
        <div className="row" style={{ alignItems: "center" }}>
          <strong>Edit</strong>
          <select value={memberId} onChange={(e) => setMemberId(e.target.value)} aria-label="Member">
            {members.map((m) => (
              <option key={m.id} value={m.id}>{m.name}{m.Membership_Number != null ? ` · #${m.Membership_Number}` : ""}</option>
            ))}
          </select>
          <select value={cls} onChange={(e) => setCls(e.target.value as ShootClass)} aria-label="Class">
            {classes.map((c) => <option key={c} value={c}>{className(c)}</option>)}
          </select>
          <label>Detail <input type="number" min={1} value={detail} onChange={(e) => setDetail(e.target.value)} style={{ width: 64 }} /></label>
          <label>{cls === "RF" ? "Target" : "Bay"} <input value={bay} onChange={(e) => setBay(e.target.value)} style={{ width: 72 }} /></label>
          <button type="button" onClick={save}>Save</button>
          <button type="button" className="secondary" onClick={onClose}>Cancel</button>
        </div>
      </td>
    </tr>
  );
}

export default function EventPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const eventId = Number(id);
  const isAdmin = useAdmin();

  const [event, setEvent] = useState<EventRow | null>(null);
  const [members, setMembers] = useState<Member[]>([]);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [results, setResults] = useState<Result[]>([]);
  const [memberId, setMemberId] = useState("");
  const [detail, setDetail] = useState(1);
  const [shootClass, setShootClass] = useState<ShootClass>("CF");
  const [bay, setBay] = useState("1A");
  const [target, setTarget] = useState("");
  const [error, setError] = useState("");
  const [files, setFiles] = useState<EventFile[]>([]);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [uploading, setUploading] = useState(false);
  const [tab, setTab] = useState<"entry" | "results">("entry");

  async function load() {
    const [ev, mem, ent, res, fl] = await Promise.all([
      supabase.from("events").select("*").eq("id", eventId).single(),
      supabase.from("members").select("*").order("name"),
      supabase
        .from("entries")
        .select("id, member_id, shoot_class, detail, bay, members(name), scores(card, score, group_score, flys)")
        .eq("event_id", eventId)
        .order("shoot_class")
        .order("detail"),
      supabase.from("event_results").select("*").eq("event_id", eventId).order("shoot_class").order("position"),
      supabase.from("event_files").select("*").eq("event_id", eventId).order("id"),
    ]);
    setEvent(ev.data as EventRow);
    setFiles((fl.data as EventFile[]) || []);
    setMembers((mem.data as Member[]) || []);
    const list = ((ent.data as unknown as Entry[]) || []).slice();
    // Natural order: class, detail, then bay/target (so target 2 comes before 10).
    // Rimfire runs by target number across all details (1, 2, 3 ... 31), so sort it by target only.
    list.sort((a, b) =>
      a.shoot_class.localeCompare(b.shoot_class) ||
      (a.shoot_class === "RF"
        ? a.bay.localeCompare(b.bay, undefined, { numeric: true })
        : a.detail - b.detail || a.bay.localeCompare(b.bay, undefined, { numeric: true })));
    setEntries(list);
    setResults((res.data as Result[]) || []);
  }
  useEffect(() => { load(); }, [eventId]);

  // Class actually used: the chosen one if allowed for this event type, else CF (club) or LG (State/Registered).
  function effClass(): ShootClass {
    const ok = classesFor(event?.match_type);
    return ok.includes(shootClass) ? shootClass : event?.match_type === "club" || !event ? "CF" : "LG";
  }

  // Next free rimfire target number in the chosen detail.
  function nextTarget(): string {
    const used = entries
      .filter((x) => x.shoot_class === "RF" && x.detail === detail)
      .map((x) => Number(x.bay));
    return String((used.length ? Math.max(...used) : 0) + 1);
  }

  async function addEntry(e: React.FormEvent) {
    e.preventDefault();
    // The database creates the five blank cards automatically.
    const cls = effClass();
    // Rimfire runs by target number (1, 2, 3 ...), the other classes by bay (1A-10B).
    const place = cls === "RF" ? String(Number(target || nextTarget())) : bay;
    const { error } = await supabase
      .from("entries")
      .insert({ event_id: eventId, member_id: Number(memberId), shoot_class: cls, detail, bay: place });
    if (error) return setError(error.message.includes("duplicate")
      ? "That shooter is already entered in this class, or that bay or target is taken in this detail."
      : error.message);
    setError(""); setMemberId(""); load();
  }

  async function uploadFile(file: File) {
    setUploading(true);
    const safe = file.name.replace(/[^A-Za-z0-9._-]+/g, "_");
    const path = `${eventId}/${Date.now()}-${safe}`;
    const up = await supabase.storage.from("event-files").upload(path, file, { contentType: file.type || undefined });
    if (up.error) { setUploading(false); return setError("Upload failed: " + up.error.message); }
    const ins = await supabase.from("event_files").insert({ event_id: eventId, name: file.name, path });
    setUploading(false);
    if (ins.error) return setError(ins.error.message);
    setError(""); load();
  }

  async function removeFile(f: EventFile) {
    if (!confirm(`Delete ${f.name}?`)) return;
    await supabase.storage.from("event-files").remove([f.path]);
    await supabase.from("event_files").delete().eq("id", f.id);
    load();
  }

  async function removeEntry(entryId: number) {
    if (!confirm("Remove this shooter from the event?")) return;
    await supabase.from("entries").delete().eq("id", entryId);
    load();
  }

  if (!event) return <p className="muted">Loading…</p>;
  const allowed = classesFor(event.match_type);
  const classOf = (c: string) => results.filter((r) => r.shoot_class === c);
  const shownClasses = CLASS_ORDER.filter((c) => classOf(c).length > 0);

  return (
    <>
      <h1>{event.description}</h1>
      <p className="muted">{event.event_date} · {MATCH_NAMES[event.match_type] ?? "Club shoot"}</p>
      {error && <p className="error">{error}</p>}

      <div className="row" style={{ alignItems: "center" }}>
        <strong>Files:</strong>
        {files.length === 0 && <span className="muted">none attached</span>}
        {files.map((f) => (
          <span key={f.id}>
            <a href={eventFileUrl(f.path)} target="_blank" rel="noreferrer">{f.name}</a>
            {isAdmin && (
              <button type="button" className="danger icon" aria-label={`Delete ${f.name}`} onClick={() => removeFile(f)}>✕</button>
            )}
          </span>
        ))}
        {isAdmin && (
          <label className="secondary" style={{ cursor: "pointer" }}>
            {uploading ? "Uploading…" : "+ Upload PDF or image"}
            <input
              type="file"
              accept="application/pdf,image/*"
              style={{ display: "none" }}
              disabled={uploading}
              onChange={(e) => { const f = e.target.files?.[0]; if (f) uploadFile(f); e.target.value = ""; }}
            />
          </label>
        )}
      </div>

      <div className="tabs" role="tablist">
        <button type="button" role="tab" aria-selected={tab === "entry"} className={tab === "entry" ? "tab active" : "tab"} onClick={() => setTab("entry")}>
          Score entry
        </button>
        <button type="button" role="tab" aria-selected={tab === "results"} className={tab === "results" ? "tab active" : "tab"} onClick={() => setTab("results")}>
          Results
        </button>
      </div>

      {tab === "results" && (
        <>
          {shownClasses.map((c) => (
            <section key={c}>
              <h2>{className(c)}</h2>
              <table>
                <thead>
                  <tr>
                    <th>#</th><th>Name</th><th>Detail</th><th>{c === "RF" ? "Target" : "Bay"}</th>
                    <th className="num">Score</th><th className="num">Group</th>
                    <th className="num">Total Score</th><th className="num">Flys</th>
                  </tr>
                </thead>
                <tbody>
                  {classOf(c).map((r, i) => (
                    <tr key={i}>
                      <td>{r.position}</td><td>{r.name}</td><td>{r.detail}</td><td>{r.bay}</td>
                      <td className="num">{r.total_score}</td>
                      <td className="num">{r.total_group}</td>
                      <td className="num"><strong>{r.total_points}</strong></td>
                      <td className="num">{r.total_flys}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          ))}
          {shownClasses.length === 0 && <p className="muted">No entries yet.</p>}
        </>
      )}

      {tab === "entry" && isAdmin && (
        <>
          <ImportSheet
            eventId={eventId}
            matchType={event.match_type}
            members={members}
            taken={new Set(entries.map((x) => `${x.member_id}:${x.shoot_class}`))}
            onDone={load}
            onError={setError}
          />

          <form onSubmit={addEntry} className="row">
            <select value={memberId} onChange={(e) => setMemberId(e.target.value)} required>
              <option value="">Select member…</option>
              {members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}{m.Membership_Number != null ? ` · #${m.Membership_Number}` : ""}
                </option>
              ))}
            </select>
            <select value={effClass()} onChange={(e) => setShootClass(e.target.value as ShootClass)} aria-label="Class">
              {allowed.map((c) => <option key={c} value={c}>{className(c)}</option>)}
            </select>
            <label>Detail <input type="number" min={1} value={detail} onChange={(e) => setDetail(Number(e.target.value))} style={{ width: 70 }} /></label>
            {effClass() === "RF" ? (
              <label>Target <input type="number" min={1} max={99} value={target} placeholder={nextTarget()}
                onChange={(e) => setTarget(e.target.value)} style={{ width: 80 }} /></label>
            ) : (
              <select value={bay} onChange={(e) => setBay(e.target.value)} aria-label="Bay">
                {BAYS.map((b) => <option key={b}>{b}</option>)}
              </select>
            )}
            <button type="submit">Add</button>
          </form>

          <p className="muted small" style={{ marginTop: 0 }}>
            S = score, G = group, F = flys, T = total score (S + G). Press Enter in any box to save that row.
          </p>
          <div className="sheet-wrap">
            <table className="sheet">
              <thead>
                <tr>
                  <th rowSpan={2}>Bay / Target</th>
                  <th rowSpan={2}>Shooter</th>
                  {CARDS.map((c) => <th key={c} colSpan={3} className="sep centre">Card {c}</th>)}
                  <th colSpan={4} className="sep centre">Total</th>
                  <th rowSpan={2} />
                </tr>
                <tr>
                  {CARDS.map((c) => (
                    <Fragment key={c}>
                      <th className="sep centre">S</th><th className="centre">G</th><th className="centre">F</th>
                    </Fragment>
                  ))}
                  <th className="sep centre">S</th><th className="centre">G</th><th className="centre">T</th><th className="centre">F</th>
                </tr>
              </thead>
              <tbody>
                {entries.map((en) => (
                  <Fragment key={en.id}>
                    <ScoreRow
                      entry={en}
                      onSaved={load}
                      onRemove={removeEntry}
                      onEdit={(id) => setEditingId(editingId === id ? null : id)}
                      onError={setError}
                    />
                    {editingId === en.id && (
                      <EntryEditor
                        entry={en}
                        members={members}
                        allowed={allowed}
                        onClose={() => setEditingId(null)}
                        onSaved={load}
                        onError={setError}
                      />
                    )}
                  </Fragment>
                ))}
                {entries.length === 0 && (
                  <tr><td colSpan={22} className="muted">Add a shooter above to start entering scores.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </>
      )}
    </>
  );
}
