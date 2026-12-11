"use client";
import { Fragment, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { CLASS_ORDER, className } from "@/lib/classes";
import Logo from "../Logo";

type Ev = { id: number; event_date: string; description: string; match_type: string };
type Season = { id: number; name: string; start_date: string; end_date: string };
type Card = { member_id: number; shoot_class: string; card: number; score: number; group_score: number; flys: number };
type Res = {
  member_id: number; shoot_class: string; position: number; name: string; detail: number; bay: string;
  total_score: number; total_group: number; total_points: number; total_flys: number;
};
type Rank = {
  shoot_class: string; position: number; name: string; events_shot: number;
  total_flys: number; total_score: number; total_group: number; total_points: number;
};
type Slide = { title: string; subtitle: string; kind: "event" | "season"; cls: string; rows: Res[] | Rank[]; cards?: Card[] };

const ROWS_PER_SLIDE = 14;
const fmt = (d: string) => new Date(d + "T00:00:00").toLocaleDateString("en-AU", { weekday: "long", day: "numeric", month: "long", year: "numeric" });

// Big-screen display for a TV: no login. Cycles through the latest event results and the
// championship ranking for each class, and refreshes itself.
// Options in the address:  /tv?seconds=15  (time per slide)   /tv?event=12  (a specific event)
export default function TV() {
  const [slides, setSlides] = useState<Slide[]>([]);
  const [idx, setIdx] = useState(0);
  const [seconds, setSeconds] = useState(15);
  const [now, setNow] = useState(new Date());
  const [error, setError] = useState("");
  const [eventTitle, setEventTitle] = useState("");

  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const s = Number(q.get("seconds"));
    if (s >= 5 && s <= 120) setSeconds(s);
    let cancelled = false;

    async function load() {
      try {
        const wanted = Number(q.get("event")) || null;
        const [ev, se] = await Promise.all([
          supabase.from("events").select("*").order("event_date", { ascending: false }),
          supabase.from("seasons").select("*").order("start_date", { ascending: false }),
        ]);
        if (ev.error || se.error) throw new Error("load");
        const events = (ev.data as Ev[]) || [];
        const seasons = (se.data as Season[]) || [];
        const out: Slide[] = [];

        // Latest event that has results (or the one asked for).
        const candidates = wanted ? events.filter((e) => e.id === wanted) : events.slice(0, 6);
        for (const e of candidates) {
          const r = await supabase.from("event_results").select("*").eq("event_id", e.id)
            .order("shoot_class").order("position");
          const rows = ((r.data as Res[]) || []);
          if (rows.length === 0) continue;
          const cd = await supabase.from("event_cards").select("*").eq("event_id", e.id);
          const cards = ((cd.data as Card[]) || []);
          setEventTitle(`${e.description} · ${fmt(e.event_date)}`);
          for (const c of CLASS_ORDER) {
            const cr = rows.filter((x) => x.shoot_class === c);
            for (let i = 0; i < cr.length; i += ROWS_PER_SLIDE) {
              const part = Math.ceil(cr.length / ROWS_PER_SLIDE) > 1 ? ` (${i / ROWS_PER_SLIDE + 1}/${Math.ceil(cr.length / ROWS_PER_SLIDE)})` : "";
              out.push({ kind: "event", cls: c, title: `${className(c)}${part}`, subtitle: `${e.description}`, rows: cr.slice(i, i + ROWS_PER_SLIDE), cards });
            }
          }
          break;
        }

        // Championship for the current season (or the latest).
        const today = new Date().toISOString().slice(0, 10);
        const season = seasons.find((x) => x.start_date <= today && today <= x.end_date) || seasons[0];
        if (season) {
          const r = await supabase.from("season_ranking").select("*").eq("season_id", season.id)
            .order("shoot_class").order("position");
          const rows = ((r.data as Rank[]) || []);
          for (const c of CLASS_ORDER) {
            const cr = rows.filter((x) => x.shoot_class === c);
            for (let i = 0; i < cr.length; i += ROWS_PER_SLIDE) {
              const part = Math.ceil(cr.length / ROWS_PER_SLIDE) > 1 ? ` (${i / ROWS_PER_SLIDE + 1}/${Math.ceil(cr.length / ROWS_PER_SLIDE)})` : "";
              out.push({ kind: "season", cls: c, title: `Championship · ${className(c)}${part}`, subtitle: season.name, rows: cr.slice(i, i + ROWS_PER_SLIDE) });
            }
          }
        }
        if (!cancelled) { setSlides(out); setError(""); }
      } catch {
        if (!cancelled) setError("Results are not available right now.");
      }
    }
    load();
    const refresh = setInterval(load, 30000);
    return () => { cancelled = true; clearInterval(refresh); };
  }, []);

  useEffect(() => {
    const t = setInterval(() => setIdx((i) => i + 1), seconds * 1000);
    const c = setInterval(() => setNow(new Date()), 1000);
    return () => { clearInterval(t); clearInterval(c); };
  }, [seconds]);

  const slide = slides.length ? slides[idx % slides.length] : null;
  const isRF = slide?.cls === "RF";
  const th: React.CSSProperties = { textAlign: "left", padding: "8px 16px", color: "#f5c400", background: "transparent", fontSize: "1.5vw", borderBottom: "3px solid #f5c400" };
  const td: React.CSSProperties = { padding: "4px 16px", fontSize: "2.1vw", color: "#fff", background: "transparent", borderBottom: "1px solid #333" };
  const num: React.CSSProperties = { textAlign: "right" };

  return (
    <div style={{ position: "fixed", inset: 0, zIndex: 1000, background: "#0b0b0b", color: "#fff", display: "flex", flexDirection: "column", overflow: "hidden" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 24, padding: "16px 32px", borderBottom: "4px solid #f5c400" }}>
        <Logo size={96} />
        <div style={{ flex: 1 }}>
          <div style={{ fontSize: "3.4vw", fontWeight: 700, lineHeight: 1.1 }}>
            {slide ? slide.title : "Fly Club results"}
          </div>
          <div style={{ fontSize: "1.7vw", color: "#bbb" }}>
            {slide ? (slide.kind === "event" ? eventTitle : slide.subtitle) : eventTitle}
          </div>
        </div>
        <div style={{ fontSize: "3vw", fontVariantNumeric: "tabular-nums", color: "#f5c400" }}>
          {now.toLocaleTimeString("en-AU", { hour: "2-digit", minute: "2-digit" })}
        </div>
      </div>

      <div style={{ flex: 1, padding: "12px 32px", overflow: "hidden" }}>
        {error && <p style={{ fontSize: "2vw", color: "#f88" }}>{error}</p>}
        {!slide && !error && <p style={{ fontSize: "2.4vw", color: "#bbb" }}>No results to show yet.</p>}
        {slide && slide.kind === "event" && (() => {
          const cd = (r: Res, c: number) =>
            (slide.cards || []).find((x) => x.member_id === r.member_id && x.shoot_class === r.shoot_class && x.card === c);
          const h2: React.CSSProperties = { ...th, fontSize: "1.2vw", padding: "2px 6px", textAlign: "center", borderBottom: "2px solid #f5c400" };
          const c2: React.CSSProperties = { ...td, fontSize: "1.55vw", padding: "4px 6px", textAlign: "center" };
          const sep: React.CSSProperties = { borderLeft: "2px solid #444" };
          return (
            <table style={{ width: "100%", borderCollapse: "collapse", background: "transparent", boxShadow: "none", borderRadius: 0 }}>
              <thead>
                <tr>
                  <th style={{ ...th, fontSize: "1.2vw", borderBottom: "none" }} rowSpan={2}>#</th>
                  <th style={{ ...th, fontSize: "1.2vw", borderBottom: "none" }} rowSpan={2}>Name</th>
                  <th style={{ ...th, fontSize: "1.2vw", borderBottom: "none" }} rowSpan={2}>{isRF ? "Tgt" : "Bay"}</th>
                  {[1, 2, 3, 4, 5].map((c) => (
                    <th key={c} colSpan={3} style={{ ...th, fontSize: "1.3vw", textAlign: "center", borderBottom: "none", ...sep }}>Card {c}</th>
                  ))}
                  <th colSpan={2} style={{ ...th, fontSize: "1.3vw", textAlign: "center", borderBottom: "none", ...sep }}>Total</th>
                </tr>
                <tr>
                  {[1, 2, 3, 4, 5].map((c) => (
                    <Fragment key={c}>
                      <th key={`s${c}`} style={{ ...h2, ...sep }}>S</th><th key={`g${c}`} style={h2}>G</th><th key={`f${c}`} style={h2}>F</th>
                    </Fragment>
                  ))}
                  <th style={{ ...h2, ...sep }}>Score</th><th style={h2}>Flys</th>
                </tr>
              </thead>
              <tbody>
                {(slide.rows as Res[]).map((r, i) => (
                  <tr key={i}>
                    <td style={{ ...td, fontSize: "1.8vw", color: "#f5c400", fontWeight: 700 }}>{r.position}</td>
                    <td style={{ ...td, fontSize: "1.8vw", fontWeight: 600, whiteSpace: "nowrap" }}>{r.name}</td>
                    <td style={{ ...td, fontSize: "1.8vw" }}>{r.bay}</td>
                    {[1, 2, 3, 4, 5].map((c) => {
                      const k = cd(r, c);
                      return (
                        <Fragment key={c}>
                          <td key={`s${c}`} style={{ ...c2, ...sep }}>{k ? k.score : ""}</td>
                          <td key={`g${c}`} style={c2}>{k ? k.group_score : ""}</td>
                          <td key={`f${c}`} style={{ ...c2, color: "#f5c400" }}>{k ? k.flys : ""}</td>
                        </Fragment>
                      );
                    })}
                    <td style={{ ...c2, ...sep, fontSize: "1.9vw", fontWeight: 700, color: "#f5c400" }}>{r.total_points}</td>
                    <td style={{ ...c2, fontSize: "1.9vw", fontWeight: 700 }}>{r.total_flys}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          );
        })()}
        {slide && slide.kind === "season" && (
          <table style={{ width: "100%", borderCollapse: "collapse", background: "transparent", boxShadow: "none", borderRadius: 0 }}>
            <thead>
              <tr>
                <th style={th}>#</th><th style={th}>Name</th>
                <th style={{ ...th, ...num }}>Events</th><th style={{ ...th, ...num }}>Flys</th>
                <th style={{ ...th, ...num }}>Score</th><th style={{ ...th, ...num }}>Group</th>
                <th style={{ ...th, ...num }}>Total</th>
              </tr>
            </thead>
            <tbody>
              {(slide.rows as Rank[]).map((r, i) => (
                <tr key={i}>
                  <td style={{ ...td, color: "#f5c400", fontWeight: 700 }}>{r.position}</td>
                  <td style={{ ...td, fontWeight: 600 }}>{r.name}</td>
                  <td style={{ ...td, ...num }}>{r.events_shot}</td>
                  <td style={{ ...td, ...num, fontWeight: 700, color: "#f5c400" }}>{r.total_flys}</td>
                  <td style={{ ...td, ...num }}>{r.total_score}</td>
                  <td style={{ ...td, ...num }}>{r.total_group}</td>
                  <td style={{ ...td, ...num }}>{r.total_points}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <div style={{ display: "flex", justifyContent: "center", gap: 10, padding: "10px 0 16px" }}>
        {slides.map((_, i) => (
          <span key={i} style={{ width: 14, height: 14, borderRadius: 7, background: i === idx % slides.length ? "#f5c400" : "#444" }} />
        ))}
      </div>
    </div>
  );
}
