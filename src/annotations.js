// Annotations natives et sauvegarde complète, partagées par les deux vues.
// Le JSON d'annotations reste indépendant des opérations bancaires.
(function(root,factory){
 const api=factory(root);
 if(typeof module==='object'&&module.exports)module.exports=api;
 root.QBudgetAnnotations=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(root){
 'use strict';
 const version='0.32.0';
 const fields=['transferBacklog','recurrenceBacklog','recurrenceIgnored','accountEntities','mission','cca','ik','meals','scenarios','vat','labelAssociations','bankIdentities','pendingClassifications','version','notes','references','rules','accounts','excludedAccounts','tagCategories','donutCategory','sunburstDepth','hierarchyView','hierarchyDimensions','excludeTransfersFromCharts','tagDefaultsVersion','manualRows','importLog','importReviews','importIgnored'];
 const plain=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
 const bankId=/^[a-f0-9]{64}-\d{4,}$/;
 const classificationKey=entry=>JSON.stringify([entry.kind,entry.id,entry.reference||'']);
 const getEngine=()=>root.QBudgetEngine||(typeof require==='function'?require('./engine.js'):null);
 function exportObject(model){
  const obj={...(model.annotationExtras||{}),version:3,transferBacklog:model.transferBacklog||[],recurrenceBacklog:model.recurrenceBacklog||[],labelAssociations:model.labelAssociations||[],bankIdentities:model.bankIdentities||[],notes:model.notes||{},references:model.references||{},rules:model.rules||{},accounts:model.accounts||[],excludedAccounts:model.excludedAccounts||[],tagCategories:model.tagCategories||[],donutCategory:model.donutCategory||'',sunburstDepth:model.sunburstDepth||2,hierarchyView:model.hierarchyView||'sunburst',...(Array.isArray(model.hierarchyDimensions)?{hierarchyDimensions:[...model.hierarchyDimensions]}:{}),excludeTransfersFromCharts:model.excludeTransfersFromCharts!==false,tagDefaultsVersion:model.tagDefaultsVersion||2,manualRows:(model.rows||[]).filter(r=>r.manual)};
  // Snapshot independant : manipuler la representation exportee ne modifie pas l'application.
  if(model.pendingClassifications?.length)obj.pendingClassifications=model.pendingClassifications;
  // 0.23.1 : historique des imports, doublons à examiner et opérations écartées voyagent avec le budget.
  for(const k of ['importLog','importReviews','importIgnored','recurrenceIgnored'])if(model[k]?.length)obj[k]=model[k];
  // 0.26.0 : Entité déduite du compte.
  if(model.accountEntities&&Object.keys(model.accountEntities).length)obj.accountEntities=model.accountEntities;
  // 0.26.2 : mission au TJM (factures et TVA prévues).
  if(model.mission)obj.mission=model.mission;
  // 0.26.4 : CCA (Entité société, solde de départ facultatif).
  if(model.cca)obj.cca=model.cca;
  // 0.27.0 : IK (Outils).
  if(model.ik)obj.ik=model.ik;
  // 0.28.0 : forfait repas.
  if(model.meals)obj.meals=model.meals;
  // 0.29.0 : scénarios.
  if(model.scenarios?.length)obj.scenarios=model.scenarios;
  // 0.32.0 : point de départ de la TVA.
  if(model.vat)obj.vat=model.vat;
  return JSON.parse(JSON.stringify(obj));
 }
 function validateInput(input){
  if(input?.format==='qbudget-backup')throw Error('Ce fichier est une sauvegarde complète. Utilise « Restaurer le budget ».');
  if(!plain(input)||!plain(input.notes)||!plain(input.references))throw Error('Annotations qbudget incompatibles : notes et references attendus');
  if(input.rules!==undefined&&!plain(input.rules))throw Error('Règles invalides');
  if(input.accounts!==undefined&&!Array.isArray(input.accounts))throw Error('Liste de comptes invalide');
  if(input.manualRows!==undefined&&!Array.isArray(input.manualRows))throw Error('Opérations manuelles invalides');
  if(input.excludedAccounts!==undefined&&!Array.isArray(input.excludedAccounts))throw Error('Exclusions de comptes invalides');
  if(input.hierarchyDimensions!==undefined&&(!Array.isArray(input.hierarchyDimensions)||input.hierarchyDimensions.some(name=>typeof name!=='string')))throw Error('Dimensions du graphique invalides');
  return input;
 }
 function importInto(model,input,tagsApi=root.QBudgetTags,resolve){
  const o=validateInput(input);
  const engine=root.QBudgetEngine||(typeof require==='function'?require('./engine.js'):null);
  const labelAssociations=engine.validateLabelAssociations(o.labelAssociations===undefined?[]:o.labelAssociations);
  const recurrences=root.QBudgetRecurrences||(typeof require==='function'?require('./recurrences.js'):null);
  const recurrenceBacklog=recurrences.validate(o.recurrenceBacklog);
  const transfers=root.QBudgetTransfers||(typeof require==='function'?require('./transfers.js'):null);
  const transferBacklog=transfers.validate(o.transferBacklog);
  const categories=tagsApi.validate(o.tagCategories===undefined?tagsApi.defaults():o.tagCategories);
  const legacyRows=o.manualRows===undefined&&Array.isArray(o.rows);
  const manualRows=legacyRows?o.rows.filter(r=>r?.manual):o.manualRows||[];
  const ids=new Set();
  for(const r of manualRows){
   if(!plain(r)||!r.manual||typeof r.id!=='string'||!r.id||ids.has(r.id)||!Number.isFinite(Number(r.amount)))throw Error('Opération manuelle invalide ou dupliquée');
   ids.add(r.id);
  }
  const oldBankRows=(model.rows||[]).filter(r=>!r.manual);
  const bankIds=new Set(oldBankRows.map(r=>r.id));
  if(manualRows.some(r=>bankIds.has(r.id)))throw Error('Identifiant manuel en conflit avec un relevé bancaire');
  const extras=Object.fromEntries(Object.entries(o).filter(([k])=>!fields.includes(k)&&!(legacyRows&&k==='rows')));
  const imported={...model,hierarchyDimensions:o.hierarchyDimensions===undefined?undefined:[...new Set(o.hierarchyDimensions)],labelAssociations,transferBacklog,recurrenceBacklog,bankIdentities:o.bankIdentities??model.bankIdentities??[],notes:o.notes,references:o.references,rules:o.rules||{},accounts:o.accounts||[],excludedAccounts:o.excludedAccounts||[],tagCategories:categories,tagDefaultsVersion:o.tagDefaultsVersion,donutCategory:o.donutCategory||'',excludeTransfersFromCharts:o.excludeTransfersFromCharts!==false,sunburstDepth:Math.max(1,Math.min(8,Number(o.sunburstDepth)||2)),hierarchyView:o.hierarchyView==='treemap'?'treemap':'sunburst',rows:[...oldBankRows,...manualRows.map(r=>({...r}))],annotationExtras:extras};
  imported.pendingClassifications=validateClassifications(o.pendingClassifications??[]);
  for(const k of ['importLog','importReviews','importIgnored']){
   const value=o[k]??model[k]??[];
   if(!Array.isArray(value)||value.some(v=>k==='importIgnored'?typeof v!=='string'&&!(plain(v)&&(v.key===null||typeof v.key==='string')):!plain(v)))throw Error('Historique des imports invalide : '+k);
   imported[k]=JSON.parse(JSON.stringify(value));
  }
  imported.recurrenceIgnored=recurrences.validateIgnored(o.recurrenceIgnored??model.recurrenceIgnored??[]);
  imported.accountEntities=engine.validateAccountEntities(o.accountEntities??model.accountEntities??{});
  imported.mission=engine.validateMission(o.mission??model.mission??null);
  imported.cca=engine.validateCca(o.cca??model.cca??null);
  imported.ik=engine.validateIk(o.ik??model.ik??null);
  imported.meals=engine.validateMeals(o.meals??model.meals??null);
  imported.scenarios=engine.validateScenarios(o.scenarios??model.scenarios??null);
  imported.vat=engine.validateVat(o.vat??model.vat??null);
  return reconcileClassification(engine.reimportBankRows(tagsApi.normalizePersonalTag(tagsApi.upgradeCategories(imported)),imported.rows,resolve));
 }
 function exportJson(model){return JSON.stringify(exportObject(model),null,2)}
 function validateClassifications(entries){
  if(!Array.isArray(entries))throw Error('Liste des classements invalide');
  const keys=new Set();
  return entries.map(entry=>{
   if(!plain(entry)||typeof entry.id!=='string'||!entry.id||!['bank','manual'].includes(entry.kind)||
      !Array.isArray(entry.tags)||entry.tags.some(tag=>typeof tag!=='string'||!tag.trim()||tag.includes(','))||
      entry.label!==undefined&&typeof entry.label!=='string'||
      entry.kind==='bank'&&(!bankId.test(entry.id)||typeof entry.reference!=='string'||typeof entry.ambiguous!=='boolean'))throw Error('Classement d’opération invalide');
   const {id,kind,tags,label}=entry;
   const clean={id,kind,tags:[...new Set(tags.map(tag=>tag.trim().toLocaleLowerCase('fr')==='personnel'?'Perso':tag.trim()))]};
   if(label)clean.label=label;
   if(kind==='bank')Object.assign(clean,{reference:entry.reference,ambiguous:entry.ambiguous});
   if(Object.hasOwn(entry,'memo'))clean.memo=JSON.parse(JSON.stringify(entry.memo));
   const key=classificationKey(clean);
   if(keys.has(key))throw Error('Classement d’opération dupliqué');
   keys.add(key);return clean;
  });
 }
 function exportClassification(model){
  const rows=new Map((model.rows||[]).filter(row=>!row.forecast).map(row=>[row.id,row]));
  const identities=new Map((model.bankIdentities||[]).map(entry=>[entry.id,entry]));
  const counts=new Map();
  for(const id of identities.keys()){
   const fingerprint=id.slice(0,64);
   counts.set(fingerprint,(counts.get(fingerprint)||0)+1);
  }
  const records=new Map(),engine=getEngine();
  for(const id of new Set([...rows.keys(),...Object.keys(model.notes||{})])){
   const row=rows.get(id),identity=identities.get(id),note=model.notes?.[id];
   if(!row?.manual&&!identity)continue;
   const entry={id,kind:row?.manual?'manual':'bank',tags:engine.manualTagsFor(model,{id})};
   if(row?.desc)entry.label=row.desc;
   if(identity)Object.assign(entry,{reference:identity.reference||'',ambiguous:!!(identity.ambiguous||identity.pendingMatch)||counts.get(id.slice(0,64))>1});
   if(note&&Object.hasOwn(note,'memo'))entry.memo=note.memo;
   records.set(classificationKey(entry),entry);
  }
  for(const entry of model.pendingClassifications||[])records.set(classificationKey(entry),entry);
  return JSON.stringify({format:'qbudget-classification',schemaVersion:1,tagDefaultsVersion:Number(model.tagDefaultsVersion)||3,tagCategories:model.tagCategories||[],labelAssociations:model.labelAssociations||[],entries:[...records.values()]},null,2);
 }
 function classificationTargets(model){
  const rows=new Map((model.rows||[]).filter(row=>!row.forecast).map(row=>[row.id,row])),groups=new Map();
  for(const identity of model.bankIdentities||[]){
   const fingerprint=identity.id.slice(0,64);
   if(!groups.has(fingerprint))groups.set(fingerprint,[]);
   groups.get(fingerprint).push(identity);
  }
  return entry=>{
   if(entry.kind==='manual'){
    const row=rows.get(entry.id);
    return {candidates:row?.manual?[row]:[],automatic:row?.manual?row:null};
   }
   const group=groups.get(entry.id.slice(0,64))||[];
   const exact=entry.reference?group.filter(identity=>identity.reference===entry.reference):[];
   const compatible=exact.length?exact:group.filter(identity=>!entry.reference||!identity.reference);
   const candidates=compatible.filter(identity=>!identity.pendingMatch&&rows.has(identity.id)).map(identity=>rows.get(identity.id));
   const certain=exact.length===1||(!entry.ambiguous&&group.length===1&&!group[0].ambiguous);
   return {candidates,automatic:certain&&candidates.length===1?candidates[0]:null};
  };
 }
 function applyClassification(notes,row,entry){
  const previous=Object.hasOwn(notes,row.id)?notes[row.id]:{};
  if(!entry.tags.length&&!previous?.tags?.length&&!previous?.tag&&!Object.hasOwn(entry,'memo'))return;
  const note={...previous,tags:[...entry.tags],tag:entry.tags[0]||''};
  if(Object.hasOwn(entry,'memo'))note.memo=entry.memo;
  Object.defineProperty(notes,row.id,{value:note,enumerable:true,writable:true,configurable:true});
 }
 function reconcileClassification(model){
  const pending=model.pendingClassifications||[];
  if(!pending.length)return model;
  const targets=classificationTargets(model),assignments=new Map(),used=new Map();
  for(const entry of pending){
   const row=targets(entry).automatic;
   if(!row)continue;
   assignments.set(entry,row);used.set(row.id,(used.get(row.id)||0)+1);
  }
  const notes={...model.notes},remaining=pending.filter(entry=>{
   const row=assignments.get(entry);
   if(!row||used.get(row.id)!==1)return true;
   applyClassification(notes,row,entry);return false;
  });
  return remaining.length===pending.length?model:{...model,notes,pendingClassifications:remaining};
 }
 function importClassification(model,input,tagsApi=root.QBudgetTags){
  if(input?.format!=='qbudget-classification'||input.schemaVersion!==1)throw Error('Fichier de classement qbudget incompatible. Utilise un fichier créé avec « Exporter le classement ».');
  const categories=tagsApi.validate(input.tagCategories);
  const associations=getEngine().validateLabelAssociations(input.labelAssociations);
  // 0.26.0 : un fichier sans version du dictionnaire date d’avant la 0.26.0 (dictionnaire 3) et passe par la fusion.
  const fileVersion=Number.isInteger(input.tagDefaultsVersion)?input.tagDefaultsVersion:3;
  const upgraded=tagsApi.upgradeCategories({tagCategories:categories,tagDefaultsVersion:fileVersion}).tagCategories;
  const {tagCategories,labelAssociations}=tagsApi.normalizePersonalTag({tagCategories:upgraded,labelAssociations:associations});
  const pendingClassifications=validateClassifications(input.entries);
  const updated=reconcileClassification({...model,tagCategories,labelAssociations,pendingClassifications,tagDefaultsVersion:tagsApi.defaultsVersion});
  return {model:updated,matched:pendingClassifications.length-updated.pendingClassifications.length};
 }
 function pendingClassificationMatches(model){
  if(!model.pendingClassifications?.length)return [];
  const targets=classificationTargets(model);
  return model.pendingClassifications.map(entry=>({key:classificationKey(entry),entry,candidates:targets(entry).candidates}));
 }
 function resolveClassificationMatch(model,key,targetId){
  const match=pendingClassificationMatches(model).find(item=>item.key===key);
  if(!match)throw Error('Classement à traiter introuvable');
  const row=match.candidates.find(item=>item.id===targetId);
  if(targetId&&!row)throw Error('Correspondance indisponible');
  const notes={...model.notes};
  if(row)applyClassification(notes,row,match.entry);
  return {...model,notes,pendingClassifications:model.pendingClassifications.filter(entry=>entry!==match.entry)};
 }
 // Le même export natif porte les annotations et les manuelles, sans duplication.
 function exportBackupObject(model,view={}){
  const engine=root.QBudgetEngine||(typeof require==='function'?require('./engine.js'):null);
  if(!plain(view))throw Error('Dates de consultation invalides');
  const dates={};
  for(const key of ['asof','horizon'])if(view[key]){
   if(!engine.validDate(view[key]))throw Error('Date de consultation invalide : '+key);
   dates[key]=view[key];
  }
  const annotations=exportObject(model);
  annotations.manualRows=annotations.manualRows.filter(row=>!row.forecast);
  const backup={format:'qbudget-backup',schemaVersion:1,bankRows:(model.rows||[]).filter(row=>!row.manual&&!row.forecast),annotations,view:dates};
  return JSON.parse(JSON.stringify(backup));
 }
 function exportBackupJson(model,view={}){return JSON.stringify(exportBackupObject(model,view),null,2)}
 function importBackup(input,tagsApi=root.QBudgetTags,resolve){
  if(!plain(input)||input.format!=='qbudget-backup')throw Error('Sauvegarde complète incompatible. Pour un fichier d’annotations, utilise « Importer annotations et saisies ».');
  if(input.schemaVersion!==1)throw Error('Version de sauvegarde complète non prise en charge');
  if(!Array.isArray(input.bankRows))throw Error('Opérations bancaires absentes de la sauvegarde');
  const engine=root.QBudgetEngine||(typeof require==='function'?require('./engine.js'):null);
  const ids=new Set();
  for(const row of input.bankRows){
   if(!plain(row)||typeof row.id!=='string'||!row.id||ids.has(row.id)||row.manual||row.forecast||typeof row.bank!=='string'||typeof row.desc!=='string'||!engine.validDate(row.date)||typeof row.amount!=='number'||!Number.isFinite(row.amount)||row.identityAmount!==undefined&&Number(row.identityAmount)!==row.amount)throw Error('Opération bancaire invalide ou dupliquée dans la sauvegarde');
   ids.add(row.id);
  }
  const a=validateInput(input.annotations);
  if(a.version!==3)throw Error('Version des annotations de la sauvegarde non prise en charge');
  if(!plain(a.rules)||['accounts','excludedAccounts','tagCategories','bankIdentities','labelAssociations','transferBacklog','recurrenceBacklog'].some(key=>!Array.isArray(a[key])))throw Error('Sauvegarde incomplète : comptes, règles ou annotations manquants');
  for(const reference of Object.values(a.references))if(!plain(reference)||!engine.validDate(reference.date)||typeof reference.balance!=='number'||!Number.isFinite(reference.balance))throw Error('Solde de référence invalide dans la sauvegarde');
  for(const rule of Object.values(a.rules)){
   if(!plain(rule)||typeof rule.amount!=='number'||!Number.isFinite(rule.amount)||typeof rule.account!=='string'||rule.frequency&&!['quotidien','hebdomadaire','mensuel','trimestriel','semestriel','annuel'].includes(rule.frequency)||['start','anchor','end'].some(key=>rule[key]&&!engine.validDate(rule[key])))throw Error('Règle de récurrence invalide dans la sauvegarde');
  }
  // Une sauvegarde complète récente contient toujours les manuelles explicitement.
  if(!Array.isArray(a.manualRows))throw Error('Opérations manuelles absentes de la sauvegarde');
  for(const row of a.manualRows){
   if(!plain(row)||row.manual!==true||row.forecast||typeof row.amount!=='number'||!Number.isFinite(row.amount)||typeof row.bank!=='string'||typeof row.desc!=='string'||row.date!==null&&row.date!==undefined&&row.date!==''&&!engine.validDate(row.date))throw Error('Opération manuelle invalide dans la sauvegarde');
  }
  const view=input.view===undefined?{}:input.view;
  if(!plain(view)||['asof','horizon'].some(key=>view[key]!==undefined&&!engine.validDate(view[key])))throw Error('Dates de consultation invalides dans la sauvegarde');
  // Détacher le fichier de l'état restauré ; ne jamais mélanger avec le budget courant.
  const copy=JSON.parse(JSON.stringify(input));
  const restored=importInto({rows:copy.bankRows},copy.annotations,tagsApi,resolve);
  return {model:restored,view:{...(view.asof?{asof:view.asof}:{}),...(view.horizon?{horizon:view.horizon}:{})}};
 }
 return Object.freeze({version,exportObject,exportJson,importInto,validateInput,exportBackupObject,exportBackupJson,importBackup,exportClassification,importClassification,reconcileClassification,pendingClassificationMatches,resolveClassificationMatch});
});
