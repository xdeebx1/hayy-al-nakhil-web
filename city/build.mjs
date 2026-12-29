import * as esbuild from 'esbuild';
import { execSync } from 'node:child_process';
const COMMIT = (() => { try { return execSync('git rev-parse --short HEAD').toString().trim(); } catch { return 'dev'; } })();
import { cpSync, mkdirSync, rmSync, existsSync } from 'node:fs';
rmSync('dist',{recursive:true,force:true}); mkdirSync('dist',{recursive:true});
await esbuild.build({entryPoints:['src/main.js'],bundle:true,minify:false,format:'iife',target:['es2020'],outfile:'dist/bundle.js',
  alias:{'three':'./node_modules/three','three/addons':'./node_modules/three/examples/jsm'},define:{'__COMMIT__':JSON.stringify(COMMIT)},logLevel:'info'});
cpSync('index.html','dist/index.html');
await esbuild.build({entryPoints:['car-test.mjs'],bundle:true,minify:false,format:'iife',target:['es2020'],outfile:'dist/car-test.js',
  alias:{'three':'./node_modules/three','three/addons':'./node_modules/three/examples/jsm'},logLevel:'silent'});
cpSync('car-test.html','dist/car-test.html');
await esbuild.build({entryPoints:['giza-route.mjs'],bundle:true,minify:false,format:'iife',target:['es2020'],outfile:'dist/giza/giza.js',
  alias:{'three':'./node_modules/three','three/addons':'./node_modules/three/examples/jsm'},logLevel:'silent'});
cpSync('giza.html','dist/giza/index.html');
await esbuild.build({entryPoints:['district-route.mjs'],bundle:true,minify:false,format:'iife',target:['es2020'],outfile:'dist/district/district.js',
  alias:{'three':'./node_modules/three','three/addons':'./node_modules/three/examples/jsm'},define:{'__COMMIT__':JSON.stringify(COMMIT)},logLevel:'silent'});
cpSync('district.html','dist/district/index.html');
await esbuild.build({entryPoints:['cairo-route.mjs'],bundle:true,minify:false,format:'iife',target:['es2020'],outfile:'dist/cairo/cairo.js',
  alias:{'three':'./node_modules/three','three/addons':'./node_modules/three/examples/jsm'},define:{'__COMMIT__':JSON.stringify(COMMIT)},logLevel:'silent'});
cpSync('cairo.html','dist/cairo/index.html');
cpSync('public/geo','dist/cairo/geo',{recursive:true});
await esbuild.build({entryPoints:['world-route.mjs'],bundle:true,minify:false,format:'iife',target:['es2020'],outfile:'dist/world/world.js',
  alias:{'three':'./node_modules/three','three/addons':'./node_modules/three/examples/jsm'},define:{'__COMMIT__':JSON.stringify(COMMIT)},logLevel:'silent'});
cpSync('world.html','dist/world/index.html');
cpSync('public/geo','dist/world/geo',{recursive:true});
cpSync('assets','dist/world/assets',{recursive:true});
cpSync('../ground/textures_half','dist/world/ground/textures_half',{recursive:true});
await esbuild.build({entryPoints:['la-route.mjs'],bundle:true,minify:false,format:'iife',target:['es2020'],outfile:'dist/la/la.js',
  alias:{'three':'./node_modules/three','three/addons':'./node_modules/three/examples/jsm'},define:{'__COMMIT__':JSON.stringify(COMMIT)},logLevel:'silent'});
cpSync('la.html','dist/la/index.html');
cpSync('public/la','dist/la/la',{recursive:true});
cpSync('assets','dist/assets',{recursive:true});
cpSync('../ground/src','dist/ground/src',{recursive:true});
cpSync('../ground/textures','dist/ground/textures',{recursive:true});
if (existsSync('../ground/textures_half')) cpSync('../ground/textures_half','dist/ground/textures_half',{recursive:true});
