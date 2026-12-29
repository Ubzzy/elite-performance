# Deployment

## Current state (2026-12-26)

- **Live site:** <https://elite-performance-ashy.vercel.app>, deployed on Vercel and connected to a hosted Supabase project (Free plan, ca-central-1, Postgres 17). `/login` shows the real Sign in / Create account form; demo mode at `/demo` still works without an account (data stays in the visitor's browser).
- **Still to do:** run the browser checks in the checklist (d), confirm the Auth settings in (a)3, and optionally enable the AI coach (c). The food dataset is already built and ships with the app (252 foods from the Canadian Nutrient File 2026; [data/FOODS.md](data/FOODS.md)), so it needs no deployment step.

This guide is for the repository owner. It uses **Supabase** (database, auth, photo storage) and **Vercel** (the Next.js app). Nothing here needs a paid plan.

> **Never commit secrets.** Keys go into Vercel's environment variables and your local `.env.local` (gitignored) only. The Supabase secret key and `AI_API_KEY` must never be given a `NEXT_PUBLIC_` prefix or pasted into code.

Plan limits change. The limits below were checked on 2026-12-26; confirm them on each provider's pricing page before you start.

## (a) Supabase

1. **Create a project.** In the Supabase dashboard, create a new project on the **Free** plan. As checked on 2026-12-26 the Free plan allows 2 active projects, a 500 MB database and 1 GB of file storage, and pauses projects after 1 week of inactivity. Pick a region near your users and save the database password in a password manager.
2. **Apply the migrations**, in filename order, exactly once each. Use one of:
   - **SQL editor (no tooling):** open _SQL Editor_ and run the full contents of each file, one at a time, in this order:
     1. `supabase/migrations/20261226000001_init.sql`
     2. `supabase/migrations/20261226000002_storage.sql`
     3. `supabase/migrations/20261226000003_dashboard_order.sql`
     4. `supabase/migrations/20261226000004_profile_program_extensions.sql`
   - **Supabase CLI:**
     ```bash
     supabase login
     supabase link --project-ref <your-project-ref>
     supabase db push        # applies supabase/migrations/* not yet applied
     ```
   Then check: _Table Editor_ shows 13 tables, each marked as RLS enabled; _Storage_ shows a private bucket `progress-photos`. Spot-check that `profiles` has `priority_muscles` and `dashboard_order` and that `food_entries` has `source` (migrations 3 and 4). Migrations 1–5 were applied to the hosted project (Postgres 17, ca-central-1) on 2026-12-26 without errors. Migration 5 adds explicit table grants: projects created since mid-2026 no longer grant table privileges automatically, and without them every app query fails with "permission denied". If you apply the files in the SQL editor, the CLI's migration history won't know about them, so `supabase db push` would try to run them again (see `supabase/README.md`).
3. **Auth settings** (_Authentication_):
   - Make sure the **Email** provider is enabled (the app uses email + password). Supabase's built-in email sender only delivers to members of the project's team, 2 emails an hour, so with it visitors can't receive confirmation emails or magic links. For a public demo, either turn off **Confirm email** (sign-up then signs the user in at once) or set up a custom SMTP sender. The magic-link button stays hidden unless `NEXT_PUBLIC_AUTH_MAGIC_LINK=on`.
   - **Password reset emails** need a custom sender, because of the limit above. Two dashboard steps, in this order:
     1. _Authentication → Emails → SMTP settings_: turn on custom SMTP with your email service's host, port, user and password, and a sender address on a domain you verified there. Turn off link and open tracking in the email service: it rewrites the links and breaks them.
     2. _Authentication → Emails → Templates → Reset password_: replace the link with the one below. It works in any browser; Supabase's default link only works in the browser that asked for it, which fails for people who use the installed app.
        ```html
        <h2>Choose a new password</h2>
        <p>Someone asked to reset the password for this account. The link works once and expires soon.</p>
        <p>
          <a href="{{ .SiteURL }}/reset?token_hash={{ .TokenHash }}&type=recovery">Choose a new password</a>
        </p>
        <p>If it wasn't you, ignore this email. Your password stays the same.</p>
        ```
   - _URL Configuration_: set **Site URL** to your production URL, e.g. `https://<your-app>.vercel.app`. Add **Redirect URLs** for `https://<your-app>.vercel.app/app` (sign-up confirmation and magic links redirect there), `https://<your-app>.vercel.app/reset` and `http://localhost:3000/app` for local development. If you want preview deployments to sign in, add a wildcard for your Vercel preview domain as well.
