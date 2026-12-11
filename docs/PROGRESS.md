# Progress

## 2026-12-07 · Phone experience

- No page scrolls sideways on phones any more (Settings was 830px wide).
- New bottom bar: Today · Calendar · **+** · Journal · Menu. "+" opens a sheet to add a journal entry, task, log, moment, project or finding. Menu reaches every other page, plus theme, language and sign out.
- Calendar on phones: one-row header, labelled view switcher, coloured dots in month view, swipe left/right to change month/week/day, "move to another day" button in the day sheet, long-press drag fixed on Android.
- Pull down from the top of any page to refresh.

## 2026-12-07 · Life Lab ("Lab Hidup")

New page `/lab` (desktop rail, and Menu on phones).

1. **Mirror** – patterns from the last 30/60/90 days, calculated in the browser (`src/lib/lab.ts`, no AI):
   busy days vs mood, best weekday, journaling vs next-day completion, tags/categories vs mood, morning vs afternoon tasks.
   Each shows both groups, the difference and the number of days. Needs at least 5 days per group
   (4 per weekday) and a difference of ≥ 0.3 mood points or ≥ 10 percentage points; otherwise it says "not enough data yet".
   Wording is always "tends to", never cause and effect. Sorted by strength.
2. **Experiments** – from a finding ("Make it an experiment") or by hand: habit, 7/14/21 days, metric (mood / % tasks done / journaling),
   start today or tomorrow, optional reminder time. Creates a daily repeating task tagged `Lab`. Pause/resume, end early, delete with Undo.
   Today page shows "Experiment day 6 of 14 · done 5 times" with a tick button.
3. **Results** – days the habit was done vs skipped (or vs the same number of days before, if it was never skipped):
   mood, % tasks done (habit task excluded), journaling, number of days. Verdict: seems to help / no clear difference / not enough data
   (needs 3 days on each side). Optional AI summary (`/api/ai/lab`, sends only the numbers). PNG card 1080×1920 and 1080×1080.
4. **My rulebook** – save a finished result to the Archive as a finding (linked to the experiment); "max tasks per day" rule from the
   busy-days finding or by hand. When a task pushes a day over the limit, a nudge offers Move to the next day / Ignore / Turn off rule,
   at most once a day per rule.

Also: empty state with sample data, Life Lab section on `/welcome`, privacy note on the page and in `/privacy` (AI section),
English + Indonesian, lab tables included in "Delete all data".

Database: `supabase/migrations/20261207100000_vellumic_life_lab.sql` (`lab_experiments`, `lab_rules`, owner-only RLS) – applied.
Tests: `npm test` (Vitest, `src/lib/lab.test.ts`, 19 tests).

## 2026-12-07 · Guide

- New page `/guide` (rail icon on desktop, "How to use Vellumic" in the phone Menu, link in the Get started card).
- "Vellumic in one minute", the daily routine, a "Which page do I need?" list, one part per page (what it is for, when to use it, steps, tips, open button), phone gestures, and FAQ.
- Search box filters the guide; text lives in `src/components/guide/guide-content.ts` and is translated in `i18n-id.ts`.
- Interactive version: every part has a live, tappable mini preview (`GuideDemos.tsx`, nothing is saved) that lights up the part each step talks about; steps are a stepper with Play/Next; "Got it!" marks a part explored (`localStorage` `vellumic-guide-seen`), with a progress bar, checkmarks, "Start the tour / Continue" and confetti when all 10 are done. "Which page do I need?" became pick-a-chip with an answer card. Scroll-in animations respect reduced motion.

### Ideas not built yet
- **Bab Hidupku** (life chapters) and **Kalender Bayangan** (shadow calendar) – see the proposal in the chat.

## 2026-12-08 · Big list (prompt C)

### 1. Tests & audit — done
- `npm test` (Vitest): `src/lib/core.test.ts` (dates, repeat, time, ics, stats), `src/lib/i18n-coverage.test.ts` (every `t("…")` / `translate(…, "…")` text has an Indonesian translation and keeps its `{placeholders}`), plus the Life Lab tests.
- `npm run test:e2e` (Playwright, `e2e/`): public pages (sign-in redirect, sign-up check, forgot password, wrong password, language), axe accessibility (WCAG A/AA, serious+critical) and no sideways scroll at 375/768/1280px. Signed-in flows (task + checklist + drag + delete/undo, repeat, journal mood/text/photo, archive, language, change password, wrong password, forgot password, delete-account guard, axe + layout on every page) run when `E2E_EMAIL` / `E2E_PASSWORD` are set. Real account deletion only with `E2E_DELETE_EMAIL` / `E2E_DELETE_PASSWORD`.
- Fixed from the audit: category colours as text now use readable `--ev-*-ink` tokens, white text sits on `--ev-*-solid`; sign-in "Home" link contrast.
- **You:** create a test account, then run `E2E_EMAIL=… E2E_PASSWORD=… npm run test:e2e` (the first run needs `npx playwright install chromium`).

