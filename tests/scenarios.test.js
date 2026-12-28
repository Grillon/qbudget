'use strict';
// 0.29.0 : scénarios — copie du budget, mois facturés acquis, congés, récurrences arrêtées. Montants fictifs.
const test=require('node:test'),assert=require('node:assert/strict');
const e=require('../src/engine.js'),tags=require('../src/tags.js'),annotations=require('../src/annotations.js');
const mission={account:'Societe',tjm:100,vatRate:0,invoiceDay:20,paymentDays:0,paymentMode:'net',covers:'current',vatDay:20,start:'2027-01',end:'2027-06',defaultDays:10};
const model=(extra={})=>({rows:[],notes:{},references:{Perso1:{date:'2026-12-31',balance:500},Societe:{date:'2026-12-31',balance:100}},accounts:[],excludedAccounts:[],
 rules:{loyer:{id:'loyer',account:'Societe',desc:'Logement',amount:-300,frequency:'mensuel',anchor:'2026-12-05'}},
 tagCategories:tags.defaults(),tagDefaultsVersion:tags.defaultsVersion,labelAssociations:[],accountEntities:{Societe:'SASU',Perso1:'Perso'},mission:e.validateMission(mission),...extra});
const sc=x=>e.validateScenarios([{name:'S',...x}])[0];
const by=(c,entity)=>c.treasuries.find(t=>t.entity===entity);

test('validation : nom et hypothèse exigés',()=>{
 assert.deepEqual(e.validateScenarios(null),[]);
 assert.throws(()=>sc({name:''}),/Nom/);assert.throws(()=>sc({}),/Fin de mission ou congés/);
 assert.throws(()=>sc({missionEnd:'03/2027'}),/invalide/);assert.throws(()=>sc({leave:{'2027-08':-1}}),/congés/);
 assert.throws(()=>sc({leave:{'2027-08':1},stopRules:['loyer']}),/arrêter/);
});
test('le budget actuel n’est jamais modifié ; un scénario sans effet donne les mêmes trésoreries',()=>{
 const m=model({meals:e.validateMeals({rates:[{from:'2027-01',amount:20}],tags:['courses'],personalAccount:'Perso1',days:{'2027-03':5}})}),before=JSON.stringify(m);
 e.compareScenario(m,sc({missionEnd:'2027-03',leave:{'2027-02':4},stopRules:['loyer','disparue']}),'2026-12-31','2027-12-31');
 assert.equal(JSON.stringify(m),before);
 const same=e.compareScenario(m,sc({missionEnd:'2027-06'}),'2026-12-31','2027-12-31');
 for(const t of same.treasuries){assert.deepEqual(t.after,t.before);assert.equal(t.gap,0)}
});
test('fin de mission avancée, prolongée ou avant le début',()=>{
 const gap=end=>by(e.compareScenario(model(),sc({missionEnd:end}),'2026-12-31','2027-12-31'),'SASU').gap;
 assert.equal(gap('2027-03'),-3000);assert.equal(gap('2027-08'),2000);assert.equal(gap('2026-12'),-6000);
});
test('récurrences choisies arrêtées à la fin de la mission, point bas recalculé',()=>{
 const c=by(e.compareScenario(model(),sc({missionEnd:'2027-03',stopRules:['loyer']}),'2026-12-31','2027-12-31'),'SASU');
 assert.equal(c.before.closing,2500);assert.equal(c.after.closing,2200);assert.equal(c.after.minimum,-200);assert.equal(c.after.minimumDate,'2027-01-05');
});
test('congés : jours retirés, jamais négatifs ; mission sans fin acceptée',()=>{
 const gap=(leave,m)=>by(e.compareScenario(m||model(),sc({leave}),'2026-12-31','2027-12-31'),'SASU').gap;
 assert.equal(gap({'2027-02':4}),-400);assert.equal(gap({'2027-02':25}),-1000);assert.equal(gap({'2027-09':5}),0,'hors mission');
 assert.equal(gap({'2027-09':5},model({mission:e.validateMission({...mission,end:''})})),-500);
});
test('mois déjà facturés : acquis',()=>{
 const m=model(),x=e.applyScenario(m,sc({missionEnd:'2027-01',leave:{'2027-02':5,'2027-03':5}}),'2027-02-25');
 assert.equal(x.mission.end,'2027-02');assert.deepEqual(x.mission.days,{});
});
test('le forfait repas suit la fin de mission et les congés, CCA compris',()=>{
 const m=model({meals:e.validateMeals({rates:[{from:'2027-01',amount:20}],tags:['courses'],personalAccount:'Perso1',companyAccount:'Societe',delay:20,days:{'2027-05':6}}),cca:e.validateCca({company:'SASU'})});
 const c=e.compareScenario(m,sc({missionEnd:'2027-05',leave:{'2027-05':4}}),'2026-12-31','2027-06-10');
 assert.equal(c.cca.before,120);assert.equal(c.cca.after,40);
 assert.equal(by(e.compareScenario(m,sc({missionEnd:'2027-04'}),'2026-12-31','2027-12-31'),'Perso').gap,-320);
});
test('sans mission ni entité : comparaison de tous les comptes ; sauvegarde complète',()=>{
 const m=model({mission:null,accountEntities:{}}),x=sc({missionEnd:'2027-03',stopRules:['loyer']}),c=e.compareScenario(m,x,'2026-12-31','2027-06-30');
 assert.equal(c.treasuries.length,1);assert.equal(c.treasuries[0].all,true);assert.equal(c.treasuries[0].gap,900);assert.equal(c.cca,null);
 const back=annotations.importBackup(JSON.parse(annotations.exportBackupJson({...model(),scenarios:[x]})),tags).model;assert.deepEqual(back.scenarios,[x]);
});
