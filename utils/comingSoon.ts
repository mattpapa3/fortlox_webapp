/** Coming soon mode: the home page shows a holding page and new sign-ups are hidden, while
 *  existing customers, staff, the mobile app's API, Stripe and email keep working.
 *  Set NEXT_PUBLIC_COMING_SOON=true in Vercel and redeploy to turn it on; remove it (or set false)
 *  and redeploy to turn it off. It is read at build time. */
export const COMING_SOON = process.env.NEXT_PUBLIC_COMING_SOON === 'true';
