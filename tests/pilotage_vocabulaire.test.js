'use strict';
// 0.26.0 : dictionnaire 4 (fusion), Entité d'après le compte, sauvegarde du réglage.
const test=require('node:test'),assert=require('node:assert');
const e=require('../src/engine.js'),tags=require('../src/tags.js'),annotations=require('../src/annotations.js');
require('../src/recurrences.js');require('../src/transfers.js');

function v3Categories(){
 return [
  {name:'Entité',tags:['Micro','SASU','Perso','exploration'],source:'tags'},
  {name:'Projet',tags:['qbudget','microbudget','levelup'],source:'tags'},
  {name:'Poste',tags:['alimentation','courses','repas','IK','noteDeFrais','recette'],source:'tags'},
  {name:'Contexte',tags:['mission','deplacement','contexte_loisirs','essentiel_quotidien','projets','Pro','quotidien','travail'],source:'tags'},
  {name:'Finalité',tags:['finalite_quotidien','activité professionnelle'],source:'tags'},
  {name:'Périodicité',tags:['Récurrent','Ponctuel'],source:'type'},
  {name:'Traitement / État',tags:['remboursement','payéPerso','facturation','transfert_intercomptes'],source:'tags'},
  {name:'Variabilité',tags:['fixe','variable'],source:'tags'},
  {name:'Mes villes',tags:['Paris'],source:'tags'}
 ];
}
function model(){
 return {rows:[
  {id:'q1',bank:'Qonto',date:'2026-11-02',desc:'Abonnement outil compta',amount:-20,currency:'EUR'},
  {id:'b1',bank:'Bourso',date:'2026-11-03',desc:'Facture client',amount:1200,currency:'EUR'},
  {id:'b2',bank:'Bourso',date:'2026-11-04',desc:'Greffe',amount:-45,currency:'EUR'},
  {id:'b3',bank:'Bourso',date:'2026-11-05',desc:'MAIRIE atelier',amount:-10,currency:'EUR'},
  {id:'f1',bank:'Qonto',date:'2026-12-02',desc:'Prévision',amount:-20,currency:'EUR',forecast:true,tags:['courses']}
 ],notes:{b1:{tags:['Micro','recette','facturation']},b2:{tags:['payéPerso']}},references:{},rules:{},accounts:[],excludedAccounts:[],
 tagCategories:tags.defaults(),tagDefaultsVersion:tags.defaultsVersion,labelAssociations:[{tag:'SASU',patterns:['MAIRIE']}]};
}

test('dictionnaire 3 → 4 : fusion qui garde les tags de l’utilisateur, sans toucher aux opérations',()=>{
 const m={tagCategories:v3Categories(),tagDefaultsVersion:3,notes:{a:{tags:['travail','facturation']}}};
 const before=JSON.stringify(m),next=tags.upgradeCategories(m);
 assert.equal(JSON.stringify(m),before);
 assert.strictEqual(next.notes,m.notes);
 assert.equal(next.tagDefaultsVersion,tags.defaultsVersion);
 const cat=name=>next.tagCategories.find(c=>c.name===name);
 assert.ok(cat('Poste').tags.includes('recette'),'tag personnel conservé');
 for(const t of ['facturation','remboursement_achat','CII','CCA_apport','CCA_remboursement','forfait_repas'])assert.ok(cat('Poste').tags.includes(t),t);
 assert.ok(!cat('Traitement / État').tags.includes('facturation'));
 assert.deepEqual(cat('Contexte').tags,['mission','deplacement','quotidien']);
 assert.deepEqual(cat('Projet').tags,['qbudget','microbudget','levelup'],'aucun projet personnel ajouté');
 assert.deepEqual(next.tagCategories.map(c=>c.name).slice(0,4),['Entité','Projet','Poste','Lieu']);
 assert.deepEqual(cat('Lieu').tags,[],'Lieu livré vide : aucune donnée personnelle par défaut');
 assert.deepEqual(cat('Mes villes').tags,['Paris'],'catégorie de l’utilisateur intacte');
 assert.equal(next.tagCategories.at(-1).name,'Mes villes');
 assert.deepEqual(tags.validate(next.tagCategories),next.tagCategories);
 assert.strictEqual(tags.upgradeCategories(next),next);
 // Les tags retirés de Contexte restent sur l'opération, comme tags libres.
 const row={id:'a',bank:'X'},organized=e.organizedTags(next,row);
 assert.deepEqual(organized.other,['travail']);
});

