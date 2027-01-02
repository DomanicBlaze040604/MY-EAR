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
    'progress', coalesce((select jsonb_agg(p) from myear.progress p),'[]'),
    'profiles', coalesce((select jsonb_agg(p) from myear.profiles p),'[]'),
    'social_reads', coalesce((select jsonb_agg(r) from myear.social_reads r),'[]'),
    'circles', coalesce((select jsonb_agg(g) from myear.circles g),'[]'),
    'circle_members', coalesce((select jsonb_agg(g) from myear.circle_members g),'[]'),
    'circle_messages', coalesce((select jsonb_agg(g) from myear.circle_messages g),'[]'),
    'social_items', coalesce((select jsonb_agg(i) from myear.social_items i where i.kind <> 'story'),'[]'),
    'social_edges', coalesce((select jsonb_agg(e) from myear.social_edges e where e.item is null
      or exists(select 1 from myear.social_items i where i.id=e.item and i.kind <> 'story')),'[]')
  ) on conflict(day) do nothing;
end $$;
revoke execute on function myear_recovery.snapshot() from public;
select myear_recovery.snapshot();
select cron.schedule('myear-snapshot','30 20 * * *','select myear_recovery.snapshot()');
select cron.schedule('myear-expire-stories','17 * * * *',$job$delete from myear.social_items where kind='story' and created<=extract(epoch from now())::bigint-86400$job$);
select cron.schedule('myear-expire-social-live','*/5 * * * *',$job$
  delete from myear.audience where expires<=extract(epoch from now())::bigint;
  delete from myear.broadcasts where expires<=extract(epoch from now())::bigint;
$job$);
