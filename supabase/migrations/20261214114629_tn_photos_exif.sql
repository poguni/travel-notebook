-- 사진 촬영 정보: 카메라 기종, 촬영 설정, 촬영 위치 (사진 파일의 EXIF는 계속 지우고 이 칸에만 저장)
alter table public.tn_photos
  add column camera text check (char_length(camera) <= 80),
  add column f_number real check (f_number > 0),
  add column exposure_time real check (exposure_time > 0),
  add column iso int check (iso > 0),
  add column lat double precision check (lat between -90 and 90),
  add column lng double precision check (lng between -180 and 180),
  add constraint tn_photos_lat_lng_pair check ((lat is null) = (lng is null));
