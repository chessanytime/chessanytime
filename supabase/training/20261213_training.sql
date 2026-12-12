-- Additive migration. The existing attempt/XP tables and grading routines remain unchanged.
create table if not exists public.ca_puzzle_revision (
  player_id text not null references public.ca_players(lichess_id) on delete cascade,
  puzzle_id text not null,
  source_attempt uuid not null references public.ca_puzzle_attempts(id) on delete cascade,
  stage integer not null default 0 check(stage between 0 and 3),
  due_at timestamptz not null,
  reviewed_at timestamptz not null default now(),
  primary key(player_id,puzzle_id)
);
alter table public.ca_puzzle_revision enable row level security;
revoke all on public.ca_puzzle_revision from public, anon, authenticated;
grant select, insert, update, delete on public.ca_puzzle_revision to service_role;
create index if not exists ca_attempt_player_started_idx on public.ca_puzzle_attempts(player_id,started_at desc);
create or replace function public.ca_training_selection(p_player text)
returns jsonb language sql stable security invoker set search_path = '' as $$
 select jsonb_build_object(
 'excluded',(select coalesce(jsonb_agg(distinct puzzle_id),'[]'::jsonb) from public.ca_puzzle_attempts where player_id=p_player and started_at>=now()-interval '30 days'),
 'weaknesses',(select coalesce(jsonb_agg(to_jsonb(t)),'[]'::jsonb) from (
  select theme,count(*) as attempts,count(*) filter(where status='correct' and hints=0) as correct
  from (select themes,status,hints from public.ca_puzzle_attempts where player_id=p_player and status not in ('active','abandoned') and started_at>=now()-interval '90 days' order by started_at desc limit 1000) a
  cross join lateral unnest(a.themes) as theme
  group by theme having count(*)>=3 order by (count(*) filter(where status='correct' and hints=0)+2.0)/(count(*)+4.0),count(*) desc limit 40
 ) t)
 );
$$;
revoke all on function public.ca_training_selection(text) from public, anon, authenticated;
grant execute on function public.ca_training_selection(text) to service_role;
-- Keep review eligibility tied to the latest graded, missed or assisted attempt.
create or replace function public.ca_training_revision(p_player text)
returns jsonb language sql stable security invoker set search_path = '' as $$
 select coalesce(jsonb_agg(to_jsonb(q) order by q.due_at),'[]'::jsonb) from (
 select a.puzzle_id,a.fen,a.solution,a.puzzle_rating,a.themes,a.id as source_attempt,
 case when r.source_attempt=a.id then r.stage else 0 end as stage,
 case when r.source_attempt=a.id then r.due_at else a.finished_at+interval '1 day' end as due_at
 from (select distinct on(puzzle_id) id,puzzle_id,fen,solution,puzzle_rating,themes,status,hints,finished_at
       from public.ca_puzzle_attempts where player_id=p_player and status not in ('active','abandoned') and finished_at is not null
       order by puzzle_id,finished_at desc,id desc) a
 left join public.ca_puzzle_revision r on r.player_id=p_player and r.puzzle_id=a.puzzle_id
 where a.status in ('gave_up','solved_after_mistake') or (a.status='correct' and a.hints>0)
 order by due_at limit 100
 ) q;
$$;
revoke all on function public.ca_training_revision(text) from public, anon, authenticated;
grant execute on function public.ca_training_revision(text) to service_role;
create or replace function public.ca_training_review_result(p_player text,p_puzzle text,p_source uuid,p_clean boolean)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare a record; r record; next_stage integer; due timestamptz;
begin
 -- Serialize revision updates for this player/puzzle, including the first insert.
 perform pg_advisory_xact_lock(hashtextextended(p_player||':'||p_puzzle,0));
 select id,status,hints,finished_at into a from public.ca_puzzle_attempts
 where player_id=p_player and puzzle_id=p_puzzle and status not in ('active','abandoned') and finished_at is not null
 order by finished_at desc,id desc limit 1;
 if not found or a.id<>p_source or not (a.status in ('gave_up','solved_after_mistake') or (a.status='correct' and a.hints>0)) then
  return jsonb_build_object('ok',false,'reason','not_eligible');
 end if;
 select * into r from public.ca_puzzle_revision where player_id=p_player and puzzle_id=p_puzzle;
 if found and r.source_attempt=a.id then
  if r.due_at>now() then return jsonb_build_object('ok',true,'early',true,'stage',r.stage,'due_at',r.due_at); end if;
  next_stage=case when p_clean then least(3,r.stage+1) else 0 end;
 else
  if a.finished_at+interval '1 day'>now() then return jsonb_build_object('ok',true,'early',true,'stage',0,'due_at',a.finished_at+interval '1 day'); end if;
  next_stage=case when p_clean then 1 else 0 end;
 end if;
 due=now()+make_interval(days=>case next_stage when 0 then 1 when 1 then 3 when 2 then 7 else 30 end);
 insert into public.ca_puzzle_revision(player_id,puzzle_id,source_attempt,stage,due_at,reviewed_at)
 values(p_player,p_puzzle,a.id,next_stage,due,now())
 on conflict(player_id,puzzle_id) do update set source_attempt=excluded.source_attempt,stage=excluded.stage,due_at=excluded.due_at,reviewed_at=excluded.reviewed_at;
 return jsonb_build_object('ok',true,'stage',next_stage,'due_at',due);
end;
$$;
revoke all on function public.ca_training_review_result(text,text,uuid,boolean) from public, anon, authenticated;
grant execute on function public.ca_training_review_result(text,text,uuid,boolean) to service_role;
