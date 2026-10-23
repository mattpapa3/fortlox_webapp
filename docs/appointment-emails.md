# Appointment confirmations

Backend-only integration. No mobile release, SQL migration, extra table, or scheduler is needed.

All four request creation routes call notifyAppointment after saving the appointment and box links. Checkout notifications run after successful payment. A return involving pickup and drop-off sends one customer/admin pair per appointment. Approval, edits, and completion do not send emails.

The supplied templates say "confirmed" upon submission, even though orders still start as Waiting for Approval. This does not auto-approve orders.

## Enable in production

Configure RESEND_API_KEY and RESEND_FROM_EMAIL in your local and production server environment, then deploy the web backend. The sender must use a domain verified in Resend. REQUEST_NOTIFICATION_EMAIL optionally overrides the default business recipient and reply-to address, fortloxstorage@gmail.com. Keep Supabase Auth email configuration intact.

## Sending behavior

Each recipient gets one attempt with a ten-second timeout after the appointment is saved. Failures are logged and do not fail or roll back the appointment/payment. Failure for one recipient does not prevent sending to the other. Missing customer email addresses are logged; the admin notification is still attempted. Failed emails are not queued or retried.

Stable Resend idempotency keys per order/recipient reduce accidental duplicates within Resend's 24-hour retention window. No delivery state is stored in the database. Check Resend for delivery details and backend logs for failures.

## Verification

Run node --test tests/appointment-emails.test.cjs tests/box-sizes.test.cjs tests/pickup-times.test.mjs and npm run build. No test emails are sent by the test suite.
