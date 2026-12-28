'use strict';
// 0.28.0 : forfait repas de grand déplacement — jours, montants datés, comparaison, prévisions, CCA. Montants fictifs.
const test=require('node:test'),assert=require('node:assert/strict');
const e=require('../src/engine.js'),tags=require('../src/tags.js'),annotations=require('../src/annotations.js');
const mission={account:'Societe',tjm:100,invoiceDay:20,paymentDays:30,paymentMode:'net',covers:'current',vatDay:20,start:'2027-01',end:'2027-04',defaultDays:10};
const meals={rates:[{from:'2027-01',amount:'20'}],tags:['courses','restaurant'],personalAccount:'Perso1',companyAccount:'Societe'};
const row=(id,bank,date,amount,...t)=>({row:{id,bank,date,amount,desc:id,currency:'EUR',manual:true,nature:'manual'},tags:t});
function model(set={},rows=[],extra={}){
 return {rows:rows.map(r=>r.row),notes:Object.fromEntries(rows.map(r=>[r.row.id,{tags:r.tags}])),references:{Perso1:{date:'2026-12-31',balance:0},Societe:{date:'2026-12-31',balance:0}},rules:{},accounts:[],excludedAccounts:[],
  tagCategories:tags.defaults(),tagDefaultsVersion:tags.defaultsVersion,labelAssociations:[],accountEntities:{Societe:'SASU',Perso1:'Perso'},mission:e.validateMission(mission),meals:e.validateMeals({...meals,...set}),...extra};
}
test('forfait : aucun montant, tag ni compte par défaut',()=>{
 assert.equal(e.validateMeals(null),null);
 assert.throws(()=>e.validateMeals({}),/Montant du forfait/);
 assert.throws(()=>e.validateMeals({rates:meals.rates}),/tag de repas/);
 assert.throws(()=>e.validateMeals({...meals,companyAccount:'Perso1'}),/différer/);
 assert.throws(()=>e.validateMeals({...meals,days:{'2027-01':40}}),/Jours/);
 assert.throws(()=>e.validateMeals({...meals,rates:[...meals.rates,...meals.rates]}),/même mois/);
 assert.equal(e.validateMeals({rates:meals.rates,tags:['courses']}).personalAccount,'');
});
test('jours de la mission, corrigés mois par mois ; un nouveau montant ne change pas les mois passés',()=>{
 const s=e.mealSchedule(model({days:{'2027-02':4,'2027-06':3},rates:[{from:'2027-04',amount:25},{from:'2027-01',amount:20}]}),'2027-12');
 assert.deepEqual(s.map(p=>[p.period,p.days,p.custom,p.amount]),[['2027-01',10,false,200],['2027-02',4,true,80],['2027-03',10,false,200],['2027-04',10,false,250],['2027-06',3,true,75]]);
});
test('comparaison : tags choisis, avoirs déduits, société exclue, notes de frais à part, mois à venir estimés',()=>{
 const m=model({},[row('a','Perso1','2027-01-01',-1,'essence'),row('b','Perso1','2027-01-05',-100,'courses','restaurant'),row('c','Perso1','2027-01-09',10,'courses'),
  row('d','Perso1','2027-01-10',-30,'restaurant','noteDeFrais'),row('e','Societe','2027-01-11',-50,'restaurant'),row('f','Perso1','2027-02-03',-50,'courses'),row('g','Perso1','2027-02-25',-500,'courses')]);
 const c=e.mealComparison(m,'2027-02-10','2027-03-31');
 assert.deepEqual(c.months.map(p=>[p.period,p.state,p.amount,p.cost,p.reimbursable,p.gap]),[['2027-01','reel',200,90,30,110],['2027-02','en_cours',200,50,0,150],['2027-03','estime',200,90,0,110]]);
 assert.equal(c.average,90);assert.equal(c.averageMonths,1);assert.equal(c.done.gap,110);
 assert.equal(e.mealComparison(model(),'2027-01-10','2027-02-28').months[1].cost,null,'pas de relevé : pas d’estimation');
});
test('prévision : perso et société, audit et aperçu ; reçu = plus prévu ; sans compte perso = comparaison seule',()=>{
 const m=model(),f=e.forecast(m,'2026-12-31','2027-01-31').events.filter(x=>x.meals);
 assert.deepEqual(f.map(x=>[x.date,x.account,x.amount]),[['2027-01-31','Perso1',200],['2027-01-31','Societe',-200]]);
 assert.deepEqual(e.auditOperations(m,{at:'2026-12-31',until:'2027-01-31'}).filter(r=>r.origine==='forfait_repas').map(r=>r.identifiant).sort(),['forfait_repas:2027-01:perso','forfait_repas:2027-01:societe']);
 assert.ok(e.recurrencePreview(m,'2026-12-31','2027-01-31').some(r=>r.tags.includes('forfait_repas')&&r.amount===200));
 const paid=model({delay:10},[row('v','Perso1','2027-02-02',200,'forfait_repas')]);
 assert.equal(e.forecast(paid,'2027-02-03','2027-02-28').events.filter(x=>x.meals).length,0);
 assert.equal(e.forecast(model({personalAccount:''}),'2026-12-31','2027-06-30').events.filter(x=>x.meals).length,0);
});
test('un virement ne solde pas à la fois une IK et un forfait du même montant',()=>{
 const ik=e.validateIk({cv:'5',frequency:'mensuel',personalAccount:'Perso1',delay:10,scale:{a1:1,a2:1,b2:0,a3:1},journeys:[{date:'2027-01-05',km:200,roundTrip:false,count:1}]});
 const count=(...t)=>{const ev=e.forecast(model({delay:10},[row('v','Perso1','2027-02-02',200,...t)],{ik}),'2027-02-03','2027-02-28').events;return [ev.filter(x=>x.ik).length,ev.filter(x=>x.meals&&x.amount>0).length]};
 assert.deepEqual(count(),[0,1]);assert.deepEqual(count('forfait_repas'),[1,0]);assert.deepEqual(count('IK'),[0,1]);
});
test('CCA : forfait dû puis soldé par le virement tagué forfait_repas, sans excédent',()=>{
 const cca=e.validateCca({company:'SASU'});
 let s=e.ccaStatement(model({},[],{cca}),'2027-01-31','2027-02-28');
 assert.equal(s.frais.balance,200);assert.equal(s.projected,200,'février dû et versé à la fin du mois');
 s=e.ccaStatement(model({},[row('v','Perso1','2027-02-02',200,'forfait_repas')],{cca}),'2027-02-05');
 assert.equal(s.frais.balance,0);assert.equal(s.frais.overpaid,0);
});
test('sauvegarde complète et CLI : mission, IK, CCA, entités et forfait conservés',()=>{
 const m={...model(),cca:e.validateCca({company:'SASU'})};
 const back=annotations.importBackup(JSON.parse(annotations.exportBackupJson(m)),tags).model;
 for(const k of ['meals','mission','cca','accountEntities'])assert.deepEqual(back[k],m[k],k);
 const cli=e.mergeAnnotations([],JSON.parse(annotations.exportJson(m)));
 assert.deepEqual(e.forecast(cli,'2026-12-31','2027-04-30'),e.forecast(m,'2026-12-31','2027-04-30'));
 assert.ok(e.forecast(cli,'2026-12-31','2027-04-30').events.some(x=>x.mission));
});
