# Mobile push notifications

## What is implemented

- Authenticated devices register an Expo push token through `/api/mobile/push-token`. The server takes the user ID from the verified Supabase access token; it never accepts a client-provided user ID or role.
- New appointment submissions notify devices whose owners currently have the Admin role. Existing web/mobile submission routes share this backend hook. This runs independently of Resend configuration or email delivery.
- Customer reminders run on the server. Every five minutes the scheduler checks today's Waiting for Approval, Scheduled and Ready appointments. A reminder is eligible only from 60 minutes before its start until just before 55 minutes before. Later cron runs do not resend it. Completed/cancelled/in-transit requests do not get reminders.
- A saved cancellation or reschedule is rechecked before sending. The new appointment time determines the reminder window. No queued local notification is left behind on the phone.
- Notification taps open the admin request or customer Requests screen. Taps are handled only in an authenticated role layout; customer reminders also match the signed-in user ID.
- Each logged-in device is supported. Logout removes that device's registration before signing out; logout reports an error if removal fails, so the user can retry. Permission changes and foregrounding recheck registration.
- Expo Go skips remote notification initialization. A native module update requires a new build; an OTA update alone cannot add it.
- Sends have one attempt, with failures logged. No notification history, tickets, receipts, or retry records are stored in the database. Only device registrations are stored. Expo acceptance errors can remove DeviceNotRegistered tokens immediately; there is no later receipt polling. A duplicate cron invocation within the same five-minute window can send duplicate reminders. A missed window means no reminder, and a reschedule made less than 55 minutes before the new time gets no reminder.

## Backend setup

1. Apply `supabase/migrations/202610230002_mobile_push.sql` in Supabase SQL Editor to create the service-role-only device table. If you already applied the earlier version that created mobile_push_events, run `supabase/migrations/202610230003_remove_push_event_history.sql` to remove that unused table.
2. Deploy the web backend. Keep `CRON_SECRET` set on Vercel and the matching `missed_appointments_cron_secret` in Supabase Vault. If you enable Expo's enhanced push security in EAS, add `EXPO_PUSH_ACCESS_TOKEN` to the backend environment. This is never a public/mobile environment variable.
3. Add a second Supabase Cron job. The existing missed-appointment cancellation job remains unchanged. In SQL Editor:

   ```sql
   select cron.schedule(
     'fortlox-mobile-notifications',
     '*/5 * * * *',
     $job$
       select net.http_get(
         url := 'https://fortloxstorage.com/api/cron/mobile-notifications',
         headers := jsonb_build_object('Authorization', 'Bearer ' || (
           select decrypted_secret from vault.decrypted_secrets
           where name = 'missed_appointments_cron_secret'
         )),
         timeout_milliseconds := 300000
       );
     $job$
   );
   ```

Running throughout the day covers 8 AM reminders for 9 AM appointments and daylight saving time. Dates/times use America/New_York. No Vercel Pro subscription or new Vercel cron configuration is needed. Nothing is scheduled remotely by this code change.

## Mobile build and credentials

The SDK 58 compatible expo-notifications, expo-device, and expo-dev-client packages are installed. app.json includes the notifications plugin and the existing EAS project ID. Existing build profiles support development, preview and production.

- iOS: use your Apple Developer account and configure an APNs push key for this app in EAS (`npx eas-cli credentials -p ios`). EAS Build can guide credential creation.
- Android: configure Firebase Cloud Messaging v1 credentials with EAS. Supply your Firebase `google-services.json` and set `expo.android.googleServicesFile` to its path before building Android. This project does not yet include that Firebase file; do not use placeholder credentials.
- Build/install on a device: `npx eas-cli build --profile development --platform ios` (or android after configuring Firebase). For development, launch Metro with `npx expo start --dev-client`. A preview/production build also supports push.
- Log in and allow notifications. If permission was denied, enable it in the phone's Settings, then reopen the app. Once the backend is deployed and the migration applied, registration happens automatically.

## Verify

Test with a development/preview build, real push credentials, and a staging backend/database. Confirm one device row per logged-in phone, admin notifications for new web and mobile requests, tapping both notification types, reminders before 9 AM appointments, cancelled/rescheduled appointments, multiple admin devices, and logout/account switching. Automated tests use mock Expo responses and send no live notifications. No native builds or credentials have been created by the code change.

Run backend tests with `node --test tests/*.test.cjs tests/pickup-times.test.mjs` and `npm run build`; run mobile `npx tsc --noEmit` (six existing unrelated errors remain).

Official setup: https://docs.expo.dev/push-notifications/push-notifications-setup/
