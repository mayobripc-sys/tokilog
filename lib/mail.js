import {createHmac} from 'node:crypto'
export async function deliver(rpc,key,id,proof){
 try{
 const job=await rpc({op:'claim',key,id,proof})
 if(!job.claim)return !!job.sent
 let sent=false
 try{
 const payload=JSON.stringify({time:Date.now(),jpg:job.jpg,record:job.record})
 const mac=createHmac('sha256',process.env.TOKILOG_RELAY_KEY).update(payload).digest('hex')
 const response=await fetch('https://shift-office-green.vercel.app/api/tokilog-photo',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({payload,mac}),redirect:'error',signal:AbortSignal.timeout(32000)})
 sent=response.ok&&(await response.json()).sent===true
 }catch{}
 const done=await rpc({op:'maildone',key,id,claim:job.claim,sent})
 return sent&&done.ok
 }catch{return false}
}
