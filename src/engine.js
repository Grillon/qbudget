(function(root,factory){
  const api=factory(root);
  if(typeof module==='object'&&module.exports)module.exports=api;
  root.QBudgetEngine=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(root){
'use strict';
const identity=root.QBudgetIdentity||(typeof require==='function'?require('./identity.js'):null);
const transfers=()=>root.QBudgetTransfers||(typeof require==='function'?require('./transfers.js'):null);
const recurrences=()=>root.QBudgetRecurrences||(typeof require==='function'?require('./recurrences.js'):null);
const validDate = s => typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s+'T12:00:00Z'))&&new Date(s+'T12:00:00Z').toISOString().slice(0,10)===s;
function dateStr(d){const value=d.toISOString().slice(0,10);if(!validDate(value))throw Error('Date hors limites');return value}
function asDate(s){return new Date(s+'T12:00:00Z')}
function addMonths(iso,count){return shiftDate(iso,'mensuel',Number(count))}

function parseCsv(src,sep){let rows=[],row=[],field='',quoted=false;for(let i=0;i<src.length;i++){const c=src[i];if(quoted){if(c==='"'&&src[i+1]==='"'){field+='"';i++}else if(c==='"')quoted=false;else field+=c}else if(c==='"')quoted=true;else if(c===sep){row.push(field);field=''}else if(c==='\n'){row.push(field.replace(/\r$/,''));rows.push(row);row=[];field=''}else field+=c}if(field||row.length){row.push(field.replace(/\r$/,''));rows.push(row)}return rows}
const readVat=text=>{const v=String(text).replace(/\s/g,'').replace(',','.'),n=Math.abs(Number(v));return v!==''&&Number.isFinite(n)?{vat:n}:{}};
function readCsv(raw){raw=raw.replace(/^\ufeff/,'');const first=raw.split(/\r?\n/,1)[0],sep=(first.match(/;/g)||[]).length>(first.match(/,/g)||[]).length?';':',';const cells=parseCsv(raw,sep);if(cells.length<2)throw Error('Fichier vide');const heads=cells.shift().map(x=>x.trim().toLowerCase());const get=(r,n)=>r[heads.indexOf(n)]||'';for(const col of ['date','banque','libellé','montant'])if(!heads.includes(col))throw Error('Colonne absente : '+col);return identity.prepare(cells.filter(r=>r.some(x=>x.trim())).map((r,i)=>{const date=get(r,'date'),rawAmount=get(r,'montant').replace(/\s/g,'').replace(',','.'),montant=Number(rawAmount);if(!validDate(date)||rawAmount===''||!Number.isFinite(montant))throw Error('Date ou montant invalide, ligne '+(i+2));const bank=get(r,'banque').trim(),account=bank,desc=get(r,'libellé');const signature=get(r,'identifiant')||`${bank}|${account}|${date}|${desc}|${montant}|${i}`;return {id:`${signature}|${i}`,legacyId:`${signature}|${i}`,sourceId:get(r,'identifiant'),sourceAccount:get(r,'compte').trim()||undefined,identityAmount:identity.canonicalAmount(rawAmount),bankReference:get(r,'référence bancaire').trim(),bank,account,date,desc,currency:get(r,'devise')||'EUR',amount:montant,balance:null,category:get(r,'catégorie'),duplicate:get(r,'doublon potentiel'),...readVat(get(r,'tva'))}}))}
// Réglages facultatifs du budget, validés ; absents s'ils ne sont pas renseignés.
const settingValidators={accountEntities:v=>validateAccountEntities(v),mission:v=>validateMission(v),cca:v=>validateCca(v),ik:v=>validateIk(v),meals:v=>validateMeals(v),scenarios:v=>validateScenarios(v),vat:v=>validateVat(v)};
function readSettings(input){
 const out={};
 for(const [key,validate] of Object.entries(settingValidators))if(input[key]!==undefined&&input[key]!==null)out[key]=validate(input[key]);
 return out;
}
function mergeAnnotations(rows,annotations={},resolve){
 if(!annotations||typeof annotations!=='object'||Array.isArray(annotations))throw Error('Annotations JSON invalides');
 const manual=annotations.manualRows===undefined&&Array.isArray(annotations.rows)?annotations.rows.filter(r=>r?.manual):annotations.manualRows||[];
 for(const r of manual)if(rows.some(old=>!old.manual&&old.bank!==undefined&&old.desc!==undefined&&old.id===r.id))throw Error('Collision entre opération bancaire et manuelle');
 const result={rows:[...rows.filter(r=>r.manual),...manual.filter(r=>!rows.some(old=>old.id===r.id)).map(r=>({...r}))],notes:annotations.notes||{},references:annotations.references||{},rules:annotations.rules||{},accounts:annotations.accounts||[],excludedAccounts:annotations.excludedAccounts||[],tagCategories:Array.isArray(annotations.tagCategories)?annotations.tagCategories:[],labelAssociations:validateLabelAssociations(annotations.labelAssociations===undefined?[]:annotations.labelAssociations),...(annotations.transferBacklog!==undefined?{transferBacklog:transfers().validate(annotations.transferBacklog)}:{}),...(annotations.recurrenceBacklog!==undefined?{recurrenceBacklog:recurrences().validate(annotations.recurrenceBacklog)}:{}),...(annotations.bankIdentities!==undefined?{bankIdentities:annotations.bankIdentities}:{})};
 // 0.28.0 : la mission, les IK, le CCA et les entités comptent aussi dans le CLI et le REPL.
 Object.assign(result,readSettings(annotations));
 return identity.reconcile(result,rows,resolve);
}
function reimportBankRows(model,rows,resolve){return identity.reconcile({...model,labelAssociations:validateLabelAssociations(model.labelAssociations===undefined?[]:model.labelAssociations)},rows,resolve)}
// Import en ajout (0.23.1) : les opérations déjà importées sont conservées.
// Une ligne strictement identique (compte, date, libellé, montant) est reconnue, un pour un.
// Les cas douteux sont ajoutés quand même et listés dans model.importReviews :
//  - pair : nouvelle opération qui ressemble à une existante (même compte, même montant, ±3 jours) ;
//  - missing : opération déjà présente dans la période couverte par le fichier mais absente de celui-ci.
const accountOf=r=>JSON.stringify([String(r.bank).trim(),String(r.sourceAccount??r.account??r.bank).trim()]);
const isBank=r=>!r.manual&&!r.forecast&&r.bank!==undefined&&r.desc!==undefined&&!!r.date;
const dayGap=(a,b)=>Math.round(Math.abs(Date.parse(a+'T12:00:00Z')-Date.parse(b+'T12:00:00Z'))/864e5);
function mergeBankRows(model,items,resolve,info={}){
 const oldRows=model.rows||[],oldBank=oldRows.filter(isBank),oldOther=oldRows.filter(r=>!r.manual&&!isBank(r));
 const incoming=items.filter(isBank),incomingOther=items.filter(r=>!r.manual&&!isBank(r));
 const ignored=new Map();for(const v of model.importIgnored||[]){const k=typeof v==='string'?v:v.key;if(k)ignored.set(k,(ignored.get(k)||0)+1)}
 const oldByKey=new Map();for(const r of oldBank){const k=identity.key(r);if(!oldByKey.has(k))oldByKey.set(k,[]);oldByKey.get(k).push(r)}
 // Opérations enregistrées par une ancienne version, sans compte source : reconnues sans le compte ;
 // la nouvelle ligne les remplace et reconcile y déplace leurs annotations (migration existante).
 const withoutAccount=k=>{const v=JSON.parse(k);v.splice(1,1);return JSON.stringify(v)};
 const legacyBySignature=new Map();for(const r of oldBank)if(r.sourceAccount===undefined){const s=withoutAccount(identity.key(r));if(!legacyBySignature.has(s))legacyBySignature.set(s,[]);legacyBySignature.get(s).push(r)}
 const vatUpdates=new Map(),recognized=new Set(),unmatched=[],legacyNew=[],legacyReplaced=new Set();let skipped=0;
 const take=list=>{while(list?.length){const r=list.shift();if(!recognized.has(r.id))return r}return null};
 for(const r of incoming){
  const k=identity.key(r),same=take(oldByKey.get(k));
  if(same){recognized.add(same.id);if(r.vat!==undefined&&r.vat!==same.vat)vatUpdates.set(same.id,r.vat);continue}
  const legacy=take(legacyBySignature.get(withoutAccount(k)));
  if(legacy){recognized.add(legacy.id);legacyReplaced.add(legacy.id);legacyNew.push(r);continue}
  if(ignored.get(k)>0){ignored.set(k,ignored.get(k)-1);skipped++;continue}
  unmatched.push({...r,appendedByImport:true});
 }
 const oldIds=new Set(oldBank.map(r=>r.id)),oldKeys=new Set(oldBank.map(r=>identity.key(r)));
 const wrapped=issue=>{
  // Un surplus d'opérations identiques à des opérations déjà présentes : nouvelle opération, signalée ensuite.
  if(issue.row?.appendedByImport&&oldKeys.has(identity.key(issue.row))&&issue.candidates.every(c=>oldIds.has(c.id)))return 'new';
  if(typeof resolve==='function')return resolve(issue);
  const error=Error(issue.message+' — résoudre dans l’interface.');error.code='BANK_IDENTITY_AMBIGUOUS';error.issue=issue;throw error;
 };
 const merged=reimportBankRows(model,[...oldBank.filter(r=>!legacyReplaced.has(r.id)),...oldOther,...legacyNew,...unmatched,...incomingOther],wrapped);
 const added=[];
 merged.rows=merged.rows.map(r=>{if(!r.appendedByImport)return r;const {appendedByImport,...clean}=r;added.push(clean);return clean});
 // 0.32.0 : une opération déjà importée reçoit la TVA du nouveau fichier ; une correction manuelle (note) reste prioritaire.
 if(vatUpdates.size)merged.rows=merged.rows.map(r=>vatUpdates.has(r.id)?{...r,vat:vatUpdates.get(r.id)}:r);
 // Fenêtre couverte par le fichier, par compte.
 const windows=new Map();
 for(const r of incoming){const a=accountOf(r),w=windows.get(a);if(!w)windows.set(a,{from:r.date,to:r.date});else{if(r.date<w.from)w.from=r.date;if(r.date>w.to)w.to=r.date}}
 const importId='import-'+(info.at||new Date().toISOString())+'-'+((model.importLog||[]).length+1);
 const reviews=[...(model.importReviews||[])],used=new Set(reviews.flatMap(v=>[v.leftId,v.rightId].filter(Boolean)));
 let n=reviews.length;const nextId=()=>importId+'-r'+(++n);
 // 0.23.3 : une saisie manuelle datée (réalisée ou prévue) du même compte peut aussi être le doublon d'une ligne bancaire.
 const oldManual=oldRows.filter(r=>r.manual&&!r.forecast&&r.date);
 for(const a of added){
  const near=[...oldBank.filter(o=>accountOf(o)===accountOf(a)),...oldManual.filter(o=>String(o.bank).trim()===String(a.bank).trim())]
   .filter(o=>!used.has(o.id)&&Math.abs(Number(o.amount)-Number(a.amount))<0.005&&dayGap(o.date,a.date)<=3)
   .sort((x,y)=>dayGap(x.date,a.date)-dayGap(y.date,a.date)||(normalizeLabel(y.desc)===normalizeLabel(a.desc))-(normalizeLabel(x.desc)===normalizeLabel(a.desc)));
  if(!near.length)continue;
  used.add(near[0].id);used.add(a.id);reviews.push({id:nextId(),kind:'pair',leftId:near[0].id,rightId:a.id,importId});
 }
 for(const o of oldBank){
  const w=windows.get(accountOf(o));
  if(!w||o.date<w.from||o.date>w.to||recognized.has(o.id)||used.has(o.id))continue;
  used.add(o.id);reviews.push({id:nextId(),kind:'missing',leftId:o.id,importId});
 }
 const accounts=[...windows].map(([a,w])=>{const [bank,account]=JSON.parse(a);return {bank,account,from:w.from,to:w.to,
  added:added.filter(r=>accountOf(r)===a).length,recognized:incoming.filter(r=>accountOf(r)===a).length-added.filter(r=>accountOf(r)===a).length}});
 const entry={id:importId,at:info.at||new Date().toISOString(),source:String(info.source||''),mode:'ajout',lines:incoming.length,added:added.map(r=>r.id),recognized:recognized.size,skipped,...(vatUpdates.size?{vatUpdated:vatUpdates.size}:{}),review:reviews.length-(model.importReviews||[]).length,accounts};
 merged.importReviews=reviews;
 merged.importLog=[entry,...(model.importLog||[])].slice(0,100);
 return {model:merged,log:entry};
}
// Décision sur un cas à examiner. choice : 'left' (garder l'existante), 'right' (garder la nouvelle), 'both' ; pour missing : 'keep' ou 'remove'.
function resolveImportReview(model,reviewId,choice,{reportTags=false}={}){
 const review=(model.importReviews||[]).find(v=>v.id===reviewId);
 if(!review)throw Error('Cas à examiner introuvable');
 const rows=model.rows||[],left=rows.find(r=>r.id===review.leftId),right=review.rightId?rows.find(r=>r.id===review.rightId):null;
 const allowed=review.kind==='pair'?['left','right','both']:['keep','remove'];
 if(!allowed.includes(choice))throw Error('Choix invalide');
 const notes={...(model.notes||{})};let removeId=null;
 // Reporter : union des tags ; en gardant un seul côté, les autres annotations (récurrence liée…) complètent celles du côté gardé.
 const tagsOf=row=>manualTagsFor({notes},row);
 const report=(from,to,tagsOnly=false)=>{
  if(!from||!to)return;const a=notes[from.id]||{},b=notes[to.id]||{};
  const tags=uniqueTags([...tagsOf(to),...tagsOf(from)]);
  const next=tagsOnly?{...b}:{...a,...b};delete next.tag;if(tags.length)next.tags=tags;else delete next.tags;
  if(Object.keys(next).length)notes[to.id]=next;
 };
 if(choice==='left'){if(reportTags)report(right,left);removeId=right?.id}
 else if(choice==='right'){if(reportTags)report(left,right);removeId=left?.id}
 else if(choice==='both'&&reportTags){report(right,left,true);report(left,right,true)}
 else if(choice==='remove')removeId=left?.id;
 const removed=removeId?rows.find(r=>r.id===removeId):null;
 // Une opération écartée est mémorisée avec sa ligne et ses annotations : elle ne revient pas au réimport, mais peut être rétablie.
 let entry=null;
 if(removed){entry={key:removed.manual?null:identity.key(removed),row:JSON.parse(JSON.stringify(removed)),...(model.notes?.[removed.id]?{note:JSON.parse(JSON.stringify(model.notes[removed.id]))}:{}),at:new Date().toISOString()};delete notes[removed.id]}
 return {...model,notes,rows:removed?rows.filter(r=>r!==removed):rows,
  importIgnored:entry?[...(model.importIgnored||[]),entry]:(model.importIgnored||[]),
  importReviews:model.importReviews.filter(v=>v!==review&&!(removed&&(v.leftId===removed.id||v.rightId===removed.id)))};
}
// Rétablir une opération écartée : elle sort de la liste et revient avec ses annotations si la ligne a été mémorisée.
function restoreIgnored(model,index){
 const list=[...(model.importIgnored||[])],entry=list[index];
 if(entry===undefined)throw Error('Opération écartée introuvable');
 list.splice(index,1);
 const base={...model,importIgnored:list};
 if(typeof entry==='string'||!entry.row)return base;
 const row=entry.row;
 if((model.rows||[]).some(r=>r.id===row.id))return base;
 const notes={...(model.notes||{})};if(entry.note&&!notes[row.id])notes[row.id]=entry.note;
 if(row.manual)return {...base,notes,rows:[...(model.rows||[]),row]};
 const bank=(model.rows||[]).filter(r=>!r.manual);
 return reimportBankRows({...base,notes},[...bank,row]);
}
function pendingBankMatches(model){return identity.pendingMatches(model)}
function resolveBankMatch(model,id,choice){return identity.resolvePending(model,id,choice)}
function safeBankMatchChoice(model,issue){return identity.safeChoice(model,issue)}
function resolveSafeBankMatches(model,ids){return identity.resolveSafe(model,ids)}
function reassignAnnotation(model,from,to){
 if(!model.rows.some(r=>r.id===to))throw Error('Opération cible introuvable');
 if(from===to||!Object.hasOwn(model.notes||{},from))throw Error('Annotation source introuvable');
 const notes={...model.notes};identity.moveNote(notes,from,to);
 // Déplacer une annotation ne fusionne jamais deux identités bancaires.
 const entries=model.bankIdentities||[],owner=entries.find(e=>e.id===from)||entries.find(e=>e.aliases.includes(from));
 const bankIdentities=entries.map(e=>e.id===to&&(!owner||owner.id===to)?{...e,aliases:[...new Set([...e.aliases,from])]}:e);
 return {...model,notes,bankIdentities};
}

// A pending operation is intentionally without date; it is never a cash movement.
function isFloating(row){return row.date===null||row.date===undefined||row.date===''}
function accountNames(model){return [...new Set([...(model.accounts||[]),...Object.keys(model.references||{}),...(model.rows||[]).map(r=>r.bank).filter(Boolean)])].sort()}
function cashAccountNames(model){return [...new Set([...(model.accounts||[]),...Object.keys(model.references||{}),...(model.rows||[]).filter(r=>!isFloating(r)).map(r=>r.bank).filter(Boolean)])].sort()}
// An excluded account is still a real account, searchable and independently forecast.
// Only implicit global calculations omit it. Audit exports remain exhaustive.
function includedAccountNames(model){const excluded=new Set(model.excludedAccounts||[]);return cashAccountNames(model).filter(name=>!excluded.has(name))}
function excludedAccountNames(model){const excluded=new Set(model.excludedAccounts||[]);return cashAccountNames(model).filter(name=>excluded.has(name))}
function manualTagsFor(model,row){const note=model.notes?.[row.id]||{};return [...new Set([...(Array.isArray(note.tags)?note.tags:[]),...(typeof note.tag==='string'?note.tag.split(','):[])].map(t=>String(t).trim()).filter(Boolean))]}
function uniqueTags(values){const seen=new Set();return values.filter(tag=>{const key=fold(tag);if(seen.has(key))return false;seen.add(key);return true})}
function tagsFor(model,row,context){const base=uniqueTags([...manualTagsFor(model,row),...automaticTagsFor(model,row,context)]);const entity=accountEntityFor(model,row,base);return entity?[...base,entity]:base}
// 0.26.0 : Entité déduite du compte (model.accountEntities). Tag de repli : jamais appliqué si l'opération
// porte déjà un tag de la même catégorie, et jamais traité comme une association (le retaggage reste libre).
function accountEntityFor(model,row,existing){
 const map=model.accountEntities;
 if(!map||typeof map!=='object'||!row?.bank||!Object.hasOwn(map,row.bank))return '';
 const wanted=fold(map[row.bank]||'');if(!wanted)return '';
 const category=tagCategories(model).find(c=>c.source!=='type'&&(c.tags||[]).some(t=>fold(t)===wanted));
 if(!category)return '';
 const allowed=new Set(category.tags.map(fold));
 if((existing||[]).some(t=>allowed.has(fold(t))))return '';
 return category.tags.find(t=>fold(t)===wanted);
}
function validateAccountEntities(input){
 if(input===undefined||input===null)return {};
 if(typeof input!=='object'||Array.isArray(input))throw Error('Entités par compte invalides');
 const out={};
 for(const [account,tag] of Object.entries(input)){if(typeof tag!=='string')throw Error('Entité invalide pour le compte '+account);if(tag.trim())out[account]=tag.trim()}
 return out;
}
// Le dictionnaire de tags est une lecture sémantique : il ne modifie jamais les écritures.
// Une catégorie peut afficher le champ de périodicité déjà existant (source='type').
const fold = x => String(x||'').trim().toLocaleLowerCase('fr');
const normalizeLabel = x => String(x??'').normalize('NFC').trim().replace(/\s+/gu,' ').toLocaleLowerCase('fr');
function validateLabelAssociations(input){
 if(!Array.isArray(input))throw Error('Liste d’associations de libellés invalide');
 const seen=new Set();
 return input.map(item=>{
  if(typeof item?.tag!=='string'||!item.tag.trim()||item.tag.includes(','))throw Error('Un tag est requis pour chaque association, sans virgule');
  const tag=item.tag.trim();
  if(seen.has(fold(tag)))throw Error('Une association existe déjà pour le tag « '+tag+' »');
  seen.add(fold(tag));
  if(!Array.isArray(item.patterns)||!item.patterns.length||item.patterns.some(p=>typeof p!=='string'||!p.trim()))throw Error('Au moins un motif de libellé est requis');
  const patterns=[],patternKeys=new Set();
  for(const pattern of item.patterns){const key=normalizeLabel(pattern);if(!patternKeys.has(key)){patternKeys.add(key);patterns.push(pattern.trim().replace(/\s+/gu,' '))}}
  return {tag,patterns};
 });
}
function compileLabelAssociation(association){
 const word=/[\p{L}\p{M}\p{N}_]/u;
 return {tag:association.tag,patterns:association.patterns.map(value=>{
  const text=normalizeLabel(value),chars=[...text],escaped=text.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
  return new RegExp((word.test(chars[0])?'(?:^|[^\\p{L}\\p{M}\\p{N}_])':'')+escaped+(word.test(chars.at(-1))?'(?=$|[^\\p{L}\\p{M}\\p{N}_])':''),'u');
 })};
}
const labelAssociationCache=new WeakMap();
function compiledLabelAssociations(model){
 const input=model.labelAssociations;
 if(!input?.length)return [];
 const signature=JSON.stringify(input);let cached=labelAssociationCache.get(input);
 if(!cached||cached.signature!==signature){cached={signature,compiled:validateLabelAssociations(input).map(compileLabelAssociation)};labelAssociationCache.set(input,cached)}
 return cached.compiled;
}
// Contexte éphémère : recréer après toute modification, une fois par calcul/rendu.
// Sans contexte les appels gardent la détection des mutations en place.
function createReadContext(model){return {model,rowsById:new Map((model.rows||[]).map(r=>[r.id,r])),compiledAssociations:compiledLabelAssociations(model)}}
function automaticTagsFor(model,row,context){
 const compiled=context?.model===model?context.compiledAssociations:compiledLabelAssociations(model);
 const text=normalizeLabel(row.desc);
 // 0.25.3 : un tag deviné refusé pour cette opération n'est plus appliqué par son association.
 const refused=model.notes?.[row.id]?.refusedTags,skip=Array.isArray(refused)&&refused.length?new Set(refused.map(fold)):null;
 return compiled.filter(a=>(!skip||!skip.has(fold(a.tag)))&&a.patterns.some(pattern=>pattern.test(text))).map(a=>a.tag);
}
function labelAssociationPreview(model,association){
 const compiled=compileLabelAssociation(validateLabelAssociations([association])[0]);
 return (model.rows||[]).filter(row=>!row.forecast&&compiled.patterns.some(pattern=>pattern.test(normalizeLabel(row.desc))));
}
function knownTags(model){
 const values=[...(model.tagCategories||[]).flatMap(c=>c.tags||[]),...Object.keys(model.notes||{}).flatMap(id=>manualTagsFor(model,{id})),...(model.labelAssociations||[]).map(a=>a.tag)];
 return [...new Map(values.map(t=>[fold(t),t])).values()].sort((a,b)=>a.localeCompare(b,'fr'));
}
function tagCategories(model){return Array.isArray(model.tagCategories)?model.tagCategories:[]}
function rowTags(model,row,context){if(!row.forecast)return tagsFor(model,row,context);const base=row.tags||[],entity=accountEntityFor(model,row,base);return entity?[...base,entity]:base}
function operationType(model,row){return row.forecast?'recurrent':(model.notes?.[row.id]?.type||'')}
function tagsByCategory(model,row,category,context){
 const raw=rowTags(model,row,context),allowed=new Set((category.tags||[]).map(fold));
 const tagged=raw.filter(t=>allowed.has(fold(t)));
 if(category.source==='type'&&tagged.length===0){
  const type=operationType(model,row);
  if(type==='recurrent')return ['Récurrent'];
  if(type==='ponctuel')return ['Ponctuel'];
 }
 return tagged;
}
function organizedTags(model,row,context){
 const categories=tagCategories(model),raw=rowTags(model,row,context);
 const assigned=new Set(categories.flatMap(c=>(c.tags||[]).map(fold)));
 const values=categories.map(c=>({name:c.name,values:tagsByCategory(model,row,c,context)}));
 return {values,other:raw.filter(t=>!assigned.has(fold(t)))};
}
// La visualisation donne UNE destination à chaque montant dans chaque dimension.
// Si plusieurs tags coexistent dans une même catégorie, le tableau les montre tous,
// et le graphique retient le premier tag de cette catégorie (ordre des tags saisis).
function expenseBreakdown(model,rows,dimensions=[],context=createReadContext(model)){
 const chosen=dimensions.map(name=>tagCategories(model).find(c=>c.name===name)).filter(Boolean);
 const nodes=new Map();
 const root={id:'total',label:'Dépenses',parent:'',value:0};nodes.set(root.id,root);
 for(const row of rows){
  const value=-Number(row.amount);
  if(!(value>0))continue;
  root.value+=value;
  let path=[],parent='total';
  const labels=chosen.length?chosen.map(c=>tagsByCategory(model,row,c,context)[0]||'Non renseigné'):[rowTags(model,row,context)[0]||row.category||'Sans tag',(row.desc||'Sans libellé').trim()||'Sans libellé'];
  for(const label of labels){
   path.push(label);
   const id=JSON.stringify(path);
   let node=nodes.get(id);
   if(!node){node={id,label,parent,value:0};nodes.set(id,node)}
   node.value+=value;parent=id;
  }
 }
 const data=[...nodes.values()];
 return {ids:data.map(n=>n.id),labels:data.map(n=>n.label),parents:data.map(n=>n.parent),values:data.map(n=>Math.round(n.value*100)/100)};
}
function expenseCategoryTotals(model,rows,categoryName='',context=createReadContext(model)){
 const category=tagCategories(model).find(c=>c.name===categoryName);
 const totals=new Map();
 for(const row of rows){
  if(!(Number(row.amount)<0))continue;
  const label=category?(tagsByCategory(model,row,category,context)[0]||'Non renseigné'):(rowTags(model,row,context)[0]||row.category||'Sans tag');
  totals.set(label,Math.round(((totals.get(label)||0)-Number(row.amount))*100)/100);
 }
 return [...totals.entries()].sort((a,b)=>b[1]-a[1]);
}
function validateTagCategories(input){
 if(!Array.isArray(input))throw Error('Liste de catégories invalide');
 const categoryNames=new Set(),tagsSeen=new Map();
 return input.map(item=>{
  const name=String(item?.name||'').trim(),source=item?.source==='type'?'type':'tags';
  if(!name)throw Error('Nom de catégorie requis');
  if(categoryNames.has(fold(name)))throw Error('Catégorie en double : '+name);
  categoryNames.add(fold(name));
  if(!Array.isArray(item?.tags))throw Error('Liste de tags invalide : '+name);
  const tags=[...new Map(item.tags.map(t=>String(t).trim()).filter(Boolean).map(t=>[fold(t),t])).values()];
  for(const tag of tags){if(tagsSeen.has(fold(tag)))throw Error('Le tag « '+tag+' » appartient déjà à « '+tagsSeen.get(fold(tag))+' »');tagsSeen.set(fold(tag),name)}
  return {name,tags,source};
 });
}
// Recherche native du navigateur : même critère pour tableau, analyses et impact.
// L'expression est compilée UNE fois par rafraîchissement côté interface.
function compileSearch(search='',mode='text'){
 if(mode!=='regex'||!String(search).trim())return null;
 const source=String(search).trim();
 if(source.length>250)throw Error('Regex trop longue (250 caractères maximum).');
 try{return new RegExp(source,'i')}catch(e){throw Error('Regex invalide : '+e.message)}
}
// Filtre unique pour le tableau, les analyses et l'impact sur le graphique.
// Les tags ne créent aucune logique métier ni multiplication des montants.
// Un tag est reconnu à travers sa catégorie : une catégorie alimentée par le type
// (Récurrent / Ponctuel) répond aussi pour les opérations sans tag de cette catégorie.
const categoryIndexCache=new WeakMap();
function categoryIndex(model){
 const list=tagCategories(model);let index=categoryIndexCache.get(list);
 if(!index){index=new Map();for(const c of list)for(const t of c.tags||[])if(!index.has(fold(t)))index.set(fold(t),c);categoryIndexCache.set(list,index)}
 return index;
}
// Lit les tags d'une opération UNE fois, puis répond pour chaque tag demandé (même règle que tagsByCategory).
function tagMatcher(model,row,context,raw=rowTags(model,row,context)){
 const present=new Set(raw.map(fold)),index=categoryIndex(model);
 return tag=>{
  const wanted=fold(tag);if(!wanted)return false;
  if(present.has(wanted))return true;
  const category=index.get(wanted);
  if(category?.source!=='type'||(category.tags||[]).some(t=>present.has(fold(t))))return false;
  const type=operationType(model,row);
  return fold(type==='recurrent'?'Récurrent':type==='ponctuel'?'Ponctuel':'')===wanted;
 };
}
function rowHasTag(model,row,tag,context){return tagMatcher(model,row,context)(tag)}
// Tags à trois états. include : sélectionnés (combine 'any' = OU, 'all' = ET) ; exclude : exclus.
// Par défaut l'exclusion prime ; compose=true garde une opération qui porte aussi un tag sélectionné.
function matchesTagStates(has,{include=[],exclude=[],combine='all',compose=false}={}){
 if(include.length&&!(combine==='any'?include.some(has):include.every(has)))return false;
 if(!exclude.some(has))return true;
 return !!(compose&&include.length);
}
function operationMatchesFilter(model,row,{search='',searchMode='text',searchRegex=null,type='',tags=[],tagMode='all',excludeTags=[],compose=false}={},context){
 const raw=row.forecast?(row.tags||[]):tagsFor(model,row,context);
 const rowTags=raw.map(t=>String(t).toLocaleLowerCase('fr'));
 const include=tags.map(t=>String(t).trim()).filter(Boolean),exclude=excludeTags.map(t=>String(t).trim()).filter(Boolean);
 if((include.length||exclude.length)&&!matchesTagStates(tagMatcher(model,row,context,raw),{include,exclude,combine:tagMode==='any'?'any':'all',compose}))return false;
 const kind=row.forecast?'recurrent':(model.notes?.[row.id]?.type||'');
 if(type&&kind!==type)return false;
 const term=String(search).trim();
 if(!term)return true;
 const fields=[row.desc,row.bank,row.account,row.currency,...rowTags,...(row.forecast?['prévision récurrente','forecast']:[])];
 if(searchMode==='regex'){
  const regex=searchRegex||compileSearch(term,'regex');
  return fields.some(x=>regex.test(String(x||'')));
 }
 const lowered=term.toLocaleLowerCase('fr');
 return fields.some(x=>String(x||'').toLocaleLowerCase('fr').includes(lowered));
}
function hasOperationFilter({search='',type='',tags=[],excludeTags=[]}={}){
 return !!(String(search).trim()||String(type).trim()||tags.some(t=>String(t).trim())||excludeTags.some(t=>String(t).trim()));
}
// Série analytique : cumul SIGNÉ des opérations sélectionnées, partant de 0.
// Elle ne constitue JAMAIS un solde bancaire et n'altère ni comptes ni écritures.
function filteredImpact(model,{at,until,account='',startDate=at,filter={},includeRecurrences=true}={}){
 if(!validDate(at)||!validDate(until)||!validDate(startDate))throw Error('Dates de l’impact filtré invalides');
 const context=createReadContext(model);
 const scope=new Set(account?[account]:includedAccountNames(model));
 const selected=(model.rows||[]).filter(r=>scope.has(r.bank)&&!isFloating(r)&&currency(r)==='EUR'&&operationMatchesFilter(model,r,filter,context));
 const past=selected.filter(r=>r.date>startDate&&r.date<=at&&r.nature!=='planned');
 const future=selected.filter(r=>r.date>at&&r.date<=until);
 if(includeRecurrences&&until>=at){
  for(const r of recurrencePreview(model,at,until,account,context))if(scope.has(r.bank)&&currency(r)==='EUR'&&operationMatchesFilter(model,r,filter,context))future.push(r);
 }
 const byDate=rows=>{
  const result=new Map();for(const r of rows)result.set(r.date,(result.get(r.date)||0)+Number(r.amount));
  return [...result].sort(([a],[b])=>a.localeCompare(b));
 };
 let sum=0;
 const history=[{date:startDate,value:0}];
 for(const [date,value] of byDate(past)){sum=Math.round((sum+value)*100)/100;history.push({date,value:sum})}
 if(startDate<at&&history[history.length-1].date!==at)history.push({date:at,value:sum});
 const opening=sum,projection=[{date:at,value:sum}];
 for(const [date,value] of byDate(future)){sum=Math.round((sum+value)*100)/100;projection.push({date,value:sum})}
 if(until>at&&projection[projection.length-1].date!==until)projection.push({date:until,value:sum});
 return {history,projection,opening,closing:sum,actualCount:past.length,futureCount:future.length};
}
function pendingOperations(model,{account='',tags=[],mode='all',search=''}={}){
 if(!['all','any'].includes(mode))throw Error('Mode de filtrage attendu : all ou any');
 const wanted=tags.map(t=>String(t).trim().toLocaleLowerCase('fr')).filter(Boolean);
 const term=String(search).trim().toLocaleLowerCase('fr');
 const context=createReadContext(model);
 return (model.rows||[]).filter(r=>isFloating(r)&&(!account||r.bank===account)).filter(r=>{
  const rowTags=tagsFor(model,r,context).map(t=>t.toLocaleLowerCase('fr'));
  const matching=!wanted.length||(mode==='any'?wanted.some(t=>rowTags.includes(t)):wanted.every(t=>rowTags.includes(t)));
  return matching&&(!term||[r.desc,r.bank,...rowTags].some(x=>String(x||'').toLocaleLowerCase('fr').includes(term)));
 });
}
const currency=row=>String(row.currency||'EUR').trim().toUpperCase()||'EUR';
function currencyDiagnostics(model,{account='',at,until,includeRules=true}={}){
 const scope=new Set(account?[account]:includedAccountNames(model)),found=new Map();
 const remember=(bank,value)=>{if(value==='EUR')return;if(!found.has(bank))found.set(bank,new Set());found.get(bank).add(value)};
 for(const bank of scope){if(model.references?.[bank])remember(bank,currency(model.references[bank]))}
 for(const row of model.rows||[]){
  if(!scope.has(row.bank)||isFloating(row))continue;
  if(row.nature==='planned'){
   if(at&&(!until||row.date<=at)||until&&row.date>until)continue;
  }else{
   const limit=until||at,referenceDate=model.references?.[row.bank]?.date;
   const upper=limit&&validDate(referenceDate)&&referenceDate>limit?referenceDate:limit;
   if(upper&&row.date>upper)continue;
  }
  remember(row.bank,currency(row));
 }
 if(includeRules)for(const rule of Object.values(model.rules||{})){
  if(!scope.has(rule.account)||currency(rule)==='EUR')continue;
  if(!at&&!until||at&&until&&!ruleDates(rule,at,until).next().done)remember(rule.account,currency(rule));
 }
 return [...found].map(([bank,values])=>'Devises incompatibles avec les calculs EUR pour '+bank+' : '+[...values].sort().join(', ')+' ; solde indisponible, aucune conversion appliquée');
}
function balanceAt(rows, reference, date){
 if(!reference||!validDate(reference.date)||!Number.isFinite(Number(reference.balance))||!validDate(date))return null;
 if(currency(reference)!=='EUR'||rows.some(row=>!isFloating(row)&&row.nature!=='planned'&&row.date<=(date>reference.date?date:reference.date)&&currency(row)!=='EUR'))return null;
 let result=Number(reference.balance);
 for(const row of rows){if(row.nature==='planned'||isFloating(row))continue;
  if(row.date>reference.date&&row.date<=date)result+=Number(row.amount);
  if(row.date<=reference.date&&row.date>date)result-=Number(row.amount);
 }
 return Math.round(result*100)/100;
}
function totalBalance(model,date,account=''){
 if(!validDate(date))return null;
 const accounts=account?[account]:includedAccountNames(model);
 if(!accounts.length)return account||!cashAccountNames(model).length?null:0;
 let total=0;
 for(const bank of accounts){const value=balanceAt(model.rows.filter(r=>r.bank===bank),model.references?.[bank],date);if(value===null)return null;total+=value;}
 return Math.round(total*100)/100;
}
function shiftDate(iso,frequency,k){if(!validDate(iso)||!Number.isInteger(k))throw Error('Invalid anchor date or interval');const d=asDate(iso);
 if(frequency==='quotidien'||frequency==='hebdomadaire'){d.setUTCDate(d.getUTCDate()+(frequency==='quotidien'?1:7)*k);return dateStr(d)}
 const step=({mensuel:1,trimestriel:3,semestriel:6,annuel:12})[frequency];if(!step)throw Error('Unknown frequency: '+frequency);
 let m=d.getUTCMonth()+step*k,y=d.getUTCFullYear()+Math.floor(m/12);m=((m%12)+12)%12;
 const target=asDate(iso);target.setUTCDate(1);target.setUTCFullYear(y,m+1,0);const day=Math.min(d.getUTCDate(),target.getUTCDate());target.setUTCFullYear(y,m,day);
 return dateStr(target);
}
function* ruleDates(rule,start,end){
 const anchor=rule.anchor||rule.start,frequency=rule.frequency||'mensuel';
 if(!anchor)return;
 if(!validDate(anchor)||!validDate(start)||!validDate(end)||rule.end&&!validDate(rule.end))throw Error('Invalid recurrence date');
 const limit=rule.end&&rule.end<end?rule.end:end;if(limit<=start||limit<=anchor)return;
 const origin=asDate(anchor),step=({mensuel:1,trimestriel:3,semestriel:6,annuel:12})[frequency];
 let indexFor;
 if(frequency==='quotidien'||frequency==='hebdomadaire')indexFor=date=>Math.floor((date-origin)/(86400000*(frequency==='quotidien'?1:7)));
 else if(step)indexFor=date=>Math.floor(((date.getUTCFullYear()-origin.getUTCFullYear())*12+date.getUTCMonth()-origin.getUTCMonth())/step);
 else throw Error('Unknown frequency: '+frequency);
 // Le calcul direct conserve l’ancre (31 janvier -> 28 février -> 31 mars).
 const last=indexFor(asDate(limit));
 for(let k=Math.max(1,indexFor(asDate(start)));k<=last;k++){
  const date=shiftDate(anchor,frequency,k);
  if(date>limit)return;if(date>start)yield date;
 }
}
// 0.25.0 : une règle « moyenne des 3 dernières » (amountMode 'moyenne3') prévoit la moyenne
// des 3 dernières opérations réalisées qui lui sont liées, à la date de départ ; sans opération liée, son montant.
function averagedRuleAmounts(model,at){
 const lists=new Map();
 for(const [id,rule] of Object.entries(model.rules||{}))if(rule?.amountMode==='moyenne3')lists.set(id,[]);
 if(!lists.size)return lists;
 for(const row of model.rows||[]){
  const list=lists.get(model.notes?.[row.id]?.ruleId);
  if(!list||isFloating(row)||row.nature==='planned'||at&&row.date>at||!Number.isFinite(Number(row.amount)))continue;
  list.push(row);
 }
 const out=new Map();
 for(const [id,list] of lists){
  if(!list.length)continue;
  const last=list.sort((a,b)=>b.date.localeCompare(a.date)).slice(0,3);
  out.set(id,Math.round(last.reduce((sum,r)=>sum+Number(r.amount),0)/last.length*100)/100);
 }
 return out;
}
function ruleAmount(model,id,at){const rule=model.rules?.[id];if(!rule)return null;return averagedRuleAmounts(model,at).get(id)??Number(rule.amount)}
// 0.26.2 : mission au TJM. Une facture par mois travaillé, émise le jour fixé, payée à « N jours fin de mois »
// (date + N jours, puis dernier jour du mois atteint). La TVA collectée à l'encaissement est reversée
// le mois suivant (mensuel) ou après le trimestre (trimestriel). Calcul à la volée, jamais écrit dans les opérations.
const monthKey=/^\d{4}-(0[1-9]|1[0-2])$/;
const paymentModes=['net','fin_de_mois','fin_de_mois_puis'];
function validateMission(input){
 if(input===undefined||input===null)return null;
 if(typeof input!=='object'||Array.isArray(input))throw Error('Mission invalide');
 const n=(v,min,max,name)=>{if(v===undefined||v===null||v==='')throw Error('Mission : '+name+' à renseigner');const x=Number(v);if(!Number.isFinite(x)||x<min||x>max)throw Error('Mission : '+name+' invalide');return x};
 // Aucun réglage personnel par défaut : jour d'émission, délai, mois couvert et jour de versement de la TVA sont saisis.
 // Seules exceptions : TVA au taux normal (20 %), versement mensuel, jours ouvrés. Une mission 0.26.2 sans mode de délai
 // garde la règle de l'époque (N jours fin de mois).
 if(!['previous','current'].includes(input.covers))throw Error('Mission : mois couvert par la facture à choisir');
 const mode=input.paymentMode===undefined?'fin_de_mois':input.paymentMode;
 if(!paymentModes.includes(mode))throw Error('Mission : règle de paiement à choisir');
 const tags=input.tags===undefined?[]:input.tags;
 if(!Array.isArray(tags)||tags.some(t=>typeof t!=='string'))throw Error('Mission : tags invalides');
 const m={label:String(input.label||'Mission').trim()||'Mission',account:String(input.account||'').trim(),
  tjm:n(input.tjm,0,100000,'TJM'),vatRate:n(input.vatRate??20,0,100,'taux de TVA'),invoiceDay:Math.round(n(input.invoiceDay,1,31,'jour d’émission de la facture')),
  paymentDays:Math.round(n(input.paymentDays,0,365,'délai de paiement')),paymentMode:mode,covers:input.covers,
  start:String(input.start||''),end:String(input.end||''),defaultDays:input.defaultDays===undefined||input.defaultDays==='ouvres'?'ouvres':n(input.defaultDays,0,31,'jours par défaut'),
  vatFrequency:input.vatFrequency==='trimestriel'?'trimestriel':'mensuel',vatDay:Math.round(n(input.vatDay,1,31,'jour de versement de la TVA')),
  tags:[...new Set(tags.map(t=>t.trim()).filter(Boolean))],days:{}};
 if(!m.account)throw Error('Mission : compte manquant');
 if(!monthKey.test(m.start))throw Error('Mission : premier mois invalide');
 if(m.end&&(!monthKey.test(m.end)||m.end<m.start))throw Error('Mission : dernier mois invalide');
 if(input.days!==undefined&&(typeof input.days!=='object'||Array.isArray(input.days)))throw Error('Mission : jours invalides');
 for(const [k,v] of Object.entries(input.days||{})){if(!monthKey.test(k))throw Error('Mission : mois invalide '+k);m.days[k]=n(v,0,31,'jours de '+k)}
 return m;
}
// Date de paiement : « N jours » (net), « N jours fin de mois » (date + N, puis fin du mois atteint)
// ou « fin de mois + N jours » (fin du mois d'émission, puis + N jours).
function paymentDate(m,invoiceDate){
 if(m.paymentMode==='net')return addDays(invoiceDate,m.paymentDays);
 if(m.paymentMode==='fin_de_mois_puis')return addDays(endOfMonth(invoiceDate),m.paymentDays);
 return endOfMonth(addDays(invoiceDate,m.paymentDays));
}
// Jours ouvrés du mois : lundi à vendredi, moins les 11 jours fériés français
// (dont lundi de Pâques, Ascension et lundi de Pentecôte, calculés depuis Pâques).
function easter(year){const a=year%19,b=Math.floor(year/100),c=year%100,d=Math.floor(b/4),e=b%4,f=Math.floor((b+8)/25),g=Math.floor((b-f+1)/3),h=(19*a+b-d-g+15)%30,i=Math.floor(c/4),k=c%4,l=(32+2*e+2*i-h-k)%7,m=Math.floor((a+11*h+22*l)/451),month=Math.floor((h+l-7*m+114)/31),day=(h+l-7*m+114)%31+1;return dateStr(new Date(Date.UTC(year,month-1,day,12)))}
function frenchHolidays(year){const e=easter(year);return new Set([`${year}-01-01`,addDays(e,1),`${year}-05-01`,`${year}-05-08`,addDays(e,39),addDays(e,50),`${year}-07-14`,`${year}-08-15`,`${year}-11-01`,`${year}-11-11`,`${year}-12-25`])}
function workingDays(key){
 const [y,mo]=key.split('-').map(Number),holidays=frenchHolidays(y),last=new Date(Date.UTC(y,mo,0)).getUTCDate();let count=0;
 for(let d=1;d<=last;d++){const date=new Date(Date.UTC(y,mo-1,d,12)),wd=date.getUTCDay();if(wd!==0&&wd!==6&&!holidays.has(dateStr(date)))count++}
 return count;
}
function shiftMonth(key,k){const [y,mo]=key.split('-').map(Number),t=y*12+mo-1+k;return `${Math.floor(t/12)}-${String(t%12+1).padStart(2,'0')}`}
function dayOf(key,day){const [y,mo]=key.split('-').map(Number),last=new Date(Date.UTC(y,mo,0)).getUTCDate();return `${key}-${String(Math.min(day,last)).padStart(2,'0')}`}
function endOfMonth(iso){const d=asDate(iso);return dateStr(new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0,12)))}
function addDays(iso,k){const d=asDate(iso);d.setUTCDate(d.getUTCDate()+k);return dateStr(d)}
const cents=v=>Math.round(v*100)/100;
// Factures du premier mois travaillé jusqu'au dernier (ou jusqu'à limitMonth si la mission est ouverte).
function missionSchedule(model,limitMonth){
 const m=model.mission;if(!m)return [];
 const last=m.end||limitMonth;if(!last)return [];
 const out=[];
 for(let w=m.start,i=0;w<=last&&i<600;w=shiftMonth(w,1),i++){
  const days=Object.hasOwn(m.days,w)?m.days[w]:m.defaultDays==='ouvres'?workingDays(w):m.defaultDays;
  const invoiceDate=dayOf(m.covers==='previous'?shiftMonth(w,1):w,m.invoiceDay);
  const paid=paymentDate(m,invoiceDate);
  const ht=cents(m.tjm*days),vat=cents(ht*m.vatRate/100);
  out.push({month:w,days,invoiceDate,paymentDate:paid,ht,vat,ttc:cents(ht+vat)});
 }
 return out;
}
function vatDueDate(m,paymentDate){
 const key=paymentDate.slice(0,7);
 if(m.vatFrequency==='trimestriel'){const mo=Number(key.slice(5));return dayOf(shiftMonth(key,3-((mo-1)%3)),m.vatDay)}
 return dayOf(shiftMonth(key,1),m.vatDay);
}
// Une facture déjà encaissée (opération réelle du compte au même montant, à 1 € près, entre l'émission
// et un mois après l'échéance) n'est plus prévue : pas de double comptage après import du relevé.
function missionReceived(model,schedule){
 const m=model.mission,used=new Set(),received=new Map();
 const actual=(model.rows||[]).filter(r=>r.bank===m.account&&!r.forecast&&r.nature!=='planned'&&!isFloating(r));
 for(const inv of schedule){
  if(!inv.ttc)continue;
  // Chaque virement reçu ne solde qu'une facture, la plus ancienne qui lui correspond.
  const match=actual.filter(r=>!used.has(r.id)&&Math.abs(Number(r.amount)-inv.ttc)<=1&&r.date>=inv.invoiceDate&&r.date<=addDays(inv.paymentDate,31)).sort((a,b)=>a.date.localeCompare(b.date))[0];
  if(match){used.add(match.id);received.set(inv,match)}
 }
 return received;
}
// 0.32.0 : TVA. Montant positif sur l'opération : importé (row.vat) ou saisi (note.vat, prioritaire ; 0 = rien à récupérer).
function vatOf(model,row){
 const valid=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0,note=model.notes?.[row.id]?.vat;
 return valid(note)?note:valid(row.vat)?row.vat:null;
}
// Saisie : un montant (3,60) ou un taux (20 %) appliqué au TTC ; vide = valeur importée ou inconnue.
function parseVat(text,ttc){
 const raw=String(text??'').replace(/[\s€]/g,'').replace(',','.');if(!raw)return null;
 const rate=raw.endsWith('%'),n=Number(rate?raw.slice(0,-1):raw),total=Math.abs(Number(ttc));
 if(!Number.isFinite(n)||n<0||rate&&(n>100||raw==='%'))throw Error('TVA invalide : saisis un montant (3,60) ou un taux (20 %)');
 const value=cents(rate?total*n/(100+n):n);
 if(value>total)throw Error('La TVA ne peut pas dépasser le montant de l’opération');
 return value;
}
// Comptes de la société : ceux des réglages (mission, IK, forfait) et ceux qui partagent leur Entité ou celle du CCA.
function companyAccounts(model){
 const map=model.accountEntities||{},named=[model.mission?.account,model.meals?.companyAccount,model.ik?.companyAccount].filter(Boolean);
 const entities=new Set([model.cca?.company,...named.map(a=>map[a])].map(fold).filter(Boolean));
 return new Set([...named,...accountNames(model).filter(a=>entities.has(fold(map[a])))]);
}
function validateVat(input){
 if(input===undefined||input===null)return null;
 if(typeof input!=='object'||Array.isArray(input))throw Error('Réglage de la TVA invalide');
 const startDate=String(input.startDate||''),raw=String(input.startCredit??'').replace(/\s/g,'').replace(',','.'),startCredit=Number(raw||0);
 if(startDate&&!validDate(startDate))throw Error('Date de départ de la TVA invalide');
 if(!Number.isFinite(startCredit)||startCredit<0||startCredit>1e8)throw Error('Crédit de TVA de départ invalide');
 if(startCredit&&!startDate)throw Error('Date du crédit de TVA attendue');
 return startDate?{startDate,startCredit:cents(startCredit)}:null;
}
// Échanges avec l'associé, impôts et virements internes : jamais d'achat ni de vente soumis à TVA côté société.
const vatIgnored=['noteDeFrais','IK','forfait_repas','CCA_apport','CCA_remboursement','transfert_intercomptes','impots','urssaf','pret'];
// Seul calcul de la TVA, lu par le Pilotage et par la prévision, sur toutes les opérations quel que soit le compte affiché.
// Société : dépense = récupérable, recette = collectée, remboursement d'achat = récupérable en moins. Perso : ignoré, sauf
// dépense à se faire rembourser (noteDeFrais, payéPerso) ou CCA_apport. Factures de mission : calculées, comptées une fois.
// Une TVA récupérable supérieure à la collectée devient un crédit reporté, jamais un versement négatif.
function vatStatement(model,at,until,{missing=true}={}){
 const m=model.mission,end=until>at?until:at,from=model.vat?.startDate||'',frequency=m?.vatFrequency||'mensuel',company=companyAccounts(model);
 const periods=new Map(),absent=[],context=createReadContext(model);
 const period=date=>{const p=ikPeriod(date,frequency);if(!periods.has(p.key))periods.set(p.key,{period:p.key,start:p.start,end:p.end,collected:0,deductible:0});return periods.get(p.key)};
 const add=(date,key,value)=>{const p=period(date);p[key]=cents(p[key]+value)};
 const schedule=m?missionSchedule(model,end.slice(0,7)):[],receipts=m?missionReceived(model,schedule):new Map(),invoiced=new Set([...receipts.values()].map(r=>r.id));
 for(const inv of schedule){const paid=receipts.get(inv)?.date||inv.paymentDate;if(inv.vat&&paid>=from&&paid<=end)add(paid,'collected',inv.vat)}
 for(const r of model.rows||[]){
  if(isFloating(r)||r.forecast||r.date>end||r.date<from||!Number(r.amount)||invoiced.has(r.id)||currency(r)!=='EUR')continue;
  const vat=vatOf(model,r);if(vat===null&&!missing||vat===0)continue;
  const has=tagMatcher(model,r,context),out=Number(r.amount)<0,own=company.has(r.bank),refund=has('noteDeFrais')||has('payéPerso');
  if(own?vatIgnored.some(has):!out||!(refund||has('CCA_apport')))continue;
  if(vat===null){if(r.date<=at&&r.nature!=='planned'&&(own?out||has('facturation'):refund))absent.push({id:r.id,date:r.date,desc:r.desc||'',bank:r.bank,amount:Number(r.amount)});continue}
  if(out)add(r.date,'deductible',vat);else if(has('remboursement_achat'))add(r.date,'deductible',-vat);else add(r.date,'collected',vat);
 }
 let credit=model.vat?.startCredit||0;
 const list=[...periods.values()].sort((a,b)=>a.start.localeCompare(b.start)).map(p=>{
  const net=cents(p.collected-p.deductible),creditUsed=cents(Math.min(credit,Math.max(0,net))),payable=cents(Math.max(0,net-credit));
  credit=cents(Math.max(0,credit-net));
  return {...p,creditUsed,payable,credit,dueDate:m?vatDueDate(m,p.end):''};
 });
 return {frequency,company:[...company],startDate:from,startCredit:model.vat?.startCredit||0,periods:list,credit,missing:absent.sort((a,b)=>b.date.localeCompare(a.date))};
}
function missionEvents(model,start,end,scope){
 const m=model.mission;
 if(!m||!m.tjm||!scope.has(m.account)||!validDate(start)||!validDate(end))return [];
 const schedule=missionSchedule(model,end.slice(0,7)),events=[];
 const received=missionReceived(model,schedule);
 for(const inv of schedule){
  if(inv.ttc&&!received.has(inv)&&inv.paymentDate>start&&inv.paymentDate<=end)events.push({date:inv.paymentDate,amount:inv.ttc,desc:`${m.label} · facture ${inv.month} (${inv.days} j)`,account:m.account,mission:'facture',month:inv.month,tags:['facturation',...m.tags]});
 }
 for(const p of vatStatement(model,end,end,{missing:false}).periods)if(p.payable&&p.dueDate>start&&p.dueDate<=end)events.push({date:p.dueDate,amount:-p.payable,desc:`${m.label} · TVA ${p.deductible||p.creditUsed?'à verser':'collectée'}`,account:m.account,mission:'tva'});
 return events;
}
// Tout ce qui est prévu par un réglage (mission, IK, forfait repas), avec son origine et son identifiant d'audit.
function calculatedEvents(model,start,end,scope){
 const side=e=>e.amount>0?'perso':'societe';
 return [
  ...missionEvents(model,start,end,scope).map(event=>({event,origine:'mission',identifiant:`mission:${event.mission}:${event.month||event.date}`,tags:event.mission==='tva'?['impots']:event.tags})),
  ...allowanceEvents(model,start,end,scope).map(event=>event.ik?{event,origine:'ik',identifiant:`ik:${event.ik}:${side(event)}`,tags:event.tags}:{event,origine:'forfait_repas',identifiant:`forfait_repas:${event.meals}:${side(event)}`,tags:event.tags})
 ];
}
// 0.32.2 : la date bancaire est commune, mais chaque compte n'est connu que jusqu'à sa dernière opération réalisée
// ou son solde de référence. Les échéances tombées entre les deux ne sont ni dans le solde ni dans l'avenir.
function knownUntil(model,at){
 const known=new Map(),note=(bank,date)=>{if(validDate(date)&&date<=at&&date>(known.get(bank)||''))known.set(bank,date)};
 for(const [bank,ref] of Object.entries(model.references||{}))note(bank,ref?.date);
 for(const r of model.rows||[])if(!isFloating(r)&&!r.forecast&&r.nature!=='planned')note(r.bank,r.date);
 return known;
}
// Échéances d'un compte en retard : reportées au lendemain de la date bancaire, avec leur date prévue. Une échéance dont
// l'opération liée est déjà passée un peu en avance n'est pas reportée. S'arrête dès que le relevé du compte est importé.
function lateEvents(model,at,end,scope,amountOf=(id,rule)=>Number(rule.amount)){
 const day=addDays(at,1),out=[];if(end<day)return out;
 const known=knownUntil(model,at),linked=new Map();
 for(const r of model.rows||[]){const id=model.notes?.[r.id]?.ruleId;if(id&&!isFloating(r)&&r.nature!=='planned'){if(!linked.has(id))linked.set(id,[]);linked.get(id).push(r.date)}}
 const label=(desc,date)=>`${desc} (prévu le ${date.slice(8)}/${date.slice(5,7)})`;
 for(const bank of scope){
  const from=known.get(bank);if(!from||from>=at)continue;
  for(const [id,rule] of Object.entries(model.rules||{}))if(rule.account===bank)for(const date of ruleDates(rule,from,at)){
   const margin={quotidien:0,hebdomadaire:3}[rule.frequency]??10;
   if((linked.get(id)||[]).some(d=>d>=addDays(date,-margin)&&d<=addDays(date,margin)))continue;
   out.push({event:{date:day,dueDate:date,amount:amountOf(id,rule),desc:label(rule.desc||'',date),ruleId:rule.id,account:bank,...(currency(rule)!=='EUR'?{currency:currency(rule)}:{})},origine:'recurrence',identifiant:`rec:${id}:${date}`,recurrence:id,tags:[]});
  }
  for(const c of calculatedEvents(model,from,at,new Set([bank])))out.push({...c,event:{...c.event,date:day,dueDate:c.event.date,desc:label(c.event.desc,c.event.date)},recurrence:''});
 }
 return out;
}
// Comptes à signaler : échéances reportées, ou plus d'une semaine de retard (au-delà de deux mois, compte dormant).
function lateAccounts(model,at,account=''){
 if(!validDate(at))return [];
 const scope=new Set(account?[account]:includedAccountNames(model)),known=knownUntil(model,at),late=lateEvents(model,at,addDays(at,1),scope);
 return [...scope].filter(bank=>known.has(bank)).map(bank=>({account:bank,until:known.get(bank),events:late.filter(x=>x.event.account===bank).length}))
  .filter(x=>x.events||x.until<addDays(at,-7)&&x.until>=addDays(at,-62));
}
function recurrenceEvents(model,start,end,account=''){
 if(!validDate(start)||!validDate(end))throw Error('Dates de prévision invalides');
 const scope=new Set(account?[account]:includedAccountNames(model));
 const rows=model.rows.filter(r=>scope.has(r.bank)),events=[],averaged=averagedRuleAmounts(model,start);
 for(const [id,rule] of Object.entries(model.rules||{})){
  if(!scope.has(rule.account))continue;
  const value=averaged.get(id)??Number(rule.amount);
  for(const d of ruleDates(rule,start,end))events.push({date:d,amount:value,desc:rule.desc,ruleId:rule.id,account:rule.account,...(currency(rule)!=='EUR'?{currency:currency(rule)}:{})});
 }
 events.push(...calculatedEvents(model,start,end,scope).map(c=>c.event),...lateEvents(model,start,end,scope,(id,rule)=>averaged.get(id)??Number(rule.amount)).map(c=>c.event));
 for(const row of rows.filter(r=>!isFloating(r)&&r.date>start&&r.date<=end)){
  // Une opération datée et l’échéance calculée restent visibles toutes les deux.
  // Aucun rapprochement automatique : l’utilisateur décide.
  events.push({date:row.date,amount:Number(row.amount),desc:row.desc,account:row.bank,...(currency(row)!=='EUR'?{currency:currency(row)}:{})});
 }
 return events.sort((a,b)=>a.date.localeCompare(b.date));
}
function forecast(model,at,until,account='',overrides={}){
 // Overrides act on a copy only, leaving saved model untouched.
 const simulated={...model,rules:Object.fromEntries(Object.entries(model.rules||{}).map(([id,r])=>[id,{...r}]))};
 for(const [ruleId,fields] of Object.entries(overrides.rules||{})){if(!simulated.rules[ruleId])throw Error('Unknown rule '+ruleId);Object.assign(simulated.rules[ruleId],fields);if(Object.hasOwn(fields,'amount'))delete simulated.rules[ruleId].amountMode}
 const diagnostics=currencyDiagnostics(simulated,{account,at,until});
 const balance=diagnostics.length?null:totalBalance(simulated,at,account),events=recurrenceEvents(simulated,at,until,account);
 let running=balance;const timeline=events.map(e=>({...e,balance:running===null?null:(running=Math.round((running+e.amount)*100)/100)}));
 return {account:account||'all',at,until,opening:balance,closing:running,minimum:running===null?null:timeline.reduce((lowest,event)=>Math.min(lowest,event.balance),balance),events:timeline,...(diagnostics.length?{diagnostics}:{})};
}
// 0.26.1 : une trésorerie par Entité de compte (model.accountEntities). Elle suit l'argent réel :
// chaque compte appartient à un seul groupe, quel que soit le tag Entité de ses opérations.
// Les comptes sans Entité forment le groupe '' (affiché « Sans entité ») dès qu'un compte en a une.
function treasuries(model,at,until){
 const map=model.accountEntities;
 if(!map||typeof map!=='object'||!Object.keys(map).length)return [];
 const categories=tagCategories(model).filter(c=>c.source!=='type'),cash=cashAccountNames(model),groups=new Map();
 const canonical=tag=>{const wanted=fold(tag||'');if(!wanted)return '';for(const c of categories){const found=(c.tags||[]).find(t=>fold(t)===wanted);if(found)return found}return ''};
 for(const bank of cash){const key=Object.hasOwn(map,bank)?canonical(map[bank]):'';if(!groups.has(key))groups.set(key,[]);groups.get(key).push(bank)}
 if(!groups.size||(groups.size===1&&groups.has('')))return [];
 const order=categories.flatMap(c=>c.tags||[]).map(fold),rank=key=>key===''?Infinity:order.indexOf(fold(key));
 return [...groups.entries()].sort((a,b)=>rank(a[0])-rank(b[0])).map(([entity,accounts])=>{
  const scoped={...model,excludedAccounts:cash.filter(bank=>!accounts.includes(bank))};
  const f=forecast(scoped,at,until,'');
  const minimumDate=f.minimum===null?null:f.minimum===f.opening?at:f.events.find(e=>e.balance===f.minimum)?.date||at;
  return {entity,accounts:[...accounts],opening:f.opening,closing:f.closing,minimum:f.minimum,minimumDate,events:f.events,...(f.diagnostics?{diagnostics:f.diagnostics}:{})};
 });
}
// 0.27.0 : indemnités kilométriques (Outils). Barème fiscal des voitures pré-rempli, modifiable :
// jusqu'à 5 000 km : d × a1 ; de 5 001 à 20 000 km : d × a2 + b2 ; au-delà : d × a3 (d = km de l'année).
// Valeurs du dernier barème connu (inchangé depuis 2023), à vérifier chaque année. Véhicule électrique : + 20 %.
// Aucun trajet, compte ni rythme par défaut. Chaque période vaut f(km cumulés en fin de période) − f(km cumulés avant),
// dans l'année civile : la somme des périodes égale l'IK annuelle.
const ikScales=Object.freeze({'3':{a1:0.529,a2:0.316,b2:1065,a3:0.37},'4':{a1:0.606,a2:0.34,b2:1330,a3:0.407},'5':{a1:0.636,a2:0.357,b2:1395,a3:0.427},'6':{a1:0.665,a2:0.374,b2:1457,a3:0.447},'7':{a1:0.697,a2:0.394,b2:1515,a3:0.47}});
const ikFrequencies=['mensuel','trimestriel','annuel'];
function validateIk(input){
 if(input===undefined||input===null)return null;
 if(typeof input!=='object'||Array.isArray(input))throw Error('Réglage des IK invalide');
 const num=(v,min,max,label)=>{const x=Number(String(v??'').replace(',','.'));if(String(v??'').trim()===''||!Number.isFinite(x)||x<min||x>max)throw Error(label+' invalide');return x};
 const cv=String(input.cv||'');if(!Object.hasOwn(ikScales,cv))throw Error('Puissance fiscale à choisir');
 if(!ikFrequencies.includes(input.frequency))throw Error('Rythme de remboursement à choisir');
 const personalAccount=typeof input.personalAccount==='string'?input.personalAccount.trim():'';
 if(!personalAccount)throw Error('Compte perso qui reçoit le remboursement attendu');
 const companyAccount=typeof input.companyAccount==='string'?input.companyAccount.trim():'';
 if(companyAccount&&companyAccount===personalAccount)throw Error('Le compte de la société doit différer du compte perso');
 const s=input.scale||ikScales[cv];
 const scale={a1:num(s.a1,0,10,'Coefficient jusqu’à 5 000 km'),a2:num(s.a2,0,10,'Coefficient de 5 001 à 20 000 km'),b2:num(s.b2,0,100000,'Montant fixe de 5 001 à 20 000 km'),a3:num(s.a3,0,10,'Coefficient au-delà de 20 000 km')};
 const ids=new Set(),id=(v,prefix,i)=>{const x=typeof v==='string'&&v.trim()?v.trim():prefix+i;if(ids.has(x))throw Error('Identifiant en double : '+x);ids.add(x);return x};
 const trips=(input.trips||[]).map((t,i)=>{const label=String(t?.label||'').trim();if(!label)throw Error('Trajet sans libellé');return {id:id(t.id,'t',i),label,km:Math.round(num(t.km,0.1,5000,'Distance du trajet « '+label+' »')*10)/10}});
 const journeys=(input.journeys||[]).map((j,i)=>{
  if(!validDate(j?.date))throw Error('Date de déplacement invalide');
  const label=String(j.label||'').trim()||'Déplacement';
  return {id:id(j.id,'j',i),date:j.date,label,km:Math.round(num(j.km,0.1,5000,'Distance du déplacement du '+j.date)*10)/10,roundTrip:j.roundTrip!==false,count:Math.round(num(j.count??1,1,100,'Nombre de fois'))};
 }).sort((a,b)=>a.date.localeCompare(b.date)||a.id.localeCompare(b.id));
 return {cv,electric:input.electric===true,scale,frequency:input.frequency,delay:Math.round(num(input.delay??0,0,365,'Délai de remboursement')),personalAccount,companyAccount,trips,journeys};
}
function ikAmount(scale,km){return cents(km<=5000?km*scale.a1:km<=20000?km*scale.a2+scale.b2:km*scale.a3)}
const journeyKm=j=>Math.round(j.km*(j.roundTrip?2:1)*j.count*10)/10;
function ikPeriod(date,frequency){
 const y=date.slice(0,4),m=Number(date.slice(5,7));
 if(frequency==='annuel')return {key:y,start:y+'-01-01',end:y+'-12-31'};
 const first=frequency==='trimestriel'?Math.floor((m-1)/3)*3+1:m,last=frequency==='trimestriel'?first+2:m,mm=n=>String(n).padStart(2,'0');
 const endDay=new Date(Date.UTC(Number(y),last,0)).getUTCDate();
 return {key:frequency==='trimestriel'?`${y}-T${(first+2)/3}`:`${y}-${mm(m)}`,start:`${y}-${mm(first)}-01`,end:`${y}-${mm(last)}-${mm(endDay)}`};
}
function ikSchedule(model){
 const ik=model.ik;if(!ik)return [];
 const periods=new Map();
 for(const j of ik.journeys){const p=ikPeriod(j.date,ik.frequency);if(!periods.has(p.key))periods.set(p.key,{...p,km:0,journeys:0});const item=periods.get(p.key);item.km=Math.round((item.km+journeyKm(j))*10)/10;item.journeys++}
 const out=[],cumul=new Map(),factor=ik.electric?1.2:1;
 for(const p of [...periods.values()].sort((a,b)=>a.start.localeCompare(b.start))){
  const year=p.start.slice(0,4),before=cumul.get(year)||0,after=Math.round((before+p.km)*10)/10;cumul.set(year,after);
  out.push({period:p.key,start:p.start,end:p.end,km:p.km,journeys:p.journeys,yearKm:after,amount:cents((ikAmount(ik.scale,after)-ikAmount(ik.scale,before))*factor),paymentDate:addDays(p.end,ik.delay)});
 }
 return out;
}
// 0.28.0 : forfait repas de grand déplacement. Montant par jour (daté), jours pris dans la mission et corrigeables
// mois par mois, tags qui désignent un repas. Aucun montant ni compte par défaut. Sans compte perso : comparaison
// seule ; avec : remboursement prévu chaque mois, et forfait dû dans le CCA, comme les IK.
function validateMeals(input){
 if(input===undefined||input===null)return null;
 if(typeof input!=='object'||Array.isArray(input))throw Error('Réglage du forfait repas invalide');
 const num=(v,min,max,label)=>{const t=String(v??'').replace(/\s/g,'').replace(',','.'),x=Number(t);if(t===''||!Number.isFinite(x)||x<min||x>max)throw Error(label+' invalide');return x};
 const rates=(Array.isArray(input.rates)?input.rates:[]).map(r=>{
  if(!monthKey.test(r?.from||''))throw Error('Premier mois du forfait invalide');
  return {from:r.from,amount:cents(num(r.amount,0.01,1000,'Montant du forfait par jour'))};
 }).sort((a,b)=>a.from.localeCompare(b.from));
 if(!rates.length)throw Error('Montant du forfait par jour à renseigner');
 if(new Set(rates.map(r=>r.from)).size!==rates.length)throw Error('Deux montants du forfait pour le même mois');
 const tags=uniqueTags((Array.isArray(input.tags)?input.tags:[]).map(t=>String(t).trim()).filter(Boolean));
 if(!tags.length)throw Error('Au moins un tag de repas à choisir');
 const personalAccount=String(input.personalAccount||'').trim(),companyAccount=String(input.companyAccount||'').trim();
 if(companyAccount&&companyAccount===personalAccount)throw Error('Le compte de la société doit différer du compte perso');
 const days={};
 if(input.days!==undefined&&(input.days===null||typeof input.days!=='object'||Array.isArray(input.days)))throw Error('Jours de déplacement invalides');
 for(const [month,v] of Object.entries(input.days||{})){if(!monthKey.test(month))throw Error('Mois invalide : '+month);days[month]=num(v,0,31,'Jours de déplacement')}
 return {rates,tags,personalAccount,companyAccount,delay:Math.round(num(input.delay??0,0,365,'Délai de remboursement')),days};
}
// Un mois = les jours de la mission (mois travaillé), sauf correction ; rien avant le premier montant.
function mealSchedule(model,limitMonth){
 const meals=model.meals;if(!meals)return [];
 const mission=new Map(missionSchedule(model,limitMonth).map(m=>[m.month,m.days]));
 return [...new Set([...mission.keys(),...Object.keys(meals.days)])].filter(m=>m>=meals.rates[0].from&&(!limitMonth||m<=limitMonth)).sort().map(month=>{
  const custom=Object.hasOwn(meals.days,month),days=custom?meals.days[month]:mission.get(month),rate=meals.rates.filter(r=>r.from<=month).at(-1).amount,end=endOfMonth(month+'-01');
  return {period:month,start:month+'-01',end,days,custom,rate,amount:cents(days*rate),paymentDate:addDays(end,meals.delay)};
 });
}
// Indemnités dues par la société : IK et forfait repas, traitées de la même façon.
function allowances(model,limitMonth){
 const ik=model.ik,meals=model.meals,out=[];
 if(ik)for(const p of ikSchedule(model))out.push({...p,kind:'ik',tag:'IK',desc:`IK ${p.period} (${decimal(p.km)} km)`,personalAccount:ik.personalAccount,companyAccount:ik.companyAccount});
 if(meals?.personalAccount)for(const p of mealSchedule(model,limitMonth))out.push({...p,kind:'meals',tag:'forfait_repas',desc:`Forfait repas ${p.period} (${decimal(p.days)} j)`,personalAccount:meals.personalAccount,companyAccount:meals.companyAccount});
 return out.filter(p=>p.amount);
}
// Un virement reçu sur le compte perso (même montant à 1 € près, entre la fin de période et 60 jours après la date prévue)
// solde une période : elle n'est plus prévue. Chaque virement ne solde qu'une période, IK et forfait confondus ;
// un virement tagué pour l'un ne solde jamais l'autre.
function allowancesReceived(model,list){
 const used=new Set(),paid=new Set(),accounts=new Set(list.map(p=>p.personalAccount));
 const actual=(model.rows||[]).filter(r=>accounts.has(r.bank)&&!r.forecast&&r.nature!=='planned'&&!isFloating(r)&&Number(r.amount)>0).sort((a,b)=>a.date.localeCompare(b.date));
 const other={ik:'forfait_repas',meals:'ik'},context=createReadContext(model);
 for(const p of list){
  const match=actual.find(r=>r.bank===p.personalAccount&&!used.has(r.id)&&Math.abs(Number(r.amount)-p.amount)<=1&&r.date>=p.end&&r.date<=addDays(p.paymentDate,60)&&!tagsFor(model,r,context).some(t=>fold(t)===other[p.kind]));
  if(match){used.add(match.id);paid.add(p)}
 }
 return paid;
}
function allowanceEvents(model,start,end,scope){
 if(!model.ik&&!model.meals||!validDate(start)||!validDate(end))return [];
 const list=allowances(model,end.slice(0,7)),paid=allowancesReceived(model,list),events=[];
 for(const p of list){
  if(paid.has(p)||p.paymentDate<=start||p.paymentDate>end)continue;
  const event={date:p.paymentDate,desc:p.desc,[p.kind]:p.period,tags:[p.tag]};
  if(scope.has(p.personalAccount))events.push({...event,amount:p.amount,account:p.personalAccount});
  if(p.companyAccount&&scope.has(p.companyAccount))events.push({...event,amount:-p.amount,account:p.companyAccount});
 }
 return events;
}
const ikEvents=(model,start,end,scope)=>allowanceEvents(model,start,end,scope).filter(e=>e.ik);
// Forfait comparé aux repas payés, mois par mois. Repas = opérations réalisées des comptes hors société portant un des
// tags choisis, chacune comptée une fois, avoirs déduits. Les repas à se faire rembourser (noteDeFrais, payéPerso) sont à part.
// Mois à venir : estimés à la moyenne des 3 derniers mois complets.
function mealComparison(model,at,until){
 const meals=model.meals;if(!meals||!validDate(at))return null;
 const end=validDate(until)&&until>at?until:at,company=companyAccounts(model),isCompany=bank=>company.has(bank);
 const context=createReadContext(model),months=new Map();let first='';
 for(const r of model.rows||[]){
  if(isFloating(r)||r.nature==='planned'||r.forecast||r.date>at||isCompany(r.bank)||currency(r)!=='EUR')continue;
  if(!first||r.date<first)first=r.date;
  const has=tagMatcher(model,r,context);
  if(!meals.tags.some(has)||has('forfait_repas'))continue;
  const key=r.date.slice(0,7),v=months.get(key)||{cost:0,reimbursable:0};
  v[has('noteDeFrais')||has('payéPerso')?'reimbursable':'cost']-=Number(r.amount);months.set(key,v);
 }
 // Référence : 3 derniers mois entièrement couverts par les relevés.
 const complete=[];
 for(let k=at===endOfMonth(at)?at.slice(0,7):shiftMonth(at.slice(0,7),-1);first&&complete.length<3&&k+'-01'>=first;k=shiftMonth(k,-1))complete.push(k);
 const average=complete.length?cents(complete.reduce((s,k)=>s+(months.get(k)?.cost||0),0)/complete.length):null;
 const list=mealSchedule(model,end.slice(0,7)).map(p=>{
  const state=p.end<=at?'reel':p.start<=at?'en_cours':'estime',v=months.get(p.period)||{cost:0,reimbursable:0};
  const cost=state==='estime'?average:cents(v.cost);
  return {...p,state,cost,reimbursable:cents(v.reimbursable),gap:cost===null?null:cents(p.amount-cost)};
 });
 const total=state=>{const l=list.filter(p=>p.state===state),sum=k=>cents(l.reduce((s,p)=>s+(p[k]||0),0));return {months:l.length,days:sum('days'),amount:sum('amount'),cost:l.some(p=>p.cost===null)?null:sum('cost'),gap:l.some(p=>p.gap===null)?null:sum('gap')}};
 return {months:list,average,averageMonths:complete.length,done:total('reel'),upcoming:total('estime')};
}
const decimal=v=>String(v).replace('.',',');
// 0.26.4 : compte courant d'associé (CCA) — ce que la société doit à l'associé. Calculé depuis les comptes
// qui n'appartiennent pas à l'Entité société (model.cca.company), pour ne pas compter deux fois un virement.
// Deux sous-totaux : Apports (solde de départ + CCA_apport − CCA_remboursement) et Notes de frais
// (dépenses noteDeFrais/payéPerso − virements reçus noteDeFrais). Chaque remboursement solde les frais les plus
// anciens d'abord ; un excédent signale un remboursement en trop. Aucune valeur par défaut.
function validateCca(input){
 if(input===undefined||input===null)return null;
 if(typeof input!=='object'||Array.isArray(input))throw Error('Réglage du CCA invalide');
 const company=typeof input.company==='string'?input.company.trim():'';
 if(!company)throw Error('Entité société attendue');
 const raw=input.startAmount,hasAmount=raw!==undefined&&raw!==null&&String(raw).trim()!=='';
 const startAmount=hasAmount?Number(String(raw).replace(/\s/g,'').replace(',','.')):null;
 if(hasAmount&&(!Number.isFinite(startAmount)||startAmount<0||startAmount>100000000))throw Error('Solde de départ du CCA invalide');
 const startDate=typeof input.startDate==='string'?input.startDate.trim():'';
 if(startDate&&!validDate(startDate))throw Error('Date du solde de départ invalide');
 if(hasAmount&&!startDate)throw Error('Date du solde de départ attendue');
 return {company,startAmount:hasAmount?Math.round(startAmount*100)/100:null,startDate};
}
const ccaKind=(has,value,meals)=>value<0&&has('CCA_apport')?'apport':value>0&&has('CCA_remboursement')?'apportRepaid':value<0&&(has('noteDeFrais')||has('payéPerso'))?'frais':value>0&&(has('noteDeFrais')||has('IK')||meals&&has('forfait_repas'))?'fraisRepaid':'';
function ccaStatement(model,at,until){
 const settings=model.cca;if(!settings||!validDate(at))return null;
 const map=model.accountEntities||{},company=fold(settings.company);
 const companyAccounts=accountNames(model).filter(bank=>fold(map[bank]||'')===company);
 const context=createReadContext(model),from=settings.startDate||'';
 const end=validDate(until)&&until>at?until:at;
 const round=v=>Math.round(v*100)/100;
 const rows=(model.rows||[]).filter(r=>!isFloating(r)&&validDate(r.date)&&r.date>from&&r.date<=end&&!companyAccounts.includes(r.bank)&&Number(r.amount))
  .sort((a,b)=>a.date.localeCompare(b.date)||String(a.id).localeCompare(String(b.id)));
 const apports={start:settings.startAmount||0,added:0,repaid:0},items=[],refunds=[],planned={apports:0,frais:0};
 for(const row of rows){
  const value=Number(row.amount),kind=ccaKind(tagMatcher(model,row,context),value,!!model.meals?.personalAccount);
  if(!kind)continue;
  // Prévu (saisie prévue ou date après la date bancaire) : compte seulement dans le solde de fin de période.
  if(row.nature==='planned'||row.date>at){planned[kind.startsWith('apport')?'apports':'frais']-=value;continue}
  if(kind==='apport')apports.added-=value;
  else if(kind==='apportRepaid')apports.repaid+=value;
  else (kind==='frais'?items:refunds).push({id:row.id,date:row.date,desc:row.desc||'',bank:row.bank,amount:round(Math.abs(value)),...(kind==='frais'?{paid:0,paidDate:'',vat:vatOf(model,row)}:{})});
 }
 // Les IK et le forfait repas dus comptent comme des notes de frais, à la fin de chaque période ; les virements
 // reçus tagués IK ou forfait_repas les soldent. Une période future compte dans le solde de fin de période, son remboursement prévu aussi.
 if(model.ik||model.meals?.personalAccount){
  const list=allowances(model,end.slice(0,7)),paid=allowancesReceived(model,list);
  for(const p of list){
   if(p.end<=from||p.end>end)continue;
   if(p.end<=at)items.push({id:p.kind+':'+p.period,date:p.end,desc:p.desc,bank:p.personalAccount,amount:p.amount,paid:0,paidDate:'',[p.kind]:true});
   else planned.frais+=p.amount;
   if(!paid.has(p)&&p.paymentDate>at&&p.paymentDate<=end)planned.frais-=p.amount;
  }
  items.sort((x,y)=>x.date.localeCompare(y.date)||String(x.id).localeCompare(String(y.id)));
 }
 let overpaid=0;
 for(const refund of refunds){
  let left=refund.amount;
  for(const item of items){if(left<0.005)break;const due=round(item.amount-item.paid);if(due<0.005)continue;const part=Math.min(due,left);item.paid=round(item.paid+part);item.paidDate=refund.date;left=round(left-part)}
  overpaid=round(overpaid+Math.max(0,left));
 }
 for(const item of items){item.remaining=round(item.amount-item.paid);item.state=item.remaining<0.005?'remboursee':item.paid>0?'partielle':'a_rembourser'}
 const spent=round(items.reduce((s,i)=>s+i.amount,0)),repaid=round(refunds.reduce((s,r)=>s+r.amount,0));
 const apportBalance=round(apports.start+apports.added-apports.repaid),fraisBalance=round(spent-repaid),total=round(apportBalance+fraisBalance);
 return {company:settings.company,companyAccounts,startDate:from,at,until:end,
  apports:{start:round(apports.start),added:round(apports.added),repaid:round(apports.repaid),balance:apportBalance},
  frais:{items,refunds,spent,repaid,balance:fraisBalance,overpaid},
  total,planned:{apports:round(planned.apports),frais:round(planned.frais)},projected:round(total+planned.apports+planned.frais)};
}
// 0.29.0 : scénarios (fin de mission, congés, récurrences arrêtées). Un scénario est une hypothèse : il produit une
// copie du budget, comparée au budget actuel, et ne modifie jamais les données ni les prévisions affichées ailleurs.
function validateScenarios(input){
 if(input===undefined||input===null)return [];
 if(!Array.isArray(input))throw Error('Scénarios invalides');
 const ids=new Set();
 return input.map((x,i)=>{
  if(!x||typeof x!=='object'||Array.isArray(x))throw Error('Scénario invalide');
  const name=String(x.name||'').trim();if(!name)throw Error('Nom du scénario attendu');
  const id=typeof x.id==='string'&&x.id?x.id:'s'+i;if(ids.has(id))throw Error('Scénario en double');ids.add(id);
  const missionEnd=String(x.missionEnd||'');if(missionEnd&&!monthKey.test(missionEnd))throw Error('Fin de mission invalide');
  const leave={};
  for(const [month,v] of Object.entries(x.leave||{})){const n=Number(v);if(!monthKey.test(month))throw Error('Mois de congés invalide');if(!Number.isFinite(n)||n<=0||n>31)throw Error('Jours de congés invalides');leave[month]=n}
  const stopRules=[...new Set((Array.isArray(x.stopRules)?x.stopRules:[]).map(String))];
  if(!missionEnd&&!Object.keys(leave).length)throw Error('Fin de mission ou congés à renseigner');
  if(stopRules.length&&!missionEnd)throw Error('Fin de mission attendue pour arrêter des récurrences');
  return {id,name,missionEnd,leave,stopRules};
 });
}
function applyScenario(model,scenario,at){
 const out={...model},m=model.mission;let end=scenario.missionEnd;
 // Un mois déjà facturé à la date bancaire est acquis : ni la fin de mission ni les congés ne le modifient.
 const horizon=[end,m?.end,...Object.keys(scenario.leave),at.slice(0,7)].filter(Boolean).sort().at(-1);
 const invoiced=m?missionSchedule({mission:{...m,end:m.end||horizon}},horizon).filter(i=>i.invoiceDate<=at).at(-1)?.month||'':'';
 if(end&&invoiced>end)end=invoiced;
 if(m){
  const mission={...m,days:{...m.days},...(end?{end}:{})};
  if(end&&end<m.start)delete out.mission;
  else{
   for(const i of missionSchedule({mission},horizon))if(i.month>invoiced&&scenario.leave[i.month])mission.days[i.month]=Math.max(0,i.days-scenario.leave[i.month]);
   out.mission=mission;
  }
 }
 // Jours de déplacement corrigés à la main : ils suivent la fin de mission et les congés.
 if(model.meals){
  const days={};
  for(const [month,n] of Object.entries(model.meals.days))if(month<=at.slice(0,7)||!end||month<=end)days[month]=month>invoiced&&month>at.slice(0,7)?Math.max(0,n-(scenario.leave[month]||0)):n;
  out.meals={...model.meals,days};
 }
 if(end&&scenario.stopRules.length){
  const last=endOfMonth(end+'-01');
  out.rules=Object.fromEntries(Object.entries(model.rules||{}).map(([id,r])=>[id,scenario.stopRules.includes(id)&&(!r.end||r.end>last)?{...r,end:last}:r]));
 }
 return out;
}
function compareScenario(model,scenario,at,until){
 const groups=x=>{const list=treasuries(x,at,until);if(list.length)return list;const f=forecast(x,at,until);return [{entity:'',all:true,...f,minimumDate:f.minimum===null?null:f.minimum===f.opening?at:f.events.find(e=>e.balance===f.minimum)?.date||at}]};
 const pick=g=>({closing:g.closing,minimum:g.minimum,minimumDate:g.minimumDate}),other=applyScenario(model,scenario,at),after=groups(other);
 const cca=x=>ccaStatement(x,at,until)?.projected??null;
 return {at,until,treasuries:groups(model).map((g,i)=>({entity:g.entity,all:!!g.all,before:pick(g),after:pick(after[i]),gap:g.closing===null||after[i].closing===null?null:cents(after[i].closing-g.closing)})),cca:model.cca?{before:cca(model),after:cca(other)}:null};
}
// CSV d'audit deterministe : les ecritures bancaires sont conservees, jamais dedupliquees.
const AUDIT_HEADERS=['date','compte','libelle','montant','devise','origine','identifiant','recurrence_id'];
function auditOperations(model,{scope='all',at,until,account='',overrides={}}={}){
 if(!['actual','all'].includes(scope))throw Error('Scope attendu : actual ou all');
 if(!validDate(until))throw Error('Date --until invalide');
 if(scope==='all'&&!validDate(at))throw Error('Date --at invalide');
 const saved=(model.rows||[]).filter(r=>!isFloating(r)&&(!account||r.bank===account)&&r.date<=until);
 const records=[];
 for(const row of saved){
  if(scope==='actual'&&row.nature==='planned')continue;
  const note=model.notes?.[row.id]||{};
  records.push({date:row.date,compte:row.bank||row.account||'',libelle:row.desc||'',montant:Number(row.amount),devise:row.currency||'EUR',origine:row.nature==='planned'?'manuel_prevu':row.nature==='manual'?'manuel':'reel',identifiant:String(row.id||''),recurrence_id:note.ruleId||''});
 }
 if(scope==='all'){
  const rules=Object.fromEntries(Object.entries(model.rules||{}).map(([id,r])=>[id,{...r}]));
  for(const [id,value] of averagedRuleAmounts(model,at))rules[id].amount=value;
  for(const [id,fields] of Object.entries(overrides.rules||{})){
   if(!rules[id])throw Error('Unknown rule '+id);
   Object.assign(rules[id],fields);
  }
  const banks=new Set(cashAccountNames(model));
  for(const [id,rule] of Object.entries(rules)){
   if(account&&rule.account!==account)continue;
   if(!banks.has(rule.account))continue;
   for(const date of ruleDates(rule,at,until)){
    records.push({date,compte:rule.account,libelle:rule.desc||'',montant:Number(rule.amount),devise:currency(rule),origine:'recurrence',identifiant:`rec:${id}:${date}`,recurrence_id:id});
   }
  }
  const scope=new Set(account?[account]:cashAccountNames(model));
  for(const {event,origine,identifiant,recurrence=''} of [...calculatedEvents(model,at,until,scope),...lateEvents({...model,rules},at,until,scope)]){
   records.push({date:event.date,compte:event.account,libelle:event.desc,montant:event.amount,devise:currency(event),origine,identifiant,recurrence_id:recurrence});
  }
 }
 records.sort((a,b)=>a.date.localeCompare(b.date)||a.compte.localeCompare(b.compte)||a.identifiant.localeCompare(b.identifiant)||a.origine.localeCompare(b.origine));
 return records;
}
// Vue en lecture seule, construite depuis le même audit déterministe que le CLI.
// Une échéance récurrente est calculée à la volée, jamais ajoutée au modèle.
function recurrencePreview(model,at,until,account='',context=createReadContext(model)){
 if(!validDate(at)||!validDate(until)||until<at)return [];
 const tagsByRule=new Map();
 for(const row of model.rows||[]){
  const id=model.notes?.[row.id]?.ruleId;
  if(!id)continue;
  const tags=tagsFor(model,row,context);
  if(!tagsByRule.has(id)||row.date>(tagsByRule.get(id).date||''))tagsByRule.set(id,{date:row.date,tags});
 }
 const scope=new Set(account?[account]:cashAccountNames(model));
 const calculated=new Map([...calculatedEvents(model,at,until,scope),...lateEvents(model,at,until,scope).filter(c=>c.origine!=='recurrence')].map(c=>[c.identifiant,c.tags]));
 return auditOperations(model,{scope:'all',at,until,account})
  .filter(row=>row.origine==='recurrence'||calculated.has(row.identifiant))
  .map(row=>({id:row.identifiant,bank:row.compte,account:row.compte,
   date:row.date,amount:row.montant,desc:row.libelle,ruleId:row.recurrence_id,...(row.devise!=='EUR'?{currency:row.devise}:{}),
   tags:calculated.has(row.identifiant)?uniqueTags(calculated.get(row.identifiant)):tagsByRule.get(row.recurrence_id)?.tags||[],forecast:true}))
  .map(row=>({...row,tags:uniqueTags([...row.tags,...automaticTagsFor(model,row,context)])}));
}
// 0.30.0 : estimation avant le premier relevé d'un compte, pour l'analyse seulement (ni soldes, ni audit, ni courbe).
// Une récurrence n'est prolongée vers le passé que si elle existait déjà au début des relevés : une opération liée
// dans la première période importée. Montant : celui de cette première opération.
function pastPreview(model,from,account=''){
 if(!validDate(from))return [];
 const scope=new Set(account?[account]:includedAccountNames(model)),first=new Map(),linked=new Map(),context=createReadContext(model);
 for(const r of model.rows||[]){
  if(isFloating(r)||r.manual||r.forecast||r.nature==='planned'||!scope.has(r.bank))continue;
  if(!first.has(r.bank)||r.date<first.get(r.bank))first.set(r.bank,r.date);
  const id=model.notes?.[r.id]?.ruleId;if(id&&(!linked.has(id)||r.date<linked.get(id).date))linked.set(id,r);
 }
 const out=[];
 for(const [id,rule] of Object.entries(model.rules||{})){
  const row=linked.get(id),start=first.get(rule.account),frequency=rule.frequency||'mensuel';
  if(!row||!start||row.bank!==rule.account||row.date>shiftDate(start,frequency,1))continue;
  const tags=tagsFor(model,row,context);
  for(let k=1;k<5000;k++){const date=shiftDate(row.date,frequency,-k);if(date<from)break;if(date<start)out.push({id:`past:${id}:${date}`,bank:rule.account,account:rule.account,date,amount:Number(row.amount),desc:rule.desc,ruleId:id,tags,forecast:true,past:true,...(currency(row)!=='EUR'?{currency:currency(row)}:{})})}
 }
 return out.sort((a,b)=>a.date.localeCompare(b.date));
}
function auditCsv(records){
 const quote=v=>{const text=String(v??'');return /[;"\r\n]/.test(text)?'"'+text.replace(/"/g,'""')+'"':text};
 const amount=n=>{if(!Number.isFinite(n))throw Error('Montant invalide dans export');return n.toFixed(2).replace('.',',')};
 const lines=[AUDIT_HEADERS.join(';')];
 for(const r of records)lines.push(AUDIT_HEADERS.map(h=>quote(h==='montant'?amount(r.montant):r[h])).join(';'));
 return lines.join('\n')+'\n';
}
function check(model){const errors=[],warnings=[];
 for(const [bank,ref] of Object.entries(model.references||{}))if(!validDate(ref.date)||!Number.isFinite(Number(ref.balance)))errors.push('Invalid reference for '+bank);
 for(const r of model.rows||[]){
  if(!Number.isFinite(Number(r.amount))||r.amount===null||r.amount==='')errors.push('Invalid amount '+(r.id||r.desc));
  if(isFloating(r)){if(!r.manual||r.nature==='actual')errors.push('Invalid floating transaction '+(r.id||r.desc));}
  else if(!validDate(r.date))errors.push('Invalid date '+(r.id||r.desc));
 }
 for(const [id,rule] of Object.entries(model.rules||{})){if(!validDate(rule.anchor||rule.start)||rule.end&&!validDate(rule.end)||!Number.isFinite(Number(rule.amount)))errors.push('Invalid rule '+id);if(rule.end&&rule.end<(rule.anchor||rule.start))warnings.push('End before anchor: '+id);}
 warnings.push(...currencyDiagnostics(model));
 for(const bank of cashAccountNames(model))if(!model.references?.[bank])warnings.push('Missing reference: '+bank);
 const ids=new Set((model.rows||[]).map(r=>r.id));
 const pending=pendingBankMatches(model),waiting=new Set(pending.flatMap(p=>[p.id,...p.candidates.map(c=>c.id)]));
 if(pending.length)warnings.push(pending.length+' rapprochement(s) en attente dans l’éditeur ; les lignes importées restent comptées');
 const orphanCount=Object.keys(model.notes||{}).filter(id=>!ids.has(id)&&!waiting.has(id)).length;
 if(orphanCount)warnings.push(orphanCount+' annotation(s) sans opération chargée : conservées, rattachement possible dans l’éditeur');
 return {ok:errors.length===0,errors,warnings};
}
return {version:'0.32.2',ikScales,validateIk,ikAmount,ikSchedule,ikEvents,validateMeals,mealSchedule,mealComparison,lateAccounts,vatOf,parseVat,validateVat,vatStatement,pastPreview,validateScenarios,applyScenario,compareScenario,validateCca,ccaStatement,workingDays,validateMission,missionSchedule,missionEvents,treasuries,accountEntityFor,validateAccountEntities,averagedRuleAmounts,ruleAmount,validDate,addMonths,createReadContext,currencyDiagnostics,compileSearch,readCsv,mergeAnnotations,reimportBankRows,mergeBankRows,resolveImportReview,restoreIgnored,reassignAnnotation,pendingBankMatches,resolveBankMatch,safeBankMatchChoice,resolveSafeBankMatches,tagCategories,tagsByCategory,organizedTags,expenseBreakdown,expenseCategoryTotals,validateTagCategories,validateLabelAssociations,automaticTagsFor,manualTagsFor,labelAssociationPreview,knownTags,isFloating,accountNames,cashAccountNames,includedAccountNames,excludedAccountNames,tagsFor,rowHasTag,tagMatcher,matchesTagStates,operationMatchesFilter,hasOperationFilter,filteredImpact,pendingOperations,balanceAt,totalBalance,shiftDate,recurrenceEvents,forecast,check,auditOperations,auditCsv,recurrencePreview};
});
