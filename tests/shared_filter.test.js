'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const engine=require('../src/engine.js');
const visual=require('../src/visual-select.js');
const tags=require('../src/tags.js');
const editor=require('../src/editor.js');

function fixture(){
 const rows=[
  {id:'old',bank:'A',date:'2025-06-10',desc:'COURSES ANCIENNES',amount:-500,currency:'EUR'},
  {id:'fe',bank:'A',date:'2026-03-02',desc:'CADEAU',amount:-40,currency:'EUR'},
  {id:'f',bank:'A',date:'2026-04-05',desc:'SORTIE',amount:-60,currency:'EUR'},
  {id:'e',bank:'A',date:'2026-05-06',desc:'LIVRET',amount:-100,currency:'EUR'},
  {id:'sal',bank:'A',date:'2026-05-28',desc:'SALAIRE',amount:2500,currency:'EUR'},
  {id:'tr',bank:'A',date:'2026-06-01',desc:'VIR INTERNE',amount:-300,currency:'EUR'},
  {id:'loyer',bank:'A',date:'2026-06-05',desc:'LOYER',amount:-800,currency:'EUR'},
  {id:'futur',bank:'A',date:'2026-07-20',desc:'PREVU',amount:-90,currency:'EUR',manual:true,nature:'planned'}
 ];
 return {rows,accounts:['A'],excludedAccounts:[],references:{},rules:{},labelAssociations:[],
  notes:{fe:{tags:['famille','epargne']},f:{tags:['famille']},e:{tags:['epargne']},tr:{tags:['transfert_intercomptes']},loyer:{tags:['logement'],type:'recurrent'},futur:{tags:['famille']}},
  tagCategories:[{name:'Entité',tags:['famille','epargne','logement'],source:'tags'},{name:'Périodicité',tags:['Récurrent','Ponctuel'],source:'type'},{name:'Traitement',tags:['transfert_intercomptes'],source:'tags'}]};
}
const ids=(m,filter)=>m.rows.filter(r=>engine.operationMatchesFilter(m,r,filter)).map(r=>r.id);

test('moteur : OU, ET, exclusion prioritaire et compositions',()=>{
 const m=fixture();
 assert.deepEqual(ids(m,{tags:['famille','logement'],tagMode:'any'}),['fe','f','loyer','futur']);
 assert.deepEqual(ids(m,{tags:['famille','epargne']}),['fe']);
 assert.deepEqual(ids(m,{tags:['famille'],tagMode:'any',excludeTags:['epargne']}),['f','futur']);
 assert.deepEqual(ids(m,{tags:['famille'],tagMode:'any',excludeTags:['epargne'],compose:true}),['fe','f','futur']);
 assert.deepEqual(ids(m,{excludeTags:['famille','transfert_intercomptes']}),['old','e','sal','loyer']);
});
test('moteur : le tag issu du type (Récurrent) est reconnu comme dans le journal',()=>{
 const m=fixture();
 assert.deepEqual(ids(m,{tags:['Récurrent']}),['loyer']);
 assert.equal(engine.rowHasTag(m,m.rows[6],'récurrent'),true);
});
test('moteur : compatibilité — ET par défaut, filtre actif dès une exclusion',()=>{
 const m=fixture();
 assert.deepEqual(ids(m,{tags:['famille','epargne']}),ids(m,{tags:['famille','epargne'],tagMode:'all'}));
 assert.equal(engine.hasOperationFilter({excludeTags:['epargne']}),true);
 assert.equal(engine.hasOperationFilter({tags:[],excludeTags:[]}),false);
});
test('période : rien avant le début, prévision seulement au-delà de la date bancaire',()=>{
 const m=fixture(),at='2026-06-30';
 const realised=visual.analysisRows(m,{at,until:at,from:'2025-07-01'});
 assert.ok(!realised.rows.some(r=>r.id==='old'));
 assert.ok(!realised.rows.some(r=>r.id==='futur'));
 const tree=engine.expenseBreakdown(m,realised.rows,[]);
 assert.equal(tree.values[0],40+60+100+300+800);
 const withForecast=visual.analysisRows(m,{at,until:'2026-08-31',from:'2025-07-01'});
 assert.ok(withForecast.rows.some(r=>r.id==='futur'));
 assert.equal(visual.analysisRows(m,{at,until:at}).rows.some(r=>r.id==='old'),true);
});
test('référentiel unique : total du journal = racine du sunburst pour la même période et les mêmes tags',()=>{
 const m=fixture(),at='2026-06-30',from='2025-07-01';
 for(const filter of [{},{tags:['famille'],tagMode:'any',excludeTags:['epargne']},{excludeTags:['logement']}]){
  const analysis=visual.analysisRows(m,{at,until:at,from,filter});
  const chart=engine.expenseBreakdown(m,tags.withoutTag(m,analysis.rows,'transfert_intercomptes'),[]);
  const journal=m.rows.filter(r=>r.date>=from&&r.date<=at&&engine.operationMatchesFilter(m,r,{...filter,excludeTags:[...(filter.excludeTags||[]),'transfert_intercomptes']}));
  const totals=editor.operationTotals(journal);
  assert.equal(chart.values[0]||0,-totals.debit,JSON.stringify(filter));
 }
});
