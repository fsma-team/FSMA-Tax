# Phục hồi thử bản backup Pub Club

File backup (vd `pubclub-2026-11-07.sql.gz.gpg`, ~19 MB) = database xuất ra dạng SQL, nén gzip, **khóa bằng mật khẩu (GPG, AES-256)**.
Không có mật khẩu đó thì không ai mở được file, kể cả mình. Đó là điều tốt, nhưng cũng có nghĩa: **mất mật khẩu backup = backup vô dụng.**

> Trước hết: mật khẩu backup là cái đã dán vào GitHub > repo backup > Settings > Secrets (vd `BACKUP_PASSPHRASE`).
> GitHub **không cho xem lại** secret. Nếu anh chưa cất mật khẩu đó ở chỗ khác (password manager / giấy trong két), hãy tạo mật khẩu mới,
> cất lại cẩn thận, rồi cập nhật secret trên GitHub - các bản backup từ hôm sau sẽ dùng mật khẩu mới.
> Cất chung chỗ: **ENC_KEY** và **CHAT_PEPPER** (Netlify). Backup có rồi mà mất ENC_KEY thì SSN / DOB / địa chỉ vẫn không đọc được.

## Mức 1 - Kiểm tra backup mở được (10 phút, làm mỗi tháng)
1. Cài **Gpg4win** (gpg4win.org) - hoặc dùng Git Bash nếu máy có Git (đã có sẵn `gpg`).
2. Mở PowerShell / Git Bash trong thư mục có file backup, chạy:
   ```
   gpg --output pubclub.sql.gz --decrypt pubclub-2026-11-07.sql.gz.gpg
   ```
   Gõ mật khẩu backup. Không báo lỗi = mật khẩu đúng, file còn nguyên.
3. Giải nén `pubclub.sql.gz` bằng 7-Zip → ra `pubclub.sql`.
4. Mở `pubclub.sql` bằng Notepad++ / VS Code (file lớn): dòng đầu ghi `-- Dumped by pg_dump version ...` (ghi lại số version),
   tìm (Ctrl+F) `COPY public.clients` hoặc `INSERT INTO public.clients` → phải thấy dữ liệu khách ngay bên dưới.
5. Xong thì **xóa** `pubclub.sql` và `pubclub.sql.gz` (file này là dữ liệu khách KHÔNG khóa).

## Mức 2 - Phục hồi thật vào 1 database thử (30-45 phút, làm 1 lần mỗi quý)
1. Supabase > **New project** tên `pubclub-restore-test` (Free, region giống project thật). Đặt Database password mới, ghi lại.
2. Cài **psql**: postgresql.org/download/windows > installer > chỉ chọn **Command Line Tools**.
   Chọn version **bằng hoặc mới hơn** số "pg_dump version" ở Mức 1 bước 4.
3. Project thử > SQL Editor > chạy:
   ```sql
   create schema if not exists extensions;
   create extension if not exists unaccent schema extensions;
   create extension if not exists pg_trgm schema extensions;
   ```
4. Project thử > **Connect** > **Session pooler** > copy chuỗi `postgresql://postgres.xxxx:[YOUR-PASSWORD]@...pooler.supabase.com:5432/postgres` (thay [YOUR-PASSWORD]).
5. PowerShell, trong thư mục có `pubclub.sql`:
   ```
   psql "CHUỖI-Ở-BƯỚC-4" -v ON_ERROR_STOP=0 -f pubclub.sql > restore-log.txt 2>&1
   ```
6. Mở `restore-log.txt`, tìm chữ `ERROR`:
   - `already exists` (schema, extension, role…) → **bình thường**, bỏ qua.
   - Lỗi khác (vd `relation ... does not exist`, `COPY ... failed`) → gửi Claude **chỉ các dòng bắt đầu bằng `psql:... ERROR`** (đừng gửi cả file: có thể có dữ liệu khách).
7. So số dòng: chạy câu này ở SQL Editor của **project thật** và **project thử**, hai bên phải giống nhau (khác vài dòng của hôm nay là bình thường):
   ```sql
   select (select count(*) from clients) clients, (select count(*) from persons) persons, (select count(*) from notes) notes,
          (select count(*) from policies) policies, (select count(*) from mc_folders) mc_folders, (select count(*) from mc_apps) mc_apps,
          (select count(*) from delegate) trang, (select count(*) from users) users;
   ```
8. Kiểm tra SSN còn đọc được: chạy ở project thử
   `select left(ssn_enc, 3) from persons where ssn_enc is not null limit 1;` → phải ra `v1:`
   (chỉ đọc được bằng đúng ENC_KEY - trang Settings > Security của web thật có dòng "The encryption key opens the saved data: OK").
9. Xong: project thử > Settings > General > **Delete project** (nó chứa dữ liệu khách thật). Xóa `pubclub.sql`, `pubclub.sql.gz`, `restore-log.txt`.

## Khi cần phục hồi thật (database chính bị hư / bị xóa)
Làm Mức 2 vào **project mới**, rồi Netlify > Site configuration > Environment variables: đổi `DATABASE_URL` (và `SUPABASE_URL`,
`SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_KEY` nếu dùng Chat / Storage) sang project mới, **giữ nguyên ENC_KEY và CHAT_PEPPER**, Deploy lại.
Hình / file (Chat, Tools & Docs) đã chuyển lên Supabase Storage thì không có trong file backup SQL (chỉ cái còn lưu trong database mới có).
