# Krishi Bondhu implementation milestones

## How to resume

Read this file first when resuming work. Continue at **Current implementation milestone**; do not redo completed milestones. Complete **one milestone at a time**, update its status and the progress log, and do not begin the next milestone until the current milestone's acceptance criteria are met. Keep this file current after implementation decisions and verification. Do not treat a planned milestone as completed just because related code exists.

## Overall status

- M0 — Requirements and repository baseline: **Complete**
- M1 — Identity and application foundations: **Complete**
- M2 — Login, signup, and role onboarding: **Complete**
- M3 — Authenticated shell, profile, and location: **Complete**
- M4 — Farmer Home and personal records: **Complete** · Browser acceptance passed 2026-11-21 (desktop and mobile)
- M5 — Suggestions and Krishi AI: **Complete** · Browser acceptance passed 2026-11-23 (desktop and mobile)
- M6 — Farmer community: **Complete** · Live browser acceptance passed 2026-11-23 (desktop and mobile)
- M7 — Consultations and officer workspace: **Complete** · Live browser acceptance passed 2026-11-24 (desktop and mobile)
- M8 — Admin workspace and moderation: **Complete** · Live browser acceptance passed 2026-11-27 (stages 1–4, desktop and mobile)
- M9 — End-to-end integration and release readiness: **Complete** · Live regression and production build checks passed 2026-11-28
- Current implementation milestone: **All milestones (M0–M9) complete**

## Repository baseline

At the M0 baseline, the project had a Next.js 16 App Router shell, English/Bangla locale routing, a PostgreSQL-backed location picker, Prisma 7, health and OpenAPI routes, and shared theme/language controls. M1 added identity tables and server-side session/role services. M2 has replaced the location-picker landing page with the bilingual authentication screen; authenticated role workspaces remain for M3 onward.

`rules/app_flow.txt` describes the desired farmer, officer, and admin flows. `rules/ui/` contains sketches for login/signup, farmer Home, Suggestions, Community, and Consult. It does not contain detailed sketches for the profile, tasks, cashflow, crop monitoring, AI assistant, admin screens, or officer screens; those will need small design decisions recorded as each milestone begins.

One flow-spec mismatch: the Officer heading says there are five sections, but only Home, Schedule, and Messages are listed. M7 will use those three named sections unless the spec is clarified before implementation.

**M3 design decisions:** keep officer navigation to the three sections actually named by the flow (Home, Schedule, Messages). Save account location as the selected Upazila plus an optional Area; Division and District are derived from the selected Upazila, avoiding duplicated hierarchy fields. The server will validate all parent/child IDs and require an Area only when the chosen Upazila has active areas. Fetch the public location reference data only when the profile location editor opens. Phone remains read-only, name and location are editable, profile photo upload shows the specified demo message, and feature sections remain clearly marked for their later milestones.

The login sketch includes demo access/bypass codes (`1234`) and explicitly says they are not for production. Keep demo codes server-side and configurable; never expose production credentials in client bundles. The existing user-table RLS policy is deny-by-default, so M1 must define and verify safe access for the application role before user-facing authentication can work.

## Milestones

### M0 — Requirements and repository baseline

**Status: Complete**

- Read `rules/app_flow.txt` and every `*.txt` file under `rules/ui/`.
- Compared the requested flows with the current app, schema, and routes.
- Recorded the baseline, gaps, sequence, and resume rule in this file.

### M1 — Identity and application foundations

**Status: Complete**

Establish the server-side identity and authorization base before building role screens.

- Design the required user/account fields and migrations, including secure password storage, officer verification state, and any profile/location references needed by signup.
- Implement server-side sign-in/session handling and role checks for Farmer, Officer, and Admin.
- Reconcile user-table RLS with the restricted `app_runtime` database role; define and verify least-privilege policies for required account operations.
- Add configurable demo access and officer bypass codes without hard-coding them into client code.
- Add only the seed/demo account data needed to exercise the role flows.

**Acceptance criteria:** migrations apply cleanly to a fresh database; passwords are hashed; role/session checks are enforced on the server; pending officers cannot enter officer tools; the runtime role can perform only the intended operations; no secrets are committed.

**M1 decisions:** keep the current Next.js/Prisma stack and add a small server-only auth DAL rather than an auth framework adapter: the required phone/password and role-specific demo onboarding need custom flows, and all database operations must set transaction-local RLS context. Store only a bcrypt password hash and an opaque database session-token hash. Use Zod for server input schemas, database-backed rate-limit buckets, and server-only environment variables for demo codes. The login/signup interface remains M2.

**M1 implementation:** added account status/password/officer-verification fields and database tables for opaque sessions, one-use password-reset tokens, and rate-limit buckets. Added parameterized transaction-local RLS context helpers, Bangladesh phone/password schemas, bcrypt hashing, CSRF origin checks, HMAC-keyed rate limiting, session cookie handling, server-side role gates, and reset-token handling. Demo admin and officer bypass codes are rejected in production; officer accounts created through the demo bypass remain pending verification. Reset token delivery is left for the UI/integration milestone and must use a trusted server-side channel.

**M1 verification:** the migration deployed to Neon; the full migration chain also ran in a temporary schema inside a rolled-back transaction. A rollback-only check using `app_runtime` confirmed default-deny reads, own-user access, and token-scoped session access. `pnpm test` passed (8 tests), `pnpm lint`, `pnpm exec tsc --noEmit`, and `pnpm exec next build --webpack` passed. The default Turbopack build hit an environment process/port-binding error; Webpack completed the production build successfully. `.env` now has a generated local `AUTH_SECRET` and demo-only codes; `.env` and `.env.local` are gitignored. No secrets were added to tracked files.

### M2 — Login, signup, and role onboarding

**Status: Complete** · Depends on M1

- Implement the login and signup flows from `rules/ui/login.txt` for Farmer, Officer, and Admin.
- Validate Bangladesh phone numbers and the specified name fields; show accessible inline errors/toasts and loading states.
- Support duplicate-account handling, admin access code, officer certificate or demo bypass, pending officer verification, and returning to login after officer signup.
- Make mobile and desktop layouts consistent with the green brand and light/dark themes.

**Acceptance criteria:** each role can follow the specified signup/login path; invalid, duplicate, and pending-verification cases produce the specified outcome; unauthenticated and wrong-role access is rejected server-side.

**M2 decisions:** add password and confirmation fields because the flow prose/security requirements call for password login even though the rough screen sketch omits them. Demo admin and officer signup codes are enabled only in local development and Vercel Preview; Vercel Production refuses these codes. Provisioned Admin sign-in always requires a code: local/Preview uses `DEMO_ADMIN_ACCESS_CODE`, while Production uses `ADMIN_ACCESS_CODE`. The Officer demo bypass creates a pending account; certificate uploads are not offered until a trusted storage path is chosen. Password-reset tokens are implemented and verified, but reset-message delivery is not configured, so the login UI says so clearly. An active account currently shows a signed-in confirmation; M3 routes it into the role workspace.

**M2 implementation and verification:** bilingual login/signup, server actions with Origin/Host checks, Bangladesh phone/name/password validation, duplicate-account and generic credential outcomes, bcrypt password storage, opaque session cookies, role-specific Admin codes, pending Officer demo signup, and signout are implemented. Added an opt-in resolved IPv4 override for restricted local networks while retaining TLS validation against the database hostname. Follow-up migration `20261120120000_auth_reset_token_scope` fixed and deployed reset-token row scoping without rewriting the already-deployed M1 migration. Using an isolated Neon schema and `app_runtime`, all 3 auth-service integration tests passed, including one-use reset; all 3 preview-mode desktop browser flows passed for Farmer, Officer, and Admin. The harness removed its temporary schema. Production browser suite passed 14 desktop/mobile checks, including production restrictions; 6 preview/live-only cases were skipped. `pnpm test` passed 18 (3 live DB cases skipped), lint and TypeScript passed, and `git diff --check` passed. The follow-up migration was successfully deployed with Prisma Migrate. Reset delivery and Officer certificate storage remain explicit demo limitations, not unhandled UI paths.

### M3 — Authenticated shell, profile, and location

**Status: Complete** · Depends on M2 · Browser acceptance passed 2026-11-21 (desktop and mobile)

- Replace the current public location-picker landing page with session-aware routing to login or the correct role workspace.
- Build shared top/profile navigation, responsive section navigation, logout, and role-aware page shells.
- Implement profile display/edit for name and phone where allowed, initials in place of profile photos, and the location picker for profile setup/editing.
- Reuse the current four-level Division → District → Upazila → Area picker and honor the different completeness rules for account location versus filtering.

**Acceptance criteria:** active sessions open the correct workspace; navigation and logout work on mobile and desktop; account location selection and optional filters follow `app_flow.txt`.

### M4 — Farmer Home and personal records

**Status: Complete** · Depends on M3 · Browser acceptance passed 2026-11-21 (desktop and mobile)

**M4 UI decisions (recorded before implementation):**
- *Weather:* no weather provider is configured. The weather card shows "Weather unavailable right now" with the account's location name and no numbers. Nothing is invented.
- *Alerts:* no alert source exists yet, so the alert card is hidden. It appears only when a real alert is supplied later.
- *Tasks:* title required (3–120 characters), optional due date. Checkbox toggles completed; badge shows "done / total completed". Empty state: "No tasks yet. Add your first task." Each task is owned by the farmer.
- *Cashflow:* cost records (title, category text, amount in BDT, date, optional note) and income records (title, amount in BDT, date, optional note). Total Cost and Income are sums. Net Profit = Income − Cost; its arrow is up when ≥ 0 and down when negative. "See details" opens a dialog listing that farmer's records, newest first.
- *Cultivated land:* one entry per plot with a decimal amount and unit (`decimal` or `acre`). The Home card shows the sum in decimals, with 1 acre = 100 decimals. Only the farmer's own plots are counted.
- *Crop monitoring:* a crop plan has crop name, start date, and total days (1–365). Progress uses four equal stages (Sowing, Growing, Flowering, Harvest). The progress bar shows the current stage between checkpoints, with other checkpoints dimmed. The card shows "days passed / total days", capped at total. "See all" opens the plan list for the farmer.
- *Empty and error states:* each card has its own empty text. A failed load shows an inline "Could not load this section" with Retry, and the rest of Home still renders.
- *Out of scope for M4:* alerts and weather data. *Update scope:* task completion toggles; cost, income, plot, and crop-plan records can be edited by their owner. All record types are create/view capable, with edit forms and owner-scoped update actions for records that support editing.

- Build the Home dashboard from `rules/ui/farmer/home.txt`: current alert, weather summary, tasks, cashflow, and crop monitoring.
- Implement task create/complete, cost and income records, cultivated land, and crop/livestock monitoring records with farmer ownership checks.
- Add the missing rough UI decisions for task, cashflow, crop-plan, detail, and empty/error states to this milestone's progress log before implementation.

