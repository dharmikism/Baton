-- Baton storage for Supabase. Run once in the Supabase SQL editor.
-- Only needed when deploying (e.g. Vercel). Locally, Baton uses an in-memory store.
--
-- One referral is stored as one JSON document (scrubbed text only, never the
-- original paste). The server uses the service-role key; RLS is on with no
-- policies, so the anon key can read nothing.

create table if not exists baton_referrals (
  id          text primary key,
  token_hash  text not null unique,
  status      text not null check (status in ('sent', 'opened', 'connected', 'declined')),
  created_at  timestamptz not null default now(),
  doc         jsonb not null
);

create index if not exists baton_referrals_created_at_idx on baton_referrals (created_at desc);

alter table baton_referrals enable row level security;

-- Retention: referrals older than 30 days are also deleted by the app on read.
-- With pg_cron enabled you can add a nightly job:
-- select cron.schedule('baton-retention', '0 3 * * *',
--   $$delete from baton_referrals where created_at < now() - interval '30 days'$$);

-- Routing memory: short scrubbed need phrases, the office that confirmed them
-- and which fix from a closed list helped. No names, no messages; referral ids
-- are one-way hashes. One row per pattern.
create table if not exists baton_memory (
  id       text primary key,
  pattern  jsonb not null
);

alter table baton_memory enable row level security;
