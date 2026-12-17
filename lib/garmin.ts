"use client";
// Import des pesées Garmin, entièrement dans le navigateur.
// Formats acceptés :
//  • CSV exporté depuis Garmin Connect (Santé > Poids > Exporter) — colonnes Date / Poids / % graisse / masse musculaire
//  • Archive de données Garmin (« Exporter vos données », .zip) — fichiers *userBioMetrics*.json
//  • Un fichier JSON isolé de cette archive
import JSZip from "jszip";

export type ImportedWeight = { date: string; kg: number; fat_pct: number | null; muscle_kg: number | null };

const MONTHS: Record<string, number> = {
  jan: 1, janv: 1, january: 1, janvier: 1,
  feb: 2, fev: 2, fevr: 2, february: 2, fevrier: 2,
  mar: 3, mars: 3, march: 3,
  apr: 4, avr: 4, april: 4, avril: 4,
  may: 5, mai: 5,
  jun: 6, juin: 6, june: 6,
  jul: 7, juil: 7, july: 7, juillet: 7,
  aug: 8, aou: 8, august: 8, aout: 8,
  sep: 9, sept: 9, september: 9, septembre: 9,
  oct: 10, october: 10, octobre: 10,
  nov: 11, november: 11, novembre: 11,
  dec: 12, december: 12, decembre: 12,
};
const strip = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
const iso = (y: number, m: number, d: number) =>
  y > 1990 && m >= 1 && m <= 12 && d >= 1 && d <= 31
    ? `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`
    : null;

