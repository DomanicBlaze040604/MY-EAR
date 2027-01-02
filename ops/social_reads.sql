-- One private high-water mark per reader and sender. A deleted message
-- must not reset the cursor and bring old notifications back.
create table myear.social_reads (
  reader integer references myear.profiles on delete cascade,
  sender integer references myear.profiles on delete cascade,
  through_id integer not null check (through_id > 0),
  primary key (reader,sender),
  check (reader <> sender)
);
alter table myear.social_reads enable row level security;
revoke all on myear.social_reads from public, anon, authenticated;
grant select, insert, update(through_id) on myear.social_reads to myear_runtime;
create policy api_only on myear.social_reads to myear_runtime using (true) with check (true);
create index social_direct_history on myear.social_items(peer,owner,id) where kind='message';
