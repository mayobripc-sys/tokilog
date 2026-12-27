import {build} from 'esbuild'
import {cpSync} from 'node:fs'
cpSync('public','dist',{recursive:true})
await build({entryPoints:['src/index.jsx'],bundle:true,minify:true,jsx:'automatic',outfile:'dist/app.js',define:{'process.env.NODE_ENV':'"production"'}})
import {readFileSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
const revision=createHash('sha256')
for(const f of ['app.js','app.css','index.html','sw.js','city.svg','favicon.svg','manifest.webmanifest','icon-180.png','icon-192.png','icon-512.png'])revision.update(readFileSync('dist/'+f))
writeFileSync('dist/sw.js',readFileSync('public/sw.js','utf8').replace('__BUILD__',revision.digest('hex').slice(0,16)))
