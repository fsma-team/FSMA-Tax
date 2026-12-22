-- 19-v25.sql : v25 (khách gửi giấy tờ lên Dropbox). Chạy 1 lần trong Supabase SQL Editor (chạy lại nhiều lần không sao).
-- Từ v24.2 server không tự tạo bảng, nên phải chạy file này TRƯỚC khi deploy v25.

-- Mỗi link upload. Khách có hẹn: token = token của hẹn (/b/<mã> và /u/<mã> cùng 1 mã). Khách không hẹn: mã riêng, kind = 'online'.
create table if not exists upload_links (
  token           text primary key,
  kind            text not null check (kind in ('appt','online')),
  client          text not null default '',
  phone           text not null default '',
  email           text not null default '',
  folder          text not null default '',         -- tên folder trong Dropbox (tạo lúc khách upload lần đầu)
  created_at      timestamptz not null default now(), -- online: ngày nhân viên tạo link (= "ngày hỏi")
  expires_at      timestamptz not null,             -- hẹn: giờ hẹn + 30 ngày · online: ngày tạo + 30 ngày
  sent_via        text,                             -- 'Texted' | 'Emailed' (chỉ online)
  created_by      text,
  first_upload_at timestamptz,
  last_upload_at  timestamptz,
  nfiles          int not null default 0             -- tổng số file khách từng gửi (không giảm khi xóa file) -> huy hiệu kẹp giấy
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

select 'v25 update done';
