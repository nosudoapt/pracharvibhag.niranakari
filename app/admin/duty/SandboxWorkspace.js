"use client";

import { useState, useEffect, useMemo } from "react";
import {
  createDefaultSandbox,
  createDemoSandbox,
  loadSandbox,
  saveSandbox,
  resetSandbox,
  generateSandboxMonth,
  sandboxQuality,
  sandboxUnavailable,
  newId,
  DAY_LABELS,
  CATEGORY_LABELS,
} from "../../../lib/duty-sandbox.js";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const LANGUAGES = [
  { value: "hindi", label: "Hindi" },
  { value: "punjabi", label: "Punjabi" },
  { value: "english", label: "English" },
  { value: "general", label: "General (any)" },
];
const CATEGORIES = Object.entries(CATEGORY_LABELS).map(([value, label]) => ({ value, label }));
const DAYS = DAY_LABELS.map((label, value) => ({ value, label }));

const ws = {
  banner: { display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", background: "#FFFBEB", border: "1px solid #FDE68A", color: "#92400E", padding: "12px 16px", borderRadius: 14, marginBottom: 16, fontSize: "0.86rem", lineHeight: 1.5 },
  toolbar: { display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", margin: "4px 0 14px" },
  tabs: { display: "flex", gap: 4, background: "#EEF2F7", padding: 4, borderRadius: 12 },
  tab: { border: 0, background: "transparent", padding: "8px 14px", borderRadius: 9, fontWeight: 700, fontSize: "0.86rem", cursor: "pointer", fontFamily: "inherit", color: "#475569" },
  tabActive: { background: "#FFFFFF", color: "#1D4ED8", boxShadow: "0 1px 3px rgba(15,23,42,0.12)" },
  card: { background: "#FFFFFF", border: "1px solid #E5EAF1", borderRadius: 16, padding: "16px 18px", marginBottom: 16, boxShadow: "0 1px 3px rgba(15,23,42,0.05)" },
  cardHead: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap", marginBottom: 12 },
  cardTitle: { margin: 0, fontSize: "1rem", fontWeight: 800, color: "#0F172A" },
  grid: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 10 },
  field: { display: "flex", flexDirection: "column", gap: 5 },
  label: { fontSize: "0.74rem", fontWeight: 800, color: "#64748B", textTransform: "uppercase", letterSpacing: "0.04em" },
  input: { minHeight: 40, padding: "8px 11px", border: "1px solid #DBE3EC", borderRadius: 10, background: "#FFFFFF", fontSize: "0.9rem", fontFamily: "inherit", color: "#1F2937", outline: "none", width: "100%" },
  select: { minHeight: 40, padding: "8px 11px", border: "1px solid #DBE3EC", borderRadius: 10, background: "#FFFFFF", fontSize: "0.9rem", fontFamily: "inherit", color: "#1F2937", cursor: "pointer", width: "100%" },
  btn: { display: "inline-flex", alignItems: "center", gap: 7, minHeight: 40, padding: "0 15px", border: "1px solid transparent", borderRadius: 10, fontWeight: 700, cursor: "pointer", color: "#FFFFFF", background: "linear-gradient(135deg, #2563EB, #1D4ED8)", fontFamily: "inherit", fontSize: "0.86rem" },
  btnGhost: { display: "inline-flex", alignItems: "center", gap: 7, minHeight: 40, padding: "0 14px", border: "1px solid #DBE3EC", borderRadius: 10, background: "#FFFFFF", color: "#334155", fontWeight: 700, fontSize: "0.86rem", cursor: "pointer", fontFamily: "inherit" },
  btnDanger: { border: "1px solid #FECACA", background: "#FEF2F2", color: "#B91C1C", fontWeight: 700, fontSize: "0.78rem", padding: "6px 11px", borderRadius: 9, cursor: "pointer", fontFamily: "inherit" },
  statGrid: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: 12, marginBottom: 16 },
  stat: { background: "#FFFFFF", border: "1px solid #E5EAF1", borderRadius: 14, padding: "14px 16px", display: "flex", flexDirection: "column", gap: 4, boxShadow: "0 1px 3px rgba(15,23,42,0.05)" },
  statValue: { fontSize: "1.5rem", fontWeight: 800, color: "#0F172A", letterSpacing: "-0.02em", fontVariantNumeric: "tabular-nums", lineHeight: 1.1 },
  statLabel: { fontSize: "0.74rem", fontWeight: 700, color: "#64748B", textTransform: "uppercase", letterSpacing: "0.04em" },
  tableWrap: { overflowX: "auto", borderRadius: 14, border: "1px solid #E5EAF1", background: "#FFFFFF" },
  table: { width: "100%", borderCollapse: "collapse", fontSize: "0.86rem" },
  th: { textAlign: "left", padding: "11px 14px", fontWeight: 700, fontSize: "0.7rem", textTransform: "uppercase", letterSpacing: "0.05em", color: "#64748B", background: "#F8FAFC", borderBottom: "1px solid #E5EAF1", whiteSpace: "nowrap" },
  td: { padding: "11px 14px", borderBottom: "1px solid #F1F5F9", color: "#1F2937", verticalAlign: "middle" },
  muted: { color: "#64748B" },
  hint: { fontSize: "0.8rem", color: "#64748B", margin: "0 0 12px", lineHeight: 1.5 },
  empty: { background: "#FFFFFF", border: "1px dashed #CBD5E1", borderRadius: 14, padding: "24px 18px", textAlign: "center", color: "#64748B", fontSize: "0.9rem" },
};

