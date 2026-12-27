alter table tokilog_private.managers add column photo_email text;
alter table tokilog_private.photos add column delivered text[] not null default '{}', add column fetched boolean not null default false;
create or replace function public.tokilog_delivery(ticket uuid,record_id uuid) returns jsonb language plpgsql security definer set search_path=pg_catalog,tokilog_private as $$
declare ph photos; rec records; targets jsonb;
begin
 update photos set fetched=true where id=record_id and claim=ticket and not fetched and sent_at is null
 and claimed_at>now()-interval '90 seconds' returning * into ph;
 if not found then return '{}'::jsonb;end if;
 select * into rec from records where id=ph.id;
 if not exists(select 1 from managers a where a.team=rec.team and a.photo_email is not null) then return '{}'::jsonb;end if;
 select jsonb_agg(distinct lower(a.photo_email)) into targets from managers a
 where a.team=rec.team and a.photo_email is not null and not (lower(a.photo_email)=any(ph.delivered));
 return jsonb_build_object('record',to_jsonb(rec),'jpg',ph.jpg,'targets',coalesce(targets,'[]'::jsonb));
end $$;
revoke all on function public.tokilog_delivery(uuid,uuid) from public,authenticated;
grant execute on function public.tokilog_delivery(uuid,uuid) to anon;
create or replace function public.tokilog(gate text,p jsonb) returns jsonb language plpgsql security definer set search_path=pg_catalog,tokilog_private as $$
declare
 action text:=p->>'op'; k text:=p->>'key'; t text:=p->>'team'; n text:=p->>'name'; code text;
 isroot boolean; current_team text; uname text; photo photos; owner_digest text; dv devices; fp text:=p->>'fingerprint'; used integer; m members; r records; target_team text; recipient text; off integer; midnight_ms bigint;
