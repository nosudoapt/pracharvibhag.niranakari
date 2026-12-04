"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useParams } from "next/navigation";
import { CSS } from "./styles";

// ---------------------------------------------------------------------------
// client-side mirrors of lib/event-attendance.js (search + capabilities)
// ---------------------------------------------------------------------------
const norm = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9]/g, "");
const digits = (s) => String(s || "").replace(/\D/g, "");
const HON = /^(shri|shree|sh|smt|sushri|bs|bn|behan|behn|bhai|brother|sister|dr|mr|mrs|ms|master|baby)\.?\s+/i;
function stripHon(name) {
  let s = String(name || "").replace(/\s+/g, " ").trim();
  let ch = true;
  while (ch) { ch = false; const n = s.replace(HON, ""); if (n !== s) { s = n.trim(); ch = true; } }
  return s;
}
const normName = (s) => norm(stripHon(s));

function fromRow(row) {
  const r = {
    personId: row[0], code: row[1] || "", name: row[2] || "(name not given)",
    nameLocal: row[3] || "", phone: row[4] || "", zoneType: row[5] || "",
    zoneNo: row[6] || "", zoneName: row[7] || "", sectorNo: row[8] || "",
    sectorName: row[9] || "", branch: row[10] || "", category: row[11] || "",
    role: row[12] || "", instrument: row[13] || "", needsCheck: !!row[14],
  };
  r.f = {
    nname: normName(r.name),
    nphone: digits(r.phone).slice(-10),
    nzone: norm(r.zoneNo) + norm(r.zoneName),
    nsector: norm(r.sectorNo) + norm(r.sectorName) + norm(r.branch),
    ncode: norm(r.code),
  };
  return r;
}

function matches(f, query) {
  const nq = norm(query);
  if (!nq) return true;
  const tokens = String(query).toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  for (const t of tokens) {
    if (/^\d+$/.test(t)) {
      const d = digits(t);
      if (!(f.nphone.includes(d) || f.nzone.includes(d) || f.nsector.includes(d) || f.ncode.includes(d))) return false;
    } else {
      const n = norm(t);
      if (!(f.nname.includes(n) || f.nzone.includes(n) || f.nsector.includes(n) || f.ncode.includes(n))) return false;
    }
  }
  return true;
}

const canMark = (r) => r === "recorder" || r === "admin";
const canUndo = (r) => r === "admin";
const canAdd = (r) => r === "writer" || r === "admin";
const canUsers = (r) => r === "admin";
const canExport = (r) => r === "admin" || r === "writer";

function areaLine(r) {
  const z = [r.zoneNo, r.zoneName].filter(Boolean).join(" ");
  const a = r.zoneType === "special" ? [r.sectorNo, r.sectorName].filter(Boolean).join(" ") : r.branch || r.sectorName || "";
  return [z, a].filter(Boolean).join(" · ");
}

