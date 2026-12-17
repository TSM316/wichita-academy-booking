# First Tee Junior Academy bay booking

This is the free booking site for the practice bays at the First Tee Junior Academy in Wichita. It replaces the paid Squarespace Scheduling block on [wichita.golf/academy](https://www.wichita.golf/academy).

Families create an account, pick a bay, and book one hour. The desk marks who showed up. A Google Sheet in the academy Drive stays current on its own. There is nothing to upload and nothing to export by hand.

The bays are ForeSight Bay, Full Swing Bay, Rapsodo Bay 1, Rapsodo Bay 2, and Study Hall. Times are America/Chicago.

## Try it on your computer

You need Node.js 20 or newer.

```bash
cp .env.example .env
npm install
npm run dev
```

Open http://localhost:3000.

The checked-in example leaves `SEED_DEMO` at 0. On your own computer, set `SEED_DEMO=1` in `.env` before `npm run dev`. The sample accounts below exist only then. They are not created on the live site.

| Who | Email | Password |
| --- | --- | --- |
| Owner | corey@wichita.golf | ChangeMeNow-316 |
| Family (Maria / Sofia) | maria.alvarez@example.com | PracticeBay-316 |
| Family (James / Arjun) | james.patel@example.com | PracticeBay-316 |
| Family (Denise / Caleb) | denise.brooks@example.com | PracticeBay-316 |
| Desk | desk@example.com | PracticeBay-316 |

Change the owner password from Account before anyone else uses the site.

## What families and the desk can do

- A parent or guardian signs up with their name, email, phone, and one junior's name. Two juniors means two accounts.
- The calendar shows open hours. A taken hour says Taken. A family's own hour says Your booking. Other families' names stay on the desk screens.
- The same bay and hour cannot be booked twice. The database rejects the second one.
- Defaults: Monday–Friday 3:00 PM–8:00 PM, Saturday 9:00 AM–5:00 PM, Sunday closed. One booking per family per day, three per week, 14 days ahead. A week is Monday through Sunday, Wichita time. The owner changes these under Admin.
- Today is the phone check-in screen for the desk and the owner. One tap marks Showed or No-show. A past hour that nobody marked stays stored and shows as Unmarked so it can be fixed.
- A family can tap I'm here from 30 minutes before their bay time until that hour ends.
- Canceling a future booking opens the hour again. The owner can cancel any booking that is not already canceled.

Attendance on the sheet and in reports:

| What happened | Status |
| --- | --- |
| Booked, and the hour has not ended | booked |
| Desk or family marked them here | showed |
| Desk marked them absent | no-show |
| Canceled | canceled |
| The hour ended and nobody marked it | unmarked |

Show rate is shows divided by shows plus no-shows. Unmarked hours and cancellations are left out. If nobody has been marked, the rate is n/a.

## The Google Sheet updates itself

Every new booking, cancellation, and attendance mark is written to a Google Sheet and a Google Calendar. If Google is down, the booking still saves. The app tries that send again, and Admin → Google shows which rows still need a send. Tap Try sending again if you want it to try now. On the live site the service sleeps after a stretch with no visits. While it is awake it keeps retrying a failed send. After it sleeps, the next visit retries again. The booking itself is already saved.

The sheet is named **First Tee Academy Tracking**. It has two tabs:

- **Bookings**, one row per booking, including the current status.
- **Summary**, one row per member: bookings, shows, no-shows, cancellations, unmarked, and show rate, plus an all-members total. This tab is all-time and rewrites itself.

The calendar event title starts with `[Booked]`, `[Showed]`, `[No-show]`, `[Canceled]`, or `[Unmarked]`, then the bay and the junior. Canceling removes the calendar event, so the calendar shows who is actually booked. The sheet row stays, with status canceled.

CSV downloads on Admin → Bookings and Admin → Reports are spare copies. They are not the tracking record.

Email notices are off. The code has a hook for a free mail account later. Leave `SMTP_URL` empty.

## What Corey does, once the site is online

1. Sign in as the owner and change the password on Account.
2. Open Admin → Google and tap **Connect Google**.
3. Sign in as **ftwichitaacademy@gmail.com** and allow the request.
4. A sheet named First Tee Academy Tracking appears in that account's Drive.
5. Pick the calendar. **First Tee Wichita Academy** is highlighted. Its description is "Calendar for all Bookings for Hitting Bays and Study Hall".
6. After that, bookings, cancellations, and showed / no-show marks write themselves. There is no upload step.

Connect the account that owns the academy calendar. If a different Google account is connected, the sheet is created in that account's Drive, and that account needs **Make changes to events** on the First Tee Wichita Academy calendar.

If Admin → Google says Google needs to be connected again, tap Reconnect Google. That happens if access was removed, or if the Cloud project was left in Testing mode (see below).

## Google setup, once, by the person putting the site online

Do this while signed in to Google as **ftwichitaacademy@gmail.com**. Personal mode only lets that same account tap Connect Google. Create the Cloud project from that account, not from a personal Gmail.

1. Open [Google Auth Platform](https://console.cloud.google.com/auth/overview) and create a project, for example "First Tee Academy Booking".
2. Choose user type **Personal**. Personal mode does not expire the saved sign-in after 7 days, does not ask for Google verification, and does not show the unverified-app warning. You cannot switch an existing External project to Personal later. If the project is created as External and left in Testing, Google expires the refresh token after 7 days and Corey has to tap Reconnect Google every week. Publishing an External app avoids that expiry but can require Google's verification for Sheets and Calendar. Personal mode is the one-account setup this site wants.
3. In Google Cloud, enable the **Google Sheets API** and the **Google Calendar API** for that project.
4. Create an OAuth client of type **Web application**.
5. Add these authorized redirect URIs:
   - `http://localhost:3000/api/google/callback` for trying it on a computer
   - `https://<the-render-address>/api/google/callback` for the live site, using the exact address Render shows after the first deploy
6. Put the client id and client secret in the Render environment variables, not in the code:

```text
GOOGLE_CLIENT_ID=the-client-id
GOOGLE_CLIENT_SECRET=the-client-secret
GOOGLE_CALENDAR_HINT=ftwichitaacademy@gmail.com
APP_URL=https://<the-render-address>
```

`GOOGLE_CALENDAR_HINT` only highlights the academy calendar in the list. Corey does not paste a sheet id or a calendar id, and nobody creates a service account. `APP_URL` is the site address with no path on the end. It is what the Connect Google button sends Google as the redirect address, so it has to match the URI registered in the step above.

Save those values on the Render service, then redeploy if the site is already up. Then Corey uses Connect Google as above.

## Put it online for $0

The live site is one free web service on Render. Bookings are stored in a free Postgres database on Neon. Leave the web service on the free plan. `render.yaml` does not create a Render database. Paste the Neon connection string into `DATABASE_URL`.

Render's free web service sleeps after about 15 minutes with no visits and wakes on the next visit. Neon's free database sleeps when it is idle and wakes on the next query. The first visit after a sleep can take a little longer.

This folder is the app. It holds `package.json`, `render.yaml`, and `migrations/`.

1. Create a free Neon project and copy its connection string. The pooled string and the direct string both work. Keep `sslmode=require` in the string.
2. On Render, create a Blueprint from this repository. `render.yaml` describes the service.
3. When Render asks, fill in `DATABASE_URL`, `APP_SECRET`, and `SEED_ADMIN_PASSWORD`. `SEED_DEMO` is already `0`. `GOOGLE_CALENDAR_HINT` is already `ftwichitaacademy@gmail.com`.
4. The Blueprint builds with `npm ci --include=dev && npm run build` and starts with `npm start`. Node is 22. The app needs Node 20 or newer. The build installs the tools Next needs to compile, including when Render sets `NODE_ENV=production`.
5. `npm start` runs `migrations/001_init.sql` before the site listens, then starts on `0.0.0.0` and the port Render provides (`PORT`, or 3000). Every statement uses `IF NOT EXISTS`, so a restart does not fail and a fresh Neon database does not need a manual SQL step.
6. Render checks `/healthz`. That address returns 200 and does not touch the database.
7. After the first deploy, copy the `https://` address Render shows. Set `APP_URL` to that address with no path on the end. Add the Google redirect URI from the section above, set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`, and redeploy.

| Name | When | What it is |
| --- | --- | --- |
| `DATABASE_URL` | Before the first start | The Neon connection string, pooled or direct. |
| `SEED_ADMIN_PASSWORD` | Before the first start | The owner's first password. The app will not create the owner account without it, and it is not written in the code. |
| `APP_SECRET` | Before the first start | A long random string, at least 16 characters. It locks the saved Google sign-in. The app will not start without it. |
| `SEED_ADMIN_EMAIL` | Optional | Defaults to `corey@wichita.golf`. |
| `GOOGLE_CLIENT_ID` | Before Connect Google | From the Google Cloud web client. |
| `GOOGLE_CLIENT_SECRET` | Before Connect Google | From that same client. |
| `APP_URL` | After the address is known | `https://` plus the Render address, with no path. |
| `GOOGLE_CALENDAR_HINT` | Already set | `ftwichitaacademy@gmail.com`. It only highlights the academy calendar. |
| `SEED_DEMO` | Already `0` | Sample families are for a computer only. |
| `NODE_VERSION` | Already `22` | The Node version Render uses to build and run the site. |
| `SMTP_URL` | Leave empty | Email notices stay off. |

A Google send that failed is retried while the service is awake, and again on the next visit after it has slept. The booking is already in Neon. The Google Sheet remains the record people read. Families use the accounts they create here.

## Replace the scheduler on wichita.golf

1. On https://www.wichita.golf/academy, remove the Squarespace Scheduling / Acuity block.
2. Add a button that says **Book a practice bay** and links to the Render address.
3. After a few real bookings show up on the sheet and the calendar, cancel the paid scheduler.

Phones can use the browser's Add to Home Screen. The icon is the green flagstick. It is not a store app.

## Screens

Phone-width views of the booking page, a family's bookings, the desk check-in, and the owner home screen:

![Open hours on ForeSight Bay](docs/screenshots/bay.png)

![A family's bookings](docs/screenshots/bookings.png)

![Today check-in](docs/screenshots/today.png)

![Owner home screen](docs/screenshots/admin.png)

## Tests

```bash
npm test
```

The tests cover sign-up, booking, a rejected double booking, cancel, an admin block, CSV, attendance, and the Google sheet and calendar sync. Google is mocked. A booking still succeeds when Google fails, and a later retry writes the row. They also cover the hosted database: Postgres when `DATABASE_URL` is set, a refusal to keep bookings in a local file on Render when that database is missing, Neon TLS connection strings, and startup migrations that can run again without failing.
