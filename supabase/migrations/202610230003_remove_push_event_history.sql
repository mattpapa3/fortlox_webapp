-- Only needed if the earlier mobile_push_events migration was already applied.
-- Device registrations are preserved.
drop table if exists public.mobile_push_events;
