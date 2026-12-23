import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { authenticateRequest } from '@/utils/requestAuthorization'

export const dynamic = 'force-dynamic'

const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!)

// Every label with the box it is on, for the admin labels page.
export async function GET(request: Request) {
    const auth = await authenticateRequest(request, db, true)
    if (auth.error) return auth.error
    const { data, error } = await db.from('qr_labels')
        .select('code, box_id, linked_at, boxes(admin_name, size, warehouse_storage, profiles(name))')
        .order('code')
    if (error) {
        console.error('Label list failed:', error)
        return NextResponse.json({ error: 'Unable to load labels.' }, { status: 500 })
    }
    const labels = (data ?? []).map((row: any) => ({
        code: row.code,
        boxId: row.box_id,
        linkedAt: row.linked_at,
        boxName: row.boxes?.admin_name ?? null,
        size: row.boxes?.size ?? null,
        slot: row.boxes?.warehouse_storage ?? null,
        customerName: row.boxes?.profiles?.name ?? null,
    }))
    return NextResponse.json({ labels })
}
