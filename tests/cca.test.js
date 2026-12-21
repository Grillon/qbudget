'use strict';
// 0.26.4 : compte courant d'associé — apports et notes de frais, rapprochement des remboursements.
const test=require('node:test'),assert=require('node:assert');
const e=require('../src/engine.js'),tags=require('../src/tags.js'),annotations=require('../src/annotations.js');

function row(id,bank,date,amount,desc=id,extra={}){return {id,bank,date,desc,amount,currency:'EUR',...extra}}
function model(){
 return {rows:[
  row('a0','Perso1','2026-09-15',-400,'Matériel avant le solde de départ'),
  row('a1','Perso1','2026-10-05',-1200,'Rachat ordinateur'),
  row('f1','Perso1','2026-10-10',-80,'Train'),
  row('f2','Perso2','2026-10-20',-45.5,'Repas client'),
  row('f3','Perso1','2026-11-02',-30,'Greffe'),
  row('s1','Societe','2026-11-05',-125.5,'Virement à l’associé'),
  row('r1','Perso1','2026-11-05',125.5,'Remboursement frais'),
  row('x1','Perso1','2026-11-06',-60,'Courses'),
  row('c1','Societe','2026-11-07',-15,'Abonnement payé par la société'),
  row('p1','Perso1','2027-01-15',500,'Remboursement CCA prévu',{manual:true,nature:'planned'})
 ],notes:{a0:{tags:['CCA_apport']},a1:{tags:['CCA_apport']},f1:{tags:['noteDeFrais']},f2:{tags:['payéPerso']},f3:{tags:['noteDeFrais']},
  s1:{tags:['noteDeFrais']},r1:{tags:['noteDeFrais']},c1:{tags:['noteDeFrais']},p1:{tags:['CCA_remboursement']}},
 references:{},rules:{},accounts:[],excludedAccounts:[],tagCategories:tags.defaults(),tagDefaultsVersion:tags.defaultsVersion,labelAssociations:[],
 accountEntities:{Societe:'SASU',Perso1:'Perso',Perso2:'Perso'}};
}

test('validation : aucune valeur par défaut, solde de départ facultatif mais daté',()=>{
 assert.equal(e.validateCca(null),null);
 assert.throws(()=>e.validateCca({}),/Entité société/);
 assert.deepEqual(e.validateCca({company:' SASU '}),{company:'SASU',startAmount:null,startDate:''});
 assert.deepEqual(e.validateCca({company:'SASU',startAmount:'1 234,5',startDate:'2026-09-30'}),{company:'SASU',startAmount:1234.5,startDate:'2026-09-30'});
 assert.throws(()=>e.validateCca({company:'SASU',startAmount:100}),/Date du solde/);
 assert.throws(()=>e.validateCca({company:'SASU',startAmount:-1,startDate:'2026-09-30'}),/invalide/);
 assert.throws(()=>e.validateCca({company:'SASU',startDate:'30/09/2026'}),/Date/);
});

test('sans réglage : pas de relevé de CCA',()=>{assert.equal(e.ccaStatement(model(),'2026-12-01','2027-02-28'),null)});

test('apports, notes de frais et remboursement le plus ancien d’abord',()=>{
 const m=model();m.cca=e.validateCca({company:'SASU',startAmount:1000,startDate:'2026-09-30'});
 const before=JSON.stringify(m),s=e.ccaStatement(m,'2026-12-01','2027-02-28');
 assert.equal(JSON.stringify(m),before,'aucune mutation');
 assert.deepEqual(s.companyAccounts,['Societe']);
 // a0 précède la date du solde de départ : déjà compris dans le chiffre du comptable.
 assert.deepEqual(s.apports,{start:1000,added:1200,repaid:0,balance:2200});
 assert.equal(s.frais.spent,155.5);assert.equal(s.frais.repaid,125.5);assert.equal(s.frais.balance,30);assert.equal(s.frais.overpaid,0);
 assert.deepEqual(s.frais.items.map(i=>[i.id,i.state,i.remaining,i.paidDate]),[['f1','remboursee',0,'2026-11-05'],['f2','remboursee',0,'2026-11-05'],['f3','a_rembourser',30,'']]);
 assert.equal(s.total,2230);
 // Le remboursement prévu ne compte que dans le solde de fin de période.
 assert.deepEqual(s.planned,{apports:-500,frais:0});assert.equal(s.projected,1730);
});

test('remboursement groupé partiel puis remboursement en trop',()=>{
 const m=model();m.cca={company:'SASU',startAmount:null,startDate:''};
 m.rows.find(r=>r.id==='r1').amount=100;
 let s=e.ccaStatement(m,'2026-12-01');
 assert.deepEqual(s.frais.items.map(i=>[i.id,i.state,i.remaining]),[['f1','remboursee',0],['f2','partielle',25.5],['f3','a_rembourser',30]]);
 assert.equal(s.apports.balance,1600,'sans solde de départ : tous les apports tagués');
 m.rows.push(row('r2','Perso2','2026-11-20',155.5,'Remboursement en double'));m.notes.r2={tags:['noteDeFrais']};
 s=e.ccaStatement(m,'2026-12-01');
 assert.ok(s.frais.items.every(i=>i.state==='remboursee'));
 assert.equal(s.frais.overpaid,100);assert.equal(s.frais.balance,-100);
});

test('les opérations des comptes de la société et les opérations non taguées sont ignorées',()=>{
 const m=model();m.cca={company:'sasu',startAmount:null,startDate:''};
 const s=e.ccaStatement(m,'2026-12-01');
 assert.ok(!s.frais.items.some(i=>i.id==='c1'));assert.ok(!s.frais.refunds.some(r=>r.id==='s1'));
 assert.ok(!s.frais.items.some(i=>i.id==='x1'));
});

test('CCA_remboursement : diminue les apports, sans toucher aux notes de frais',()=>{
 const m=model();m.cca={company:'SASU',startAmount:2000,startDate:'2026-09-30'};
 m.rows.push(row('cr','Perso1','2026-11-25',700,'Remboursement CCA'));m.notes.cr={tags:['CCA_remboursement']};
 const s=e.ccaStatement(m,'2026-12-01');
 assert.equal(s.apports.repaid,700);assert.equal(s.apports.balance,2500);assert.equal(s.frais.balance,30);
});

test('persistance : le réglage du CCA est exporté et relu',()=>{
 const m=model();m.cca={company:'SASU',startAmount:1000,startDate:'2026-09-30'};
 const exported=annotations.exportObject(m);
 assert.deepEqual(exported.cca,m.cca);
 const back=annotations.importInto({...model(),cca:undefined},exported,tags);
 assert.deepEqual(back.cca,m.cca);
 assert.throws(()=>annotations.importInto(model(),{...exported,cca:{company:''}},tags),/Entité société/);
 assert.equal(annotations.exportObject(model()).cca,undefined,'rien exporté sans réglage');
});
