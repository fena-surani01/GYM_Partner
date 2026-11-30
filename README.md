# Gym Management: Website + Admin Portal + Member Portal

React (Vite) frontend with Supabase (Postgres, Auth, Storage) as the backend, plus a small Node server (`server/`) for logins and email.

| Area | URL | Who |
|------|-----|-----|
| Public website | `/` | Everyone. Content is edited in Admin → Settings → Landing Page |
| Login | `/login`, `/forgot-password` | Everyone. There is no public sign-up |
| Admin portal | `/admin/*` | Users with role `admin` |
| Member portal | `/portal/*` | Users with role `user`, linked to a gym member |

## 1. Supabase setup (once)

Run the SQL files in **SQL Editor → New query → paste → Run**, in this order, once each:

1. `supabase/schema.sql`: gym tables (members, plans, invoices, attendance and so on).
2. Create the first admin login: **Authentication → Users → Add user**, then enter an email and password and tick **Auto Confirm User**.
3. `supabase/002_accounts.sql`: profiles and roles. The oldest login becomes the admin.
4. `supabase/003_portals.sql`: modules, website content, announcements, logs and the member-portal access rules.

Then set up authentication:

5. **Authentication → Sign In / Providers → Email**: turn off **Allow new users to sign up**. Set **Email OTP Expiration** to `1800` seconds, so reset links expire after 30 minutes.
6. **Authentication → URL Configuration**:
   - **Site URL:** `http://localhost:5173`. Use your live domain later.
   - **Redirect URLs:** add `http://localhost:5173/**`.
7. **Authentication → Emails → SMTP Settings**: enable custom SMTP so forgot-password emails reach real people (the built-in mailer only emails your Supabase team). Use the same SMTP account as step 8. Rate limits are under **Authentication → Rate Limits**.

### 8. Email for member logins (no Supabase functions needed)

Logins and emails are handled by `server/index.js`, a small Node server in this project that starts with `npm run dev`.

1. Run `supabase/004_mail.sql` once in the SQL Editor.
2. In `.env`, set `SUPABASE_SERVICE_KEY` to your **Secret key** (Supabase → Project Settings → API Keys). It stays on the server and is never sent to the browser.
3. The gym owner opens **Admin → Settings → Email**, enters a Gmail address and a Google **App password** (https://myaccount.google.com/apppasswords), and clicks **Send test email**.

After that, every new member added with an email automatically receives their username, password and login link. Gmail is free for about 500 emails a day.

## 2. Run

```
cp .env.example .env    # VITE_SUPABASE_URL + VITE_SUPABASE_ANON_KEY (publishable key)
npm install
npm run dev             # React on http://localhost:5173 + mail/login server on :8787
npm test                # Vitest
npm run build && npm start   # production: one Node server serves the app + API on PORT (default 8787)
```

Never put the secret or service_role key in `.env`. Everything starting with `VITE_` is visible in the browser.

## How the pieces fit

- **Accounts.** Adding a member with an email creates their login automatically. Admins can also add users in **Users** (username, name, email, phone, role, default password). The server (`server/index.js`):
  - creates the login, with the password hashed by Supabase Auth (bcrypt);
  - saves the profile with `must_change_password = true`;
  - emails the credentials.
  If the email fails, the user is still created, and the page offers **Resend credentials**, which generates a new password. The admin can also edit, reset the password, deactivate (the login is banned), or delete.
- **First login.** Users must set their own password before they can open anything.
- **Forgot password.** Supabase emails a reset link that expires in 30 minutes. It opens `/reset-password`.
- **Member portal.** A `user` login is linked to a gym member (`profiles.member_id`). The member sees only their own plan, visits, invoices and announcements.
- **Modules.** The `modules` table decides what appears in each portal and on the website (Admin → Settings → Modules). Per-member exceptions are in Users → Module access.
  - The **database enforces it.** RLS policies call `module_allowed()`, so a switched-off module returns no data even if someone calls the API directly. The React route guard shows a 404.
- **Website.** `landing_sections` holds the hero, features, about and contact sections. Packages with "Show on website" form the pricing section, which appears only if the Plans module is on for the website.
- **Audit.** Database triggers log every change to important tables, and the server logs user actions and emails (Admin → Settings → Audit Log).

## Adding a new module

1. **Register it:** `insert into modules (key, name, icon, route, sort_order, admin_allowed, user_allowed, show_in_user) values ('diet', 'Diet', 'Apple', 'diet', 12, true, true, false);`
2. **Icon:** if it's new, add it to `src/components/icons.jsx`.
3. **Links:** add them to `ADMIN_LINKS` and/or `PORTAL_LINKS` in `src/lib/access.js`.
4. **Pages:** add them and wrap them in the guard in `src/AdminRoutes.jsx` / `src/PortalRoutes.jsx`, for example `g('diet', <DietPage />)`.
5. **Database rules:** for its tables, add RLS policies. Admins get `is_admin()`. Members get `member_id = my_member_id() and module_allowed('diet','user')`.

## Business rules (gym side)

- Package prices include GST. An invoice stores the ex-GST price: receivable = (price − discount − past credit) × (1 + GST%), rounded to whole rupees.
- Remaining = receivable − payments. The P&L counts payments by payment date. Remaining is counted by invoice month.
- A renewal starts the day after the current plan ends. An upgrade starts today and cancels the running plan.
- Discontinued invoices drop out of all money totals and cancel their membership.
