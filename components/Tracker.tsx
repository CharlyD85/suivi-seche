"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  supabase, currentPlanId, fmt, KIND_LABEL, START_KG, TARGET_KG,
  type Plan, type Log, type SessionLog, type Weight, type Exercise,
} from "@/lib/supabase";
import { exKey, figHTML, ytUrl, EX } from "@/lib/figures";
import WeightCard from "./WeightCard";
import Notifications from "./Notifications";

const EMPTY_LOG = (week_id: string): Log => ({ week_id, sessions: {}, comment: "" });
const DAY_IDS = ["dim", "lun", "mar", "mer", "jeu", "ven", "sam"];

export default function Tracker({ userId, email }: { userId: string; email: string }) {
  const [plans, setPlans] = useState<Plan[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [log, setLog] = useState<Log | null>(null);
  const [weights, setWeights] = useState<Weight[]>([]);
  const [banner, setBanner] = useState("");
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState<Exercise | null>(null);
  const [commentSaved, setCommentSaved] = useState("");
  const commentRef = useRef<HTMLTextAreaElement>(null);
  const logRef = useRef<Log | null>(null);
  logRef.current = log;
  const scrolledToToday = useRef(false);

  const loadPlans = useCallback(async () => {
    const { data, error } = await supabase
      .from("plans").select("*").order("start_date", { ascending: false }).limit(30);
    if (error) { setBanner("Impossible de charger le programme (" + error.message + ")."); return; }
    const ps = (data ?? []) as Plan[];
    setPlans(ps);
    setSelected((cur) => (cur && ps.some((p) => p.week_id === cur) ? cur : currentPlanId(ps)));
  }, []);

  const loadWeights = useCallback(async () => {
    const { data } = await supabase.from("weights").select("*").order("date", { ascending: true }).limit(2000);
    setWeights(((data ?? []) as Weight[]).map((w) => ({ ...w, kg: Number(w.kg), waist: w.waist == null ? null : Number(w.waist) })));
  }, []);

  useEffect(() => {
    Promise.all([loadPlans(), loadWeights()]).finally(() => setLoading(false));
    // Rafraîchit quand on revient sur l'appli (nouveau programme du lundi, pesée ajoutée ailleurs…)
    const onVis = () => { if (document.visibilityState === "visible") { loadPlans(); loadWeights(); } };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, [loadPlans, loadWeights]);

  useEffect(() => {
    if (!selected) return;
    setLog(null);
    supabase.from("logs").select("week_id,sessions,comment").eq("week_id", selected).maybeSingle()
      .then(({ data }) => setLog((data as Log) ?? EMPTY_LOG(selected)));
  }, [selected]);

  async function saveLog(next: Log) {
    setLog(next);
    const { error } = await supabase.from("logs").upsert(
      { user_id: userId, week_id: next.week_id, sessions: next.sessions, comment: next.comment, updated_at: new Date().toISOString() },
      { onConflict: "user_id,week_id" },
    );
    if (error) setBanner("Enregistrement impossible pour l'instant. Réessaie dans un moment.");
    else setBanner("");
  }

  function patchSession(sid: string, patch: SessionLog) {
    const cur = logRef.current; if (!cur) return;
    const s = { ...(cur.sessions[sid] ?? {}), ...patch };
    saveLog({ ...cur, sessions: { ...cur.sessions, [sid]: s } });
  }

  async function signOut() { await supabase.auth.signOut(); }

  const plan = plans.find((p) => p.week_id === selected) ?? null;
  const sessions = plan?.sessions ?? [];
  const trainable = sessions.filter((s) => s.kind !== "repos");
  const done = trainable.filter((s) => log?.sessions[s.id]?.status === "done").length;
  const wk = plan ? Number(plan.week) : 0;
  const last = weights[weights.length - 1];
  const cur = last ? last.kg : START_KG;
  const isCurrentWeek = plan && plan.week_id === currentPlanId(plans);
  const todayId = DAY_IDS[new Date().getDay()];

  // À l'ouverture : défile directement jusqu'à la séance du jour (sauf lien direct, ex. #poids depuis une notification)
  useEffect(() => {
    if (scrolledToToday.current || !log || !plan || !isCurrentWeek) return;
    scrolledToToday.current = true;
    if (location.hash) return;
    requestAnimationFrame(() => document.getElementById(`s-${todayId}`)?.scrollIntoView({ block: "start" }));
  }, [log, plan, isCurrentWeek, todayId]);

  return (
    <main>
      <div className="topbar">
        <span className="eyebrow">
          {plan
            ? `Cycle ${plan.cycle || 1} · Semaine ${plan.week}/12 · du ${new Date(plan.start_date + "T12:00:00").toLocaleDateString("fr-BE", { day: "numeric", month: "long" })}`
            : loading ? "Chargement…" : "Aucun programme pour l'instant"}
        </span>
        <button className="iconbtn" onClick={signOut} title={email}>Déconnexion</button>
      </div>

      <section className="hero">
        <h1>{plan?.phase || "Suivi sèche"}</h1>
        <p className="muted" style={{ margin: 0 }}>{plan?.goal || "Programme poids du corps, sans matériel. Objectif 75 kg."}</p>
        <div className="cycle" aria-label="Avancement dans le cycle de 12 semaines">
          {Array.from({ length: 12 }, (_, i) => <span key={i} className={i + 1 < wk ? "done" : i + 1 === wk ? "now" : ""} />)}
        </div>
        <div className="cycle-legend"><span>Sem. 1</span><span>Phase 1 · 2 · 3</span><span>Sem. 12</span></div>
      </section>

      {banner && <div className="banner">{banner}</div>}

      <section className="stats" aria-label="Résumé">
        <div className="stat"><small>Poids actuel</small><b className="num">{fmt(cur)} kg</b></div>
        <div className="stat"><small>Reste jusqu&apos;à {TARGET_KG} kg</small><b className="num">{cur <= TARGET_KG ? "Atteint" : "−" + fmt(cur - TARGET_KG) + " kg"}</b></div>
        <div className="stat"><small>Séances faites</small><b className="num">{trainable.length ? `${done}/${trainable.length}` : "–"}</b></div>
        <div className="stat"><small>Objectif de pas / jour</small><b className="num">{plan?.steps_goal ? Number(plan.steps_goal).toLocaleString("fr-BE") : "–"}</b></div>
      </section>

      <section className="stack" style={{ gap: 12 }}>
        <div className="between">
          <h2>Programme de la semaine</h2>
          <div className="weeks">
            {plans.slice(0, 8).map((p) => (
              <button key={p.week_id} type="button" className="chip" aria-pressed={p.week_id === selected} onClick={() => setSelected(p.week_id)}>
                Sem. {p.week}
              </button>
            ))}
          </div>
        </div>
        <div className="sessions">
          {!plan && !loading && <p className="muted">Le prochain programme apparaîtra ici lundi.</p>}
          {plan && sessions.map((s) => {
            const lg = log?.sessions[s.id] ?? {};
            const exs = s.exercises ?? [];
            const isRest = s.kind === "repos";
            return (
              <article key={s.id} id={`s-${s.id}`}
                className={`card session st-${lg.status || "none"}${isCurrentWeek && s.id === todayId ? " today" : ""}`}>
                <div className="s-head">
                  <span className="day">{s.day}{isCurrentWeek && s.id === todayId ? " · aujourd'hui" : ""}</span>
                  <h3>{s.title}</h3>
                  <span className={`kind ${s.kind}`}>{KIND_LABEL[s.kind] ?? s.kind}</span>
                  {s.duration && <span className="dur">{s.duration}</span>}
                </div>
                {s.note && <p className="s-note">{s.note}</p>}
                {exs.length > 0 && (
                  <ul className="ex">
                    {exs.map((e, i) => {
                      const k = exKey(e.name);
                      return (
                        <li key={i} className={k ? "has-fig" : ""}>
                          {k && (
                            <button type="button" className="thumb" aria-label={`Voir le mouvement : ${e.name}`}
                              onClick={() => setModal(e)} dangerouslySetInnerHTML={{ __html: figHTML(k) }} />
                          )}
                          <span className="txt">
                            <span><b>{e.name}</b>{e.prescription ? ` · ${e.prescription}` : ""}</span>
                            {(e.easier || e.harder) && (
                              <span className="alt">
                                {e.easier && `Plus facile : ${e.easier}`}{e.easier && e.harder && " · "}{e.harder && `Plus dur : ${e.harder}`}
                              </span>
                            )}
                            <a className="yt" href={ytUrl(k, e.name)} target="_blank" rel="noopener">Voir en vidéo sur YouTube</a>
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                )}
                {!isRest && log && (
                  <div className="controls">
                    {(["done", "partial", "skip"] as const).map((v) => (
                      <button key={v} type="button" className="st" data-v={v} aria-pressed={lg.status === v}
                        onClick={() => patchSession(s.id, { status: lg.status === v ? "" : v })}>
                        {{ done: "Fait", partial: "En partie", skip: "Pas fait" }[v]}
                      </button>
                    ))}
                    <select aria-label="Ressenti" value={lg.feel ?? ""} onChange={(e) => patchSession(s.id, { feel: e.target.value })}>
                      <option value="">Ressenti…</option>
                      {["facile", "ok", "dur", "trop dur"].map((f) => <option key={f} value={f}>{f[0].toUpperCase() + f.slice(1)}</option>)}
                    </select>
                    <input className="note-in" aria-label="Remarque sur la séance" placeholder="Remarque (reps, douleur…)"
                      defaultValue={lg.note ?? ""} key={`${selected}-${s.id}-${lg.note ?? ""}`}
                      onBlur={(e) => { const v = e.target.value.trim(); if ((lg.note ?? "") !== v) patchSession(s.id, { note: v }); }} />
                  </div>
                )}
              </article>
            );
          })}
        </div>
      </section>

      {plan && log && (
        <section className="card stack">
          <h2>Pour la semaine prochaine</h2>
          <p className="muted" style={{ margin: 0, fontSize: ".9rem" }}>Douleur, manque de temps, exercice trop facile… Claude en tient compte lundi.</p>
          <textarea ref={commentRef} key={`c-${selected}`} defaultValue={log.comment}
            placeholder="Ex. : genou sensible sur les jump squats, pompes trop faciles, pas dispo mercredi" />
          <div className="controls">
            <button className="btn" type="button" onClick={async () => {
              const cur = logRef.current; if (!cur) return;
              await saveLog({ ...cur, comment: commentRef.current?.value.trim() ?? "" });
              setCommentSaved("Remarque enregistrée"); setTimeout(() => setCommentSaved(""), 2500);
            }}>Enregistrer la remarque</button>
            <span className="saved">{commentSaved}</span>
          </div>
        </section>
      )}

      <WeightCard userId={userId} weights={weights} reload={loadWeights} />

      {plan && plan.tips?.length > 0 && (
        <section className="card">
          <h2 style={{ marginBottom: 8 }}>Conseils de la semaine</h2>
          <ul className="tips">{plan.tips.map((t, i) => <li key={i}>{t}</li>)}</ul>
        </section>
      )}

      <Notifications userId={userId} />

      <footer>
        Touche une animation pour l&apos;agrandir avec les consignes du mouvement. Chaque lundi à minuit, Claude lit les séances cochées,
        tes remarques et ton poids pour préparer la semaine suivante. En cas de douleur articulaire ou dans la poitrine, arrête et consulte.
      </footer>

      {modal && (() => {
        const k = exKey(modal.name);
        return (
          <div className="modal" onClick={(e) => { if (e.target === e.currentTarget) setModal(null); }}
            onKeyDown={(e) => { if (e.key === "Escape") setModal(null); }}>
            <div className="box" role="dialog" aria-modal="true" aria-labelledby="m-title">
              <button type="button" className="close" autoFocus onClick={() => setModal(null)}>Fermer</button>
              <div className="big" dangerouslySetInnerHTML={{ __html: figHTML(k) }} />
              <h3 id="m-title">{modal.name}</h3>
              {modal.prescription && <b>{modal.prescription}</b>}
              {k && <p className="cue" style={{ margin: 0 }}>{EX[k].cue}</p>}
              {(modal.easier || modal.harder) && (
                <span className="cue">
                  {modal.easier && `Plus facile : ${modal.easier}`}{modal.easier && modal.harder && " · "}{modal.harder && `Plus dur : ${modal.harder}`}
                </span>
              )}
              <a className="yt" href={ytUrl(k, modal.name)} target="_blank" rel="noopener">Voir en vidéo sur YouTube</a>
            </div>
          </div>
        );
      })()}
    </main>
  );
}
