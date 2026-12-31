-- Opt-in social space. Accounts and old board posts remain separate.
create table myear.profiles (
  owner integer primary key references myear.users on delete cascade,
  handle text not null unique, bio text not null, private boolean not null,
  created integer not null
);
create table myear.social_items (
  id serial primary key, owner integer not null references myear.profiles on delete cascade,
  kind text not null check (kind in ('post','story','clip','reply','message')),
  body text not null, mime text, media text,
  peer integer references myear.profiles on delete cascade,
  parent integer references myear.social_items on delete cascade,
  created integer not null,
  check ((kind='message') = (peer is not null)),
  check ((kind='reply') = (parent is not null))
);
create index social_author on myear.social_items(owner,id);
create index social_thread on myear.social_items(parent,id);
create index social_recipient on myear.social_items(peer,id);
create index social_kind on myear.social_items(kind,id);
create table myear.social_edges (
  key text primary key, owner integer not null references myear.profiles on delete cascade,
  peer integer not null references myear.profiles on delete cascade,
  action text not null check (action in ('like','save','report','follow','request','block')),
  item integer references myear.social_items on delete cascade,
  created integer not null
);
create index social_target on myear.social_edges(peer,action,created);
create index social_actor on myear.social_edges(owner,action,created);
create index social_item on myear.social_edges(item,action);
do $$
declare tab text;
begin
  foreach tab in array array['profiles','social_items','social_edges'] loop
    execute format('alter table myear.%I enable row level security',tab);
    execute format('revoke all on myear.%I from public, anon, authenticated',tab);
    execute format('grant select, insert, update, delete on myear.%I to myear_runtime',tab);
    execute format('create policy runtime on myear.%I to myear_runtime using (true) with check (true)',tab);
  end loop;
end $$;
grant usage on sequence myear.social_items_id_seq to myear_runtime;