**Acceptance criteria:** a farmer can create, view, and update only their own tasks and records; dashboard totals and progress reflect saved data; unavailable weather/alert data has a clear fallback.

### M5 — Suggestions and Krishi AI

**Status: Complete** · Depends on M3 and M4 · Browser acceptance passed 2026-11-23 (desktop and mobile)

**M5 UI and architecture decisions (recorded before implementation):**
- *Suggestions categorization & expiration:* suggestions are categorized into Daily, Weekly, and Monthly. Daily suggestions expire after 24 hours, weekly after 7 days, and monthly after 30 days. Expired suggestions automatically disappear (`expiresAt > now()`). Filter chips (All, Daily, Weekly, Monthly) allow easy viewing.
- *Actionable suggestions & task creation:* suggestions can be actionable (something to do) or informative (tips/knowledge). Actionable suggestions feature a rounded-rectangle plus button. Clicking it opens a prefilled Task Dialog with title and suggested due date. The farmer reviews and must explicitly confirm before the task is persisted to `farm_tasks`.
- *Shadow copy:* the server constructs a read-only snapshot of the farmer's location, cultivated plots, crop plans, and pending tasks. The AI engine uses this shadow copy for personalization but has zero direct write access to any farmer records.
- *AI conversation context management:* context is initialized on message 1 with the farmer shadow copy and initial inquiry, then incrementally updated with subsequent message facts/choices within that chat. Neither previous conversations nor the full transcript are re-summarized from scratch on each turn.
- *Clarifying questions and interactive options:* when inquiries require specification (e.g., crop type, season, land prep, pests), the AI response includes interactive option chips. Clicking an option immediately sends it as the user's next message.
- *5 Pre-suggested prompts:* displayed on new chats for single-click inquiry across the 5 required topics (Crop to cultivate, Crop disease, Farming guide, Weather alert, Finance) in both English and Bangla.
- *Chat history & 7-day retention:* conversations are strictly owned by the signed-in farmer and expire after 7 days (`expiresAt = createdAt + 7 days`). Expired chats are filtered out. Farmers can view history, reopen recent chats, start new chats, or delete chats.
- *AI Provider and Fallback:* connects to Groq API via `AI_API_KEY` (`qwen/qwen3.8-27b`). If the external API is unavailable, times out, or errors, the server gracefully falls back to a built-in localized agricultural reasoning engine with clarifying questions and domain advice in English and Bangla.

- Build daily, weekly, and monthly suggestions from `rules/ui/farmer/suggestions.txt`.
- Allow an actionable suggestion to create a prefilled task.
- Build the AI assistant with suggested prompts, clarifying questions/options, conversation context that updates within a chat, and history that expires after seven days.
- Keep AI tools read-only over farmer data unless a user explicitly confirms a supported action.

**Acceptance criteria:** suggestions are categorized and expire as specified; task creation requires user action; chat history and context remain scoped to the signed-in farmer and expire on schedule; provider/API failures have a usable fallback.

### M6 — Farmer community

**Status: Complete** · Depends on M3 and M5 · Live browser acceptance passed 2026-11-23 (desktop and mobile). Admin queue screen remains with M8; reports are stored and readable only by their reporter until then.

- Build the feed and new-question flow from `rules/ui/farmer/community.txt`.
- Implement posts with optional images, comments, likes, notifications, report flow, and expert badges for verified officers.
- Connect “Ask AI” to the assistant with the post as read-only context.
- Omit follow, share, and copy-link actions as specified in `app_flow.txt`.

**M6 UI and architecture decisions (recorded before implementation):**
- *Posts:* text 1–500 characters, plus one optional image (JPEG, PNG or WebP, 2 MB maximum). No object storage is configured, so image bytes are stored in Postgres (`bytea`) and checked by file signature on upload. Images are served only through an authenticated route that requires a signed-in farmer.
- *Visibility:* every active farmer can read the feed, newest first, 20 per page with "Load more". Only the author creates a post. Any active farmer can like (toggle), comment, and report another farmer's post; a farmer can report a given post once and cannot report their own. Posts cannot be edited or deleted in M6 because the spec does not list those actions. This is recorded as a gap.
- *Author identity:* a narrow `SECURITY DEFINER` function returns author name, role, and the Expert flag (verified officer) for posts shown to farmers. Phone number is returned only for the profile dialog, which the spec requires.
- *Comments:* 1–300 characters, newest last inside a bottom sheet. The comment count is shown on the post.
- *Notifications:* created when someone else likes or comments on your post. Only the recipient can read or mark them read. The bell shows an unread count and a floating list.
- *Reports:* stored as open reports with an optional reason of up to 300 characters. Admins can read open reports through an admin `SECURITY DEFINER` function. The admin queue screen belongs to M8, so the "appears in the admin queue" criterion is met at the data level only until M8 is complete.
- *Ask AI:* the post text and author name go to the assistant as read-only context on the first message of a new chat. The assistant still has no write path to posts or records.
- *Officers:* officers have no Community section in `app_flow.txt`, so only farmers post and comment. Officer posts display the Expert badge only when they exist.

**Acceptance criteria:** feed actions persist and are permission-checked; reported content appears in the admin queue; “Ask AI” carries context without granting the assistant write access to posts or farmer records.

### M7 — Consultations and officer workspace

**Status: Complete** · Depends on M1 and M3 · Live browser acceptance passed 2026-11-24 (desktop and mobile)

**M7 UI and architecture decisions (recorded before implementation):**
- *Experts:* an expert is a verified, active Officer with an `expert_profiles` row (title, specialty codes, fee in BDT, 0 = Free). Only experts with a profile are listed to farmers. Demo experts are created by an idempotent SQL seed file that is run by hand against the owner connection, not by a deployed migration. Seeded experts have no password, so they cannot sign in.
- *Availability:* weekly windows per expert (`expert_weekly_hours`). Bookable slots are 30 minutes, generated in Asia/Dhaka time (fixed UTC+6) for the next 7 days, and must start after now. Booked slots are removed server-side.
- *Booking states:* `consultations.status` is `BOOKED` or `CANCELLED`. A BOOKED consultation whose end time has passed is shown as "Completed". A partial unique index on (officer, start) for BOOKED rows prevents double booking. Call type is `CALL` (phone) or `VISIT` (location text required). The reason is 10–300 characters. Fees are shown but no payment is collected (demo).
- *Cancellation:* the farmer cancels their own booking, which frees the slot. Officer-initiated cancellation is not in the spec and is not built.
- *Chat:* one thread per farmer–expert pair. Messages are 1–500 characters and both sides can read and reply. There is no realtime push; the thread refreshes when opened and after sending.
- *Contact details:* a phone number is shown only to a user who shares a booking or thread with that person, via a narrow `SECURITY DEFINER` function.
- *Filters:* "Crop doctor", "Soil & fertilizer", "Livestock", and "Market advice" match specialty codes. "Active Now" means the expert has a free slot in the next 24 hours, because no presence data exists.
- *Reminder:* the next upcoming booking shows at the top of Consult, labelled "Today" when it falls on today's date.
- *Officer Home:* appointment counts for today and the next 7 days, plus the number of distinct farmers consulted. The spec includes a rating, but no rating flow exists, so the card shows "No ratings yet". This is a recorded gap.
- *Issue Alert:* the officer button opens a dialog explaining that alerts go to admin confirmation. Submission belongs to M8's alert queue, so M7 creates no alert table. This is a recorded gap.
- *Schedule and Messages:* the Schedule lists the next 7 days grouped by day. Messages lists the officer's farmer threads with reply.

- Build Consult from `rules/ui/farmer/expert.txt`: specialty/activity filters, available experts, fees, chat entry, call booking, reminders, cancellation, and consultation history.
  - *Progress (2026-11-24):* code, migration `20261124100000_consultations_and_officer_workspace`, and demo seed `prisma/seed/expert-demo.sql` are in the working tree. Not yet deployed or browser-verified.
- Build the Officer Home, Schedule, and Messages sections described in `app_flow.txt`, including today's roadmap and the issue-alert action.
- Define booking states, availability, and seeded demo experts; record decisions before implementation because no officer/booking UI sketch exists.
- **Demo dataset for the demo accounts (done 2026-11-24):** `prisma/seed/demo-accounts.sql` populates the existing Farmer, Officer, and Admin demo accounts. It is idempotent (fixed ids and upserts) and is run by hand against the owner connection with the phone numbers passed as psql variables, so no credentials or phone numbers are in the file. Farmer Demo: 2 land plots, 2 crop plans, 4 tasks, 3 costs, 2 incomes, 2 community posts, 4 consultations (2 upcoming, 1 completed, 1 cancelled), and a chat thread with the officer. Officer Demo: expert profile and weekly availability, so bookings and threads show in the officer workspace. Admin queue: 1 open community report and 1 pending officer applicant without a password (for M8). Re-run verified with no errors. The browser acceptance for the officer side is the next M7 step.

**Acceptance criteria:** a farmer can book and cancel an appointment; appointments appear for both farmer and officer; officer schedule and messages are role-protected; empty and unavailable states are clear.

### M8 — Admin workspace and moderation

**Status: Complete** · Depends on M1, M3, M6, and M7 · Delivered in four stages, each with a migration, RLS probe, and live browser check. Live acceptance for all stages passed on desktop and mobile.

- *Stage 1 progress (2026-11-25):* migration `20261125100000_admin_workspace_lists` applied to Neon (`admin_home_metrics`, `admin_recent_activity`, `admin_list_users`; EXECUTE for `app_runtime` only). Owner-role probe: no admin session returns zero rows; an active admin session returns metrics, activity and the filtered list. Code: `src/server/admin-workspace.ts`, the admin actions in `workspace-actions.ts`, `src/components/admin/admin-workspace.tsx`, and i18n keys in both locales. `tsc --noEmit` and eslint pass on the changed files.
- *Stage 1 live acceptance (2026-11-25):* `e2e/admin.integration.spec.ts` passes on desktop-chromium and mobile-chromium (6 of 6). The run used `DEMO_ADMIN_ACCESS_CODE` from `.env` with `ENABLE_DEMO_AUTH_CODES=true` for the production build, so the reads ran through `app_runtime`. Admin list and Home actions check same-origin before the session and ADMIN checks. Stage 1 is complete. Stage 2 is next.

- Build Admin Home metrics and recent activity.
- Implement location-filtered, paginated farmer/officer lists, warnings, account bans, officer verification, and verification badges.
- Implement alert creation, confirmation, completion, and past-alert history.
- Implement report review with post/comments preview and completion.
- Define missing admin UI sketches and safe destructive-action confirmations before implementation.

**Acceptance criteria:** admin-only actions are enforced on the server; list loading/filtering works; verification, alerts, and report queues update consistently; ban/complete actions are auditable and confirmed.

