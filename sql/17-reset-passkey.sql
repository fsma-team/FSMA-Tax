-- CHỈ chạy khi admin mất cả passkey lẫn mã dự phòng và admin kia cũng không vào được.
-- Đổi TEN_DANG_NHAP thành username của người đó rồi bấm Run. Lần đăng nhập sau web sẽ cho đăng ký passkey mới.
do $$
declare uid int;
begin
  select id into uid from users where lower(username) = lower('TEN_DANG_NHAP');
  if uid is null then raise exception 'Không có username này'; end if;
  delete from passkeys where user_id = uid;
  delete from backup_codes where user_id = uid;
  delete from trusted_devices where user_id = uid;
  delete from sessions where user_id = uid;
end $$;
