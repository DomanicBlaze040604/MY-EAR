create extension if not exists pg_cron;
select cron.schedule('myear-expire', '* * * * *',
  'delete from myear.cache where expires <= now()');
