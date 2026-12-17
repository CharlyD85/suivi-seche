"use client";
import { useState } from "react";
import { supabase, todayISO, fmt, START_KG, TARGET_KG, type Weight } from "@/lib/supabase";
import { parseGarminFile, type ImportedWeight } from "@/lib/garmin";

const dShort = (s: string) => new Date(s + "T12:00:00").toLocaleDateString("fr-BE", { day: "numeric", month: "short" });

function Chart({ weights }: { weights: Weight[] }) {
  const [range, setRange] = useState<"3m" | "all">("3m");
  const cutoff = new Date(); cutoff.setMonth(cutoff.getMonth() - 3);
  const pts = range === "all" ? weights : weights.filter((w) => w.date >= cutoff.toISOString().slice(0, 10));
  const W = 640, H = 200, L = 40, R = 12, T = 12, B = 28;
  const vals = pts.map((w) => w.kg).concat([TARGET_KG]);
  const lo = Math.floor(Math.min(...vals) - 1), hi = Math.ceil(Math.max(...vals, START_KG) + 1);
  const t0 = pts.length ? Date.parse(pts[0].date) : Date.now();
  const t1 = pts.length > 1 ? Date.parse(pts[pts.length - 1].date) : t0 + 7 * 864e5;
  const x = (t: number) => L + (W - L - R) * ((t - t0) / Math.max(1, t1 - t0));
  const y = (v: number) => T + (H - T - B) * (1 - (v - lo) / (hi - lo));
  const step = hi - lo > 8 ? 2 : 1;
  const grid: number[] = []; for (let v = lo; v <= hi; v += step) grid.push(v);
  const P = pts.map((w) => [x(Date.parse(w.date)), y(w.kg)] as const);
  // Moyenne mobile sur 7 jours : la tendance compte plus qu'une pesée isolée
  const avg = pts.map((w) => {
    const t = Date.parse(w.date);
    const win = pts.filter((v) => { const d = Date.parse(v.date); return d <= t && d > t - 7 * 864e5; });
    return [x(t), y(win.reduce((a, v) => a + v.kg, 0) / win.length)] as const;
  });
  return (
    <>
      <div className="row" style={{ marginTop: 8 }}>
        <button type="button" className="chip" aria-pressed={range === "3m"} onClick={() => setRange("3m")}>3 mois</button>
        <button type="button" className="chip" aria-pressed={range === "all"} onClick={() => setRange("all")}>Tout</button>
      </div>
      <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Évolution du poids">
        {grid.map((v) => (
          <g key={v}>
            <line x1={L} x2={W - R} y1={y(v)} y2={y(v)} stroke="var(--line)" strokeWidth="1" />
            <text x={L - 6} y={y(v) + 4} textAnchor="end" fontSize="11" fill="var(--muted)">{v}</text>
          </g>
        ))}
        {P.length > 1 && (
          <polygon fill="var(--accent-soft)" opacity=".7"
            points={`${P[0][0]},${H - B} ${P.map((p) => p.join(",")).join(" ")} ${P[P.length - 1][0]},${H - B}`} />
        )}
        <line x1={L} x2={W - R} y1={y(TARGET_KG)} y2={y(TARGET_KG)} stroke="var(--hi)" strokeDasharray="5 4" strokeWidth="1.5" />
        <text x={W - R} y={y(TARGET_KG) - 5} textAnchor="end" fontSize="11" fill="var(--hi)">Objectif {TARGET_KG} kg</text>
        {P.length > 0 && <polyline fill="none" stroke="var(--accent)" strokeWidth="1.5" strokeOpacity=".5" strokeLinejoin="round" points={P.map((p) => p.join(",")).join(" ")} />}
        {P.map((p, i) => <circle key={i} cx={p[0]} cy={p[1]} r="2.5" fill="var(--accent)" />)}
        {avg.length > 1 && <polyline fill="none" stroke="var(--accent)" strokeWidth="3" strokeLinejoin="round" points={avg.map((p) => p.join(",")).join(" ")} />}
        {P.length > 0 && <circle cx={P[P.length - 1][0]} cy={P[P.length - 1][1]} r="5" fill="var(--accent)" stroke="var(--surface)" strokeWidth="2" />}
        {pts.length > 0 ? (
          <>
            <text x={L} y={H - 8} fontSize="11" fill="var(--muted)">{dShort(pts[0].date)}</text>
            {pts.length > 1 && <text x={W - R} y={H - 8} textAnchor="end" fontSize="11" fill="var(--muted)">{dShort(pts[pts.length - 1].date)}</text>}
          </>
        ) : (
          <text x={(W + L) / 2} y={H / 2} textAnchor="middle" fontSize="13" fill="var(--muted)">Ajoute une première pesée pour tracer la courbe</text>
        )}
      </svg>
      <p className="muted" style={{ margin: 0, fontSize: ".8rem" }}>Trait épais : moyenne sur 7 jours. Points : chaque pesée.</p>
    </>
  );
}

