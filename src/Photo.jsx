import {useState,useEffect,useRef} from 'react'
import {Camera,CloudUpload,X} from 'lucide-react'
import {base64,signed,deviceMessage,algorithm,curve,attach} from '../lib/proof.js'
import {device,photos} from './storage.js'
import {day,hour} from './report.js'

export async function deviceCall(call,op,token,identity,params={}){
 const payload={id:crypto.randomUUID(),...params,publicKey:identity.publicKey,at:Date.now()}
 if(op==='photo'&&params.publicKey!==identity.publicKey)throw Object.assign(Error('撮影した端末から送信してください。'),{status:403})
 payload.deviceSig=base64(await crypto.subtle.sign(algorithm,identity.privateKey,deviceMessage(op,token,payload)))
 return call(op,token,payload)
}
export async function setup(token,info,call,register=false){
 const previous=await device('get',token)
 const shared='member:'+JSON.stringify([info.team,info.num])
 let pair=await device('get',shared)
 if(!pair){
 if(previous?.privateKey)pair={privateKey:previous.privateKey,publicKey:previous.publicKey}
 else{
 const generated=await crypto.subtle.generateKey(curve,false,['sign','verify'])
 pair={privateKey:generated.privateKey,publicKey:base64(await crypto.subtle.exportKey('spki',generated.publicKey))}
 }
 try{await device('add',pair,shared)}catch(e){if(e.name!=='ConstraintError')throw e;pair=await device('get',shared)}
 }
 const keys=previous?.privateKey?{privateKey:previous.privateKey,publicKey:previous.publicKey}:pair
 const state=await deviceCall(call,register?'register':'device',token,keys)
 const certificate=previous?.certificate?{certificate:previous.certificate,issued:previous.issued}:await call('enroll',token,{publicKey:keys.publicKey})
 const entry={info,...keys,...certificate,...state}
 await device('put',entry,token)
 return entry
}

export function CameraView({kind,token,identity,memo,fix,onCancel,onSaved}){
 const video=useRef(null)
 const [pos,P]=useState(null),[problem,E]=useState(''),[active,A]=useState(false),[busy,B]=useState(false),[now,N]=useState(Date.now)
 const lock=useRef(false)
 useEffect(()=>{
 let alive=true,stream,watch
 const timer=setInterval(()=>N(Date.now()),1000)
 async function start(){
 try{
 stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1440}},audio:false})
 if(!alive){stream.getTracks().forEach(t=>t.stop());return}
 video.current.srcObject=stream
 await video.current.play()
 if(!alive)return
 watch=navigator.geolocation.watchPosition(p=>{P({lat:p.coords.latitude,lng:p.coords.longitude,accuracy:p.coords.accuracy,at:p.timestamp});E('')},()=>{P(null);E('GPSを取得できません。位置情報を許可し、屋外でお試しください。')},{enableHighAccuracy:true,maximumAge:0,timeout:25000})
 }catch{E('カメラと位置情報を許可して、開き直してください。')}
 }
 start()
 return ()=>{alive=false;clearInterval(timer);stream?.getTracks().forEach(t=>t.stop());if(watch!==undefined)navigator.geolocation.clearWatch(watch)}
 },[])
 async function capture(){
 if(lock.current)return
 const stamp=Date.now(),v=video.current
 if(!pos||Math.abs(stamp-pos.at)>30000||!v.videoWidth||v.readyState<2||v.paused){E('映像と新しい位置情報が揃ってから撮影してください。');return}
 lock.current=true;B(true)
 try{
 const {privateKey,publicKey,certificate,issued}=identity
 const p={id:crypto.randomUUID(),lat:pos.lat,lng:pos.lng,accuracy:pos.accuracy,stamp,kind,fix,memo,publicKey,certificate,issued}
 const canvas=document.createElement('canvas'),scale=Math.min(1,1280/Math.max(v.videoWidth,v.videoHeight))
 canvas.width=Math.round(scale*v.videoWidth);canvas.height=Math.round(scale*v.videoHeight)
 canvas.getContext('2d').drawImage(v,0,0,canvas.width,canvas.height)
 p.jpg=attach(canvas.toDataURL('image/jpeg',.78),p)
 if(p.jpg.length>1800000)p.jpg=attach(canvas.toDataURL('image/jpeg',.52),p)
 if(p.jpg.length>1800000)throw Error()
 p.signature=base64(await crypto.subtle.sign(algorithm,privateKey,signed(p)))
 await photos('add',p,token+':'+p.id)
 onSaved(p)
 }catch{E('端末に保存できません。空き容量とブラウザ設定を確認し、再撮影してください。');B(false);lock.current=false}
 }
 const fresh=pos&&Math.abs(now-pos.at)<30000
 return <section className="camera" role="dialog" aria-modal="true" aria-label="写真記録">
 <div className="cameraInner"><div className="line"><h2>{kind} {fix?'・修正':''}　{hour(now)}</h2><button className="secondary" disabled={busy} onClick={onCancel}><X/>閉じる</button></div>
 <video ref={video} muted autoPlay playsInline onPlaying={()=>A(true)} />
 <div role="status">{problem||(fresh?'GPS精度 ±'+Math.ceil(pos.accuracy)+' m':'GPSを取得中…')}</div>
 <p>撮影後、通信可能になると担当のグループ管理者に写真・時刻・位置・メモを送ります。周囲の人や個人情報の写り込みにご注意ください。</p>
 <button className="shutter" onClick={capture} disabled={!fresh||!active||busy}><Camera/>{busy?'保存中…':'撮影して「'+kind+'」を記録'}</button></div></section>
}

