import piexif from 'piexifjs'
export const algorithm={name:'ECDSA',hash:'SHA-256'}
export const curve={name:'ECDSA',namedCurve:'P-256'}
export const encode=s=>new TextEncoder().encode(s)
export const base64=buffer=>btoa(String.fromCharCode(...new Uint8Array(buffer)))
export const binary=s=>Uint8Array.from(atob(s),ch=>ch.charCodeAt(0))
export const signed=p=>encode(JSON.stringify([1,p.id,p.stamp,p.lat,p.lng,p.accuracy,p.kind,p.fix,p.memo,p.jpg]))
const position=x=>[[Math.floor(Math.abs(x)),1],[0,1],[Math.round((Math.abs(x)%1)*36000000),10000]]
function exif({lat,lng,stamp}){
 const dt=new Date(stamp+32400000).toISOString().slice(0,19).replaceAll('-',':').replace('T',' ')
 const date=new Date(stamp)
 return {'0th':{305:'Tokilog',306:dt},Exif:{36867:dt,36868:dt},GPS:{
  1:lat<0?'S':'N',2:position(lat),3:lng<0?'W':'E',4:position(lng),
  7:[[date.getUTCHours(),1],[date.getUTCMinutes(),1],[date.getUTCSeconds(),1]],
  29:date.toISOString().slice(0,10).replaceAll('-',':')
 }}
}
export function attach(jpeg,p){
 const meta=exif(p)
 for(const key of [2,4]){
 const v=meta.GPS[key],min=Math.floor(v[2][0]/600000)
 v[0][0]+=Math.floor(min/60);v[1][0]=min%60;v[2][0]%=600000
 }
 return piexif.insert(piexif.dump(meta),jpeg).split(',')[1]
}
export function checkExif(p){
 const tags=piexif.load('data:image/jpeg;base64,'+p.jpg)
 const gps=tags.GPS
 const coord=(key)=>gps[key].reduce((a,[n,d],i)=>a+n/d/60**i,0)*(['S','W'].includes(gps[key-1])?-1:1)
 const want=exif(p)
 return tags.Exif[36867]===want.Exif[36867]&&tags['0th'][306]===want['0th'][306]&&
 gps[29]===want.GPS[29]&&JSON.stringify(gps[7])===JSON.stringify(want.GPS[7])&&
 Math.abs(coord(2)-p.lat)<1e-7&&Math.abs(coord(4)-p.lng)<1e-7
}
export const deviceMessage=(op,key,p)=>encode(JSON.stringify(['tokilog-device-v1',op,key,p.id,p.at,p.kind,p.lat,p.lng,p.accuracy,p.memo,p.fix,p.signature]))
