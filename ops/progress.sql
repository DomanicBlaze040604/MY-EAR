create table myear.progress (
  owner integer primary key references myear.users on delete cascade,
  version text not null,
  data text not null,
  updated integer not null
);
alter table myear.progress enable row level security;
revoke all on myear.progress from public, anon, authenticated;
grant select, insert, update, delete on myear.progress to myear_runtime;
create policy runtime on myear.progress to myear_runtime using (true) with check (true);
