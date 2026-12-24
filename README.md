# Mess Manager (মেস ম্যানেজার)

A Bangla web app for running a shared mess: meals, bazaar, deposits, expenses and everyone's balance. It works on phones, tablets and desktops, and can be installed as an app.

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
