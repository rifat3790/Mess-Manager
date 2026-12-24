# Mess Manager (মেস ম্যানেজার)

A web app for running a shared mess: meals, bazaar, deposits, expenses and everyone's balance. It works on phones, tablets and desktops, and can be installed as an app.

- **For members:** balance and forecast, meal requests with a daily cut-off time, meal calendar, bazaar dates, polls, notices, group and direct chat, audio calls, private support, and who pays whom at the end of the month.
- **For managers:** meals, deposits and expenses, analytics, PDF and Excel reports, permissions and mess settings.
- **For the super admin:** growth and income analytics, payments, messes, users, plans and prices, announcements, an activity log and database health.
- English and Bangla, light and dark themes. The choice is saved with the account.
- Notifications on the device, also when the app is closed.

## Run it locally

```bash
npm install
cp .env.example .env.local   # then fill in the values
npm run dev
```

Open http://localhost:3000. Email/password and Google sign-in must be enabled in Firebase Authentication.

## How it is organised

| Folder | What it holds |
| --- | --- |
| `src/app` | Pages, server actions (`actions`) and the two API routes |
| `src/server` | Session check, accounting and read queries. Runs only on the server |
| `src/components` | Shared UI, the app shell and the dashboards |
| `src/lib` | Dates, formatting, types and the client data layer |
| `src/models` | Mongoose models |

### Languages

The source text is English: `` t`Save` `` or `` t`Hello ${name}` ``. The Bangla text is in `src/lib/bangla.ts`, so a new sentence needs one new line there. Messages from the server are translated in the browser.

### Speed

Each mess has a counter that goes up with every change. It is part of the ETag, so a browser that asks again gets "nothing new" without the accounts being read.

### Live updates

An open page keeps one connection to `/api/live` (server-sent events) and is told at once when something changes. Several servers stay in step through MongoDB change streams, which need a replica set such as Atlas. Without them, or when the connection is lost, pages ask every few seconds instead.

### Audio calls

The sound goes straight between the browsers (WebRTC), for up to 8 people in a group. Browsers need HTTPS (or localhost) and permission for the microphone. Many mobile networks block direct connections. Calls there need a TURN relay: set `METERED_TURN_URL`, or `CLOUDFLARE_TURN_KEY_ID` and `CLOUDFLARE_TURN_TOKEN`, or `TURN_URLS`, `TURN_USERNAME` and `TURN_CREDENTIAL` (see `.env.example`).

### Notifications

The keys are created and stored in the database on first use, so there is nothing to set up. Browsers need HTTPS (or localhost). On an iPhone the app must be added to the home screen first.

Every read and write checks the signed-in user on the server. Calendar days are always counted in Asia/Dhaka.

## Accounting rules

- Meal rate = bazaar expenses / total meals.
- Joint expenses are split equally between the chosen members.
- Personal expenses count for one member only.
- Balance = deposits - meal cost - joint share - personal expenses.

## Checks

```bash
npm run lint
npm run build
bash scripts/security-check.sh
```

The security check also runs on GitHub for every push. Never commit `.env.local`.