4. **Copy the keys** (_Project Settings → API_, or _API Keys_):
   - Project URL → `NEXT_PUBLIC_SUPABASE_URL`
   - publishable key (`sb_publishable_…`) → `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (the legacy `anon` key also works as `NEXT_PUBLIC_SUPABASE_ANON_KEY`)
   - secret key (`sb_secret_…`) → `SUPABASE_SECRET_KEY`, or the legacy `service_role` key as `SUPABASE_SERVICE_ROLE_KEY` (**server only**; it bypasses RLS). Only the AI coach needs it, so it can wait until AI is turned on

   The code was first written for the `anon` and `service_role` keys (newer dashboards may list them as legacy API keys). Support for the newer publishable and secret keys was added in `def3906` and is covered by unit tests; a real sign-in from the browser with them has not been checked yet.

## (b) Vercel

1. **Project.** The Vercel project already exists and serves the demo. (For a fresh setup: _Add New → Project_ and import the GitHub repository.) The framework preset is detected as Next.js; keep the default build command (`next build`) and output settings. Vercel's **Hobby** plan is free for personal, non-commercial use as of 2026-12-26; check the current terms.
   `vercel.json` turns off automatic deployments for every branch except `main`, so pushing a work branch doesn't use one of the Hobby plan's daily deployments. CI builds and tests branches on its own. To get a preview of a branch, remove the `"**": false` line or deploy it from the Vercel CLI.
2. **Environment variables** (_Settings → Environment Variables_; set them for Production, and for Preview if you use it):

   | Variable                                                                    | Value                               | Notes                                                        |
   | --------------------------------------------------------------------------- | ----------------------------------- | ------------------------------------------------------------ |
   | `NEXT_PUBLIC_SUPABASE_URL`                                                  | Project URL                         | Public. Inlined at build time                                |
   | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (or `NEXT_PUBLIC_SUPABASE_ANON_KEY`) | publishable (or legacy anon) key    | Public. Inlined at build time, so redeploy after changing it |
   | `SUPABASE_SECRET_KEY` (or `SUPABASE_SERVICE_ROLE_KEY`)                      | secret (or legacy service_role) key | Server only. Mark as sensitive. Only needed for the AI coach |
   | `AI_PROVIDER`                                                               | `none`                              | Leave AI off for the first deploy (see (c))                  |

   Because `NEXT_PUBLIC_*` values are compiled into the client bundle, **redeploy after changing them**.

3. **Redeploy.** Vercel rebuilds. The build output should list 23 route entries, with `/api/coach` and `/api/coach/status` as the only dynamic ones (as in the local build on 2026-12-26).
4. **Visitor counter:** in the Vercel project, open _Analytics_ and press **Enable**, then redeploy. Until then the script isn't there and nothing is counted.
5. Copy the production URL back into Supabase's Site URL and Redirect URLs if it differs from what you entered in (a)3.

Without the Supabase variables, the deployed app works in demo mode only. The production deployment now has them set (see [Production state](#production-state-2026-12-26)).

## (c) Optional: AI coach

The rule-based coach works without any of this. To enable AI answers:

1. Create an API key with your provider (Anthropic, OpenAI, or another OpenAI-compatible service).
2. **Set a spending limit in the provider's console first.** The app's caps are estimates based on configured prices; the provider-side limit is the hard backstop.
3. Add these server-only variables in Vercel, then redeploy:

   | Variable                                            | Example                     | Notes                                                                                                             |
   | --------------------------------------------------- | --------------------------- | ----------------------------------------------------------------------------------------------------------------- |
   | `AI_PROVIDER`                                       | `anthropic` or `openai`     | `none` turns AI off                                                                                               |
   | `AI_API_KEY`                                        | your key                    | Server only, sensitive                                                                                            |
   | `AI_MODEL`                                          | a model id                  | Required for `openai`; optional for `anthropic` (defaults to `DEFAULT_ANTHROPIC_MODEL` in `src/lib/ai/config.ts`) |
   | `AI_BASE_URL`                                       | `https://…`                 | Only for OpenAI-compatible providers other than OpenAI                                                            |
   | `AI_MONTHLY_BUDGET_USD`                             | `5`                         | Global estimated monthly cap                                                                                      |
   | `AI_DAILY_REQUESTS_PER_USER`                        | `20`                        |                                                                                                                   |
   | `AI_MONTHLY_REQUESTS_PER_USER`                      | `200`                       |                                                                                                                   |
   | `AI_WARN_AT_FRACTION`                               | `0.8`                       |                                                                                                                   |
   | `AI_INPUT_COST_PER_MTOK`, `AI_OUTPUT_COST_PER_MTOK` | your model's current prices | Check the provider's pricing page; under-estimates weaken the budget cap                                          |

4. Users must still turn on AI consent in _Settings_ before anything is sent to the provider.

## (d) Post-deploy verification checklist

