"use client";
import { createBrowserClient } from "@supabase/ssr";

// Même projet que BalanceHome, PackSmart et Nos Envies : mêmes comptes Google, schéma « seche »
export const supabase = createBrowserClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
  { db: { schema: "seche" } },
);

export const START_KG = 84;
export const TARGET_KG = 75;

export type Kind = "force" | "hiit" | "marche" | "mobilite" | "repos";
export type Exercise = { name: string; prescription?: string; easier?: string; harder?: string };
export type Session = {
  id: string; day: string; title: string; kind: Kind; duration?: string; note?: string;
  exercises?: Exercise[];
};
export type Plan = {
  week_id: string; cycle: number; week: number; phase: string | null; goal: string | null;
  start_date: string; steps_goal: number | null; sessions: Session[]; tips: string[];
};
export type Status = "" | "done" | "partial" | "skip";
export type SessionLog = { status?: Status; feel?: string; note?: string };
export type Log = { week_id: string; sessions: Record<string, SessionLog>; comment: string };
export type Weight = {
  date: string; kg: number; waist: number | null; fat_pct: number | null; muscle_kg: number | null;
  source: "manuel" | "garmin";
};
export type NotifSettings = {
  new_plan: boolean; session_reminder: boolean; reminder_hour: number; weigh_reminder: boolean;
};

export const KIND_LABEL: Record<string, string> = {
  force: "Renforcement", hiit: "HIIT", marche: "Marche", repos: "Repos", mobilite: "Mobilité",
};

export function todayISO() {
  const d = new Date();
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 10);
}

export const fmt = (n: number) =>
  (Math.round(n * 10) / 10).toLocaleString("fr-BE", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** Semaine dont start_date ≤ aujourd'hui < start_date + 7, sinon la plus récente. */
export function currentPlanId(plans: Plan[]): string | null {
  const t = todayISO();
  const cur = plans.find((p) => {
    const end = new Date(p.start_date + "T12:00:00");
    end.setDate(end.getDate() + 7);
    return p.start_date <= t && t < end.toISOString().slice(0, 10);
  });
  return (cur ?? plans[0])?.week_id ?? null;
}
