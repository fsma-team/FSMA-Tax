// generated from sql/16-v24.sql (table part only, keep in sync). Safe to run many times.
export const SCHEMA_V24 = `
alter table bookings add column if not exists email text not null default '';

create table if not exists booking_changes (
  id       bigserial primary key,
  token    text not null,
  kind     text not null,              -- cancel | name | phone | email | callback | callback_undo
  cal      text, day date, slot text,
  client   text not null default '',
  before   text not null default '',
  after    text not null default '',
  snapshot jsonb,                      -- the whole booking before a cancel (to rebuild it if needed)
  at       timestamptz not null default now(),
  seen_at  timestamptz,
  seen_by  text
);
create index if not exists booking_changes_token_idx on booking_changes(token);
create index if not exists booking_changes_unseen_idx on booking_changes(at) where seen_at is null;
alter table booking_changes enable row level security;

create table if not exists public_hits (token text not null, at timestamptz not null default now());
create index if not exists public_hits_idx on public_hits(token, at);
alter table public_hits enable row level security;

create table if not exists passkeys (
  id          bigserial primary key,
  user_id     int not null references users(id) on delete cascade,
  cred_id     text not null unique,
  public_key  text not null,
  counter     bigint not null default 0,
  transports  text not null default '',
  name        text not null default '',
  created_at  timestamptz not null default now(),
  last_used_at timestamptz
);
alter table passkeys enable row level security;

create table if not exists backup_codes (
  id        bigserial primary key,
  user_id   int not null references users(id) on delete cascade,
  code_hash text not null,
  used_at   timestamptz,
  created_at timestamptz not null default now()
);
alter table backup_codes enable row level security;

create table if not exists mfa_tickets (
  token_hash text primary key,
  user_id    int not null references users(id) on delete cascade,
  challenge  text not null default '',
  tries      int not null default 0,
  expires_at timestamptz not null
);
alter table mfa_tickets enable row level security;

create table if not exists trusted_devices (
  token_hash text primary key,
  user_id    int not null references users(id) on delete cascade,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
alter table trusted_devices enable row level security;
`;
