# Fort Lox delivery & pickup powered by Lugg

Customers pay **Fort Lox**. Our server books a **Lugg** crew in real time through Lugg's API,
and Lugg bills Fort Lox's partner account. Lugg sends nothing to the customer
(`customer_notifications_enabled: false`); Fort Lox sends its own email, push and (later) SMS.

Status: built on branch `lugg-integration` as a **local demo**. Not deployed. The database
migration is written but **not applied**.

## New box orders on the web

On `/orders`, Pick Up keeps the existing facility appointment. Delivery uses the
customer's address and selected box sizes to quote a trip from the warehouse.
Enable `NEXT_PUBLIC_FORTLOX_DELIVERY_ENABLED` and `FORTLOX_DELIVERY_ENABLED`
with the Supabase-backed Lugg integration. Use the Lugg sandbox and Stripe test
mode for local checks. The file-based demo does not process subscriptions.

The Order Summary includes the one-time fee before Checkout. New subscriptions
pay it on their first Stripe invoice. Existing customers pay it with the upgrade
proration and deposit, using the product behind `STRIPE_PRICE_DELIVERY_FEE_ONE_OFF`.
The active delivery add-on covers the trip.

After payment, the server creates the boxes and books one crew for those boxes.
The Stripe `checkout.session.completed` webhook and authenticated dashboard return
share the same fulfillment code. Keep the webhook enabled so fulfillment can finish
even if the customer closes the tab. The resulting order has type `New Box`, and
completion moves the boxes to `With Customer`. A confirmed booking rejection triggers
a delivery-only refund when a card payment is available. Staff must arrange the
remaining fulfillment and review uncertain bookings or refunds involving credits.

## Account returns

Apply `supabase/migrations/202612130001_lugg_box_return.sql` after the base Lugg
migration before enabling crew pickup for returns. On `/account`, stored boxes
need a receive appointment. The customer can choose delivery or facility pickup.
The return includes all selected boxes at home and in storage. Its Eastern date
must be strictly later than receipt, even with facility drop-off. When no pickup
windows fit before the deadline, the wizard switches to Drop Off.

The server checks signed windows and the subscription deadline. One Stripe
Checkout authorizes the combined trip fees. The return page and Stripe webhook
use the first trip ID to coordinate booking. The server captures the payment
after Lugg accepts all requested trips, then saves the return and updates the
subscription. The active delivery add-on skips payment. Each trip has its own
tracking and cancellation policy. Check Logistics for bookings flagged for
review if a partner, payment or subscription update fails.

## How a standalone trip works

1. **Quote** (`POST /api/lugg/quote`): the customer picks pickup ("Send to storage") or delivery
   ("Bring boxes back"), boxes and address. We call Lugg `POST /quotes/batch` with the box
   dimensions/weights, so Lugg recommends the vehicle, then `POST /schedule` for arrival windows.
   We only offer windows **inside working hours** (default Mon–Fri 9:00–17:00 Eastern) and at
   least 2 hours ahead. Price = **top of Lugg's estimate + 20%**, rounded up to a dollar, **$25
   minimum**. Customers with the active monthly delivery add-on pay $0. The quote is returned
   as an HMAC-signed token, so the browser cannot change the price, vehicle or window.
2. **Start** (`POST /api/lugg/trips`): creates a `lugg_trips` row and a Stripe Checkout with
   `capture_method: manual`, which **authorizes (holds) the card without charging it**.
   Add-on customers skip checkout.
3. **Finalize**, which is idempotent and runs from three places: the Stripe webhook
   (`checkout.session.completed` with `metadata.type = lugg_trip`), the customer's return to
   the site or app, or the add-on path. Steps:
   - verify the hold matches the trip;
   - atomically claim the trip, so only one process books it;
   - **book Lugg** with the quote and window;
   - **create the order** (status `Scheduled`, `fulfillment_provider = 'lugg'`) so it shows on
     the existing calendar and dashboards;
   - **capture** the payment, then send the "booked" notice.

   If Lugg refuses (a 4xx such as window taken or outside area), the **hold is released** and the
   customer is told they were not charged. A network error, timeout, 429 or Lugg 5xx means the
   booking may or may not exist, so the hold stays in place and staff are flagged instead.
   Each step's result (Lugg booking id, order id) is saved as soon as it exists. If cleanup
   (cancelling the Lugg job) fails, the trip is flagged for staff.
