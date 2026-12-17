"use client";
import { useEffect, useState } from "react";
import { supabase, type NotifSettings } from "@/lib/supabase";
import { pushSupport, currentSubscription, enablePush, disablePush, sendTestPush, type PushSupport } from "@/lib/push";

const DEFAULTS: NotifSettings = { new_plan: true, session_reminder: true, reminder_hour: 18, weigh_reminder: true };

export default function Notifications({ userId }: { userId: string }) {
  const [support, setSupport] = useState<PushSupport>("unsupported");
  const [on, setOn] = useState(false);
  const [s, setS] = useState<NotifSettings>(DEFAULTS);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setSupport(pushSupport());
    currentSubscription().then((sub) => setOn(!!sub && Notification.permission === "granted")).catch(() => {});
    supabase.from("notification_settings").select("new_plan,session_reminder,reminder_hour,weigh_reminder").maybeSingle()
      .then(({ data }) => { if (data) setS(data as NotifSettings); });
  }, []);

  async function update(patch: Partial<NotifSettings>) {
    const next = { ...s, ...patch };
    setS(next);
    await supabase.from("notification_settings").upsert({ user_id: userId, ...next, updated_at: new Date().toISOString() }, { onConflict: "user_id" });
  }

  async function toggle() {
    setBusy(true); setMsg("");
    try {
      if (on) { await disablePush(); setOn(false); }
      else { await enablePush(); setOn(true); setMsg("Notifications activées sur cet appareil."); }
    } catch (e) { setMsg(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(false); }
  }

  async function test() {
    setBusy(true);
    try {
      const r = await sendTestPush();
      setMsg(r.sent ? "Notification de test envoyée." : "Aucun appareil n'a reçu la notification.");
    } catch (e) { setMsg(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(false); }
  }

  return (
    <section className="card stack">
      <h2>Notifications</h2>
      {support === "ios-install" && (
        <p className="muted" style={{ margin: 0 }}>
          Sur iPhone, ajoute d&apos;abord l&apos;appli à l&apos;écran d&apos;accueil (bouton Partager › « Sur l&apos;écran d&apos;accueil »),
          puis ouvre-la depuis son icône pour activer les notifications.
        </p>
      )}
      {support === "unsupported" && <p className="muted" style={{ margin: 0 }}>Ce navigateur ne gère pas les notifications.</p>}
      {support === "ok" && (
        <div className="row">
          <button className={on ? "btn ghost" : "btn"} type="button" disabled={busy} onClick={toggle}>
            {on ? "Désactiver sur cet appareil" : "Activer sur cet appareil"}
          </button>
          {on && <button className="btn ghost" type="button" disabled={busy} onClick={test}>Envoyer un test</button>}
        </div>
      )}
      {msg && <span className="saved">{msg}</span>}
      <div>
        <label className="switch"><span>Nouveau programme (lundi)</span>
          <input type="checkbox" checked={s.new_plan} onChange={(e) => update({ new_plan: e.target.checked })} /></label>
        <label className="switch">
          <span>Rappel si la séance du jour n&apos;est pas cochée, à{" "}
            <select value={s.reminder_hour} onChange={(e) => update({ reminder_hour: Number(e.target.value) })} aria-label="Heure du rappel">
              {Array.from({ length: 17 }, (_, i) => i + 6).map((h) => <option key={h} value={h}>{h} h</option>)}
            </select>
          </span>
          <input type="checkbox" checked={s.session_reminder} onChange={(e) => update({ session_reminder: e.target.checked })} /></label>
        <label className="switch"><span>Rappel de pesée (lundi et jeudi, 7 h)</span>
          <input type="checkbox" checked={s.weigh_reminder} onChange={(e) => update({ weigh_reminder: e.target.checked })} /></label>
      </div>
    </section>
  );
}
