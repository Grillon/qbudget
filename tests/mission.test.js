'use strict';
// 0.26.2 : factures prévues de la mission (TJM, 45 jours fin de mois) et TVA mise de côté.
const test=require('node:test'),assert=require('node:assert');
const e=require('../src/engine.js'),tags=require('../src/tags.js');

function model(mission={}){
 return {rows:[{id:'q0',bank:'Qonto',date:'2026-12-10',desc:'Abonnement',amount:-30,currency:'EUR'},{id:'b0',bank:'Bourso',date:'2026-12-10',desc:'Courses',amount:-50,currency:'EUR'}],
  notes:{},references:{Qonto:{date:'2026-12-01',balance:1000},Bourso:{date:'2026-12-01',balance:2000}},rules:{},accounts:[],excludedAccounts:[],
  tagCategories:tags.defaults(),tagDefaultsVersion:tags.defaultsVersion,labelAssociations:[],
  mission:e.validateMission({label:'Mission ESN',account:'Qonto',tjm:500,start:'2026-10',end:'2027-03',defaultDays:20,...mission})};
}

test('validation : valeurs par défaut et refus explicites',()=>{
 const m=e.validateMission({account:'Qonto',start:'2026-10'});
 assert.deepEqual([m.vatRate,m.invoiceDay,m.paymentDays,m.covers,m.defaultDays,m.vatFrequency,m.vatDay],[20,20,45,'previous','ouvres','mensuel',20]);
 assert.equal(e.validateMission(undefined),null);
 assert.throws(()=>e.validateMission({account:'',start:'2026-10'}),/compte/);
 assert.throws(()=>e.validateMission({account:'Q',start:'2026-13'}),/premier mois/);
 assert.throws(()=>e.validateMission({account:'Q',start:'2026-10',end:'2026-09'}),/dernier mois/);
 assert.throws(()=>e.validateMission({account:'Q',start:'2026-10',tjm:-1}),/TJM/);
 assert.throws(()=>e.validateMission({account:'Q',start:'2026-10',days:{'2026-1':3}}),/mois invalide/);
});

test('calendrier : facture le 20 du mois suivant, payée à 45 jours fin de mois',()=>{
 const m=model({days:{'2027-01':15}}),s=e.missionSchedule(m);
 assert.deepEqual(s.map(i=>[i.month,i.invoiceDate,i.paymentDate]),[
  ['2026-10','2026-11-20','2027-01-31'],['2026-11','2026-12-20','2027-02-28'],['2026-12','2027-01-20','2027-03-31'],
  ['2027-01','2027-02-20','2027-04-30'],['2027-02','2027-03-20','2027-05-31'],['2027-03','2027-04-20','2027-06-30']]);
 assert.deepEqual([s[0].ht,s[0].vat,s[0].ttc],[10000,2000,12000]);
 assert.deepEqual([s[3].days,s[3].ttc],[15,9000],'mois corrigé (congés)');
 const current=e.missionSchedule(model({covers:'current',invoiceDay:15}));
 assert.deepEqual([current[2].invoiceDate,current[2].paymentDate],['2026-12-15','2027-01-31'],'15 déc. + 45 j = 29 janv.');
 const jan=e.missionSchedule(model({covers:'current',invoiceDay:15,start:'2027-01',end:'2027-01'}))[0];
 assert.equal(jan.paymentDate,'2027-03-31','15 janv. + 45 j = 1er mars : payé fin mars');
});

test('prévision : encaissements et TVA dans la trésorerie, sans mutation',()=>{
 const m=model();m.accountEntities={Qonto:'SASU',Bourso:'Perso'};
 const before=JSON.stringify(m),f=e.forecast(m,'2026-12-15','2027-04-30','Qonto');
 assert.equal(JSON.stringify(m),before);
 const got=f.events.map(x=>[x.date,x.amount]);
 assert.deepEqual(got,[['2027-01-31',12000],['2027-02-20',-2000],['2027-02-28',12000],['2027-03-20',-2000],['2027-03-31',12000],['2027-04-20',-2000],['2027-04-30',12000]]);
 const [sasu,perso]=e.treasuries(m,'2026-12-15','2027-04-30');
 assert.equal(sasu.closing,970+48000-6000);assert.equal(perso.closing,1950,'la mission ne touche pas Perso');
});