### 2. Web Push (reminders when the app is closed) — done (needs your keys)
- `public/sw.js` shows pushed reminders and opens the right page on tap (same `tag` as the in-app reminder, so nothing shows twice).
- Table `push_subscriptions` (owner-only RLS) saved through `save_push_subscription()`; `push_sent` remembers what was sent.
- pg_cron job `vellumic-send-reminders` runs every minute and calls the Edge Function `send-reminders`
  (`supabase/functions/send-reminders`), protected by a random secret that only the database knows (`private.cron_secret`).
  `claim_push_reminders()` works out what is due in each browser's own time zone and language: tasks with a start time
  (5/10/15/30 min before) and the journal nudge (only if today is still empty, for 3 hours after the chosen time).
- Reminders page → Browser notifications → "Also when Vellumic is closed" switch, with explanations for iPhone, unsupported browsers and missing keys.
- **You:**
  1. Run `npx web-push generate-vapid-keys` on your computer.
  2. Supabase → Edge Functions → Secrets: `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` (= `mailto:your@email`).
  3. Vercel → Settings → Environment Variables and `.env.local`: `NEXT_PUBLIC_VAPID_PUBLIC_KEY` (the same public key). Redeploy.
  4. iPhone/iPad: iOS 16.4+, and Vellumic must be added to the Home Screen and opened from there.

### 3. Calendar subscription link — done
- Settings → Connections → "Calendar subscription link": make the link, copy it, make a new one (old stops working), turn it off, plus steps for Google Calendar and Apple Calendar.
- URL: `/api/calendar/<token>.ics` (no sign-in, `Cache-Control: private, no-store`). Items from a year back to a year ahead.
- Table `calendar_feeds` keeps only a SHA-256 hash of the token. `calendar_feed(token)` (SECURITY DEFINER, callable by anon) returns only the token owner's tasks, logs and archive items — checked with SQL: owner gets all 218 of their items, a wrong token gets 0, nobody else's rows leak. No service role key is used.
- The plain link is shown only on the device that made it (kept in that browser); other devices see "on" and can make a new link.

### 4. Add tasks in plain words — done
- `src/lib/quick-parse.ts` (no AI, Indonesian + English): today/besok/lusa, weekdays, "jumat depan", "jumat minggu depan", "next friday", "in 3 days" / "3 hari lagi", "minggu depan", "24 des", "dec 31", "25/12", "tgl 20"; times "jam 3" (1–6 = afternoon), pagi/siang/sore/malam, 9am/3pm, 14.30, noon; ranges "14.30-16", "9-10am", "jam 9 sampai 11"; repeats tiap hari / hari kerja / minggu / bulan / tiap senin / every friday. Tests: `src/lib/quick-parse.test.ts`.
- `SmartTaskInput` shows a preview (title, day, time, repeat) before saving. Used in Today's task add and the calendar day sheet.

### 6. On this day, years ago — done
- `src/lib/memories.ts` finds journal days and archive items (moments, projects, findings) from the same date in earlier years; 29 Feb shows on 28 Feb in non-leap years. Tests: `src/lib/memories.test.ts`.
- `YearsAgo` card (photo thumbnail, mood emoji or item icon, "N years ago · year") on Today and in the Journal sidebar (replaces the old same-day-of-month card). Hidden when there is nothing.
- The i18n coverage test now also checks both texts in `t(cond ? "a" : "b")`.

