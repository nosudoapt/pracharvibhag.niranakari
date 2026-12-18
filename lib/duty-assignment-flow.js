// lib/duty-assignment-flow.js
//
// Small, pure max-flow helper for assigning planned outside slots to
// pracharaks. It enforces:
//   - monthly capacity per pracharak (source -> pracharak edge)
//   - at most one duty per pracharak per date (pracharak -> pracharak-date)
//   - eligibility (availability / language / weekly limit) via canAssign
//   - one pracharak per slot (pracharak-date -> group, group -> sink)
//
// Slots on the same date with the same language requirement are grouped, which
// keeps the graph small. Exact candidate selection is left to the caller via
// capacityFor(p) and canAssign(p, { date, language }).

class Dinic {
  constructor(n) {
    this.g = Array.from({ length: n }, () => []);
    this.level = new Array(n).fill(0);
    this.it = new Array(n).fill(0);
  }

  addEdge(u, v, cap) {
    const forward = { to: v, cap, flow: 0, rev: this.g[v].length };
    const backward = { to: u, cap: 0, flow: 0, rev: this.g[u].length };
    this.g[u].push(forward);
    this.g[v].push(backward);
    return forward;
  }

  bfs(s, t) {
    this.level.fill(-1);
    const q = [s];
    this.level[s] = 0;
    for (let head = 0; head < q.length; head += 1) {
      const v = q[head];
      for (const e of this.g[v]) {
        if (e.cap - e.flow > 0 && this.level[e.to] < 0) {
          this.level[e.to] = this.level[v] + 1;
          q.push(e.to);
        }
      }
    }
    return this.level[t] >= 0;
  }

  dfs(v, t, pushed) {
    if (v === t || pushed === 0) return pushed;
    for (; this.it[v] < this.g[v].length; this.it[v] += 1) {
      const e = this.g[v][this.it[v]];
      if (e.cap - e.flow <= 0 || this.level[e.to] !== this.level[v] + 1) continue;
      const got = this.dfs(e.to, t, Math.min(pushed, e.cap - e.flow));
      if (got > 0) {
        e.flow += got;
        this.g[e.to][e.rev].flow -= got;
        return got;
      }
    }
    return 0;
  }

  maxflow(s, t) {
    let total = 0;
    while (this.bfs(s, t)) {
      this.it.fill(0);
      let pushed = this.dfs(s, t, Number.MAX_SAFE_INTEGER);
      while (pushed > 0) {
        total += pushed;
        pushed = this.dfs(s, t, Number.MAX_SAFE_INTEGER);
      }
    }
    return total;
  }
}

export function assignSlotsWithFlow({ pracharaks = [], slots = [], capacityFor, canAssign, orderPracharaks }) {
  if (!slots.length || !pracharaks.length) {
    return { assignments: new Map(), used: new Map(), filled: 0 };
  }

  const dates = [...new Set(slots.map((s) => s.date))].sort();
  const groupMap = new Map();
  for (const slot of slots) {
    const language = slot.language || null;
    const key = `${slot.date}|${language || "any"}`;
    if (!groupMap.has(key)) groupMap.set(key, { key, date: slot.date, language, slots: [] });
    groupMap.get(key).slots.push(slot);
  }
  const groups = [...groupMap.values()].sort((a, b) => a.key.localeCompare(b.key));

  const ordered = pracharaks.slice().sort(
    orderPracharaks || ((a, b) => String(a.id).localeCompare(String(b.id))),
  );
  const capacities = ordered.map((p) => Math.max(0, Number(capacityFor(p)) || 0));

  const P = ordered.length;
  const D = dates.length;
  const G = groups.length;
  const source = 0;
  const pBase = 1;
  const pdBase = pBase + P;
  const gBase = pdBase + P * D;
  const sink = gBase + G;
  const dinic = new Dinic(sink + 1);
  const pdIndex = (i, d) => pdBase + i * D + d;

  ordered.forEach((p, i) => {
    if (capacities[i] > 0) dinic.addEdge(source, pBase + i, capacities[i]);
  });

  const pdEdges = [];
  ordered.forEach((p, i) => {
    if (capacities[i] <= 0) return;
    dates.forEach((date, d) => {
      dinic.addEdge(pBase + i, pdIndex(i, d), 1);
      groups.forEach((g, gi) => {
        if (g.date !== date) return;
        if (!canAssign(p, { date, language: g.language })) return;
        const edge = dinic.addEdge(pdIndex(i, d), gBase + gi, 1);
        pdEdges.push({ i, d, gi, edge });
      });
    });
  });

  groups.forEach((g, gi) => dinic.addEdge(gBase + gi, sink, g.slots.length));

  dinic.maxflow(source, sink);

  const unitsByGroup = new Map(groups.map((_, gi) => [gi, []]));
  for (const pe of pdEdges) {
    if (pe.edge.flow > 0) {
      unitsByGroup.get(pe.gi).push({ pracharak: ordered[pe.i], date: dates[pe.d] });
    }
  }

  const assignments = new Map(); // slot.key -> pracharakId
  const used = new Map(); // pracharakId -> count in this phase
  groups.forEach((g, gi) => {
    const units = unitsByGroup.get(gi).sort((a, b) => String(a.pracharak.id).localeCompare(String(b.pracharak.id)));
    const groupSlots = g.slots
      .slice()
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || String(a.key).localeCompare(String(b.key)));
    for (let k = 0; k < units.length && k < groupSlots.length; k += 1) {
      const slot = groupSlots[k];
      const unit = units[k];
      assignments.set(slot.key, unit.pracharak.id);
      used.set(unit.pracharak.id, (used.get(unit.pracharak.id) || 0) + 1);
    }
  });

  return { assignments, used, filled: assignments.size };
}