function EventApp() {
  const params = useParams();
  const slug = Array.isArray(params?.slug) ? params.slug[0] : params?.slug;

  const [phase, setPhase] = useState("boot");
  const [loginErr, setLoginErr] = useState("");
  const [login, setLogin] = useState({ username: "", password: "" });
  const [user, setUser] = useState(null);
  const [event, setEvent] = useState(null);
  const [roster, setRoster] = useState([]);
  const [marks, setMarks] = useState({});
  const [counts, setCounts] = useState({ total: 0, present: 0, byZone: [] });
  const [zones, setZones] = useState([]);
  const [day, setDay] = useState("");
  const [q, setQ] = useState("");
  const [showCheck, setShowCheck] = useState(false);
  const [tab, setTab] = useState("mark");
  const [pending, setPending] = useState([]);
  const [toast, setToast] = useState("");
  const [live, setLive] = useState(true);
  const [users, setUsers] = useState([]);
  const [recentAdds, setRecentAdds] = useState([]);
  const [form, setForm] = useState({ name: "", phone: "", zoneType: "general", zoneNo: "", sectorNo: "", branch: "", category: "", role: "", instrument: "", more: false });
  const [saving, setSaving] = useState(false);
  const [userForm, setUserForm] = useState({ username: "", name: "", password: "", role: "recorder" });
  const toastTimer = useRef(null);
  const booted = useRef(false);

  function flash(msg) {
    setToast(msg);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(""), 1800);
  }

  const api = (path, opts) =>
    fetch(`/api/attendance/event/${slug}${path}`, { credentials: "same-origin", ...opts });

  useEffect(() => {
    if (booted.current) return;
    booted.current = true;
    (async () => {
      try {
        const r = await api("/me");
        if (r.ok) {
          const d = await r.json();
          setUser(d.user);
          await loadRoster();
        } else setPhase("login");
      } catch {
        setPhase("login");
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug]);

  useEffect(() => {
    if (phase !== "app") return;
    const t = setInterval(sync, 8000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, slug]);

  useEffect(() => {
    if (tab === "admin" && canUsers(user?.role)) loadUsers();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);

  async function loadRoster() {
    const r = await api("/roster");
    if (!r.ok) { setPhase("login"); return; }
    const d = await r.json();
    setUser(d.user);
    setTab(d.user?.role === "writer" ? "add" : "mark");
    setEvent(d.event);
    setZones(d.zones || []);
    setDay(d.day || "");
    setMarks(d.marks || {});
    setCounts(d.counts || { total: 0, present: 0, byZone: [] });
    setRoster((d.roster || []).map(fromRow));
    setPhase("app");
  }

  async function doLogin(e) {
    e.preventDefault();
    setLoginErr("");
    try {
      const r = await api("/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(login),
      });
      if (!r.ok) {
        const d = await r.json().catch(() => ({}));
        setLoginErr(d.error || "Login failed");
        return;
      }
      const d = await r.json();
      setUser(d.user);
      await loadRoster();
    } catch {
      setLoginErr("Network error. Try again.");
    }
  }

  async function logout() {
    try { await fetch("/api/auth/logout", { method: "POST", credentials: "same-origin" }); } catch { /* ignore */ }
    window.location.reload();
  }

  function mergeRecent(recent) {
    setMarks((prev) => {
      const next = { ...prev };
      for (const r of recent || []) next[r.id] = { at: r.at, by: r.by || "", revokedAt: r.revokedAt || null };
      return next;
    });
  }

  async function markOne(rec) {
    if (!canMark(user?.role)) return;
    const id = rec.personId;
    setPending((p) => [...p.filter((x) => x.id !== id), { id, at: new Date().toISOString() }]);
    try {
      const r = await api("/marks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ marks: [{ id }] }),
      });
      if (!r.ok) { flash("Could not mark — check connection"); return; }
      const d = await r.json();
      setCounts(d.counts);
      mergeRecent(d.recent);
      flash("Marked present");
    } catch {
      setPending((p) => p.filter((x) => x.id !== id));
      flash("Network error — not marked");
    }
  }

  async function undoOne(rec) {
    if (!canUndo(user?.role)) return;
    try {
      const r = await api("/marks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ unmark: [{ id: rec.personId }] }),
      });
      if (!r.ok) { flash("Only Admin can revoke"); return; }
      const d = await r.json();
      setCounts(d.counts);
      mergeRecent(d.recent);
      flash("Attendance revoked");
    } catch {
      flash("Network error");
    }
  }

  async function sync() {
    try {
      const r = await api("/sync");
      if (!r.ok) { setLive(false); return; }
      const d = await r.json();
      setCounts(d.counts);
      mergeRecent(d.recent);
      setLive(true);
      if (d.day) setDay(d.day);
    } catch {
      setLive(false);
    }
  }

  const fromObj = (o) =>
    fromRow([o.personId, o.code, o.name, o.nameLocal, o.phone, o.zoneType, o.zoneNo,
      o.zoneName, o.sectorNo, o.sectorName, o.branch, o.category, o.role, o.instrument,
      o.needsCheck ? 1 : 0]);

  async function addEntry(e) {
    if (e) e.preventDefault();
    if (!canAdd(user?.role)) return;
    setSaving(true);
    try {
      const payload = {
        name: form.name,
        phone: form.phone,
        zoneType: form.zoneType,
        zoneNo: form.zoneNo,
        sectorNo: form.zoneType === "special" ? form.sectorNo : "",
        branch: form.zoneType === "general" ? form.branch : "",
        category: form.category,
        role: form.role,
        instrument: form.instrument,
      };
      const r = await api("/entries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ entries: [payload] }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) { flash(d.error || "Could not add"); return; }
      if (d.errors?.length) { flash(d.errors[0]?.errors?.[0] || "Invalid entry"); return; }
      const added = (d.added || [])[0];
      if (!added) { flash("Could not add"); return; }
      if (added.duplicate) {
        flash("Already on the list — marked present");
      } else {
        const rec = fromObj(added);
        setRoster((prev) => [rec, ...prev]);
        setRecentAdds((prev) => [rec, ...prev].slice(0, 12));
        flash("Added & marked present");
      }
      if (d.counts) setCounts(d.counts);
      if (d.recent) mergeRecent(d.recent);
      // Keep the area selection; clear the person fields for the next entry.
      setForm((f) => ({ ...f, name: "", phone: "", category: "", role: "", instrument: "" }));
      setTimeout(() => document.getElementById("addName")?.focus(), 30);
    } catch {
      flash("Network error");
    } finally {
      setSaving(false);
    }
  }

  async function deleteAdd(personId) {
    if (!canUndo(user?.role)) return;
    if (!window.confirm("Delete this entry for everyone?")) return;
    try {
      const r = await api("/entries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ delete: personId }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) { flash(d.error || "Could not delete"); return; }
      setRoster((prev) => prev.filter((x) => x.personId !== personId));
      setRecentAdds((prev) => prev.filter((x) => x.personId !== personId));
      if (d.counts) setCounts(d.counts);
      flash("Entry deleted");
    } catch {
      flash("Network error");
    }
  }

  async function loadUsers() {
    try {
      const r = await api("/users");
      if (!r.ok) return;
      const d = await r.json();
      setUsers(d.users || []);
    } catch { /* ignore */ }
  }

  async function saveUser(e) {
    e.preventDefault();
    try {
      const r = await api("/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(userForm),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) { flash(d.error || "Could not save user"); return; }
      flash("User saved");
      setUserForm({ username: "", name: "", password: "", role: "recorder" });
      loadUsers();
    } catch {
      flash("Network error");
    }
  }

  async function toggleUser(u) {
    try {
      const r = await api("/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: u.username, active: !u.active }),
      });
      if (!r.ok) { flash("Could not update"); return; }
      loadUsers();
    } catch { flash("Network error"); }
  }

  const filtered = useMemo(() => {
    const base = roster.filter(
      (r) => matches(r.f, q) && (!showCheck || r.needsCheck)
    );
    return base.slice(0, 80);
  }, [roster, q, showCheck]);

  const generalZones = zones.filter((z) => z.kind !== "special");
  const specialZones = zones.filter((z) => z.kind === "special");
  const selectedSpecial = specialZones.find((z) => z.zoneNo === form.zoneNo);
  const sectorList = form.zoneType === "special" ? selectedSpecial?.sectors || [] : [];

  const presentMark = (r) => {
    const m = marks[r.personId];
    if (m && !m.revokedAt) return m;
    const p = pending.find((x) => x.id === r.personId);
    return p ? { at: p.at, by: "this device (unsent)" } : null;
  };

  if (phase === "boot") {
    return (
      <div>
        <style>{CSS}</style>
        <div className="center"><div className="spin" /><div>Connecting…</div></div>
      </div>
    );
  }

  if (phase === "login") {
    return (
      <div>
        <style>{CSS}</style>
        <div className="login">
          <form className="lcard" onSubmit={doLogin}>
            <div className="logo">A</div>
            <h1>{event?.title || "Attendance"}</h1>
            <div className="sub">{slug}<br />Sign in to mark or add attendance</div>
            <div className="fld">
              <label>Username</label>
              <input autoComplete="username" autoCapitalize="none"
                value={login.username}
                onChange={(e) => setLogin({ ...login, username: e.target.value })} />
            </div>
            <div className="fld">
              <label>Password</label>
              <input type="password" autoComplete="current-password"
                value={login.password}
                onChange={(e) => setLogin({ ...login, password: e.target.value })} />
            </div>
            <button className="btn" type="submit">Sign in</button>
            <div className="err">{loginErr}</div>
          </form>
        </div>
      </div>
    );
  }

  const role = user?.role || "";
  const markView = (
    <div>
      <div className="tools">
        <input id="q" type="search" placeholder="Name · phone · zone / sector…" autoComplete="off"
          value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <label className="chk">
        <input type="checkbox" checked={showCheck} onChange={(e) => setShowCheck(e.target.checked)} />
        Only rows flagged “needs check”
      </label>
      <div className="shown">
        {filtered.length === 0
          ? "No match — try a name, phone number, or zone."
          : `Showing ${filtered.length}${filtered.length === 80 ? "+" : ""} — type to narrow`}
      </div>
      {filtered.map((r) => {
        const m = presentMark(r);
        return (
          <div key={r.personId} className={"card" + (m ? " present" : "")}>
            <h3>{r.name}</h3>
            {r.nameLocal ? <div className="nloc">{r.nameLocal}</div> : null}
            <div className="meta">
              {r.code ? <span className="pill">{r.code}</span> : null}
              {r.category ? <span className="pill">{r.category}</span> : null}
              {r.role ? <span className="pill role">{r.role}</span> : null}
              <div>{areaLine(r) || "—"}</div>
              {r.phone ? <div>📞 {r.phone}</div> : null}
              {r.instrument ? <div>🎵 {r.instrument}</div> : null}
            </div>
            {m ? (
              <div>
                <div className="status">✓ Present{m.by ? ` · ${m.by}` : ""}{m.at ? ` · ${new Date(m.at).toLocaleTimeString()}` : ""}</div>
                {canUndo(role) ? (
                  <button className="undo" onClick={() => undoOne(r)}>Revoke</button>
                ) : null}
              </div>
            ) : canMark(role) ? (
              <button className="mark" onClick={() => markOne(r)}>✓ Mark present</button>
            ) : null}
          </div>
        );
      })}
      {filtered.length === 0 ? <div className="empty">Nothing here yet. Search by name, phone, or zone.</div> : null}
    </div>
  );

  const addView = (
    <div>
      <div className="panel">
        <h2>Add a person</h2>
        <p className="note">
          Name and phone are required. Choose <b>Zone</b> (a state) or <b>Sector</b> (Delhi NCR /
          Maharashtra). Everyone added is <b>marked present immediately</b>. Press Enter to save
          and clear for the next person.
        </p>
        <form onSubmit={addEntry}>
          <div className="fld">
            <label>Name *</label>
            <input id="addName" value={form.name} autoComplete="off"
              onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </div>
          <div className="fld">
            <label>Phone *</label>
            <input type="tel" inputMode="tel" value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })} />
          </div>

          <div className="seg">
            <button type="button" className={form.zoneType === "general" ? "on" : ""}
              onClick={() => setForm({ ...form, zoneType: "general", zoneNo: "", sectorNo: "" })}>
              Zone (state)
            </button>
            <button type="button" className={form.zoneType === "special" ? "on" : ""}
              onClick={() => setForm({ ...form, zoneType: "special", zoneNo: "", sectorNo: "" })}>
              Sector (Delhi / Maharashtra)
            </button>
          </div>

          {form.zoneType === "general" ? (
            <div>
              <div className="fld">
                <label>Zone *</label>
                <select value={form.zoneNo}
                  onChange={(e) => setForm({ ...form, zoneNo: e.target.value })}>
                  <option value="">Select zone</option>
                  {generalZones.map((z) => (
                    <option key={z.zoneNo} value={z.zoneNo}>{z.zoneNo} - {z.zoneName}</option>
                  ))}
                </select>
              </div>
              <div className="fld">
                <label>Branch / place</label>
                <input value={form.branch} autoComplete="off"
                  onChange={(e) => setForm({ ...form, branch: e.target.value })} />
              </div>
            </div>
          ) : (
            <div>
              <div className="fld">
                <label>Special zone *</label>
                <select value={form.zoneNo}
                  onChange={(e) => setForm({ ...form, zoneNo: e.target.value, sectorNo: "" })}>
                  <option value="">Select</option>
                  {specialZones.map((z) => (
                    <option key={z.zoneNo} value={z.zoneNo}>{z.zoneNo} - {z.zoneName}</option>
                  ))}
                </select>
              </div>
              <div className="fld">
                <label>Sector *</label>
                <select value={form.sectorNo}
                  onChange={(e) => setForm({ ...form, sectorNo: e.target.value })}>
                  <option value="">Select sector</option>
                  {sectorList.map((s) => (
                    <option key={s.sectorNo} value={s.sectorNo}>{s.sectorNo} - {s.sectorName}</option>
                  ))}
                </select>
              </div>
            </div>
          )}

          <button type="button" className="hbtn"
            style={{ background: "#eef2ff", color: "#1d4ed8", marginBottom: 10 }}
            onClick={() => setForm({ ...form, more: !form.more })}>
            {form.more ? "Hide extra details" : "Add extra details (optional)"}
          </button>

          {form.more ? (
            <div>
              <div className="fld">
                <label>Category</label>
                <input value={form.category} autoComplete="off"
                  onChange={(e) => setForm({ ...form, category: e.target.value })} />
              </div>
              <div className="fld">
                <label>Role</label>
                <input value={form.role} autoComplete="off"
                  onChange={(e) => setForm({ ...form, role: e.target.value })} />
              </div>
              <div className="fld">
                <label>Instrument / Skill</label>
                <input value={form.instrument} autoComplete="off"
                  onChange={(e) => setForm({ ...form, instrument: e.target.value })} />
              </div>
            </div>
          ) : null}

          <button className="btn" type="submit" disabled={saving}>
            {saving ? "Saving…" : "Add person"}
          </button>
        </form>
      </div>

      {recentAdds.length ? (
        <div className="panel">
          <h2>Just added</h2>
          {recentAdds.map((r) => (
            <div key={r.personId} style={{ display: "flex", gap: 8, alignItems: "center", padding: "8px 0", borderBottom: "1px solid #f1f5f9" }}>
              <div style={{ flex: 1, fontSize: 13 }}>
                <b>{r.name}</b> · {r.phone}
                <div style={{ fontSize: 11, color: "#64748b" }}>
                  {areaLine(r)}
                  {marks[r.personId] && !marks[r.personId].revokedAt ? (
                    <span style={{ color: "#059669", fontWeight: 800 }}> · ✓ Present</span>
                  ) : null}
                </div>
              </div>
              {canUndo(role) ? (
                <button className="undo" style={{ margin: 0 }} onClick={() => deleteAdd(r.personId)}>Delete</button>
              ) : null}
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );

  const adminView = (
    <div>
      <div className="panel">
        <h2>Live totals</h2>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 8 }}>
          <div className="st"><b>{counts.present}</b><span>Present</span></div>
          <div className="st"><b>{counts.total}</b><span>Total</span></div>
          <div className="st"><b>{Math.max(0, counts.total - counts.present)}</b><span>Not yet</span></div>
        </div>
        <p className="note" style={{ marginTop: 10 }}>
          Counts are computed by the database on every 8-second sync — no phone drifts.
        </p>
      </div>

      <div className="panel">
        <h2>By zone</h2>
        <div style={{ overflowX: "auto" }}>
          <table>
            <thead><tr><th>Zone</th><th>Present</th><th>Total</th></tr></thead>
            <tbody>
              {(counts.byZone || []).map((z) => (
                <tr key={(z.zoneNo || "?") + z.zoneName}>
                  <td>{z.zoneNo} {z.zoneName}</td>
                  <td>{z.present}</td>
                  <td>{z.total}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="panel">
        <h2>Field users</h2>
        <p className="note">
          <b>Recorders</b> share a login and can only mark present. <b>Writers</b> add
          manual entries. Only <b>Admin</b> can revoke a mark or delete an entry.
        </p>
        {users.map((u) => (
          <div key={u.username} style={{ display: "flex", gap: 8, alignItems: "center", padding: "8px 0", borderBottom: "1px solid #f1f5f9", flexWrap: "wrap" }}>
            <b style={{ minWidth: 90 }}>{u.username}</b>
            <span className={"rolechip " + u.role}>{u.role}</span>
            <span className={"inchip " + (u.active ? "" : "out")}>{u.active ? "Active" : "Off"}</span>
            <button className="undo" style={{ margin: 0, marginLeft: "auto" }} onClick={() => toggleUser(u)}>
              {u.active ? "Disable" : "Enable"}
            </button>
          </div>
        ))}
        <form className="row" onSubmit={saveUser}>
          <input placeholder="username" autoCapitalize="none" value={userForm.username}
            onChange={(e) => setUserForm({ ...userForm, username: e.target.value })} />
          <input placeholder="name" value={userForm.name}
            onChange={(e) => setUserForm({ ...userForm, name: e.target.value })} />
          <input placeholder="password" value={userForm.password}
            onChange={(e) => setUserForm({ ...userForm, password: e.target.value })} />
          <select value={userForm.role}
            onChange={(e) => setUserForm({ ...userForm, role: e.target.value })}>
            <option value="recorder">Recorder</option>
            <option value="writer">Writer</option>
            <option value="admin">Admin</option>
          </select>
          <button type="submit">Add / Update</button>
        </form>
      </div>

      <div className="panel">
        <h2>Export</h2>
        <p className="note">Download the full roster with Present / Not present for {day || "the active day"}.</p>
        <a className="btn" style={{ display: "block", textAlign: "center", textDecoration: "none" }}
          href={`/api/attendance/event/${slug}/export`}>
          Download Excel
        </a>
      </div>
    </div>
  );

  const showMark = canMark(role);
  const showAdd = canAdd(role);
  const showAdmin = canUsers(role);
  const currentTab =
    (tab === "mark" && !showMark) || (tab === "add" && !showAdd) || (tab === "admin" && !showAdmin)
      ? showMark ? "mark" : showAdd ? "add" : "admin"
      : tab;

  return (
    <div>
      <style>{CSS}</style>
      <header>
        <div className="hrow">
          <div>
            <h1>{event?.title || "Attendance"}</h1>
            <div className="sub">{event?.subtitle || slug}</div>
            <div className="who">{user?.name || user?.username} · {role}</div>
          </div>
          <div className="hbtns">
            <span className={"mode" + (live ? " live" : "")}>{live ? "LIVE" : "OFF"}</span>
            <button className="hbtn" onClick={logout}>Logout</button>
          </div>
        </div>
        <div className="counts">
          <div><b>{counts.present}</b><span>Present</span></div>
          <div><b>{counts.total}</b><span>Total</span></div>
          <div><b>{Math.max(0, counts.total - counts.present)}</b><span>Not yet</span></div>
        </div>
        <div className="tabs">
          {showMark ? (
            <button className={"tab" + (currentTab === "mark" ? " on" : "")} onClick={() => setTab("mark")}>Mark</button>
          ) : null}
          {showAdd ? (
            <button className={"tab" + (currentTab === "add" ? " on" : "")} onClick={() => setTab("add")}>Add</button>
          ) : null}
          {showAdmin ? (
            <button className={"tab" + (currentTab === "admin" ? " on" : "")} onClick={() => setTab("admin")}>Admin</button>
          ) : null}
        </div>
      </header>
      <main className="wrap">
        {currentTab === "mark" && showMark ? markView : null}
        {currentTab === "add" && showAdd ? addView : null}
        {currentTab === "admin" && showAdmin ? adminView : null}
      </main>
      <div className={"toast" + (toast ? " show" : "")}>{toast}</div>
    </div>
  );






}

export default EventApp;