4. **Updates**: Lugg webhooks (`POST /api/lugg/webhook`, Svix-signed) or polling
   (`GET /api/lugg/trips/{id}?sync=1`) feed `applyBooking`:
   - crew driving: the order moves to `In Transit`, with notices for crew assigned and on the way;
   - `booking.completed`: the order is auto-completed using **Lugg's proof photos** instead of
     the staff photo/signature check, boxes move to `In Storage` or `With Customer`, and the
     order is **flagged for staff review** (a final fare above the customer price is called out);
   - `booking.cancelled` by Lugg: flagged for staff, and the customer is told we'll reschedule.

   Out-of-order webhooks are ignored using a monotonic progress number, enforced in the database
   write itself. Updates that arrive mid-booking are caught up right after booking, and each
   customer notice is claimed atomically so it is sent once.
6. **Reconcile** (`GET /api/cron/lugg-reconcile`, `CRON_SECRET`, every ~5 minutes): finishes
   paid checkouts nobody returned from, expires abandoned ones (freeing the boxes), flags trips
   stuck mid-booking for more than 10 minutes, and polls Lugg for booked trips in case a
   webhook was missed. A customer who backs out of checkout triggers the same expiry at once.
5. **Cancel** (customer or staff, via the existing cancel button or `POST /api/lugg/trips/{id}`
   with `{action:'cancel'}`): allowed until the crew is on the way.
   - It cancels the Lugg booking.
   - Refunds are full if cancelled at least `LUGG_FREE_CANCEL_HOURS` (default 24) before the
     window. Inside that cutoff the charge is kept. Staff cancellations always refund.
   - The legacy $25 cancellation-fee path is bypassed for Lugg orders.

The Lugg tracking link (`share_url`) is never stored in API responses or shown. Lugg's crew may
still call or text the customer from a masked number on the day; the "crew assigned" notice says so.

## Code map

| Path | What |
| --- | --- |
| `utils/lugg/config.ts` | Settings and feature flags; demo-mode guard |
| `utils/lugg/client.ts` | Lugg API client (token cache, 401 refresh, typed errors, customer-safe messages) |
| `utils/lugg/service.ts` | Quote, start, finalize, applyBooking, sync, cancel |
| `utils/lugg/pricing.ts`, `schedule.ts`, `trip.ts`, `bookingState.ts` | Pure business rules |
| `utils/lugg/quoteToken.ts`, `webhookSignature.ts` | HMAC quote tokens; Svix signature check (no new dependency) |
| `utils/lugg/payments.ts` | Stripe hold / capture / release / refund |
| `utils/lugg/notifier.ts`, `notices.ts` | Fort Lox email + push + SMS stub (`SmsSender` interface; no provider chosen) |
| `utils/lugg/store.ts`, `supabaseStore.ts`, `demoStore.ts` | Data layer: Supabase (production) or JSON file (local demo) |
| `utils/lugg/runtime.ts` | Wires production or demo for API routes; auth |
| `app/api/lugg/*` | quote, trips, trips/[id], webhook, demo |
| `components/lugg/*` | Planner, live status, staff panel (web) |
| `app/lugg-demo`, `app/lugg-demo/admin` | Local demo pages (404 unless demo mode) |
| `supabase/migrations/202612070001_lugg_integration.sql` | **Not applied.** `lugg_trips`, `lugg_webhook_events`, order columns |
| `scripts/lugg-replay-webhook.mjs` | Sign and replay a sandbox booking as a webhook to localhost |
| `scripts/lugg-webhooks.mjs` | List or register Lugg webhook endpoints |
| `app/api/cron/lugg-reconcile` | Reconcile job (see step 6) |
| `tests/lugg.test.cjs` | 53 tests |

Existing code touched, all inert while the flag is off:
- `completeOrder.ts`: adds the partner-proof option.
- `missedAppointments.ts`: never auto-cancels Lugg trips.
- `editOrder.ts`: blocks editing Lugg trips, and blocks switching to Fort Lox while delivery is on.
- `app/api/request/route.ts`: Fort Lox requests go through `/api/lugg` while delivery is on.
- `cancel-delivery-request`: cancels Lugg trips through the service, and never falls back to the legacy fee path.
- `cancel-order`: refuses Lugg orders (409).
- `webhook` (Stripe): handles `lugg_trip` checkouts and `checkout.session.expired`.
- `mobilePush.ts`: adds `notifyUsers`.
- `CustomerDashboard.tsx` and the admin order page: flag-gated UI.

