"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

const ps = {
  banner: { display: "flex", gap: 10, flexWrap: "wrap", alignItems: "flex-start", background: "#FFFBEB", border: "1px solid #FDE68A", color: "#92400E", padding: "12px 16px", borderRadius: 14, marginBottom: 16, fontSize: "0.86rem", lineHeight: 1.5 },
  toolbar: { display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", margin: "4px 0 10px" },
  tabs: { display: "flex", gap: 4, background: "#EEF2F7", padding: 4, borderRadius: 12 },
  tab: { border: 0, background: "transparent", padding: "8px 14px", borderRadius: 9, fontWeight: 700, fontSize: "0.86rem", cursor: "pointer", fontFamily: "inherit", color: "#475569" },
  tabActive: { background: "#FFFFFF", color: "#1D4ED8", boxShadow: "0 1px 3px rgba(15,23,42,0.12)" },
  seed: { fontSize: "0.78rem", color: "#64748B", fontWeight: 600 },
  branch: { fontWeight: 700, color: "#0F172A", fontSize: "0.86rem" },
  meta: { fontSize: "0.74rem", color: "#94A3B8", marginTop: 2 },
  week: { fontWeight: 500, color: "#94A3B8" },
  pillDiscourse: { display: "inline-block", border: "1px solid #DDD6FE", background: "#F5F3FF", color: "#7C3AED", fontWeight: 700, fontSize: "0.72rem", padding: "3px 9px", borderRadius: 999, whiteSpace: "nowrap" },
  pillLocal: { display: "inline-block", border: "1px solid #99F6E4", background: "#F0FDFA", color: "#0F766E", fontWeight: 700, fontSize: "0.72rem", padding: "3px 9px", borderRadius: 999, whiteSpace: "nowrap" },
  pillOutside: { display: "inline-block", border: "1px solid #C7D2FE", background: "#EEF2FF", color: "#3730A3", fontWeight: 700, fontSize: "0.72rem", padding: "3px 9px", borderRadius: 999, whiteSpace: "nowrap" },
  pillUnfilled: { display: "inline-block", border: "1px solid #FECACA", background: "#FEF2F2", color: "#B91C1C", fontWeight: 700, fontSize: "0.72rem", padding: "3px 9px", borderRadius: 999, whiteSpace: "nowrap" },
  rules: { marginTop: 18, background: "#FFFFFF", border: "1px solid #E5EAF1", borderRadius: 16, padding: "16px 18px", boxShadow: "0 1px 3px rgba(15,23,42,0.05)" },
  ruleGrid: { display: "flex", flexWrap: "wrap", gap: 8, marginTop: 10 },
  ruleChip: { background: "#F8FAFC", border: "1px solid #E5EAF1", borderRadius: 999, padding: "6px 12px", fontSize: "0.78rem", color: "#475569", fontWeight: 600 },
  statGrid: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: 12, marginBottom: 16 },
  stat: { background: "#FFFFFF", border: "1px solid #E5EAF1", borderRadius: 14, padding: "14px 16px", display: "flex", flexDirection: "column", gap: 4, boxShadow: "0 1px 3px rgba(15,23,42,0.05)" },
  statValue: { fontSize: "1.5rem", fontWeight: 800, color: "#0F172A", letterSpacing: "-0.02em", fontVariantNumeric: "tabular-nums", lineHeight: 1.1 },
  statLabel: { fontSize: "0.76rem", fontWeight: 700, color: "#64748B", textTransform: "uppercase", letterSpacing: "0.04em" },
  muted: { color: "#64748B" },
  error: { color: "#DC2626" },
  hint: { fontSize: "0.8rem", color: "#64748B", margin: "0 0 12px", lineHeight: 1.5 },
  select: { minHeight: 44, padding: "9px 13px", border: "1px solid #DBE3EC", borderRadius: 12, background: "#FFFFFF", fontSize: "0.92rem", fontFamily: "inherit", color: "#1F2937", cursor: "pointer" },
  tableWrap: { overflowX: "auto", borderRadius: 16, border: "1px solid #E5EAF1", background: "#FFFFFF", boxShadow: "0 1px 3px rgba(15,23,42,0.05)" },
  table: { width: "100%", borderCollapse: "collapse", fontSize: "0.9rem" },
  th: { textAlign: "left", padding: "13px 16px", fontWeight: 700, fontSize: "0.72rem", textTransform: "uppercase", letterSpacing: "0.05em", color: "#64748B", background: "#F8FAFC", borderBottom: "1px solid #E5EAF1", whiteSpace: "nowrap" },
  td: { padding: "13px 16px", borderBottom: "1px solid #F1F5F9", color: "#1F2937", verticalAlign: "middle" },
  emptyBox: { background: "#FFFFFF", border: "1px dashed #CBD5E1", borderRadius: 14, padding: "28px 20px", textAlign: "center", color: "#64748B", fontSize: "0.92rem" },
};

function shortPlanDate(date) {
  const [, m, d] = String(date).split("-").map(Number);
  return `${d} ${MONTHS[m - 1].slice(0, 3)}`;
}

function planCell(c) {
  if (!c || c.kind === "none") return <span style={ps.muted}>—</span>;
  if (c.kind === "discourse") return <span style={ps.pillDiscourse}>Discourse</span>;
  if (c.kind === "local") {
    const name = c.pracharakName && c.pracharakName !== "Local Pracharak" ? c.pracharakName : null;
    return <span style={ps.pillLocal}>{name ? `Local: ${name}` : "Local Pracharak"}</span>;
  }
  if (c.status === "unfilled") return <span style={ps.pillUnfilled}>Unfilled</span>;
  return <span style={ps.pillOutside}>{c.pracharakName || "Outside"}</span>;
}

