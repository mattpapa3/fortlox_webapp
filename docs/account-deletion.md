# Customer account deletion

The mobile customer Account Settings screen includes **Delete Account**. The
authenticated backend derives the customer ID from the verified session; a client
cannot choose another account to delete. Admin accounts cannot use this flow.

## Deployment

1. In the matching Supabase project's SQL Editor, run
   `supabase/migrations/202610260001_customer_account_deletion.sql` in full. It
   creates two service-role-only functions, not tables. The final function locks
   the relevant tables briefly, rechecks eligibility, and deletes the app data
   and `auth.users` row in one database transaction. Review any custom foreign
   keys/triggers in your live database when testing; an unexpected reference
   causes the transaction to roll back rather than report success.
2. Deploy the web backend and its updated privacy notice. Existing production
   Supabase and Stripe environment variables are reused; no new secret is needed.
3. Use the updated mobile code. No new native package or permission is required.

The endpoint refuses deletion if the migration is missing or a database/billing
check fails. Never test deletion on a real customer merely to verify deployment.
Use a disposable customer account in a separate test environment.

## Eligibility

All three conditions must be satisfied:

- No matching row in `subscriptions`, or no matching row with `status = 'Active'`.
  Only the exact Supabase status `Active` blocks deletion. Other statuses are
  allowed; Stripe subscription status and cancellation dates are not eligibility
  checks. If multiple rows exist for a customer, any Active row blocks deletion.
- No boxes assigned to the customer, regardless of box status.
- No unfinished orders/requests. Completed and Cancelled history is allowed and
  is deleted with the account. Null/unknown statuses block deletion.

The blocked message is:

> Please cancel your subscription and return your boxes then you can delete your account.

GET `/api/account/delete` checks eligibility. DELETE on the same endpoint
requires the current password and `{ "confirmation": "DELETE" }`. The backend
checks the rules again after collecting the file manifest and the SQL function
checks database conditions again immediately before deletion.

## Data handling

- Once the Supabase eligibility checks pass, Stripe customer deletion removes
  the customer and ends any remaining Stripe subscriptions. This is cleanup,
  separate from the eligibility rule. Historical Stripe payment records may remain under
  Stripe's retention policies. Security-deposit refunds are not automated here.
- Storage files are removed with the Storage API. The manifest uses actual
  Storage ownership and order-ID filename prefixes for administrator-uploaded
  signatures/photos, including older versions. Customer-editable URLs are not
  treated as instructions to delete another user's files.
- Completed/cancelled orders, order/box links, personal inventory items, inactive
  subscription rows, the profile, notification device registrations, and the
  Supabase Auth user are deleted in one database transaction. Physical warehouse
  boxes remain available; eligible customers have none assigned to them. Stale
  subscription references on already-unassigned warehouse boxes are cleared.
- Stripe and Storage calls occur before the database transaction because they
  cannot participate in a Postgres transaction. An external failure leaves the
  account undeleted and returns an error. Earlier external cleanup may already
  have completed, so retries tolerate a Stripe customer already being deleted
  and already-removed files. No background retry/history table is added.
- The app clears the password, notification-token cache, and local login session
  and returns to Login only after the backend confirms successful deletion.

## Release checks

Test a brand-new account, each blocked condition, completed/cancelled history,
Active versus non-Active Supabase subscription statuses, incorrect password, another
customer's submitted ID, denied/expired authentication, database/Stripe/Storage
failures, and a new assignment or request appearing during deletion.

Apple requires discoverable in-app account deletion and deletion of associated
personal data (subject to applicable retention requirements). Password verification
and confirmation are permitted. App Review acceptance also depends on the full
experience and business rules; this feature is not an approval guarantee.

Google Play additionally requires an externally accessible deletion-request web
resource. That public webpage is separate from this mobile implementation and
must be added/configured before the Google Play submission.
