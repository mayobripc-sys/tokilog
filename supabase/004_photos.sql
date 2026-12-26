create table tokilog_private.photos(
 id uuid primary key references tokilog_private.records(id),
 proof text unique not null,
 owner_hash text not null,
 jpg text check(length(jpg)<=1800000),
 uploaded_at timestamptz not null default now(),
 claim uuid, claimed_at timestamptz, sent_at timestamptz
);
alter table tokilog_private.photos enable row level security;
revoke all on tokilog_private.photos from public,anon,authenticated;
create index photos_owner on tokilog_private.photos(owner_hash,uploaded_at);
create or replace function public.tokilog(gate text,p jsonb) returns jsonb language plpgsql security definer set search_path=pg_catalog,tokilog_private as $$
declare
 action text:=p->>'op'; k text:=p->>'key'; t text:=p->>'team'; n text:=p->>'name'; code text;
 isroot boolean; current_team text; uname text; photo photos; owner_digest text; m members; r records; off integer;
begin
 select root_hash=encode(sha256(convert_to(k,'UTF8')),'hex') into isroot from config where gate_hash=encode(sha256(convert_to(gate,'UTF8')),'hex');
 if isroot is null then raise insufficient_privilege; end if;
 if action='maildone' then
 update photos set sent_at=case when (p->>'sent')::boolean then now() else null end,
 jpg=case when (p->>'sent')::boolean then null else jpg end,claim=null,claimed_at=null
 where id=(p->>'id')::uuid and claim=(p->>'claim')::uuid and sent_at is null;
 return jsonb_build_object('ok',found);
 end if;
 if action='claim' then
 if not isroot and not exists(select 1 from photos where id=(p->>'id')::uuid and proof=p->>'proof' and owner_hash=encode(sha256(convert_to(k,'UTF8')),'hex')) then return jsonb_build_object('error','権限がありません'); end if;
 update photos set claim=gen_random_uuid(),claimed_at=now()
 where id=(p->>'id')::uuid and sent_at is null and (claimed_at is null or claimed_at<now()-interval '2 minutes') returning * into photo;
 if not found then return jsonb_build_object('sent',exists(select 1 from photos where id=(p->>'id')::uuid and sent_at is not null)); end if;
 select * into r from records where id=photo.id;
 return jsonb_build_object('record',to_jsonb(r),'jpg',photo.jpg,'claim',photo.claim);
 end if;
 if action in ('info','stamp','photo') then
 select * into m from members where token=k for share;
 if not found then return jsonb_build_object('error','この専用URLは無効です。管理者にご確認ください。'); end if;
 if action='info' then return to_jsonb(m)-'token'-'created_at'; end if;
 if action='photo' then
 owner_digest:=encode(sha256(convert_to(k,'UTF8')),'hex');
 perform pg_advisory_xact_lock(hashtext(k));
 select * into photo from photos where id=(p->>'id')::uuid;
 if found then
 if photo.owner_hash<>owner_digest or photo.proof<>p->>'proof' then return jsonb_build_object('error','写真の照合に失敗しました');end if;
 select * into r from records where id=photo.id;
 return to_jsonb(r);
 end if;
 if (select count(*) from photos where owner_hash=owner_digest and uploaded_at>now()-interval '1 hour')>=60 then return jsonb_build_object('error','送信数が多いため、時間をおいて再送してください');end if;
 end if;
 insert into records(id,stamp,fix,num,name,team,lat,lng,accuracy,address,place,kind,memo)
 values(case when action='photo' then (p->>'id')::uuid else gen_random_uuid() end,(p->>'stamp')::bigint,(p->>'fix')::integer,m.num,m.name,m.team,(p->>'lat')::float8,(p->>'lng')::float8,(p->>'accuracy')::float8,p->>'address',p->>'place',p->>'kind',nullif(p->>'memo','')) returning * into r;
 if action='photo' then
 insert into photos(id,proof,owner_hash,jpg) values(r.id,p->>'proof',owner_digest,p->>'jpg');
 end if;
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
 'records',coalesce((select jsonb_agg(x) from (select rec.*,ph.uploaded_at,ph.sent_at from records rec left join photos ph on ph.id=rec.id where isroot or rec.team=current_team order by rec.stamp desc,rec.id limit 250 offset off)x),'[]'),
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
