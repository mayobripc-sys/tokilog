"use client"
import {useEffect,useState} from 'react'
import {Install,LaunchHelp,standalone} from './Install.jsx'
import {setup,CameraView,Pending,deviceCall} from './Photo.jsx'
import {device} from './storage.js'
import {Camera,MapPin,Play,Square,MoveUpRight,MoveDownLeft,Clock3,LogOut,ArrowRight,KeyRound,Eye,EyeOff,Users,ShieldCheck,ClipboardList,Download,Copy,RefreshCw,Trash2,Check,ExternalLink,Plus,LoaderCircle,LockKeyhole} from 'lucide-react'
import {day,hour,map,download} from './report'
const shortcut=typeof document!=="undefined"&&document.documentElement.dataset.admin==="true"
async function call(op,key,params={}){
 const res=await fetch('/api/log',{method:'POST',headers:{'Content-Type':'application/json',...(shortcut?{'X-Tokilog-Admin':'1'}:{})},body:JSON.stringify({...params,key,op})})
 const data=await res.json()
 if(!res.ok)throw Object.assign(Error(data.error),{status:res.status})
 return data
}
function Clock(){
 const [t,set]=useState(null)
 useEffect(()=>{set(Date.now());const id=setInterval(()=>set(Date.now()),1000);return()=>clearInterval(id)},[])
 return <div className="clock"><div>{t?new Intl.DateTimeFormat("ja-JP",{timeZone:"Asia/Tokyo",year:'numeric',month:'long',day:'numeric',weekday:'short'}).format(t):'　'}</div><strong>{t?hour(t).slice(0,5):'--:--'}<small>{t?hour(t).slice(5):':--'}</small></strong><div className="zone"><i/>日本標準時　JST</div></div>
}
function Location({r}){
 return <div className="where"><b>{r.place?'施設候補　'+r.place:r.address||'住所を取得できませんでした'}</b>{r.place&&<div>{r.address||'住所不明'}</div>}<div>{r.lat.toFixed(6)}, {r.lng.toFixed(6)}　±{Math.ceil(r.accuracy)} m</div><a href={map(r)} target="_blank" rel="noreferrer"><MapPin/>地図で確認<ExternalLink/></a></div>
}
const actions=[['開始',Play],['終了',Square],['出',MoveUpRight],['戻',MoveDownLeft]]
const kindStyle={'開始':'start','終了':'finish','出':'out','戻':'back'}
function MemberHistory({token,identity,revision}){
 const [page,setPage]=useState(null),[message,setMessage]=useState(''),[loading,setLoading]=useState(true),[version,reload]=useState(0)
 const refresh=()=>reload(v=>v+1)
 useEffect(()=>{
 let live=true,timer
 const wake=()=>{if(!document.hidden){setPage(null);refresh()}}
 const hide=()=>setPage(null)
 const visibility=()=>document.hidden?hide():wake()
 async function load(){
 setLoading(true);setMessage('')
 try{
 if(!navigator.onLine)throw Error()
 const items=new Map()
 let first
 for(let offset=0;;offset+=250){
 const started=Date.now()
 const block=await deviceCall(call,'history',token,identity,{offset})
 if(!live)return
 if(!first){
 first=block
 timer=setTimeout(()=>{setPage(null);refresh()},Math.max(100,block.end-block.serverTime-(Date.now()-started)))
 }
 if(first.start!==block.start){setPage(null);refresh();return}
 for(const row of block.records)items.set(row.id,row)
 if(block.records.length<250)break
 }
 setPage({start:first.start,end:first.end,rows:[...items.values()]})
 }catch(e){
 if(!live)return
 setPage(null);setMessage(e.status?e.message:'通信できる場所で「更新」を押してください。')
 }finally{if(live)setLoading(false)}
 }
 load()
 window.addEventListener('online',wake)
 window.addEventListener('pageshow',wake)
 window.addEventListener('pagehide',hide)
 document.addEventListener('visibilitychange',visibility)
 return()=>{live=false;clearTimeout(timer);window.removeEventListener('online',wake);window.removeEventListener('pageshow',wake);window.removeEventListener('pagehide',hide);document.removeEventListener('visibilitychange',visibility)}
 },[token,identity,revision,version])
 return <section className="myHistory" aria-label="自分の記録一覧">
 <div className="line"><h2>自分の記録 <small>直近10日間</small></h2>
 <button type="button" className="secondary" onClick={refresh} disabled={loading}><RefreshCw className={loading?'spin':''}/>更新</button></div>
 <p className="historyNotice">直近10日を超えると見れなくなります。10日以内に所定の帳票に転記ください。</p>
 <div role="status" className="historyRange">{message||(loading?'読み込み中…':page&&day(page.start)+' 〜 '+day(page.end-1)+'　'+page.rows.length+'件')}</div>
 {page?.rows.length===0&&<p>この期間の記録はありません。</p>}
 {page?.rows.map((r,i)=><div key={r.id}>
 {(!i||day(page.rows[i-1].stamp)!==day(r.stamp))&&<h3>{new Intl.DateTimeFormat('ja-JP',{timeZone:'Asia/Tokyo',month:'long',day:'numeric',weekday:'short'}).format(r.stamp)}</h3>}
 <div className="historyEntry">
 <div className="historyTime"><time>{hour(r.stamp)}</time><span className={'tag '+kindStyle[r.kind]}>{r.kind||'未分類'}</span>{!!r.fix&&<span className="tag fix">修正</span>}{r.photo&&<small>写真</small>}</div>
 {r.memo&&<div className="memoText">{r.memo}</div>}
 <Location r={r}/>
 </div></div>)}
 </section>
}
function Member({token}){
 const [revision,updateHistory]=useState(0)
 const saved=()=>updateHistory(v=>v+1)
 const [memo,setMemo]=useState('')
 const [selected,select]=useState('')
 const [info,setInfo]=useState(),[fix,F]=useState(false),[busy,B]=useState(''),[err,E]=useState(''),[record,R]=useState()
 const [identity,I]=useState(),[mode,modeSet]=useState(!navigator.onLine),[camera,C]=useState(''),[last,L]=useState(null),[ready,readySet]=useState(false),[offline,O]=useState(!navigator.onLine)
 useEffect(()=>{
 let live=true
 const disconnected=()=>{O(true);modeSet(true)}
 const connected=()=>{O(false);init()}
 window.addEventListener('offline',disconnected);window.addEventListener('online',connected)
 async function init(){
 const cached=await device('get',token).catch(()=>null)
 if(!live)return
 if(cached&&!navigator.onLine){I(cached);setInfo(cached.info)}
 if(!navigator.onLine){if(!cached)E('初回は通信できる場所で専用URLを開いてください。');return}
 try{
 const user=await call('info',token)
 if(!live)return
 E('');setInfo(user)
 const entry=await setup(token,user,call)
 if(live)I(entry)
 }catch(e){
 if(!live)return
 if(e.status===403){I(null);setInfo(null);device('delete',token).catch(()=>{});E(e.message)}
 else if(cached?.slot&&!e.status){I(cached);setInfo(cached.info);O(true);modeSet(true)}
 else E(e.status?e.message:'端末の確認ができません。通信できる場所で通常のブラウザから開き直してください。')
 }
 }
 init()
 navigator.serviceWorker?.ready.then(()=>{if(live)readySet(true)})
 return()=>{live=false;window.removeEventListener('online',connected);window.removeEventListener('offline',disconnected)}
 },[token])
 useEffect(()=>{
 if(identity?.review!=='pending'||offline)return
 let live=true,running=false
 async function refresh(){
 if(document.hidden||running)return
 running=true
 try{
 const entry=await setup(token,info,call)
 if(live){I(entry);E('')}
 }catch(e){if(live)E(e.status?e.message:'承認状況を確認できません。通信状態を確認してください。')}
 finally{running=false}
 }
 const timer=setInterval(refresh,15000)
 document.addEventListener('visibilitychange',refresh)
 return()=>{live=false;clearInterval(timer);document.removeEventListener('visibilitychange',refresh)}
 },[identity?.review,offline,token,info])
 async function register(){
 if(busy)return
 B('申請中…');E('')
 try{I(await setup(token,info,call,true))}
 catch(e){E(e.message)}
 finally{B('')}
 }
 async function stamp(kind){
 if(busy)return
 if(mode||offline||!navigator.onLine){
 if(!identity){E('写真記録の初回準備には通信が必要です。');return}
 E('');R(null);C(kind);return
 }
 select(kind)
 B("位置情報を取得中…");E('');R(null)
 try{
 if(!navigator.geolocation)throw Error("位置情報に対応したブラウザで開いてください。")
 const {coords:{latitude:lat,longitude:lng,accuracy}}=await new Promise((ok,no)=>navigator.geolocation.getCurrentPosition(ok,err=>no(Error(err.code===1?'位置情報の利用を許可してから、もう一度お試しください。':'測位できません。電波のよい場所で再度お試しください。')),{enableHighAccuracy:true,timeout:20000,maximumAge:0}))
 B("記録を保存中…")
 R(await deviceCall(call,'stamp',token,identity,{lat,lng,accuracy,fix,kind,memo}));saved();F(false);setMemo('')
 }catch(e){E(e.status?e.message:'記録結果を確認できません。圏外では写真記録に切り替えてください。')}finally{B('')}
 }
 if(info&&!identity?.slot)return <main className="member card enroll">
 <span className="tag">{info.team}　{info.num}</span><h2>{info.name} さん</h2>
 {!identity?!err&&'端末を確認中…':offline?'初回登録は通信できる場所で行ってください。':<>
 <h3>端末登録　承認済み {identity.used} / 2台</h3>
 {identity.deviceId&&<div className="deviceId">{identity.label}　ID {identity.deviceId.slice(0,12)}</div>}
 {identity.review==='pending'?<section className="waitNote" role="status"><b>管理者の承認待ちです</b><p>本人確認のため、上の端末IDを管理者にお伝えください。承認されると自動で記録画面を開きます。</p></section>:
 identity.review==='rejected'?<p>申請は却下されました。心当たりがない場合は管理者にご確認ください。</p>:
 identity.deviceId?<p>この端末は解除済みです。管理者に再登録を依頼してください。</p>:identity.used>=2?<p>すでに2台登録されています。機種変更の場合は、管理者に古い端末の解除を依頼してください。</p>:<Install>
 <p>管理者または担当のグループ管理者が承認すると記録できます。同じスマホでも別のブラウザやサイトデータ消去後は別端末扱いになります。</p>
 <button disabled={!!busy} onClick={register}>{busy||'この端末の登録を申請'}</button></Install>}
 <button className="plain" onClick={()=>location.reload()}>登録状況を更新</button></>}
 {err&&<p role="alert">{err}</p>}</main>
 return <main className="member card">{info?<><span className="tag">{info.team}　{info.num}</span><h2>{info.name} さん</h2><div className="deviceId">端末 {identity?.slot} ・ ID {identity?.deviceId?.slice(0,12)}</div><Clock/>
 {last&&mode&&<div className="savedPhoto" role="status">✓ {hour(last.stamp)}　{last.kind}の写真を撮影しました</div>}
 <div className="photoMode">
 <button type="button" disabled={!!busy||offline} aria-pressed={!mode} onClick={()=>modeSet(false)}>通常記録</button>
 <button type="button" disabled={!!busy||!identity} aria-pressed={mode} onClick={()=>modeSet(true)}><Camera/>写真記録</button>
 </div>
 <div className="modeHint">{!identity?'写真の準備中':mode?'種類を選んで撮影 ・ グループ管理者へ写真を送信':ready?'圏外での写真記録も利用できます':'ページを開いたまま圏外撮影が可能です'}</div>
 <div className="punchGrid" aria-label="記録の種類" role="group">
 {actions.map(([kind,Icon])=><button type="button" key={kind} className={'punch'+(busy&&selected===kind?' sending':'')} disabled={!!busy} onClick={()=>stamp(kind)}>
 {busy&&selected===kind?<LoaderCircle className="spin" aria-hidden/>:<Icon aria-hidden/>}
 <span>{kind}</span></button>)}
 </div>
 <Pending onRegistered={saved} identity={identity} token={token} call={call} change={last?.id}/>
 <label className="memo">
 <span>行動メモ <small>任意</small><span className="count">{Array.from(memo).length} / 50文字</span></span>
 <textarea rows={2} maxLength={50} disabled={!!busy} value={memo} placeholder="メモを入力してから上のボタンを押してください" onChange={e=>setMemo(e.target.value)}/>
 </label>
 <div className="stampStatus" role={err?"alert":"status"}>{busy?selected+'　'+busy:err|| (record?'✓ '+hour(record.stamp)+'　'+record.kind+(record.fix?'（修正）':'')+' を記録しました':fix?'修正する種類を押してください':'')}</div>
 <label className={fix?"check fixing":"check"}><input type="checkbox" checked={fix} disabled={!!busy} onChange={e=>F(e.target.checked)}/>修正として新しく記録する</label>
 {camera&&<CameraView token={token} identity={identity} kind={camera} memo={memo} fix={fix} onCancel={()=>C('')} onSaved={p=>{C('');setMemo('');F(false);L({id:p.id,stamp:p.stamp,kind:p.kind})}}/>}

 {record&&<section className="receipt" ><Location r={record}/>{record.memo&&<div className="memoText"><b>行動メモ　</b>{record.memo}</div>}</section>}
 <p>通常記録はサーバー受付時刻、写真記録は撮影時の端末時刻を使います。時刻・現在地・行動メモが管理者・担当のグループ管理者に共有されます。記録は変更できません。写真は担当のグループ管理者宛てに送信します。通信復帰後、同じブラウザでこのページを開くと送信されます。送信まではサイトデータを消さないでください。</p><p>住所・施設の検索には座標を外部サービスに送信します。施設名は周辺の候補です。</p>
 <MemberHistory token={token} identity={identity} revision={revision}/></>:!err&&'読み込み中…'}{!info&&err&&<p role="alert">{err}</p>}</main>
}
export default function Main(){
 const [key,K]=useState(''),[token,T]=useState(null),[show,S]=useState(false),[data,D]=useState(),[err,E]=useState(''),[busy,B]=useState(false),[tab,A]=useState(0),[result,R]=useState(),[copied,C]=useState(false)
 const [team,G]=useState(''),[term,Q]=useState(''),[start,U]=useState(''),[end,V]=useState('')
 const [keep,setKeep]=useState(false)
 useEffect(()=>{
 if(shortcut){
 B(true)
 load(true).catch(e=>{if(e.status!==401)E(e.message)}).finally(()=>{B(false);T('')})
 return
 }
 const sync=()=>{
 if(standalone()&&!location.hash){
 try{const saved=localStorage.getItem('tokilog-launch');if(/^#m=[0-9a-f]{32}$/.test(saved))history.replaceState(null,'',saved)}catch{}
 }
 T(location.hash.startsWith('#m=')?location.hash.slice(3):'')};sync();window.addEventListener("hashchange",sync);return()=>window.removeEventListener("hashchange",sync)},[])
 async function run(fn){
 if(busy)return
 B(true);E('')
 try{await fn()}catch(e){if(shortcut&&e.status===401){K('');D(null);A(0);R(null);setKeep(false)}E(e.message||'処理できませんでした')}finally{B(false)}
 }
 async function load(resume=false,login=false){
 let auth=resume?null:key
 let all
 for(let offset=0;;offset+=250){
 const block=await call('list',auth,{offset,remember:shortcut&&login&&keep})
 if(block.session)auth={session:block.session}
 const fields=['records','members','managers']
 const more=fields.some(k=>block[k].length===250)
 if(!all)all=block
 else fields.forEach(k=>all[k].push(...block[k]))
 if(!more)break
 }
 if(shortcut)K(auth)
 D(all)
 }
 const link=code=>location.origin+'/#m='+code
 const teams=data?[...new Set([...data.members,...data.managers,...data.records].map(m=>m.team))]:[]
 const rows=data?.records.filter(r=>(!team||team===r.team)&&(!start||day(r.stamp)>=start)&&(!end||day(r.stamp)<=end)&&(r.name+r.num).includes(term.trim()))||[]
 function saveMail(e,m){
 e.preventDefault()
 const email=e.currentTarget.elements.email.value.trim()
 if(!confirm(m.team+' ／ '+m.name+' さんの写真送信先を'+(email?'「'+email+'」に設定':'解除')+'しますか？'))return
 run(async()=>{await call('setMail',key,{id:m.id,email});await load();alert(email?'写真送信先を保存しました。':'写真送信先を解除しました。')})
 }
 function issue(e){
 e.preventDefault()
 const form=e.currentTarget,fields=Object.fromEntries(new FormData(form))
 for(const k in fields)fields[k]=fields[k].trim()
 if(tab===2&&fields.email&&!confirm(fields.team+' ／ '+fields.name+' さんの写真送信先を「'+fields.email+'」に設定してIDを発行しますか？'))return
 run(async()=>{
 const {code}=await call(tab===1?'issue':'manager',key,fields)
 C(false);R({title:fields.name+(tab===1?' さんの専用URL':' さんのグループ管理者ID'),value:tab===1?link(code):code})
 form.reset();await load()
 })
 }
 const pending=[...new Map((data?.members||[]).flatMap(m=>(m.devices||[]).filter(d=>d.review==='pending').map(d=>[d.id,{m,d}]))).values()]
 function manageDevice(m,d,op){
 const action={approve:'承認',reject:'却下',restore:'再承認',release:'解除'}[op]
 const note=op==='release'?'未送信の写真がある場合は先に送信してください。':op==='reject'?'この端末から記録できなくなります。':'本人の画面と端末IDが一致することを確認してください。'
 if(confirm(m.name+' さん（'+m.team+'・'+m.num+'）の端末 '+d.id.slice(0,12)+' を'+action+'しますか？\n'+note))run(async()=>{await call(op,key,{id:d.id});await load()})
 }
 function remove(m){
 if(confirm(m.name+' さんの'+(tab===1?'URL':'管理権限')+'を削除しますか？ 過去の記録は残ります。'))run(async()=>{await call(tab===1?'remove':'revoke',key,{id:m.token||m.id});await load()})
 }
 const error=err&&<p role="alert">{err}</p>
 return <><header><div className="brand"><img src="/favicon.svg" alt="" width="38" height="38"/>トキログ</div>{data&&!token?<button className="plain" onClick={()=>run(async()=>{if(shortcut)await call('logout',null);setKeep(false);K('');D(null);A(0);E('');R(null);G('');Q('');U('');V('');S(false)})} disabled={busy}><LogOut/>ログアウト</button>:<span className="headnote"><Clock3/>時間・位置記録</span>}</header>
 {token===null?null:token?<Member key={token} token={token}/>:!data?<main className="login card"><div className="art"><Clock/><img src="/city.svg" alt=""/></div>
 <div>{!shortcut&&<LaunchHelp/>}<form onSubmit={e=>{e.preventDefault();run(()=>load(false,true))}}>
 <div className="eyebrow"><ShieldCheck/>管理者専用</div><h1>{shortcut?'トキログ管理':'ログイン'}</h1>
 <p>管理者またはグループ管理者のIDを入力してください。</p>
 <label>管理者ID<div className="password"><KeyRound/><input required autoComplete="current-password" type={show?'text':'password'} placeholder="IDを入力" value={key} onChange={e=>K(e.target.value.trim())}/><button type="button" aria-label="IDの表示切替" className="plain" onClick={()=>S(!show)}>{show?<EyeOff/>:<Eye/>}</button></div></label>
 {shortcut&&<div style={{marginTop:18}}><label className="check"><input type="checkbox" checked={keep} onChange={e=>setKeep(e.target.checked)}/>7日間ログインを維持する</label><small>自分専用の端末でのみ有効にしてください。ログアウトすると解除されます。</small></div>}
 {error}<button disabled={busy}>{busy?'確認中…':'ログイン'}<ArrowRight/></button>
 {shortcut?<div className="hint"><ShieldCheck/>{standalone()?'次回からはこのアイコンで開けます。':'ホーム画面に追加してから、追加したアイコンを開いてログインしてください。'}</div>:<div className="hint"><Users/>メンバーの方は、配布された専用URLから記録してください。</div>}
 </form></div></main>:<main className="admin"><div className="line"><div><span className="eyebrow">{data.root?'全グループ':data.user.team+' ／ グループ管理者'}</span><h1>{data.root?'管理画面':data.user.name+' さん'}</h1></div><button className="secondary" disabled={busy} onClick={()=>run(load)}><RefreshCw className={busy?'spin':''}/>更新</button></div>
 <nav>{[<ClipboardList/>,<Users/>,<ShieldCheck/>].slice(0,data.root?3:2).map((icon,i)=><button key={i} className={tab===i?'active':''} disabled={busy} onClick={()=>{A(i);R(null);E('')}}>{icon}{['記録一覧','メンバー','グループ管理者'][i]}{i===1&&pending.length>0&&<span className="pendingCount">承認待ち {pending.length}</span>}</button>)}</nav>{error}
 {tab===0?<section className="card box"><div className="line"><h2>記録一覧 <small>{rows.length} 件</small></h2><button disabled={busy||!rows.length} onClick={()=>run(()=>download(rows))}><Download/>Excel出力</button></div>
 <div className="fields">{data.root&&<label>グループ<select value={team} onChange={e=>G(e.target.value)}><option value="">すべて</option>{teams.map(t=><option key={t}>{t}</option>)}</select></label>}
 <label>メンバー<input type="search" value={term} placeholder="名前・番号" onChange={e=>Q(e.target.value)}/></label>
 <label>開始日<input type="date" value={start} onChange={e=>U(e.target.value)}/></label><label>終了日<input type="date" value={end} onChange={e=>V(e.target.value)}/></label></div>
 {rows.map(r=><article key={r.id}><div>{day(r.stamp)}<h2>{hour(r.stamp)} <span className="tag">{r.kind||"未分類"}</span> <span className={r.fix?'tag fix':'tag'}>{r.fix?'修正':'通常'}</span></h2></div><div><b>{r.name}</b><p>{r.team} ・ {r.num}</p>{r.device_id&&<div className="deviceId">{r.device_label}<br/>ID {r.device_id.slice(0,12)}</div>}</div><div><Location r={r}/>{r.uploaded_at&&<div className="mailState"><b>写真記録 ・ 署名確認済み</b><br/>受付 {day(Date.parse(r.uploaded_at))} {hour(Date.parse(r.uploaded_at))}<br/>{r.sent_at?'メール送信済み':'メール送信待ち'}{!r.sent_at&&data.root&&(!data.managers.some(m=>m.team===r.team&&m.photo_email)?<p>送信先未設定。「グループ管理者」で登録してください。</p>:<button className="secondary" disabled={busy} onClick={()=>run(async()=>{await call('retry',key,{id:r.id});await load()})}>写真メールを再送</button>)}</div>}</div>{r.memo&&<div className="memoText"><b>行動メモ　</b>{r.memo}</div>}</article>)}
 {!rows.length&&<div className="empty"><ClipboardList/>{data.records.length?'条件に合う記録はありません':'まだ記録がありません'}{!data.members.length&&<button className="secondary" onClick={()=>A(1)}><Plus/>メンバー用URLを発行</button>}</div>}</section>:
 <section className="box card" key={tab}>
 {tab===1&&pending.length>0&&<section className="requestList">
 <h2>端末の承認待ち　{pending.length}件</h2>
 <p>申請者に端末IDを確認してから承認してください。承認できるのは1人2台までです。</p>
 {pending.map(({m,d})=><div className="requestRow" key={d.id}>
 <div><b>{m.name} さん</b>　{m.team} ・ {m.num}<div>{d.label}</div><b className="deviceId">ID {d.id.slice(0,12)}</b><br/><small>申請　{day(Date.parse(d.registered))} {hour(Date.parse(d.registered))}</small></div>
 <div className="reviewActions"><button disabled={busy} onClick={()=>manageDevice(m,d,'approve')}><Check/>承認</button><button disabled={busy} className="secondary danger" onClick={()=>manageDevice(m,d,'reject')}>却下</button></div>
 </div>)}</section>}
 <h2>{tab===1?'メンバー用URLを発行':'グループ管理者を追加'}</h2>
 <form className="fields" onSubmit={issue}>{tab===1&&<label>番号（6桁）<input name="num" required inputMode="numeric" maxLength={6} pattern="[0-9]{6}" placeholder="000001"/></label>}<label>名前<input name="name" required maxLength={60} placeholder="山田 太郎"/></label><label>所属グループ<input name="team" required list="groups" maxLength={60} defaultValue={data.user.team} readOnly={!data.root} placeholder="選択または新規入力"/></label>{tab===2&&<label>写真送信先（任意）<input type="email" name="email" maxLength={254} autoComplete="off" autoCapitalize="none" placeholder="メールアドレス"/></label>}<datalist id="groups">{teams.map(t=><option key={t}>{t}</option>)}</datalist><button disabled={busy}><Plus/>{tab===1?'URLを発行':'IDを発行'}</button></form>
 {result&&<section className="receipt"><b>{result.title}</b><p>{tab===2?'IDは今回のみ表示します。管理画面のURLと一緒に本人だけにお渡しください。':'本人だけにお渡しください。新しい端末は登録申請と管理者の承認が必要です。'}</p><input readOnly onFocus={e=>e.target.select()} value={result.value}/><button onClick={()=>run(async()=>{await navigator.clipboard.writeText(result.value);C(true)})}>{copied?<Check/>:<Copy/>}{copied?'コピー済み':'コピー'}</button>{tab===2&&<p>管理画面　{location.origin}/</p>}</section>}
 {tab===2&&<p>写真は同じグループでメールアドレスを登録したグループ管理者全員に、個別に送信します。送信先がない場合は送信待ちになります。設定後、記録一覧の「写真メールを再送」を押してください。</p>}
 <h3>{tab===1?'発行済みURL':'担当者一覧'}　{(tab===1?data.members:data.managers).length} 件</h3>
 {(tab===1?data.members:data.managers).map(m=><section key={m.token||m.id}><div className="person"><div><b>{m.name}</b><p>{m.team}　{m.num}</p></div>{tab===1&&<button className="secondary" onClick={()=>{C(false);R({title:m.name+' さんの専用URL',value:link(m.token)});window.scrollTo(0,0)}}>URLを表示</button>}<button disabled={busy} className="plain danger" onClick={()=>remove(m)}><Trash2/>削除</button></div>
 {tab===2&&<form key={m.photo_email||'unset'} onSubmit={e=>saveMail(e,m)} style={{display:'flex',flexWrap:'wrap',alignItems:'end',gap:10,marginTop:12}}><label style={{flex:'1 1 220px'}}>写真送信先メールアドレス（{m.photo_email?'登録済み':'未設定'}）<input name="email" type="email" autoComplete="off" autoCapitalize="none" maxLength={254} defaultValue={m.photo_email||''} placeholder="空欄で保存すると解除"/></label><button disabled={busy}>保存</button></form>}
 {tab===1&&<details className="deviceList"><summary>登録端末　{(m.devices||[]).filter(d=>d.slot).length} / 2台</summary>
 {!m.devices?.length&&<p>本人が専用URLから登録を申請すると表示されます。</p>}
 {m.devices?.map(d=><div className="line" key={d.id}>
 <div><b>{d.slot?'端末 '+d.slot+' ・ 承認済み':d.review==='pending'?'承認待ち':d.review==='rejected'?'却下済み':'解除済み'}　{d.label}</b>
 <div className="deviceId">ID {d.id.slice(0,12)}</div>
 <small>{d.last_seen?'最終利用':'申請・登録'}　{day(Date.parse(d.last_seen||d.registered))} {hour(Date.parse(d.last_seen||d.registered))}</small>
 {d.reviewed_at&&<div><small>処理　{d.reviewed_by}　{day(Date.parse(d.reviewed_at))} {hour(Date.parse(d.reviewed_at))}</small></div>}</div>
 {d.review!=='pending'&&<button className={d.slot?'plain danger':'secondary'} disabled={busy} onClick={()=>manageDevice(m,d,d.slot?'release':'restore')}>{d.slot?'解除':'再承認'}</button>}</div>)}</details>}</section>)}</section>}
 </main>}
 <footer>{token||data?<><a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap contributors</a> · Photon · <a href="https://geoapi.heartrails.com/" target="_blank" rel="noreferrer">HeartRails Geo API</a></>:<><LockKeyhole/>記録の閲覧には管理者IDが必要です</>}</footer></>
}