### 5 + 7. Habits & Goals — done
- New page `/goals` ("Habits & Goals" / "Kebiasaan & Target"), in the side rail and the phone menu.
- **Habits:** daily ticks for the last 7 days, current streak (today not ticked yet still keeps yesterday's run), best streak, this-week count, archive/restore, delete with Undo, starter suggestions. Streak grid (17 weeks, darker = more habits done). Today shows a "Habits" card to tick today (hidden until there is a habit). Insights has a "Habits" card (grid + each habit's streak and days done in the chosen range).
- **Goals:** title, optional target date (days left / late), category, "why it matters". Progress = done linked tasks ÷ linked tasks, filled in automatically. Add tasks for a goal right on its card (plain-words input), or pick the goal in the task editor ("Goal" row). Mark as reached / reopen; delete keeps the tasks (they're just unlinked).
- Database (`20261208120000_vellumic_habits_goals.sql`): `habits`, `habit_checks`, `goals`, `tasks.goal_id`. Owner-only RLS; composite foreign keys so a tick or a task can never point at someone else's habit or goal (checked in a rolled-back SQL test: other user sees 0 rows, linking to another user's goal/habit is refused, deleting a goal sets `goal_id` to null, deleting a habit removes its ticks). "Delete all data" also removes habits and goals.
- Helpers + tests: `src/lib/habits.ts`, `src/lib/habits.test.ts`.

