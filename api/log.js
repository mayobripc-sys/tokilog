import {remember,forget,readSession} from '../lib/admin-session.js'
import {enroll,verify,checkDevice} from '../lib/verify.js'
import {createHash} from 'node:crypto'
import {deliver} from '../lib/mail.js'
async function locate(lat,lng){
 let address="",place=""
 const town=lat>=20&&lat<=46&&lng>=122&&lng<=154?
 fetch("https://geoapi.heartrails.com/api/json?method=searchByGeoLocation&x="+lng+"&y="+lat,{signal:AbortSignal.timeout(4300)}).then(res=>res.json()).then((data)=>{
 const a=data.response.location[0]
 return parseFloat(a.distance)<3000?[a.prefecture,a.city,a.town].join(""):""
 }).catch(()=>""):""
 try{
 const res=await fetch("https://photon.komoot.io/reverse?lat="+lat+"&lon="+lng+"&limit=15",{signal:AbortSignal.timeout(4700)})
 const list=(await res.json()).features
 for(const {geometry:{coordinates:[x,y]},properties:p} of list){
 const distance=111320*Math.hypot((x-lng)*Math.cos(lat*Math.PI/180),y-lat)
 if(distance>500)continue
 const line=[p.state,p.county,p.city,p.district,p.locality,p.street,p.housenumber].filter(Boolean)
 const a=[...new Set(line)].join("")
 if(!address && a)address=a
 if(!place && distance<=65 && p.name && ["shop","office","amenity","tourism","building","leisure","craft","healthcare","industrial","railway"].includes(p.osm_key)){
 place=p.name+"（約"+Math.round(distance)+"m）"
 }
 }
 }catch{}
 const jp=await town
 return {address:jp&&(!address.includes(jp)||jp.length>address.length)?jp:address,place}
}
async function rpc(payload){
 const res=await fetch(process.env.SUPABASE_URL+'/rest/v1/rpc/tokilog',{
 method:'POST',headers:{apikey:process.env.SUPABASE_PUBLISHABLE_KEY,'Content-Type':'application/json'},
 body:JSON.stringify({gate:process.env.TOKILOG_SECRET,p:payload}),signal:AbortSignal.timeout(12000)})
 if(!res.ok)throw Error('DB')
 return res.json()
}
function validEmail(s){
 return typeof s==='string'&&s.length<=254&&s===s.trim()&&!s.includes('..')&&/^[A-Za-z0-9_+%-]+(?:\.[A-Za-z0-9_+%-]+)*@[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?)+$/.test(s)
}
export default async function handler(req,res){
 res.setHeader('Cache-Control','private,no-store')
 const fail=(error,status=400)=>res.status(status).json({error})
 if(req.method!=='POST'||!req.headers['content-type']?.startsWith('application/json'))return fail('形式エラー',405)
 try{
 const {op,key:input,lat,lng,accuracy,kind,memo="",fix,id,team,name,num,offset}=req.body
 let key=input
 const shortcut=req.headers['x-tokilog-admin']==='1'
 const resume=shortcut&&input===null&&op==='list'&&offset===0
 const usingSession=shortcut&&input?.session
 if(shortcut){
 if(req.headers.origin!=='https://'+req.headers.host)return fail('管理画面を開き直してください。',403)
 if(op==='logout'){forget(res);return res.status(200).json({ok:true})}
 if(!['list','approve','reject','release','restore','retry','setMail','issue','remove','manager','revoke'].includes(op))return fail('操作できません',403)
 if(resume||usingSession){
 const session=readSession(req)
 if(!session||(!resume&&session.id!==input.session))return fail('ログインし直してください。',401)
 key=session.key
 }
 }
 if(typeof key!=='string' ||!key||key.length>120)return fail('IDまたはURLが無効です',403)
 const data={op,key,id,team,name,num,offset}
 if(!['history','device','register','approve','reject','release','restore','info','stamp','photo','enroll','retry','setMail','list','issue','remove','manager','revoke'].includes(op))return fail('操作できません',403)
 if(['history','device','register','stamp','photo'].includes(op)){
 data.fingerprint=await checkDevice(op,key,req.body)
 if(!data.fingerprint)return fail('端末を確認できません。端末時刻を確認し、再読み込みしてください。',409)
 if(op==='register'){
 const ua=req.headers['user-agent']||''
 const os=/iPhone/.test(ua)?'iPhone':/Android/.test(ua)?'Android':/iPad/.test(ua)?'iPad':/Windows/.test(ua)?'Windows':/Macintosh/.test(ua)?'Mac・iPad':'その他'
 const browser=/Edg/.test(ua)?'Edge':/CriOS|Chrome/.test(ua)?'Chrome':/FxiOS|Firefox/.test(ua)?'Firefox':/Safari/.test(ua)?'Safari':'ブラウザ'
 data.label=os+' / '+browser
 }
 }
 if(op==='manager'||op==='setMail'){
 const email=req.body.email??''
 if(email!==''&&!validEmail(email))return fail('送信先にはメールアドレスを1件入力してください。')
 data.email=email
 }
 if(op==='enroll'){
 const info=await rpc({op:'info',key})
 if(info.error)return fail(info.error,403)
 return res.status(200).json(await enroll(key,req.body.publicKey))
 }
 if(op==='retry'){
 const admin=await rpc({op:'list',key,offset:0})
 if(!admin.root)return fail('管理者のみ再送できます',403)
 if(!await deliver(rpc,key,id))return fail('再送できません。2分後に再度お試しください。',502)
 return res.status(200).json({sent:true})
 }
 if(op==='stamp'||op==='photo'){
 if(typeof memo!=='string'||Array.from(memo).length>50||memo.includes('\u0000'))return fail('行動メモは50文字以内で入力してください。')
 if(!['開始','終了','出','戻'].includes(kind))return fail('ページを再読み込みして記録の種類を選んでください。')
 if(![lat,lng,accuracy].every(Number.isFinite)||Math.abs(lat)>90||Math.abs(lng)>180||accuracy<0)return fail('位置情報を再取得してください')
 const stamp=op==='photo'?req.body.stamp:Date.now()
 if(op==='photo'){
 if(!await verify(key,req.body))return fail('署名または撮影情報が一致しません。登録できません。',422)
 data.jpg=req.body.jpg
 data.proof=createHash('sha256').update(data.jpg,'base64').digest('hex')
 }
 const m=await rpc({op:'info',key})
 if(m.error)return fail(m.error,403)
 Object.assign(data,{kind,memo,lat,lng,accuracy,fix:fix?1:0,stamp,...await locate(lat,lng)})
 }
 const result=await rpc(data)
 if(shortcut&&op==='list'&&offset===0&&!result.error&&typeof result.root==='boolean'){
 if(resume)result.session=readSession(req).id
 else if(!usingSession){
 if(req.body.remember===true)result.session=remember(res,key)
 else forget(res)
 }
 }
 if(op==='photo'&&!result.error)result.sent=await deliver(rpc,key,result.id,data.proof)
 return result.error?fail(result.error,403):res.status(200).json(result)
 }catch{return fail('通信に失敗しました。記録一覧を確認してください。',500)}
}
