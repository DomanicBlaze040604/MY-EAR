-- Private application tables. Only the MY-EAR API may access them.
create table myear.circles (
 id serial primary key, owner integer not null references myear.profiles on delete cascade,
 name text not null, created integer not null
);
create table myear.circle_members (
 circle integer references myear.circles on delete cascade,
 member integer references myear.profiles on delete cascade,
 accepted boolean not null, primary key (circle,member)
);
create index circle_inbox on myear.circle_members(member,circle);
create table myear.circle_messages (
 id serial primary key, circle integer not null references myear.circles on delete cascade,
 author integer not null references myear.profiles on delete cascade,
 body text not null, created integer not null
);
create index circle_history on myear.circle_messages(circle,id);
create table myear.broadcasts (
 id serial primary key, owner integer not null unique references myear.profiles on delete cascade,
 title text not null, expires integer not null
);
create index on myear.broadcasts(expires);
create table myear.audience (
 id serial primary key, stream integer not null references myear.broadcasts on delete cascade,
 viewer integer not null references myear.profiles on delete cascade, expires integer not null,
 offer text, answer text, unique(stream,viewer)
);
create table myear.push_keys (id integer primary key check(id=1), pem text not null);
create table myear.push_devices (
 endpoint text primary key, owner integer not null references myear.profiles on delete cascade
);
create index on myear.push_devices(owner);
do $$
declare tab text;
begin
 foreach tab in array array['circles','circle_members','circle_messages','broadcasts','audience','push_keys','push_devices'] loop
   execute format('alter table myear.%I enable row level security',tab);
   execute format('revoke all on myear.%I from public, anon, authenticated',tab);
   execute format('grant select, insert, update, delete on myear.%I to myear_runtime',tab);
   execute format('create policy api_only on myear.%I to myear_runtime using (true) with check (true)',tab);
 end loop;
end $$;
revoke update,delete on myear.push_keys from myear_runtime;
grant usage on sequence myear.circles_id_seq, myear.circle_messages_id_seq,
 myear.broadcasts_id_seq,myear.audience_id_seq to myear_runtime;
