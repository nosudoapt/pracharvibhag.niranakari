"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import { useRouter } from "next/navigation";

const LANG_LABELS = {
  hindi: "Hindi",
  punjabi: "Punjabi",
  english: "English",
  urdu: "Urdu",
  sanskrit: "Sanskrit",
  other: "Other",
};

function fmtDate(value) {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  const pad = (n) => String(n).padStart(2, "0");
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
}

function isoToday() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function availabilityState(from, to, today) {
  if (!from || !to) return "unknown";
  if (today < from) return "upcoming";
  if (today > to) return "ended";
  return "active";
}

export default function GyanPracharakTracker() {
  const router = useRouter();

  const [qInput, setQInput] = useState("");
  const [q, setQ] = useState("");
  const [zone, setZone] = useState("all");
  const [language, setLanguage] = useState("all");
  const [availableOn, setAvailableOn] = useState("");
  const [sort, setSort] = useState("created_at");
  const [order, setOrder] = useState("desc");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(20);

  const [rows, setRows] = useState([]);
  const [total, setTotal] = useState(0);
  const [summary, setSummary] = useState(null);
  const [zones, setZones] = useState([]);
  const [languages, setLanguages] = useState([]);
  const [notSubmitted, setNotSubmitted] = useState([]);
  const [zoneStatus, setZoneStatus] = useState("all");
  const [today, setToday] = useState(isoToday());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const fetchAll = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({
        q, zone, language, availableOn, sort, order,
        page: String(page), limit: String(limit),
      });
      const res = await fetch(`/api/admin/gyan-pracharak?${params.toString()}`);
      if (res.status === 401) {
        router.push("/admin/login");
        return;
      }
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to load");
        setRows([]);
        setTotal(0);
        return;
      }
      setRows(data.rows || []);
      setTotal(data.total || 0);
      setSummary(data.summary || null);
      setZones(data.zones || []);
      setLanguages(data.languages || []);
      setNotSubmitted(data.notSubmitted || []);
      if (data.today) setToday(data.today);
    } catch {
      setError("Network error");
    } finally {
      setLoading(false);
    }
  }, [q, zone, language, availableOn, sort, order, page, limit, router]);

  useEffect(() => { fetchAll(); }, [fetchAll]);
  useEffect(() => {
    const t = setTimeout(() => setQ(qInput.trim()), 350);
    return () => clearTimeout(t);
  }, [qInput]);
  useEffect(() => {
    setPage(1);
  }, [q, zone, language, availableOn, limit, zoneStatus]);

  const totalPages = Math.max(1, Math.ceil(total / limit));
  const doneZones = useMemo(() => zones.filter((z) => z.done).length, [zones]);
  const pendingZones = useMemo(() => zones.filter((z) => !z.done), [zones]);
  const shownZones = useMemo(() => {
    if (zoneStatus === "done") return zones.filter((z) => z.done);
    if (zoneStatus === "pending") return zones.filter((z) => !z.done);
    return zones;
  }, [zones, zoneStatus]);

  function handleSort(col) {
    if (sort === col) setOrder(order === "asc" ? "desc" : "asc");
    else {
      setSort(col);
      setOrder(col === "created_at" ? "desc" : "asc");
    }
  }

  function resetFilters() {
    setQInput(""); setQ(""); setZone("all"); setLanguage("all");
    setAvailableOn(""); setZoneStatus("all"); setPage(1);
  }

  return (
    <div style={s.page}>
      <header style={s.head}>
        <div style={s.brand}>
          <img src="/logo/logo.webp" alt="Logo" style={s.logo} />
          <span style={s.brandText}>SNM Admin</span>
        </div>
        <div style={s.headActions}>
          <a href="/admin" style={s.ghostBtn}>← Back to Admin</a>
          <a href="/api/admin/gyan-pracharak/export" style={s.primaryBtn}>Download CSV</a>
        </div>
      </header>

      <main style={s.main}>
        <h1 style={s.title}>Gyan Pracharak Availability</h1>
        <p style={s.sub}>
          Who has submitted their availability, which zones are covered, and when each pracharak is free.
        </p>

        {error && <div style={s.error}>{error}</div>}

        <div style={s.stats}>
          <div style={s.statCard}>
            <span style={s.statLabel}>Pracharaks submitted</span>
            <strong style={s.statValue}>{summary?.pracharaks ?? 0}</strong>
          </div>
          <div style={s.statCard}>
            <span style={s.statLabel}>Available today</span>
            <strong style={s.statValue}>{summary?.available_today ?? 0}</strong>
          </div>
          <div style={s.statCard}>
            <span style={s.statLabel}>Zones covered</span>
            <strong style={s.statValue}>{doneZones} / {zones.length}</strong>
          </div>
          <div style={s.statCard}>
            <span style={s.statLabel}>Average age</span>
            <strong style={s.statValue}>{summary?.avg_age ?? 0}</strong>
          </div>
        </div>

        <section style={s.panel}>
          <div style={s.panelHead}>
            <h2 style={s.panelTitle}>Coverage by zone</h2>
            <div style={s.seg}>
              {[
                { id: "all", label: `All (${zones.length})` },
                { id: "done", label: `Done (${doneZones})` },
                { id: "pending", label: `Pending (${pendingZones.length})` },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setZoneStatus(opt.id)}
                  style={{ ...s.segBtn, ...(zoneStatus === opt.id ? s.segBtnActive : {}) }}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
          <div style={s.zoneGrid}>
            {shownZones.map((z) => (
              <button
                key={`${z.zoneNo}-${z.kind}`}
                type="button"
                onClick={() => setZone(zone === String(z.zoneNo) ? "all" : String(z.zoneNo))}
                style={{
                  ...s.zoneChip,
                  ...(z.done ? s.zoneChipDone : s.zoneChipPending),
                  ...(String(z.zoneNo) === zone ? s.zoneChipActive : {}),
                }}
                title={z.zoneName}
              >
                <strong>{z.zoneNo}</strong>
                <span style={s.zoneName}>{z.zoneName}</span>
                <span style={s.zoneCount}>{z.done ? `${z.count}` : "pending"}</span>
              </button>
            ))}
            {shownZones.length === 0 && <p style={s.muted}>No zones in this filter.</p>}
          </div>
        </section>

        <section style={s.panel}>
          <div style={s.panelHead}>
            <h2 style={s.panelTitle}>Submissions</h2>
            <button type="button" onClick={resetFilters} style={s.ghostBtn}>Clear filters</button>
          </div>

          <div style={s.filters}>
            <input
              type="search"
              value={qInput}
              onChange={(e) => setQInput(e.target.value)}
              placeholder="Search name, phone, zone…"
              style={{ ...s.input, minWidth: 220, flex: 1 }}
            />
            <select value={zone} onChange={(e) => setZone(e.target.value)} style={s.input}>
              <option value="all">All zones</option>
              {zones.map((z) => (
                <option key={`${z.zoneNo}-${z.kind}`} value={String(z.zoneNo)}>
                  {z.zoneNo} — {z.zoneName}
                </option>
              ))}
            </select>
            <select value={language} onChange={(e) => setLanguage(e.target.value)} style={s.input}>
              <option value="all">Every language</option>
              {languages.map((l) => (
                <option key={l.value} value={l.value}>
                  {l.label}{l.count ? ` (${l.count})` : ""}
                </option>
              ))}
            </select>
            <label style={s.dateLabel}>
              Available on
              <input
                type="date"
                value={availableOn}
                onChange={(e) => setAvailableOn(e.target.value)}
                style={{ ...s.input, marginLeft: 6 }}
              />
            </label>
            <select value={limit} onChange={(e) => setLimit(Number(e.target.value))} style={s.input}>
              <option value={20}>20 / page</option>
              <option value={50}>50 / page</option>
              <option value={100}>100 / page</option>
            </select>
            <span style={s.count}>{total} pracharak{total === 1 ? "" : "s"}</span>
          </div>
        </section>

        <div style={s.tableWrap}>
          <table style={s.table}>
            <thead>
              <tr>
                <th style={{ ...s.th, width: 60 }}>Sr.</th>
                <th style={s.th} onClick={() => handleSort("name")} role="button" tabIndex={0}>
                  Name {sort === "name" ? (order === "asc" ? "↑" : "↓") : ""}
                </th>
                <th style={s.th}>Zone</th>
                <th style={s.th} onClick={() => handleSort("age")} role="button" tabIndex={0}>
                  Age {sort === "age" ? (order === "asc" ? "↑" : "↓") : ""}
                </th>
                <th style={s.th}>Language</th>
                <th style={s.th}>Phone</th>
                <th style={s.th}>Available</th>
                <th style={s.th}>Status</th>
                <th style={s.th} onClick={() => handleSort("created_at")} role="button" tabIndex={0}>
                  Submitted {sort === "created_at" ? (order === "asc" ? "↑" : "↓") : ""}
                </th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={9} style={s.empty}>Loading…</td></tr>
              ) : rows.length === 0 ? (
                <tr><td colSpan={9} style={s.empty}>No pracharak submissions match.</td></tr>
              ) : (
                rows.map((row, i) => {
                  const p = row.payload || {};
                  const langList = Array.isArray(p.languages) ? p.languages : [];
                  const state = availabilityState(p.availableFrom, p.availableTo, today);
                  return (
                    <tr key={row.id} style={s.tr}>
                      <td style={{ ...s.td, color: "#94a3b8" }}>{(page - 1) * limit + i + 1}</td>
                      <td style={s.td}>
                        <div style={s.cellMain}>{p.gyanName || row.name}</div>
                        <div style={s.cellSub}>{row.phone}</div>
                      </td>
                      <td style={s.td}>
                        <div style={s.cellMain}>{row.zone_no}</div>
                        <div style={s.cellSub}>{row.zone_name}{row.sector_name ? ` / ${row.sector_name}` : ""}</div>
                      </td>
                      <td style={s.td}>{p.age ?? "—"}</td>
                      <td style={s.td}>{langList.length ? langList.map((l) => LANG_LABELS[l] || l).join(", ") : "—"}</td>
                      <td style={s.td}>{row.phone}</td>
                      <td style={s.td}>
                        {fmtDate(p.availableFrom)} → {fmtDate(p.availableTo)}
                        {p.availableDays ? <div style={s.cellSub}>{p.availableDays} days</div> : null}
                      </td>
                      <td style={s.td}>
                        <span style={{ ...s.badge, ...(state === "active" ? s.badgeActive : state === "upcoming" ? s.badgeUpcoming : s.badgeEnded) }}>
                          {state === "active" ? "Available" : state === "upcoming" ? "Upcoming" : state === "ended" ? "Ended" : "—"}
                        </span>
                      </td>
                      <td style={s.td}>{fmtDate(row.created_at)}</td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {!loading && rows.length > 0 && (
          <div style={s.pager}>
            <button type="button" onClick={() => setPage(page - 1)} disabled={page <= 1} style={s.pageBtn}>← Prev</button>
            <span style={s.count}>Page {page} of {totalPages}</span>
            <button type="button" onClick={() => setPage(page + 1)} disabled={page >= totalPages} style={s.pageBtn}>Next →</button>
          </div>
        )}

        <section style={s.panel}>
          <div style={s.panelHead}>
            <h2 style={s.panelTitle}>Pracharaks not yet submitted</h2>
            <span style={s.count}>{notSubmitted.length}</span>
          </div>
          {notSubmitted.length === 0 ? (
            <p style={s.muted}>
              No pending pracharaks in the Pracharak Master — or the master is empty. Use the zone coverage above to see which zones are still pending.
            </p>
          ) : (
            <div style={s.notList}>
              {notSubmitted.map((m, idx) => (
                <div key={`${m.name}-${idx}`} style={s.notRow}>
                  <div>
                    <div style={s.cellMain}>{m.name}</div>
                  </div>
                  <div style={s.cellSub}>{m.contact || "—"}</div>
                </div>
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}

const s = {
  page: { minHeight: "100vh", background: "#f6f9fc", color: "#1f2937", fontFamily: "Inter, system-ui, sans-serif" },
  head: {
    display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap",
    padding: "14px 22px", background: "#fff", borderBottom: "1px solid #e5eaf1",
  },
  brand: { display: "flex", alignItems: "center", gap: 10 },
  logo: { height: 38, width: "auto" },
  brandText: { fontWeight: 800, fontSize: "0.95rem", color: "#0f172a" },
  headActions: { display: "flex", gap: 10, flexWrap: "wrap" },
  ghostBtn: {
    display: "inline-flex", alignItems: "center", gap: 6, padding: "9px 14px", borderRadius: 10,
    border: "1px solid #dbe3ec", background: "#fff", color: "#475569", fontWeight: 700,
    fontSize: "0.82rem", textDecoration: "none", cursor: "pointer", fontFamily: "inherit",
  },
  primaryBtn: {
    display: "inline-flex", alignItems: "center", gap: 6, padding: "9px 14px", borderRadius: 10,
    background: "#2563eb", color: "#fff", fontWeight: 700, fontSize: "0.82rem",
    textDecoration: "none", border: "1px solid #2563eb",
  },
  main: { maxWidth: 1200, margin: "0 auto", padding: "22px 18px 70px" },
  title: { margin: "0 0 4px", fontSize: "1.5rem", fontWeight: 800, color: "#0f172a" },
  sub: { margin: "0 0 18px", color: "#64748b", fontSize: "0.88rem" },
  error: {
    background: "#fef2f2", border: "1px solid #fecaca", color: "#b91c1c",
    padding: "12px 14px", borderRadius: 10, fontSize: "0.86rem", marginBottom: 14,
  },
  stats: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: 12, marginBottom: 16 },
  statCard: {
    background: "#fff", border: "1px solid #e5eaf1", borderRadius: 14, padding: "14px 16px",
    display: "flex", flexDirection: "column", gap: 4,
  },
  statLabel: { fontSize: "0.72rem", fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.06em", color: "#94a3b8" },
  statValue: { fontSize: "1.6rem", fontWeight: 800, color: "#0f172a" },
  panel: { background: "#fff", border: "1px solid #e5eaf1", borderRadius: 16, padding: 16, marginBottom: 16 },
  panelHead: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap", marginBottom: 12 },
  panelTitle: { margin: 0, fontSize: "0.95rem", fontWeight: 800, color: "#0f172a" },
  seg: { display: "flex", gap: 6, background: "#f1f5f9", padding: 4, borderRadius: 10 },
  segBtn: {
    border: 0, background: "transparent", color: "#64748b", fontWeight: 700, fontSize: "0.78rem",
    padding: "6px 12px", borderRadius: 8, cursor: "pointer", fontFamily: "inherit",
  },
  segBtnActive: { background: "#fff", color: "#1d4ed8", boxShadow: "0 1px 3px rgba(15,23,42,0.12)" },
  zoneGrid: { display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(170px, 1fr))", gap: 8, maxHeight: 290, overflowY: "auto" },
  zoneChip: {
    display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 2, padding: "9px 11px",
    borderRadius: 10, border: "1px solid #e5eaf1", background: "#fff", cursor: "pointer",
    fontFamily: "inherit", textAlign: "left",
  },
  zoneChipDone: { background: "#f0fdf4", borderColor: "#bbf7d0" },
  zoneChipPending: { background: "#fffbeb", borderColor: "#fde68a" },
  zoneChipActive: { outline: "2px solid #2563eb" },
  zoneName: { fontSize: "0.72rem", color: "#64748b", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", maxWidth: "100%" },
  zoneCount: { fontSize: "0.68rem", fontWeight: 700, color: "#475569" },
  filters: { display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" },
  input: {
    minHeight: 38, padding: "8px 10px", borderRadius: 9, border: "1px solid #dbe3ec",
    background: "#fff", color: "#1f2937", fontSize: "0.84rem", fontFamily: "inherit",
  },
  dateLabel: { display: "flex", alignItems: "center", gap: 4, fontSize: "0.8rem", color: "#64748b", fontWeight: 600 },
  count: { fontSize: "0.8rem", fontWeight: 700, color: "#64748b", marginLeft: "auto" },
  tableWrap: { background: "#fff", border: "1px solid #e5eaf1", borderRadius: 16, overflow: "auto", marginBottom: 16 },
  table: { width: "100%", borderCollapse: "collapse", fontSize: "0.84rem" },
  th: {
    textAlign: "left", padding: "11px 12px", background: "#f8fafc", color: "#64748b",
    fontWeight: 800, fontSize: "0.7rem", textTransform: "uppercase", letterSpacing: "0.05em",
    borderBottom: "1px solid #e5eaf1", whiteSpace: "nowrap",
  },
  tr: { borderBottom: "1px solid #eef2f7" },
  td: { padding: "10px 12px", verticalAlign: "top" },
  empty: { padding: 26, textAlign: "center", color: "#94a3b8" },
  cellMain: { fontWeight: 700, color: "#1f2937" },
  cellSub: { fontSize: "0.76rem", color: "#64748b", marginTop: 2 },
  badge: { display: "inline-block", padding: "3px 9px", borderRadius: 999, fontSize: "0.72rem", fontWeight: 800 },
  badgeActive: { background: "#f0fdf4", color: "#15803d", border: "1px solid #bbf7d0" },
  badgeUpcoming: { background: "#eff6ff", color: "#1d4ed8", border: "1px solid #bfdbfe" },
  badgeEnded: { background: "#f1f5f9", color: "#64748b", border: "1px solid #e2e8f0" },
  pager: { display: "flex", alignItems: "center", gap: 12, marginBottom: 18 },
  pageBtn: {
    padding: "8px 14px", borderRadius: 9, border: "1px solid #dbe3ec", background: "#fff",
    color: "#475569", fontWeight: 700, fontSize: "0.8rem", cursor: "pointer", fontFamily: "inherit",
  },
  muted: { margin: 0, color: "#94a3b8", fontSize: "0.84rem" },
  notList: { display: "flex", flexDirection: "column", gap: 6, maxHeight: 300, overflowY: "auto" },
  notRow: {
    display: "flex", justifyContent: "space-between", gap: 12, alignItems: "center",
    padding: "9px 11px", border: "1px solid #eef2f7", borderRadius: 10, background: "#fff",
  },
};

