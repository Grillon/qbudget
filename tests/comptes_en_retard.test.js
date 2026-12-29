'use strict';
// 0.32.2 : comptes arrêtés à des dates différentes. Données inventées.
const test=require('node:test'),assert=require('node:assert/strict'),e=require('../src/engine.js');
const row=(id,bank,date,amount)=>({id,bank,account:bank,date,amount,desc:id,currency:'EUR',nature:'actual'});
const model=(extra={})=>({rows:[row('achat','Qonto','2026-12-28',-100)],notes:{},rules:{loyer:{id:'loyer',desc:'Loyer',account:'BPS',amount:-800,frequency:'mensuel',day:15,start:'2026-01-15'}},accounts:['BPS','Qonto'],excludedAccounts:[],labelAssociations:[],tagCategories:[],references:{BPS:{date:'2026-12-11',balance:3500},Qonto:{date:'2026-12-28',balance:1400}},...extra});
const at='2026-12-28',until='2027-01-31';
test('échéance tombée pendant le retard : encore prévue, solde du jour inchangé',()=>{
 const m=model(),before=JSON.stringify(m),f=e.forecast(m,at,until,'');
 assert.equal(f.opening,4900);assert.equal(f.closing,3300);
 assert.deepEqual(f.events.map(x=>[x.date,x.dueDate,x.desc]),[['2026-12-29','2026-12-15','Loyer (prévu le 15/12)'],['2027-01-15',undefined,'Loyer']]);
 assert.deepEqual(e.lateAccounts(m,at),[{account:'BPS',until:'2026-12-11',events:1}]);assert.equal(JSON.stringify(m),before);
});
test('même fin de période que sans l’autre compte, à son solde près',()=>{
 const alone=e.forecast(model({rows:[],accounts:['BPS'],references:{BPS:{date:'2026-12-11',balance:3500}}}),'2026-12-11',until,'');
 assert.equal(e.forecast(model(),at,until,'').closing-1400,alone.closing);
});
test('relevé importé : plus de report ; paiement lié en avance : pas compté deux fois',()=>{
 const done=model();done.rows.push(row('loyer12','BPS','2026-12-15',-800),row('courses','BPS','2026-12-27',-10));
 assert.equal(e.forecast(done,at,until,'').events.length,1);assert.deepEqual(e.lateAccounts(done,at),[]);
 const early=model({notes:{avance:{ruleId:'loyer'}}});early.rows.push(row('avance','BPS','2026-12-10',-800));
 assert.equal(e.forecast(early,at,until,'').events.length,1);
});
test('audit et liste : mêmes montants que la prévision',()=>{
 const m=model(),sum=list=>list.reduce((t,x)=>t+x,0),f=e.forecast(m,at,until,'');
 assert.equal(sum(e.recurrencePreview(m,at,until).map(r=>r.amount)),sum(f.events.map(x=>x.amount)));
 assert.equal(sum(e.auditOperations(m,{at,until}).filter(r=>r.origine==='recurrence').map(r=>r.montant)),-1600);
});
test('sans prévision demandée, rien n’est reporté ; compte dormant sans échéance non signalé',()=>{
 assert.equal(e.forecast(model(),at,at,'').events.length,0);
 assert.deepEqual(e.lateAccounts(model({rules:{},references:{BPS:{date:'2026-06-01',balance:1},Qonto:{date:at,balance:1}}}),at),[]);
});
test('récurrence hebdomadaire : chaque semaine manquante est reportée',()=>{
 const m=model({rules:{menage:{id:'menage',desc:'Ménage',account:'BPS',amount:-50,frequency:'hebdomadaire',start:'2026-12-04'}},notes:{fait:{ruleId:'menage'}}});m.rows.push(row('fait','BPS','2026-12-11',-50));
 assert.deepEqual(e.forecast(m,at,'2026-12-31','').events.map(x=>x.dueDate),['2026-12-18','2026-12-25']);
});
