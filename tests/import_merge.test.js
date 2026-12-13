'use strict';
// 0.23.1 : un import CSV ajoute, il ne remplace plus les opérations déjà importées.
const test=require('node:test');const assert=require('node:assert/strict');
const e=require('../src/engine.js');
const head='Date;Banque;Compte;Libellé;Montant;Devise;Identifiant;Référence bancaire\n';
const csv=(...lines)=>e.readCsv(head+lines.join('\n'));
const empty=()=>({rows:[],notes:{},references:{},rules:{},accounts:[]});
const merge=(m,...lines)=>e.mergeBankRows(m,csv(...lines),()=> 'defer',{at:'2026-12-13T10:00:00.000Z',source:'test.csv'});
const bourso=['2026-10-01;BoursoBank;Courant;Salaire;2000,00;EUR;;','2026-10-03;BoursoBank;Courant;Loyer;-900,00;EUR;;'];
const desc=m=>m.rows.map(r=>r.bank+' '+r.desc).sort();

test('importer un deuxième compte conserve le premier',()=>{
 let m=merge(empty(),...bourso).model;
 const r=merge(m,'2026-10-02;Qonto;Pro;Client;500,00;EUR;;');
 assert.deepEqual(desc(r.model),['BoursoBank Loyer','BoursoBank Salaire','Qonto Client']);
 assert.equal(r.log.added.length,1);assert.equal(r.log.recognized,0);assert.equal(r.model.importReviews.length,0);
 assert.equal(r.model.importLog.length,2);assert.equal(r.model.importLog[0].source,'test.csv');
});
test('réimporter le même relevé : rien d’ajouté, identifiants et tags conservés',()=>{
 let m=merge(empty(),...bourso).model;const ids=m.rows.map(r=>r.id).sort();
 m={...m,notes:{[m.rows[0].id]:{tags:['salaire']}}};
 const r=merge(m,...bourso);
 assert.deepEqual(r.model.rows.map(x=>x.id).sort(),ids);assert.equal(r.log.added.length,0);assert.equal(r.log.recognized,2);
 assert.deepEqual(r.model.notes[m.rows[0].id],{tags:['salaire']});assert.equal(r.model.importReviews.length,0);
});
test('relevé qui chevauche : seules les nouvelles opérations sont ajoutées',()=>{
 const m=merge(empty(),...bourso).model;
 const r=merge(m,bourso[1],'2026-10-20;BoursoBank;Courant;Électricité;-85,00;EUR;;');
 assert.equal(r.model.rows.length,3);assert.equal(r.log.added.length,1);assert.equal(r.log.recognized,1);
 assert.equal(r.model.importReviews.length,0,'le salaire du 01/10 est hors de la fenêtre du nouveau fichier (03/10 → 20/10)');
});
const twin='2026-10-05;BoursoBank;Courant;VIR PERMANENT;-200,00;EUR;;';
test('jumeaux : 2 + 2 = 2, sans question',()=>{
 const m=merge(empty(),twin,twin).model;assert.equal(m.rows.length,2);
 const r=merge(m,twin,twin);assert.equal(r.model.rows.length,2);assert.equal(r.log.added.length,0);assert.equal(r.model.importReviews.length,0);
});
test('jumeaux : 2 puis 3, le surplus est ajouté et signalé',()=>{
 const m=merge(empty(),twin,twin).model;
 const r=merge(m,twin,twin,twin);assert.equal(r.model.rows.length,3);assert.equal(r.log.added.length,1);
 assert.equal(r.model.importReviews.length,1);assert.equal(r.model.importReviews[0].kind,'pair');assert.equal(r.model.importReviews[0].rightId,r.log.added[0]);
});
test('même compte, même montant, ±3 jours : comparatif gauche / droite',()=>{
 const m=merge(empty(),'2026-10-10;BoursoBank;Courant;CB CARREFOUR;-42,10;EUR;;').model;
 const r=merge(m,'2026-10-12;BoursoBank;Courant;CARREFOUR MARKET;-42,10;EUR;;','2026-10-20;BoursoBank;Courant;Autre;-42,10;EUR;;');
 const pairs=r.model.importReviews.filter(v=>v.kind==='pair');
 assert.equal(pairs.length,1);assert.equal(pairs[0].leftId,m.rows[0].id);
 assert.equal(r.model.rows.find(x=>x.id===pairs[0].rightId).desc,'CARREFOUR MARKET');
});
test('opération absente du nouveau relevé sur la période couverte : signalée, jamais supprimée',()=>{
 const m=merge(empty(),...bourso,'2026-10-02;BoursoBank;Courant;Boulangerie;-3,20;EUR;;').model;
 const r=merge(m,...bourso);
 assert.equal(r.model.rows.length,3);
 assert.deepEqual(r.model.importReviews.map(v=>v.kind),['missing']);
 assert.equal(r.model.rows.find(x=>x.id===r.model.importReviews[0].leftId).desc,'Boulangerie');
});
test('décisions : gauche, droite, les deux, avec report des tags',()=>{
 const m0=merge(empty(),'2026-10-10;BoursoBank;Courant;CB CARREFOUR;-42,10;EUR;;').model;
 const base=merge({...m0,notes:{[m0.rows[0].id]:{tags:['courses'],ruleId:'r1'}}},'2026-10-12;BoursoBank;Courant;CARREFOUR MARKET;-42,10;EUR;;').model;
 const v=base.importReviews[0];
 const left=e.resolveImportReview(base,v.id,'left');
 assert.deepEqual(left.rows.map(r=>r.id),[v.leftId]);assert.equal(left.importReviews.length,0);assert.equal(left.importIgnored.length,1);
 const right=e.resolveImportReview(base,v.id,'right',{reportTags:true});
 assert.deepEqual(right.rows.map(r=>r.id),[v.rightId]);assert.deepEqual(right.notes[v.rightId],{tags:['courses'],ruleId:'r1'});assert.equal(right.notes[v.leftId],undefined);
 const noReport=e.resolveImportReview(base,v.id,'right');assert.equal(noReport.notes[v.rightId],undefined);
 const both=e.resolveImportReview(base,v.id,'both',{reportTags:true});
 assert.equal(both.rows.length,2);assert.deepEqual(both.notes[v.rightId],{tags:['courses']},'la récurrence n’est pas dupliquée');
 assert.throws(()=>e.resolveImportReview(base,v.id,'remove'),/invalide/);
});
test('une opération écartée ne revient pas au réimport du même fichier',()=>{
 const m0=merge(empty(),'2026-10-10;BoursoBank;Courant;CB CARREFOUR;-42,10;EUR;;').model;
 const base=merge(m0,'2026-10-12;BoursoBank;Courant;CARREFOUR MARKET;-42,10;EUR;;').model;
 const kept=e.resolveImportReview(base,base.importReviews[0].id,'left');
 const again=merge(kept,'2026-10-12;BoursoBank;Courant;CARREFOUR MARKET;-42,10;EUR;;');
 assert.equal(again.model.rows.length,1);assert.equal(again.log.skipped,1);assert.equal(again.model.importReviews.length,0);
});
test('les opérations manuelles et leurs annotations traversent l’import',()=>{
 const m0=merge(empty(),...bourso).model;
 const manual={id:'m1',manual:true,bank:'BoursoBank',date:'2026-11-01',desc:'Prévue',amount:-5,nature:'planned'};
 const r=merge({...m0,rows:[...m0.rows,manual],notes:{m1:{tags:['x']}}},'2026-10-02;Qonto;Pro;Client;500,00;EUR;;');
 assert.ok(r.model.rows.some(x=>x.id==='m1'));assert.deepEqual(r.model.notes.m1,{tags:['x']});
});
test('sauvegarde complète : historique, doublons à examiner et opérations écartées restaurés',()=>{
 const a=require('../src/annotations.js'),tags=require('../src/tags.js');
 const m0=merge(empty(),'2026-10-10;BoursoBank;Courant;CB CARREFOUR;-42,10;EUR;;','2026-10-20;BoursoBank;Courant;Loyer;-900,00;EUR;;').model;
 let m=merge(m0,'2026-10-12;BoursoBank;Courant;CARREFOUR MARKET;-42,10;EUR;;','2026-10-25;BoursoBank;Courant;Ciné;-12,00;EUR;;').model;
 m=e.resolveImportReview(m,m.importReviews.find(v=>v.kind==='pair').id,'left');
 const restored=a.importBackup(a.exportBackupObject(m),tags,()=> 'defer').model;
 assert.equal(m.importReviews.length,1);assert.equal(m.importReviews[0].kind,'missing');
 assert.deepEqual(restored.importLog,m.importLog);assert.deepEqual(restored.importReviews,m.importReviews);assert.deepEqual(restored.importIgnored,m.importIgnored);
 assert.equal(restored.annotationExtras.importLog,undefined);
});
test('opérations enregistrées par une ancienne version (sans compte source) : reconnues, tags conservés',()=>{
 const legacy={...empty(),rows:[{id:'old-a|0',bank:'BPS',account:'BPS',date:'2026-10-01',desc:'Courses',amount:-25,currency:'EUR'},{id:'old-b|0',bank:'BPS',account:'BPS',date:'2026-09-01',desc:'Loyer',amount:-700,currency:'EUR'}],notes:{'old-a|0':{tags:['ancien'],ruleId:'r'}}};
 const r=merge(legacy,'2026-10-01;BPS;Courant;Courses;-25,00;EUR;;','2026-10-03;BPS;Courant;Pain;-2,00;EUR;;');
 assert.equal(r.model.rows.length,3);assert.equal(r.log.added.length,1);assert.equal(r.log.recognized,1);
 const courses=r.model.rows.find(x=>x.desc==='Courses');
 assert.equal(courses.sourceAccount,'Courant');assert.deepEqual(r.model.notes[courses.id],{tags:['ancien'],ruleId:'r'});
 assert.ok(r.model.rows.some(x=>x.desc==='Loyer'),'les anciennes opérations hors du fichier restent');
 assert.equal(r.model.importReviews.length,0);
});
test('réimport d’un relevé brut normalisé : rien d’ajouté',async()=>{
 const fs=require('node:fs'),path=require('node:path'),n=require('../src/normalize.js');require('../src/bank-config.js');
 for(const f of ['bourso_exemple.csv','bps_exemple.csv','revolut_exemple.csv']){
  const res=await n.normalizeFiles([{name:f,content:fs.readFileSync(path.join(__dirname,'fixtures',f))}],globalThis.QBudgetBankConfig);
  const first=e.mergeBankRows(empty(),e.readCsv(res.csv),()=> 'defer').model,again=e.mergeBankRows(first,e.readCsv(res.csv),()=> 'defer');
  assert.equal(again.log.added.length,0,f);assert.equal(again.model.importReviews.length,0,f);assert.deepEqual(again.model.rows,first.rows,f);
 }
});
test('0.23.3 : une saisie manuelle puis la ligne bancaire correspondante → comparatif',()=>{
 const m0=merge(empty(),...bourso).model;
 const manual={id:'m-ciné',manual:true,bank:'BoursoBank',date:'2026-10-14',desc:'Cinéma (saisie)',amount:-12,nature:'actual'};
 const base={...m0,rows:[...m0.rows,manual],notes:{'m-ciné':{tags:['loisirs']}}};
 const r=merge(base,'2026-10-15;BoursoBank;Courant;CB PATHE;-12,00;EUR;;');
 assert.equal(r.model.importReviews.length,1);assert.equal(r.model.importReviews[0].leftId,'m-ciné');
 const kept=e.resolveImportReview(r.model,r.model.importReviews[0].id,'right',{reportTags:true});
 const bank=kept.rows.find(x=>x.desc==='CB PATHE');
 assert.ok(!kept.rows.some(x=>x.id==='m-ciné'));assert.deepEqual(kept.notes[bank.id],{tags:['loisirs']});
 assert.equal(kept.importIgnored[0].key,null);assert.equal(kept.importIgnored[0].row.id,'m-ciné');
 const back=e.restoreIgnored(kept,0);
 assert.ok(back.rows.some(x=>x.id==='m-ciné'));assert.deepEqual(back.notes['m-ciné'],{tags:['loisirs']});assert.equal(back.importIgnored.length,0);
});
test('0.23.3 : rétablir une opération bancaire écartée, avec ses tags',()=>{
 const m0=merge(empty(),'2026-10-10;BoursoBank;Courant;CB CARREFOUR;-42,10;EUR;;').model;
 const base=merge({...m0,notes:{[m0.rows[0].id]:{tags:['courses']}}},'2026-10-12;BoursoBank;Courant;CARREFOUR MARKET;-42,10;EUR;;').model;
 const v=base.importReviews[0],dropped=e.resolveImportReview(base,v.id,'right');
 assert.equal(dropped.rows.length,1);assert.equal(dropped.importIgnored[0].row.desc,'CB CARREFOUR');
 const back=e.restoreIgnored(dropped,0);
 assert.equal(back.rows.length,2);const old=back.rows.find(x=>x.desc==='CB CARREFOUR');
 assert.equal(old.id,v.leftId);assert.deepEqual(back.notes[old.id],{tags:['courses']});assert.equal(back.importIgnored.length,0);
 const again=merge(back,'2026-10-10;BoursoBank;Courant;CB CARREFOUR;-42,10;EUR;;');assert.equal(again.log.added.length,0);assert.equal(again.log.recognized,1);
});
test('0.23.3 : les opérations écartées en 0.23.1 / 0.23.2 (clé seule) restent écartées',()=>{
 const m0=merge(empty(),...bourso).model;
 const key=require('../src/identity.js').key(e.readCsv(head+'2026-10-20;BoursoBank;Courant;Ciné;-12,00;EUR;;')[0]);
 const r=merge({...m0,importIgnored:[key]},'2026-10-20;BoursoBank;Courant;Ciné;-12,00;EUR;;');
 assert.equal(r.log.added.length,0);assert.equal(r.log.skipped,1);
 assert.equal(e.restoreIgnored({...m0,importIgnored:[key]},0).importIgnored.length,0);
});
