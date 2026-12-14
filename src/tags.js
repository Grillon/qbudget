// Tags : vocabulaire, import/export et ajout en masse. Aucune règle métier.
(function(root,factory){
 const api=factory(root);
 if(typeof module==='object'&&module.exports)module.exports=api;
 root.QBudgetTags=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(root){
 'use strict';
 const version='0.26.0',defaultsVersion=4;
 // Dictionnaire d’exploration ; le schéma reste en version 1.
 const defaultData=[
  {name:'Entité',tags:['Micro','SASU','Perso','exploration'],source:'tags'},
  {name:'Projet',tags:['qbudget','microbudget','levelup','mission_ESN','implantation_locale','maintenance_infra'],source:'tags'},
  {name:'Poste',tags:['alimentation','courses','repas','restaurant','cantine','essence','peage','transport','transports','telecom','streaming','logement','copro','energie','eau','assurance','sante','loisirs','sport','vetements','cadeaux','impots','urssaf','pret','frais_bancaires','facturation','remboursement_achat','CII','IK','noteDeFrais','forfait_repas','CCA_apport','CCA_remboursement'],source:'tags'},
  {name:'Lieu',tags:['Paris','Lille','Béziers','Montpellier','Lodève'],source:'tags'},
  {name:'Contexte',tags:['mission','deplacement','quotidien'],source:'tags'},
  {name:'Finalité',tags:['finalite_quotidien','finalite_loisirs','épargne','investissement','activité professionnelle'],source:'tags'},
  {name:'Périodicité',tags:['Récurrent','Ponctuel'],source:'type'},
  {name:'Traitement / État',tags:['remboursement','payéPerso','enCoursDeCreation','transfert_intercomptes'],source:'tags'},
  {name:'Variabilité',tags:['fixe','variable'],source:'tags'}
 ];
 // 0.26.0 (dictionnaire 4) : fusion, jamais remplacement. Les tags de l’utilisateur restent ;
 // facturation passe dans Poste, Contexte perd ses doublons, Lieu apparaît. Aucune opération n’est modifiée.
 const contextRemoved=['Pro','travail','projets','contexte_loisirs','essentiel_quotidien'];
 function mergeVersion4(categories){
  const fold=value=>String(value).trim().toLocaleLowerCase('fr');
  const moved=new Set(['facturation']),removed=new Set(contextRemoved.map(fold));
  let list=categories.map(c=>({...c,tags:c.tags.filter(t=>!moved.has(fold(t)))}));
  const contexte=list.find(c=>c.name==='Contexte');
  if(contexte)contexte.tags=contexte.tags.filter(t=>!removed.has(fold(t)));
  const used=()=>new Set(list.flatMap(c=>c.tags.map(fold)));
  for(const [index,def] of defaultData.entries()){
   let target=list.find(c=>c.name===def.name);
   if(!target){
    target={name:def.name,tags:[],source:def.source};
    const previous=defaultData.slice(0,index).reverse().map(d=>list.findIndex(c=>c.name===d.name)).find(i=>i>=0);
    list.splice(previous===undefined?0:previous+1,0,target);
   }
   if(target.source!==def.source)continue;
   const present=used();
   for(const tag of def.tags)if(!present.has(fold(tag))){target.tags.push(tag);present.add(fold(tag))}
  }
  // Une catégorie restée vide (ex. facturation seule déplacée) est conservée : l’utilisateur décide.
  return list;
 }
 function upgradeCategories(model){
  const current=Number(model.tagDefaultsVersion);
  if(current>=defaultsVersion)return model;
  if(current===3&&Array.isArray(model.tagCategories)){
   return {...model,tagCategories:mergeVersion4(model.tagCategories),tagDefaultsVersion:defaultsVersion};
  }
  const categories=defaults(),names=new Set(categories.map(c=>c.name));
  const aliases=new Map([['Nature','Poste'],['Traitement','Traitement / État'],['Périmètre','Entité']]);
  const rename=name=>aliases.get(name)||name;
  const donut=rename(model.donutCategory);
  return {...model,tagCategories:categories,tagDefaultsVersion:defaultsVersion,
   donutCategory:names.has(donut)?donut:'Poste',
   ...(Array.isArray(model.hierarchyDimensions)?{hierarchyDimensions:[...new Set(model.hierarchyDimensions.map(rename).filter(name=>names.has(name)))]}:{})};
 }
 // Fusion explicite de l’ancien tag personnel vers Perso, sans changer les écritures.
 function normalizePersonalTag(model){
  const fold=value=>String(value).trim().toLocaleLowerCase('fr');
  const isOld=value=>fold(value)==='personnel';
  const tags=values=>{
   if(!Array.isArray(values)||!values.some(isOld))return values;
   const seen=new Set();return values.map(value=>isOld(value)?'Perso':value).filter(value=>{const key=fold(value);if(seen.has(key))return false;seen.add(key);return true});
  };
  let next=model;
  const update=(key,value)=>{if(value!==model[key])next={...next,[key]:value}};
  if((model.tagCategories||[]).some(c=>c.tags.some(isOld))){
   const hasPerso=model.tagCategories.some(c=>c.tags.some(t=>fold(t)==='perso'));
   update('tagCategories',model.tagCategories.map(c=>{
    const values=hasPerso?c.tags.filter(t=>!isOld(t)):tags(c.tags);
    return values===c.tags||JSON.stringify(values)===JSON.stringify(c.tags)?c:{...c,tags:values};
   }));
  }
  let notes=model.notes;
  for(const [id,note] of Object.entries(model.notes||{})){
   if(!note||typeof note!=='object')continue;
   const values=tags(note.tags),legacy=typeof note.tag==='string'&&note.tag.split(',').some(isOld)?tags(note.tag.split(',').map(t=>t.trim())).join(', '):note.tag;
   if(values!==note.tags||legacy!==note.tag){
    if(notes===model.notes)notes={...notes};
    notes[id]={...note,...(values!==note.tags?{tags:values}:{}),...(legacy!==note.tag?{tag:legacy}:{})};
   }
  }
  update('notes',notes);
  if((model.rows||[]).some(row=>Array.isArray(row.tags)&&row.tags.some(isOld)))update('rows',model.rows.map(row=>{const values=tags(row.tags);return values===row.tags?row:{...row,tags:values}}));
  if((model.labelAssociations||[]).some(a=>isOld(a.tag))){
   const associations=new Map();
   for(const association of model.labelAssociations){
    const tag=isOld(association.tag)?'Perso':association.tag,key=fold(tag),old=associations.get(key);
    const patterns=old?[...old.patterns,...association.patterns]:[...association.patterns],seen=new Set();
    associations.set(key,{...association,tag:old?.tag||tag,patterns:patterns.filter(pattern=>{const k=fold(pattern.normalize('NFC').replace(/\s+/gu,' '));if(seen.has(k))return false;seen.add(k);return true})});
   }
   update('labelAssociations',[...associations.values()]);
  }
  return next;
 }
 // Filtrage générique, seulement pour une visualisation (jamais une mutation).
 // Accepte les tags des écritures enregistrées comme ceux des prévisions.
 function withoutTag(model,rows,tag){
  const wanted=String(tag).trim().toLocaleLowerCase('fr');
  if(!wanted)return [...rows];
  return rows.filter(row=>{
   const tags=row.forecast?(row.tags||[]):(typeof root.QBudgetEngine?.tagsFor==='function'
    ?root.QBudgetEngine.tagsFor(model,row)
    :[...(model.notes?.[row.id]?.tags||[])]);
   return !tags.some(t=>String(t).trim().toLocaleLowerCase('fr')===wanted);
  });
 }
 function clone(data){return JSON.parse(JSON.stringify(data))}
 function defaults(){return clone(defaultData)}
 function validate(data){
  if(typeof root.QBudgetEngine==='object'&&typeof root.QBudgetEngine.validateTagCategories==='function')return root.QBudgetEngine.validateTagCategories(data);
  // Le module peut également être utilisé seul dans Node pour valider la structure JSON.
  if(!Array.isArray(data))throw Error('Liste de catégories invalide');
  const names=new Set(),allTags=new Set();
  return data.map(c=>{
   const name=String(c?.name||'').trim();
   if(!name||!Array.isArray(c.tags))throw Error('Catégorie invalide');
   const n=name.toLocaleLowerCase('fr');if(names.has(n))throw Error('Catégorie en double : '+name);names.add(n);
   const tags=[];
   for(const item of c.tags){const t=String(item).trim(),key=t.toLocaleLowerCase('fr');if(!t)continue;if(allTags.has(key))throw Error('Tag en double : '+t);allTags.add(key);tags.push(t)}
   return {name,tags,source:c.source==='type'?'type':'tags'};
  });
 }
 function exportJson(categories){return JSON.stringify({format:'qbudget-tag-categories',schemaVersion:1,categories:validate(categories)},null,2)}
 function parseJson(text){
  const obj=typeof text==='string'?JSON.parse(text):text;
  if(!obj||Array.isArray(obj)||obj.format!=='qbudget-tag-categories'||obj.schemaVersion!==1)throw Error('Fichier JSON de catégories incompatible (format ou version)');
  return validate(obj.categories);
 }
 // Ordre d'affichage des dimensions : fonction pure, index final (après retrait).
 // Aucun changement aux tags ni aux opérations, et aucun effet si le déplacement est nul.
 function moveCategory(categories,from,to){
  const list=validate(categories);
  if(!Number.isInteger(from)||!Number.isInteger(to)||from<0||to<0||from>=list.length||to>=list.length||from===to)return null;
  const [moved]=list.splice(from,1);list.splice(to,0,moved);
  return list;
 }
 function parseTagList(text){
  const values=String(text??'').split(',').map(t=>t.trim()).filter(Boolean),seen=new Set();
  const tags=values.filter(t=>{const key=t.toLocaleLowerCase('fr');if(seen.has(key))return false;seen.add(key);return true});
  if(!tags.length)throw Error('Saisis au moins un tag, séparé des suivants par une virgule.');
  return tags;
 }
 // Remplace uniquement les catégories explicitement choisies pour une opération.
 // Les tags libres, catégories non touchées et autres annotations sont conservés.
 function retagOperation(model,id,choices){
  const engine=root.QBudgetEngine||(typeof require==='function'?require('./engine.js'):null);
  const row=(model.rows||[]).find(r=>r.id===id&&!r.forecast);
  if(!row)throw Error('Opération à retaguer introuvable');
  if(!choices||typeof choices!=='object'||Array.isArray(choices))throw Error('Choix de catégories invalides');
  const fold=value=>String(value).trim().toLocaleLowerCase('fr');
  const categories=validate(model.tagCategories||[]),automatic=engine.automaticTagsFor(model,row);
  const before=engine.manualTagsFor(model,row);let tags=[...before];
  for(const [name,value] of Object.entries(choices)){
   const category=categories.find(c=>c.name===name);
   if(!category||category.source!=='tags')throw Error('Catégorie non modifiable : '+name);
   if(typeof value!=='string')throw Error('Tag invalide : '+name);
   const selected=value===''?'':category.tags.find(tag=>fold(tag)===fold(value));
   if(selected===undefined)throw Error('Tag absent de la catégorie : '+name);
   const allowed=new Set(category.tags.map(fold)),derived=automatic.filter(tag=>allowed.has(fold(tag)));
   if(derived.length&&(derived.length!==1||fold(selected)!==fold(derived[0])))throw Error('Le tag de « '+name+' » provient d’une association de libellés. Modifie cette association pour le remplacer.');
   const current=tags.filter(tag=>allowed.has(fold(tag)));
   if(!derived.length&&current.length===(selected?1:0)&&(!selected||fold(current[0])===fold(selected)))continue;
   tags=tags.filter(tag=>!allowed.has(fold(tag)));
   if(selected&&!derived.length)tags.push(selected);
  }
  const changed=JSON.stringify(tags)!==JSON.stringify(before);
  if(changed)model.notes={...model.notes,[id]:{...(model.notes?.[id]||{}),tags,tag:tags[0]||''}};
  const poste=categories.find(category=>category.name==='Poste'&&category.source==='tags');
  const values=poste?engine.tagsByCategory(model,row,poste):[];
  const remembered=Object.fromEntries(Object.entries(choices).filter(([name])=>name!=='Poste'));
  if(changed&&values.length===1&&Object.keys(remembered).length){
   const key=fold(values[0]),previous=model.retagChoicesByPoste||{};
   model.retagChoicesByPoste={...previous,[key]:{...previous[key],...remembered}};
  }
  return {changed};
 }
 function retagGroup(model,ids,choices){
  const updated={...model};
  for(const id of ids){
   try{retagOperation(updated,id,choices)}
   catch(error){
    const row=model.rows.find(item=>item.id===id);
    throw Error((row?.desc||id)+' : '+error.message);
   }
  }
  if(updated.notes!==model.notes)model.notes=updated.notes;
  if(updated.retagChoicesByPoste!==model.retagChoicesByPoste)model.retagChoicesByPoste=updated.retagChoicesByPoste;
 }
 // Affinités métier du dictionnaire d’exploration.
 const affinitiesByPoste={
  vetements:{Entité:'Perso',Contexte:'quotidien',Finalité:'finalite_quotidien',Projet:''}
 };
 function retagAffinities(model,row,choices,{includeCurrent=false}={}){
  const engine=root.QBudgetEngine||(typeof require==='function'?require('./engine.js'):null);
  const categories=(model.tagCategories||[]).filter(category=>category.source!=='type');
  const poste=categories.find(category=>category.name==='Poste');
  const suggestions=new Map();
  if(!poste)return suggestions;
  const values=Object.hasOwn(choices,poste.name)?[choices[poste.name]]:engine.tagsByCategory(model,row,poste);
  if(values.length!==1)return suggestions;
  const key=values[0].toLocaleLowerCase('fr');
  const rule={...(Object.hasOwn(affinitiesByPoste,key)?affinitiesByPoste[key]:{}),...model.retagChoicesByPoste?.[key]};
  if(!Object.keys(rule).length)return suggestions;
  const automatic=new Set(engine.automaticTagsFor(model,row).map(tag=>tag.toLocaleLowerCase('fr')));
  for(const category of categories){
   if(!Object.hasOwn(rule,category.name)||Object.hasOwn(choices,category.name))continue;
   const value=rule[category.name];
   if(typeof value!=='string')continue;
   const tag=value===''?'':category.tags.find(option=>option.toLocaleLowerCase('fr')===value.toLocaleLowerCase('fr'));
   if(tag===undefined)continue;
   if(category.tags.some(value=>automatic.has(value.toLocaleLowerCase('fr'))))continue;
   const current=engine.tagsByCategory(model,row,category);
   if(!includeCurrent&&(tag?current.length===1&&current[0].toLocaleLowerCase('fr')===tag.toLocaleLowerCase('fr'):!current.length))continue;
   suggestions.set(category.name,tag);
  }
  return suggestions;
 }
 // 0.25.3 : tags devinés par les associations de libellés, à confirmer ou refuser opération par opération.
 // Confirmer = le tag devient manuel (il reste si l'association change) ; refuser = l'association ne l'applique plus à cette opération.
 function guessedTags(model){
  const engine=root.QBudgetEngine||(typeof require==='function'?require('./engine.js'):null);
  const context=engine.createReadContext(model),groups=new Map();
  for(const a of model.labelAssociations||[])groups.set(a.tag.toLocaleLowerCase('fr'),{tag:a.tag,patterns:[...a.patterns],rows:[]});
  if(!groups.size)return [];
  for(const row of model.rows||[]){
   if(row.forecast)continue;
   const manual=new Set(engine.manualTagsFor(model,row).map(t=>t.toLocaleLowerCase('fr')));
   for(const tag of engine.automaticTagsFor(model,row,context)){const key=tag.toLocaleLowerCase('fr');if(!manual.has(key))groups.get(key)?.rows.push(row)}
  }
  return [...groups.values()].filter(g=>g.rows.length).map(g=>({...g,rows:g.rows.sort((a,b)=>String(b.date||'').localeCompare(String(a.date||'')))})).sort((a,b)=>a.tag.localeCompare(b.tag,'fr'));
 }
 function confirmGuessed(model,ids,tag){return addTags(model,ids,tag)}
 function refuseGuessed(model,id,tag){
  if(!(model.rows||[]).some(r=>r.id===id))throw Error('Opération introuvable');
  const old=model.notes?.[id]||{},refused=Array.isArray(old.refusedTags)?old.refusedTags:[];
  if(refused.some(t=>t.toLocaleLowerCase('fr')===tag.toLocaleLowerCase('fr')))return false;
  model.notes={...model.notes,[id]:{...old,refusedTags:[...refused,tag]}};return true;
 }
 function restoreRefused(model,id,tag){
  const old=model.notes?.[id];if(!old||!Array.isArray(old.refusedTags))return false;
  const rest=old.refusedTags.filter(t=>t.toLocaleLowerCase('fr')!==tag.toLocaleLowerCase('fr'));
  const next={...old};if(rest.length)next.refusedTags=rest;else delete next.refusedTags;
  model.notes={...model.notes,[id]:next};return true;
 }
 function refusedGuesses(model){
  const rows=new Map((model.rows||[]).map(r=>[r.id,r])),out=[];
  for(const [id,note] of Object.entries(model.notes||{}))if(Array.isArray(note?.refusedTags)&&rows.has(id))for(const tag of note.refusedTags)out.push({row:rows.get(id),tag});
  return out.sort((a,b)=>a.tag.localeCompare(b.tag,'fr')||String(b.row.date||'').localeCompare(String(a.row.date||'')));
 }
 // API historique : conserve la validation d'un seul tag.
 function addTag(model,ids,tag){
  const value=String(tag??'').trim();
  if(!value||value.includes(','))throw Error('Saisis un seul tag, sans virgule.');
  return addTags(model,ids,value);
 }
 // Mutation limitée aux annotations de tags ; identifiants inexistants ignorés, aucun ajout en double.
 // Retourne le nombre réellement modifié, distinct du nombre sélectionné.
 function addTags(model,ids,text){
  const values=parseTagList(text);
  if(!Array.isArray(ids))throw Error('Sélection invalide');
  const index=new Map((model.rows||[]).filter(r=>!r.forecast).map(r=>[r.id,r]));
  const valid=[...new Set(ids)].filter(id=>index.has(id));
  const updatedNotes={...model.notes};let changed=0;
  for(const id of valid){
   const old=updatedNotes[id]||{};
   const existing=[...(Array.isArray(old.tags)?old.tags:[]),...(typeof old.tag==='string'?old.tag.split(','):[])].map(t=>String(t).trim()).filter(Boolean);
   const seen=new Set(existing.map(t=>t.toLocaleLowerCase('fr')));
   const missing=values.filter(value=>!seen.has(value.toLocaleLowerCase('fr')));
   if(!missing.length)continue;
   const tags=[...new Map([...existing,...missing].map(t=>[t.toLocaleLowerCase('fr'),t])).values()];
   updatedNotes[id]={...old,tags,tag:tags[0]||''};changed++;
  }
  if(changed)model.notes=updatedNotes;
  return {selected:valid.length,changed,alreadyPresent:valid.length-changed};
 }
 // Plan pur : retrait exact des tags manuels, sans toucher aux autres annotations.
 function removalPlan(model,ids,tag){
  const value=String(tag??'').trim(),fold=t=>String(t).trim().toLocaleLowerCase('fr');
  if(!value||value.includes(','))throw Error('Saisis un seul tag, sans virgule.');
  if(!Array.isArray(ids))throw Error('Sélection invalide');
  const wanted=fold(value),index=new Map((model.rows||[]).filter(r=>!r.forecast).map(r=>[r.id,r]));
  const valid=[...new Set(ids)].filter(id=>index.has(id)),changes=[];
  const checkAutomatic=typeof root.QBudgetEngine?.automaticTagsFor==='function'&&(model.labelAssociations||[]).some(a=>fold(a.tag)===wanted);
  let automatic=0;
  for(const id of valid){
   const old=model.notes?.[id]||{};
   const existing=[...(Array.isArray(old.tags)?old.tags:[]),...(typeof old.tag==='string'?old.tag.split(','):[])].map(t=>String(t).trim()).filter(Boolean);
   const remaining=existing.filter(t=>fold(t)!==wanted);
   if(remaining.length!==existing.length){
    const tags=[...new Set(remaining)],hasOtherFields=Object.keys(old).some(key=>key!=='tags'&&key!=='tag');
    changes.push({id,note:tags.length||hasOtherFields?{...old,tags,tag:tags[0]||''}:null});
   }
   if(checkAutomatic&&root.QBudgetEngine.automaticTagsFor(model,index.get(id)).some(t=>fold(t)===wanted))automatic++;
  }
  return {changes,result:{selected:valid.length,changed:changes.length,notPresent:valid.length-changes.length,automatic}};
 }
 function removeTagPreview(model,ids,tag){return removalPlan(model,ids,tag).result}
 function removeTag(model,ids,tag){
  const {changes,result}=removalPlan(model,ids,tag);
  if(changes.length){const notes={...model.notes};for(const {id,note} of changes){if(note===null)delete notes[id];else notes[id]=note}model.notes=notes}
  return result;
 }
 return Object.freeze({version,defaultsVersion,defaults,upgradeCategories,normalizePersonalTag,validate,exportJson,parseJson,retagOperation,retagGroup,retagAffinities,moveCategory,parseTagList,addTag,addTags,removeTag,removeTagPreview,withoutTag,guessedTags,confirmGuessed,refuseGuessed,restoreRefused,refusedGuesses});
});