Object.assign(ws, {
  pillDiscourse: { display: "inline-block", border: "1px solid #DDD6FE", background: "#F5F3FF", color: "#7C3AED", fontWeight: 700, fontSize: "0.7rem", padding: "3px 8px", borderRadius: 999, whiteSpace: "nowrap" },
  pillLocal: { display: "inline-block", border: "1px solid #99F6E4", background: "#F0FDFA", color: "#0F766E", fontWeight: 700, fontSize: "0.7rem", padding: "3px 8px", borderRadius: 999, whiteSpace: "nowrap" },
  pillOutside: { display: "inline-block", border: "1px solid #C7D2FE", background: "#EEF2FF", color: "#3730A3", fontWeight: 700, fontSize: "0.7rem", padding: "3px 8px", borderRadius: 999, whiteSpace: "nowrap" },
  pillUnfilled: { display: "inline-block", border: "1px solid #FECACA", background: "#FEF2F2", color: "#B91C1C", fontWeight: 700, fontSize: "0.7rem", padding: "3px 8px", borderRadius: 999, whiteSpace: "nowrap" },
  pillError: { display: "inline-block", border: "1px solid #FECACA", background: "#FEF2F2", color: "#B91C1C", fontWeight: 700, fontSize: "0.7rem", padding: "3px 8px", borderRadius: 999, whiteSpace: "nowrap" },
  pillWarn: { display: "inline-block", border: "1px solid #FDE68A", background: "#FFFBEB", color: "#B45309", fontWeight: 700, fontSize: "0.7rem", padding: "3px 8px", borderRadius: 999, whiteSpace: "nowrap" },
  pillInfo: { display: "inline-block", border: "1px solid #BAE6FD", background: "#F0F9FF", color: "#0369A1", fontWeight: 700, fontSize: "0.7rem", padding: "3px 8px", borderRadius: 999, whiteSpace: "nowrap" },
  branchCard: { border: "1px solid #E5EAF1", borderRadius: 14, background: "#FFFFFF", padding: "14px 16px", marginBottom: 12 },
  branchHead: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" },
  branchName: { fontWeight: 800, color: "#0F172A", fontSize: "0.96rem" },
  branchMeta: { fontSize: "0.78rem", color: "#64748B", marginTop: 2 },
  chips: { display: "flex", flexWrap: "wrap", gap: 6 },
  checkRow: { display: "flex", alignItems: "center", gap: 6, fontSize: "0.82rem", color: "#334155" },
});

function shortDate(date) {
  const [, m, d] = String(date).split("-").map(Number);
  return `${d} ${MONTHS[m - 1].slice(0, 3)}`;
}
function formatUnavailable(list) {
  return (list || [])
    .map((u) => (typeof u === "string" ? u : u?.startDate ? `${u.startDate}..${u.endDate || u.startDate}` : ""))
    .filter(Boolean)
    .join(", ");
}
function parseUnavailable(text) {
  const out = [];
  for (const part of String(text || "").split(/[,\n]/)) {
    const t = part.trim();
    if (!t) continue;
    if (t.includes("..")) {
      const [startDate, endDate] = t.split("..").map((x) => x.trim());
      if (/^\d{4}-\d{2}-\d{2}$/.test(startDate) && /^\d{4}-\d{2}-\d{2}$/.test(endDate || startDate)) {
        out.push({ startDate, endDate: endDate || startDate });
      }
    } else if (/^\d{4}-\d{2}-\d{2}$/.test(t)) {
      out.push({ startDate: t, endDate: t });
    }
  }
  return out;
}
function dutyPill(a) {
  if (!a) return null;
  if (a.kind === "discourse") return <span style={ws.pillDiscourse}>Discourse</span>;
  if (a.kind === "local") return <span style={ws.pillLocal}>{a.pracharakName || "Local Pracharak"}</span>;
  if (a.status === "unfilled") return <span style={ws.pillUnfilled}>Unfilled</span>;
  return <span style={ws.pillOutside}>{a.pracharakName || "Outside"}</span>;
}
function Field({ label, children }) {
  return (
    <label style={ws.field}>
      <span style={ws.label}>{label}</span>
      {children}
    </label>
  );
}


