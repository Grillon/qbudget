'use strict';
// 0.25.3 : tags devinés par les associations de libellés, à confirmer ou refuser.
const test=require('node:test');const assert=require('node:assert/strict');
global.QBudgetEngine=require('../src/engine.js');
const e=global.QBudgetEngine,tags=require('../src/tags.js');
const model=()=>({rows:[
 {id:'a',bank:'BPS',date:'2026-10-01',desc:'CB CARREFOUR 01/10',amount:-50},
 {id:'b',bank:'BPS',date:'2026-10-05',desc:'CB CARREFOUR 05/10',amount:-30},
 {id:'c',bank:'BPS',date:'2026-10-06',desc:'Cinéma',amount:-12},
 {id:'f',bank:'BPS',date:'2026-11-01',desc:'CB CARREFOUR',amount:-40,forecast:true}],
 notes:{b:{tags:['courses']}},references:{},rules:{},accounts:[],
 labelAssociations:[{tag:'courses',patterns:['carrefour']},{tag:'loisirs',patterns:['cinéma']}]});

test('devinés : tags d’association non confirmés, prévisions exclues, groupés par association',()=>{
 const g=tags.guessedTags(model());
 assert.deepEqual(g.map(x=>[x.tag,x.rows.map(r=>r.id)]),[['courses',['a']],['loisirs',['c']]]);
 assert.deepEqual(g[0].patterns,['carrefour']);
});
test('confirmer : le tag devient manuel et reste si l’association disparaît',()=>{
 const m=model();tags.confirmGuessed(m,['a'],'courses');
 assert.deepEqual(e.manualTagsFor(m,m.rows[0]),['courses']);
 assert.deepEqual(tags.guessedTags(m).map(x=>x.tag),['loisirs']);
 m.labelAssociations=[];assert.deepEqual(e.tagsFor(m,m.rows[0]),['courses']);
});
test('refuser : l’association ne l’applique plus à cette opération seulement ; rétablir',()=>{
 const m=model();tags.refuseGuessed(m,'a','courses');
 assert.deepEqual(e.tagsFor(m,m.rows[0]),[]);
 assert.deepEqual(e.tagsFor(m,{id:'z',desc:'CB CARREFOUR'}),['courses'],'autres opérations inchangées');
 assert.deepEqual(tags.refusedGuesses(m).map(x=>[x.row.id,x.tag]),[['a','courses']]);
 assert.equal(tags.guessedTags(m).some(g=>g.tag==='courses'),false);
 tags.restoreRefused(m,'a','courses');
 assert.deepEqual(e.tagsFor(m,m.rows[0]),['courses']);assert.equal(m.notes.a.refusedTags,undefined);
});
test('un tag manuel prime sur un refus',()=>{
 const m=model();tags.refuseGuessed(m,'b','courses');
 assert.deepEqual(e.tagsFor(m,m.rows[1]),['courses']);
});
test('sans association : rien de deviné',()=>{
 const m=model();m.labelAssociations=[];assert.deepEqual(tags.guessedTags(m),[]);
});
