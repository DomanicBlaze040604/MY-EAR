select cron.schedule('myear-booking-keys','15 * * * *',
  'delete from myear.booking_requests where created < extract(epoch from now())::bigint-86400');
