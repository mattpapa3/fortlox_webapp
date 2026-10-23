# Missed appointment cancellation

The backend endpoint is `GET /api/cron/cancel-missed-appointments`. It requires `Authorization: Bearer <CRON_SECRET>` and does nothing outside 9:30 AM–5:00 PM America/New_York. At 9:30 a 9:00 appointment expires; at 5:00 a 4:30 appointment expires. This runs daily, including weekends.

All statuses other than Completed and Cancelled are eligible, as requested. Older appointments are also eligible, so enabling this will process historical unfinished requests. Appointments without valid dates/times are skipped. The update checks the original status, date and time so a saved completion or reschedule wins over a stale cron read. Concurrent cron calls normally cancel/notify each appointment only once.

Missed Box Returns restore the Stripe subscription using all currently assigned boxes, keep non-box subscription items, clear cancellation at period end, use no proration, and restore Supabase box quantities/status. No cancellation fee is charged. If restoration fails, the order is reverted to its previous status, provided no subsequent change occurred, for a later cron run to try again. Stripe and Supabase operations are not a single transaction; restoration errors and rollback failures need attention in backend logs.

After a successful cancellation, Resend attempts one customer email asking them to reschedule. No admin email, push notification, retry queue, or new application table is involved. Email failures are logged and do not undo the cancellation. A crash between cancellation and email can leave an unsent email; there is no delivery recovery, matching the one-attempt policy.

## Scheduler for Vercel Hobby

Vercel Hobby only supports daily Vercel cron jobs. Use Supabase Cron to call the endpoint on the Vercel deployment instead. Nothing is automatically scheduled by this code change.

1. Add a random `CRON_SECRET` of at least 32 characters in the Vercel production environment. Keep the existing Resend, Supabase, and Stripe environment variables. Deploy the backend. The route allows up to 300 seconds; enable Vercel Fluid Compute if needed for this duration on Hobby.
2. In Supabase, enable Cron and pg_net under Integrations/Extensions. In Vault, add a secret named `missed_appointments_cron_secret` containing the same value as Vercel's `CRON_SECRET`.
3. Run this SQL once in Supabase SQL Editor to register the HTTP job (or configure the equivalent HTTP request in the Cron dashboard). Keep the cron/database session timezone at UTC:

   ```sql
   select cron.schedule(
     'cancel-missed-fortlox-appointments',
     '0,30 13-22 * * *',
     $job$
       select net.http_get(
         url := 'https://fortloxstorage.com/api/cron/cancel-missed-appointments',
         headers := jsonb_build_object(
           'Authorization', 'Bearer ' || (
             select decrypted_secret from vault.decrypted_secrets
             where name = 'missed_appointments_cron_secret'
           )
         ),
         timeout_milliseconds := 300000
       );
     $job$
   );
   ```

The UTC range covers both Eastern standard and daylight time. Extra calls outside the Eastern business window return without touching orders. No Vercel cron configuration is added, so Hobby deployments remain supported.

4. Monitor Cron runs, pg_net HTTP responses, and Vercel logs. A successful SQL cron run only means the HTTP call was queued; inspect the HTTP status/body for the actual result. The endpoint returns cancelled/notified/failed counts. It pages through orders and stops starting work after four minutes; `deferred: true` means remaining orders wait for the next scheduled call. Email failures are reflected by notified being lower than cancelled.

## Checks

Run `node --test tests/missed-appointments.test.cjs tests/appointment-emails.test.cjs tests/box-sizes.test.cjs tests/pickup-times.test.mjs` and `npm run build`. Automated tests use mocked services and send no real emails or charges. Validate the scheduler against staging before enabling production cancellations.

References: https://supabase.com/docs/guides/cron and https://vercel.com/docs/cron-jobs/usage-and-pricing