### 8. Command palette + keyboard shortcuts — done
- **Ctrl+K / Cmd+K** opens the command palette (`src/components/shell/CommandPalette.tsx`): actions (new task, write journal, light/dark, switch language, keyboard shortcuts), every page, and — after 2 letters — matching tasks, logs, archive items and journal days, plus "Search everything for …" (opens `/search?q=…`). Arrow keys + Enter, accented letters match plain ones.
- **N** new task · **T** today · **← →** previous/next period (calendar month/week/day, journal day, Today's day) · **/** search · **?** list of shortcuts.
- Shortcuts don't fire while typing (inputs, text areas, editors, menus), while a dialog/sheet is open, during IME composition, or with Ctrl/Cmd/Alt (browser shortcuts like Ctrl+T keep working). Logic + tests: `src/lib/shortcuts.ts`, `src/lib/shortcuts.test.ts`.
- Checked in the browser: arrows/T reach the page, typing "nt/?" in a field triggers nothing, arrows are ignored while a dialog is open, palette filters and runs commands with Enter (EN + ID, desktop + phone width).

### 9. Manage tags — done
- Settings → **Tags**: add your own tags, pick a colour (9 colours + none), rename, delete (with "Remove from N items?" confirm). Rename and delete apply to every task, log and archive item at once; renaming onto an existing tag merges them. The Life Lab tag is locked.
- Tags show their colour everywhere (calendar badges and filter, archive cards, Today). The task editor offers all your tags and has "+ New tag".
- Built-in tags removed or renamed by the user are no longer suggested. Built-in tag names are now translated (Urgent → Mendesak …); the i18n test checks built-in tags, categories, moods and priorities too.
- Database (`20261208130000_vellumic_tags.sql`): `user_tags` (owner-only RLS) and `rename_tag` / `delete_tag` (SECURITY INVOKER, so RLS limits them to the caller's rows). Rolled-back SQL test: order kept, no duplicates, colour moves with the name, another user changes 0 rows, anon is refused.
- JSON export now also includes habits, habit ticks, goals and tags; "Delete all data" removes tags too.

### 10. Journal formatting + PDF export — done
- Toolbar above the journal text: **bold**, *italic*, heading, bulleted list, numbered list (+ Ctrl/Cmd+B, Ctrl/Cmd+I; with no selection they format the word under the caret and toggle back). Enter continues a list; Enter on an empty item ends it. "Write / Preview" switch shows the formatted text.
- Stored as simple Markdown in the same `content` column (old entries keep working). Rendering is done from parsed data, never as HTML, so nothing typed can run as code (`src/lib/markdown.ts`, tests in `src/lib/markdown.test.ts`). Previews, search, "years ago", word counts and the palette show the text without the marks.
- **Export as PDF** (button in the Journal header): pick This month / Last 30 days / This year / Everything or any From–To range → opens `/print/journal?from=…&to=…` in a new tab: clean layout with name, range, counts, each day's mood, photo and formatted text; "Print / Save as PDF" uses the browser's print dialog (so Indonesian text and emoji come out right). The toolbar is hidden when printing.

### 11. Bilingual titles + privacy — done (contact email still needed)
- Browser tab titles follow the chosen language and switch at once (`src/lib/page-titles.ts`, applied in `AppBoot`); page metadata stays English for search engines. Test checks every title has Indonesian.
- Privacy policy (already bilingual) now also covers habits/goals/tags, push reminders, the calendar link, two-step sign-in, and the browser push service as a provider. "Last updated" → 8 Dec 2026.
- **Still open:** `CONTACT_EMAIL` in `src/app/privacy/page.tsx` is a placeholder (`privacy@your-domain.com`) — waiting for the owner's address.

### 12. Two-step sign-in (TOTP) — done
- Settings → Sign-in & security → **Two-step sign-in**: turn on (QR code + key to type by hand, confirm with one code), see status, turn off (needs a current code). Half-finished set-ups are cleaned up (`src/components/settings/TwoFactor.tsx`, helpers + tests in `src/lib/mfa.ts`).
- Sign-in: after the password (or Google) step, `/auth/mfa` asks for the 6-digit code. The app's data loader also sends any session that still owes the code there.
- With 2FA on, changing the password in Settings asks for an authenticator code instead of the current password; the reset-password page asks for a code too.
- **Database enforcement** (migrations `20261208140000_vellumic_mfa_enforce.sql`, `20261208141000_vellumic_mfa_functions.sql`): a RESTRICTIVE policy on every user table and on the `attachments` storage bucket, plus checks inside `create_calendar_feed`, `save_push_subscription`, `delete_my_account`. Users who turned 2FA on get nothing back from a session without the code. Tested with rollback-only SQL (aal1 → 0 rows / blocked, aal2 → allowed, no 2FA → unchanged).
- TOTP is on by default in Supabase projects; if enrol fails with "disabled", switch on *Authentication → Multi-Factor → TOTP* in the Supabase dashboard.
- Can't be tested end-to-end without a real account + phone; UI was tested with a fake client in a temporary page (desktop/mobile, EN/ID, light/dark).

### 13. Calendar settings — done
- Settings → **Calendar** (saved on this device, `src/lib/cal-prefs.ts`, UI in `src/components/settings/CalendarPrefs.tsx`):
  - **Week starts on**: Automatic / Monday / Sunday. Used by the calendar month & week views, date pickers, mini calendar, Today & Journal week strips, habit grid, Insights heatmap and weekday chart.
  - **Time format**: Automatic / 24-hour / 12-hour. Applied to every shown time: event pills, ranges, time grid hours, the "now" line, time picker, reminders, "saved at".
  - **Time zone**: Automatic (device) or any zone. Decides "today", the "now" line and in-app reminder timing, and is sent with the push subscription so closed-app reminders follow it. Saved times stay as typed (wall-clock times).
- "Automatic" follows the device's regional settings (CLDR data: an Indonesian device starts the week on Sunday and uses 24-hour; an en-US device uses 12-hour). On the server everything renders as Sunday / 24-hour.
- Every screen re-renders right away when a setting changes (`useT()` also listens to these preferences).
- Tests: `src/lib/cal-prefs.test.ts` (cleaning, region defaults, 12/24h formatting, zone wall-clock, week math, rotated weekday names).
- Not changed: the text of closed-app push notifications is written by the server and still uses 24-hour times.

### 14. SEO — done
- **Share picture**: `src/app/opengraph-image.tsx` (1200×630, built at build time) shows the logo, tagline and a small "Today" card; used for Open Graph and Twitter cards.
- **`/robots.txt`** (`src/app/robots.ts`): only `/welcome` and `/privacy` are open to search engines; app pages, `/api`, `/auth`, `/print`, `/login` are disallowed. **`/sitemap.xml`** (`src/app/sitemap.ts`) lists the two public pages with EN/ID alternates.
- **Metadata**: one place for site name/description/address (`src/lib/site.ts`); title template "`%s · Vellumic`" (page titles shortened); `metadataBase`; canonical links on the public pages; private pages carry `noindex, nofollow`; keywords in EN and ID.
- The proxy lets robots.txt, sitemap.xml and the share image load without signing in.
- Site address: `NEXT_PUBLIC_SITE_URL` if set (custom domain), otherwise Vercel's production address, otherwise localhost.

### 15. Offline mode — done (core data)
- **Outbox** (`src/lib/offline.ts`): every change to tasks, logs, archive items and the journal goes through one ordered queue saved in this browser. Online it is sent at once; without a connection it waits and is sent automatically when the connection returns (also retried every 20 s). New items get their id in the browser, so later edits/deletes of an item made offline work. The queue is squashed before sending (journal typing merges, edits fold into a waiting insert, insert+delete cancel out). A resend after a lost answer is detected (duplicate key = already saved). Refused changes are reported in a toast.
- **Offline copy**: the last data on screen is kept per user in local storage; when the app starts without a connection it opens that copy (sign-in is read from the browser's session). Signing out flushes waiting changes (if online) and wipes the copy and the queue. Privacy policy updated.
- **Service worker** (`public/sw.js`, cache `vellumic-app-v3`): pages and page data network-first with the saved copy offline; built code cache-first; API/sign-in/database never cached. Only active in production builds.
- **Status pill** (`src/components/shell/SyncStatus.tsx`): "Offline · N changes waiting", "Syncing N changes…", then "All changes saved". Top centre on phones, bottom left on larger screens.
- Need a connection (and say so): delete all data, delete account, sample data, photo uploads, Life Lab, habits/goals and tag changes.
- Tests: `src/lib/offline.test.ts` (network-error detection, squashing, ordered sending, parking offline + syncing, connection drop mid-send, refused change).
- Not tested end-to-end here (needs a signed-in account and a production build); logic covered by unit tests, pill checked in the browser.

### Extra: EN/ID button in the sidebar — done
- `LanguageToggleButton` (in `src/components/shell/LanguageSwitch.tsx`) sits directly above the light/dark button in the desktop/tablet icon rail: shows the current language (EN/ID), one click switches; its label names the other language in that language. On phones the EN/ID switch stays in the "More" sheet next to the theme picker.

### Extra: Ask AI page (`/ai`) — done
- A general chat with Gemini (like Notion AI): ask anything — maths ("what's 1 + 1?"), facts, writing, study help, code. In the sidebar, the phone "Menu" sheet and the command palette (`src/components/ai/AiChat.tsx`, route `src/app/api/ai/chat/route.ts`).
- Starter suggestions, Enter to send (Shift+Enter for a new line), copy an answer, "Answer again", "New chat", error with "Try again". Answers support headings, lists, bold/italic, `inline code` and code blocks (code support is only switched on for AI answers; journal formatting is unchanged).
- It does not read the user's records (the Archive's "Ask your archive" box does that). Nothing is stored on the server; the conversation lives in the tab (kept while moving between pages, gone after reload).
- Safety: sign-in required, same per-user rate limit as other AI features, turns checked on the server (order, lengths, at most 16 turns / 9 000 characters), replies in Indonesian when the app is in Indonesian.
- Tests: `src/lib/ai/chat.test.ts`, code parsing in `src/lib/markdown.test.ts`. Real Gemini answers need `GEMINI_API_KEY` and a signed-in account; UI checked with a mocked reply.

### Extra: Archive redesign — done
- New cards: category-tinted type icon, type + date, bold title, notes (formatting marks removed), tags, category in its colour; photos sit inside the card with rounded corners. No more coloured top stripe. Grid view is now a masonry layout (no gaps under short cards).
- **Filter chips** under the search: by category and by the most-used tags (with counts), plus "Clear filters".
- **"Your archive at a glance"** panel: items saved per month for the last 12 months, this year's total, day streak, a category bar (click a category to filter) and **Surprise me** (opens a random item).
- Helpers + tests: `src/lib/archive-stats.ts` / `.test.ts`.

### Extra: Scheduled alerts — done
- Reminders page → "Scheduled alerts": date + time, repeat (none/daily/weekdays/weekly/monthly), screen-only or sound + screen, banner/card/full-screen style.
- Opening sound: 4 built-in tones (Web Audio) or an uploaded MP3/WAV/OGG (≤3 MB, ≤30 s, kept in IndexedDB; unused files are pruned).
- AI voice: device speech synthesis reads title + message (voice + speed choice, prefers natural voices, ID/EN).
- Test button previews the real alert; snooze 5 min, mute, "Tap to play sound" when the browser blocks autoplay; Escape/Tab handled.
- Missed alerts (tab was closed) show a "Missed alert" notice once. Alerts only fire while a Vellumic tab is open.
- Per user, no admin role (chosen by the owner). Privacy policy mentions on-device storage.

### Extra: Phone polish audit — done
- No sideways scrolling at 375px on welcome, login, privacy and all app pages.
- Touch screens: every button/link gets a taller invisible tap area (globals.css), plus bigger targets on the EN/ID pill, footer links, login links and privacy contents.
- Fixed switch knobs drawn outside their track (alerts + reminders).
