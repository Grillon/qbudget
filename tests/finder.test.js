'use strict';
// 0.33.0 : recherche de fonctions. Chaque destination existe, chaque carte est trouvable.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const finder=require('../src/finder.js'),html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
const first=q=>finder.search(q)[0]?.title;
test('recherche : destinations présentes dans la page',()=>{
 for(const e of finder.entries)for(const id of [e.target,e.open].filter(Boolean))assert.ok(html.includes(`id="${id}"`),`${e.title} : ${id}`);
});
test('recherche : aucune carte oubliée',()=>{
 const targets=new Set(finder.entries.map(e=>e.target)),cards=[...html.matchAll(/<(?:div|section|details)[^>]*class="card[^"]*"[^>]*>/g)].map(m=>/id="(\w+)"/.exec(m[0])?.[1]).filter(Boolean);
 const covered=new Set([...targets,'bankMatchesCard','analysisRowsCard']);
 assert.deepEqual(cards.filter(id=>!covered.has(id)&&html.includes(`id="${id}" data-workspace`)),[]);
});
test('recherche : accents, pluriels, mots courants et ancien vocabulaire',()=>{
 assert.equal(first('tresorerie'),'Trésoreries par Entité');assert.equal(first('doublon'),'Doublons possibles');assert.equal(first('récurrence'),'Récurrences');
 assert.equal(first('km'),'Indemnités kilométriques (IK)');assert.equal(first('mon solde est faux'),'Solde de référence');assert.equal(first('solde faux'),'Solde de référence');
 assert.ok(finder.search('rapprochements').some(e=>e.title==='Doublons possibles'));assert.equal(finder.search('zzz').length,0);assert.equal(finder.search('').length,finder.entries.length);
});
