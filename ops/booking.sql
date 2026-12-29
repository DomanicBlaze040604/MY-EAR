create table myear.booking_requests (
  id text primary key, slot integer not null, action text not null, created integer not null
);
alter table myear.booking_requests enable row level security;
grant select, insert on myear.booking_requests to myear_runtime;
create policy runtime on myear.booking_requests to myear_runtime using (true) with check (true);
create index request_age on myear.booking_requests(created);
