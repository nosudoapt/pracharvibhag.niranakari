// scripts/event-attendance/extract-xlsx.mjs
// Dependency-free .xlsx reader for Event Attendance.
//
//   node scripts/event-attendance/extract-xlsx.mjs \
//     --file "/path/Zone_Contacts_English_Names.xlsx" \
//     --slug samagam-2026 --sheet "All Contacts"
//
// Reads the workbook (ZIP + XML via Node's zlib — no npm dependency), maps the
// columns, resolves Zone/Sector against the SAME catalogue the app uses, and
// writes scripts/event-attendance/<slug>-roster.json. It NEVER touches the DB;
// run seed.mjs afterwards to push.
//
// This specific workbook stores text as inline strings, but sharedStrings and
// numeric cells are supported too.

import fs from "fs";
import path from "path";
import zlib from "zlib";
import { fileURLToPath } from "url";
import { findZoneByNo, getZoneDetails, getSectorDetails, listAllZones } from "../../lib/zones.js";
import { makePersonKey, normalizePhone, zoneKeyNorm, shortCode, normalizeSlug } from "../../lib/event-attendance.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// ---------------------------------------------------------------------------
// args
// ---------------------------------------------------------------------------
function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith("--")) {
      const key = a.slice(2);
      const val = argv[i + 1] && !argv[i + 1].startsWith("--") ? argv[++i] : "true";
      out[key] = val;
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// minimal ZIP reader (central directory + inflateRaw)
// ---------------------------------------------------------------------------
function findEOCD(buf) {
  const min = Math.max(0, buf.length - 66000);
  for (let i = buf.length - 22; i >= min; i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) return i;
  }
  throw new Error("Not a ZIP/XLSX file (no end-of-central-directory record)");
}

function readZip(buf) {
  const eocd = findEOCD(buf);
  const count = buf.readUInt16LE(eocd + 10);
  const cdOffset = buf.readUInt32LE(eocd + 16);
  const map = {};
  let p = cdOffset;
  for (let i = 0; i < count; i++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) break;
    const method = buf.readUInt16LE(p + 10);
    const compSize = buf.readUInt32LE(p + 20);
    const nameLen = buf.readUInt16LE(p + 28);
    const extraLen = buf.readUInt16LE(p + 30);
    const commentLen = buf.readUInt16LE(p + 32);
    const localOff = buf.readUInt32LE(p + 42);
    const name = buf.toString("utf8", p + 46, p + 46 + nameLen);
    map[name] = { method, compSize, localOff };
    p += 46 + nameLen + extraLen + commentLen;
  }
  return map;
}

function readEntry(buf, zip, name) {
  const e = zip[name];
  if (!e) return null;
  const p = e.localOff;
  if (buf.readUInt32LE(p) !== 0x04034b50) throw new Error("bad local header for " + name);
  const nameLen = buf.readUInt16LE(p + 26);
  const extraLen = buf.readUInt16LE(p + 28);
  const start = p + 30 + nameLen + extraLen;
  const data = buf.subarray(start, start + e.compSize);
  if (e.method === 0) return data.toString("utf8");
  if (e.method === 8) return zlib.inflateRawSync(data).toString("utf8");
  throw new Error("Unsupported ZIP compression method " + e.method);
}