export default function SundayPlannerPreview() {
  const router = useRouter();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [monthIdx, setMonthIdx] = useState(0);
  const [sectorId, setSectorId] = useState("");

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError("");
      try {
        const res = await fetch("/api/admin/duty/planner-preview");
        if (res.status === 401) { router.push("/admin/login"); return; }
        const payload = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(payload.error || "Could not load preview");
        if (cancelled) return;
        setData(payload);
        setSectorId(payload.months?.[0]?.sheets?.[0]?.sectorId || "");
      } catch (err) {
        if (!cancelled) setError(err.message || "Network error");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [router]);

  if (loading) return <div style={ps.emptyBox}>Building the Sunday planner preview…</div>;
  if (error) return <div style={ps.emptyBox}><span style={ps.error}>{error}</span></div>;
  if (!data) return null;

  const month = data.months[monthIdx];
  const sheet = month?.sheets.find((x) => x.sectorId === sectorId) || month?.sheets[0];
  const sum = month?.summary;

  return (
    <>
      <div style={ps.banner}>
        <strong>Preview only.</strong>
        <span>
          Deterministic mock data (seed {data.seed}) built from the real sector names and pracharak
          records. Nothing is written to the database. The Sunday planner is not yet wired to live
          generation.
        </span>
      </div>

      {sum && (
        <div style={ps.statGrid}>
          <div style={ps.stat}><span style={ps.statValue}>{sum.branches}</span><span style={ps.statLabel}>Branches</span></div>
          <div style={ps.stat}><span style={ps.statValue}>{sum.outsideFilled}<span style={ps.muted}> / {sum.outsideSlots}</span></span><span style={ps.statLabel}>Outside filled</span></div>
          <div style={ps.stat}><span style={{ ...ps.statValue, color: sum.outsideUnfilled ? "#B45309" : "#15803D" }}>{sum.outsideUnfilled}</span><span style={ps.statLabel}>Unfilled</span></div>
          <div style={ps.stat}><span style={ps.statValue}>{sum.distribution[0]}</span><span style={ps.statLabel}>0 outside</span></div>
          <div style={ps.stat}><span style={ps.statValue}>{sum.distribution[1]}</span><span style={ps.statLabel}>1 outside</span></div>
          <div style={ps.stat}><span style={ps.statValue}>{sum.distribution[2]}</span><span style={ps.statLabel}>2 outside</span></div>
        </div>
      )}


      <div style={ps.toolbar}>
        <div style={ps.tabs}>
          {data.months.map((m, i) => (
            <button key={m.monthKey} type="button" onClick={() => setMonthIdx(i)} style={{ ...ps.tab, ...(monthIdx === i ? ps.tabActive : {}) }}>
              {m.label}
            </button>
          ))}
        </div>
        <select value={sheet?.sectorId || ""} onChange={(e) => setSectorId(e.target.value)} style={ps.select} aria-label="Sector">
          {month?.sheets.map((x) => <option key={x.sectorId} value={x.sectorId}>{x.sectorName} ({x.rows.length})</option>)}
        </select>
        <span style={ps.seed}>Seed {data.seed} · {month?.sundays.length} Sundays</span>
      </div>

      {sum && (
        <p style={ps.hint}>
          Planned outside duties: 0={sum.plannedDistribution[0]} · 1={sum.plannedDistribution[1]} · 2={sum.plannedDistribution[2]}.
          {" "}Branches without a first outside duty: {sum.branchesWithoutFirstOutside}.
          {" "}Local slots: {sum.localSlots} (always Local Pracharak).
        </p>
      )}

      {!sheet ? (
        <div style={ps.emptyBox}>No sector sheet available.</div>
      ) : (
        <div style={ps.tableWrap}>
          <table style={ps.table}>
            <thead>
              <tr>
                <th style={ps.th}>Branch</th>
                {month.sundays.map((d) => (
                  <th key={d.date} style={ps.th}>{shortPlanDate(d.date)}<span style={ps.week}> · W{d.weekOfMonth}</span></th>
                ))}
                <th style={ps.th}>Outside</th>
              </tr>
            </thead>
            <tbody>
              {sheet.rows.map((row) => (
                <tr key={row.branchId}>
                  <td style={ps.td}>
                    <div style={ps.branch}>{row.branchName}</div>
                    <div style={ps.meta}>{row.language ? `Language: ${row.language}` : "No language restriction"}</div>
                  </td>
                  {row.cells.map((c) => <td key={c.date} style={ps.td}>{planCell(c)}</td>)}
                  <td style={ps.td}><strong>{row.outsideFilled}</strong></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div style={ps.rules}>
        <span style={ps.statLabel}>Planner rules</span>
        <div style={ps.ruleGrid}>
          {[
            "1st Sunday: discourse, no pracharak",
            "5 Sundays: 2L · 3O · 4L · 5O",
            "4 Sundays: L-O-L or O-L-O",
            "Every branch gets a first outside duty before any second",
            "O-L-O (second) goes to fewest last-3-month outside duties",
            "Local slots never need a pracharak record and never show Unfilled",
            "Unfilled only for a missing first or a planned second that fails",
            "Hard limits: max/week, max/month, unavailable dates, one per Sunday, language",
            "Sector-level satsang = one slot per Sunday, never one per branch",
          ].map((rule) => <span key={rule} style={ps.ruleChip}>{rule}</span>)}
        </div>
      </div>
    </>
  );
}

