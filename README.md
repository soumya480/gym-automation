# GymHub: Gym Automation System (MERN)

A full-stack gym management app: **MongoDB + Express + React (Vite) + Node**, with three roles (admin, trainer, member).

## Features

| Area | What it does |
|---|---|
| **Auth & roles** | JWT login, member self-registration, role-based access (admin / trainer / member), change password, deactivate accounts (history kept) |
| **Members** | Profiles (health notes, emergency contact), auto member code + QR card, trainer assignment, search/filter, full history view |
| **Trainers** | Staff records, specialization, salary, assigned members, own classes and plans |
| **Plans & memberships** | Plans with price/duration/features; assign, renew (queues after current), **freeze/unfreeze** (end date auto-extends), cancel, discounts, dues tracking |
| **Payments & billing** | Cash/UPI/card/bank entries, partial payments against dues, printable **invoices**, CSV export, optional **Razorpay** online payment with signature verification |
| **Attendance** | Front-desk QR/code check-in and check-out (blocked if membership expired), live "inside now" count, history, auto check-out of forgotten visits |
| **Classes** | Trainers schedule classes, members book/cancel, capacity limits, rosters, cancellation notifies booked members |
| **Workout & diet plans** | Trainers build day-wise workouts and meal plans for their assigned members |
| **Progress tracking** | Weight, body fat, measurements, auto BMI, trend charts |
| **Equipment** | Inventory, condition status, service schedule with due-soon alerts |
| **Expenses & reports** | Expense tracking, monthly revenue vs expenses vs profit, new members, check-in trends, plan distribution, pending dues |
| **Automation (cron)** | Nightly: expire memberships, activate queued ones, auto check-out. Daily 9am: expiry reminders (7/3/1 days), birthday wishes, equipment service alerts |
| **Notifications** | In-app bell + optional email (SMTP); announcements to all / members / trainers |

## Project layout

```
server/   Express API  (models, controllers, routes, services, cron jobs, seed)
client/   React app    (pages per role, charts, QR codes, generic CRUD page)
```

## Run it

Prerequisites: Node 18+, and MongoDB running locally (or a MongoDB Atlas URI).

```bash
# 1) API
cd server
cp .env.example .env        # set JWT_SECRET and MONGO_URI
npm install
npm run seed                # optional demo data. WARNING: wipes the target database
npm run dev                 # http://localhost:5000

# 2) Web app (new terminal)
cd client
npm install
npm run dev                 # http://localhost:5173  (proxies /api to :5000)
```

## Google sign-in

1. Go to https://console.cloud.google.com and create (or pick) a project.
2. **APIs & Services → OAuth consent screen**: choose *External*, fill in the app name and your email, and keep the default scopes (email, profile, openid). While the app is in *Testing*, only emails added under **Test users** can sign in. Click **Publish app** when you are ready for all members (these basic scopes need no Google review).
3. **APIs & Services → Credentials → Create credentials → OAuth client ID → Web application**. Under **Authorized JavaScript origins** add `http://localhost:5173` (and your real site address later). No redirect URI is needed.
4. Copy the **Client ID** and set it in both places (same value):
   - `server/.env` → `GOOGLE_CLIENT_ID=...`
   - `client/.env` → `VITE_GOOGLE_CLIENT_ID=...` (copy `client/.env.example`)
5. Create your first admin, then restart both apps:

```bash
cd server
npm run create-admin -- you@gmail.com "Your Name" --deactivate-demo
```

How accounts work:
- **Admin / trainer**: an admin adds them (Trainers page) with their Google email and no password. They pick their role on the sign-in page and continue with Google.
- **Member**: can continue with Google to create their own account, or sign up with email.
- Email and password sign-in still works for anyone who has a password.

The demo accounts created by `npm run seed` have well-known passwords. `--deactivate-demo` switches them off. Skip `npm run seed` entirely for a real gym.

## Configuration (`server/.env`)