export function Pending({token,call,change,identity,onRegistered}){
 const [queue,Q]=useState([]),[message,M]=useState(''),[working,W]=useState(false)
 const running=useRef(false),again=useRef(false)
 async function sync(){
 if(running.current){again.current=true;return}
 running.current=true
 try{
 const keys=await photos('getAllKeys',IDBKeyRange.bound(token+':',token+':~'))
 const rows=[]
 for(const key of keys){const p=await photos('get',key);if(p)rows.push({key,stamp:p.stamp,kind:p.kind})}
 Q(rows)
 if(!rows.length)return
 if(!navigator.onLine){M('端末に保存しました。通信が戻ったらこのページを開いてください。');return}
 W(true);M('')
 let mailPending=false,reason='',registered=false
 for(const row of rows){
 const p=await photos('get',row.key)
 if(!p)continue
 if(row.key!==token+':'+p.id){reason='保存された写真を照合できません。';continue}
 try{
 const result=await deviceCall(call,'photo',token,identity,p)
 registered=true
 if(!result.sent)mailPending=true
 await photos('delete',row.key)
 Q(prev=>prev.filter(x=>x.key!==row.key))
 }catch(e){reason=e.status?e.message:'通信できません。端末に保存した写真は後で再送できます。';if(!e.status)break}
 }
 if(registered)onRegistered()
 M(reason||(mailPending?'登録済み。写真メールは送信待ちです。管理者画面から再送できます。':'写真を登録し、担当のグループ管理者宛てにメールを送信しました。'))
 }catch{M('端末の保存領域を利用できません。')}finally{running.current=false;W(false);if(again.current){again.current=false;sync()}}
 }
 useEffect(()=>{
 sync()
 const onVisible=()=>{if(!document.hidden)sync()}
 window.addEventListener('online',sync);document.addEventListener('visibilitychange',onVisible)
 return()=>{window.removeEventListener('online',sync);document.removeEventListener('visibilitychange',onVisible)}
 },[change,token])
 if(!queue.length&&!message&&!working)return null
 return <section className="queue" role="status">{working?<b>写真を登録中…</b>:message}
 {queue.length>0&&<><strong>未登録 {queue.length} 件</strong>{queue.map(r=><div key={r.key}>{day(r.stamp)}　{hour(r.stamp)}　{r.kind}</div>)}<button disabled={working} onClick={sync}><CloudUpload/>未登録の写真を送る</button></>}</section>
}
