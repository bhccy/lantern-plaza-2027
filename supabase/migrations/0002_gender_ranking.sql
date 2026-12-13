-- 0002_gender_ranking.sql — 캐릭터 성별 + 응원 불꽃 랭킹 + 내 소원 조회
-- 0001_init.sql 을 먼저 실행한 뒤, Supabase 대시보드 > SQL Editor 에서 이 파일 전체를 실행한다.
-- 여러 번 실행해도 안전하도록 작성했다.

-- ── 1. 캐릭터 성별 ────────────────────────────────────────
alter table public.wishes
  add column if not exists avatar_gender text not null default 'female';

alter table public.wishes drop constraint if exists wishes_avatar_gender_check;
alter table public.wishes
  add constraint wishes_avatar_gender_check check (avatar_gender in ('female', 'male'));

-- ── 2. 소원 생성 RPC — 성별 인자 추가 ─────────────────────
drop function if exists public.create_wish(text, text, text, int, real, real, text);

create or replace function public.create_wish(
  p_nickname text, p_message text, p_lantern_color text,
  p_avatar_seed int, p_x real, p_y real, p_device_id text,
  p_avatar_gender text default 'female'
) returns public.wishes
language plpgsql security definer set search_path = public as $$
declare
  v_recent int;
  v_dup int;
  v_row public.wishes;
  v_msg text := btrim(p_message);
  v_nick text := btrim(p_nickname);
  v_gender text := case when p_avatar_gender = 'male' then 'male' else 'female' end;
begin
  if char_length(v_nick) not between 1 and 12 then raise exception 'invalid_nickname'; end if;
  if char_length(v_msg) not between 2 and 60 then raise exception 'invalid_message'; end if;
  if exists (select 1 from public.blocked_words b where v_msg ilike '%' || b.word || '%') then
    raise exception 'blocked_word';
  end if;

  select count(*) into v_recent from public.wishes
   where device_id = p_device_id and created_at > now() - interval '1 hour';
  if v_recent >= 3 then raise exception 'rate_limited'; end if;

  -- 하루 3개(사용자 체감 기준, KST 자정 리셋) 상한
  select count(*) into v_recent from public.wishes
   where device_id = p_device_id
     and created_at >= (date_trunc('day', now() at time zone 'Asia/Seoul') at time zone 'Asia/Seoul');
  if v_recent >= 3 then raise exception 'rate_limited'; end if;

  -- 같은 문구 24시간 내 중복 금지
  select count(*) into v_dup from public.wishes
   where device_id = p_device_id and message = v_msg and created_at > now() - interval '24 hours';
  if v_dup > 0 then raise exception 'duplicate_message'; end if;

  insert into public.wishes (nickname, message, lantern_color, avatar_seed, avatar_gender, x, y, device_id)
  values (v_nick, v_msg, p_lantern_color, coalesce(p_avatar_seed, 0), v_gender,
          least(greatest(p_x, 0), 1), least(greatest(p_y, 0), 1), p_device_id)
  returning * into v_row;
  return v_row;
end $$;

grant execute on function public.create_wish(text, text, text, int, real, real, text, text) to anon, authenticated;

-- ── 3. 응원 불꽃 랭킹 ─────────────────────────────────────
create index if not exists wishes_cheers_idx on public.wishes (cheers desc, created_at asc);

drop function if exists public.wish_ranking(int);

create or replace function public.wish_ranking(p_limit int default 20)
returns table (
  place int,
  id uuid,
  nickname text,
  message text,
  lantern_color text,
  avatar_seed int,
  avatar_gender text,
  cheers int,
  created_at timestamptz
)
language sql security definer set search_path = public stable as $$
  select (row_number() over (order by w.cheers desc, w.created_at asc))::int as place,
         w.id, w.nickname, w.message, w.lantern_color, w.avatar_seed, w.avatar_gender,
         w.cheers, w.created_at
    from public.wishes w
   where w.expires_at > now()
   order by w.cheers desc, w.created_at asc
   limit least(coalesce(p_limit, 20), 100);
$$;

grant execute on function public.wish_ranking(int) to anon, authenticated;

-- ── 4. 내 소원 조회 (기기 ID 기준) ────────────────────────
drop function if exists public.my_wishes(text);

create or replace function public.my_wishes(p_device_id text)
returns table (
  id uuid,
  nickname text,
  message text,
  lantern_color text,
  avatar_seed int,
  avatar_gender text,
  x real,
  y real,
  cheers int,
  created_at timestamptz
)
language sql security definer set search_path = public stable as $$
  select w.id, w.nickname, w.message, w.lantern_color, w.avatar_seed, w.avatar_gender,
         w.x, w.y, w.cheers, w.created_at
    from public.wishes w
   where w.device_id = p_device_id
     and w.expires_at > now()
   order by w.created_at desc
   limit 50;
$$;

grant execute on function public.my_wishes(text) to anon, authenticated;

-- ── 5. Data API 권한 (프로젝트 기본 권한 설정과 무관하게 동작하도록) ──
grant select on public.wishes to anon, authenticated;
grant select on public.cheers to anon, authenticated;

-- ── 6. 실시간 구독 (등불 추가·불꽃 수 갱신) ─────────────────
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
     where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'wishes'
  ) then
    alter publication supabase_realtime add table public.wishes;
  end if;
  if not exists (
    select 1 from pg_publication_tables
     where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'cheers'
  ) then
    alter publication supabase_realtime add table public.cheers;
  end if;
end $$;