- `GOOGLE_CLIENT_ID`: enables Google sign-in (see the Google sign-in section).
- `ALLOW_SELF_CHECKIN=false`: when false, only staff can check members in (scan the QR at the desk). Set `true` to let members check in from their own dashboard (they could do that from home, so leave it off unless you add a location check).
- `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET`: enable "Pay online" for members. Leave blank to disable.
- `SMTP_*`: enable real emails. If blank, emails are only logged to the server console and in-app notifications still work.
- `TZ`: the gym's timezone, used for attendance days, dashboards and cron schedules.

## Day-to-day flow

1. Admin creates **plans**, adds **members** (assigns a trainer) and **assigns a membership** with the amount paid.
2. At the desk, staff open **Attendance**, scan or type the member code, then press Enter to check in. Expired members are refused.
3. Trainers write **workout/diet plans** and run **classes**. Members book classes and log **progress**.
4. Admin watches the **dashboard** (revenue, dues, expiring memberships) and records **expenses**.

## API overview

All routes are under `/api` and need `Authorization: Bearer <token>` except `auth/register` and `auth/login`.

`auth` · `users` · `plans` · `memberships` (+ renew/freeze/unfreeze/cancel) · `payments` (+ export, invoice, razorpay order/verify) · `attendance` (+ check-in/check-out/today) · `classes` (+ book) · `workouts` · `diets` · `progress` · `equipment` · `expenses` · `announcements` · `notifications` · `dashboard/{admin,trainer,member}`

## Production notes

- Set a long random `JWT_SECRET`, serve over HTTPS, and set `CLIENT_URL` to your real front-end origin.
- Build the client with `npm run build` and serve `client/dist` from a static host or behind nginx with `/api` proxied to the server.
- The login rate limiter is in-memory; use a shared store (e.g. Redis) if you run several server instances.
- Cron jobs run inside the API process; run a single instance, or move them to a separate worker.

## Ideas for next steps

Biometric/RFID turnstile integration, WhatsApp/SMS reminders, multi-branch support, trainer salary payouts, locker management, and a mobile app on the same API.

## Razorpay online payments

1. Create a Razorpay account and, in **Test mode**, copy the Key Id and Key Secret from Settings > API Keys.
2. Put them in `server/.env` as `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET`, then restart the server.
3. Members can now use **Pay online** on a plan and **Pay ₹X** on any membership with a balance.
4. Optional but recommended (webhook, covers members who pay and then close the browser): expose the server with a public URL
   (ngrok in development, your real domain in production), add a webhook in Razorpay Dashboard > Webhooks pointing to
   `https://<your-url>/api/payments/razorpay/webhook`, enable `payment.captured`, `order.paid` and `payment.failed`,
   set a secret, and put the same value in `RAZORPAY_WEBHOOK_SECRET`.
Test card: 4111 1111 1111 1111, any future expiry, any CVV, OTP 1234 (test UPI: success@razorpay).

## WhatsApp reminders and offers

Admin menu > **WhatsApp**. Works in test mode out of the box (messages are logged as "test mode", nothing is sent).

- **Automatic (daily 10:00):** renewal reminders 7/3/1 days before expiry and on the last day, a win-back message 3 days after a plan ended without renewal, birthday wishes. Each is sent once.
- **Offers:** write a message, pick who gets it (all / running plan / ending within 7 days / lapsed), send now or schedule it.
- **Send manually:** one-click `wa.me` links with the text prefilled, no API needed.
- Members can switch it off in their profile; replying STOP does the same (needs the webhook).

To send for real: create a Meta developer app with the WhatsApp product, add and verify your WhatsApp Business number, create the templates shown on the WhatsApp page (names must match), then set `WHATSAPP_TOKEN` (permanent System User token) and `WHATSAPP_PHONE_NUMBER_ID` in `server/.env` and restart.
For delivery ticks and STOP replies: webhook URL `https://<your-url>/api/whatsapp/webhook`, verify token = `WHATSAPP_VERIFY_TOKEN`, subscribe to `messages`, and set `WHATSAPP_APP_SECRET`.
