import type { SupabaseClient } from '@supabase/supabase-js'
import type Stripe from 'stripe'

export const ACCOUNT_DELETION_BLOCKED_MESSAGE = 'Please cancel your subscription and return your boxes then you can delete your account.'

type SubscriptionRow = { status: string | null; stripe_subscription_id: string | null; stripe_customer_id: string | null }
type StoredFile = { bucket_id: string; name: string }

export class AccountDeletionBlocked extends Error {
    constructor() { super(ACCOUNT_DELETION_BLOCKED_MESSAGE) }
}

async function readAll<T>(query: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>): Promise<T[]> {
    const rows: T[] = []
    for (let from = 0; ; from += 500) {
        const { data, error } = await query(from, from + 499)
        if (error || !data) throw new Error('Unable to verify your account data. Please try again.')
        rows.push(...data)
        if (data.length < 500) return rows
    }
}

export async function getAccountDeletionEligibility(db: SupabaseClient, userId: string) {
    const [boxes, unfinished, subscriptions] = await Promise.all([
        db.from('boxes').select('box_id', { count: 'exact', head: true }).eq('user_id', userId),
        db.from('orders').select('order_id', { count: 'exact', head: true })
            .eq('user_id', userId).or('status.is.null,status.not.in.(Completed,Cancelled)'),
        readAll<SubscriptionRow>((from, to) => db.from('subscriptions')
            .select('status, stripe_subscription_id, stripe_customer_id').eq('user_id', userId).order('subscription_id').range(from, to)),
    ])
    if (boxes.error || unfinished.error || boxes.count === null || unfinished.count === null) {
        throw new Error('Unable to verify your account data. Please try again.')
    }
    if (boxes.count > 0 || unfinished.count > 0) throw new AccountDeletionBlocked()

    // The subscriptions table is the authority for this business rule.
    // No matching row, or any status other than exactly Active, permits deletion.
    if (subscriptions.some(subscription => subscription.status === 'Active')) throw new AccountDeletionBlocked()
    return { subscriptions }

}

export async function collectAccountFiles(db: SupabaseClient, userId: string): Promise<StoredFile[]> {
    // The server-only SQL function uses Storage ownership and order-ID filename
    // prefixes, never customer-editable URLs, to avoid deleting someone else's files.
    return readAll<StoredFile>((from, to) => db.rpc('get_account_deletion_storage_objects', { p_user_id: userId }).range(from, to))
}

export async function deleteEligibleAccount(db: SupabaseClient, stripe: Stripe, userId: string) {
    // Eligibility and the file manifest must succeed before any destructive operation.
    const eligibility = await getAccountDeletionEligibility(db, userId)
    const files = await collectAccountFiles(db, userId)
    await getAccountDeletionEligibility(db, userId)
    // Billing cleanup follows eligibility; Stripe's subscription status does not
    // determine whether the account is eligible for deletion.
    const customerIds = new Set<string>()
    for (const subscription of eligibility.subscriptions) {
        if (subscription.stripe_customer_id) customerIds.add(subscription.stripe_customer_id)
        else if (subscription.stripe_subscription_id) {
            const live = await stripe.subscriptions.retrieve(subscription.stripe_subscription_id)
            customerIds.add(typeof live.customer === 'string' ? live.customer : live.customer.id)
        }
    }
    for (const customerId of customerIds) {
        const customer = await stripe.customers.retrieve(customerId)
        if (!customer.deleted) await stripe.customers.del(customerId)
    }
    const buckets = new Map<string, string[]>()
    for (const file of files) buckets.set(file.bucket_id, [...(buckets.get(file.bucket_id) ?? []), file.name])
    for (const [bucket, paths] of buckets) {
        for (let index = 0; index < paths.length; index += 100) {
            const { error } = await db.storage.from(bucket).remove(paths.slice(index, index + 100))
            if (error) throw new Error('Unable to remove account files. Please try again.')
        }
    }
    // This RPC rechecks ownership/open requests and deletes the app data and Auth user
    // in one transaction. A failed check or foreign-key failure rolls that work back.
    const { data, error } = await db.rpc('delete_eligible_customer_account', {
        p_user_id: userId,
    })
    if (error) {
        if (error.message.includes('ACCOUNT_DELETION_BLOCKED')) throw new AccountDeletionBlocked()
        throw new Error('Unable to finish account deletion. Please try again or contact Fort Lox if the issue continues.')
    }
    if (data !== true) throw new Error('Account deletion was not confirmed. Please try again.')
}
