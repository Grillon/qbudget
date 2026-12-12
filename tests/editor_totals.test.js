'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const editor=require('../src/editor.js');

test('total signé des opérations filtrées, sans erreur d’arrondi',()=>{
 const t=editor.operationTotals([{amount:-15.1},{amount:-24.9},{amount:-80},{amount:0.1},{amount:0.2}]);
 assert.equal(t.count,5);assert.equal(t.net,-119.7);assert.equal(t.debit,-120);assert.equal(t.credit,0.3);
});
test('format : total seul pour des dépenses, détail si mélange',()=>{
 const space=s=>s.replace(/[  ]/g,' ');
 assert.equal(space(editor.formatTotals(editor.operationTotals([{amount:-15},{amount:-25}]))),'total −40,00 €');
 assert.equal(space(editor.formatTotals(editor.operationTotals([{amount:-150},{amount:30}]))),'total −120,00 € (−150,00 € de dépenses / +30,00 € de recettes)');
 assert.equal(editor.formatTotals(editor.operationTotals([])),'');
});
test('les autres devises sont totalisées à part, les lignes absentes ignorées',()=>{
 const t=editor.operationTotals([{amount:-10},{amount:-5,currency:'USD'},undefined,{amount:'x'}]);
 assert.equal(t.count,2);assert.equal(t.net,-10);assert.deepEqual(t.other,{USD:-5});
 assert.match(editor.formatTotals(t),/total −10,00\s€ · −5,00\sUSD/);
});

test('recettes : le moteur ventile les montants positifs présentés en miroir, sans toucher aux dépenses',()=>{
 const fs=require('node:fs'),path=require('node:path');
 const engine=require('../src/engine.js');
 const js=fs.readFileSync(path.join(__dirname,'../src/ui.js'),'utf8');
 const source=js.match(/const mirroredIncome=(.*);\n/)[1];
 const mirroredIncome=eval(source);
 const model={rows:[],notes:{},tagCategories:[]};
 const rows=[{id:'a',amount:2000,desc:'SALAIRE'},{id:'b',amount:-50,desc:'COURSES'},{id:'c',amount:300,desc:'CAF'}];
 const tree=engine.expenseBreakdown(model,mirroredIncome(rows),[]);
 assert.equal(tree.values[0],2300);
 assert.deepEqual(mirroredIncome(rows).map(r=>r.id),['a','c']);
 assert.equal(rows[0].amount,2000);
 const pie=engine.expenseCategoryTotals(model,mirroredIncome(rows),'');
 assert.equal(pie.reduce((s,x)=>s+x[1],0),2300);
});
