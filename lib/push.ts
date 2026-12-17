"use client";
// Notifications push (Web Push) côté navigateur — même mécanique que BalanceHome.
import { supabase } from "@/lib/supabase";

const FUNCTION = "seche-push";

export type PushSupport =
  | "ok"
  | "unsupported" // navigateur sans Web Push
  | "ios-install"; // iPhone/iPad : il faut d'abord ajouter l'appli à l'écran d'accueil

export function isIOS(): boolean {
  if (typeof navigator === "undefined") return false;
  return (
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
  );
}

export function isStandalone(): boolean {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia?.("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

export function pushSupport(): PushSupport {
  if (typeof window === "undefined") return "unsupported";
  const hasApis =
    "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
  if (isIOS() && !isStandalone()) return "ios-install";
  return hasApis ? "ok" : "unsupported";
}

export function registerServiceWorker() {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;
  navigator.serviceWorker
    .register("/sw.js")
    .catch((e) => console.warn("Service worker non enregistré", e));
}

async function registration() {
  registerServiceWorker();
  return navigator.serviceWorker.ready;
}

export async function currentSubscription(): Promise<PushSubscription | null> {
  if (pushSupport() !== "ok") return null;
  const reg = await navigator.serviceWorker.getRegistration();
  return (await reg?.pushManager.getSubscription()) ?? null;
}

let publicKey: string | null = null;
async function getPublicKey(): Promise<string> {
  if (publicKey) return publicKey;
  const { data, error } = await supabase.functions.invoke<{ publicKey: string }>(FUNCTION, {
    method: "GET",
  });
  if (error || !data?.publicKey) throw new Error("Impossible de récupérer la clé de notification");
  publicKey = data.publicKey;
  return publicKey;
}

function urlBase64ToUint8Array(base64: string): Uint8Array<ArrayBuffer> {
  const padded = (base64 + "=".repeat((4 - (base64.length % 4)) % 4))
    .replace(/-/g, "+")
    .replace(/_/g, "/");
  const raw = atob(padded);
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

/** Demande l'autorisation, abonne cet appareil et l'enregistre pour l'utilisateur connecté. */
export async function enablePush(): Promise<void> {
  // Doit être appelé directement depuis un clic (exigence Safari / iOS)
  const permission = await Notification.requestPermission();
  if (permission !== "granted") {
    throw new Error(
      permission === "denied"
        ? "Notifications refusées. Réactive-les dans les réglages de l'appareil."
        : "Autorisation non accordée.",
    );
  }
  const reg = await registration();
  const key = await getPublicKey();
  let sub = await reg.pushManager.getSubscription();
  if (!sub) {
    sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(key),
    });
  }
  const json = sub.toJSON();
  const { error } = await supabase.rpc("push_subscribe", {
    _endpoint: sub.endpoint,
    _p256dh: json.keys?.p256dh ?? "",
    _auth: json.keys?.auth ?? "",
    _user_agent: navigator.userAgent.slice(0, 300),
  });
  if (error) throw error;
}

export async function disablePush(): Promise<void> {
  const sub = await currentSubscription();
  if (!sub) return;
  await supabase.rpc("push_unsubscribe", { _endpoint: sub.endpoint });
  await sub.unsubscribe();
}

/** Ré-enregistre l'abonnement de cet appareil (ex. après changement de compte). */
export async function syncPushSubscription(): Promise<void> {
  if (pushSupport() !== "ok" || Notification.permission !== "granted") return;
  const sub = await currentSubscription();
  if (!sub) return;
  const json = sub.toJSON();
  await supabase.rpc("push_subscribe", {
    _endpoint: sub.endpoint,
    _p256dh: json.keys?.p256dh ?? "",
    _auth: json.keys?.auth ?? "",
    _user_agent: navigator.userAgent.slice(0, 300),
  });
}

export async function sendTestPush(): Promise<{ sent: number; failed: number }> {
  const { data, error } = await supabase.functions.invoke<{ sent: number; failed: number }>(
    FUNCTION,
    {
      body: { action: "test" },
    },
  );
  if (error) throw error;
  return data ?? { sent: 0, failed: 0 };
}
