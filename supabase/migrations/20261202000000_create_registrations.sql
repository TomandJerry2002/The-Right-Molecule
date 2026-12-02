-- Free workshop sign-ups (the workshop is complimentary while payments are paused).
-- One row per email per event. Only Edge Functions (service role) read or write this table.

create table public.registrations (
  id             uuid primary key default gen_random_uuid(),
  event          text not null,
  customer_name  text not null,
  customer_email text not null,
  created_at     timestamptz not null default now(),
  unique (event, customer_email)
);

create index registrations_event_idx on public.registrations (event);

-- RLS on with no policies: anon/authenticated get nothing. The service role bypasses RLS.
alter table public.registrations enable row level security;
revoke all on public.registrations from anon, authenticated;
