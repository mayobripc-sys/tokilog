import {build} from 'esbuild'
import {cpSync} from 'node:fs'
cpSync('public','dist',{recursive:true})
await build({entryPoints:['src/index.jsx'],bundle:true,minify:true,jsx:'automatic',outfile:'dist/app.js',define:{'process.env.NODE_ENV':'"production"'}})
import {readFileSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
const revision=createHash('sha256')
for(const f of ['app.js','app.css','index.html','sw.js','city.svg','favicon.svg','manifest.webmanifest','icon-180.png','icon-192.png','icon-512.png'])revision.update(readFileSync('dist/'+f))
writeFileSync('dist/sw.js',readFileSync('public/sw.js','utf8').replace('__BUILD__',revision.digest('hex').slice(0,16)))

// A separate launch URL keeps the member shortcut and its saved link intact.
cpSync('dist/app.js','dist/admin.js')
const adminManifest={...JSON.parse(readFileSync('public/manifest.webmanifest','utf8')),name:'トキログ管理',short_name:'トキログ管理',id:'/admin.html',start_url:'/admin.html',scope:'/admin.html'}
writeFileSync('dist/admin.webmanifest',JSON.stringify(adminManifest))
writeFileSync('dist/admin.html',readFileSync('public/index.html','utf8')
 .replace('<html lang="ja">','<html lang="ja" data-admin="true">')
 .replace('/manifest.webmanifest','/admin.webmanifest')
 .replace('/app.js','/admin.js')
 .replace('トキログ｜時間・位置記録','トキログ管理')
 .replace('content="トキログ"','content="トキログ管理"'))
