import {build} from 'esbuild'
import {cpSync} from 'node:fs'
cpSync('public','dist',{recursive:true})
await build({entryPoints:['src/index.jsx'],bundle:true,minify:true,jsx:'automatic',outfile:'dist/app.js',define:{'process.env.NODE_ENV':'"production"'}})
