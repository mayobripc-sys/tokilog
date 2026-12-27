import {createHmac} from 'node:crypto'
export async function deliver(rpc,key,id,proof){
 try{
 const job=await rpc({op:'claim',key,id,proof})
 if(!job.claim)return !!job.sent
 let sent=false,delivered=[]
 try{
 const payload=JSON.stringify({time:Date.now(),recordId:id,ticket:job.claim})
 const mac=createHmac('sha256',process.env.TOKILOG_RELAY_KEY).update(payload).digest('hex')
 const response=await fetch('https://shift-office-green.vercel.app/api/tokilog-photo',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({payload,mac}),redirect:'error',signal:AbortSignal.timeout(40000)})
 if(response.ok){
 const result=await response.json()
 delivered=Array.isArray(result.delivered)?result.delivered:[]
 sent=result.sent===true
 }
 }catch{}
 const done=await rpc({op:'maildone',key,id,claim:job.claim,sent,delivered})
 return sent&&done.ok
 }catch{return false}
}