**Stage 1 decisions (recorded 2026-11-25, before implementation):**
- *Admin Home metrics:* farmer count, verified-officer count, pending-officer count, and open-report count, read through one `SECURITY DEFINER` function `admin_home_metrics()` that re-checks `app_current_admin_id()`. Open alerts are added in stage 3.
- *Recent activity:* last 10 events across new accounts and newly opened reports, from `admin_recent_activity(limit)`, same admin check.
- *Lists:* `admin_list_users(role, district_id, upazila_id, page_size, page_offset)` for FARMER or OFFICER only, sorted newest first, paginated with a total count. The location filter is district, then optional upazila, using the existing reference tables. Admins never appear in these lists.
- *Verification badge:* a verified officer (`officerVerifiedAt` set) shows a badge in the list. Pending officers show a Pending label and keep the Verify action in the existing panel.
- *Empty and error states:* empty lists and filters with no matches show a message; load failures show the same error pattern as the existing verification panel.
- *Access:* every function and server action checks for an active Admin, both in the database and in the server action. Runtime roles get EXECUTE only; no direct UPDATE or SELECT is granted for these queries.
- *Not in stage 1:* warnings, bans, alerts, report review (stages 2–4).

**Stage 2 decisions (recorded 2026-11-26, before the TypeScript/UI work):**
- *Warnings:* an Admin adds a warning to a farmer or officer with a required note (1–300 characters). A warning is informational and does not restrict access. Warning count appears in the account list.
- *Bans:* a ban sets `users.disabledAt` and deletes the target's sessions. `getCurrentUser` and sign-in already refuse disabled accounts, so access ends at the next request. Restore clears `disabledAt`. Both require a note (1–300 characters) and an inline confirmation step before the action runs.
- *Protected targets:* Admins cannot warn, ban, or restore themselves or any Admin account. Only FARMER and OFFICER rows can be targeted.
- *Audit:* every warning, ban, and restore writes one row to `account_moderation_actions` (actor, target, kind, note, time) in the same function call as the change. The table has no runtime grants; only the SECURITY DEFINER functions write to it.
- *Access:* `admin_warn_account`, `admin_set_account_banned`, and the new `admin_list_users` each re-check `app_current_admin_id()`. `app_runtime` gets EXECUTE only.
- *Status:* migration `20261126100000_admin_account_moderation` is drafted in the working tree and not yet deployed. Deployment and a rolled-back RLS probe are required before this stage is marked complete.
- *Stage 2 code (2026-11-26):* `admin_list_users` now returns `banned` and `warningCount`; `warnAccount` / `setAccountBanned` wrappers in `src/server/admin-workspace.ts`; `moderateAccountAction` in `workspace-actions.ts` (same-origin, ADMIN, note 1–300 characters); Warn / Ban / Restore controls with a required-note confirmation panel in `AccountDirectory`; EN and BN strings. `tsc --noEmit`, eslint on changed files, JSON validation, and `pnpm test` (31 passed, 3 live skipped) pass.
- *Stage 2 deployment and RLS probe (2026-11-26):* `prisma migrate status` against the Neon unpooled URL (from `.env.local`) reports 16 migrations, schema up to date; `20261126100000_admin_account_moderation` is applied with `account_moderation_actions`, `admin_warn_account`, `admin_set_account_banned` and the new `admin_list_users` present. Rolled-back probe as `app_runtime`: an Admin warns and bans a Farmer; the repeat ban is a no-op; the ban flag shows and the warning count increments in the list; restore works; Admin self-target and blank note are refused; a Farmer caller can neither warn nor ban and lists zero rows; direct SELECT on `account_moderation_actions` and direct UPDATE on `users` are denied to `app_runtime`.
- *Stage 2 live acceptance (2026-11-26):* `e2e/admin.integration.spec.ts` passes 8 of 8 on desktop-chromium and mobile-chromium (warn, ban, and restore on the first farmer, with the confirm button disabled until a note is typed). Afterwards no account is banned and no session belongs to a banned account. Audit rows: 2 WARNING, 2 BAN, 2 UNBAN (one set per project). `pnpm test:e2e` (standard): 14 passed, 32 skipped because the live integration specs need `RUN_AUTH_DB_INTEGRATION`. Stage 2 is complete. Stage 3 is next.

