create schema tokilog_private;
revoke all on schema tokilog_private from public, anon, authenticated;
create table tokilog_private.config(singleton boolean primary key check(singleton),gate_hash text not null,root_hash text not null);
create table tokilog_private.managers(id uuid primary key default gen_random_uuid(),hash text unique not null,name text not null,team text not null,created_at timestamptz default now());
create table tokilog_private.members(token text primary key,num text not null check(num ~ '^[0-9]{6}$'),name text not null,team text not null,created_at timestamptz default now());
create table tokilog_private.records(id uuid primary key default gen_random_uuid(),stamp bigint not null,fix integer not null check(fix in (0,1)),num text not null,name text not null,team text not null,lat double precision not null check(lat between -90 and 90),lng double precision not null check(lng between -180 and 180),accuracy double precision not null check(accuracy>=0),address text not null,place text not null);
create index on tokilog_private.records(team,stamp desc);
create index on tokilog_private.records(stamp desc);
alter table tokilog_private.config enable row level security;
alter table tokilog_private.managers enable row level security;
alter table tokilog_private.members enable row level security;
alter table tokilog_private.records enable row level security;
create function public.tokilog(gate text,p jsonb) returns jsonb language plpgsql security definer set search_path=pg_catalog,tokilog_private as $$
declare
 action text:=p->>'op'; k text:=p->>'key'; t text:=p->>'team'; n text:=p->>'name'; code text;
 isroot boolean; current_team text; uname text; m members; r records; off integer;
begin
 select root_hash=encode(sha256(convert_to(k,'UTF8')),'hex') into isroot from config where gate_hash=encode(sha256(convert_to(gate,'UTF8')),'hex');
 if isroot is null then raise insufficient_privilege; end if;
 if action in ('info','stamp') then
 select * into m from members where token=k for share;
 if not found then return jsonb_build_object('error','この専用URLは無効です。管理者にご確認ください。'); end if;
 if action='info' then return to_jsonb(m)-'token'-'created_at'; end if;
 insert into records(stamp,fix,num,name,team,lat,lng,accuracy,address,place)
 values((p->>'stamp')::bigint,(p->>'fix')::integer,m.num,m.name,m.team,(p->>'lat')::float8,(p->>'lng')::float8,(p->>'accuracy')::float8,p->>'address',p->>'place') returning * into r;
 return to_jsonb(r);
 end if;
 if isroot then current_team:=''; uname:='管理者';
 else select a.team,a.name into current_team,uname from managers a where a.hash=encode(sha256(convert_to(k,'UTF8')),'hex') for share;
 if not found then return jsonb_build_object('error','管理者IDを確認してください'); end if;
 end if;
 if action='list' then
 off:=greatest(0,(p->>'offset')::integer);
 return jsonb_build_object('root',isroot,'user',jsonb_build_object('name',uname,'team',current_team),
 'members',coalesce((select jsonb_agg(x) from (select token,num,name,team from members where isroot or team=current_team order by created_at desc,token limit 250 offset off)x),'[]'),
 'records',coalesce((select jsonb_agg(x) from (select * from records where isroot or team=current_team order by stamp desc,id limit 250 offset off)x),'[]'),
 'managers',coalesce((select jsonb_agg(x) from (select id,name,team from managers where isroot order by created_at desc,id limit 250 offset off)x),'[]'));
 elsif action='remove' then
 delete from members where token=p->>'id' and (isroot or team=current_team);
 return '{}';
 elsif action='revoke' and isroot then
 delete from managers where id=(p->>'id')::uuid;
 return '{}';
 end if;
 if n is null or t is null or length(trim(n)) not between 1 and 60 or length(trim(t)) not between 1 and 60 or (not isroot and current_team<>t) then return jsonb_build_object('error','名前とグループを確認してください');end if;
 code:=replace(gen_random_uuid()::text,'-','');
 if action='issue' and p->>'num' ~ '^[0-9]{6}$' then
 insert into members(token,num,name,team) values(code,p->>'num',n,t);
 elsif action='manager' and isroot then
 insert into managers(hash,name,team) values(encode(sha256(convert_to(code,'UTF8')),'hex'),n,t);
 else return jsonb_build_object('error','操作できません'); end if;
 return jsonb_build_object('code',code);
end $$;
revoke all on function public.tokilog(text,jsonb) from public,authenticated;
grant execute on function public.tokilog(text,jsonb) to anon;
