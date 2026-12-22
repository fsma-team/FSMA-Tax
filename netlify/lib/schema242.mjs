// v24.2: login_throttle (keep in sync with sql/18-v24.2.sql). Only used when AUTO_MIGRATE=1.
export const SCHEMA_V242 = `
create table if not exists login_throttle (
  k text primary key, fails int not null default 0, level int not null default 0, until timestamptz, at timestamptz not null default now()
);
alter table login_throttle enable row level security;
`;
