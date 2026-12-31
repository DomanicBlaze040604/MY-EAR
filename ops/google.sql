-- Run once as owner for pre-existing Supabase projects. No tokens are stored.
alter table myear.users add column if not exists google_subject varchar(64) unique;
grant insert (google_subject), update (google_subject) on myear.users to myear_runtime;
