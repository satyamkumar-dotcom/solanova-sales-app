# Solanova Field Sales: deploy guide

Is folder me 3 cheezein hain:

- `public/` : poora app. Rep app `yourdomain.com/` par, admin panel `yourdomain.com/admin/` par.
- `supabase/schema.sql` : database + security.
- Hosting sirf static chahiye (Netlify, Vercel, Cloudflare Pages, Hostinger, cPanel, kuch bhi). HTTPS zaroori hai (PWA install ke liye).

## 1. Supabase banayein (free plan kaafi hai)

1. https://supabase.com par project banayein (region: Mumbai / Singapore).
2. **SQL Editor** me `supabase/schema.sql` poora paste karke **Run** karein.
3. **Authentication > Providers > Email**: abhi shuru me "Confirm email" band kar dein (warna har rep ko email verify karna padega). Chahein to baad me on kar sakte hain.
4. **Authentication > URL Configuration**: Site URL me apna domain daalein (password reset link ke liye).
5. **Project Settings > API** se `Project URL` aur `anon public` key copy karein.

## 2. config.js bharein

`public/config.js` kholkar dono values paste karein. (anon key public hoti hai, safety database ki RLS rules se hoti hai, isliye yahan rakhna theek hai. `service_role` key kabhi yahan na daalein.)

## 3. Upload karein

`public/` ke andar ki saari files apne domain ke root par upload karein (index.html root par dikhni chahiye). Agar subfolder me rakhna ho (jaise `domain.com/solar/`), to bhi chalega.

## 4. Pehla admin banayein

1. App kholkar (`yourdomain.com`) apna account **Naya account** se banayein.
2. Supabase SQL Editor me chalayein (apna email daalkar):

```sql
update public.profiles set role = 'admin', active = true where email = 'aapka@email.com';
```

3. `yourdomain.com/admin/` par login karein. **Settings** page me company details, rates, subsidy, BOM, UPI/bank check karke Save karein.

## 5. Reps ko jodein

Rep app link par account banata hai, phir **Admin > Reps** me aap **Approve** dabate hain. Deactivate karte hi uski access band.

## Mobile par install

- Android Chrome: app khulne par "Install app" button (Home ya Account tab) ya browser menu > Install app.
- iPhone Safari: Share > Add to Home Screen.

## Kaise kaam karta hai

- App offline bhi chalta hai. Leads, quotes, payments pehle phone me save hote hain aur internet aate hi server par sync hote hain (upar corner me status dikhta hai).
- Har rep ko sirf apna data dikhta hai. Admin ko sab kuch (RLS se enforce, sirf app ke andar nahi).
- Rates, subsidy, BOM, UPI, bank details admin panel se badalte hain aur sabke app me sync ho jate hain.
- Admin panel: dashboard (rep-wise), leads/quotes/payments, CSV export (Excel me khulta hai), rep approval, lead reassign.

## Dhyan rakhein

- Pehle ye app sirf device me data rakhta tha (localStorage). Purana data naye app me apne aap nahi aayega. Zarurat ho to batayein, import tool bana denge.
- Quote number format: `SN-YYMMDD-<rep initials><number>`.
- Naya version upload karne par app agli baar kholne par update ho jata hai (service worker network-first hai). Agar kabhi purana dikhe to ek baar refresh karein.
- Password bhoolne par login screen par "Password bhool gaye?" se email link aata hai.

## India me Supabase block (Cloudflare Worker proxy)

- `worker.js` (root me) `/sb/*` requests ko Supabase tak bhejta hai. `SUPABASE_HOST` usi file me hai.
- `wrangler.jsonc` Cloudflare ko batata hai ki `public/` static files hain aur `/sb/*` pehle worker se guzre.
- Deploy command: `npx wrangler deploy`. `public/config.js` me URL apne aap `domain.com/sb` ban jata hai.