test('Entité d’après le compte : tag de repli, sans effet sans réglage',()=>{
 const m=model(),plain=m.rows.map(r=>r.forecast?e.tagsByCategory(m,r,m.tagCategories[0]):e.tagsFor(m,r));
 m.accountEntities={};
 assert.deepEqual(m.rows.map(r=>r.forecast?e.tagsByCategory(m,r,m.tagCategories[0]):e.tagsFor(m,r)),plain);
 m.accountEntities={Qonto:'sasu',Bourso:'Perso'};
 const entity=row=>e.tagsByCategory(m,row,m.tagCategories.find(c=>c.name==='Entité'));
 const [q1,b1,b2,b3,f1]=m.rows;
 assert.deepEqual(entity(q1),['SASU'],'casse du dictionnaire');
 assert.deepEqual(entity(b1),['Micro'],'un tag manuel l’emporte');
 assert.deepEqual(entity(b2),['Perso']);
 assert.deepEqual(entity(b3),['SASU'],'une association l’emporte');
 assert.deepEqual(entity(f1),['SASU'],'prévision');
 assert.deepEqual(e.manualTagsFor(m,b2),['payéPerso']);
 assert.ok(!e.automaticTagsFor(m,b2).includes('Perso'),'jamais traité comme une association');
 m.accountEntities={Qonto:'inconnu'};
 assert.deepEqual(entity(q1),[]);
});

test('Entité d’après le compte : le retaggage peut faire une exception, puis y revenir',()=>{
 const m=model();m.accountEntities={Bourso:'Perso'};
 const b2=m.rows[2],entity=()=>e.tagsByCategory(m,b2,m.tagCategories.find(c=>c.name==='Entité'));
 tags.retagOperation(m,'b2',{Entité:'SASU'});
 assert.deepEqual(entity(),['SASU']);
 assert.deepEqual(e.manualTagsFor(m,b2),['payéPerso','SASU']);
 tags.retagOperation(m,'b2',{Entité:''});
 assert.deepEqual(entity(),['Perso']);
});

test('Entité d’après le compte : sauvegardée dans les annotations et validée à l’import',()=>{
 const m=model();m.accountEntities={Qonto:'SASU'};
 const exported=annotations.exportObject(m);
 assert.deepEqual(exported.accountEntities,{Qonto:'SASU'});
 assert.equal(annotations.exportObject(model()).accountEntities,undefined);
 const back=annotations.importInto(model(),exported,tags);
 assert.deepEqual(back.accountEntities,{Qonto:'SASU'});
 assert.throws(()=>annotations.importInto(model(),{...exported,accountEntities:['SASU']},tags),/Entités par compte/);
 assert.throws(()=>annotations.importInto(model(),{...exported,accountEntities:{Qonto:3}},tags),/Entité invalide/);
});

test('fichier de classement d’avant la 0.26.0 : son dictionnaire passe par la fusion',()=>{
 const m=model();
 const old={format:'qbudget-classification',schemaVersion:1,tagCategories:v3Categories(),labelAssociations:[],entries:[]};
 const {model:next}=annotations.importClassification(m,old,tags);
 const cat=name=>next.tagCategories.find(c=>c.name===name);
 assert.ok(cat('Poste').tags.includes('facturation')&&cat('Poste').tags.includes('recette'));
 assert.deepEqual(cat('Contexte').tags,['mission','deplacement','quotidien']);
 assert.equal(next.tagDefaultsVersion,tags.defaultsVersion);
 // Un fichier exporté en 0.26.0 porte sa version et n’est pas refusionné.
 const exported=JSON.parse(annotations.exportClassification(next));
 assert.equal(exported.tagDefaultsVersion,tags.defaultsVersion);
 const custom={...exported,tagCategories:[...exported.tagCategories.filter(c=>c.name!=='Lieu')]};
 assert.ok(!annotations.importClassification(m,custom,tags).model.tagCategories.some(c=>c.name==='Lieu'),'choix de l’utilisateur respecté');
});
