# Clifford Moor Farm — Staff Note

A phone-first log for the kennel team at Clifford Moor Farm Pet Hotel. Staff tap their name and record extra jobs, extra walks, or a note for Ryan. The office is where those logs are read, marked, replied to, and exported for billing.

There are no staff logins. The office is locked with a PIN.

## What the yard sees

Open the app, tap a name or Other Staff, and this phone remembers it. Three logs:

- **Extra job** — one or more yard jobs from the list (walls, paths, restock, and so on), or one you type yourself. Mark it done, or still to do.
- **Extra walk** — a 30 minute walk for one dog. Pick the days on a calendar. Optional owner and kennel.
- **Note for Ryan** — an issue, maintenance, a customer comment, or a concern. Can be marked urgent, and can include a photo.
- **Shopping list** — something the yard needs to buy. Everyone sees the open list, and can mark an item as got.
- **Fire Check** — the weekly fire safety check for the kennels, cattery, and grooming salon. Pass or Fail on each item, plus any issues and the action taken.
- **Accident / Near-Miss** — report an accident or near-miss. Staff see a confirmation and the Ref #. Past records stay in the office.

Replies from the office show on that person’s screen the next time they open the app.

## What the office sees

`/admin` asks for the PIN (`ADMIN_PIN`). From there you can:

- Read the inbox, with a count of anything still **New**.
- Filter by type, status, team member, dog, date, billing (charged / not charged), and jobs that still need doing.
- Mark each log **New**, **Seen**, or **Done**. Replying marks a new log as seen.
- Mark an extra walk **Charged** or **Not charged**.
- Reply. The reply shows on the yard screen under that person’s name, as from Ryan.
- Open **Shopping** to see what still needs buying, mark it bought, or delete it.
- Open **Fire Check** to read the weekly fire log, update follow-up, delete a mistaken entry, download a CSV, or print the log for an inspection.
- Open **Accident Book** to read accident and near-miss records, update RIDDOR and status, delete a mistaken entry, download a CSV, or print the log. Staff cannot open this list.
- Download a CSV of the current view (or everything, from the nav). Dates are UK format, times are Europe/London, and the file opens in Excel.
- Add, rename, hide, and reorder the team. Hidden names stay on old logs.

Sample logs are included so Staff Note is not empty. Remove them from the inbox before you bill from a CSV.

## Run it on your computer

You need Node.js 20 or newer.

```bash
npm install
cp .env.example .env.local
npm run dev
```

The app is at [http://127.0.0.1:43123](http://127.0.0.1:43123).

The starter office PIN in `.env.example` is `2468`. Change `ADMIN_PIN` in `.env.local` before anyone else can open the office. Restart the dev server after you change it.

With Supabase left blank, logs and photos are saved in `data/` on this computer (`data/staff-note.json` and `data/photos/`). That folder is not committed. The first run seeds Ryan, Jordanna, Other Staff, and a few sample logs.

```bash
npm test
npm run lint
```

## Environment variables

| Variable | Required | What it is |
| --- | --- | --- |
| `ADMIN_PIN` | Yes, for the office | PIN or password, at least 4 characters. Staff never use it. |
| `SUPABASE_URL` | On Vercel | Project URL, like `https://xxxx.supabase.co`. |
| `SUPABASE_SERVICE_ROLE_KEY` | On Vercel | Service role key. Server only. |
| `TWILIO_ACCOUNT_SID` | Optional | Twilio account SID. Used only with the other Twilio values. |
| `TWILIO_AUTH_TOKEN` | Optional | Twilio auth token. Server only. |
| `TWILIO_FROM_NUMBER` | Optional | Twilio sending number, in E.164 form. |
| `FIRE_ALERT_TO` | Optional | Comma-separated E.164 numbers that get an SMS when a fire check fails or has notes. |
| `ACCIDENT_ALERT_TO` | Optional | Comma-separated E.164 numbers that get an SMS when an accident or near-miss is logged. If blank, `FIRE_ALERT_TO` is used. |
| `FIRE_CHECK_WEBHOOK_URL` | Optional | After a fire check is saved, the row is posted here as JSON so a Google Sheet sync can run. |
| `FIRE_CHECK_WEBHOOK_SECRET` | Optional | If set, sent as `X-Webhook-Secret` on that webhook. |

Leave both Supabase variables empty to use the local file store. Set both, or neither. Do not put the service role key in a `NEXT_PUBLIC_` variable. The browser never talks to Supabase, so the anon key is not used. Row level security is enabled with no public policies, which blocks the anon key if it ever leaks.

## Supabase

In the Supabase SQL editor, run:

1. `supabase/migrations/001_init.sql` — tables, the updated-at trigger, locked-down row level security, and a private Storage bucket named `entry-photos`.
2. `supabase/migrations/002_walk_days.sql` — `walk_dates` on each log, and a longer title so an extra job can name several tasks. Safe to run twice.
3. `supabase/migrations/003_shopping.sql` — the shopping list table. Safe to run twice. Run it after 002.
4. `supabase/migrations/004_walk_plan.sql` — the extra walk plan. Safe to run twice. Run it after 003.
5. `supabase/migrations/005_stock.sql` — the stock list. Safe to run twice. Run it after 004.
6. `supabase/migrations/006_fire_checks.sql` — the weekly fire check log. Safe to run twice. Run it after 005.
7. `supabase/migrations/007_accidents.sql` — the accident and near-miss book. Safe to run twice. Run it after 006. The first Staff Note entry is `ACC-018`.
8. `supabase/migrations/008_other_staff.sql` — hides Krystal and Alice from the yard list and adds Other Staff. Safe to run twice. Run it after 007. Old logs stay on the hidden names.
9. `supabase/seed.sql` — optional. Adds Ryan, Jordanna, Other Staff, and the sample logs. Run it after the migrations. Safe to run twice.

If the bucket insert does not apply, create a **private** bucket called `entry-photos` in Storage yourself.

Then set `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` and restart. Photos go in that bucket. The app serves them through `/api/photos/...` so the bucket can stay private.

## Deploy on Vercel

The disk on Vercel is temporary. A deploy without Supabase will lose logs. Set the three environment variables on the project, run the SQL above, then deploy. `npm run build` is the production build.

Times are stored in UTC and shown in **Europe/London**. “Today” on a log follows the yard’s clock, not the phone’s timezone setting.

## A note on access

Staff are not asked to sign in, which is the point of the yard screen. Anyone with the link can pick a name and add a log, and a photo can be opened if its address is known. The PIN protects the inbox, replies, status, billing, CSV export, the team list, and the accident book. Staff can submit an accident or near-miss, but they cannot read past records.
