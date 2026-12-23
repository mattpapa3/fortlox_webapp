-- Generic box labels: pre-printed QR stickers FX-00001 to FX-00500, each linked to one box once it is stuck on.
-- A label holds no customer data: the sticker only carries its code, and a scan looks the box up here.
-- Safe to run more than once. Adds a table and its 500 unlinked labels; changes no existing rows.
begin;

create table if not exists public.qr_labels (
    code text primary key check (code ~ '^FX-[0-9]{5}$'),
    -- One label per box, one box per label. Deleting a box frees its label.
    box_id uuid unique references public.boxes (box_id) on delete set null,
    linked_at timestamptz,
    linked_by uuid references auth.users (id) on delete set null,
    created_at timestamptz not null default now()
);

insert into public.qr_labels (code)
select 'FX-' || lpad(n::text, 5, '0') from generate_series(1, 500) as n
on conflict (code) do nothing;

-- Only the server (service role) reads or writes labels; admins use them through /api/admin/qr-labels.
alter table public.qr_labels enable row level security;
revoke all on public.qr_labels from anon, authenticated;

commit;
