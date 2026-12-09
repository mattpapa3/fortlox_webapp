export type MobileCheckoutScreen = 'order' | 'account' | 'requests' | 'lugg-trip'
export type MobileCheckoutResult = 'success' | 'cancelled'

export function mobileCheckoutReturnUrl(
    returnUrl: unknown,
    screen: MobileCheckoutScreen,
    result: MobileCheckoutResult
) {
    if (typeof returnUrl !== 'string' || returnUrl.length === 0) return null

    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://fortloxstorage.com'
    const url = new URL('/mobile-checkout-return', siteUrl)
    url.searchParams.set('screen', screen)
    url.searchParams.set('result', result)
    return url.toString()
}