Mobile: `lib/lugg.ts`, `components/LuggTripPlanner.tsx`, `components/LuggTripStatus.tsx`, and a
flag-gated toggle in `app/(customer)/requests.tsx`.

## Settings

| Variable | Default | Notes |
| --- | --- | --- |
| `FORTLOX_DELIVERY_ENABLED` | off | Server switch. Off = exactly today's behaviour |
| `NEXT_PUBLIC_FORTLOX_DELIVERY_ENABLED` | off | Shows the web UI |
| `EXPO_PUBLIC_FORTLOX_DELIVERY_ENABLED` | off | Shows the app UI |
| `LUGG_API_URL` | sandbox | `https://api.lugg.com` in production |
| `LUGG_CLIENT_ID` / `LUGG_CLIENT_SECRET` | none | Production keys go **only** in Vercel |
| `LUGG_WEBHOOK_SECRET` | none | Returned once when the webhook is registered |
| `LUGG_QUOTE_SIGNING_SECRET` | sandbox-derived | **Required** in production: `openssl rand -base64 32` |
| `LUGG_WAREHOUSE_ADDRESS` | 1331 S. Dixie Hwy, Unit 5-A, Pompano Beach, FL 33060 | |
| `LUGG_WAREHOUSE_INSTRUCTIONS` | short note | Shown to crews at the warehouse stop |
| `LUGG_MARKUP_PERCENT` | 20 | |
| `LUGG_MINIMUM_PRICE_CENTS` | 2500 | |
| `LUGG_WORKING_DAYS` | 1,2,3,4,5 | ISO weekdays |
| `LUGG_WORKING_HOURS_START` / `_END` | 09:00 / 17:00 | |
| `LUGG_WORKING_TIMEZONE` | America/New_York | |
| `LUGG_FREE_CANCEL_HOURS` | 24 | Invalid values fail loudly |
| `LUGG_MIGRATION_APPLIED` | off | Set `true` once the migration is applied. Keeps Lugg orders safe from the missed-appointment cron even if delivery is later switched off |
| `LUGG_SIMULATE_CREW` | true in sandbox | Ignored in production |
| `LUGG_DEMO_MODE` | off | Local only. Refuses to turn on in production, on Vercel, with production Lugg keys or live Stripe keys |

## Run the local demo

```bash
# .env.local needs: sandbox LUGG_* keys, Stripe TEST key, LUGG_DEMO_MODE=true, LUGG_WEBHOOK_SECRET=whsec_<base64>
npx next dev -p 3001
open http://localhost:3001/lugg-demo         # customer view
open http://localhost:3001/lugg-demo/admin   # staff view
```

- Book a pickup or delivery. Pay with test card `4242 4242 4242 4242`, any future date and CVC,
  or tick the "delivery add-on" box to skip payment.
- The sandbox crew finishes in about 3–4 minutes. The page polls Lugg for progress.
- Demo data lives in `.lugg-demo/store.json` (git-ignored). "Reset demo data" restores it.
- Test signed webhooks without a tunnel:
  `node scripts/lugg-replay-webhook.mjs <lugg-booking-id> [--tamper]`

## Go-live checklist (Matt)

1. Review and apply `supabase/migrations/202612070001_lugg_integration.sql`. Confirm
   `orders.order_id` is a uuid primary key.
2. Vercel env:
   - production `LUGG_*` keys and `LUGG_QUOTE_SIGNING_SECRET`;
   - leave the three `*_DELIVERY_ENABLED` flags off at first.
3. Add the cron `/api/cron/lugg-reconcile` every 5 minutes, wherever the existing crons are
   scheduled. Set `LUGG_MIGRATION_APPLIED=true`.
4. Stripe dashboard: add `checkout.session.expired` to the webhook's events. `checkout.session.completed`
   is already sent.
5. Deploy. Then register the webhook:
   `LUGG_API_URL=https://api.lugg.com node scripts/lugg-webhooks.mjs create https://fortloxstorage.com/api/lugg/webhook --production`.
   Put the printed secret in `LUGG_WEBHOOK_SECRET` and redeploy.
6. Do one real low-value trip with staff watching. Then turn the flags on and ship an app build
   with `EXPO_PUBLIC_FORTLOX_DELIVERY_ENABLED=true`.

## Not in this version

- Older mobile clients still schedule new-box delivery separately.
- Rescheduling a Lugg trip means cancel and rebook. Editing is blocked.
- SMS is a logged stub until a provider is chosen.
- Recurring bin pickups: `lugg_trips.recurring_plan_id` is reserved for that phase.
