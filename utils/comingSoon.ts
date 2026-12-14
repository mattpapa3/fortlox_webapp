/** Coming soon mode (on by default): the home page shows a holding page and new sign-ups are hidden,
 *  while existing customers, staff, the mobile app's API, Stripe and email keep working.
 *  To launch the full site, set NEXT_PUBLIC_COMING_SOON=false in Vercel and redeploy (it is read at build time). */
export const COMING_SOON = process.env.NEXT_PUBLIC_COMING_SOON !== 'false';
