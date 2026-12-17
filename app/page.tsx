"use client";
import { useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";
import { registerServiceWorker, syncPushSubscription } from "@/lib/push";
import Login from "@/components/Login";
import Tracker from "@/components/Tracker";

export default function Home() {
  const [session, setSession] = useState<Session | null | undefined>(undefined);

  useEffect(() => {
    registerServiceWorker();
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_e, s) => {
      setSession(s);
      if (s) syncPushSubscription().catch(() => {});
    });
    return () => data.subscription.unsubscribe();
  }, []);

  if (session === undefined) return <main><p className="muted">Chargement…</p></main>;
  if (!session) return <main><Login /></main>;
  return <Tracker userId={session.user.id} email={session.user.email ?? ""} />;
}
