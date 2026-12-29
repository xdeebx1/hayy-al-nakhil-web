import * as esbuild from 'esbuild';
import { cpSync, mkdirSync, rmSync, readFileSync, writeFileSync } from 'node:fs';
rmSync('dist',{recursive:true,force:true}); mkdirSync('dist',{recursive:true});
await esbuild.build({entryPoints:['src/main.js'],bundle:true,minify:true,format:'iife',target:['es2020'],outfile:'dist/bundle.js',
  alias:{'three':'./node_modules/three','three/addons':'./node_modules/three/examples/jsm'},logLevel:'info'});
const stamp=Date.now().toString(36);
writeFileSync('dist/index.html', readFileSync('index.html','utf8').replace('./bundle.js',`./bundle.js?v=${stamp}`));
cpSync('styles.css','dist/styles.css'); cpSync('assets','dist/assets',{recursive:true});
