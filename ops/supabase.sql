-- Provision once as the database owner. Set the login secret separately.
create role myear_runtime nologin;
create schema myear;
revoke all on schema myear from public;
grant usage on schema myear to myear_runtime;

create table myear.users (
  id serial primary key, email text unique not null, password text not null,
  google_subject varchar(64) unique,
  role text not null default 'member' check (role in ('member','admin','staff'))
);
create table myear.passkeys (
  id text primary key, owner integer not null references myear.users,
  public_key text not null, counter bigint not null
);
create table myear.slots (
  id serial primary key, owner integer not null references myear.users,
  provider text not null, service text not null, start integer not null,
  patient integer references myear.users
);
create table myear.visits (
  slot integer primary key references myear.slots,
  key text not null, interpreter integer references myear.users
);
create table myear.posts (
  id serial primary key, owner integer not null references myear.users,
  kind text not null, text text not null, created integer not null
);
create table myear.cache (
  key text primary key, value text not null, expires timestamptz not null
);
create index cache_expiry on myear.cache (expires);
create index slot_time on myear.slots (start, id);
create index slot_patient on myear.slots (patient);
create index passkey_owner on myear.passkeys (owner);
create index slot_provider on myear.slots (owner);
create index visit_interpreter on myear.visits (interpreter);
create index post_owner on myear.posts (owner);
grant select, insert, update, delete on myear.passkeys, myear.posts, myear.visits, myear.cache to myear_runtime;
grant select, insert, update(patient) on myear.slots to myear_runtime;
grant select, insert(email,password,role,google_subject), update(google_subject) on myear.users to myear_runtime;
grant usage on all sequences in schema myear to myear_runtime;
do $$
declare tab text;
begin
  foreach tab in array array['users','passkeys','slots','visits','posts','cache'] loop
    execute format('alter table myear.%I enable row level security',tab);
    execute format('create policy runtime on myear.%I to myear_runtime using (true) with check (true)',tab);
  end loop;
end $$;
create policy register_member on myear.users as restrictive for insert to myear_runtime with check (role='member');
