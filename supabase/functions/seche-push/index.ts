// Edge Function « seche-push » : envoi des notifications Web Push de Suivi sèche.
// Déployée avec verify_jwt = false : elle fait sa propre authentification.
//
//   GET                                  -> { publicKey } (clé VAPID publique, créée au premier appel)
//   POST + en-tête x-push-secret         -> appel des triggers Postgres : { user_ids, title, body, url, kind }
//   POST + Authorization: Bearer <JWT>   -> { action: "test" } : notification de test vers ses propres appareils
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import { generateVapidKeys, sendPush, type VapidKeys } from "./webpush.ts";

const SUBJECT = "https://suivi-seche-kappa.vercel.app";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  db: { schema: "seche" },
  auth: { persistSession: false },
});

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...CORS, "Content-Type": "application/json" },
  });
}

type Config = {
  hook_secret: string | null;
  vapid_public: string | null;
  vapid_private_jwk: string | null;
};
let cached: { hookSecret: string; keys: VapidKeys } | null = null;

async function loadConfig() {
  if (cached) return cached;
  const read = async () => {
    const { data, error } = await db.rpc("push_config");
    if (error) throw error;
    return data as Config;
  };
  let cfg = await read();
  if (!cfg.vapid_public || !cfg.vapid_private_jwk) {
    const k = await generateVapidKeys();
    const { error } = await db.rpc("push_store_vapid", {
      _public: k.publicKey,
      _private_jwk: JSON.stringify(k.privateJwk),
    });
    if (error) throw error;
    cfg = await read(); // relit : si deux appels ont généré en même temps, seule la première paire est gardée
  }
  cached = {
    hookSecret: cfg.hook_secret ?? "",
    keys: { publicKey: cfg.vapid_public!, privateJwk: JSON.parse(cfg.vapid_private_jwk!) },
  };
  return cached;
}

function safeEqual(a: string, b: string) {
  if (!a || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

type Message = { title: string; body: string; url?: string; kind?: string };

async function deliver(userIds: string[], msg: Message) {
  const { keys } = await loadConfig();
  const { data: subs, error } = await db
    .from("push_subscriptions")
    .select("id,endpoint,p256dh,auth")
    .in("user_id", userIds);
  if (error) throw error;

  const payload = {
    title: msg.title,
    body: msg.body,
    url: msg.url ?? "/",
    tag: msg.kind ?? "seche",
  };
  const results = await Promise.all(
    (subs ?? []).map(async (s) => {
      try {
        const r = await sendPush(s, payload, keys, SUBJECT, { urgency: "normal", ttl: 24 * 3600 });
        return { id: s.id, ...r };
      } catch (e) {
        return { id: s.id, ok: false, status: 0, gone: false, body: String(e) };
      }
    }),
  );

  const gone = results.filter((r) => r.gone).map((r) => r.id);
  if (gone.length) await db.from("push_subscriptions").delete().in("id", gone);
  const ok = results.filter((r) => r.ok).map((r) => r.id);
  if (ok.length)
    await db
      .from("push_subscriptions")
      .update({ last_success_at: new Date().toISOString() })
      .in("id", ok);

  const failed = results.filter((r) => !r.ok && !r.gone);
  if (failed.length) console.error("Échecs push", JSON.stringify(failed));
  return {
    sent: ok.length,
    removed: gone.length,
    failed: failed.length,
    errors: failed.map((f) => `${f.status} ${f.body ?? ""}`),
  };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });

  try {
    if (req.method === "GET") {
      const { keys } = await loadConfig();
      return json({ publicKey: keys.publicKey });
    }
    if (req.method !== "POST") return json({ error: "Méthode non autorisée" }, 405);

    const body = await req.json().catch(() => ({}));

    // 1) Appel depuis un trigger Postgres
    const hookHeader = req.headers.get("x-push-secret");
    if (hookHeader !== null) {
      const { hookSecret } = await loadConfig();
      if (!safeEqual(hookHeader, hookSecret)) return json({ error: "Interdit" }, 403);
      const ids = Array.isArray(body.user_ids)
        ? body.user_ids.filter((x: unknown) => typeof x === "string")
        : [];
      if (!ids.length || typeof body.title !== "string")
        return json({ error: "Requête invalide" }, 400);
      return json(
        await deliver(ids, {
          title: body.title,
          body: String(body.body ?? ""),
          url: body.url,
          kind: body.kind,
        }),
      );
    }

    // 2) Appel d'un utilisateur connecté : notification de test vers ses propres appareils
    const token = req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "") ?? "";
    const { data: userData, error: userErr } = await db.auth.getUser(token);
    if (userErr || !userData.user) return json({ error: "Non authentifié" }, 401);

    if (body.action === "test") {
      const result = await deliver([userData.user.id], {
        title: "🔔 Suivi sèche",
        body: "Les notifications fonctionnent sur cet appareil !",
        url: "/",
        kind: "test",
      });
      return json(result);
    }
    return json({ error: "Action inconnue" }, 400);
  } catch (e) {
    console.error(e);
    return json({ error: e instanceof Error ? e.message : String(e) }, 500);
  }
});
