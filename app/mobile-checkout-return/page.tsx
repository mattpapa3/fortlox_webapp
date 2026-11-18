import ReturnToApp from './return-to-app'

export default async function MobileCheckoutReturnPage({
    searchParams,
}: {
    searchParams: Promise<{ result?: string; screen?: string }>
}) {
    const { result, screen } = await searchParams
    const checkoutResult = result === 'success' ? 'success' : 'cancelled'
    const checkoutScreen = screen === 'account' || screen === 'requests' ? screen : 'order'
    const appUrl = `fortloxmobile:///(customer)/${checkoutScreen}?checkout=${checkoutResult}`

    return (
        <main className="mx-auto flex min-h-screen max-w-xl flex-col items-center justify-center px-6 text-center">
            <h1 className="text-2xl font-semibold text-slate-900">
                {checkoutResult === 'success' ? 'Payment complete' : 'Checkout canceled'}
            </h1>
            <p className="mt-3 text-slate-600">Returning you to Fort Lox Storage.</p>
            <ReturnToApp appUrl={appUrl} />
            <a
                href={appUrl}
                className="mt-6 rounded-lg bg-blue-700 px-5 py-3 font-medium text-white"
            >
                Open Fort Lox Storage
            </a>
        </main>
    )
}
