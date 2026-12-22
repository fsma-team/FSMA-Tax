// v25: upload tables (keep in sync with sql/19-v25.sql). Only used when AUTO_MIGRATE=1.
export const SCHEMA_V25 = `
create table if not exists upload_links (
  token           text primary key,
  kind            text not null check (kind in ('appt','online')),
  client          text not null default '',
  phone           text not null default '',
  email           text not null default '',
  folder          text not null default '',         
  created_at      timestamptz not null default now(), 
  expires_at      timestamptz not null,             
  sent_via        text,                             
  created_by      text,
  first_upload_at timestamptz,
  last_upload_at  timestamptz,
  nfiles          int not null default 0             
);
create index if not exists upload_links_last_idx on upload_links(last_upload_at);
create index if not exists upload_links_wait_idx on upload_links(created_at) where first_upload_at is null;
alter table upload_links enable row level security;
create table if not exists upload_files (
  id    bigserial primary key,
  token text not null references upload_links(token) on delete cascade,
  name  text not null,
  size  bigint not null default 0,
  at    timestamptz not null default now()
);
create index if not exists upload_files_token_idx on upload_files(token);
alter table upload_files enable row level security;
create table if not exists upload_notes (
  id    bigserial primary key,
  token text not null references upload_links(token) on delete cascade,
  text  text not null,
  at    timestamptz not null default now()
);
create index if not exists upload_notes_token_idx on upload_notes(token);
alter table upload_notes enable row level security;
`;
