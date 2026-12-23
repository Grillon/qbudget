'use strict';
// 0.27.0 : indemnités kilométriques — barème, cumul annuel, périodes, prévisions, CCA.
const test=require('node:test'),assert=require('node:assert');
const e=require('../src/engine.js'),tags=require('../src/tags.js'),annotations=require('../src/annotations.js');

const base={cv:'5',frequency:'mensuel',personalAccount:'Perso1',companyAccount:'Societe'};
function model(ik){
 return {rows:[],notes:{},references:{Perso1:{date:'2026-12-31',balance:0},Societe:{date:'2026-12-31',balance:0}},rules:{},accounts:[],excludedAccounts:[],
  tagCategories:tags.defaults(),tagDefaultsVersion:tags.defaultsVersion,labelAssociations:[],accountEntities:{Societe:'SASU',Perso1:'Perso'},
  ik:ik===null?undefined:e.validateIk({...base,...ik})};
}

test('validation : aucun trajet, compte ni rythme par défaut ; barème pré-rempli selon la puissance',()=>{
 assert.equal(e.validateIk(null),null);
 assert.throws(()=>e.validateIk({}),/Puissance fiscale/);
 assert.throws(()=>e.validateIk({cv:'5'}),/Rythme/);
 assert.throws(()=>e.validateIk({cv:'5',frequency:'mensuel'}),/Compte perso/);
 assert.throws(()=>e.validateIk({...base,companyAccount:'Perso1'}),/différer/);
 const ik=e.validateIk(base);
 assert.deepEqual(ik.scale,e.ikScales['5']);assert.deepEqual(ik.trips,[]);assert.deepEqual(ik.journeys,[]);assert.equal(ik.delay,0);assert.equal(ik.electric,false);
 assert.equal(e.validateIk({...base,scale:{a1:'0,5',a2:0.3,b2:1000,a3:0.4}}).scale.a1,0.5,'barème modifiable');
 assert.throws(()=>e.validateIk({...base,journeys:[{date:'2027-01-05',km:0}]}),/Distance/);
});

test('barème : trois tranches continues',()=>{
 const s=e.ikScales['5'];
 assert.equal(e.ikAmount(s,1000),636);
 assert.equal(e.ikAmount(s,5000),3180);
 assert.equal(e.ikAmount(s,10000),4965);
 assert.equal(e.ikAmount(s,30000),12810);
});

test('périodes : chaque mois vaut la différence du cumul annuel ; la somme égale l’IK annuelle',()=>{
 const m=model({journeys:[
  {date:'2027-01-10',label:'A',km:100,roundTrip:true,count:10},  // 2 000 km
  {date:'2027-02-03',label:'B',km:250,roundTrip:false,count:16}, // 4 000 km → cumul 6 000
  {date:'2027-03-15',label:'C',km:50,roundTrip:true,count:1},     // 100 km
  {date:'2028-01-04',label:'D',km:10,roundTrip:true,count:1}      // nouvelle année
 ]});
 const s=e.ikSchedule(m);
 assert.deepEqual(s.map(p=>[p.period,p.km,p.yearKm]),[['2027-01',2000,2000],['2027-02',4000,6000],['2027-03',100,6100],['2028-01',20,20]]);
 assert.equal(s[0].amount,1272);assert.equal(s[1].amount,cents(e.ikAmount(e.ikScales['5'],6000)-1272));
 assert.equal(cents(s[0].amount+s[1].amount+s[2].amount),e.ikAmount(e.ikScales['5'],6100));
 assert.equal(s[3].amount,12.72,'le cumul repart à zéro chaque année');
 assert.equal(s[0].paymentDate,'2027-01-31');
});

test('trimestriel, annuel, délai et véhicule électrique',()=>{
 const journeys=[{date:'2027-02-10',km:100,count:1},{date:'2027-05-10',km:100,count:1}];
 assert.deepEqual(e.ikSchedule(model({frequency:'trimestriel',delay:10,journeys})).map(p=>[p.period,p.end,p.paymentDate]),[['2027-T1','2027-03-31','2027-04-10'],['2027-T2','2027-06-30','2027-07-10']]);
 const year=e.ikSchedule(model({frequency:'annuel',journeys}));
 assert.deepEqual(year.map(p=>[p.period,p.km,p.amount]),[['2027',400,254.4]]);
 assert.equal(e.ikSchedule(model({frequency:'annuel',electric:true,journeys}))[0].amount,305.28);
});

test('prévisions : remboursement prévu côté perso et côté société, sauf période déjà remboursée',()=>{
 const m=model({journeys:[{date:'2027-01-10',km:100,count:1},{date:'2027-02-10',km:100,count:1}]});
 let f=e.forecast(m,'2026-12-31','2027-03-31');
 const ik=f.events.filter(ev=>ev.ik);
 assert.deepEqual(ik.map(ev=>[ev.date,ev.account,ev.amount]),[['2027-01-31','Perso1',127.2],['2027-01-31','Societe',-127.2],['2027-02-28','Perso1',127.2],['2027-02-28','Societe',-127.2]]);
 m.rows.push({id:'v1',bank:'Perso1',date:'2027-02-05',desc:'Virement IK',amount:127.2,currency:'EUR'});
 f=e.forecast(m,'2026-12-31','2027-03-31');
 assert.deepEqual(f.events.filter(ev=>ev.ik).map(ev=>ev.ik),['2027-02','2027-02'],'janvier reçu, plus prévu');
 const audit=e.auditOperations(m,{scope:'all',at:'2026-12-31',until:'2027-03-31'}).filter(r=>r.origine==='ik');
 assert.deepEqual(audit.map(r=>r.identifiant),['ik:2027-02:perso','ik:2027-02:societe']);
 const preview=e.recurrencePreview(m,'2026-12-31','2027-03-31').filter(r=>r.id.startsWith('ik:'));
 assert.ok(preview.length===2&&preview.every(r=>r.tags.includes('IK')&&r.forecast));
});

test('CCA : les IK dues s’ajoutent aux notes de frais, le virement tagué IK les solde',()=>{
 const m=model({journeys:[{date:'2027-01-10',km:100,count:1},{date:'2027-02-10',km:100,count:1}]});
 m.cca={company:'SASU',startAmount:null,startDate:''};
 m.rows.push({id:'v1',bank:'Perso1',date:'2027-02-05',desc:'Virement IK',amount:127.2,currency:'EUR'});m.notes.v1={tags:['IK']};
 const s=e.ccaStatement(m,'2027-03-10','2027-03-31');
 assert.deepEqual(s.frais.items.map(i=>[i.id,i.state]),[['ik:2027-01','remboursee'],['ik:2027-02','a_rembourser']]);
 assert.equal(s.frais.balance,127.2);
 assert.equal(s.projected,s.total,'aucun remboursement prévu dans la période (février payable le 28/02, déjà passé)');
 const later=e.ccaStatement(m,'2027-02-15','2027-03-31');
 assert.equal(later.frais.items.length,1);assert.equal(later.projected,later.total,'IK de février due puis remboursée dans la période');
});

test('persistance : le réglage des IK est exporté et relu',()=>{
 const m=model({trips:[{label:'Trajet test',km:42}],journeys:[{date:'2027-01-10',label:'Trajet test',km:42,count:2}]});
 const exported=annotations.exportObject(m);
 assert.deepEqual(exported.ik,m.ik);
 assert.deepEqual(annotations.importInto({...model(null)},exported,tags).ik,m.ik);
 assert.equal(annotations.exportObject(model(null)).ik,undefined);
});

function cents(v){return Math.round(v*100)/100}
