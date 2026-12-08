-- Lugg integration (Fort Lox delivery / pickup powered by Lugg crews).
-- NOT APPLIED. Review with Matt, then apply BEFORE deploying code with FORTLOX_DELIVERY_ENABLED=true.
-- Safe to apply while the feature flag is off: it only adds nullable/defaulted columns and new tables.

begin;

-- 1. Orders: who fulfils the trip, and a staff review flag.
alter table public.orders
    add column if not exists fulfillment_provider text check (fulfillment_provider in ('lugg')),
    add column if not exists needs_review boolean not null default false,
    add column if not exists review_reason text;

create index if not exists orders_needs_review_idx on public.orders (needs_review) where needs_review;

-- 2. One row per Lugg trip (quote -> payment hold -> Lugg booking -> completion).
create table if not exists public.lugg_trips (
    id uuid primary key,
    user_id uuid not null references auth.users (id) on delete cascade,
    order_id uuid unique references public.orders (order_id) on delete set null,
    order_type text not null check (order_type in ('Fort Lox Retrieval', 'Customer Retrieval')),
    direction text not null check (direction in ('to_storage', 'to_customer')),
    box_ids text[] not null, -- matches boxes.box_id whatever its type
    address jsonb not null,
    product text not null,
    quote_id text not null,
    fare_low_cents integer not null check (fare_low_cents >= 0),
    fare_high_cents integer not null check (fare_high_cents >= fare_low_cents),
    price_cents integer not null check (price_cents >= 0),
    covered_by_add_on boolean not null default false,
    arrival_ref text not null check (arrival_ref in ('origin', 'destination')),
    window_id text not null,
    window_start timestamptz not null,
    window_end timestamptz not null,
    status text not null check (status in ('pending_payment', 'booking', 'booked', 'cancelling', 'completed', 'cancelled', 'failed')),
    failure_reason text,
    payment_status text not null default 'none'
        check (payment_status in ('none', 'pending', 'authorized', 'captured', 'released', 'refunded', 'capture_failed')),
    stripe_session_id text unique,
    payment_intent_id text unique,
    lugg_booking_id text unique,
    lugg_hid text,
    lugg_state text,
    dispatch_state text,
    phase text,
    progress integer not null default -1,
    crew_name text,
    crew_phone text,
    crew_eta timestamptz,
    vehicle_type text,
    final_fare_cents integer,
    proof_photo_urls text[] not null default '{}',
    notices_sent text[] not null default '{}',
    needs_review boolean not null default false,
    review_reason text,
    -- Map and live tracking (design A). Points are {lat, lng} as geocoded by Lugg.
    customer_point jsonb,
    warehouse_point jsonb,
    drive_minutes integer check (drive_minutes is null or drive_minutes >= 0),
    crew_location jsonb,
    -- Customer's rating of the crew after completion.
    rating smallint check (rating is null or rating between 1 and 5),
    rating_tags text[] not null default '{}',
    rated_at timestamptz,
    -- Hook for the later recurring bin-pickup phase (plans table not created yet).
    recurring_plan_id uuid,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

create index if not exists lugg_trips_user_idx on public.lugg_trips (user_id, created_at desc);
create index if not exists lugg_trips_status_idx on public.lugg_trips (status);

-- 3. Webhook idempotency (Svix event ids).
create table if not exists public.lugg_webhook_events (
    id text primary key,
    received_at timestamptz not null default now()
);

-- Only the server (service role) reads or writes these tables; customers see trips through the API.
alter table public.lugg_trips enable row level security;
alter table public.lugg_webhook_events enable row level security;
revoke all on public.lugg_trips from anon, authenticated;
revoke all on public.lugg_webhook_events from anon, authenticated;

commit;
