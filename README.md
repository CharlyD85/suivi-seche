# Suivi sèche

Appli perso de Charly : programme d'entraînement de la semaine (animations des exercices), séances à cocher, ressenti et remarques, courbe de poids, import Garmin et notifications push.
Adresse : https://suivi-seche-kappa.vercel.app
Stack : Next.js (Vercel) + Supabase (`apps-charly`, schéma `seche`) + GitHub — comme Nos Envies et BalanceHome.

| Élément | Rôle |
| --- | --- |
| `supabase/migrations/…_seche_init.sql` | Tables `plans`, `logs`, `weights`, `push_subscriptions`, `notification_settings` (RLS par utilisateur), déclencheur « nouveau programme », rappels horaires via pg_cron |
| `supabase/functions/seche-push` | Edge Function d'envoi Web Push (clés VAPID dans le Vault) |
| `components/Tracker.tsx` | Écran principal : semaine, séances, coches, remarque pour la semaine suivante |
| `components/WeightCard.tsx` | Pesées, courbe (moyenne 7 jours), import Garmin (CSV, JSON ou archive ZIP) |
| `components/Notifications.tsx` | Activation des notifications par appareil + réglages des rappels |
| `lib/figures.ts` | Bonshommes animés des exercices (reconnus par mots-clés dans le nom) |

Le programme est écrit chaque lundi à 00 h par une tâche planifiée Claude dans `seche.plans` (une ligne par semaine ISO, ex. `2026-W52`).

## Lancer en local
```
cp .env.example .env.local   # ajouter la clé publiable
npm install && npm run dev
```
