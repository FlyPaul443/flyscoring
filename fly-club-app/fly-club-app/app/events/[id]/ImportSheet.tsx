"use client";
import { useState } from "react";
import { supabase, Member } from "@/lib/supabase";
import { classesFor, className, MatchType, ShootClass } from "@/lib/classes";
import { parseBaySheet, readPdfLines } from "@/lib/parseBaySheet";

type Row = {
  key: number;
  include: boolean;
  det: string;
  name: string;
  mno: number | null;
  target: string;
  memberId: string; // member id, "new" (create from the sheet) or "" (not chosen)
  note: string;
};

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

// Import shooters from a bay / target sheet PDF. Everything can be edited before importing.
export default function ImportSheet({
  eventId, matchType, members, taken, onDone, onError,
}: {
  eventId: number;
  matchType: MatchType;
  members: Member[];
  taken: Set<string>; // "memberId:class" already entered in this event
  onDone: () => void;
  onError: (msg: string) => void;
}) {
  const allowed = classesFor(matchType);
  const [open, setOpen] = useState(false);
  const [cls, setCls] = useState<ShootClass>(allowed.includes("RF") ? "RF" : allowed[0]);
  const [rows, setRows] = useState<Row[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  function match(name: string, mno: number | null): { id: string; note: string } {
    const byNo = mno != null ? members.find((m) => m.Membership_Number === mno) : undefined;
    if (byNo) return { id: String(byNo.id), note: "" };
    const n = norm(name);
    // Never match a member who has a different membership number from the sheet.
    const ok = (m: Member) => !(mno != null && m.Membership_Number != null && m.Membership_Number !== mno);
    const exact = members.filter((m) => ok(m) && norm(m.name) === n);
    if (exact.length === 1) return { id: String(exact[0].id), note: "matched by name" };
    const part = members.filter((m) => ok(m) && (norm(m.name).startsWith(n) || n.startsWith(norm(m.name))));
    if (part.length === 1) return { id: String(part[0].id), note: "matched by name – check" };
    return { id: "", note: "not found" };
  }

  async function load(file: File) {
    setBusy(true); setMessage(""); onError("");
    try {
      const parsed = parseBaySheet(await readPdfLines(file));
      if (parsed.length === 0) {
        setRows([]);
        setMessage("No shooters found in that PDF. Is it the bay / target sheet?");
      } else {
        const seen = new Set<string>();
        setRows(parsed.map((p, i) => {
          const m = match(p.name, p.mno);
          const inSheet = m.id !== "" && seen.has(m.id);
          if (m.id !== "") seen.add(m.id);
          const dupe = m.id !== "" && (taken.has(`${m.id}:${cls}`) || inSheet);
          const isNew = m.id === ""; // not found: add automatically as a new member
          return {
            key: i, include: !dupe, det: String(p.det), name: p.name, mno: p.mno,
            target: String(p.target), memberId: isNew ? "new" : m.id,
            note: dupe ? (inSheet ? "same member is already on this sheet – choose the right one" : "already entered in this class") : isNew ? "new member – will be added" : m.note,
          };
        }));
        setMessage(`${parsed.length} shooters read. Shooters not found are added as new members automatically. Check the list, fix anything wrong, then Import.`);
      }
    } catch (e) {
      setMessage("Could not read that PDF: " + (e instanceof Error ? e.message : String(e)));
    }
    setBusy(false);
  }

  const update = (key: number, patch: Partial<Row>) =>
    setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));

  async function doImport() {
    setBusy(true); onError("");
    let done = 0;
    const failures: string[] = [];
    const created = new Map<string, string>(); // member number/name -> new id
    for (const r of rows.filter((x) => x.include)) {
      let memberId = r.memberId;
      if (memberId === "" ) { failures.push(`${r.name}: choose a member`); continue; }
      if (memberId === "new") {
        const k = `${r.mno ?? ""}|${norm(r.name)}`;
        if (!created.has(k)) {
          const ins = await supabase.from("members")
            .insert({ name: r.name, Membership_Number: r.mno }).select("id").single();
          if (ins.error) { failures.push(`${r.name}: ${ins.error.message}`); continue; }
          created.set(k, String(ins.data.id));
        }
        memberId = created.get(k)!;
      }
      const { error } = await supabase.from("entries").insert({
        event_id: eventId, member_id: Number(memberId), shoot_class: cls,
        detail: Number(r.det) || 1, bay: r.target.trim().toUpperCase(),
      });
      if (error) failures.push(`${r.name}: ${error.message.includes("duplicate") ? "already entered or target taken" : error.message}`);
      else done++;
    }
    setBusy(false);
    if (failures.length) onError(`Imported ${done}. Not imported: ${failures.join("; ")}`);
    else { setMessage(`Imported ${done} shooters.`); setRows([]); }
    onDone();
  }

  if (!open) {
    return (
      <p><button type="button" className="secondary" onClick={() => setOpen(true)}>Import shooters from PDF</button></p>
    );
  }

  const selected = rows.filter((r) => r.include).length;
  return (
    <div className="card" style={{ margin: "12px 0", padding: 12, border: "1px solid #ccc", borderRadius: 8 }}>
      <div className="row" style={{ alignItems: "center" }}>
        <strong>Import shooters from PDF</strong>
        <label>Class{" "}
          <select value={cls} onChange={(e) => setCls(e.target.value as ShootClass)}>
            {allowed.map((c) => <option key={c} value={c}>{className(c)}</option>)}
          </select>
        </label>
        <input type="file" accept="application/pdf" disabled={busy}
          onChange={(e) => { const f = e.target.files?.[0]; if (f) load(f); e.target.value = ""; }} />
        <button type="button" className="secondary" onClick={() => { setOpen(false); setRows([]); setMessage(""); }}>Close</button>
      </div>
      {message && <p className="muted small">{message}</p>}
      {rows.length > 0 && (
        <>
          <div className="sheet-wrap">
            <table>
              <thead>
                <tr><th></th><th>Det</th><th>Name on sheet</th><th>M/No</th><th>Member</th><th>Target / bay</th><th></th></tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.key} className={r.include ? "" : "muted"}>
                    <td><input type="checkbox" checked={r.include} onChange={(e) => update(r.key, { include: e.target.checked })} aria-label={`Include ${r.name}`} /></td>
                    <td><input type="number" min={1} value={r.det} style={{ width: 56 }} onChange={(e) => update(r.key, { det: e.target.value })} /></td>
                    <td>{r.name}</td>
                    <td>{r.mno ?? ""}</td>
                    <td>
                      <select value={r.memberId} onChange={(e) => update(r.key, { memberId: e.target.value, include: e.target.value !== "" })}>
                        <option value="">Choose member…</option>
                        <option value="new">+ Add “{r.name}” as new member</option>
                        {members.map((m) => (
                          <option key={m.id} value={m.id}>{m.name}{m.Membership_Number != null ? ` · #${m.Membership_Number}` : ""}</option>
                        ))}
                      </select>
                    </td>
                    <td><input value={r.target} style={{ width: 64 }} onChange={(e) => update(r.key, { target: e.target.value })} /></td>
                    <td className="muted small">{r.note}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p><button type="button" disabled={busy || selected === 0} onClick={doImport}>
            {busy ? "Importing…" : `Import ${selected} shooters`}
          </button></p>
        </>
      )}
    </div>
  );
}
