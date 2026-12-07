# Solanova Field Sales: setup (about 15 minutes)

## 1. Supabase
1. supabase.com > New project (save the database password).
2. SQL Editor > New query > paste everything from `supabase/schema.sql` > Run.
3. Authentication > Sign In / Providers > Email > turn OFF "Confirm email" > Save.
4. Project Settings > API: copy **Project URL** and **anon public key**. Paste both in `public/config.js`.

## 2. GitHub
Create a new repository and upload all these files (keep the folders as they are).

## 3. Cloudflare
Workers & Pages > Create > Import a repository > pick the repo.
Build command: leave empty. Deploy command: `npx wrangler deploy`. Deploy.

## 4. First use
1. Open your Cloudflare link and **Sign up first yourself**. The first account becomes Admin.
2. Reps sign up from their own phones. You approve them in Admin > Team.
3. Admin > Company and rates: check the GST, bank, UPI and price values.

## 5. Install on phone
Open the link once with internet. Android Chrome: menu > Install app. iPhone Safari: Share > Add to Home Screen.
After that it opens and works with no internet. Leads, quotes and payments sync automatically when internet returns (top right shows Synced, Pending or Offline).

## Good to know
- Rep: sees only own leads, quotes, payments. Settings has only Profile.
- Admin: sees all reps' data, approves/blocks reps, edits company and rates, sees the reps summary.
- To change the app: edit files in GitHub, Cloudflare redeploys. Phones get the update on the second open.
- Fonts and the payment QR tool load from the internet once, then stay saved on the phone.
