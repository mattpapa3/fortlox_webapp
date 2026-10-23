create table public.mobile_push_devices (
    token text primary key,
    user_id uuid not null references auth.users(id) on delete cascade,
    updated_at timestamptz not null default now()
);
create index mobile_push_devices_user on public.mobile_push_devices(user_id);
alter table public.mobile_push_devices enable row level security;
revoke all on public.mobile_push_devices from anon, authenticated;
grant all on public.mobile_push_devices to service_role;
