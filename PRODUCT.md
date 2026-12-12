# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

**Primary: the smallholder farmer in Bangladesh, on their own phone.** Bangla-first, using a budget Android phone in or near the field, often on slow data, and possibly not comfortable with long text. They come to see what needs attention on the farm, record work and money, and get help with a problem.

Supporting roles:

- **Officer:** a government-recruited agricultural officer or qualified expert supporting farmers in a local area. Joins by submitting an official document and being verified. Handles appointments, farmer messages and local alerts.
- **Administrator:** verifies officers, confirms or issues alerts, moderates accounts and community posts, and watches platform activity.

## Product Purpose

Krishi Bondhu supports farmers' development and sustainable agriculture: it guides farmers toward more efficient practices and connects them with each other and with verified experts.

**Success right now is winning the hackathon demo:** judges should see a convincing end-to-end story across the farmer, officer and admin roles. Demo accounts and demo data are acceptable as long as they are labelled in the project docs.

## Positioning

An all-in-one farm companion: records, cashflow, advice, community and experts in one place. No single feature is the headline. The value is that the parts connect:

- An alert opens Krishi AI with the alert already in context.
- An actionable suggestion becomes a prefilled task that the farmer confirms.
- A community post can be taken to Krishi AI.
- Krishi AI answers from a read-only copy of the farmer's own land, crops, tasks and location.
- An officer's alert reaches farmers only after admin confirmation.

## Operating Context

- **Farmer sections:** Home (alerts, weather, tasks, cashflow, cultivated land, crop monitoring), Suggestions, AI Assistant, Community, Consult.
- **Officer sections:** Home (counts, today's roadmap, Issue Alert), Schedule, Messages.
- **Admin sections:** Home, Farmers, Officers, Alerts, Reports.
- An active session opens the role's workspace; otherwise the login screen is shown. There is no public marketing page.
- Farmer screens are specified mobile-first with persistent top and bottom app bars; only the center view changes between sections. Desktop stays similar to mobile. Officer and admin need both sizes.
- Local context: Bangladesh phone numbers, amounts in BDT, land in decimals or acres, Asia/Dhaka time, and locations as Division → District → Upazila → Area.
- Specs live in `rules/`; decisions, status and known gaps live in `PROJECT_MILESTONES.md`. `context.md` describes an early, landing-page-only state and is out of date.

## Capabilities and Constraints

**Durable rules**

- Every interface string exists in both `messages/en.json` and `messages/bn.json`, with matching keys.
- The stack is fixed by `rules/technology_stack.txt`. shadcn/ui on Radix is the only component library, lucide-react the only icon set. No emoji in the UI and no map widgets.
- Both light and dark themes are supported, following the operating system on first visit.
- Fonts and assets are self-hosted.
- Krishi AI never changes farmer records. A task from a suggestion is saved only when the farmer confirms it.
- Community has no follow, friend, share or copy-link actions.
- Suggestions expire after 1, 7 or 30 days; AI conversations after 7 days.
- Account location requires an Area unless the Upazila has none. As a filter, every level is optional.

**Known limits**

- Consultation fees are displayed, but no payment is collected.
- Officer ratings have no submission flow, so the card reads "No ratings yet".
- Profile photo upload is unavailable; initials are used instead.
- Password-reset messages are not delivered.
- Chat is not realtime; threads refresh on open and after sending.
- "Active now" means a free slot in the next 24 hours, not live presence.
- Krishi AI falls back to a built-in advice engine when the external provider fails.
- Weather needs a working provider; otherwise the card says it is unavailable.

**Undecided**

- What changes for a real launch after the hackathon.

## Brand Commitments

- **Name:** Krishi Bondhu / কৃষি বন্ধু. The assistant is Krishi AI. "X" in older docs is a placeholder for the product name.
- **Logo:** `public/krishi-bondhu-logo.svg`
- **Brand color:** green, required by `rules/technology_stack.txt`.
- **Voice:** clear, natural Bangla that farmers find comfortable. Avoid highly formal or overly literal translation.

## Evidence on Hand

- **Location data:** 8 divisions, 64 districts, 576 upazilas and 4,540 areas, loaded by migration.
- **Demo data:** `prisma/seed/demo-accounts.sql` (farm records, posts, consultations, chat, alerts) and `prisma/seed/expert-demo.sql` (experts). These are demo records, not real people or results.
- **Deployment:** https://krishi-bondhu-taupe.vercel.app, as recorded in `PROJECT_MILESTONES.md`.

No testimonials, user counts, impact figures, partner or government endorsements, or press were found in the repository. Do not invent them or imply official backing.

## Product Principles

1. **The farmer comes first.** When roles compete for attention, favor the smallholder on a budget phone.
2. **Connect the parts.** Each section should lead naturally to the next useful action elsewhere in the product.
3. **Keep the farmer in control.** AI advises; the farmer confirms before anything is saved.
4. **Be honest about gaps.** Show missing weather, ratings or data as missing, never as invented values.
5. **Demo the whole story.** Prioritize work that makes the farmer, officer and admin journey complete and convincing.

## Accessibility & Inclusion

- WCAG AA text contrast (4.5:1) in both themes, as targeted in `README.md`. Muted text, borders, charts, badges and focus rings still need measured checks.
- Semantic HTML, keyboard access, visible focus, accessible labels and reduced-motion support.
- Layouts must be checked with real Bangla text, not only English.
- Keep text short and plain for farmers who may not be comfortable reading long passages.
- Basic reading and navigation must work on slow connections without large client bundles.
- Location must work without device permission, through manual entry.
