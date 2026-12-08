# Solanova Field Sales: setup (about 15 minutes)

## Already using the old version? Upgrade in this order
1. Supabase > SQL Editor > New query > paste `supabase/upgrade-roles.sql` > Run. (Do NOT run `schema.sql` again.)
2. Upload the changed files to GitHub, including the new `public/pdf.js` and `public/admin.js`. Keep your own `public/config.js`.
3. On each phone, open the app with internet, close it, and open it again.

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
- Rep and Saarthi: see only own leads, quotes, payments. Settings has only Profile.
- Admin and Manager: see everyone's data, approve/block people and set roles, edit company and rates, and get Dashboard, Founder dashboard and Reports (PDF and CSV).
- Admin only: change or delete other people's leads, quotes and payments; change or block an Admin; make someone Admin; change bank details, UPI ID and payee name. Manager sees others' data as view only.
- Quotation PDF: made on the phone, works offline. "Send PDF on WhatsApp" opens the phone's Share menu; pick WhatsApp and the customer. A saved quotation keeps the rates it was saved with.
- To change the app: edit files in GitHub, Cloudflare redeploys. Phones get the update on the second open.
- Fonts and the payment QR tool load from the internet once, then stay saved on the phone.
