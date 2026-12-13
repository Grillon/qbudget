'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {matchesTagStates}=require('../src/editor.js');
const rows={fe:['famille','epargne'],f:['famille'],e:['epargne'],c:['courses'],fc:['famille','courses'],none:[]};
const pick=opts=>Object.keys(rows).filter(id=>matchesTagStates(t=>rows[id].includes(t),opts));

test('aucun tag choisi : tout passe',()=>assert.deepEqual(pick({}),Object.keys(rows)));
test('sélection OU par défaut',()=>assert.deepEqual(pick({include:['famille','courses']}),['fe','f','c','fc']));
test('sélection ET en option',()=>assert.deepEqual(pick({include:['famille','courses'],combine:'all'}),['fc']));
test('exclusion seule : le reste s’affiche',()=>assert.deepEqual(pick({exclude:['epargne']}),['f','c','fc','none']));
test('l’exclusion prime par défaut',()=>assert.deepEqual(pick({include:['famille'],exclude:['epargne']}),['f','fc']));
test('compositions acceptées : famille + epargne reste, epargne seul est exclu',()=>{
 assert.deepEqual(pick({include:['famille'],exclude:['epargne'],compose:true}),['fe','f','fc']);
 assert.deepEqual(pick({exclude:['epargne'],compose:true}),['f','c','fc','none']);
});
test('ET + compositions',()=>assert.deepEqual(pick({include:['famille','epargne'],exclude:['epargne'],combine:'all',compose:true}),['fe']));
