// lib/duty-mock.js
//
// Deterministic mock dataset for the Sunday general-satsang planner.
// Pure: pass in existing sector names + pracharak records; nothing is written
// to the database and no real record is modified.
//
// 190 mock branches are spread round-robin across the real sectors. Each gets
// one Sunday general satsang, a language requirement and a 3-month outside-duty
// history. Each real pracharak gets varied weekly/monthly limits, languages and
// unavailable dates.

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pad(n, width) {
  return String(n).padStart(width, "0");
}

function addDays(dateStr, days) {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return `${dt.getUTCFullYear()}-${pad(dt.getUTCMonth() + 1, 2)}-${pad(dt.getUTCDate(), 2)}`;
}

const LANGS = ["hindi", "punjabi", "english"];
const SAMPLE_SUNDAYS = [
  "2027-01-10", "2027-01-17", "2027-01-24", "2027-01-31",
  "2027-02-07", "2027-02-14", "2027-02-21", "2027-02-28",
];

function pick(rand, list) {
  return list[Math.floor(rand() * list.length)];
}

function pickLanguages(rand) {
  const r = rand();
  if (r < 0.25) return ["general"]; // wildcard: matches every language
  const first = pick(rand, LANGS);
  if (r < 0.7) return [first];
  let second = pick(rand, LANGS);
  if (second === first) second = LANGS[(LANGS.indexOf(first) + 1) % LANGS.length];
  return [first, second];
}

function pickBranchLanguage(rand) {
  // 45% have no language restriction; the rest require one language.
  return rand() < 0.45 ? null : pick(rand, LANGS);
}

function pickOutsideHistory(rand) {
  const r = rand();
  if (r < 0.35) return 0;
  if (r < 0.6) return 1;
  if (r < 0.8) return 2;
  if (r < 0.92) return 3;
  if (r < 0.98) return 4;
  return 5;
}

export function buildMockDataset({ sectors = [], pracharaks = [], seed = 20270101, branchCount = 190 } = {}) {
  if (!sectors.length) throw new Error("buildMockDataset needs at least one sector");
  if (!pracharaks.length) throw new Error("buildMockDataset needs at least one pracharak");

  const rand = mulberry32(seed);

  // ---- 190 mock branches, round-robin across the real sectors ----
  const perSectorSeq = new Map();
  const mockBranches = [];
  for (let i = 0; i < branchCount; i += 1) {
    const sector = sectors[i % sectors.length];
    const seq = (perSectorSeq.get(sector.id) || 0) + 1;
    perSectorSeq.set(sector.id, seq);
    const id = `MOCK-BR-${pad(i + 1, 4)}`;
    const name = `MOCK ${sector.name} Branch ${pad(seq, 3)}`;
    const localPracharakName =
      rand() < 0.55 ? pracharaks[Math.floor(rand() * pracharaks.length)].name : null;
    mockBranches.push({
      id,
      name,
      sectorId: sector.id,
      sectorName: sector.name,
      localPracharakName,
      category: "general",
      dayOfWeek: 0,
      branchId: id,
      satsangId: `MOCK-SAT-${pad(i + 1, 4)}`,
      satsangName: `MOCK Sunday General Satsang ${pad(i + 1, 4)}`,
      requiredCount: 1,
      language: pickBranchLanguage(rand),
      outsideCountLast3Months: pickOutsideHistory(rand),
    });
  }

  // ---- pracharak overrides (real records, mock attributes) ----
  const mockPracharaks = pracharaks.map((p) => {
    const maxPerWeek = rand() < 0.85 ? 1 : 2;
    const r = rand();
    // 3–6 is a feasible range for 109 pracharaks covering 190 branches with
    // 1–2 outside duties each. A 2–5 range leaves the last Sunday short.
    const maxPerMonth = r < 0.25 ? 3 : r < 0.6 ? 4 : r < 0.85 ? 5 : 6;

    const unavailable = [];
    if (rand() < 0.18) unavailable.push(pick(rand, SAMPLE_SUNDAYS));
    if (rand() < 0.12) {
      const startDate = pick(rand, SAMPLE_SUNDAYS);
      unavailable.push({ startDate, endDate: addDays(startDate, 7) });
    }

    return {
      id: p.id,
      name: p.name,
      sectorId: p.sectorId || null,
      rating: p.rating ?? 2,
      isActive: p.isActive !== false,
      languages: pickLanguages(rand),
      maxPerWeek,
      maxPerMonth,
      recentOutsideCount: Math.floor(rand() * 9), // 0..8, rotation history
      unavailable,
    };
  });

  return {
    seed,
    sectors,
    branches: mockBranches,
    pracharaks: mockPracharaks,
    meta: {
      branchCount: mockBranches.length,
      pracharakCount: mockPracharaks.length,
      sectorCount: sectors.length,
      branchesWithLanguage: mockBranches.filter((b) => b.language).length,
      pracharaksWithUnavailable: mockPracharaks.filter((p) => p.unavailable.length > 0).length,
    },
  };
}
