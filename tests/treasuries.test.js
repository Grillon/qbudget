'use strict';
// 0.26.1 : trésoreries Perso / SASU séparées par compte.
const test=require('node:test'),assert=require('node:assert');
const e=require('../src/engine.js'),tags=require('../src/tags.js');

function model(){
 return {rows:[
  {id:'q1',bank:'Qonto',date:'2026-12-05',desc:'Abonnement',amount:-30,currency:'EUR'},
  {id:'b1',bank:'Bourso',date:'2026-12-06',desc:'Courses',amount:-100,currency:'EUR'},
  {id:'b2',bank:'Bourso',date:'2026-12-07',desc:'Train Paris (payé perso)',amount:-80,currency:'EUR'},
  {id:'r1',bank:'Revolut',date:'2026-12-08',desc:'Café',amount:-5,currency:'EUR'},
  {id:'p1',bank:'Qonto',date:'2027-01-31',desc:'Facture client',amount:6000,currency:'EUR',manual:true,nature:'planned'},
  {id:'p2',bank:'Bourso',date:'2027-01-10',desc:'Loyer',amount:-900,currency:'EUR',manual:true,nature:'planned'}
 ],notes:{b2:{tags:['SASU','payéPerso']}},references:{Qonto:{date:'2026-12-01',balance:500},Bourso:{date:'2026-12-01',balance:1000},Revolut:{date:'2026-12-01',balance:50}},
 rules:{},accounts:[],excludedAccounts:[],tagCategories:tags.defaults(),tagDefaultsVersion:tags.defaultsVersion,labelAssociations:[]};
}

test('sans Entité de compte : aucune trésorerie séparée',()=>{
 assert.deepEqual(e.treasuries(model(),'2026-12-10','2027-02-28'),[]);
 const m=model();m.accountEntities={Qonto:''};
 assert.deepEqual(e.treasuries(m,'2026-12-10','2027-02-28'),[]);
});

test('Perso et SASU : soldes, fin de période et point bas par groupe de comptes',()=>{
 const m=model();m.accountEntities={Qonto:'SASU',Bourso:'perso',Revolut:'Perso'};
 const before=JSON.stringify(m),list=e.treasuries(m,'2026-12-10','2027-02-28');
 assert.equal(JSON.stringify(m),before,'aucune mutation');
 assert.deepEqual(list.map(t=>t.entity),['SASU','Perso'],'ordre du dictionnaire');
 const [sasu,perso]=list;
 assert.deepEqual(sasu.accounts,['Qonto']);assert.deepEqual(perso.accounts,['Bourso','Revolut']);
 assert.equal(sasu.opening,470);assert.equal(sasu.closing,6470);assert.equal(sasu.minimum,470);assert.equal(sasu.minimumDate,'2026-12-10');
 // La dépense SASU payée en perso pèse sur la trésorerie perso : c'est là que l'argent est sorti.
 assert.equal(perso.opening,865);assert.equal(perso.closing,-35);assert.equal(perso.minimum,-35);assert.equal(perso.minimumDate,'2027-01-10');
 const total=e.forecast(m,'2026-12-10','2027-02-28');
 assert.equal(Math.round((sasu.opening+perso.opening)*100)/100,total.opening);
 assert.equal(Math.round((sasu.closing+perso.closing)*100)/100,total.closing);
});

test('comptes sans Entité regroupés à part ; exclusion du cumul sans effet sur les groupes',()=>{
 const m=model();m.accountEntities={Qonto:'SASU'};m.excludedAccounts=['Qonto'];
 const list=e.treasuries(m,'2026-12-10','2027-02-28');
 assert.deepEqual(list.map(t=>[t.entity,t.accounts]),[['SASU',['Qonto']],['',['Bourso','Revolut']]]);
 assert.equal(list[0].opening,470);
});