- [ ] **Landing:** `/` loads, `/privacy` loads.
- [ ] **Demo:** `/demo` opens the dashboard with "Demo mode" sample data; training, progress, nutrition, recovery and coach pages load; "Reset demo" works.
- [ ] **Sign up:** create an account on `/login` with a test email; confirm the email if required; you land on `/app/onboarding`.
- [ ] **Onboarding:** finish it; a plan is generated and shown.
- [ ] **Plan editor:** change a set count, save, reload; the change persists and the plan shows as customized.
- [ ] **Log a workout:** start today's (or any) workout, log a set, finish; it appears in history and on the muscle map. Optional: go offline in dev tools, log a set, go back online and confirm it saves.
- [ ] **RLS with two accounts:** sign up a second test account in a private window. Confirm it sees none of the first account's data. Optional direct check: with account B's access token, call `GET https://<ref>.supabase.co/rest/v1/workout_sessions?select=*` with headers `apikey: <anon key>` and `Authorization: Bearer <B's token>`; it must return only B's rows (or `[]`).
- [ ] **Anonymous access:** the same request with only the anon key (no user token) must not return data.
- [ ] **Coach fallback:** with `AI_PROVIDER=none`, ask a question; you get "Built-in guidance". If AI is configured: with consent off you still get built-in guidance; with consent on you get an AI answer and the usage counter increases. `POST /api/coach` without a token returns 401.
- [ ] **Photos:** upload a small JPEG on _Progress → Photos_; it displays; account B cannot see it.
- [ ] **Export:** _Settings → Data → Export_ downloads a JSON file with your data.
- [ ] **Delete account:** delete a test account; it is signed out, and its rows and photos are gone in Supabase (_Table Editor_, _Storage_).
- [ ] **No secrets in the browser:** in dev tools, search loaded JS for `service_role` and your AI key; nothing should match.

Record what you verified and when in [STATUS.md](STATUS.md) and the README's status note.

### Production state (2026-12-26)

- The hosted Supabase project is connected to the Vercel production deployment, and migrations 1–5 are applied.
- A SQL check on the hosted database, run in transactions that were rolled back, confirmed: a profile row is created on sign-up; a second user can't see the first user's food entries or programs; a forged `user_id` is blocked; the `anon` role is blocked; `delete_my_account` works.
- Supabase's security advisor flagged two intended items only: `ai_cache` has no policies (service role only), and `delete_my_account` can be called by signed-in users.
- Real accounts were checked on the live site on 2026-12-26 and 2026-12-27, in the hosted database and its logs: sign-up and onboarding; a logged workout saved; a second account sees none of the first account's data; a progress photo uploaded, viewed through a signed link and deleted (the bucket is private); an export where every table read returned 200 (the downloaded file itself wasn't inspected); and account deletion, which removed the account with its workouts, sets, plan and profile. That account had no photos, so deleting an account that still has photos hasn't been tested on the hosted project. The Auth redirect URLs and the **Confirm email** setting haven't been confirmed. The AI coach is off: no provider key and no Supabase secret key are set.

## (e) Keeping the free Supabase project from pausing

Free projects pause after a period of inactivity (1 week as of 2026-12-26). While paused, sign-in and account features fail; demo mode keeps working because it doesn't use Supabase.

- The simplest approach is to use the app with an account at least once a week.
- If it pauses, restore it from the Supabase dashboard (the project page offers a restore option). Check Supabase's docs for how long paused projects can be restored.
- Any automated "keep-alive" ping should be checked against Supabase's current terms and their definition of activity before you rely on it.

## (f) Rollback

- **App:** in Vercel, open _Deployments_, pick the last good deployment and promote it to production (instant rollback). Environment-variable changes need a redeploy to take effect or to be reverted.
- **Disable AI quickly:** set `AI_PROVIDER=none` (or remove `AI_API_KEY`) and redeploy; the coach falls back to rules.
- **Database:** before applying a new migration, take a backup, for example `supabase db dump -f backup.sql` with the CLI or `pg_dump` with the project's connection string. Each migration has a rollback script in `supabase/rollbacks/`; run them newest first in the SQL editor. They drop the columns a migration added, so restore from the backup if you need that data. `supabase/README.md` lists what each one removes, and `npm run test:db` checks that every rollback runs and the migrations apply again afterwards.
- **Never** run `npm run test:db` against the Supabase project: it is for empty, disposable databases only, and the script refuses URLs that look like Supabase.

## Cost summary

- Demo mode: no infrastructure at all.
- Supabase Free + Vercel Hobby: $0 within their limits (verify current terms).
- AI: optional; spend is bounded by the provider-side spending limit you set and by the app's estimated caps (`AI_MONTHLY_BUDGET_USD`, default 5 USD per month).