test('TVA trimestrielle : versée le 20 du mois qui suit le trimestre',()=>{
 const m=model({vatFrequency:'trimestriel'}),f=e.forecast(m,'2026-12-15','2027-07-31','Qonto');
 assert.deepEqual(f.events.filter(x=>x.mission==='tva').map(x=>[x.date,x.amount]),[['2027-04-20',-6000],['2027-07-20',-6000]]);
});

test('facture encaissée importée : plus prévue, sa TVA reste à verser',()=>{
 const m=model();m.rows.push({id:'q1',bank:'Qonto',date:'2027-01-29',desc:'VIR ESN',amount:11999.5,currency:'EUR'});
 const f=e.forecast(m,'2027-01-29','2027-02-28','Qonto');
 assert.deepEqual(f.events.map(x=>[x.date,x.amount]),[['2027-02-20',-2000],['2027-02-28',12000]]);
});

test('audit et journal : factures et TVA prévues, avec leurs tags',()=>{
 const m=model(),audit=e.auditOperations(m,{scope:'all',at:'2026-12-15',until:'2027-02-28'});
 assert.deepEqual(audit.filter(r=>r.origine==='mission').map(r=>[r.date,r.montant,r.identifiant]),[['2027-01-31',12000,'mission:facture:2026-10'],['2027-02-20',-2000,'mission:tva:2027-02-20'],['2027-02-28',12000,'mission:facture:2026-11']]);
 const preview=e.recurrencePreview(m,'2026-12-15','2027-02-28');
 assert.ok(preview.find(r=>r.amount===12000).tags.includes('facturation'));
 assert.ok(preview.find(r=>r.amount===-2000).tags.includes('impots'));
 assert.ok(preview.every(r=>r.forecast));
});

test('mission ouverte : factures jusqu’à la fin de période ; sans mission rien ne change',()=>{
 const open=model({end:''}),f=e.forecast(open,'2026-12-15','2027-08-31','Qonto');
 assert.equal(f.events.filter(x=>x.mission==='facture').length,8);
 const none=model();delete none.mission;
 assert.deepEqual(e.forecast(none,'2026-12-15','2027-04-30','Qonto').events,[]);
});

test('jours ouvrés par défaut : lundi à vendredi moins les fériés français',()=>{
 assert.deepEqual(['2026-12','2027-01','2027-03','2027-05','2027-08'].map(e.workingDays),[22,20,22,19,22]);
 let year=0;for(let m=1;m<=12;m++)year+=e.workingDays('2027-'+String(m).padStart(2,'0'));
 assert.equal(year,254);
 const s=e.missionSchedule({mission:e.validateMission({account:'Qonto',tjm:500,start:'2027-03',end:'2027-05',days:{'2027-04':10}})});
 assert.deepEqual(s.map(i=>[i.month,i.days,i.ttc]),[['2027-03',22,13200],['2027-04',10,6000],['2027-05',19,11400]]);
});

test('mission sauvegardée dans les annotations et validée à l’import',()=>{
 const annotations=require('../src/annotations.js');require('../src/recurrences.js');require('../src/transfers.js');
 const m=model({days:{'2027-01':12}}),exported=annotations.exportObject(m);
 assert.deepEqual(exported.mission,m.mission);
 const back=annotations.importInto({...model(),mission:undefined},exported,tags);
 assert.deepEqual(back.mission,m.mission);
 assert.throws(()=>annotations.importInto(model(),{...exported,mission:{account:'Qonto',start:'mauvais'}},tags),/premier mois/);
 const none=model();delete none.mission;
 assert.equal(annotations.exportObject(none).mission,undefined);
});
