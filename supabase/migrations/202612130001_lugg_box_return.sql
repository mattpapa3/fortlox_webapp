-- Fort Lox pickup for box returns: a Lugg trip may now collect boxes the customer is giving back.
-- Safe to run more than once. No data changes.
alter table public.lugg_trips drop constraint if exists lugg_trips_order_type_check;
alter table public.lugg_trips add constraint lugg_trips_order_type_check
    check (order_type in ('Fort Lox Retrieval', 'Customer Retrieval', 'Box Return'));
