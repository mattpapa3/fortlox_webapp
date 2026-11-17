'use client'

import { useEffect } from 'react'

export default function ReturnToApp({ appUrl }: { appUrl: string }) {
    useEffect(() => {
        window.location.href = appUrl
    }, [appUrl])

    return null
}