function GarminImport({ userId, reload }: { userId: string; reload: () => Promise<void> }) {
  const [rows, setRows] = useState<ImportedWeight[] | null>(null);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  async function onFile(f: File | undefined) {
    if (!f) return;
    setMsg(""); setRows(null); setBusy(true);
    try {
      const r = await parseGarminFile(f);
      if (!r.length) setMsg("Aucune pesée trouvée dans ce fichier. Vérifie que c'est bien l'export « Poids » de Garmin Connect.");
      setRows(r);
    } catch (e) {
      setMsg("Fichier illisible : " + (e instanceof Error ? e.message : String(e)));
    } finally { setBusy(false); }
  }

  async function save() {
    if (!rows?.length) return;
    setBusy(true);
    const { error } = await supabase.from("weights").upsert(
      rows.map((r) => ({ user_id: userId, date: r.date, kg: r.kg, fat_pct: r.fat_pct, muscle_kg: r.muscle_kg, source: "garmin", updated_at: new Date().toISOString() })),
      { onConflict: "user_id,date" },
    );
    setBusy(false);
    if (error) { setMsg("Import refusé : " + error.message); return; }
    setMsg(`${rows.length} pesée${rows.length > 1 ? "s" : ""} importée${rows.length > 1 ? "s" : ""}.`);
    setRows(null);
    await reload();
  }

  return (
    <details>
      <summary>Importer depuis Garmin</summary>
      <div className="stack" style={{ marginTop: 10 }}>
        <p className="muted" style={{ margin: 0, fontSize: ".9rem" }}>
          Sur <a href="https://connect.garmin.com/modern/weight" target="_blank" rel="noopener">Garmin Connect (web) › Santé › Poids</a>,
          choisis la période puis <b>Exporter</b> : tu obtiens un fichier CSV. Tu peux aussi déposer l&apos;archive complète
          « Exporter vos données » (.zip). Les pesées du même jour sont remplacées.
        </p>
        <label className="drop">
          <input type="file" accept=".csv,.txt,.json,.zip" onChange={(e) => onFile(e.target.files?.[0])} />
          {busy ? "Lecture…" : "Choisir le fichier Garmin (CSV, JSON ou ZIP)"}
        </label>
        {rows && rows.length > 0 && (
          <>
            <p style={{ margin: 0 }}>
              <b>{rows.length}</b> pesée{rows.length > 1 ? "s" : ""} trouvée{rows.length > 1 ? "s" : ""}, du {dShort(rows[0].date)} au {dShort(rows[rows.length - 1].date)}
              {" "}(dernière : {fmt(rows[rows.length - 1].kg)} kg).
            </p>
            <div className="row">
              <button className="btn" type="button" disabled={busy} onClick={save}>Importer</button>
              <button className="btn ghost" type="button" onClick={() => setRows(null)}>Annuler</button>
            </div>
          </>
        )}
        {msg && <span className="saved" style={{ color: msg.includes("importée") ? "var(--ok)" : "var(--no)" }}>{msg}</span>}
      </div>
    </details>
  );
}

export default function WeightCard({ userId, weights, reload }: { userId: string; weights: Weight[]; reload: () => Promise<void> }) {
  const [date, setDate] = useState(todayISO());
  const [kg, setKg] = useState("");
  const [waist, setWaist] = useState("");
  const [saved, setSaved] = useState("");

  async function add(e: React.FormEvent) {
    e.preventDefault();
    const k = parseFloat(kg.replace(",", ".")), w = parseFloat(waist.replace(",", "."));
    if (!date || !(k > 0)) return;
    const { error } = await supabase.from("weights").upsert(
      { user_id: userId, date, kg: k, waist: w > 0 ? w : null, source: "manuel", updated_at: new Date().toISOString() },
      { onConflict: "user_id,date" },
    );
    if (error) { setSaved("Erreur : " + error.message); return; }
    setKg(""); setWaist(""); setSaved("Pesée enregistrée"); setTimeout(() => setSaved(""), 2500);
    await reload();
  }

  async function del(d: string) {
    if (!confirm(`Supprimer la pesée du ${dShort(d)} ?`)) return;
    await supabase.from("weights").delete().eq("date", d);
    await reload();
  }

  return (
    <section className="card stack" id="poids" style={{ gap: 6 }}>
      <h2>Poids</h2>
      <form className="wform" onSubmit={add}>
        <label>Date<input type="date" value={date} onChange={(e) => setDate(e.target.value)} required /></label>
        <label>Poids (kg)<input type="text" inputMode="decimal" value={kg} onChange={(e) => setKg(e.target.value)} placeholder="82,4" required /></label>
        <label>Tour de taille (cm)<input type="text" inputMode="decimal" value={waist} onChange={(e) => setWaist(e.target.value)} /></label>
        <button className="btn" type="submit">Ajouter</button>
      </form>
      <span className="saved">{saved}</span>
      <Chart weights={weights} />
      <ul className="wlist">
        {weights.slice(-6).reverse().map((w) => (
          <li key={w.date} className="num">
            <span>{new Date(w.date + "T12:00:00").toLocaleDateString("fr-BE", { weekday: "short", day: "numeric", month: "short" })}</span>
            <b>{fmt(w.kg)} kg</b>
            {w.waist ? <span className="muted">{fmt(w.waist)} cm</span> : null}
            {w.fat_pct ? <span className="muted">{fmt(Number(w.fat_pct))} %</span> : null}
            <span className={`src ${w.source === "garmin" ? "garmin" : ""}`}>{w.source === "garmin" ? "Garmin" : "Manuel"}</span>
            <button type="button" className="del" onClick={() => del(w.date)}>Supprimer</button>
          </li>
        ))}
      </ul>
      <GarminImport userId={userId} reload={reload} />
    </section>
  );
}
