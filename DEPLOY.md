# Deploying GymHub

- **Frontend (React)** -> Vercel
- **Backend (Express + scheduled jobs)** -> Render (or Railway). Vercel is not used for the backend because the daily reminders,
  scheduled WhatsApp offers and auto check-out run from a server that stays on, which Vercel functions do not do.
- **Database** -> MongoDB Atlas (already set up)

Order: GitHub -> Atlas -> Render (backend) -> Vercel (frontend) -> Google Cloud -> test.

## 1. Push to GitHub
```
cd gym-automation
git init
git add .
git status          # make sure no .env file is listed
git commit -m "GymHub"
git branch -M main
git remote add origin https://github.com/<you>/gym-automation.git
git push -u origin main
```
Create the empty repository on github.com first (no README). Keep it **private**.

## 2. Atlas
Network Access > Add IP Address > Allow access from anywhere (0.0.0.0/0), because Render's IPs change.
Use a NEW database user password (rotate the one that was shared earlier).

## 3. Backend on Render
New > Web Service > connect the GitHub repo.
Root Directory `server`, Build `npm install`, Start `npm start`, health check path `/api/health`.
Environment variables: MONGO_URI, JWT_SECRET (long random), CLIENT_URL (your Vercel URL, later), GOOGLE_CLIENT_ID,
TZ=Asia/Kolkata, TRUST_PROXY=2, GYM_NAME/GYM_ADDRESS/GYM_PHONE, and optional Razorpay / WhatsApp / SMTP values.
After it deploys, open `https://<service>.onrender.com/api/health`. It should answer `{"ok":true,...}`.
Free plan sleeps after 15 min idle, which skips the 10:00 reminders: use a paid instance, or ping /api/health every 5 minutes (UptimeRobot).
Create your admin from Render's Shell tab: `npm run create-admin -- you@email.com "Your Name"`.

## 4. Frontend on Vercel
Edit `client/vercel.json` and replace `YOUR-BACKEND.onrender.com` with your Render host, commit and push.
Add New Project > import the repo. Root Directory `client`, Framework Vite.
Environment variable: `VITE_GOOGLE_CLIENT_ID`. Deploy.
Then set `CLIENT_URL` on Render to the Vercel URL and redeploy the backend.

## 5. Google sign-in
Google Cloud Console > Credentials > your Web client > Authorized JavaScript origins: add `https://<project>.vercel.app` (and your custom domain).

## 6. Razorpay / WhatsApp webhooks (when used)
Use the Render URL: `https://<service>.onrender.com/api/payments/razorpay/webhook` and `.../api/whatsapp/webhook`.
