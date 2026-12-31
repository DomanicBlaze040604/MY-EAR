-- Single-use recovery proofs expire after one year. Never snapshot them.
create table myear.recovery_codes (
  owner integer primary key references myear.users on delete cascade,
  digest varchar(64) not null,
  expires integer not null
);
alter table myear.recovery_codes enable row level security;
revoke all on myear.recovery_codes from public, anon, authenticated;
grant select, insert, update, delete on myear.recovery_codes to myear_runtime;
grant update(password) on myear.users to myear_runtime;
create policy runtime on myear.recovery_codes to myear_runtime using (true) with check (true);
