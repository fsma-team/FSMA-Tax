-- 18-v24.2.sql : v24.2 (security audit 2026-12-18). Chạy 1 lần trong Supabase SQL Editor (chạy lại nhiều lần không sao).
-- Từ v24.2 server KHÔNG còn tự tạo bảng lúc có request (xem addendum-v24.2.md, mục P4). File này gom mọi thứ v24.2 cần.

-- T3: giới hạn đăng nhập theo IP + username
create table if not exists login_throttle (
  k     text primary key,          -- 'u|ip|username' hoặc 'a|ip'
  fails int not null default 0,
  level int not null default 0,
  until timestamptz,
  at    timestamptz not null default now()
);
alter table login_throttle enable row level security;

-- Các bảng cũ mà server từng tự tạo (nếu đã chạy 12-v21 / 14-v21.4 / 16-v24 thì không có gì thay đổi)
create table if not exists horoscopes (sign text not null, day date not null, text text not null default '', url text, fetched_at timestamptz not null default now(), primary key (sign, day));
alter table horoscopes enable row level security;
create table if not exists pr_rep_mode (business_id int not null references pr_businesses(id) on delete cascade, year int not null,
  q smallint not null check (q between 1 and 4), mode char(1) not null check (mode in ('M','Q')), primary key (business_id, year, q));
alter table pr_rep_mode enable row level security;

select 'v24.2 update done';
