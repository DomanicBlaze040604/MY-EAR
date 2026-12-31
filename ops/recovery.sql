-- Owner-only recovery points for accidental row changes. Separate off-site archives
-- are still required to recover from project loss. Never archive ephemeral state.
create schema myear_recovery;
revoke all on schema myear_recovery from public, anon, authenticated, myear_runtime;
create table myear_recovery.snapshots (
  day date primary key, taken_at timestamptz default now(), payload jsonb not null
);
alter table myear_recovery.snapshots enable row level security;
create function myear_recovery.snapshot() returns void
language plpgsql security invoker set search_path = '' as $$
begin
  delete from myear_recovery.snapshots where day <= current_date - 7;
  insert into myear_recovery.snapshots(day,payload)
  select current_date,jsonb_build_object(
    'users', coalesce((select jsonb_agg(u) from myear.users u),'[]'),
    'passkeys', coalesce((select jsonb_agg(k) from myear.passkeys k),'[]'),
    'slots', coalesce((select jsonb_agg(s) from myear.slots s),'[]'),
    'visits', coalesce((select jsonb_agg(v) from myear.visits v),'[]'),
    'posts', coalesce((select jsonb_agg(p) from myear.posts p),'[]'),
    'progress', coalesce((select jsonb_agg(p) from myear.progress p),'[]')
  ) on conflict(day) do nothing;
end $$;
revoke execute on function myear_recovery.snapshot() from public;
select myear_recovery.snapshot();
select cron.schedule('myear-snapshot','30 20 * * *','select myear_recovery.snapshot()');