/** Reconnaît 2026-12-07, 07/12/2026, 7.12.2026, « Dec 7, 2026 », « 7 déc. 2026 », ms depuis 1970. */
export function parseDate(raw: unknown): string | null {
  if (typeof raw === "number" && raw > 1e11) return new Date(raw).toISOString().slice(0, 10);
  const s = strip(String(raw ?? "").trim());
  let m = s.match(/(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return iso(+m[1], +m[2], +m[3]);
  m = s.match(/(\d{1,2})[/.](\d{1,2})[/.](\d{4})/);
  if (m) return iso(+m[3], +m[2], +m[1]); // format belge : jour/mois/année
  m = s.match(/([a-z]+)\.?\s+(\d{1,2}),?\s+(\d{4})/);
  if (m && MONTHS[m[1]]) return iso(+m[3], MONTHS[m[1]], +m[2]);
  m = s.match(/(\d{1,2})\s+([a-z]+)\.?\s+(\d{4})/);
  if (m && MONTHS[m[2]]) return iso(+m[3], MONTHS[m[2]], +m[1]);
  return null;
}

const num = (s: string) => {
  const m = String(s).replace(",", ".").match(/-?\d+(\.\d+)?/);
  return m ? parseFloat(m[0]) : NaN;
};
const toKg = (v: number, unitHint = "") => {
  if (!isFinite(v) || v <= 0) return NaN;
  if (/lb/.test(unitHint)) return v * 0.45359237;
  if (v > 1000) return v / 1000; // grammes (archive Garmin)
  return v;
};
const ok = (kg: number) => isFinite(kg) && kg >= 30 && kg <= 250;

function splitCsv(line: string, sep: string): string[] {
  const out: string[] = [];
  let cur = "", q = false;
  for (const c of line) {
    if (c === '"') q = !q;
    else if (c === sep && !q) { out.push(cur); cur = ""; }
    else cur += c;
  }
  out.push(cur);
  return out.map((x) => x.trim());
}

export function parseCsv(text: string): ImportedWeight[] {
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/).filter((l) => l.trim());
  if (!lines.length) return [];
  const sep = (lines[0].match(/;/g)?.length ?? 0) > (lines[0].match(/,/g)?.length ?? 0) ? ";" : ",";
  const head = splitCsv(lines[0], sep).map(strip);
  const find = (re: RegExp) => head.findIndex((h) => re.test(h));
  let iDate = find(/date|time|jour|heure/);
  let iKg = find(/^(weight|poids)|weight|poids/);
  const iFat = find(/fat|graisse/);
  const iMus = find(/muscle/);
  const hasHeader = iKg >= 0;
  if (!hasHeader) { iDate = 0; iKg = 1; }

  const out = new Map<string, ImportedWeight>();
  let pendingDate: string | null = null; // Garmin met parfois la date sur une ligne seule, puis l'heure + poids
  for (const line of lines.slice(hasHeader ? 1 : 0)) {
    const cols = splitCsv(line, sep);
    const date = parseDate(cols[iDate] ?? "") ?? parseDate(line);
    const kg = toKg(num(cols[iKg] ?? ""), strip(cols[iKg] ?? "") + head[iKg]);
    if (date && !ok(kg)) { pendingDate = date; continue; }
    const d = date ?? pendingDate;
    if (!d || !ok(kg)) continue;
    const fat = iFat >= 0 ? num(cols[iFat]) : NaN;
    const mus = iMus >= 0 ? toKg(num(cols[iMus]), strip(cols[iMus] ?? "")) : NaN;
    if (!out.has(d)) // première pesée du jour (la plus récente dans l'export Garmin)
      out.set(d, {
        date: d, kg: Math.round(kg * 10) / 10,
        fat_pct: isFinite(fat) && fat > 2 && fat < 70 ? Math.round(fat * 10) / 10 : null,
        muscle_kg: isFinite(mus) && mus > 10 && mus < 100 ? Math.round(mus * 10) / 10 : null,
      });
  }
  return [...out.values()];
}

/** Parcourt n'importe quel JSON Garmin et garde les objets qui ont une date et un poids. */
export function parseJson(data: unknown): ImportedWeight[] {
  const out = new Map<string, ImportedWeight>();
  const visit = (o: unknown) => {
    if (Array.isArray(o)) return o.forEach(visit);
    if (!o || typeof o !== "object") return;
    const r = o as Record<string, unknown>;
    const meta = (r.metaData ?? {}) as Record<string, unknown>;
    const rawW = r.weight ?? r.weightInGrams ?? r.weightKg;
    if (rawW != null) {
      const date = parseDate(meta.calendarDate ?? r.calendarDate ?? r.date ?? r.timestampGMT ?? r.samplePk ?? r.timestamp);
      const kg = toKg(Number(rawW));
      if (date && ok(kg)) {
        const fat = Number(r.bodyFat ?? r.bodyFatPercentage ?? NaN);
        const mus = toKg(Number(r.muscleMass ?? r.muscleMassInGrams ?? NaN));
        out.set(date, {
          date, kg: Math.round(kg * 10) / 10,
          fat_pct: isFinite(fat) && fat > 2 && fat < 70 ? Math.round(fat * 10) / 10 : null,
          muscle_kg: isFinite(mus) && mus > 10 && mus < 100 ? Math.round(mus * 10) / 10 : null,
        });
      }
    }
    Object.values(r).forEach((v) => typeof v === "object" && visit(v));
  };
  visit(data);
  return [...out.values()];
}

export async function parseGarminFile(file: File): Promise<ImportedWeight[]> {
  const name = file.name.toLowerCase();
  let rows: ImportedWeight[] = [];
  if (name.endsWith(".zip")) {
    const zip = await JSZip.loadAsync(file);
    const files = Object.values(zip.files).filter(
      (f) => !f.dir && /\.json$/i.test(f.name) && /biometric|weight|wellness/i.test(f.name),
    );
    for (const f of files) {
      try { rows = rows.concat(parseJson(JSON.parse(await f.async("string")))); } catch { /* fichier ignoré */ }
    }
  } else if (name.endsWith(".json")) {
    rows = parseJson(JSON.parse(await file.text()));
  } else {
    rows = parseCsv(await file.text());
  }
  const byDate = new Map(rows.map((r) => [r.date, r]));
  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
}
