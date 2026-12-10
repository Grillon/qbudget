'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const engine=require('../src/engine.js'),annotations=require('../src/annotations.js'),tags=require('../src/tags.js');
const csv=(...rows)=>'Date;Banque;Compte;Libellé;Montant;Devise;Référence bancaire\n'+rows.join('\n');
const courses=(date,ref='')=>`${date};BPS;Courant;Marché des Halles;-25;EUR;${ref}`;
const salary='2026-11-02;BPS;Courant;Salaire;1000;EUR;salaire';
const load=(text,resolve)=>engine.mergeAnnotations(engine.readCsv(text),{},resolve);
const exported=model=>JSON.parse(annotations.exportClassification(model));
const importFile=(model,file)=>annotations.importClassification(model,file,tags);
const reimport=(model,text)=>annotations.reconcileClassification(engine.reimportBankRows(model,engine.readCsv(text),()=> 'defer'));

test('classement : échange des tags, catégories, associations et mémos avec écritures et prévisions identiques',()=>{
 const text=csv(courses('2026-11-01'),salary);
 const original=load(text),target=load(text);
 const id=original.rows[0].id;
 original.notes[id]={tags:['courses'],memo:{texte:'marché'},ruleId:'autre-regle',type:'recurrent'};
 original.notes[original.rows[1].id]={tags:[]};
 original.labelAssociations=[{tag:'courses',patterns:['Marché des Halles']}];
 original.tagCategories=tags.defaults();
 const manual={id:'saisie-commune',manual:true,bank:'BPS',date:'2026-11-12',amount:-25,nature:'planned',desc:'Prévu'};
 original.rows.push({...manual,amount:-500},{...manual,id:'saisie-distante-seulement'});
 original.notes[manual.id]={tags:['loisirs']};
 target.rows.push(manual);
 target.notes[id]={tags:['ancienne'],ruleId:'loyer',type:'ponctuel',champLocal:1};
 target.notes[target.rows[1].id]={tags:['ancien tag'],memo:'conserver'};
 target.rules.loyer={id:'loyer',account:'BPS',amount:-300,frequency:'mensuel',anchor:'2026-11-10',desc:'Loyer'};
 target.references.BPS={date:'2026-11-03',balance:1200};
 target.accounts.push('Réserve');target.excludedAccounts.push('Réserve');
 const before=structuredClone(target);
 const forecast=engine.forecast(target,'2026-11-03','2027-01-03');
 const file=exported(original),{model,matched}=importFile(target,file);
 for(const field of ['rows','rules','references','accounts','excludedAccounts','bankIdentities'])assert.strictEqual(model[field],target[field]);
 assert.deepEqual(engine.forecast(model,'2026-11-03','2027-01-03'),forecast);
 assert.deepEqual(engine.auditOperations(model,{scope:'all',at:'2026-11-03',until:'2027-01-03'}),engine.auditOperations(target,{scope:'all',at:'2026-11-03',until:'2027-01-03'}));
 assert.deepEqual(target,before);
 assert.deepEqual(model.notes[id],{tags:['courses'],tag:'courses',memo:{texte:'marché'},ruleId:'loyer',type:'ponctuel',champLocal:1});
 assert.deepEqual(engine.manualTagsFor(model,target.rows[1]),[]);
 assert.equal(model.notes[target.rows[1].id].memo,'conserver');
 assert.deepEqual(engine.manualTagsFor(model,manual),['loisirs']);
 assert.equal(matched,3);assert.equal(model.pendingClassifications.length,1);
 for(const field of ['rows','bankRows','manualRows','references','rules','accounts','excludedAccounts'])assert.equal(Object.hasOwn(file,field),false);
});

test('classement : les opérations absentes sont conservées puis rattachées, les nouvelles suivent les associations',()=>{
 const oldCourse=courses('2026-11-01');
 const source=load(csv(oldCourse)),id=source.rows[0].id;
 source.notes[id]={tags:['Perso','courses']};
 source.labelAssociations=[{tag:'courses',patterns:['Marché des Halles']}];
 const {model,matched}=importFile(load(csv(salary)),exported(source));
 assert.equal(matched,0);assert.equal(model.pendingClassifications.length,1);
 const restored=annotations.importBackup(annotations.exportBackupObject(model),tags).model;
 assert.deepEqual(restored.pendingClassifications,model.pendingClassifications);
 const updated=reimport(restored,csv(courses('2026-11-06'),salary,oldCourse));
 assert.equal(updated.rows.length,3);assert.equal(updated.pendingClassifications.length,0);
 assert.deepEqual(engine.manualTagsFor(updated,updated.rows.find(row=>row.id===id)),['Perso','courses']);
 const added=updated.rows.find(row=>row.date==='2026-11-06');
 assert.deepEqual(engine.manualTagsFor(updated,added),[]);
 assert.deepEqual(engine.tagsFor(updated,added),['courses']);
 assert.deepEqual(reimport(updated,csv(salary,oldCourse,courses('2026-11-06'))).notes,updated.notes);
});

test('classement : même empreinte, références stables distinctes malgré des suffixes locaux différents',()=>{
 const a=courses('2026-11-01','A'),b=courses('2026-11-01','B');
 const source=load(csv(a,b)),target=load(csv(b));
 source.notes[source.rows.find(row=>row.bankReference==='A').id]={tags:['premier']};
 source.notes[source.rows.find(row=>row.bankReference==='B').id]={tags:['second']};
 assert.equal(source.rows.find(row=>row.bankReference==='A').id,target.rows[0].id);
 const {model,matched}=importFile(target,exported(source));
 assert.equal(matched,1);
 assert.deepEqual(engine.manualTagsFor(model,target.rows[0]),['second']);
 assert.deepEqual(model.pendingClassifications.map(entry=>entry.reference),['A']);
});

test('classement : doublons sans référence à rapprocher explicitement, montants et identités inchangés',()=>{
 const line=courses('2026-11-01');
 const source=load(csv(line,line),()=> 'new'),target=load(csv(line,line),()=> 'new');
 source.notes[source.rows[0].id]={tags:['premier']};source.notes[source.rows[1].id]={tags:['second']};
 const {model,matched}=importFile(target,exported(source));
 assert.equal(matched,0);assert.deepEqual(model.notes,{});
 const [first,second]=annotations.pendingClassificationMatches(model);
 assert.equal(first.candidates.length,2);
 const resolved=annotations.resolveClassificationMatch(model,first.key,target.rows[1].id);
 assert.deepEqual(engine.manualTagsFor(resolved,target.rows[1]),['premier']);
 assert.deepEqual(engine.manualTagsFor(resolved,target.rows[0]),[]);
 assert.strictEqual(resolved.rows,target.rows);
 assert.strictEqual(resolved.bankIdentities,target.bankIdentities);
 assert.equal(resolved.pendingClassifications.length,1);
 assert.throws(()=>annotations.resolveClassificationMatch(resolved,second.key,'autre'),/indisponible/);
 assert.equal(annotations.resolveClassificationMatch(resolved,second.key,'').pendingClassifications.length,0);
});

test('classement : validation du format et des doublons avant toute modification',()=>{
 const model=load(csv(salary)),before=structuredClone(model);
 assert.throws(()=>importFile(model,annotations.exportObject(model)),/Fichier de classement/);
 const file=exported(model);file.entries.push(file.entries[0]);
 assert.throws(()=>importFile(model,file),/dupliqué/);
 assert.deepEqual(model,before);
});