// ---------------------------------------------------------------------------
// XML helpers
// ---------------------------------------------------------------------------
function decodeXml(s) {
  return String(s || "").replace(/&(#x?[0-9a-fA-F]+|amp|lt|gt|quot|apos);/g, (m, g) => {
    if (g[0] === "#") {
      const hex = g[1] === "x" || g[1] === "X";
      const n = parseInt(g.slice(hex ? 2 : 1), hex ? 16 : 10);
      try { return String.fromCodePoint(n); } catch { return m; }
    }
    return { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" }[g] ?? m;
  });
}

function attr(tag, name) {
  const m = tag.match(new RegExp("\\b" + name + "=\"([^\"]*)\""));
  return m ? m[1] : null;
}

function colIndex(ref) {
  const letters = String(ref || "").replace(/[^A-Z]/gi, "").toUpperCase();
  let n = 0;
  for (const ch of letters) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
}

// ---------------------------------------------------------------------------
// workbook / sheet parsing
// ---------------------------------------------------------------------------
function parseWorkbook(buf, zip) {
  const wb = readEntry(buf, zip, "xl/workbook.xml") || "";
  const rels = readEntry(buf, zip, "xl/_rels/workbook.xml.rels") || "";
  const relMap = {};
  const relRe = /<Relationship\b([^>]*?)\/?>/g;
  let m;
  while ((m = relRe.exec(rels))) {
    const id = attr(m[1], "Id");
    const target = attr(m[1], "Target");
    if (id && target) relMap[id] = target;
  }
  const sheets = [];
  const shRe = /<sheet\b([^>]*?)\/?>/g;
  while ((m = shRe.exec(wb))) {
    const name = attr(m[1], "name");
    const rid = attr(m[1], "r:id") || attr(m[1], "id");
    const target = relMap[rid] || "";
    const file = target
      ? "xl/" + target.replace(/^\/?xl\//, "").replace(/^\//, "")
      : "";
    sheets.push({ name, rid, file });
  }
  return sheets;
}

function parseSharedStrings(buf, zip) {
  const xml = readEntry(buf, zip, "xl/sharedStrings.xml");
  if (!xml) return [];
  const out = [];
  const siRe = /<si\b[^>]*>([\s\S]*?)<\/si>/g;
  let m;
  while ((m = siRe.exec(xml))) {
    const parts = [];
    const tRe = /<t\b[^>]*>([\s\S]*?)<\/t>/g;
    let n;
    while ((n = tRe.exec(m[1]))) parts.push(decodeXml(n[1]));
    out.push(parts.join(""));
  }
  return out;
}

function parseSheet(xml, shared) {
  const rows = [];
  const rowRe = /<row\b([^>]*)>([\s\S]*?)<\/row>/g;
  let r;
  while ((r = rowRe.exec(xml))) {
    const rowNum = Number(attr(r[1], "r") || rows.length + 1);
    const cells = [];
    const cRe = /<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g;
    let c;
    while ((c = cRe.exec(r[2]))) {
      const tag = c[1] || "";
      const inner = c[2] || "";
      const ref = attr(tag, "r");
      const t = attr(tag, "t");
      const idx = colIndex(ref);
      if (idx < 0) continue;
      let value = "";
      if (t === "inlineStr") {
        const m = inner.match(/<t\b[^>]*>([\s\S]*?)<\/t>/);
        value = decodeXml(m ? m[1] : "");
      } else if (t === "s") {
        const m = inner.match(/<v\b[^>]*>([\s\S]*?)<\/v>/);
        value = shared[Number(m ? m[1] : "")] ?? "";
      } else {
        const m = inner.match(/<v\b[^>]*>([\s\S]*?)<\/v>/);
        value = decodeXml(m ? m[1] : "");
      }
      cells[idx] = value;
    }
    rows.push({ rowNum, cells });
  }
  return rows;
}

// ---------------------------------------------------------------------------
// header mapping
// ---------------------------------------------------------------------------
const HEADER_ALIASES = {
  zone: ["zone", "zone no", "zone number"],
  sectorBranch: ["sector / branch", "sector/branch", "sector", "branch", "place", "sector or branch"],
  name: ["name", "name (english)", "full name"],
  nameLocal: ["name (original script)", "name (original)", "original script", "name original"],
  phone: ["mobile", "phone", "phone number", "mobile number", "contact", "contact no"],
  category: ["category"],
  role: ["role (as written)", "role"],
  instrument: ["instrument / skill", "instrument/skill", "instrument", "skill"],
  designation: ["designation"],
  sourceFile: ["source file"],
  emailSubject: ["email subject"],
  emailDate: ["email date"],
  emailFrom: ["email from"],
  sourceRef: ["source reference"],
  notes: ["notes"],
  check: ["check?", "check", "needs check"],
};

function normHeader(s) {
  return String(s || "").toLowerCase().replace(/\s+/g, " ").trim();
}

function mapHeaders(headerCells) {
  const cols = {};
  for (let i = 0; i < headerCells.length; i++) {
    const h = normHeader(headerCells[i]);
    if (h) cols[h] = i;
  }
  const index = {};
  const mapping = {};
  for (const [key, aliases] of Object.entries(HEADER_ALIASES)) {
    for (const a of aliases) {
      if (cols[a] !== undefined) {
        index[key] = cols[a];
        mapping[key] = headerCells[cols[a]];
        break;
      }
    }
  }
  return { index, mapping };
}

// ---------------------------------------------------------------------------
// build records
// ---------------------------------------------------------------------------
const clean = (s) => String(s || "").replace(/\s+/g, " ").trim();

function leadingZone(raw) {
  const s = clean(raw);
  const m = s.match(/^(\d+[A-Za-z]?)/);
  return m ? m[1] : s;
}

function sectorNumberFrom(raw) {
  const s = clean(raw);
  const m = s.match(/(?:sec(?:tor)?\.?\s*)(\d{1,3})/i);
  if (m) return m[1];
  const m2 = s.match(/^(\d{1,3})\b/);
  return m2 ? m2[1] : "";
}

function matchGeneralByName(text) {
  const t = clean(text).toLowerCase();
  if (!t) return null;
  const list = listAllZones().filter((z) => z.kind !== "special");
  return (
    list.find((z) => clean(z.zoneName).toLowerCase() === t) ||
    (t.length >= 4 ? list.find((z) => clean(z.zoneName).toLowerCase().includes(t)) : null) ||
    null
  );
}

function matchSectorInZone(zoneNo, text) {
  const details = getZoneDetails(zoneNo);
  const sectors = details?.sectors || [];
  const t = clean(text).toLowerCase();
  if (!t) return null;
  const num = sectorNumberFrom(t);
  if (num) {
    const byNum = sectors.find((s) => zoneKeyNorm(s.sectorNo) === zoneKeyNorm(num));
    if (byNum) return byNum;
  }
  return sectors.find((s) => {
    const sn = clean(s.sectorName).toLowerCase();
    return sn && (sn.includes(t) || t.includes(sn));
  }) || null;
}

// Place names in the Zone column (Panipat, Sonipat, Haryana…) are Delhi NCR
// sectors; resolve them by sector number/name.
function matchSpecialBySector(text) {
  for (const z of listAllZones().filter((x) => x.kind === "special")) {
    const sector = matchSectorInZone(z.zoneNo, text);
    if (sector) return { zone: z, sector };
  }
  return null;
}

function resolveArea(zoneRaw, sectorRaw) {
  const zoneNoRaw = clean(zoneRaw);
  const zoneNo = leadingZone(zoneNoRaw);
  const areaRaw = clean(sectorRaw);
  let zone = zoneNo ? findZoneByNo(zoneNo) : null;

  if (!zone) {
    // Zone column holds a place name rather than a number. Try a general zone
    // by name (e.g. Palwal), then a special zone's sector by number/name
    // (e.g. "Sector 36" -> Panipat, "Sector 27" -> Sonepat).
    const g = matchGeneralByName(zoneNoRaw) || matchGeneralByName(areaRaw);
    if (g) {
      return { zoneType: "general", zoneNo: g.zoneNo, zoneName: clean(g.zoneName), sectorNo: "", sectorName: "", branch: areaRaw || zoneNoRaw, unknownZone: false, sectorUnknown: false };
    }
    const sp = matchSpecialBySector(areaRaw) || matchSpecialBySector(zoneNoRaw);
    if (sp) {
      return { zoneType: "special", zoneNo: sp.zone.zoneNo, zoneName: clean(sp.zone.zoneName), sectorNo: sp.sector.sectorNo, sectorName: clean(sp.sector.sectorName), branch: "", unknownZone: false, sectorUnknown: false };
    }
    const numeric = /^\d/.test(zoneNo);
    return { zoneType: "general", zoneNo: numeric ? zoneNo : "", zoneName: "", sectorNo: "", sectorName: "", branch: [zoneNoRaw, areaRaw].filter(Boolean).join(" · "), unknownZone: true, sectorUnknown: false };
  }
  const zoneName = clean(zone.zoneName);
  if (zone.kind === "special") {
    let sector = getSectorDetails(zone.zoneNo, areaRaw);
    if (!sector) {
      const num = sectorNumberFrom(areaRaw);
      if (num) sector = getSectorDetails(zone.zoneNo, num);
    }
    if (!sector && areaRaw) {
      const details = getZoneDetails(zone.zoneNo);
      const key = areaRaw.toLowerCase();
      sector = (details?.sectors || []).find(
        (s) => clean(s.sectorName).toLowerCase().includes(key) || key.includes(clean(s.sectorName).toLowerCase())
      ) || null;
    }
    if (sector) {
      return { zoneType: "special", zoneNo: zone.zoneNo, zoneName, sectorNo: sector.sectorNo, sectorName: clean(sector.sectorName), branch: "", unknownZone: false, sectorUnknown: false };
    }
    const num = sectorNumberFrom(areaRaw);
    return { zoneType: "special", zoneNo: zone.zoneNo, zoneName, sectorNo: num || areaRaw, sectorName: areaRaw, branch: "", unknownZone: false, sectorUnknown: !num && !!areaRaw };
  }
  return { zoneType: "general", zoneNo: zone.zoneNo, zoneName, sectorNo: "", sectorName: "", branch: areaRaw, unknownZone: false, sectorUnknown: false };
}


function buildRecord(cells, idx, i) {
  const get = (k) => (idx[k] !== undefined ? clean(cells[idx[k]]) : "");
  const name = get("name");
  if (!name) return { skip: true };
  const phoneRaw = get("phone");
  const phone = normalizePhone(phoneRaw);
  const area = resolveArea(get("zone"), get("sectorBranch"));
  const notes = get("notes");
  const category = get("category");
  const role = get("role");
  const instrument = get("instrument");
  const designation = get("designation");
  const checkRaw = get("check");
  const needsCheck =
    !!checkRaw ||
    area.unknownZone ||
    area.sectorUnknown ||
    /no phone|group entry|needs? check/i.test(notes) ||
    !phone;
  const personId = makePersonKey({
    name, phone, zoneType: area.zoneType, zoneNo: area.zoneNo, sectorNo: area.sectorNo, branch: area.branch,
  });
  return {
    skip: false,
    flags: { missingPhone: !phone, unknownZone: area.unknownZone, sectorMissing: area.sectorUnknown },
    record: {
      personId,
      code: clean(area.zoneNo || "NA").replace(/\s+/g, "") + "-" + String(i).padStart(4, "0"),
      name,
      nameLocal: get("nameLocal"),
      phone,
      zoneType: area.zoneType,
      zoneNo: area.zoneNo,
      zoneName: area.zoneName,
      sectorNo: area.sectorNo,
      sectorName: area.sectorName,
      branch: area.branch,
      category,
      role,
      instrument,
      designation,
      notes,
      needsCheck,
      source: "import",
      createdBy: "import",
      meta: {
        sourceFile: get("sourceFile"),
        emailSubject: get("emailSubject"),
        emailDate: get("emailDate"),
        emailFrom: get("emailFrom"),
        sourceRef: get("sourceRef"),
        phoneRaw,
        rawSector: clean(get("sectorBranch")),
        row: i + 2,
      },
    },
  };
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  if (!args.file) {
    console.error("Usage: node scripts/event-attendance/extract-xlsx.mjs --file <xlsx> [--slug <slug>] [--sheet <name>] [--out <json>]");
    process.exit(1);
  }
  const slug = normalizeSlug(args.slug || "event");
  const buf = fs.readFileSync(args.file);
  const zip = readZip(buf);
  const sheets = parseWorkbook(buf, zip);
  if (!sheets.length) throw new Error("No sheets found in workbook");

  let sheet = sheets[0];
  if (args.sheet) {
    const found = sheets.find((s) => normHeader(s.name) === normHeader(args.sheet));
    if (!found) throw new Error("Sheet not found. Available: " + sheets.map((s) => s.name).join(" | "));
    sheet = found;
  }
  const xml = readEntry(buf, zip, sheet.file);
  if (!xml) throw new Error("Could not read sheet file " + sheet.file);
  const shared = parseSharedStrings(buf, zip);
  const rows = parseSheet(xml, shared);
  if (rows.length < 2) throw new Error("Sheet has no data rows");

  const { index, mapping } = mapHeaders(rows[0].cells || []);
  if (index.name === undefined) {
    throw new Error("No Name column found. Headers: " + (rows[0].cells || []).join(" | "));
  }

  const records = [];
  const seen = new Set();
  const stats = { rows: 0, imported: 0, skippedEmpty: 0, duplicates: 0, missingPhone: 0, unknownZone: 0, sectorMissing: 0, needsCheck: 0 };
  const dupExamples = [];

  for (let i = 1; i < rows.length; i++) {
    const built = buildRecord(rows[i].cells || [], index, i);
    if (built.skip) { stats.skippedEmpty++; continue; }
    stats.rows++;
    if (built.flags.missingPhone) stats.missingPhone++;
    if (built.flags.unknownZone) stats.unknownZone++;
    if (built.flags.sectorMissing) stats.sectorMissing++;
    const rec = built.record;
    if (rec.needsCheck) stats.needsCheck++;
    if (seen.has(rec.personId)) {
      stats.duplicates++;
      if (dupExamples.length < 8) dupExamples.push(rec.name);
      continue;
    }
    seen.add(rec.personId);
    records.push(rec);
    stats.imported++;
  }

  const out = {
    slug,
    generatedAt: new Date().toISOString(),
    source: path.basename(args.file),
    sheet: sheet.name,
    mapping,
    stats,
    duplicateExamples: dupExamples,
    records,
  };
  const outPath = args.out ? path.resolve(args.out) : path.join(__dirname, `${slug}-roster.json`);
  fs.writeFileSync(outPath, JSON.stringify(out, null, 1));

  console.log("Sheet:", sheet.name);
  console.log("Column mapping:");
  for (const [k, v] of Object.entries(mapping)) console.log("  " + k.padEnd(14), "→", v);
  console.log("Stats:", stats);
  if (dupExamples.length) console.log("Duplicate examples:", dupExamples.join(", "));
  console.log("Wrote:", outPath);
  console.log("Sample:");
  for (const r of records.slice(0, 5)) {
    console.log(" ", r.code, "|", r.name, "|", r.phone || "(no phone)", "|", r.zoneNo, r.zoneName, "|", r.sectorNo, r.sectorName || r.branch, "| needsCheck=" + r.needsCheck);
  }
}

main();



