#!/usr/bin/env node
'use strict';
// Un seul déploiement Pages contient main à la racine, dev dans /dev/ et, si fourni, devC dans /devC/.
const fs=require('node:fs');
const path=require('node:path');

// Chaque aperçu a son propre préfixe de stockage et son bandeau : aucune donnée partagée entre les versions.
const PREVIEWS={
 dev:{prefix:'qbudget-dev-',banner:'<aside style="padding:10px 20px;background:#fff3cd;color:#664d03" aria-label="Version de développement">Version de développement · données locales séparées · <a href="../">Version principale</a></aside>'},
 devC:{prefix:'qbudget-devC-',banner:'<aside style="padding:10px 20px;background:#e0f2fe;color:#0c4a6e" aria-label="Version devC">Version devC · proposition de nouvelle interface · données locales séparées · <a href="../">Version principale</a> · <a href="../dev/">Version de développement</a></aside>'}
};
function copySite(source,target,preview=null){
 const html=fs.readFileSync(path.join(source,'index.html'),'utf8');
 const scripts=[...html.matchAll(/<script\b[^>]*\bsrc=["']([^"']+)["']/gi)].map(m=>m[1].replace(/^\.\//,''));
 const styles=[];
 for(const [tag] of html.matchAll(/<link\b[^>]*>/gi)){
  if(!/\srel\s*=\s*["']stylesheet["']/i.test(tag))continue;
  const href=tag.match(/\shref\s*=\s*["']([^"']+)["']/i)?.[1];
  if(href)styles.push(href.replace(/^\.\//,''));
 }
 for(const asset of scripts)if(!/^(?:plotly\.min\.js|src\/[A-Za-z0-9_.-]+\.js)$/.test(asset))throw Error('Asset non autorisé : '+asset);
 for(const asset of styles)if(!/^src\/[A-Za-z0-9_.-]+\.css$/.test(asset))throw Error('Asset non autorisé : '+asset);
 for(const asset of new Set(['index.html',...scripts,...styles])){
  const input=path.join(source,asset),output=path.join(target,asset);
  if(fs.realpathSync(input)!==path.join(fs.realpathSync(source),asset))throw Error('Asset hors du site ou lien symbolique : '+asset);
  fs.mkdirSync(path.dirname(output),{recursive:true});
  if(preview&&(asset==='index.html'||asset==='src/ui.js')){
   let text=fs.readFileSync(input,'utf8');
   const {prefix,banner}=PREVIEWS[preview];
   text=text.replace(/(['"])qbudget-(mvp-1|layout-v1)\1/g,(_,quote,key)=>quote+prefix+key+quote);
   if(asset==='index.html')text=text.replace(/<body\b[^>]*>/i,tag=>tag+banner);
   fs.writeFileSync(output,text);
  }else fs.copyFileSync(input,output);
 }
}

function buildPages(main,dev,output,devC=null){
 main=path.resolve(main);dev=path.resolve(dev);output=path.resolve(output);if(devC)devC=path.resolve(devC);
 if(fs.existsSync(output))throw Error('Le dossier de publication existe déjà : '+output);
 for(const source of [main,dev,devC].filter(Boolean))if(output===source||output.startsWith(source+path.sep))throw Error('La publication doit être hors des dossiers sources');
 copySite(main,output);
 copySite(dev,path.join(output,'dev'),'dev');
 if(devC)copySite(devC,path.join(output,'devC'),'devC');
 fs.writeFileSync(path.join(output,'.nojekyll'),'');
}

if(require.main===module){
 const [main,dev,output,devC]=process.argv.slice(2);
 if(!main||!dev||!output){console.error('Usage: node scripts/build-pages.js MAIN_DIR DEV_DIR OUTPUT_DIR [DEVC_DIR]');process.exitCode=1}
 else try{buildPages(main,dev,output,devC)}catch(error){console.error(error.message);process.exitCode=1}
}
module.exports={buildPages};
