# Vellumic

A calm personal workspace: an interactive **calendar** for tasks and daily logs, a **daily journal**, a searchable **archive** of moments, finished projects and findings, **insights**, **reminders**, and AI search and reviews powered by Google Gemini.

## Features

- Calendar with month, week, day and list views; drag to reschedule (long-press on touch screens)
- Tasks with checklists, priorities and repeats (daily, weekdays, weekly, monthly; edit one or all later ones)
- Undo after deleting, from the toast
- Daily journal with mood, templates, prompts and a photo of the day; photos on archive items too (private storage)
- Today page with a getting-started checklist and a focus timer
- Export to Google Calendar / Apple Calendar / Outlook (`.ics`)
- Installable app (PWA) with an offline page
- Sign in with email or Google; forgot password; change email or password; delete account
- English and Indonesian everywhere, including the privacy policy (switch in the top bar or Settings)
- Search across titles, notes and tags of tasks, logs, journal and archive
- Error reports from the browser go to the `client_errors` table (no journal content)
- **Life Lab** (`/lab`): patterns in your own tasks, moods and journal (calculated in the browser), 7/14/21-day experiments with honest results and shareable images, and a personal rulebook with gentle nudges
- **Guide** (`/guide`): how to use every page, with steps, tips, a search box and FAQ (English and Indonesian)
- Public landing page at `/welcome`
- **Ask AI** (`/ai`): a general chat with Gemini for any question (maths, facts, writing, study help, code)
- Archive with filter chips (category, tags), an activity overview, day streak and "Surprise me"
- Two-step sign-in (authenticator app, TOTP), enforced by the database when turned on
- Calendar settings: week start, 12/24-hour time, time zone
- Offline mode: changes made without a connection wait on the device and sync automatically
- Habits & goals, reminders (in-app and Web Push), calendar subscription link
- Scheduled alerts on the Reminders page: pick a date and time, a built-in or uploaded sound (MP3/WAV/OGG, up to 3 MB and 30 s), an optional AI voice that reads the message (device speech), screen-only or sound + screen, and a banner, card or full-screen style, with Test, snooze and mute. Alerts and sound files stay in the browser and fire while a Vellumic tab is open.
- SEO: share image, `robots.txt`, `sitemap.xml`; private pages are `noindex`

Live: https://vellumic-app.vercel.app

## Tech

- [Next.js 16](https://nextjs.org) (App Router, TypeScript) + Tailwind CSS 4 + shadcn/ui-style components (`src/components/ui`)
- [Supabase](https://supabase.com): Postgres, Auth (email + password), row-level security
- Google Gemini API for AI search and reviews (server-side only)
- Hosted on Vercel

## Run it locally

1. Install Node.js 20+ and run `npm install`.
2. Copy `.env.example` to `.env.local` and fill in:

   | Variable | Where to find it | Secret? |
   |---|---|---|
   | `NEXT_PUBLIC_SUPABASE_URL` | Supabase → Project Settings → API | No |
   | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Supabase → Project Settings → API keys | No (protected by row-level security) |
   | `GEMINI_API_KEY` | https://aistudio.google.com/apikey | **Yes**, never commit it |
   | `GEMINI_MODEL` (optional) | e.g. `gemini-flash-lite-latest` | No |
   | `NEXT_PUBLIC_VAPID_PUBLIC_KEY` | your Web Push public key (reminders when the app is closed) | No |
   | `NEXT_PUBLIC_SITE_URL` (optional) | your custom domain, e.g. `https://vellumic.app` (for share links and the sitemap) | No |

   Closed-app reminders also need Supabase secrets `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` and `VAPID_SUBJECT` (Supabase → Edge Functions → Secrets). Two-step sign-in needs TOTP turned on in Supabase → Authentication → Multi-Factor (on by default).

3. Apply the database migrations in `supabase/migrations/` (in filename order) to your Supabase project.
4. `npm run dev` and open http://localhost:3000.

Useful commands: `npm run lint`, `npx tsc --noEmit`, `npm test` (unit tests), `npm run build`.

## Project layout

```
src/app/(app)/        signed-in pages: calendar (/), today, journal, archive, insights, goals, lab, reminders, search, ai, guide, settings
src/app/welcome/      public landing page
src/app/login/        sign in / create account / forgot password
src/app/reset-password/  choose a new password from the email link
src/app/privacy/      privacy policy (public; text in components/legal, contact email set in page.tsx)
src/app/auth/         email-link handlers (/auth/callback, /auth/confirm) and the two-step code page (/auth/mfa)
src/app/api/ai/       Gemini routes: ask, summary, lab, chat (require login)
src/components/       UI, grouped by page; shared primitives in components/ui
src/lib/data-store.tsx  loads and saves the signed-in user's data (Supabase), through the offline outbox (src/lib/offline.ts)
src/lib/lab.ts        Life Lab math (patterns, experiment results), tested in lab.test.ts
src/lib/lab-store.tsx Life Lab experiments and rules (Supabase)
src/lib/i18n*.ts(x)   English / Indonesian: wrap text in t("…"), translations in i18n-id.ts
src/lib/supabase/     browser, server and proxy clients + generated types
src/proxy.ts          refreshes the session and sends signed-out visitors to /login
supabase/migrations/  database schema, security policies and hardening
```

## Security model

- Every table has **row-level security**: a signed-in user can only read and change their own rows; signed-out visitors get nothing. `TRUNCATE` is revoked.
- The Gemini key is only read on the server. AI routes require a login, cap request size and are rate-limited per user, and read the user's records with the user's own session (so row-level security still applies).
- With two-step sign-in turned on, a restrictive policy on every table and on the photo bucket refuses sessions that have not entered the code (`private.mfa_satisfied()`).
- Redirects after login only go to paths on this site (`src/lib/safe-redirect.ts`).
- Security headers (frame blocking, nosniff, referrer policy, permissions policy, HSTS) are set in `next.config.ts`.

## Deploy

```
npx vercel@latest deploy --prod
```

Set the same environment variables in Vercel → Project → Settings → Environment Variables, and add the live URL to Supabase → Authentication → URL Configuration (Site URL, and Redirect URLs such as `https://vellumic-app.vercel.app/**`).

For Google sign-in, turn on the Google provider in Supabase → Authentication → Sign In / Providers (and allow manual identity linking so email users can connect Google later).
