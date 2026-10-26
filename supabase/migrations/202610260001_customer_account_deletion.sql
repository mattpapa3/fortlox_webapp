-- Run once in the same Supabase project used by the production backend.
-- These functions create no new tables and are callable only by the backend.
begin;

create or replace function public.get_account_deletion_storage_objects(p_user_id uuid)
returns table(bucket_id text, name text)
language sql
stable
security definer
set search_path = ''
as $$
    select o.bucket_id, o.name
    from storage.objects o
    where o.owner_id = p_user_id::text
       or (
          o.bucket_id in ('order-photos', 'signatures')
          and exists (
              select 1 from public.orders r
              where r.user_id = p_user_id
                and left(o.name, length(r.order_id::text) + 1) = r.order_id::text || '_'
          )
       )
    order by o.bucket_id, o.name;
$$;

revoke all on function public.get_account_deletion_storage_objects(uuid) from public, anon, authenticated;
grant execute on function public.get_account_deletion_storage_objects(uuid) to service_role;

create or replace function public.delete_eligible_customer_account(
    p_user_id uuid,
    -- Reserved for compatibility with earlier callers; not used for eligibility.
    p_verified_subscription_ids text[] default array[]::text[]
)
returns boolean
language plpgsql
security definer
set search_path = ''
set lock_timeout = '5s'
as $$
begin
    if p_user_id is null then
        raise exception 'ACCOUNT_DELETION_BLOCKED';
    end if;

    -- Hold these only during the short database transaction, never during Stripe
    -- or Storage HTTP calls. This prevents a concurrent assignment/request from
    -- appearing between the final eligibility checks and deletion.
    lock table public.profiles, public.subscriptions, public.boxes,
        public.orders, public.items, public.order_boxes in share row exclusive mode;
    lock table storage.objects in share mode;

    if exists (select 1 from public.profiles where user_id = p_user_id and role <> 'Customer')
        or exists (select 1 from public.boxes where user_id = p_user_id)
        or exists (
            select 1 from public.orders where user_id = p_user_id
              and (status is null or status not in ('Completed', 'Cancelled'))
        )
        or exists (
            select 1 from public.subscriptions s
            where s.user_id = p_user_id and s.status = 'Active'
        ) then
        raise exception 'ACCOUNT_DELETION_BLOCKED';
    end if;

    -- Storage objects must be removed through the Storage API, not SQL.
    if exists (select 1 from public.get_account_deletion_storage_objects(p_user_id)) then
        raise exception 'ACCOUNT_DELETION_FILES_REMAIN';
    end if;

    delete from public.order_boxes ob using public.orders o
        where ob.order_id = o.order_id and o.user_id = p_user_id;
    delete from public.items where user_id = p_user_id;
    delete from public.orders where user_id = p_user_id;
    delete from public.mobile_push_devices where user_id = p_user_id;
    -- Older completed returns may have left a subscription reference on an
    -- unassigned warehouse box. Keep that physical box and clear only the link.
    update public.boxes b set subscription_id = null, customer_name = null
        where b.user_id is null and b.subscription_id in (
            select s.subscription_id from public.subscriptions s where s.user_id = p_user_id
        );
    delete from public.subscriptions where user_id = p_user_id;
    delete from public.profiles where user_id = p_user_id;
    -- Supabase supports direct Auth-user deletion. Its foreign keys also delete
    -- identities/sessions; public data is removed in this same transaction.
    delete from auth.users where id = p_user_id;
    if not found then
        raise exception 'ACCOUNT_NOT_FOUND';
    end if;
    return true;
end;
$$;

revoke all on function public.delete_eligible_customer_account(uuid, text[]) from public, anon, authenticated;
grant execute on function public.delete_eligible_customer_account(uuid, text[]) to service_role;
commit;