**Stage 3 decisions (recorded 2026-11-26, before the migration and TypeScript/UI work):**
- *Scope:* closes the M7 gap. Verified officers submit alerts from the existing Issue Alert dialog; admins confirm them, issue their own directly, mark them Done, and review past alerts. Admin Alerts section: "{x} alerts need confirmation", "+ New alert", "Previous alerts", and a location filter (not applied on first load), per `rules/app_flow.txt`.
- *Table:* `farm_alerts` (id, title 1–120 characters, body 1–1000 characters, district required, upazila optional, status `PENDING` / `ACTIVE` / `COMPLETED`, submitted-by, confirmed-by, optional `endsAt`, timestamps). A `farm_alert_actions` audit table records SUBMIT, ISSUE, CONFIRM and COMPLETE, with actor, alert, kind and time. Both tables have RLS on and no runtime grants.
- *Lifecycle:* officer submission creates `PENDING`. Confirm moves `PENDING` to `ACTIVE`. Admin issue creates `ACTIVE` directly, with the admin as confirmer. Done moves `ACTIVE` to `COMPLETED`. An `ACTIVE` alert whose `endsAt` has passed counts as past at query time, so no background job is needed.
- *Lists:* `admin_list_alerts(scope, district, upazila, limit, offset)`. The ONGOING scope returns `PENDING` first, then `ACTIVE` alerts still inside `endsAt`, sorted by time. The PAST scope returns `COMPLETED` and expired `ACTIVE` alerts, newest first. Both return a total count. `admin_alert_pending_count()` feeds the confirmation badge.
- *Access:* officer submission requires role OFFICER with `officerVerifiedAt` set. Confirm, issue, complete, and both lists require an active Admin, checked in the database as well as in the server action. Officers can only submit, never confirm or read other alerts.
- *Deferred:* the farmer Home alert card stays hidden. It needs a farmer-facing read of `ACTIVE` alerts, which is not part of M8's acceptance; this is recorded as a gap to address in a later milestone.
- *Status (2026-11-27): complete.* Migrations `20261126110000_admin_alerts` and `20261126120000_alert_input_fix` are on Neon (the fix's first attempt was rolled back and its retry applied; `migrate status` reports 18 migrations up to date). The fix renames the `alert_input_valid` parameters, because the old names were shadowed by the `upazilas.district_id` column and let an upazila from another district through. Deployed function signatures match the files.
- *Stage 3 RLS probe (2026-11-27):* run as `app_runtime` in rolled-back transactions. A Farmer lists zero alerts, gets a NULL submit and issue, and gets false on confirm. A verified Officer's submission is refused when the upazila belongs to another district; a valid submission succeeds, but the Officer lists zero alerts and cannot confirm. An Admin issues an alert and gets NULL for a mismatched upazila and for an end time in the past. Direct SELECT on `farm_alerts` and `farm_alert_actions` is denied to `app_runtime`. Note: two early probe attempts ran through the owner connection by mistake (an unset variable fell back to `neondb_owner`, which bypasses RLS); the second attempt was redone as `app_runtime` and passed. One early officer probe was committed by mistake; that single test row and its SUBMIT action were deleted by the owner, and no `Probe%` rows remain.
- *Stage 3 live acceptance (2026-11-27):* `e2e/alerts.integration.spec.ts` passes 8 of 8 across desktop and mobile (officer submits; admin confirms, marks Done, and finds it under Previous alerts; admin issues directly and marks it Done; the Officer cannot see the Alerts section). The desktop project timed out once in `beforeAll` on the first run and passed on rerun; the cause was not investigated further. Afterwards every alert is COMPLETED with no pending or active rows.

**Stage 4 decisions (recorded 2026-11-27, before the migration and TypeScript/UI work):**
- *Scope:* closes the last M6 gap. Admin Reports section per `rules/app_flow.txt`: list of reported posts, oldest first, with post ID, post owner name, number of reports, and "Check" and "Done" buttons. A location filter sits above the list and is not applied on first load. The Reports tab shows a badge with the number of reported posts still open.
- *Grouping:* one list row per post with at least one OPEN report. Report count = number of OPEN reports on that post. "Done" marks all OPEN reports on the post DONE, which removes the row. The post itself is not deleted or hidden (the spec does not ask for removal).
- *Location filter:* posts have no location, so a post's district and upazila come from its author's account location (`users.upazilaId` → district). This is recorded as a proxy. Posts whose author has no location appear only when no filter is applied.
- *Check preview:* a dialog shows the post text, the author name, the post's created time, whether an image is attached (the image is not rendered in the admin preview; this is a recorded gap), and the comments with author names, newest last. Opening Check writes nothing.
- *Audit:* `community_report_actions` records RESOLVE with actor, post, and time, in the same function call as the status change. RLS is on and there are no runtime grants.
- *Reporter behaviour:* the existing unique (post, reporter) constraint still applies. A farmer whose report was resolved cannot report the same post again. Recorded as a gap; a later milestone can allow re-reporting.
- *Access:* `admin_list_reports`, `admin_report_preview`, `admin_resolve_report`, and `admin_open_report_count` each re-check `app_current_admin_id()` in the database. `app_runtime` gets EXECUTE only. The farmer SELECT policy on `community_reports` stays as it is.
- *Badges:* the Alerts badge (stage 3) and the Reports badge both come from SECURITY DEFINER count functions, so no direct table read is needed.
- *Stage 4 status (2026-11-27): complete.* Migration `20261127100000_admin_report_review` is on Neon (`migrate status` up to date, 19 migrations). Code: `src/server/admin-reports.ts`, the report actions in `workspace-actions.ts`, and the Reports section in `src/components/admin/admin-workspace.tsx`, with EN/BN strings. `tsc --noEmit`, `pnpm lint`, and `pnpm test` (31 passed, 3 live skipped) pass.
- *Stage 4 RLS probe (2026-11-27):* as `app_runtime`, a farmer lists zero reports, gets zero from the open-count function, and gets NULL from resolve. Direct SELECT on `community_report_actions` is denied. With no caller context the list is empty.
- *Stage 4 live acceptance (2026-11-27):* the community spec created a real open report on desktop and mobile (2 passed). `e2e/admin.integration.spec.ts` then passed 10 of 10 on both projects, including Check (read-only preview), then Done with confirmation. Afterwards the audit table holds 7 RESOLVE rows covering 7 reports, all DONE, and no reports are OPEN.
- *Run notes:* `.env.local` defines `DATABASE_URL` twice, and the later line (local `krishi_bondhu`) wins when Next loads it, so live runs must set the Neon `app_runtime` URL explicitly. Neon connections needed a resolved `DATABASE_IP_OVERRIDE` on this network. The admin suite needs `E2E_ADMIN_PHONE` and `E2E_ADMIN_PASSWORD` in the environment, plus `ENABLE_DEMO_AUTH_CODES=true`.

### M9 — End-to-end integration and release readiness

**Status: Complete** · Depends on M2–M8

- Connect farmer, officer, and admin flows across shared data and authorization boundaries.
- Review English/Bangla strings, keyboard/screen-reader behavior, responsive layouts, loading/empty/error states, and security headers.
- Add and run the relevant unit, integration, and end-to-end checks for the completed flows.
- Verify database migrations, production environment variables, health endpoint, and production deployment.

**Acceptance criteria:** the main role journeys work from signup/login through their core tasks; regression checks pass; no role can read or mutate another role's protected data; production deployment and health check are ready.

**M9 implementation and verification (2026-11-28):**
- *Cross-role alert integration:* closed the M8 stage 3 deferred gap by adding migration `20261128100000_farmer_active_alerts` (`farmer_active_alerts()` `SECURITY DEFINER` function, `EXECUTE` granted only to `app_runtime`), `listFarmerActiveAlerts` in `src/server/farmer/records.ts`, `loadFarmerAlertsAction` in `src/app/[locale]/farmer-actions.ts`, and the conditional `farmer-alerts` card in `src/components/farmer/farmer-home.tsx` with EN/BN translations. Farmer Home shows only `ACTIVE`, non-lapsed alerts matching the farmer's district/upazila and stays hidden when none exist.
- *i18n, security headers, and health check:* verified `messages/en.json` and `messages/bn.json` have 100% key parity (355 keys each, 0 missing). Verified `next.config.ts` security headers (HSTS, CSP, X-Frame-Options, X-Content-Type-Options, Referrer-Policy, Permissions-Policy, `poweredByHeader: false`) and `/api/v1/health` via `e2e/home.spec.ts`.
- *Migrations & checks:* `prisma migrate deploy` and `prisma migrate status` report all 20 migrations applied and schema up to date on Neon. `tsc --noEmit`, `pnpm lint`, `pnpm test` (31 passed, 3 live-DB skipped), and standard `pnpm test:e2e` (14 passed, 42 live-only skipped across desktop and mobile) passed.
- *Live E2E regression (desktop-chromium against Neon `app_runtime` with `DATABASE_IP_OVERRIDE`):* `e2e/alerts.integration.spec.ts` passed 4/4; `e2e/auth-flow.integration.spec.ts` and `e2e/farmer-records.integration.spec.ts` passed 4/4; after refreshing the demo dataset (`prisma/seed/demo-accounts.sql`), `e2e/admin.integration.spec.ts` and `e2e/officer.integration.spec.ts` passed 9/9.

### Post-M9 task — Demo alerts for the demo accounts (not a milestone)

**Status: Complete** · Added and completed 2026-11-29 · Does not change M0–M9 status

- Add demo alert rows to `prisma/seed/demo-accounts.sql` so the alert feature can be shown in the demo accounts without using the UI:
  - Three alerts that have timed out: status `ACTIVE` with `endsAt` in the past, so they count as Previous alerts (submitted by the Officer Demo, confirmed by the Admin Demo, with SUBMIT and CONFIRM audit rows).
  - One alert that is currently active: status `ACTIVE` with `endsAt` seven days ahead, issued directly by the Admin Demo (ISSUE audit row), so it appears on the Farmer Home alert card and in the Admin Ongoing list.
- All alerts use the Dhaka district (the Farmer Demo's district). The active alert has no upazila, so it matches any upazila in Dhaka.
- The Farmer Demo gets a location (Dhamrai, Dhaka) only when none is set, so the Home alert card can match the district. Existing locations are not overwritten.
- Fixed ids make the seed idempotent; re-running refreshes the same rows. The file still takes phone numbers as psql variables, so no credentials or phone numbers are committed.
- Acceptance: the seed runs with `ON_ERROR_STOP`; the Admin Ongoing list shows the active alert; the Previous list shows the three timed-out alerts; the Farmer Home alert card shows the active alert; no alert is left in PENDING.
- **Verification (2026-11-29):** the seed ran with `ON_ERROR_STOP=1` against the owner connection and committed. Read-back: 3 alerts ACTIVE with `endsAt` in the past (timed out), 1 ACTIVE with `endsAt` seven days ahead, all in district 55, and no PENDING rows. The Farmer Demo is in Dhaka district (Savar), so the active alert matches the Home card. The farmer's existing location was kept. Browser screens were not checked in this pass.

### Post-M9 task — Color pass on every widget, light and dark themes (not a milestone)

**Status: Complete (deployed to production)** · Added and completed 2026-12-12 · Does not change M0–M9 status

- Go through every widget in the website (sign-in, shell and profile, Farmer, Officer, and Admin screens, dialogs and shared controls) and fix its colors in dark mode and especially in light mode, so each feature has proper, purposeful color.
- **Decisions (recorded before implementation):**
  - *Scope:* color only. Layout, copy, behavior, data, and server code do not change. The green brand and the warm off-white / green-charcoal themes stay.
  - *Tokens:* colors come from the semantic tokens in `src/app/globals.css`. Raw Tailwind palette colors (amber, blue, emerald) in components are replaced with tokens.
  - *Meaning:* green = brand, action, selection, and success; amber = warning and waiting; red = error and destructive; blue = information. Color is never the only signal; text or an icon stays with it.
  - *Contrast:* text at least 4.5:1; control boundaries, icons, and focus indicators at least 3:1, measured in both themes.
- **Acceptance:** all screens above are viewed in both themes on desktop and mobile; measured contrast meets the targets; no raw palette colors remain in components; type check, lint, unit tests, and the standard browser suite pass. Signed-in screens are checked against a temporary local database, not Neon.

## Progress log

### 2026-11-20 — M0 complete

- Read `rules/app_flow.txt` and all five UI sketches under `rules/ui/`.
- Baseline confirmed: localized Next.js shell and location picker exist; login/signup, sessions, role workspaces, and the product features above are not yet implemented.
- Identified requirements without detailed UI sketches: profile, task/cashflow/crop records, AI assistant, admin workspace, officer workspace, and booking flow.
- Recorded the Officer section-count mismatch for resolution before M7.
- Added this tracker. Next action: start M1 only; inspect the current auth/schema requirements and implement the identity foundation, then update this log with decisions and verification before advancing.

### 2026-11-20 — M1 started and completed

- Re-read current schema, RLS migrations, security requirements, and app environment.
- Read the installed Next.js 16 authentication, Cache Components, Proxy, and data-security guides plus the Prisma 7 transaction/raw-query references.
- Decision: use a server-only authentication DAL with bcrypt password hashes and database-backed opaque sessions so transaction-local PostgreSQL RLS can scope reads and writes. Do not rely on Proxy for authorization.
- Added `bcryptjs`, `zod`, and the `server-only` marker package. Added user password/status/officer verification fields; session, password-reset, and rate-limit tables; and scoped RLS policies/grants in migration `20261120110000_auth_foundation`.
- Implemented server-only auth primitives and identity service with rate-limited signup/sign-in, bcrypt password storage, secure opaque sessions, server role checks, pending-officer denial, same-origin mutation checks, and one-use 15-minute password reset tokens that revoke sessions.
- Production refuses demo admin/officer bypass codes. Generated `AUTH_SECRET` and set local demo codes in ignored `.env`; added placeholders to `.env.example`.
- Verification: Prisma schema validation and client generation passed; 8 unit tests passed; lint and TypeScript checks passed; full migration chain succeeded in a temporary schema and rolled back; Neon migration deployed; runtime RLS probe passed and rolled back; Webpack production build passed. Turbopack failed because its subprocess could not bind a port in this execution environment.
- M1 is complete. Begin M2 next and do not start M3 until M2 acceptance checks pass.

### 2026-11-20 — M2 started

- Replaced the location-picker landing page with a responsive bilingual English/Bangla login and signup screen using the existing green design tokens, theme control, and language switcher.
- Added role selection, server actions with Origin/Host checks, phone/password validation, password confirmation, admin code fields, local/Preview officer demo bypass, generic credential errors, duplicate-account feedback, pending-verification feedback, and active Farmer/Admin auto-login. Added sign-out and session-aware confirmation rendering.
- Updated browser checks for the new home screen and login/signup controls. Added mocked service tests for valid Farmer login/session creation, wrong-password rejection, and pending Officer denial.
- The shell exports a localhost `DATABASE_URL`; local `.env.local` is configured with the restricted `app_runtime` URL, and the unpooled owner URL remains migration-only. Unset the inherited variable when invoking project commands (`env -u DATABASE_URL ...`).
- Verification so far: 12 unit tests pass; lint and TypeScript pass; 12 UI/security browser checks passed before the final small auth-service changes. A database-backed sign-in browser attempt timed out from the Next subprocess (ETIMEDOUT), while direct `psql` RLS and runtime-role probes passed. A single-worker retry also timed out. Do not mark M2 complete until a real signup/login path is exercised with the runtime role and browser checks are rerun.
- M2 remains in progress. Next: diagnose the Next/Prisma runtime connection to Neon, then verify Farmer/Admin login/signup and Officer pending denial; revisit certificate storage and reset delivery before marking M2 complete.

### 2026-11-20 — M2 resumed; live auth verification still blocked

- Removed an unused import from the opt-in database integration test and marked the live database E2E file to skip unless `RUN_AUTH_DB_INTEGRATION=1`, so ordinary browser runs do not require a disposable Neon schema.
- `pnpm lint`, `pnpm exec tsc --noEmit`, `pnpm test` (12 passed; 3 live DB cases skipped), and `git diff --check` passed after these edits.
- Found the build failure was the sandbox denying Next.js's spawned TypeScript CLI (`EPERM`); running the browser suite with the required subprocess permission produced a successful production build. Updated the stale Officer test to assert that demo bypass signup is disabled in production. `pnpm test:e2e` then passed all 12 production UI/security checks across desktop and mobile; 6 preview-only/live-auth cases were skipped.
- Added mocked service coverage for active Farmer signup with an in-transaction session, pending Officer signup without session issuance, duplicate Farmer handling, and required Admin code. Full unit suite now passes 15 tests with only the 3 explicitly live-database cases skipped; lint, TypeScript, and diff checks pass.
- Tried the isolated live auth harness with network access. It created its temporary schema, but Vitest/Prisma connections from the worker repeatedly failed with Neon `ETIMEDOUT`/`ENETUNREACH`; password reset therefore returned false when its database call could not complete. The harness successfully dropped the temporary schema afterward. This is not passing evidence for runtime signup/login.
- Compared clients using read-only `SELECT 1`: `psql` connected as `app_runtime`, while Node `pg` using the hostname URL timed out. Resolving the hostname and connecting Node `pg` to a resolved IPv4 address with the endpoint retained as TLS `servername` succeeded. This points to an address selection/fallback difference in this environment, not invalid credentials or runtime-role grants. Do not hard-code a transient Neon IP; M2 still needs a robust runtime-path verification (or an accessible Preview deployment) before acceptance.
- Resume M2 by isolating why PrismaPg from Vitest/Next workers cannot connect to the configured Neon endpoint, then rerun isolated auth DB checks and the preview-only browser flows. Keep the current milestone open; do not start M3 until acceptance criteria are met.

### 2026-11-21 — M4 resumed and completed

- Resumed the existing M4 implementation: farmer-owned tasks, cost/income records, cultivated plots, crop plans, and Home dashboard cards. Confirmed task completion was the only update path; implemented edit forms and owner-scoped update actions for cost, income, plot, and crop-plan records.
- Added migration `20261121110000_farmer_record_updates` with per-table owner RLS policies and column-limited UPDATE grants. Deployed both farmer-record migrations to Neon; `prisma migrate status` reports the schema up to date.
- Runtime-role RLS probe passed in a rolled-back transaction: owner can update their record, another farmer sees/updates zero rows, and changing `userId` is denied.
- Added opt-in browser acceptance at `e2e/farmer-records.integration.spec.ts`. After adjusting the task-toggle assertion to wait for the pending save, the live spec passed desktop and mobile against Neon: task completion; create/edit cost, plot, crop plan; totals and progress reflect edits.
- Standard browser suite: 14 passed, 10 live/preview cases skipped. Final `tsc --noEmit`, lint, unit tests (22 passed; 3 live DB skipped), and `git diff --check` passed.
- M4 acceptance is met. M5 remains planned and is the next resume milestone; no M5 implementation was started.

### M3 resumed — implementation present, live verification pending

- Found M3 code already in the working tree but unlogged: session-aware home routing (`src/app/[locale]/page.tsx`), role workspace shell with desktop sidebar and mobile bottom navigation, profile dialog, logout, name edit, and the four-level location editor, plus migration `20261120130000_user_location_profile` (adds `users.upazilaId`/`areaId`, grants runtime UPDATE on those two columns only) and server actions in `workspace-actions.ts` / `src/server/profile.ts`.
- Fixed a TypeScript error in the profile name form: `useActionState` dispatch returns `void`, so the form now uses a transition that awaits the returned state.
- Server-side location validation checks the Division → District → Upazila → Area chain and requires an Area only when the Upazila has active areas; location reference data loads only when the editor opens.
- Verification: `tsc --noEmit` and `pnpm lint` pass; `pnpm test` passes 18 (3 live DB skipped); `pnpm test:e2e` passes 14 standard checks (6 live-auth skipped).
- Deployed migration `20261120130000_user_location_profile` to the Neon database with `prisma migrate deploy` using the unpooled owner URL (migration-only); `migrate status` now reports the schema up to date (7 migrations).
- **Officer verification (added ahead of M8 at user request):** migration `20261120140000_officer_verification` adds `app_current_admin_id()` plus `admin_list_pending_officers()` and `admin_verify_officer(uuid)`. Both list/approve functions re-check an active, undisabled Admin in the database; `app_runtime` gets EXECUTE on those two only, and `PUBLIC` gets none on the helper. Approval sets `ACTIVE` and `officerVerifiedAt`. Admin "officers" tab lists pending Officers with a Verify button. Rolled-back check passed: Farmer sees none and cannot verify; Admin lists and verifies; a second verify is a no-op. Applied to Neon. Browser run still pending.
- **M3 complete.** Live browser run (`RUN_AUTH_DB_INTEGRATION=1`, production build, Neon via `DATABASE_IP_OVERRIDE` resolved at run time): Farmer signup lands in the workspace, reload keeps the session, bottom/side navigation switches sections, profile name save and location save (Division→District→Upazila→Area) persist, and logout returns to sign-in and the workspace is no longer served. Passed on desktop and mobile. New spec: `e2e/workspace.integration.spec.ts`.
- **M3 limits:** the optional list filters in `app_flow.txt` belong to Admin/Officer list screens that are still placeholders, so they are not testable yet and move with those screens. The Admin and Officer demo signup cases in `e2e/auth-flow.integration.spec.ts` fail on a local production build because demo codes are off outside local/Preview; they were passing on Preview earlier. Re-run them against Preview before the next release.
- Local runs against Neon can time out (`ETIMEDOUT`) on restricted networks; the fix is `DATABASE_IP_OVERRIDE` with a resolved IPv4, not committed.

### 2026-11-23 — M6 in progress: code review, type fixes, migration deployed, RLS verified

- Found the M6 implementation already in the working tree (migration `20261123120000_farmer_community`, `src/server/community/`, community API image route, feed/compose/dialog components, Ask AI hook). It had not been verified or logged.
- Fixed `tsc` error: the Prisma `Bytes` write now receives a `Uint8Array` copy of the upload buffer. Removed an unused `eslint-disable` directive in `community-feed.tsx`.
- Privacy fix before deploying: `community_author_profiles` no longer returns phone numbers. Phone is returned only by the new `community_author_contact(uuid)` function, used by `loadAuthorContact` for the profile dialog only. The edit was made in the unapplied migration, so no deployed migration changed.
- Verification: `tsc --noEmit`, `pnpm lint` (0 warnings), and `pnpm test` (31 passed, 3 live skipped) all pass.
- Deployed `20261123120000_farmer_community` to Neon with `prisma migrate deploy` (unpooled owner URL, migration-only). The first attempt hit a transient `P1001`; the retry connected. `migrate status` reports the schema up to date.
- Runtime RLS probe as `app_runtime` in one transaction, rolled back: a farmer inserts a post as themselves; the same farmer sees it; another farmer sees it in the feed; the author-profile function returns name and Expert flag without phone; the contact function returns phone for one author; inserting a post with another user's `authorId` is rejected by RLS.
- **Still open for M6:** live browser acceptance (feed, post with image, like/comment, notifications, report, Ask AI context, and image route access) on desktop and mobile. M6 stays In Progress until that passes.

### 2026-11-23 — M6 live acceptance passed

- Live run found two real defects, both fixed:
  1. **Feed load denied (42501).** The `community_reports` SELECT policy called `app_current_admin_id()`, which `app_runtime` cannot execute, so every farmer feed load failed. Migration `20261123130000_community_reports_select_scope` narrows the policy to the reporter's own rows. The deployed M6 migration was not edited. Admin report review in M8 will use its own `SECURITY DEFINER` function.
  2. **Likes and comments rolled back (42501).** Prisma `create()` on `notifications` runs `INSERT … RETURNING`, and the SELECT policy lets only the recipient read, so the actor's insert was rejected. `src/server/community/community.ts` now inserts notifications with a parameterized `INSERT` that has no `RETURNING`. The INSERT policy still requires `actorId` = caller and `recipientId` <> caller. No migration was needed.
- Test fixes in `e2e/community.integration.spec.ts`: removed temporary diagnostics; the photo, like, comment, and report steps are scoped to this run's post because the feed is shared; the like button is matched by its real label (`Like · n`); timeouts raised for Neon round trips on this network.
- Verification: `pnpm exec tsc --noEmit` and `pnpm lint` pass; `pnpm test` passes 31 (3 live DB skipped); `pnpm test:e2e` (standard) passes 14 with 14 live cases skipped; `RUN_AUTH_DB_INTEGRATION=1` community spec passes on desktop and mobile (post with PNG, feed visibility for second farmer, like/unlike, comment, author notifications for like and comment, report once showing Reported, Ask AI opens the assistant). Owner-role check after the runs: 2 likes, 2 comments, 4 LIKE and 2 COMMENT notifications, 2 reports stored (counts accumulate across runs).
- Limits: the image is checked for its alt text being visible, not that the authenticated image bytes decode; the admin queue is not yet built (M8); the other live specs were not rerun after the two changes, since they do not touch community or reports.
- M6 is complete. M7 (Consultations and officer workspace) is next; no M7 work has been started.

### 2026-11-23 — M5 completed

- Reviewed the uncommitted M5 work already in the tree: categorized suggestions with expiry and task dialog, shadow-copy snapshot, Krishi AI assistant with prompts, option chips, incremental context, 7-day history, and Groq provider with localized fallback. Migration `20261121120000_ai_suggestions_and_assistant` is applied to Neon (`migrate status` up to date).
- Test fixes: `ai-assistant.test.ts` now imports the prompts from `ai-types.ts` so the unit test no longer loads the database client; the provider-resilience case stubs `AI_API_KEY` to empty so it exercises the deterministic fallback instead of the live model.
- Verification: `pnpm test` passes 31 (3 live DB skipped); `pnpm lint` and `pnpm exec tsc --noEmit` pass; `prisma migrate status` against Neon reports the schema up to date.
- Live browser spec `e2e/suggestions-and-assistant.integration.spec.ts` (with `RUN_AUTH_DB_INTEGRATION=1` and a resolved `DATABASE_IP_OVERRIDE`) passed on desktop and mobile: suggestion filters, actionable suggestion → prefilled task dialog → explicit confirm → task appears in Home; assistant pre-suggested prompt → reply; history view and new chat.
- Standard browser suite: 14 passed, 12 live cases skipped.
- Limits: the 7-day chat expiry and suggestion expiry are enforced by query filters and were not exercised by a time-shifted test; the live spec ran with `AI_API_KEY` set, so it does not show whether the Groq provider or the fallback produced each reply. The assistant's only writes are its own conversation and message rows; it has no write path to farm records.
- M5 is complete. M6 (Farmer community) is next; no M6 work has been started.

### 2026-11-20 — M2 resumed; reset-token policy fixed, browser path remains

- Confirmed the earlier connection issue is address selection: `psql` works with the runtime URL, and Node `pg` works when given a resolved IPv4 plus the original Neon hostname for TLS.
- Added optional `DATABASE_IP_OVERRIDE` support to `src/server/db.ts` and documented it in `.env.example`. It accepts only an IP and retains TLS certificate validation against the `DATABASE_URL` hostname; leave unset normally. The integration harness resolves the IP dynamically; no transient address is committed.
- The first live auth service run passed Farmer/Admin signup and Officer pending checks, then exposed a real password reset policy defect. Reset token rows could be read by token hash but the `UPDATE usedAt` RLS policy only allowed user-ID context. Added migration `20261120120000_auth_reset_token_scope` to permit update only when the row is scoped by its user ID or matching reset-token hash, while the existing migration remains unchanged.
- Updated the temporary harness `/tmp/krishi-m2-auth-integration.cjs` to apply the follow-up policy and set the resolved IP override. The next service run passed all 3 live DB integration tests against `app_runtime`, including one-use password reset/password change.
- The same harness's browser signup tests still timed out with the form left in its pending state; all 3 browser cases failed to observe completion. It then removed its temporary schema. A later attempt to rerun with a longer timeout was interrupted by the user; process inspection found no Node/psql runner still active, and a read-only Neon check found no leftover `auth_m2_*` schemas.
- Latest local checks before this update: `pnpm lint`, `pnpm exec tsc --noEmit`, and `pnpm test` passed (15 passed; 3 live DB tests skipped in the default suite). The 12 standard production desktop/mobile browser checks passed in the previous run; the 3 live browser flows are still failing/unverified.
- **Resume next:** read the latest auth flow E2E error details and inspect why the Next `webServer` action remains pending while service integration passes. Then rerun `/tmp/krishi-m2-auth-integration.cjs` (with network permission) to verify Farmer signup/signout/signin, Officer pending signup, and Admin code signup/login. If `/tmp` no longer contains the harness, reconstruct it from its role described here: create a uniquely named temp schema as the migration owner, apply the existing base schema shape plus both auth migrations, grant schema usage to `app_runtime`, run the opt-in Vitest and Playwright suites with `DATABASE_IP_OVERRIDE` set to a resolved IPv4, and always drop the schema in `finally`. Keep M2 open until live browser flows and server-side acceptance criteria pass; only then begin M3.

### 2026-11-24 — M7 verification (in progress)

- Reviewed the M7 working tree: migration `20261124100000_consultations_and_officer_workspace` and the RLS policies (the helper it calls is granted to `app_runtime`). Migration is already applied to Neon (`migrate status` up to date; `expert_profiles`/`consultations` exist; the demo seed loaded 3 experts).
- Verification: `tsc --noEmit`, `pnpm lint`, and `pnpm test` (31 passed, 3 live skipped) pass. Standard `pnpm test:e2e` passes 14 with 16 live cases skipped.
- Live farmer acceptance (`e2e/consult.integration.spec.ts`, `RUN_AUTH_DB_INTEGRATION=1`, resolved `DATABASE_IP_OVERRIDE`): passes on desktop and mobile when run with `--workers=1`. It covers expert listing, filters, chat send, call booking, history, and cancellation.
- A parallel run failed once: both projects booked the same first slot, and the partial unique index correctly rejected the second booking ("That time was just taken"). The spec should either pick a slot per worker or run serially. Not yet changed.
- Officer data visibility checked as `app_runtime` with the expert's user context in a rolled-back transaction: the expert sees their own consultation rows.
- **Still open for M7:** officer Home, Schedule, and Messages in the browser, and the farmer–officer thread reply path. The demo officer account exists in `.env.local`, but the M7 demo dataset task above must be done first. M7 stays In Progress until these pass.
- Website logo: replaced the default favicon with the CC0 rice icon from openfarmcc/open-crop-icons (`public/krishi-bondhu-logo.svg`; `src/app/favicon.ico` rebuilt from its 64px PNG). The in-app brand marks still use Lucide icons.

### 2026-11-24 — M7 completed

- Officer browser acceptance (`e2e/officer.integration.spec.ts`, `RUN_AUTH_DB_INTEGRATION=1`, resolved `DATABASE_IP_OVERRIDE`, `--workers=1`) passed 8/8 on desktop and mobile: officer navigation without Consult or Community, Home counts and rating placeholder, 7-day Schedule with empty days and the demo booking, Messages reply shown in the thread, and the Issue Alert dialog.
- The first officer run failed for every test at sign-in because the per-phone sign-in limit (10 per 15 minutes) was used up by per-test sign-ins. The spec now runs as a serial describe that signs in once per project and shares that session; the limit was not cleared or bypassed.
- Earlier farmer acceptance (`e2e/consult.integration.spec.ts`) covers booking, cancellation, chat send, and history on both projects. The parallel booking collision is fixed: each project starts at its own slot offset and tries every available slot. The consult spec passed three parallel runs (desktop and mobile).
- Verification: `eslint` and `tsc --noEmit` pass on the changed spec.
- Recorded gaps: officer-initiated cancellation, officer ratings, and alert submission (M8) are not built, as recorded in the M7 decisions.
- M8 is next; no M8 work has been started.

### 2026-11-27 — M8 completed (stage 4 verified)

- Stage 4 code was already in the working tree (migration `20261127100000_admin_report_review`, `src/server/admin-reports.ts`, the admin Reports section, and EN/BN strings). It was verified, not rewritten.
- Verification: `tsc --noEmit`, `pnpm lint`, and `pnpm test` (31 passed, 3 live skipped) pass. Migration status reports the schema up to date on Neon. Rolled-back RLS probe as `app_runtime` passed for farmer and no-context callers; direct table access is denied.
- Live acceptance: `e2e/community.integration.spec.ts` created a real open report (2 of 2 passed), then `e2e/admin.integration.spec.ts` passed 10 of 10 on desktop and mobile, including Check and Done. Audit: 7 RESOLVE rows, 7 reports DONE, none OPEN.
- Config finding: `.env.local` has two `DATABASE_URL` lines and the later one (local `krishi_bondhu`) takes effect, so the first probe and the first live attempts ran against the wrong database. Fixed for the runs only by passing the Neon `app_runtime` URL explicitly. The file itself was not changed; the duplicate should be removed by the owner.
- M8 is complete. M9 (end-to-end integration and release readiness) is next; no M9 work has been started.

### 2026-11-28 — M9 completed

- Connected officer/admin alerts to Farmer Home via migration `20261128100000_farmer_active_alerts` (`farmer_active_alerts()`), `listFarmerActiveAlerts`, `loadFarmerAlertsAction`, and the `farmer-alerts` card in `src/components/farmer/farmer-home.tsx`, with EN/BN translations.
- Verified EN/BN translation key parity (355 keys each, 0 missing) and all 20 Prisma migrations deployed to Neon (`prisma migrate status` up to date).
- Verified `tsc --noEmit`, `pnpm lint`, `pnpm test` (31 passed, 3 live-DB skipped), and `pnpm test:e2e` (production build + 14/14 desktop & mobile checks for health, HTTPS redirect, security headers, EN/BN login, and production restrictions).
- Verified live E2E suites against Neon (`app_runtime` with `DATABASE_IP_OVERRIDE`): `alerts.integration.spec.ts` (4/4), `auth-flow.integration.spec.ts` + `farmer-records.integration.spec.ts` (4/4), and after refreshing `prisma/seed/demo-accounts.sql`, `admin.integration.spec.ts` + `officer.integration.spec.ts` (9/9).
- All milestones (M0–M9) are now complete.

### 2026-11-29 — Post-M9 task in progress: officer signup documents (not a milestone)

- **Task:** an Officer attaches an official document (PDF, JPEG, PNG, or WebP, 5 MB maximum) at signup. The file is stored as bytes in `officer_documents`, one row per Officer, written in the same transaction as the account.
- **Working tree (uncommitted):** migration `20261129100000_officer_documents`; `src/server/auth/officer-document.ts` (signature-based MIME detection, safe file names) with its unit test; `registerAccount` in `src/server/auth/service.ts` writes the document; auth screen and actions and the integration test are modified.
- **Done this session:** the migration's SELECT policy called `app_current_admin_id()`, which `app_runtime` cannot execute, so Officer signup would have failed. The policy now allows only the owner to read; the migration comments explain why. `tsc --noEmit`, `pnpm lint`, and `pnpm test` pass (38 passed, 3 live-DB skipped).
- **Admin read path (2026-11-29):** `admin_officer_document(target_id uuid)` in the same migration is `SECURITY DEFINER` with `search_path = public`. It returns one Officer's file only when `app_current_admin_id()` is set and the target is an OFFICER. EXECUTE is granted to `app_runtime` only; no SELECT on the table is widened. `getOfficerDocument` in `src/server/officer-verification.ts` and `loadOfficerDocumentAction` call it. The verification panel has a "View document" button that opens a Blob URL in a new tab.
- **Deployed (2026-11-29):** `prisma migrate deploy` with the owner URL applied `20261129100000_officer_documents` to Neon. `migrate status` reports 21 migrations, schema up to date.
- **Live verification (2026-11-29):** `src/server/auth/auth-service.integration.test.ts` passes 4 of 4 with `RUN_AUTH_DB_INTEGRATION=1` as `app_runtime`. The new case signs up an Officer with a PDF, confirms an Admin reads it back through `getOfficerDocument`, and confirms a Farmer gets null. Rolled-back probe as `app_runtime`: an insert without signup context is refused by RLS (42501); visible rows are 0 with no context. The non-admin denial of `admin_officer_document` is covered by the live test (a Farmer gets null through `getOfficerDocument`), not by the probe.
- **Remaining:**
  1. Browser check on desktop and mobile: Officer signup with a document, then the Admin "View document" flow and the Blob URL opening in a new tab.
  2. Decide whether to commit. The feature is outside M0–M9 and needs a recorded decision before it is marked complete.
- **Milestone status:** no milestone changes. M0–M9 stay complete. This work is outside the milestone list and needs a recorded decision before it is marked complete.

### 2026-11-29 — Officer signup documents completed and deployed (post-M9, not a milestone)

- **Decision:** ship the officer document feature as a post-M9 addition. It is not a new milestone, and no M0–M9 status changes.
- **Browser acceptance:** `e2e/officer-document.integration.spec.ts` passes 2 of 2 on desktop and mobile against Neon (`app_runtime`, production build). An Officer signs up with a PDF; an Admin finds them under Officers and opens the document. The spec's Officers nav lookup was fixed to use the visible navigation, the same as the other specs.
- **Verification:** `tsc --noEmit`, `pnpm lint`, and `pnpm test` (38 passed, 4 live skipped) pass. `prisma migrate status` reports 21 migrations, schema up to date.
- **Production deploy:** `vercel deploy --prod` built and aliased `https://krishi-bondhu-taupe.vercel.app`. `/api/v1/health` returns 200 and the HSTS and CSP headers are present. The live officer flow was not run on production, because it would create test accounts in the production database. Open item: production has `ENABLE_DEMO_AUTH_CODES` set. Its value is hidden, and the M2 decision says demo codes must be refused on Production, so it needs checking.

### 2026-11-30 — Farmer Home alert card: AI Help (post-M9, not a milestone)

- The alert card on Farmer Home shows only the title and description. The location and deadline line is removed.
- Each alert has an "AI Help" button on the right. It opens the AI assistant with the alert title, description, and an instruction (what to do to minimize loss, in the farmer's language). The message is sent automatically, once.
- The assistant accepts an auto prompt and fills the input before sending. The server prompt limit rose from 1000 to 2000 characters so a full alert fits.
- Verification: `tsc --noEmit`, eslint on changed files, JSON parse of both locale files, and `pnpm test` (38 passed, 4 live skipped) pass.
- **Browser acceptance (2026-11-30):** `e2e/alert-ai-help.integration.spec.ts` passes 2 of 2 on desktop and mobile against Neon (`app_runtime`, production build). The card shows no location/deadline line, AI Help opens the assistant, the instruction is sent once, and a reply arrives. The first run failed because the reply wait matched the user's own bubble; the spec now waits for the "Thinking…" indicator to clear. The spec does not show whether Groq or the fallback produced the reply.

### 2026-11-29 — Post-M9 task completed: demo alerts (not a milestone)

- Added the demo alert block to `prisma/seed/demo-accounts.sql`: three timed-out alerts (ACTIVE, `endsAt` in the past) and one active alert (issued by the Admin, `endsAt` seven days ahead), with SUBMIT, CONFIRM and ISSUE audit rows. The farmer location is set only when none is saved.
- Ran the seed against the owner connection with phone numbers passed as psql variables. Verified the rows by query (see the task entry above). No M0–M9 status changed.

### 2026-12-12 — Post-M9 task completed: color pass on every widget (not a milestone)

- **Tokens (`src/app/globals.css`):** light background slightly deeper so cards stand out; white form fields; stronger field borders; new soft-surface, `warning-strong`, `money`, `land`, `brand-panel`, `field`, and `placeholder` tokens for both themes. README "Color palette" describes them.
- **Widgets:** each Farmer Home card has its own color (alerts amber, weather blue, cashflow teal, land olive, tasks and crops green). Status badges now differ by meaning: waiting amber, active/verified/completed green, booked blue, cancelled/banned red. Admin Home highlights pending officers and open reports only when the count is above zero. Upcoming crop stages are visible. The sign-in brand panel is deep green in dark mode instead of bright green. Primary and destructive button hover states keep readable text.
- **Scope:** color only, plus a 32px tinted tile behind the Farmer Home card icons. No copy, behavior, server code, or data changed.
- **Contrast:** an automated check of every captured screen went from 63 distinct findings to 2, both on the community photo picker, which has no visible border by design. All 72 checked token pairs meet 4.5:1 for text and 3:1 for field borders and focus rings.
- **Verification:** 136 screenshots across sign-in, Farmer, Officer, and Admin screens and dialogs (light and dark, desktop and mobile), plus Bangla screens. `tsc --noEmit`, `pnpm lint`, `pnpm test` (38 passed, 4 live skipped), and the standard `pnpm test:e2e` (14 passed, 46 skipped) pass. The signed-in specs ran against a temporary local database as a login with the `app_runtime` grants: mobile 23 of 23 in one run; on desktop every spec passed, but across several runs, because the first runs used a superuser connection, the wrong demo codes, and an already banned test farmer. The temporary database and login were removed. Neon was not used.
- **Limits:** weather values were mocked because no weather key is configured locally, and Krishi AI used its built-in fallback. Loading placeholders and section-level load errors were not captured on screen; their colors use the checked tokens.
- **Production deploy (2026-12-12):** `vercel deploy --prod` from the working tree built `krishi-bondhu-fw53v2lpv`, aliased to `https://krishi-bondhu-taupe.vercel.app`. The previous production deployment is `krishi-bondhu-qzea56i5m` (rollback target). Signed-in screens were not opened on production, to avoid writing to its database.
- **Feature colors (2026-12-12, follow-up):** the first pass was too subtle, so each workspace section now has its own hue (see README, Color palette): the nav icon tiles, active nav item, a soft wash at the top of the page, and the section's buttons, chips, tints and focus rings. The top bar keeps the brand green. Changed `src/app/globals.css` and `src/components/workspace/workspace-shell.tsx` only. Checked: all feature color pairs pass WCAG AA (lowest 4.75:1); screenshots of every role in both themes on desktop and mobile; `tsc`, lint, unit tests (38 passed, 4 skipped), standard e2e (14 passed, 46 skipped) and signed-in e2e against a temporary local DB (mobile 23/23 once a reported post was seeded; the admin reports spec also passes on desktop).
- **Cards that stand out (2026-12-12, second follow-up):** the user pointed out that the cards still blended into the page, so the features were hard to spot. Changes: a darker page background in both themes, a visible card border and drop shadow everywhere, and a new shared `FeatureCard` / `StatTile` (`src/components/feature-card.tsx`, replacing `farmer/farmer-card.tsx`). Every feature card has a colored header band, a solid icon tile and a colored border. A new `task` (indigo) tone gives Tasks its own color. Officer Home stats and Today's roadmap, and Admin Home metrics and Recent activity, use the same frame. Checked: all tone pairs ≥ 5.2:1 in both themes; screenshots of every role in both themes on desktop and mobile; `tsc`, lint, unit tests (38 passed, 4 skipped); standard e2e (14 passed, 46 skipped); signed-in e2e against a temporary local DB, 23/23 on both mobile and desktop.
- **Mobile Home redesign canvas (2026-12-13):** the target device is mobile, and the mobile and desktop designs will differ. Added `/[locale]/new-home` (`src/app/[locale]/new-home/page.tsx`): a deliberately blank screen with no top or bottom app bar, only a Back button at the top left that returns to the current Home. The new app bars and Home layout will be designed there. Signed-out visitors are redirected to sign-in. The current Home's welcome card has a **Try the new design** button (all roles) that opens it.
- **Mobile bottom app bar and Krishi AI FAB (2026-12-13):** `/[locale]/new-home` now renders `MobileShell` (`src/components/mobile/mobile-shell.tsx`). Bottom app bar, in the user's order, label above icon name: Home `house`, Suggestions `zap`, Community `user-group`, Consult `stethoscope`, You `user-round`. Bangla labels (user's wording) live in the separate `mobileNav` messages so the current workspace keeps its wording: হোম, টিপস, পরিবার, পরামর্শ, তুমি. A `sparkles` FAB above the bar opens the Krishi AI window (কৃষি এআই). All windows are still blank. Tested locally at 360px in English and Bangla, light and dark.
- **Mobile top app bar (2026-12-13):** on `/[locale]/new-home`, the top app bar shows the window title (left), then the weather: temperature (large, bold) over the district it was fetched for (small, dimmed; Dhaka when no location is set), a condition icon chosen from the WeatherAPI condition code and day/night (`src/components/weather.ts`, which also now holds the shared `useWeather` hook), and a notification bell at the far right (not wired yet). The Back button moved to the screen centre. `FarmerWeather` gained `conditionCode` and `isDay`. `WEATHER_API_KEY` was added to Vercel production as a Secret (value from `.env.local`, validated against WeatherAPI first), so live weather now works in production.
- **Alert severity (2026-12-13):** migration `20261213100000_alert_severity` adds `farm_alerts.severity` (`MEDIUM` default, or `FATAL`; CHECK constraint), new 6-argument `officer_submit_alert` and `admin_issue_alert`, and recreates `farmer_active_alerts` (fatal first) and `admin_list_alerts` with a `severity` column. It is additive: the 5-argument functions remain, so the previous build kept working (verified locally by running the old code's alert specs against the migrated database). Officers and admins pick Medium/Fatal in the alert forms (`src/components/alert-severity.tsx`); the admin list shows a severity tag; the mobile Home alert card (`src/components/mobile/alert-card.tsx`) is dark amber (#ff8000 border) for Medium and dark red for Fatal, with no "Alerts" heading, the icon and title on one row, and the original green AI Help button under the description. A menu button sits left of the window title. Applied to Neon with `prisma migrate deploy` (unpooled owner URL) before pushing; `migrate status` reports the schema up to date (22 migrations). Checks: `tsc`, lint, unit tests (38 passed, 4 skipped), standard e2e (14 passed), signed-in e2e 22/23 on mobile and desktop. The failing spec, `consult.integration` (cancel after booking), fails the same way on the unchanged code; not investigated yet.
- **Alert card light theme (2026-12-13):** the dark amber/red alert cards are now dark-theme only. In light theme, Medium uses the original Home alert colors (soft amber field, amber border), more saturated so it stands out, and Fatal uses a matching soft red with a red border. Text contrast is at least 6:1 in both.
- **Demo active alert in Bangla (2026-12-13):** the seeded active alert (`00000000-0000-4000-8000-00000000f004` in `prisma/seed/demo-accounts.sql`) is now written in Bangla: "ভারী বৃষ্টির সম্ভাবনা: ইউরিয়া উপরি-প্রয়োগ পিছিয়ে দিন". The three timed-out demo alerts stay in English. Re-running the seed updates the row (`ON CONFLICT ... DO UPDATE`). The production row was updated in place on Neon (title and body only, by id); it stays ACTIVE and Medium.
- **Navigation drawer and All Alerts (2026-12-13):** on `/[locale]/new-home`, the menu button opens a left navigation drawer: a brand banner (a mini version of the desktop sign-in panel, with the app name and version from `package.json`), then **All Alerts / সব সতর্কতা**. That opens a window with the same app bars, titled All Alerts, with two sections: **Active Now / এখন চলছে** and **Has finished / শেষ হয়ে গেছে**. Both use the Home alert card; finished alerts have no AI Help button. Data comes from the new SQL function `farmer_alert_history()` (migration `20261213120000_farmer_alert_history`): active and finished alerts for the farmer's area, finished meaning marked done or past the end time; pending alerts stay hidden. Officers and admins see empty sections.
- **Alerts in Bangla (2026-12-13):** every alert on production (15: 4 demo, 11 leftover E2E test alerts) is now in Bangla. The first and third timed-out demo alerts (stem borer, irrigation shortage) are now Fatal, reworded to state the danger ("জরুরি: ..."). `prisma/seed/demo-accounts.sql` matches. Neon: migration applied (`migrate status` up to date, after one transient connection error and a retry); rows updated by id or by the E2E title pattern.
- **Mobile tasks widget and fixes (2026-12-13):** the new Home (`/[locale]/new-home`) has a redesigned tasks widget for farmers (`src/components/mobile/task-widget.tsx`): an indigo card with this week's completed/total and a progress ring (week = Saturday to Friday, by due date), then every unfinished task with its time remaining in the largest whole unit and a "Mark as done" button, plus a "New task" button. Loading states on the new screens use widget-shaped skeletons (`src/components/ui/skeleton.tsx`) instead of "Loading..." text. The alert AI Help button is now secondary; the last tab is "Me / আমি"; the drawer item and window title are "Alerts / সতর্কতা"; the All Alerts section counts are round badges.
- **Tasks in Bangla and widget button colours (2026-12-13):** every task on production is now in Bangla (19 of 20 rows; "xyz" has nothing to translate), and the demo seed matches. Rule for buttons inside a coloured widget: primary = solid fill in the widget's colour, secondary = a slightly more saturated tint of it, outline = border in it (app green only when the widget has no colour). Alert AI Help is now a primary button in the alert's red or amber. The tasks widget has a more saturated indigo card in light mode, a barely tinted dark card in dark mode, and a solid indigo border. "Left to do" is larger than the task titles. "Mark as done" is an indigo outline button and "New task" an indigo secondary button. The new Home's window title is "Krishi Bondhu / কৃষি বন্ধু".
- **Tasks widget refinements (2026-12-13):** back to indigo (now with no border and a slightly lighter background in both themes). The Bangla deadline text reads "আর {X} {unit} বাকি", using the largest whole unit. A task due today counts down hours, then minutes, until midnight (English: "8 hours remaining"). Demo task titles use the verbal-noun form ("করা", "দেখা", "দেওয়া", "কেনা"). This is applied to the 19 Bangla tasks on production and to the seed.
- **Tasks window (2026-12-13):** on the new Home, the tasks widget has a shadow and shows the top 3 unfinished tasks, least time left first (overdue first), then undated tasks newest first. It has a "See all / সবগুলো দেখুন" button. With nothing left, it shows only "No task is added" and an "Add Task" button. The new **Tasks / কাজসমূহ** window opens from that button and from the drawer (list-checks icon; farmers only). It has four sections: Time remaining, Timed out but unfinished, Others, and Completed (no buttons). Hold a task to select it; Select all, Edit and Delete then replace the weather in the top bar. Edit reuses the task form (Edit task / Save changes); Delete asks for confirmation. The ordering is in `src/components/mobile/task-order.ts` (unit tested). Migration `20261213140000_farm_task_edit_delete` lets farmers update a task's title and due date and delete their own tasks (RLS); it is applied to Neon.
- **Tasks window in brand colours (2026-12-13):** the Tasks window's cards, rows, selection marks and Mark as done buttons use the app's brand green. The Home tasks widget keeps its indigo (`TaskRow` `tone`). The count badges are removed from the Alerts and Tasks section titles.
- **Demo cashflow data (2026-12-13):** new idempotent seed `prisma/seed/demo-cashflow.sql` gives Farmer Demo 48 costs and 30 incomes in Bangla, spread over this week, this month, the past year and two years before (dates relative to the run day). It finds the farmer through seeded cost record d030, so run `demo-accounts.sql` first. The 5 original demo costs and incomes are translated to Bangla in `demo-accounts.sql`. Both are applied to production (Neon).

### Krishi AI live provider (2026-12-13)
- Cause of "AI only answers the sample questions": `AI_API_KEY` was never set on Vercel, so production always used the offline keyword engine, which only knows the five sample topics and otherwise repeats the welcome text. Locally the free Groq tier (8,000 tokens/min) returned 429 after one or two answers, which also fell back to the canned welcome.
- `AI_API_KEY` added to Vercel Production.
- `ai-provider.ts`: on 429 the request is retried once when `retry-after` is at most 15s; if the configured provider still fails (rate limit, error, timeout) the farmer gets an honest "busy, ask again in a minute" reply in their language instead of an unrelated canned topic. The offline engine is kept only for when no key is configured. `<think>` blocks are stripped from replies.
- Live check (Groq `qwen/qwen3.8-27b`): English, Bangla and Banglish questions all answered when the rate budget allowed; Banglish is understood and answered in Bangla script. Known limit: the free tier serves about two answers a minute across all users; answers have occasional Bangla spelling and dosage errors.

### Mobile cashflow widget (2026-12-13)
- New `CashflowWidget` on the mobile Home (farmers only, under the tasks widget), in a new cyan `--cash` colour shaded like the tasks card.
- Top left: Income (total) / মোট আয় and Cost (total) / মোট ব্যয় with all-time amounts. Top right: last month's net as a percentage of last month's cost, with a green up arrow for profit or a red down arrow for loss, and the caption "Net profit/loss in past month" / "লাভ হয়েছে / ক্ষতি হয়েছে আগের মাসে" (only the word that applies).
- Below: "Top incomes in previous month" / "সবচেয়ে বেশি আয় হয়েছে" with the three largest incomes of the previous calendar month, amounts in green.
- `cashflow-summary.ts` holds the month bounds, percentage and top-income logic, with unit tests. Skeleton while loading; a short note when last month had no cost or no income.
- Follow-up: the percentage group is centred vertically against the totals; a long-tailed arrow with a small filled head sits centred on the figure, with a smaller `%` under it; the caption is limited to the figure's width and wraps right-aligned. Light card tint moved toward blue (hue 226) so the green profit figure stands out; dark-mode green is more saturated.

### Finance window, list-window search and FABs (2026-12-14)
- Cashflow widget: the arrow (75% of the digit height, centred on the digits) sits beside a smaller `%` that hugs the figure; the caption sits closer; English caption "Profit/Loss in past month"; Bangla list title "সবচেয়ে বেশি ইনকাম হয়েছে"; a cyan secondary "See more" / "আরও দেখুন" button opens Finance.
- New Finance / খরচপাতি window (drawer, wallet icon, farmers only): every income and cost newest first, grouped by month, brand green; hold to select, then Select all / Edit / Delete in the top bar. The add FAB unfolds into Income / ইনকাম and Cost / খরচ actions with labels on the left.
- Tasks and Finance windows show Search in the top bar in place of the weather (swapped for the selection actions while selecting), and their own add FAB in place of Krishi AI. Search matches titles (and category/note for records), case-insensitive.
- Shared `SelectableRow` (hold-to-select) and `WindowToolbar` used by both windows.
- Migration `20261214090000_cash_record_delete`: DELETE grant and owner-only RLS delete policies on cost_records and income_records; `deleteCashRecordsAction`.
- Finance window, second pass: range chips All / This Year / This Month / This Week (সবগুলো / এই বছর / এই মাস / এই সপ্তাহ; default All; Saturday-to-Friday week) filter the list, which is now one list styled like the Home cashflow list (title, coloured amount). Under the chips, a "Krishi AI suggestions" card (alert-card look in brand green, 1px border) gives a Groq summary of the range with ways to raise income, cut cost and better alternatives; it regenerates on chip change or after a save/delete, shows a skeleton while loading, a retry when the AI is unavailable, and is hidden when the range is empty.
- `server/farmer/finance-insight.ts` builds an anonymous context (location to upazila, date and season, weather, farm size, crops, an empty livestock slot for later, the range's totals by category and largest records) with no name, phone, ids, plot labels, task titles or notes (unit-tested), and caches answers for 30 minutes per identical context. `completeChat` in `ai-provider.ts` is the shared Groq call with one short rate-limit retry. `lib/finance-range.ts` holds the range bounds used by both client and server.
- Colour pass: dark-mode backgrounds of the Home tasks and cashflow widgets, the Tasks and Finance window lists and the Finance AI card are a step brighter; the light-mode Tasks and Finance list cards are less saturated.
- Crop tracker deck on mobile Home (farmers, above the tasks widget): one 3:2 slide per crop in the field, the stage picture on the right under a black left-to-right fade, `#rank`, a dimmed comment, the crop name, and a bar showing only the stretch between the last and next milestone (faded stubs either side, primary knob at today) with `days passed/total`. Same look in light and dark. Turns every 6 s, holds on touch/hover/focus, swipe and arrow keys, no autoplay with reduced motion.
- `lib/crop-deck.ts`: milestones sowing, growing, flowering, harvest (the four equal stages of `currentCropStage`) plus harvested at the last day; a crop stays on the deck for 7 days after harvest. Rank = days to the nearest milestone either way, upcoming first on a tie.
- Migration `20261214160000_crop_stage_tasks`: `crop_plans."notifiedMilestone"`. When a crop reaches a milestone (today or yesterday) the deck or task list load claims it with a conditional update and adds a one-day task due today, once; editing a crop plan resets it.
- Stage pictures in `src/app/images/<stage>/<n>.jpg`, all 1200x800; `sowing/1` is an original drawing replacing a watermarked stock image.
- Demo crop plans (2026-12-14): idempotent seed `prisma/seed/demo-crops.sql` gives Farmer Demo 9 more Bangla winter crops at different stages (dates relative to the run day), translates the two `demo-accounts.sql` plans, and resets the stage-task markers. Applied to production (Neon) with the migration.
- Crop deck layout: shorter card sized by its content (slides share one grid cell), picture on the right 65% with solid black on the left fading to clear about 55% into the picture, three small lines between rank and comment, shadow behind the progress bar, and previous/next chevron buttons.
- Crop deck, second layout pass: card is 90% of a 3:2 picture tall (aspect 5:3), picture at 3:2 against the right edge with the black fading to clear about 55% into it, full-height rectangular previous/next strips at both ends, a more saturated green knob, and the crossed part of the bar in that green.
- Crop deck, third pass: card back to the 3:2 picture shape with the picture filling it; the left shade is near-black (rgb 22 22 22) easing out as 1 - t³ until 60% of the width, so it stays dark over the text and then fades.
- Crop deck, fourth pass: the shade starts at 90% (not 100%) at the left edge, lighter arrow strip tint, and the text block (comment, crop name, bar) sits at the bottom with the rank three small lines above it.
- Crop deck: comment and crop name moved 16px up, nearer the rank; rank and bar unchanged.
- Automatic crop stage tasks are always written in Bangla for now, whatever the app language; the deck and task loaders no longer send the locale. One English task already on production was retitled in Bangla.
- Crop tracker (2026-12-15): crop plans get a kind (`variety`) and a planting place (`plotId` → cultivated plot, checked to be the farmer's own); migration `20261215090000_crop_variety_plot` also lets farmers delete their own crop plans. The crop plan form has Kind and Planting place fields.
- Home crop deck: the kind sits where the comment was, the comment moves under the crop name, and the whole card opens the crop in the new window.
- New mobile window Crop tracker / চাষকৃত ফসলের অবস্থা (drawer, farmers): search, hold-to-select with delete and edit, add FAB; an AI-card-styled question "জমি ও ফসলের স্বাস্থ্য কিভাবে ভালো রাখা যায়" whose arrow opens Krishi AI and asks it with the farm data; lists Currently ongoing / এখনো চলছে and Already harvested / ফলন হয়ে গিয়েছে with name (kind) and passed/total days (capped), and a chevron that unfolds planting date, planting place and the estimated milestone dates on a progress bar.
- Krishi AI context now lists every crop plan with kind, plot, start date and status (past seasons too), so it can judge crop rotation per plot. Krishi AI opens inside the mobile shell (no FAB there).
- Select all in list windows toggles: all, then none (still selecting), then all again.
- Finance AI card title: "Krishi AI's view" / "কৃষি এআই এর মতামত".
- `demo-crops.sql` now also renames the demo plots in Bangla, adds three plots, gives every demo crop a kind and place, and adds two past Aman seasons on the same plot.
- List windows: a tap in the window content outside every row ends selecting (app bars and dialogs do not). Demo potato crop renamed "আলু" (the plot name was in its crop name), in the seed and on production.
