import {useState,useEffect} from 'react'
import {Share,SquarePlus,ChevronDown} from 'lucide-react'

export function standalone(){
 return typeof window!=='undefined'&&(navigator.standalone===true||window.matchMedia?.('(display-mode: standalone)').matches)
}
let offer
if(typeof window!=='undefined'){
 window.addEventListener('beforeinstallprompt',event=>{
 if(!location.hash.startsWith('#m='))return
 event.preventDefault()
 offer=event
 })
 window.addEventListener('appinstalled',()=>{offer=null})
}
export function Install({children}){
 const [guide,show]=useState(false),[installed,done]=useState(false),[browser,choose]=useState(false)
 useEffect(()=>{
 const finish=()=>done(true)
 window.addEventListener('appinstalled',finish)
 return()=>window.removeEventListener('appinstalled',finish)
 },[])
 if(standalone())return children
 const android=/Android/i.test(navigator.userAgent)
 async function add(){
 if(offer){
 const event=offer;offer=null
 try{
 await event.prompt()
 if((await event.userChoice).outcome==='accepted'){done(true);return}
 }catch{}
 }
 show(!guide)
 }
 return <div className="install">
 <img src="/icon-180.png" width="56" height="56" alt=""/>
 <h3>ホーム画面から使う</h3>
 <p>端末登録は、追加した「トキログ」のアイコンから開いて申請してください。</p>
 {installed?<b>ホーム画面の「トキログ」を開いてください。</b>:<>
 <button type="button" onClick={add} aria-expanded={guide}><SquarePlus/>ホーム画面に追加<ChevronDown/></button>
 {guide&&<div className="steps">
 {android?<ol><li>Chrome のメニュー「︙」を開く</li><li>「ホーム画面に追加」から「インストール」または「追加」を選ぶ</li></ol>:<>
 <b>iPhone・iPad の Safari</b>
 <ol><li>画面下の「…」から <Share size={16}/>「共有」をタップ</li><li>「ホーム画面に追加」を選ぶ</li><li>「Webアプリとして開く」をオンにして「追加」をタップ</li></ol>
 <small>「共有」が直接表示されている場合は、そのボタンを押します。LINEなどで開いている場合は、先にSafariで専用URLを開いてください。</small></>}
 <p>追加後はこの画面を閉じ、アイコンから開いて「この端末の登録を申請」を押してください。</p></div>}
 </>}
 <button type="button" className="plain" aria-expanded={browser} onClick={()=>choose(!browser)}>{browser?'ブラウザでの申請を閉じる':'ブラウザのまま登録する'}</button>
 {browser&&children}
 </div>
}
export function LaunchHelp(){
 const [error,set]=useState('')
 if(!standalone())return null
 function open(e){
 e.preventDefault()
 try{
 const url=new URL(new FormData(e.currentTarget).get('link'))
 if(url.origin!==location.origin||!/^#m=[0-9a-f]{32}$/.test(url.hash))throw Error()
 localStorage.setItem('tokilog-launch',url.hash)
 location.hash=url.hash
 }catch{set('配布された専用URLを確認してください。')}
 }
 return <form className="launchHelp" onSubmit={open}><h2>メンバー用ページを開く</h2><p>専用ページを引き継げなかった場合は、配布されたURLを貼り付けてください。</p><input type="url" placeholder="メンバー専用URL" aria-label="メンバー専用URL" name="link" required/><button>専用ページを開く</button>{error&&<p role="alert">{error}</p>}</form>
}