begin
 select root_hash=encode(sha256(convert_to(k,'UTF8')),'hex') into isroot from config where gate_hash=encode(sha256(convert_to(gate,'UTF8')),'hex');
 if isroot is null then raise insufficient_privilege; end if;
 if action='maildone' then
 update photos set delivered=delivered||array(select jsonb_array_elements_text(coalesce(p->'delivered','[]'::jsonb)))
 where id=(p->>'id')::uuid and claim=(p->>'claim')::uuid and sent_at is null and fetched;
 if not found then return jsonb_build_object('ok',false);end if;
 update photos set sent_at=case when (p->>'sent')::boolean then now() else null end,
 jpg=case when (p->>'sent')::boolean then null else jpg end,claim=null,claimed_at=null
 where id=(p->>'id')::uuid and claim=(p->>'claim')::uuid and sent_at is null;
 return jsonb_build_object('ok',found);
 end if;
 if action='claim' then
 if not isroot and not exists(select 1 from photos where id=(p->>'id')::uuid and proof=p->>'proof' and owner_hash=encode(sha256(convert_to(k,'UTF8')),'hex')) then return jsonb_build_object('error','権限がありません'); end if;
 select max(a.photo_email) into recipient from records rec join managers a on a.team=rec.team
 where rec.id=(p->>'id')::uuid and a.photo_email is not null;
 if recipient is null then return jsonb_build_object('sent',exists(select 1 from photos where id=(p->>'id')::uuid and sent_at is not null));end if;
 update photos set fetched=false,claim=gen_random_uuid(),claimed_at=now()
 where id=(p->>'id')::uuid and sent_at is null and (claimed_at is null or claimed_at<now()-interval '2 minutes') returning * into photo;
 if not found then return jsonb_build_object('sent',exists(select 1 from photos where id=(p->>'id')::uuid and sent_at is not null)); end if;
 select * into r from records where id=photo.id;
 return jsonb_build_object('claim',photo.claim);
 end if;
 if action in ('info','stamp','photo','register','device','history') then
 select * into m from members where token=k for share;
 if not found then return jsonb_build_object('error','この専用URLは無効です。管理者にご確認ください。'); end if;
 if action='info' then return to_jsonb(m)-'token'-'created_at'; end if;
 if fp is null or fp !~ '^[0-9a-f]{64}$' then return jsonb_build_object('error','再読み込みして端末登録を行ってください。');end if;
 perform pg_advisory_xact_lock(hashtext(m.team||m.num));
 select * into dv from devices d where d.team=m.team and d.num=m.num and d.fingerprint=fp for update;
 select count(*) into used from devices d where d.team=m.team and d.num=m.num and d.slot is not null;
 if action in ('device','register') then
 if action='register' and dv.id is null then
 if used>=2 then return jsonb_build_object('error','すでに2台登録されています。管理者に端末の解除を依頼してください。');end if;
 insert into devices(team,num,fingerprint,review,label) values(m.team,m.num,fp,'pending',
 left(coalesce(p->>'label','ブラウザ'),40)) returning * into dv;
 end if;
 return jsonb_build_object('review',dv.review,'deviceId',dv.id,'slot',dv.slot,'used',used,'label',dv.label);
 end if;
 if dv.review='pending' then return jsonb_build_object('error','端末の承認待ちです。');end if;
 if dv.slot is null or dv.review is distinct from 'approved' then return jsonb_build_object('error','未登録または解除済みの端末です。再読み込みしてください。');end if;
 if action='history' then
 midnight_ms:=(extract(epoch from (date_trunc('day',now() at time zone 'Asia/Tokyo') at time zone 'Asia/Tokyo'))*1000)::bigint;
 off:=greatest(0,coalesce((p->>'offset')::integer,0));
 return jsonb_build_object('start',midnight_ms-9*86400000::bigint,'end',midnight_ms+86400000,
 'serverTime',floor(extract(epoch from now())*1000)::bigint,
 'records',coalesce((select jsonb_agg(x order by x.stamp desc,x.id desc) from (
 select rec.id,rec.stamp,rec.kind,rec.fix,rec.memo,rec.lat,rec.lng,rec.accuracy,rec.address,rec.place,ph.id is not null as photo
 from records rec left join photos ph on ph.id=rec.id
 where rec.team=m.team and rec.num=m.num and rec.name=m.name
 and rec.stamp>=midnight_ms-9*86400000::bigint and rec.stamp<midnight_ms+86400000
 order by rec.stamp desc,rec.id desc limit 250 offset off
 )x),'[]'::jsonb));
 end if;
 update devices set last_seen=now() where id=dv.id;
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
 insert into records(id,stamp,fix,num,name,team,lat,lng,accuracy,address,place,kind,memo,device_id,device_label)
 values((p->>'id')::uuid,(p->>'stamp')::bigint,(p->>'fix')::integer,m.num,m.name,m.team,(p->>'lat')::float8,(p->>'lng')::float8,(p->>'accuracy')::float8,p->>'address',p->>'place',p->>'kind',nullif(p->>'memo',''),dv.id,dv.label) returning * into r;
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
 'members',coalesce((select jsonb_agg(x) from (select u.token,u.num,u.name,u.team,coalesce((select jsonb_agg(to_jsonb(d)-'fingerprint'-'team'-'num' order by d.slot,d.registered desc) from devices d where d.team=u.team and d.num=u.num),'[]') as devices from members u where isroot or u.team=current_team order by u.created_at desc,u.token limit 250 offset off)x),'[]'),
 'records',coalesce((select jsonb_agg(x) from (select rec.*,ph.uploaded_at,ph.sent_at from records rec left join photos ph on ph.id=rec.id where isroot or rec.team=current_team order by rec.stamp desc,rec.id limit 250 offset off)x),'[]'),
 'managers',coalesce((select jsonb_agg(x) from (select id,name,team,photo_email from managers where isroot order by created_at desc,id limit 250 offset off)x),'[]'));
 elsif action in ('approve','reject','release','restore') then
 select * into dv from devices d where d.id=(p->>'id')::uuid and (isroot or d.team=current_team);
 if not found then return jsonb_build_object('error','この端末は操作できません。');end if;
 perform pg_advisory_xact_lock(hashtext(dv.team||dv.num));
 select * into dv from devices d where d.id=(p->>'id')::uuid and (isroot or d.team=current_team) for update;
 if not found or not exists(select 1 from members u where u.team=dv.team and u.num=dv.num) then return jsonb_build_object('error','申請元のメンバーが見つかりません。');end if;
 if (action in ('approve','reject') and dv.review<>'pending') or
 (action='release' and dv.review<>'approved') or
 (action='restore' and dv.review not in ('released','rejected')) then
 return jsonb_build_object('error','端末の状態が変わりました。更新してください。');end if;
 if action in ('release','reject') then
 update devices set slot=null,review=case when action='reject' then 'rejected' else 'released' end,
 reviewed_at=now(),reviewed_by=uname where id=dv.id;
 else
 if (select count(*) from devices d where d.team=dv.team and d.num=dv.num and d.slot is not null)>=2 then return jsonb_build_object('error','承認できる端末は2台までです。先に使用しない端末を解除してください。');end if;
 update devices set slot=case when exists(select 1 from devices d where d.team=dv.team and d.num=dv.num and d.slot=1) then 2 else 1 end,
 review='approved',reviewed_at=now(),reviewed_by=uname where id=dv.id;
 end if;
 return '{}';
 elsif action='remove' then
 delete from members where token=p->>'id' and (isroot or team=current_team);
 return '{}';
 elsif action='setMail' and isroot then
 select a.team into target_team from managers a where a.id=(p->>'id')::uuid;
 if not found then return jsonb_build_object('error','担当者が見つかりません。更新してください。');end if;
 perform pg_advisory_xact_lock(hashtext('mail:'||target_team));
 recipient:=nullif(p->>'email','');
 update managers set photo_email=recipient where id=(p->>'id')::uuid;
 if not found then raise exception 'manager changed'; end if;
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
 recipient:=nullif(p->>'email','');
 perform pg_advisory_xact_lock(hashtext('mail:'||t));
 insert into managers(hash,name,team,photo_email) values(encode(sha256(convert_to(code,'UTF8')),'hex'),n,t,recipient);
 else return jsonb_build_object('error','操作できません'); end if;
 return jsonb_build_object('code',code);
end $$;
revoke all on function public.tokilog(text,jsonb) from public,authenticated;
grant execute on function public.tokilog(text,jsonb) to anon;
