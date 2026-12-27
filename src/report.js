export const local=t=>new Date(t+32400000).toISOString()
export const day=t=>local(t).slice(0,10)
export const hour=t=>local(t).slice(11,19)
export const map=r=>"https://www.google.com/maps/search/?api=1&query="+r.lat+","+r.lng
export function data(rows){
const titles=['日付','時刻（日本）','番号','名前','グループ','区分','記録の種類','住所（付近）','施設候補','緯度','経度','精度(m)','地図URL','記録ID','記録方法','受付日時（日本）','メール','端末識別ID','端末・ブラウザ','行動メモ']
return [[...titles.map(value=>({value,fontWeight:'bold',backgroundColor:'#2256CE',color:'#FFFFFF'}))],...rows.map((r,i)=>{
 const d=r.stamp/86400000+25569+9/24
 return [Math.floor(d),d%1,r.num,r.name,r.team,r.fix?'修正':'通常',r.kind||'未分類',r.address,r.place,r.lat,r.lng,r.accuracy,map(r),r.id,r.uploaded_at?'写真（署名確認済）':'通常',r.uploaded_at?local(Date.parse(r.uploaded_at)).slice(0,19).replace('T',' '):'',r.uploaded_at?(r.sent_at?'送信済み':'送信待ち'):'',r.device_id||'',r.device_label||'',r.memo??''].map((value,j)=>({value,...(j===19?{wrap:true}:{}),...(j<2?{format:j?'hh:mm:ss':'yyyy/mm/dd'}:{}),backgroundColor:i%2?'#EFF6FF':'#FFFFFF'}))
})]}
export const options={sheet:'時間記録',stickyRowsCount:1,columns:[15,16,11,20,20,10,15,48,38,19,19,13,75,42,23,24,15,42,25,52].map(width=>({width}))}
export async function download(rows){
const {default:write}=await import('write-excel-file/browser')
await write(data(rows),options).toFile('トキログ_'+day(Date.now())+'.xlsx')
}
