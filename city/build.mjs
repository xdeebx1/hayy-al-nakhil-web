import * as esbuild from 'esbuild';
import { cpSync, mkdirSync, rmSync, existsSync } from 'node:fs';
rmSync('dist',{recursive:true,force:true}); mkdirSync('dist',{recursive:true});
await esbuild.build({entryPoints:['src/main.js'],bundle:true,minify:false,format:'iife',target:['es2020'],outfile:'dist/bundle.js',
  alias:{'three':'./node_modules/three','three/addons':'./node_modules/three/examples/jsm'},logLevel:'info'});
cpSync('index.html','dist/index.html');
await esbuild.build({entryPoints:['car-test.mjs'],bundle:true,minify:false,format:'iife',target:['es2020'],outfile:'dist/car-test.js',
  alias:{'three':'./node_modules/three','three/addons':'./node_modules/three/examples/jsm'},logLevel:'silent'});
cpSync('car-test.html','dist/car-test.html');
cpSync('assets','dist/assets',{recursive:true});
cpSync('../ground/src','dist/ground/src',{recursive:true});
cpSync('../ground/textures','dist/ground/textures',{recursive:true});
if (existsSync('../ground/textures_half')) cpSync('../ground/textures_half','dist/ground/textures_half',{recursive:true});
