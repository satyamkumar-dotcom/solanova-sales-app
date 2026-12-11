# Solanova Field Sales: setup (about 15 minutes)

## Already using the old version? Upgrade in this order
1. Supabase > SQL Editor > New query > paste `supabase/upgrade.sql` > Run. (Do NOT run `schema.sql` again.)
2. Upload the changed files to GitHub, including the new `public/pdf.js`, `public/admin.js` and `public/ops.js` and `public/extra.js`. Keep your own `public/config.js`.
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

## Forgot password (needs a one-time setup)
Supabase's built-in email only reaches members of your own Supabase team, so staff will not get reset emails until you do this:
1. Supabase > Authentication > URL Configuration: set **Site URL** to your Cloudflare link, and add the same link ending in `/` under **Redirect URLs**.
2. Supabase > Authentication > SMTP Settings: turn on custom SMTP with an email service (for example Brevo or Resend) and a sender address of your company.
3. Test with a staff email: Log out > enter the email > Forgot password. The link opens in the browser; set the password there, then log in to the app.

## Discounts, reminders, projects, receipts
- Any discount by a Rep or Saarthi (lower price, discount, or higher subsidy than standard) needs Manager or Admin approval. Until then the PDF cannot be shared or downloaded.
- Home shows follow-ups, payments and project steps that are due, with one-tap Call and WhatsApp. These are in-app reminders; there are no notifications while the app is closed.
- A Won lead has a Project screen (6 steps and a payment schedule). The lead's owner, a Manager or an Admin can update it.
- Every payment has a receipt PDF.

## Photos, EMI, commission, targets
- Each lead has Documents (checklist), up to 12 photos (roof, meter, bill, ID...) and a saved site location. Photos are made small on the phone and kept on the phone and in the app database. A Manager sees another person's photos only while online, and cannot change them.
- EMI: switch "EMI on quotation" on in the quote. Interest, period and loan % are in Company and rates.
- Saarthi commission = kW of the latest quotation x the per-kW rate in Company and rates. The Saarthi sees Waiting, Approved and Paid on Home. Only the Admin approves and marks paid.
- Adding a lead with a mobile number that already exists shows a warning; you can still save.
- Targets (kW won and money collected per month) are set by Admin or Manager in the Targets tab. Each Rep or Saarthi sees only their own progress on Home. The leaderboard is for Admin and Manager.

## Service, stock, profit, customer link, language, log and backup
- Service: a Won lead has Service requests (complaint, cleaning, AMC, warranty). Admin and Manager manage them in Admin > Service, which also lists AMC renewals due in 30 days. Set the AMC date in the project screen.
- Stock (Admin and Manager): items with received/used history. If an item has the same name as a bill-of-materials row (for example Solar Module, Inverter), the screen shows what open orders still need and whether you are short.
- Profit (Admin only): enter real costs per project. Profit = total cost incl. GST - costs - Saarthi commission. Managers cannot see costs or profit, also not in the database.
- Customer link: in a project screen tap Create link and send it by WhatsApp. The page `status.html` shows the first name, kW, the 6 stages and a Refer a friend button, nothing else. Stop sharing makes the old link useless. The lead form has a Referred by field.
- Language: the HI/EN button at the top switches the screens between Hindi and English. Quotations, receipts and reports stay English. Some long sentences and numbers may still show in English.
- Admin > Log and backup: the change log (payments, quotations, stages, rates, bank details, roles) and a JSON backup download. The app reminds the Admin after 7 days without a backup. There is no restore button; keep the file safe, it has customer and bank details.
