export async function updateAdminOrderStatus(orderId: string, status: string, signatureUrl?: string) {
    const response = await fetch('/api/admin/order-status', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderId, status, signatureUrl }),
    })
    const result = await response.json()
    if (!response.ok) throw new Error(result.error || 'Unable to update this request.')
}
