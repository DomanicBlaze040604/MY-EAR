-- Owner-only verification. Return metadata and booleans, never snapshot contents.
with latest as (
  select taken_at, payload from myear_recovery.snapshots order by taken_at desc limit 1
), job as (
  select j.active, max(d.end_time) filter (where d.status = 'succeeded') as succeeded
  from cron.job j left join cron.job_run_details d on j.jobid = d.jobid
  where j.jobname = 'myear-snapshot' group by j.active
)
select
  coalesce((select active and succeeded > now() - interval '26 hours' from job), false) as job_ok,
  coalesce((select taken_at > now() - interval '26 hours' from latest), false) as fresh,
  coalesce((select bool_and(coalesce(jsonb_typeof(payload -> k) = 'array',false))
    from latest cross join unnest(array['users','passkeys','slots','visits','posts','progress','profiles','social_reads','circles','circle_members','circle_messages','social_items','social_edges']) k),false) as complete_sections,
  not has_schema_privilege('myear_runtime','myear_recovery','usage') as runtime_blocked,
  not exists (select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace
    where n.nspname in ('myear','myear_recovery') and c.relkind='r'
    and (not c.relrowsecurity or has_table_privilege('anon',c.oid,'select')
    or has_table_privilege('authenticated',c.oid,'select'))) as protected_tables;
