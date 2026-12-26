let opening
function db(){
 return opening??=new Promise((resolve,reject)=>{
 const r=indexedDB.open('tokilog-device',1)
 r.onupgradeneeded=()=>{r.result.createObjectStore('device');r.result.createObjectStore('photos')}
 r.onsuccess=()=>resolve(r.result)
 r.onerror=()=>reject(r.error)
 })
}
export async function localData(store,method,...params){
 const connection=await db()
 return new Promise((resolve,reject)=>{
 const tx=connection.transaction(store,method.startsWith('get')?'readonly':'readwrite')
 const query=tx.objectStore(store)[method](...params)
 tx.oncomplete=()=>resolve(query.result)
 tx.onabort=()=>reject(tx.error)
 tx.onerror=()=>reject(tx.error)
 })
}
export const device=(method,...args)=>localData('device',method,...args)
export const photos=(method,...args)=>localData('photos',method,...args)
