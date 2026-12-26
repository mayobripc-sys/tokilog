import {createHmac,webcrypto} from 'node:crypto'
import {binary,algorithm,curve,signed,checkExif} from './proof.js'
const cert=(key,publicKey,issued)=>createHmac('sha256',process.env.TOKILOG_SECRET).update(JSON.stringify(['photo-v1',key,publicKey,issued])).digest('hex')
export async function enroll(key,publicKey){
 if(typeof publicKey!=='string'||publicKey.length>140)throw Error()
 await webcrypto.subtle.importKey('spki',binary(publicKey),curve,false,['verify'])
 const issued=Date.now()
 return {issued,certificate:cert(key,publicKey,issued)}
}
export async function verify(key,p){
 try{
 const {publicKey,issued,certificate,signature,id,stamp,jpg}=p
 if(typeof publicKey!=='string'||publicKey.length>140||!Number.isSafeInteger(issued)||certificate!==cert(key,publicKey,issued))return false
 if(!Number.isSafeInteger(stamp)||stamp<issued-300000||stamp>Date.now()+300000||typeof id!=='string'||!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(id))return false
 if(typeof jpg!=='string'||jpg.length>1800000||!jpg.startsWith('/9j/')||typeof signature!=='string'||signature.length>110)return false
 const pub=await webcrypto.subtle.importKey('spki',binary(publicKey),curve,false,['verify'])
 if(!await webcrypto.subtle.verify(algorithm,pub,binary(signature),signed(p)))return false
 return checkExif(p)
 }catch{return false}
}
