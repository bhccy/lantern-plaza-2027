-- 0003_profanity.sql — 닉네임·소원 문구 비속어/성적 표현 필터 (서버 측)
-- 0001_init.sql, 0002_gender_ranking.sql 이후에 실행한다. 여러 번 실행해도 안전하다.
--
-- 클라이언트(src/lib/profanity.ts)와 같은 취지로, 띄어쓰기·숫자·기호 삽입,
-- 대소문자, 전각 문자, 호환 자모(ㅅ+ㅣ), leet 치환(0→o, 1→i, @→a …) 같은
-- 변형 우회를 정규화한 뒤 blocked_words 와 대조한다.

-- ── 1. 검사용 정규화 ─────────────────────────────────────
-- NFKC 정규화 → 소문자 → (옵션) leet 치환 → 자모 단독 모음 제거 → 문자만 남김
create or replace function public.normalize_text(p_text text, p_leet boolean default false)
returns text
language sql
immutable
as $$
  select regexp_replace(
           regexp_replace(
             translate(
               lower(normalize(coalesce(p_text, ''), NFKC)),
               case when p_leet then '0123456789@$!|' else '0123456789' end,
               case when p_leet then 'oieasgbtgasii' else '' end
             ),
             '[ㅏ-ㅣ]', '', 'g'
           ),
           '[^a-z가-힣ㄱ-ㅎᄀ-ᅵ]', '', 'g'
         );
$$;

-- ── 2. 금칙어 포함 여부 ───────────────────────────────────
create or replace function public.contains_blocked(p_text text)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_compact text;
  v_leet    text;
  v_latin   text;
  w         text;
begin
  if p_text is null or btrim(p_text) = '' then
    return false;
  end if;

  -- 링크·광고 유도 (원문 기준)
  if lower(p_text) ~ '(https?://|www\.|[a-z0-9-]+\.(com|net|org|kr|io|me|ly|co|shop|store|link)\y)' then
    return true;
  end if;

  v_compact := public.normalize_text(p_text, false);
  v_leet    := public.normalize_text(p_text, true);
  -- 영어 단어는 띄어쓰기 경계로 검사한다 (class ≠ ass, Sussex ≠ sex)
  v_latin   := ' ' || regexp_replace(lower(normalize(p_text, NFKC)), '[^a-z0-9]+', ' ', 'g') || ' ';

  for w in select public.normalize_text(word, false) from public.blocked_words loop
    if w is null or w = '' then
      continue;
    end if;
    -- 구분자·숫자·기호를 없앤 압축 문자열에서 부분 일치 (f.u.c.k, 씨.발 …)
    if position(w in v_compact) > 0 or position(w in v_leet) > 0 then
      return true;
    end if;
    -- 영어는 단어 경계에서 시작하는 경우도 차단 (fucking, bitches …)
    if w ~ '^[a-z]+$' and v_latin like '% ' || w || '%' then
      return true;
    end if;
  end loop;

  return false;
end $$;

-- ── 3. 소원 생성 — 닉네임·문구 모두 금칙어 차단 ─────────────
drop function if exists public.create_wish(text, text, text, int, real, real, text, text);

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
  if public.contains_blocked(v_nick) or public.contains_blocked(v_msg) then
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
grant execute on function public.contains_blocked(text) to anon, authenticated;

-- ── 4. 금칙어 시드 ───────────────────────────────────────
-- 정규화하면 매칭되지 않는 예전 항목 정리
delete from public.blocked_words where word in ('www.', '.com', 'dm');

insert into public.blocked_words (word) values
  -- 광고·홍보·연락 유도
  ('http'), ('https'), ('카톡'), ('카카오톡'), ('오픈채팅'), ('텔레그램'), ('디엠'),
  ('인스타'), ('팔로우'), ('구독'), ('광고'), ('홍보'), ('판매'), ('대출'),
  ('금리'), ('투자'), ('주식'), ('코인'), ('비트코인'), ('도박'), ('스포츠토토'),
  ('성인'), ('조건만남'), ('원조교제'), ('알바'), ('고수익'), ('부업'), ('재택알바'),
  -- 욕설·비하
  ('씨발'), ('시발'), ('씨이발'), ('시이발'), ('씨빨'), ('시빨'), ('씹'),
  ('좆'), ('좃'), ('병신'), ('븅신'), ('지랄'), ('개새끼'), ('새끼'),
  ('미친놈'), ('미친년'), ('엠창'), ('꺼져'), ('닥쳐'), ('졸라'), ('존나'),
  ('엿먹'), ('빡대가리'), ('등신'),
  ('ㅅㅂ'), ('ㅆㅂ'), ('ㅂㅅ'), ('ㅈㄹ'), ('ㅁㅊ'),
  -- 성적 표현·은어
  ('섹스'), ('섹쓰'), ('야스'), ('야동'), ('야설'), ('자위'), ('오르가즘'),
  ('포르노'), ('딜도'), ('애널'), ('정액'), ('음경'), ('음부'), ('질내사정'),
  ('구강성교'), ('창녀'), ('걸레'), ('강간'), ('성폭행'), ('성추행'), ('매춘'),
  -- 영어 비속어·성적 표현 (단어 경계 검사)
  ('fuck'), ('shit'), ('bitch'), ('asshole'), ('bastard'), ('dick'),
  ('pussy'), ('cunt'), ('sex'), ('sexy'), ('porn'), ('penis'), ('vagina'),
  ('blowjob'), ('handjob'), ('slut'), ('whore'), ('rape'), ('nigger'), ('faggot'),
  ('dildo'), ('orgasm')
on conflict (word) do nothing;
