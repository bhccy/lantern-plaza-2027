-- 0001_init.sql — 온라인 소원 등불 · 새해 해돋이 광장 (MVP)
-- Supabase 대시보드 > SQL Editor 에 이 파일 전체를 그대로 붙여 실행한다.

create extension if not exists pgcrypto;

create table public.wishes (
  id            uuid primary key default gen_random_uuid(),
  nickname      text not null check (char_length(btrim(nickname)) between 1 and 12),
  message       text not null check (char_length(btrim(message)) between 2 and 60),
  lantern_color text not null default 'amber'
                check (lantern_color in ('amber','rose','jade','azure','violet')),
  avatar_seed   int  not null default 0,
  x             real not null check (x between 0 and 1),
  y             real not null check (y between 0 and 1),
  cheers        int  not null default 0 check (cheers >= 0),
  device_id     text not null,
  created_at    timestamptz not null default now(),
  expires_at    timestamptz not null default now() + interval '30 days'
);
create index wishes_recent_idx on public.wishes (created_at desc);
create index wishes_device_idx on public.wishes (device_id, created_at desc);

create table public.cheers (
  id         uuid primary key default gen_random_uuid(),
  wish_id    uuid not null references public.wishes(id) on delete cascade,
  device_id  text not null,
  created_at timestamptz not null default now(),
  unique (wish_id, device_id)
);

create table public.blocked_words (
  word text primary key
);

-- RLS: 읽기만 공개, 쓰기는 아래 RPC 로만
alter table public.wishes enable row level security;
alter table public.cheers enable row level security;
alter table public.blocked_words enable row level security;

create policy wishes_read on public.wishes for select using (true);
create policy cheers_read on public.cheers for select using (true);
create policy blocked_read on public.blocked_words for select using (false);

revoke insert, update, delete on public.wishes from anon, authenticated;
revoke insert, update, delete on public.cheers from anon, authenticated;

-- 소원 생성 (rate limit + 금칙어 + 중복 방지)
create or replace function public.create_wish(
  p_nickname text, p_message text, p_lantern_color text,
  p_avatar_seed int, p_x real, p_y real, p_device_id text
) returns public.wishes
language plpgsql security definer set search_path = public as $$
declare
  v_recent int;
  v_dup int;
  v_row public.wishes;
  v_msg text := btrim(p_message);
  v_nick text := btrim(p_nickname);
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

  insert into public.wishes (nickname, message, lantern_color, avatar_seed, x, y, device_id)
  values (v_nick, v_msg, p_lantern_color, coalesce(p_avatar_seed, 0),
          least(greatest(p_x, 0), 1), least(greatest(p_y, 0), 1), p_device_id)
  returning * into v_row;
  return v_row;
end $$;

-- 응원 불꽃 (중복은 조용히 무시하고 현재 카운트 반환)
create or replace function public.cheer_wish(p_wish_id uuid, p_device_id text)
returns int
language plpgsql security definer set search_path = public as $$
declare v_count int;
begin
  insert into public.cheers (wish_id, device_id)
  values (p_wish_id, p_device_id)
  on conflict (wish_id, device_id) do nothing;

  update public.wishes w
     set cheers = (select count(*) from public.cheers c where c.wish_id = w.id)
   where w.id = p_wish_id;

  select cheers into v_count from public.wishes where id = p_wish_id;
  return coalesce(v_count, 0);
end $$;

grant execute on function public.create_wish(text, text, text, int, real, real, text) to anon;
grant execute on function public.cheer_wish(uuid, text) to anon;

-- 금칙어 시드 (욕설·광고·URL 유도)
insert into public.blocked_words (word) values
  ('http'), ('https'), ('www.'), ('.com'), ('카톡'), ('카카오톡'), ('오픈채팅'), ('텔레그램'),
  ('디엠'), ('인스타'), ('팔로우'), ('구독'), ('광고'), ('홍보'), ('판매'), ('대출'),
  ('금리'), ('투자'), ('주식'), ('코인'), ('비트코인'), ('도박'), ('토토'), ('성인'),
  ('조건만남'), ('알바'), ('고수익'), ('부업'), ('재택'), ('씨발'), ('시발'), ('병신'),
  ('지랄'), ('좆'), ('새끼'), ('꺼져'), ('죽어'), ('닥쳐')
on conflict (word) do nothing;

-- 만료 정리 (Supabase pg_cron 사용 시)
-- select cron.schedule('purge-wishes', '0 4 * * *',
--   $$delete from public.wishes where expires_at < now()$$);
