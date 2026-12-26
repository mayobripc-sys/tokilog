import {createRoot} from 'react-dom/client'
import Main from './main.jsx'
import './globals.css'
createRoot(document.getElementById('app')).render(<Main/>)
if('serviceWorker' in navigator)navigator.serviceWorker.register('/sw.js',{updateViaCache:'none'}).catch(()=>{})
