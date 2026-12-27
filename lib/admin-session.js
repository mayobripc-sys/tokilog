import {createCipheriv,createDecipheriv,createHmac,randomBytes} from 'node:crypto'
const name='__Host-tokilog-admin'
const lifetime=7*86400
function secret(){
 return createHmac('sha256',process.env.TOKILOG_SECRET).update('tokilog-admin-cookie-v1').digest()
}
function setCookie(res,value,age){
 res.setHeader('Set-Cookie',name+'='+value+'; Max-Age='+age+'; Path=/; Secure; HttpOnly; SameSite=Strict')
}
export function forget(res){setCookie(res,'',0)}
export function remember(res,key){
 const iv=randomBytes(12), cipher=createCipheriv('aes-256-gcm',secret(),iv)
 const id=randomBytes(16).toString('hex')
 const body=JSON.stringify({id,key,expires:Date.now()+lifetime*1000})
 const value=Buffer.concat([iv,cipher.update(body,'utf8'),cipher.final(),cipher.getAuthTag()])
 setCookie(res,value.toString('base64url'),lifetime)
 return id
}
export function readSession(req){
 try{
 const pair=req.headers.cookie?.split(/;\s*/).find(x=>x.startsWith(name+'='))
 if(!pair)return null
 const b=Buffer.from(pair.slice(name.length+1),'base64url')
 const decipher=createDecipheriv('aes-256-gcm',secret(),b.subarray(0,12))
 decipher.setAuthTag(b.subarray(-16))
 const session=JSON.parse(Buffer.concat([decipher.update(b.subarray(12,-16)),decipher.final()]).toString())
 return session.expires>Date.now()?session:null
 }catch{return null}
}