export default function SandboxWorkspace({ view = "plan" }) {
  const [sandbox, setSandbox] = useState(null);
  const [tab, setTab] = useState("duty");
  const [year, setYear] = useState(2027);
  const [month, setMonth] = useState(1);
  const [plan, setPlan] = useState(null);
  const [sundaySector, setSundaySector] = useState("");

  const [sectorForm, setSectorForm] = useState({ name: "" });
  const [branchForm, setBranchForm] = useState({
    name: "", code: "", sectorId: "", city: "", language: "",
    localPracharakName: "", outsideCountLast3Months: 0,
  });
  const [satsangForm, setSatsangForm] = useState({
    branchId: "", name: "", category: "general", dayOfWeek: 0, time: "10:00",
    language: "", rating: 1, localPracharakName: "",
  });
  const [pForm, setPForm] = useState({
    name: "", contact: "", sectorId: "", languages: ["general"],
    maxPerWeek: 1, maxPerMonth: 4, unavailableText: "", recentOutsideCount: 0,
  });
  const [prefForm, setPrefForm] = useState({
    pracharakId: "", sectorId: "", days: [0], weeks: [1, 2, 3, 4, 5], times: [],
  });

  useEffect(() => { setSandbox(loadSandbox()); }, []);
  useEffect(() => { if (sandbox) saveSandbox(sandbox); }, [sandbox]);
  useEffect(() => {
    setTab(view === "plan" ? "duty" : view === "masters" ? "branches" : "quality");
  }, [view]);

  const quality = useMemo(() => (sandbox ? sandboxQuality(sandbox) : null), [sandbox]);
  const unavailable = useMemo(() => (sandbox ? sandboxUnavailable(sandbox) : []), [sandbox]);

  if (!sandbox) return <div style={ws.empty}>Loading sandbox…</div>;

  const toggle = (arr, v) => (arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]);

  const addSector = () => {
    const name = sectorForm.name.trim();
    if (!name) return;
    setSandbox((p) => ({ ...p, sectors: [...p.sectors, { id: newId("sec"), name }] }));
    setSectorForm({ name: "" });
  };
  const addBranch = () => {
    const name = branchForm.name.trim();
    if (!name) return;
    const b = {
      id: newId("br"), name, code: branchForm.code.trim(),
      sectorId: branchForm.sectorId || sandbox.sectors[0]?.id || "",
      city: branchForm.city.trim(), language: branchForm.language || "",
      localPracharakName: branchForm.localPracharakName.trim(),
      outsideCountLast3Months: Number(branchForm.outsideCountLast3Months) || 0, contact: "",
    };
    setSandbox((p) => ({ ...p, branches: [...p.branches, b] }));
    setBranchForm({ name: "", code: "", sectorId: branchForm.sectorId, city: "", language: "", localPracharakName: "", outsideCountLast3Months: 0 });
    setPlan(null);
  };
  const deleteBranch = (id) => {
    setSandbox((p) => ({
      ...p,
      branches: p.branches.filter((b) => b.id !== id),
      satsangs: p.satsangs.filter((s) => s.branchId !== id),
    }));
    setPlan(null);
  };
  const addSatsang = () => {
    const name = satsangForm.name.trim();
    if (!name || !satsangForm.branchId) return;
    const s = {
      id: newId("sat"), branchId: satsangForm.branchId, name,
      category: satsangForm.category, dayOfWeek: Number(satsangForm.dayOfWeek),
      time: satsangForm.time || "", language: satsangForm.language || "",
      rating: Number(satsangForm.rating) || 2,
      localPracharakName: satsangForm.localPracharakName.trim(),
    };
    setSandbox((p) => ({ ...p, satsangs: [...p.satsangs, s] }));
    setSatsangForm({ ...satsangForm, name: "", localPracharakName: "" });
    setPlan(null);
  };
  const deleteSatsang = (id) => {
    setSandbox((p) => ({ ...p, satsangs: p.satsangs.filter((s) => s.id !== id) }));
    setPlan(null);
  };
  const addPracharak = () => {
    const name = pForm.name.trim();
    if (!name) return;
    const pr = {
      id: newId("pr"), name, contact: pForm.contact.trim(),
      sectorId: pForm.sectorId || sandbox.sectors[0]?.id || "",
      languages: pForm.languages.length ? pForm.languages : ["general"],
      maxPerWeek: Number(pForm.maxPerWeek) || 1,
      maxPerMonth: Number(pForm.maxPerMonth) || 4,
      unavailable: parseUnavailable(pForm.unavailableText),
      recentOutsideCount: Number(pForm.recentOutsideCount) || 0,
      isActive: true,
    };
    setSandbox((p) => ({ ...p, pracharaks: [...p.pracharaks, pr] }));
    setPForm({ name: "", contact: "", sectorId: pForm.sectorId, languages: ["general"], maxPerWeek: 1, maxPerMonth: 4, unavailableText: "", recentOutsideCount: 0 });
    setPlan(null);
  };
  const deletePracharak = (id) => {
    setSandbox((p) => ({ ...p, pracharaks: p.pracharaks.filter((x) => x.id !== id), preferences: p.preferences.filter((x) => x.pracharakId !== id) }));
    setPlan(null);
  };
  const addPreference = () => {
    if (!prefForm.pracharakId) return;
    const pref = {
      id: newId("pref"), pracharakId: prefForm.pracharakId,
      sectorIds: prefForm.sectorId ? [prefForm.sectorId] : [],
      days: prefForm.days, weeks: prefForm.weeks, times: prefForm.times,
    };
    setSandbox((p) => ({ ...p, preferences: [...p.preferences, pref] }));
    setPrefForm({ ...prefForm, days: [0], weeks: [1, 2, 3, 4, 5], times: [] });
  };
  const deletePreference = (id) => {
    setSandbox((p) => ({ ...p, preferences: p.preferences.filter((x) => x.id !== id) }));
  };
  const generate = () => {
    setPlan(generateSandboxMonth(sandbox, { year: Number(year), month: Number(month), seed: 20270101 }));
  };
  const loadDemo = () => { setSandbox(createDemoSandbox()); setPlan(null); };
  const resetAll = () => { resetSandbox(); setSandbox(createDefaultSandbox()); setPlan(null); };
  const sectorName = (id) => sandbox.sectors.find((s) => s.id === id)?.name || "—";
  const branchName = (id) => sandbox.branches.find((b) => b.id === id)?.name || "—";
  const pracharakName = (id) => sandbox.pracharaks.find((p) => p.id === id)?.name || "—";


  const renderPlan = () => {
    const sectorsWithBranches = sandbox.sectors.filter((s) => sandbox.branches.some((b) => b.sectorId === s.id));
    const sec = sandbox.sectors.find((s) => s.id === sundaySector) || sectorsWithBranches[0];
    const byAssign = new Map((plan?.sundayPlan?.assignments || []).map((a) => [`${a.branchId}|${a.date}`, a]));
    const sum = plan?.summary;

    return (
      <>
        <div style={ws.toolbar}>
          <div style={ws.tabs}>
            <button type="button" onClick={() => setTab("duty")} style={{ ...ws.tab, ...(tab === "duty" ? ws.tabActive : {}) }}>Duty List</button>
            <button type="button" onClick={() => setTab("sunday")} style={{ ...ws.tab, ...(tab === "sunday" ? ws.tabActive : {}) }}>Sunday Planner</button>
          </div>
          <select value={month} onChange={(e) => setMonth(Number(e.target.value))} style={{ ...ws.select, width: 140 }} aria-label="Month">
            {MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
          </select>
          <input type="number" value={year} min={2000} max={2100} onChange={(e) => setYear(Number(e.target.value))} style={{ ...ws.input, width: 100 }} aria-label="Year" />
          <button type="button" onClick={generate} style={ws.btn}>Generate duty list</button>
        </div>

        {!plan ? (
          <div style={ws.empty}>Add branches, satsangs and pracharaks in Master Data, then click <strong>Generate duty list</strong>.</div>
        ) : (
          <>
            <div style={ws.statGrid}>
              <div style={ws.stat}><span style={ws.statValue}>{sum.total}</span><span style={ws.statLabel}>Total duties</span></div>
              <div style={ws.stat}><span style={ws.statValue}>{sum.outsideFilled}<span style={ws.muted}> / {sum.outside}</span></span><span style={ws.statLabel}>Outside filled</span></div>
              <div style={ws.stat}><span style={{ ...ws.statValue, color: sum.unfilled ? "#B45309" : "#15803D" }}>{sum.unfilled}</span><span style={ws.statLabel}>Unfilled</span></div>
              <div style={ws.stat}><span style={ws.statValue}>{sum.distribution[0]}</span><span style={ws.statLabel}>0 outside</span></div>
              <div style={ws.stat}><span style={ws.statValue}>{sum.distribution[1]}</span><span style={ws.statLabel}>1 outside</span></div>
              <div style={ws.stat}><span style={ws.statValue}>{sum.distribution[2]}</span><span style={ws.statLabel}>2 outside</span></div>
            </div>
            <p style={ws.hint}>
              {plan.monthKey} · Discourse {sum.discourse} · Local {sum.local} · Outside filled {sum.outsideFilled}/{sum.outside} · Unfilled {sum.unfilled}
            </p>

            {tab === "duty" ? (
              <div style={ws.tableWrap}>
                <table style={ws.table}>
                  <thead>
                    <tr><th style={ws.th}>Date</th><th style={ws.th}>Branch</th><th style={ws.th}>Satsang</th><th style={ws.th}>Category</th><th style={ws.th}>Duty</th><th style={ws.th}>Source</th></tr>
                  </thead>
                  <tbody>
                    {plan.assignments.map((a, i) => (
                      <tr key={`${a.date}|${a.satsangId}|${a.branchId}|${i}`}>
                        <td style={ws.td}>{shortDate(a.date)}</td>
                        <td style={ws.td}>{a.branchName}</td>
                        <td style={ws.td}>{a.satsangName}</td>
                        <td style={ws.td}>{CATEGORY_LABELS[a.category] || a.category}</td>
                        <td style={ws.td}>{dutyPill(a)}</td>
                        <td style={ws.td}><span style={ws.muted}>{a.source === "sunday_rule" ? "Sunday rule" : "Other satsang"}</span></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <>
                <div style={ws.toolbar}>
                  <select value={sec?.id || ""} onChange={(e) => setSundaySector(e.target.value)} style={{ ...ws.select, width: 220 }} aria-label="Sector">
                    {sectorsWithBranches.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </select>
                </div>
                {!sec ? (
                  <div style={ws.empty}>No sector with branches yet.</div>
                ) : (
                  <div style={ws.tableWrap}>
                    <table style={ws.table}>
                      <thead>
                        <tr>
                          <th style={ws.th}>Branch</th>
                          {plan.sundays.map((d) => <th key={d.date} style={ws.th}>{shortDate(d.date)} · W{d.weekOfMonth}</th>)}
                          <th style={ws.th}>Outside</th>
                        </tr>
                      </thead>
                      <tbody>
                        {plan.summary.byBranch.filter((b) => b.sectorId === sec.id).map((b) => (
                          <tr key={b.branchId}>
                            <td style={ws.td}>
                              <div style={{ fontWeight: 700 }}>{b.branchName}</div>
                              <div style={{ fontSize: "0.74rem", color: "#94A3B8" }}>{b.language ? `Language: ${b.language}` : "No language restriction"}</div>
                            </td>
                            {plan.sundays.map((d) => <td key={d.date} style={ws.td}>{dutyPill(byAssign.get(`${b.branchId}|${d.date}`)) || <span style={ws.muted}>—</span>}</td>)}
                            <td style={ws.td}><strong>{b.outsideFilled}</strong></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </>
            )}
          </>
        )}
      </>
    );
  };


  const renderSectorAndBranchForm = () => (
    <>
      <div style={ws.card}>
        <div style={ws.cardHead}><h3 style={ws.cardTitle}>Add sector</h3></div>
        <div style={ws.grid}>
          <Field label="Sector name">
            <input style={ws.input} value={sectorForm.name} onChange={(e) => setSectorForm({ name: e.target.value })} placeholder="e.g. North" />
          </Field>
          <div style={{ alignSelf: "end" }}><button type="button" style={ws.btn} onClick={addSector}>Add sector</button></div>
        </div>
      </div>

      <div style={ws.card}>
        <div style={ws.cardHead}><h3 style={ws.cardTitle}>Add branch</h3></div>
        <div style={ws.grid}>
          <Field label="Branch name"><input style={ws.input} value={branchForm.name} onChange={(e) => setBranchForm({ ...branchForm, name: e.target.value })} /></Field>
          <Field label="Branch code"><input style={ws.input} value={branchForm.code} onChange={(e) => setBranchForm({ ...branchForm, code: e.target.value })} /></Field>
          <Field label="Sector">
            <select style={ws.select} value={branchForm.sectorId} onChange={(e) => setBranchForm({ ...branchForm, sectorId: e.target.value })}>
              <option value="">Select sector</option>
              {sandbox.sectors.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </Field>
          <Field label="City"><input style={ws.input} value={branchForm.city} onChange={(e) => setBranchForm({ ...branchForm, city: e.target.value })} /></Field>
          <Field label="Language">
            <select style={ws.select} value={branchForm.language} onChange={(e) => setBranchForm({ ...branchForm, language: e.target.value })}>
              <option value="">No restriction</option>
              {LANGUAGES.map((l) => <option key={l.value} value={l.value}>{l.label}</option>)}
            </select>
          </Field>
          <Field label="Local pracharak name">
            <input style={ws.input} list="sandbox-pracharak-names" value={branchForm.localPracharakName} onChange={(e) => setBranchForm({ ...branchForm, localPracharakName: e.target.value })} placeholder="Name or pick from master" />
          </Field>
          <Field label="Outside duties last 3 months">
            <input type="number" min={0} style={ws.input} value={branchForm.outsideCountLast3Months} onChange={(e) => setBranchForm({ ...branchForm, outsideCountLast3Months: e.target.value })} />
          </Field>
        </div>
        <div style={{ marginTop: 10 }}><button type="button" style={ws.btn} onClick={addBranch}>Add branch</button></div>
      </div>
    </>
  );


  const renderBranchList = () => (
    sandbox.branches.length === 0 ? (
      <div style={ws.empty}>No branches yet.</div>
    ) : (
      sandbox.branches.map((b) => {
        const own = sandbox.satsangs.filter((s) => s.branchId === b.id);
        return (
          <div key={b.id} style={ws.branchCard}>
            <div style={ws.branchHead}>
              <div>
                <div style={ws.branchName}>{b.name} <span style={ws.muted}>· {b.code || "no code"}</span></div>
                <div style={ws.branchMeta}>{sectorName(b.sectorId)} · {b.city || "—"} · Local: {b.localPracharakName || "not set"} · History: {b.outsideCountLast3Months || 0}</div>
              </div>
              <button type="button" style={ws.btnDanger} onClick={() => deleteBranch(b.id)}>Delete branch</button>
            </div>
            {own.length === 0 ? (
              <p style={{ ...ws.hint, margin: "10px 0 0" }}>No satsangs yet for this branch.</p>
            ) : (
              <div style={{ ...ws.tableWrap, marginTop: 10 }}>
                <table style={ws.table}>
                  <thead><tr><th style={ws.th}>Satsang</th><th style={ws.th}>Category</th><th style={ws.th}>Day / time</th><th style={ws.th}>Language</th><th style={ws.th}>Local pracharak</th><th style={ws.th} /></tr></thead>
                  <tbody>
                    {own.map((s) => (
                      <tr key={s.id}>
                        <td style={ws.td}><strong>{s.name}</strong></td>
                        <td style={ws.td}>{CATEGORY_LABELS[s.category] || s.category}</td>
                        <td style={ws.td}>{DAY_LABELS[Number(s.dayOfWeek)]} · {s.time || "—"}</td>
                        <td style={ws.td}>{s.language || "any"}</td>
                        <td style={ws.td}>{s.localPracharakName || b.localPracharakName || "—"}</td>
                        <td style={ws.td}><button type="button" style={ws.btnDanger} onClick={() => deleteSatsang(s.id)}>Delete</button></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        );
      })
    )
  );


  const renderSatsangForm = () => (
    <div style={ws.card}>
      <div style={ws.cardHead}><h3 style={ws.cardTitle}>Add satsang</h3></div>
      <div style={ws.grid}>
        <Field label="Branch">
          <select style={ws.select} value={satsangForm.branchId} onChange={(e) => setSatsangForm({ ...satsangForm, branchId: e.target.value })}>
            <option value="">Select branch</option>
            {sandbox.branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
        </Field>
        <Field label="Satsang name"><input style={ws.input} value={satsangForm.name} onChange={(e) => setSatsangForm({ ...satsangForm, name: e.target.value })} /></Field>
        <Field label="Category">
          <select style={ws.select} value={satsangForm.category} onChange={(e) => setSatsangForm({ ...satsangForm, category: e.target.value })}>
            {CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
          </select>
        </Field>
        <Field label="Day">
          <select style={ws.select} value={satsangForm.dayOfWeek} onChange={(e) => setSatsangForm({ ...satsangForm, dayOfWeek: Number(e.target.value) })}>
            {DAYS.map((d) => <option key={d.value} value={d.value}>{d.label}</option>)}
          </select>
        </Field>
        <Field label="Time"><input type="time" style={ws.input} value={satsangForm.time} onChange={(e) => setSatsangForm({ ...satsangForm, time: e.target.value })} /></Field>
        <Field label="Language">
          <select style={ws.select} value={satsangForm.language} onChange={(e) => setSatsangForm({ ...satsangForm, language: e.target.value })}>
            <option value="">No restriction</option>
            {LANGUAGES.map((l) => <option key={l.value} value={l.value}>{l.label}</option>)}
          </select>
        </Field>
        <Field label="Local pracharak name">
          <input style={ws.input} list="sandbox-pracharak-names" value={satsangForm.localPracharakName} onChange={(e) => setSatsangForm({ ...satsangForm, localPracharakName: e.target.value })} />
        </Field>
        <Field label="Rating">
          <select style={ws.select} value={satsangForm.rating} onChange={(e) => setSatsangForm({ ...satsangForm, rating: Number(e.target.value) })}>
            <option value={1}>1 · Most important</option><option value={2}>2 · Normal</option><option value={3}>3 · Small</option>
          </select>
        </Field>
      </div>
      <div style={{ marginTop: 10 }}><button type="button" style={ws.btn} onClick={addSatsang}>Add satsang</button></div>
    </div>
  );

  const renderBranches = () => (
    <>
      {renderSectorAndBranchForm()}
      {renderBranchList()}
      {renderSatsangForm()}
    </>
  );


  const renderPracharaks = () => (
    <>
      <div style={ws.card}>
        <div style={ws.cardHead}><h3 style={ws.cardTitle}>Add pracharak</h3></div>
        <div style={ws.grid}>
          <Field label="Name"><input style={ws.input} value={pForm.name} onChange={(e) => setPForm({ ...pForm, name: e.target.value })} /></Field>
          <Field label="Contact"><input style={ws.input} value={pForm.contact} onChange={(e) => setPForm({ ...pForm, contact: e.target.value })} /></Field>
          <Field label="Sector">
            <select style={ws.select} value={pForm.sectorId} onChange={(e) => setPForm({ ...pForm, sectorId: e.target.value })}>
              <option value="">Select sector</option>
              {sandbox.sectors.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </Field>
          <Field label="Max per week"><input type="number" min={1} style={ws.input} value={pForm.maxPerWeek} onChange={(e) => setPForm({ ...pForm, maxPerWeek: e.target.value })} /></Field>
          <Field label="Max per month"><input type="number" min={1} style={ws.input} value={pForm.maxPerMonth} onChange={(e) => setPForm({ ...pForm, maxPerMonth: e.target.value })} /></Field>
          <Field label="Recent outside count"><input type="number" min={0} style={ws.input} value={pForm.recentOutsideCount} onChange={(e) => setPForm({ ...pForm, recentOutsideCount: e.target.value })} /></Field>
          <Field label="Unavailable dates (YYYY-MM-DD, ranges start..end)">
            <input style={ws.input} value={pForm.unavailableText} onChange={(e) => setPForm({ ...pForm, unavailableText: e.target.value })} placeholder="2027-01-31, 2027-02-14..2027-02-21" />
          </Field>
        </div>
        <div style={{ ...ws.chips, marginTop: 10 }}>
          {LANGUAGES.map((l) => (
            <label key={l.value} style={ws.checkRow}>
              <input type="checkbox" checked={pForm.languages.includes(l.value)} onChange={() => setPForm({ ...pForm, languages: toggle(pForm.languages, l.value) })} />
              {l.label}
            </label>
          ))}
        </div>
        <div style={{ marginTop: 10 }}><button type="button" style={ws.btn} onClick={addPracharak}>Add pracharak</button></div>
      </div>

      {sandbox.pracharaks.length === 0 ? (
        <div style={ws.empty}>No pracharaks yet.</div>
      ) : (
        <div style={ws.tableWrap}>
          <table style={ws.table}>
            <thead><tr><th style={ws.th}>Name</th><th style={ws.th}>Sector</th><th style={ws.th}>Languages</th><th style={ws.th}>Limits</th><th style={ws.th}>Unavailable</th><th style={ws.th}>Recent</th><th style={ws.th} /></tr></thead>
            <tbody>
              {sandbox.pracharaks.map((p) => (
                <tr key={p.id}>
                  <td style={ws.td}><strong>{p.name}</strong><div style={{ fontSize: "0.74rem", color: "#94A3B8" }}>{p.contact || "—"}</div></td>
                  <td style={ws.td}>{sectorName(p.sectorId)}</td>
                  <td style={ws.td}>{(p.languages || []).join(", ") || "—"}</td>
                  <td style={ws.td}>{p.maxPerWeek}/wk · {p.maxPerMonth}/mo</td>
                  <td style={ws.td}>{formatUnavailable(p.unavailable) || "—"}</td>
                  <td style={ws.td}>{p.recentOutsideCount || 0}</td>
                  <td style={ws.td}><button type="button" style={ws.btnDanger} onClick={() => deletePracharak(p.id)}>Delete</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );


  const renderPreferences = () => (
    <>
      <div style={ws.card}>
        <div style={ws.cardHead}><h3 style={ws.cardTitle}>Add preference set</h3></div>
        <div style={ws.grid}>
          <Field label="Pracharak">
            <select style={ws.select} value={prefForm.pracharakId} onChange={(e) => setPrefForm({ ...prefForm, pracharakId: e.target.value })}>
              <option value="">Select pracharak</option>
              {sandbox.pracharaks.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </Field>
          <Field label="Preferred sector">
            <select style={ws.select} value={prefForm.sectorId} onChange={(e) => setPrefForm({ ...prefForm, sectorId: e.target.value })}>
              <option value="">Any sector</option>
              {sandbox.sectors.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </Field>
        </div>
        <div style={{ marginTop: 10 }}>
          <span style={ws.label}>Days</span>
          <div style={{ ...ws.chips, marginTop: 6 }}>
            {DAYS.map((d) => (
              <label key={d.value} style={ws.checkRow}>
                <input type="checkbox" checked={prefForm.days.includes(d.value)} onChange={() => setPrefForm({ ...prefForm, days: toggle(prefForm.days, d.value) })} />
                {d.label.slice(0, 3)}
              </label>
            ))}
          </div>
        </div>
        <div style={{ marginTop: 10 }}>
          <span style={ws.label}>Weeks of month</span>
          <div style={{ ...ws.chips, marginTop: 6 }}>
            {[1, 2, 3, 4, 5].map((w) => (
              <label key={w} style={ws.checkRow}>
                <input type="checkbox" checked={prefForm.weeks.includes(w)} onChange={() => setPrefForm({ ...prefForm, weeks: toggle(prefForm.weeks, w) })} />
                Week {w}
              </label>
            ))}
          </div>
        </div>
        <div style={{ marginTop: 10 }}><button type="button" style={ws.btn} onClick={addPreference}>Add preference</button></div>
      </div>

      {sandbox.preferences.length === 0 ? (
        <div style={ws.empty}>No preference sets yet.</div>
      ) : (
        <div style={ws.tableWrap}>
          <table style={ws.table}>
            <thead><tr><th style={ws.th}>Pracharak</th><th style={ws.th}>Sector</th><th style={ws.th}>Days</th><th style={ws.th}>Weeks</th><th style={ws.th} /></tr></thead>
            <tbody>
              {sandbox.preferences.map((pref) => (
                <tr key={pref.id}>
                  <td style={ws.td}><strong>{pracharakName(pref.pracharakId)}</strong></td>
                  <td style={ws.td}>{(pref.sectorIds || []).map(sectorName).join(", ") || "Any"}</td>
                  <td style={ws.td}>{(pref.days || []).map((d) => DAY_LABELS[d].slice(0, 3)).join(", ") || "Any"}</td>
                  <td style={ws.td}>{(pref.weeks || []).map((w) => `W${w}`).join(", ") || "Any"}</td>
                  <td style={ws.td}><button type="button" style={ws.btnDanger} onClick={() => deletePreference(pref.id)}>Delete</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );


  const renderMasters = () => (
    <>
      <div style={ws.toolbar}>
        <div style={ws.tabs}>
          <button type="button" onClick={() => setTab("branches")} style={{ ...ws.tab, ...(tab === "branches" ? ws.tabActive : {}) }}>Branches & Satsangs</button>
          <button type="button" onClick={() => setTab("pracharaks")} style={{ ...ws.tab, ...(tab === "pracharaks" ? ws.tabActive : {}) }}>Pracharaks</button>
          <button type="button" onClick={() => setTab("preferences")} style={{ ...ws.tab, ...(tab === "preferences" ? ws.tabActive : {}) }}>Preferences</button>
        </div>
        <span style={ws.muted}>{sandbox.branches.length} branches · {sandbox.satsangs.length} satsangs · {sandbox.pracharaks.length} pracharaks</span>
      </div>
      {tab === "branches" && renderBranches()}
      {tab === "pracharaks" && renderPracharaks()}
      {tab === "preferences" && renderPreferences()}
    </>
  );

  const renderOperations = () => (
    <>
      <div style={ws.toolbar}>
        <div style={ws.tabs}>
          <button type="button" onClick={() => setTab("quality")} style={{ ...ws.tab, ...(tab === "quality" ? ws.tabActive : {}) }}>Data Quality</button>
          <button type="button" onClick={() => setTab("unavailable")} style={{ ...ws.tab, ...(tab === "unavailable" ? ws.tabActive : {}) }}>Unavailable Dates</button>
        </div>
      </div>
      {tab === "quality" ? (
        <>
          <div style={ws.statGrid}>
            <div style={ws.stat}><span style={{ ...ws.statValue, color: quality.summary.errors ? "#B91C1C" : "#15803D" }}>{quality.summary.errors}</span><span style={ws.statLabel}>Errors</span></div>
            <div style={ws.stat}><span style={ws.statValue}>{quality.summary.warnings}</span><span style={ws.statLabel}>Warnings</span></div>
            <div style={ws.stat}><span style={ws.statValue}>{quality.summary.info}</span><span style={ws.statLabel}>Info</span></div>
          </div>
          {quality.issues.length === 0 ? (
            <div style={ws.empty}>No data-quality issues found.</div>
          ) : (
            <div style={ws.tableWrap}>
              <table style={ws.table}>
                <thead><tr><th style={ws.th}>Type</th><th style={ws.th}>Message</th></tr></thead>
                <tbody>
                  {quality.issues.map((issue, i) => (
                    <tr key={i}>
                      <td style={ws.td}>
                        <span style={issue.type === "error" ? ws.pillError : issue.type === "warning" ? ws.pillWarn : ws.pillInfo}>{issue.type}</span>
                      </td>
                      <td style={ws.td}>{issue.message}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      ) : (
        <>
          <p style={ws.hint}>Unavailable dates are the tours/leave entered in Pracharak Master. They are respected by the generator.</p>
          {unavailable.length === 0 ? (
            <div style={ws.empty}>No unavailable dates recorded.</div>
          ) : (
            <div style={ws.tableWrap}>
              <table style={ws.table}>
                <thead><tr><th style={ws.th}>Pracharak</th><th style={ws.th}>Start</th><th style={ws.th}>End</th></tr></thead>
                <tbody>
                  {unavailable.map((u, i) => (
                    <tr key={`${u.pracharakId}-${i}`}>
                      <td style={ws.td}><strong>{u.name}</strong></td>
                      <td style={ws.td}>{u.startDate}</td>
                      <td style={ws.td}>{u.endDate}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </>
  );

  return (
    <>
      <div style={ws.banner}>
        <span><strong>Sandbox workspace (feature branch).</strong> All data stays in this browser only — no database writes.</span>
        <div style={ws.chips}>
          <button type="button" style={ws.btnGhost} onClick={loadDemo}>Load 10 satsangs / 5 pracharaks</button>
          <button type="button" style={ws.btnGhost} onClick={resetAll}>Reset sandbox</button>
        </div>
      </div>
      <datalist id="sandbox-pracharak-names">
        {sandbox.pracharaks.map((p) => <option key={p.id} value={p.name} />)}
      </datalist>
      {view === "plan" && renderPlan()}
      {view === "masters" && renderMasters()}
      {view === "operations" && renderOperations()}
    </>
  );
}

