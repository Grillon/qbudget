#!/usr/bin/env node
'use strict';
// Changer de version partout : node scripts/bump-version.js 0.33.0 (l'ancienne est lue dans package.json).
const fs=require('node:fs'),path=require('node:path'),{execFileSync}=require('node:child_process');
const root=path.resolve(__dirname,'..'),next=process.argv[2],old=require('../package.json').version;
if(!/^\d+\.\d+\.\d+$/.test(next||''))throw Error('Version attendue, par exemple 0.33.0');
const places=[['package.json','"version": "@"'],['src/annotations.js',"const version='@'"],['src/plotly-fr.js',"const version='@'"],['src/tags.js',"const version='@'"],['src/engine.js',"return {version:'@'"],['src/ui.js',"UI_VERSION='@'"],['README.md','# qbudget V@']];
// Tout vérifier avant d'écrire.
const edits=places.map(([file,pattern])=>{const full=path.join(root,file),text=fs.readFileSync(full,'utf8'),from=pattern.replace('@',old);if(text.split(from).length!==2)throw Error(file+' : version '+old+' introuvable ou répétée');return [full,text.replace(from,()=>pattern.replace('@',next))]});
for(const [full,text] of edits)fs.writeFileSync(full,text);
for(const script of ['sync-version.js','build-demo.js'])execFileSync(process.execPath,[path.join(__dirname,script)],{stdio:'inherit'});
console.log(old+' → '+next);
