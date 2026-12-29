// Deuxieme interface sur le modele qbudget existant : aucun stockage ni format propre.
(function(root,factory){
 const api=factory(root);
 if(typeof module==='object'&&module.exports)module.exports=api;
 root.QBudgetEditor=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(root){
 'use strict';
 const version='0.26.0';
 const NEW_RULE='__new_rule__';
 const lower=x=>String(x??'').toLocaleLowerCase('fr');
 const commaTags=text=>[...new Map(String(text||'').split(',').map(t=>t.trim()).filter(Boolean).map(t=>[lower(t),t])).values()];
 const frDate=d=>{const [y,m,day]=String(d).split('-');return day?`${day}/${m}/${y}`:String(d)};
 const validDate=s=>(root.QBudgetEngine||(typeof require==='function'?require('./engine.js'):null)).validDate(s);
 // Sélection tabulaire standard, indépendante des filtres et des calculs financiers.
 // ordered contient seulement les objets taguables dans l'ordre des lignes filtrées.
 function selectKeys(current,ordered,anchor,key,{ctrl=false,shift=false}={}){
  const previous=new Set(current),position=ordered.indexOf(key);
  if(position<0)return {keys:previous,anchor};
  if(shift){
   const start=ordered.indexOf(anchor),from=start<0?position:start;
   const keys=ctrl?previous:new Set();
   for(let i=Math.min(from,position);i<=Math.max(from,position);i++)keys.add(ordered[i]);
   return {keys,anchor:start<0?key:anchor};
  }
  if(ctrl){if(previous.has(key))previous.delete(key);else previous.add(key);return {keys:previous,anchor:key}}
  return {keys:new Set([key]),anchor:key};
 }

 // Filtres d'analyse de lots : montants en valeur absolue (inclut débits et crédits),
 // dates inclusives. Valeurs absentes = aucune contrainte. Aucune modification des opérations.
 function parseEditorFilters(input={}){
  // Par défaut les bornes sont signées (débits négatifs) ; « valeur absolue » compare |montant|.
  const absolute=!!input.absolute;
  const asAmount=(raw,label)=>{
   const v=String(raw??'').trim().replace(/[\s\u00a0\u202f]/g,'').replace(',','.').replace(/^[−–]/,'-');
   if(!v)return null;
   if(absolute&&!/^\+?\d+(?:\.\d{1,2})?$/.test(v))throw Error(`${label} : montant positif attendu en valeur absolue (ex. 1 200,50)`);
   if(!absolute&&!/^[+-]?\d+(?:\.\d{1,2})?$/.test(v))throw Error(`${label} : montant attendu (ex. -50 ou 1 200,50)`);
   const n=Number(v);
   if(!Number.isFinite(n))throw Error(`${label} : montant invalide`);
   return n;
  };
  const min=asAmount(input.min,'Montant minimum'),max=asAmount(input.max,'Montant maximum');
  const from=String(input.from||''),to=String(input.to||'');
  if(min!==null&&max!==null&&min>max)throw Error('Montant minimum supérieur au maximum');
  if(from&&!validDate(from))throw Error('Date de début invalide');
  if(to&&!validDate(to))throw Error('Date de fin invalide');
  if(from&&to&&from>to)throw Error('Date de début postérieure à la date de fin');
  return {min,max,from,to,absolute,active:min!==null||max!==null||!!from||!!to};
 }
 function matchesEditorFilters(row,filters){
  if(!filters.active)return true;
  if(!row)return false;
  const amount=filters.absolute?Math.abs(Number(row.amount)):Number(row.amount);
  if(!Number.isFinite(amount))return false;
  if(filters.min!==null&&amount+1e-9<filters.min)return false;
  if(filters.max!==null&&amount-1e-9>filters.max)return false;
  if((filters.from||filters.to)&&(!row.date||(filters.from&&row.date<filters.from)||(filters.to&&row.date>filters.to)))return false;
  return true;
 }

 // Repérage sur tout l'historique chargé, avant les filtres de la vue.
 function tagReview(model){
  const groups=new Map(),untagged=new Set(),partiallyTagged=new Set(),suggestions=new Map();
  for(const row of model.rows||[]){
   if(row.forecast)continue;
   const tags=root.QBudgetEngine.tagsFor(model,row),tagged=tags.length>0;
   if(!tagged)untagged.add(row.id);
   const label=lower(String(row.desc??'').normalize('NFC').trim().replace(/\s+/gu,' '));
   if(!label)continue;
   const key=JSON.stringify([row.bank||'',row.sourceAccount||'',label]);
   if(!groups.has(key))groups.set(key,{ids:[],tagged:false,untagged:false,tags:null});
   const group=groups.get(key);group.ids.push(row.id);group[tagged?'tagged':'untagged']=true;
   if(tagged){const keys=new Set(tags.map(lower));group.tags=group.tags===null?tags:group.tags.filter(tag=>keys.has(lower(tag)))}
  }
  for(const group of groups.values())for(const id of group.ids){
   if(group.tagged&&group.untagged)partiallyTagged.add(id);
   if(group.tags?.length)suggestions.set(id,group.tags);
  }
  return {untagged,partiallyTagged,suggestions};
 }
 // Tags à trois états : sélectionné (inclus) ou exclu. Par défaut un tag exclu l'emporte toujours ;
 // avec « compose », une opération qui porte aussi un tag sélectionné reste affichée.
 // La règle vit dans le moteur : journal, analyses et pilotage filtrent de la même façon.
 const matchesTagStates=(has,{combine='any',...rest}={})=>(root.QBudgetEngine||require('./engine.js')).matchesTagStates(has,{combine,...rest});
 function matchesTagReview(row,review,{withoutTags=false,partialTags=false}={}){
  if(!withoutTags&&!partialTags)return true;
  return !!row&&!row.forecast&&(!withoutTags||review.untagged.has(row.id))&&(!partialTags||review.partiallyTagged.has(row.id));
 }
 function tagSuggestions(review,ids){
  if(!review||!ids.length)return [];
  let common=review.suggestions.get(ids[0])||[];
  for(const id of ids.slice(1)){const keys=new Set((review.suggestions.get(id)||[]).map(lower));common=common.filter(tag=>keys.has(lower(tag)));if(!common.length)break}
  return [...common];
 }

 // Valeurs visibles communes à l'affichage et au tri, sans modifier le modèle.
 function tableValues(model,item,row){
  const rule=item.kind==='rule'?model.rules?.[item.id]:null;
  const tags=row?.forecast?(row.tags||[]):row?root.QBudgetEngine.tagsFor(model,row):item.kind==='orphan'?root.QBudgetEngine.manualTagsFor(model,{id:item.id}):[];
  return {date:row?.date||'',account:row?.bank||rule?.account||'',label:item.label,
   amount:row?Number(row.amount):rule?Number(rule.amount):null,tags:tags.join(' · ')};
 }
 const amountFormatter=new Intl.NumberFormat('fr-FR',{minimumFractionDigits:2,maximumFractionDigits:2});
 // Totaux du journal : somme signée des opérations (dépenses négatives), devise par devise.
 // Les règles, comptes et annotations orphelines n'ont pas de montant réalisé et ne comptent pas.
 function operationTotals(rows){
  const cents=v=>Math.round(Number(v)*100);
  const totals={count:0,net:0,debit:0,credit:0,other:{}};
  for(const row of rows){
   if(!row||!Number.isFinite(Number(row.amount)))continue;
   const value=cents(row.amount),currency=row.currency&&row.currency!=='EUR'?row.currency:'';
   totals.count++;
   if(currency){totals.other[currency]=(totals.other[currency]||0)+value;continue}
   totals.net+=value;if(value<0)totals.debit+=value;else totals.credit+=value;
  }
  for(const key of ['net','debit','credit'])totals[key]/=100;
  for(const key of Object.keys(totals.other))totals.other[key]/=100;
  return totals;
 }
 function formatTotals(totals){
  const money=(v,currency='€')=>(v>0?'+':v<0?'−':'')+amountFormatter.format(Math.abs(v))+' '+currency;
  if(!totals.count)return '';
  let text='total '+money(totals.net);
  if(totals.debit&&totals.credit)text+=` (${money(totals.debit)} de dépenses / ${money(totals.credit)} de recettes)`;
  for(const [currency,value] of Object.entries(totals.other).sort())text+=' · '+money(value,currency);
  return text;
 }
 const textOrder=new Intl.Collator('fr',{numeric:true,sensitivity:'base'});
 function sortItems(model,items,{column='',direction='asc'}={}){
  if(!['date','account','label','amount','tags'].includes(column))return [...items];
  const rows=new Map((model.rows||[]).map(r=>[r.id,r]));
  const values=items.map((item,index)=>{
   const row=item.kind==='bank'||item.kind==='manual'?rows.get(item.id):item.kind==='forecast'?item.row:null;
   let value=tableValues(model,item,row)[column];
   value=typeof value==='number'?(Number.isFinite(value)?value:null):(String(value??'').trim().normalize('NFC')||null);
   return {item,index,value};
  });
  values.sort((a,b)=>{
   if(a.value===null||b.value===null)return a.value===b.value?a.index-b.index:a.value===null?1:-1;
   const order=column==='amount'?a.value-b.value:textOrder.compare(a.value,b.value);
   return (direction==='desc'?-order:order)||a.index-b.index;
  });
  return values.map(v=>v.item);
 }

 // Règles reconnaissables : deux récurrences de même libellé se distinguent par leur jour et leurs opérations liées.
 const MONTHS=['janvier','février','mars','avril','mai','juin','juillet','août','septembre','octobre','novembre','décembre'];
 const WEEKDAYS=['dimanche','lundi','mardi','mercredi','jeudi','vendredi','samedi'];
 function ruleLabel(model,rule){
  const anchor=rule.anchor||rule.start||'',[y,m,d]=anchor.split('-').map(Number),frequency=rule.frequency||'mensuel';
  const when=!d?frequency:frequency==='quotidien'?'quotidien':frequency==='hebdomadaire'?'hebdomadaire, le '+WEEKDAYS[new Date(Date.UTC(y,m-1,d)).getUTCDay()]:frequency==='annuel'?'annuel, le '+d+' '+MONTHS[m-1]:frequency+', le '+d;
  const linked=(model.rows||[]).filter(r=>model.notes?.[r.id]?.ruleId===rule.id).length;
  return `${rule.desc||'Sans libellé'} · ${rule.account||'Sans compte'} · ${when} · ${linked} opération(s) liée(s)`;
 }
 // Une récurrence ne tombe qu'une fois par jour : une règle déjà liée à une autre opération à cette date est « prise ».
 function rulesTakenOn(model,date,exceptId=''){
  const taken=new Set();if(!date)return taken;
  for(const r of model.rows||[])if(r.id!==exceptId&&r.date===date){const id=model.notes?.[r.id]?.ruleId;if(id&&model.rules?.[id])taken.add(id)}
  return taken;
 }
 // forecast : prévisions calculées (lecture seule), jamais enregistrées dans le modèle.
 function itemList(model,forecast=[]){
  const list=[];
  const rowIds=new Set();
  for(const r of model.rows||[]){
   rowIds.add(r.id);
   list.push({key:'row:'+r.id,kind:r.manual?'manual':'bank',id:r.id,label:r.desc||'Sans libellé',detail:`${r.bank||'Sans compte'} · ${r.date?frDate(r.date):'À dater'} · ${amountFormatter.format(Number(r.amount))} €`,search:[r.desc,r.bank,r.date,r.amount,...root.QBudgetEngine.tagsFor(model,r)].join(' ')});
  }
  for(const id of Object.keys(model.notes||{})){
   if(rowIds.has(id))continue;
   const n=model.notes[id];list.push({key:'orphan:'+id,kind:'orphan',id,label:'Annotation sans opération chargée',detail:'Référence '+id.slice(0,18)+'…',search:[id,n.tag,...(n.tags||[])].join(' ')});
  }
  for(const [id,r] of Object.entries(model.rules||{}))list.push({key:'rule:'+id,kind:'rule',id,label:r.desc||'Règle sans nom',detail:`${r.account||'Sans compte'} · ${r.frequency||'—'} · ${amountFormatter.format(Number(r.amount))} €`,search:[id,r.desc,r.account,r.frequency].join(' ')});
  const accounts=root.QBudgetEngine?.accountNames?.(model)||[...(model.accounts||[])];
  for(const r of forecast)list.push({key:'forecast:'+r.id,kind:'forecast',id:r.id,row:r,label:r.desc||'Prévision',detail:`${r.bank||'Sans compte'} · ${frDate(r.date)} · ${amountFormatter.format(Number(r.amount))} € · prévision`,search:[r.desc,r.bank,r.date,r.amount,'prévision',...(r.tags||[])].join(' ')});
  for(const name of accounts)list.push({key:'account:'+name,kind:'account',id:name,label:name,detail:model.references?.[name]?'Solde de référence : '+model.references[name].balance+' €':'Sans solde de référence',search:name});
  return list;
 }
 function mount(options){
  const doc=root.document,host=doc.getElementById('editorScreen');
  // Prévisions jaunes du journal : fournies par l'interface (date bancaire → fin de prévision).
  const forecastFor=model=>{try{return options.getForecast?.(model)||[]}catch{return []}};
  if(!host)throw Error('Vue éditeur introuvable');
  const byId=id=>doc.getElementById(id),getModel=options.getModel;
  let selectedKey='',categoryOverviewOpen=false,tagFocus='';
  // État des tags cliquables : lower(tag) → {tag,state:'include'|'exclude'}. Survit aux autres filtres.
  // Référentiel unique : la sélection de tags appartient à l'application (partagée avec Analyser et Pilotage).
  const tagOptions=options.tagFilter||{tags:new Map(),combine:'any',compose:false},tagStates=tagOptions.tags;
  const filterChanged=()=>{if(options.onFilterChange)options.onFilterChange();else render()};
  const tagSelection=()=>{const list=[...tagStates.values()];return {include:list.filter(t=>t.state==='include').map(t=>t.tag),exclude:list.filter(t=>t.state==='exclude').map(t=>t.tag),combine:tagOptions.combine,compose:tagOptions.compose}};
  const tagSelectionActive=()=>tagStates.size>0;
  let pageSize=120,visibleLimit=pageSize;
  let sorting={column:'',direction:'asc'};
  let matchingEditableIds=[],matchingEditableKeys=[],visibleItems=[];
  let currentTagReview=null,automaticTagValue=null;
  let selectedKeys=new Set(),selectionAnchor='';
  let retagSession=null,detailOpener=null;
  let idFilter=null;
  const elt=(tag,text,cls)=>{const e=doc.createElement(tag);if(text!==undefined)e.textContent=String(text);if(cls)e.className=cls;return e};
  function field(parent,label,value,type='text',opts={}){
   const wrap=elt('label',undefined,'editor-field'),name=elt('span',label),input=elt(type==='select'?'select':type==='textarea'?'textarea':'input');
   if(type==='select')for(const [val,caption] of opts.items||[])input.add(new Option(caption,val));
   else if(type!=='textarea')input.type=type;
   input.value=value??'';
   if(opts.step)input.step=opts.step;if(opts.readOnly)input.readOnly=true;
   wrap.append(name,input);parent.append(wrap);return input;
  }
  function link(parent,label,key){const b=elt('button',label,'secondary editor-link');b.type='button';b.onclick=()=>{byId('editorScope').value='all';byId('editorSearch').value='';tagStates.clear();render();openDetail(key)};parent.append(b)}
  function status(text,failed=false){const e=byId('editorStatus');e.textContent=text;e.classList.toggle('editor-error',failed)}
  function commit(change){try{change(getModel());const saved=options.onChange();if(saved===false)status('Modifications conservées en mémoire. Le stockage est indisponible : sauvegarde le budget avant de fermer la page.',true);else status('Modifications enregistrées dans ce navigateur.');return true}catch(e){status(e.message,true);return false}}
  function renderDetail(list){
   if(retagSession){renderRetag();return}
   const panel=byId('editorDetail');panel.replaceChildren();const model=getModel();
   const item=list.find(i=>i.key===selectedKey);
   if(!item){panel.append(elt('p','Sélectionne une ligne du tableau pour voir et modifier ses propriétés.','mutednote'));return}
   panel.append(elt('h3',item.label));panel.append(elt('p',item.detail,'mutednote'));
   const form=elt('div',undefined,'editor-form');panel.append(form);
   const row=(item.kind==='manual'||item.kind==='bank')?(model.rows||[]).find(r=>r.id===item.id):null;
   const n=(item.kind==='manual'||item.kind==='bank'||item.kind==='orphan')?model.notes?.[item.id]||{}:null;
   if(n){
    if(row){
     const info=elt('p',row.manual?'Opération manuelle : les champs ci-dessous seront exportés dans manualRows.':'Opération bancaire : ses montants, date et libellé viennent du CSV ; seuls les annotations et liens sont éditables.','mutednote');form.append(info);
    }else form.append(elt('p','Le CSV contenant cette opération n’est pas chargé. Tu peux néanmoins éditer ses annotations : son identifiant est conservé.','mutednote'));
    let desc,amount,date,account,nature;
    if(row?.manual){
     desc=field(form,'Libellé',row.desc);
     amount=field(form,'Montant signé (€)',row.amount,'number',{step:'0.01'});
     date=field(form,'Date (vide = à dater)',row.date||'','date');
     account=field(form,'Compte',row.bank||'','select',{items:[['','Sans compte (à dater)'],...root.QBudgetEngine.accountNames(model).map(a=>[a,a])]});
     nature=field(form,'Réalisé ou prévu',row.nature==='actual'?'actual':'planned','select',{items:[['planned','Prévu'],['actual','Réalisé']]});
    }
    const tags=field(form,'Tags manuels (séparés par des virgules)',root.QBudgetEngine.manualTagsFor(model,row||{id:item.id}).join(', '),'textarea');
    if(row){
     const automatic=root.QBudgetEngine.automaticTagsFor(model,row);
     if(automatic.length)form.append(elt('p','Tags par association : '+automatic.join(', ')+'. Pour les modifier, utilise « Associations de libellés ».','mutednote'));
    }
    const vat=row?field(form,'TVA (€ ou taux, ex. 20 %)',(v=>v===null?'':amountFormatter.format(v))(root.QBudgetEngine.vatOf(model,row))):null;
    const type=field(form,'Périodicité',n.type||'','select',{items:[['','Non définie'],['ponctuel','Ponctuel'],['recurrent','Récurrent']]});
    const taken=row?rulesTakenOn(model,row.date,row.id):new Set();
    const choices=[['','Aucune règle'],...Object.entries(model.rules||{}).map(([id,r])=>[id,ruleLabel(model,r)+(taken.has(id)&&n.ruleId!==id?' — déjà liée à une opération ce jour-là':'')])];
    if(n.ruleId&&!model.rules?.[n.ruleId])choices.push([n.ruleId,'Règle introuvable : '+n.ruleId]);
    // Créer une règle passe par la même fenêtre que partout ailleurs (options.createRule).
    const canCreate=!!(row&&options.createRule&&!root.QBudgetEngine.isFloating(row)&&!model.rules?.[n.ruleId]);
    if(canCreate)choices.push([NEW_RULE,'＋ Créer une récurrence…']);
    const rule=field(form,'Récurrence liée',n.ruleId||'','select',{items:choices});
    for(const option of rule.options)if(taken.has(option.value)&&option.value!==n.ruleId)option.disabled=true;
    if(row&&!canCreate&&!model.rules?.[n.ruleId]&&root.QBudgetEngine.isFloating(row))form.append(elt('p','Date cette opération pour pouvoir créer une récurrence.','mutednote'));
    type.addEventListener('change',()=>{if(type.value==='recurrent'&&!rule.value&&canCreate)rule.value=NEW_RULE;if(type.value!=='recurrent'&&rule.value===NEW_RULE)rule.value=''});
    rule.addEventListener('change',()=>{if(rule.value)type.value='recurrent'});
    if(item.kind==='orphan'){
     const target=field(form,'Rattacher cette annotation à une opération','', 'select',{items:[['','Choisir une opération'],...(model.rows||[]).map(r=>[r.id,`${r.date?frDate(r.date):'À dater'} · ${r.bank||'Sans compte'} · ${r.desc||''} · ${r.amount}`])]});
     const attach=elt('button','Rattacher l’annotation');attach.type='button';attach.onclick=()=>commit(m=>{
      const updated=root.QBudgetEngine.reassignAnnotation(m,item.id,target.value);
      m.notes=updated.notes;m.bankIdentities=updated.bankIdentities;selectedKey='row:'+target.value;
     });form.append(attach);
    }
    if(n.ruleId&&model.rules?.[n.ruleId])link(form,'Voir la règle « '+model.rules[n.ruleId].desc+' »','rule:'+n.ruleId);
    const save=elt('button','Enregistrer','');save.type='button';save.onclick=()=>{const creating=rule.value===NEW_RULE;if(commit(m=>{
     const old=m.notes[item.id]||{};const next={...old,tags:commaTags(tags.value)};next.tag=next.tags[0]||'';
     if(creating){/* type et règle posés par la fenêtre de création, seulement si elle est confirmée */}
     else{
      if(type.value==='recurrent'&&!rule.value&&!(old.type==='recurrent'&&!old.ruleId))throw Error('« Récurrent » doit être lié à une récurrence : choisis-en une ou « Créer une récurrence… », sinon aucune prévision ne serait calculée.');
      if(type.value)next.type=type.value;else delete next.type;
      if(rule.value){if(!m.rules[rule.value])throw Error('La règle associée n’existe plus');if(rule.value!==old.ruleId&&row&&rulesTakenOn(m,row.date,row.id).has(rule.value))throw Error('Cette récurrence a déjà une opération ce jour-là : choisis « Créer une récurrence… » pour un deuxième paiement identique.');next.ruleId=rule.value}else delete next.ruleId;
     }
     if(row?.manual){
      const r=m.rows.find(r=>r.id===item.id);const val=Number(amount.value);
      if(!desc.value.trim()||amount.value.trim()===''||!Number.isFinite(val))throw Error('Libellé ou montant invalide');
      if(date.value&&!validDate(date.value))throw Error('Date invalide');
      if(date.value&&!account.value)throw Error('Attribue un compte à une opération datée');
      if(!date.value&&nature.value==='actual')throw Error('Une opération à dater ne peut pas être réalisée');
      if(date.value&&nature.value==='planned'&&(date.value!==(r.date||'')||nature.value!==r.nature)&&date.value<=options.asOf())throw Error('Pour une opération prévue, choisis une date après la consultation ou passe-la en « Réalisé ».');
      r.desc=desc.value.trim();r.amount=val;r.date=date.value||null;r.bank=account.value;r.account=account.value;r.nature=nature.value;
     }
     if(vat){const value=root.QBudgetEngine.parseVat(vat.value,m.rows.find(r=>r.id===item.id).amount);if(value===null||value===row.vat)delete next.vat;else next.vat=value}
     m.notes[item.id]=next;
    })&&creating)options.createRule(item.id)};form.append(save);
   }else if(item.kind==='rule'){
    const r=model.rules[item.id];
    const desc=field(form,'Libellé',r.desc),amount=field(form,'Montant signé (€)',r.amount,'number',{step:'0.01'}),account=field(form,'Compte',r.account,'select',{items:root.QBudgetEngine.accountNames(model).map(a=>[a,a])}),frequency=field(form,'Fréquence',r.frequency,'select',{items:['quotidien','hebdomadaire','mensuel','trimestriel','semestriel','annuel'].map(s=>[s,s])}),anchor=field(form,'Date de référence',r.anchor||r.start,'date'),end=field(form,'Fin facultative',r.end||'','date');
    // 0.25.0 : montant fixe, ou moyenne des 3 dernières opérations liées (recalculée à chaque rattachement).
    const mode=field(form,'Montant prévu',r.amountMode||'','select',{items:[['','Fixe (montant ci-dessus)'],['moyenne3','Moyenne des 3 dernières opérations liées']]});
    const linked=(model.rows||[]).filter(row=>model.notes?.[row.id]?.ruleId===item.id);
    const connections=elt('div',undefined,'editor-connections');connections.append(elt('strong',`${linked.length} opération(s) liées`));
    for(const row of linked.slice(0,12))link(connections,(row.desc||'Sans libellé')+' · '+(row.date?frDate(row.date):'à dater'),'row:'+row.id);form.append(connections);
    const save=elt('button','Enregistrer la règle');save.type='button';save.onclick=()=>commit(m=>{
     const v=Number(amount.value);if(!desc.value.trim()||amount.value.trim()===''||!Number.isFinite(v)||!validDate(anchor.value)||!account.value)throw Error('Règle invalide : libellé, montant, date et compte nécessaires');
     if(end.value&&(!validDate(end.value)||end.value<anchor.value))throw Error('Date de fin invalide');
     Object.assign(m.rules[item.id],{desc:desc.value.trim(),amount:v,account:account.value,frequency:frequency.value,anchor:anchor.value,end:end.value});
     if(mode.value==='moyenne3')m.rules[item.id].amountMode='moyenne3';else delete m.rules[item.id].amountMode;
    });form.append(save);
   }else if(item.kind==='account'){
    const ref=model.references?.[item.id];
    form.append(elt('p','Le nom du compte n’est pas modifié ici pour ne pas casser ses liens avec les opérations.','mutednote'));
    const date=field(form,'Date du solde de référence',ref?.date||'','date'),balance=field(form,'Solde de référence (€)',ref?.balance??'','number',{step:'0.01'});
    const included=field(form,'Inclure dans le cumul', (model.excludedAccounts||[]).includes(item.id)?'no':'yes','select',{items:[['yes','Oui'],['no','Non · courbe séparée']]});
    const linked=(model.rows||[]).filter(r=>r.bank===item.id);const connections=elt('div',undefined,'editor-connections');connections.append(elt('strong',linked.length+' opération(s) sur ce compte'));for(const row of linked.slice(0,12))link(connections,(row.desc||'Sans libellé')+' · '+(row.date?frDate(row.date):'à dater'),'row:'+row.id);form.append(connections);
    const save=elt('button','Enregistrer le compte');save.type='button';save.onclick=()=>commit(m=>{
     if(date.value||balance.value!==''){
      if(!validDate(date.value)||balance.value===''||!Number.isFinite(Number(balance.value)))throw Error('Solde et date de référence nécessaires');
      m.references[item.id]={date:date.value,balance:Number(balance.value)};
     }else delete m.references[item.id];
     const excluded=new Set(m.excludedAccounts||[]);if(included.value==='no')excluded.add(item.id);else excluded.delete(item.id);m.excludedAccounts=[...excluded].sort();
    });form.append(save);
   }
   const meta=elt('details',undefined,'editor-technical'),summary=elt('summary','Afficher la référence technique (lecture seule)'),code=elt('code',item.id);meta.append(summary,code);panel.append(meta);
  }
  function renderCategoryOverview(model){
   const host=byId('editorCategoryOverview');host.replaceChildren();
   const details=elt('details'),summary=elt('summary','Catégories → tags → opérations : retrouver les liens');
   details.open=categoryOverviewOpen;
   details.addEventListener('toggle',()=>{
    if(categoryOverviewOpen===details.open)return;
    categoryOverviewOpen=details.open;
    if(categoryOverviewOpen)renderCategoryOverview(getModel());
   });
   details.append(summary);
   // Les liens sont calculés UNIQUEMENT si la rubrique est ouverte.
   // Un seul parcours de chaque opération remplace un parcours par tag.
   if(!categoryOverviewOpen){host.append(details);return}
   const options=elt('div',undefined,'editor-tag-options');
   const combine=elt('label');const select=doc.createElement('select');select.id='editorTagCombine';
   for(const [value,label] of [['any','Au moins un (OU, +)'],['all','Tous (ET, ×)']]){const o=doc.createElement('option');o.value=value;o.textContent=label;select.append(o)}
   select.value=tagOptions.combine;select.onchange=()=>{tagOptions.combine=select.value;visibleLimit=pageSize;filterChanged()};
   combine.append(doc.createTextNode('Tags sélectionnés : '),select);
   const compose=elt('label');const box=doc.createElement('input');box.type='checkbox';box.id='editorTagCompose';box.checked=tagOptions.compose;
   box.onchange=()=>{tagOptions.compose=box.checked;visibleLimit=pageSize;filterChanged()};
   compose.append(box,doc.createTextNode(' Accepter les compositions (un tag sélectionné l’emporte sur un tag exclu)'));
   options.append(combine,compose);
   const counts=new Map();
   const categories=model.tagCategories||[];
   for(const row of model.rows||[]){
    for(const category of categories){
     const unique=new Set(root.QBudgetEngine.tagsByCategory(model,row,category).map(lower));
     for(const tag of unique)counts.set(tag,(counts.get(tag)||0)+1);
    }
   }
   const buttonWrap=elt('p',undefined,'mutednote');buttonWrap.append(elt('span','Clic sur un tag : 1er clic ✓ sélectionné (bleu), 2e clic ✕ exclu (rouge), 3e clic neutre. Les tags se combinent avec la recherche et les autres filtres, et sont partagés avec Analyser et Pilotage. '));
   const clear=elt('button','Voir tout','secondary editor-link');clear.onclick=()=>{tagStates.clear();byId('editorSearch').value='';visibleLimit=pageSize;selectedKeys.clear();selectionAnchor='';filterChanged()};buttonWrap.append(clear);details.append(buttonWrap);
   for(const category of categories){
    const line=elt('div',undefined,'editor-category-line');line.append(elt('strong',category.name));
    for(const tag of category.tags||[]){
     const state=tagStates.get(lower(tag))?.state||'';
     const mark=state==='include'?'✓ ':state==='exclude'?'✕ ':'';
     const b=elt('button',mark+tag+' ('+(counts.get(lower(tag))||0)+')','secondary editor-link'+(state?' editor-tag-'+state:''));b.type='button';
     b.dataset.tag=lower(tag);b.setAttribute('aria-pressed',String(!!state));
     b.title=state==='include'?'Sélectionné · clic pour exclure':state==='exclude'?'Exclu · clic pour revenir à neutre':'Neutre · clic pour sélectionner';
     b.setAttribute('aria-label',`${tag}, ${counts.get(lower(tag))||0} opération(s), ${state==='include'?'sélectionné':state==='exclude'?'exclu':'neutre'}`);
     b.onclick=()=>{
      const key=lower(tag),next=state===''?'include':state==='include'?'exclude':'';
      if(next)tagStates.set(key,{tag,state:next});else tagStates.delete(key);
      tagFocus=key;selectedKey='';selectedKeys.clear();selectionAnchor='';visibleLimit=pageSize;filterChanged();
     };
     line.append(b);
    }
    details.append(line);
   }
   details.insertBefore(options,details.children[2]||null);
   host.append(details);
   if(tagFocus){const target=[...details.querySelectorAll('button[data-tag]')].find(b=>b.dataset.tag===tagFocus);tagFocus='';target?.focus({preventScroll:true})}
  }
  // 0.26.0 : une phrase d’aide par catégorie, différente pour une recette et une dépense (docs/pilotage-sasu.md).
  const retagHelpTexts={
   'Entité':['Pour le compte de qui ? Une dépense SASU payée en perso reste SASU, avec payéPerso.','Qui encaisse ? Rempli d’après le compte ; à changer seulement pour une exception.'],
   'Poste':['Qu’est-ce qui a été acheté ?','De quelle nature : facturation, remboursement d’achat, note de frais, IK, forfait repas, CCA ?'],
   'Projet':['Quelle activité a causé cette dépense ? Sans tag si aucune.','Quelle activité a produit cette recette ? Sans tag si aucune.'],
   'Lieu':['Où a eu lieu la dépense ?','Où le travail a-t-il été fait ?'],
   'Contexte':['Dans quelle situation : mission, déplacement ou quotidien ?','Dans quelle situation ? Facultatif.'],
   'Finalité':['À quoi sert cette dépense ?','À quoi servira cet argent ? Facultatif.'],
   'Traitement / État':['Où en est le suivi ? payéPerso = avancé par toi, à te faire rembourser.','Où en est le suivi ?']
  };
  function retagHelp(name,income){const texts=retagHelpTexts[name];return texts?texts[income?1:0]:''}
  function allowedHas(category,tag){return (category.tags||[]).some(t=>lower(t)===lower(tag))}
  function renderRetag(){
   const panel=byId('editorDetail');panel.replaceChildren();
   const session=retagSession,model=getModel(),engine=root.QBudgetEngine;
   const nav=elt('div',undefined,'retag-navigation');panel.append(nav);
   const done=session.index>=session.ids.length;
   const position=done?'Parcours terminé':`Opération ${session.index+1} sur ${session.ids.length}`;
   const progress=elt('p',`${position} · ${session.saved.size} op. enregistrée(s)`,'retag-progress');
   progress.id='editorRetagProgress';progress.setAttribute('role','status');nav.append(progress);
   if(session.feedback){const error=elt('p',session.feedback,'filter-error');error.setAttribute('role','alert');panel.append(error)}
   const move=index=>{
    session.index=index;
    if(session.ids[index])selectedKey='row:'+session.ids[index];
    renderRetag();byId('editorDetail').parentElement.scrollTop=0;(byId('editorRetagSave')||byId('editorRetagPrevious')||byId('editorClose')).focus();
   };
   const previous=elt('button','Précédent','secondary');previous.type='button';previous.id='editorRetagPrevious';previous.disabled=session.index===0;
   previous.onclick=()=>move(session.index-1);nav.append(previous);
   if(done){panel.append(elt('h3','Retagage terminé'));return}
   const id=session.ids[session.index],row=model.rows.find(r=>r.id===id&&!r.forecast);
   if(!session.drafts.has(id))session.drafts.set(id,Object.create(null));
   const choices=session.drafts.get(id);
   let suggestions=new Map();
   const selectedChoices=()=>({...Object.fromEntries(suggestions),...choices});
   const groupChoices=()=>session.assisted
    ?{...Object.fromEntries(root.QBudgetTags.retagAffinities(model,row,choices,{includeCurrent:true})),...choices}
    :{...choices};
   const skip=elt('button','Passer','secondary');skip.type='button';skip.id='editorRetagSkip';skip.onclick=()=>{session.drafts.delete(id);session.feedback='';move(session.index+1)};nav.append(skip);
   const saveGroup=elt('button',`Appliquer à toute la sélection (${session.ids.length})`);
   saveGroup.type='button';saveGroup.id='editorRetagSaveGroup';
   saveGroup.onclick=()=>{
    try{
     root.QBudgetTags.retagGroup(model,session.ids,groupChoices());
     for(const targetId of session.ids)session.saved.add(targetId);
     session.drafts.clear();
     if(options.onChange()===false){
      session.feedback='Choix conservés en mémoire. Le stockage est indisponible : sauvegarde le budget avant de fermer la page.';
      renderRetag();return;
     }
     session.feedback='';move(session.ids.length);
    }catch(error){session.feedback=error.message;renderRetag();byId('editorRetagSaveGroup').focus()}
   };
   if(session.groupSelection&&session.ids.length>1)nav.append(saveGroup);
   const save=elt('button',session.index===session.ids.length-1?'Enregistrer et terminer':'Enregistrer et suivant');save.type='button';save.id='editorRetagSave';save.disabled=!row;
   save.onclick=()=>{
    try{
     root.QBudgetTags.retagOperation(model,id,selectedChoices());
     session.saved.add(id);session.drafts.delete(id);
     const persisted=options.onChange();
     if(persisted===false){session.feedback='Choix conservés en mémoire. Le stockage est indisponible : sauvegarde le budget avant de fermer la page.';renderRetag();return}
     session.feedback='';move(session.index+1);
    }catch(error){session.feedback=error.message;renderRetag()}
   };nav.append(save);
   if(!row){panel.append(elt('p','Cette opération n’est plus disponible. Tu peux passer à la suivante.','mutednote'));return}
   panel.append(elt('h3',row.desc||'Sans libellé'));
   panel.append(elt('p',`${row.date?frDate(row.date):'Sans date'} · ${row.bank||'Sans compte'}${row.sourceAccount?' · '+row.sourceAccount:''} · ${amountFormatter.format(Number(row.amount))} ${row.currency||'EUR'}`,'mutednote'));
   panel.append(elt('p','Choisis au plus un tag par catégorie. Seules les catégories modifiées seront remplacées. Passer abandonne les choix de cette opération ; Fermer abandonne les choix non enregistrés.','mutednote'));
   const assistance=elt('label',undefined,'retag-option'),assist=elt('input');
   assist.type='checkbox';assist.checked=session.assisted;
   assistance.append(assist,doc.createTextNode('Mode assisté par affinités'));panel.append(assistance);
   const affinityStatus=elt('p',undefined,'mutednote');affinityStatus.setAttribute('role','status');panel.append(affinityStatus);
   const affinityGroups=new Map();
   function updateAffinities(){
    suggestions=session.assisted?root.QBudgetTags.retagAffinities(model,row,choices):new Map();
    if(session.groupSelection&&session.ids.length>1)saveGroup.disabled=!Object.keys(groupChoices()).length;
    affinityStatus.textContent=session.assisted
     ?suggestions.size?'Les suggestions du poste sont présélectionnées. Tu peux les modifier avant d’enregistrer.':'Aucune suggestion d’affinité pour les choix actuels.'
     :'';
    for(const [category,{hint,inputs,current}] of affinityGroups){
     const suggested=suggestions.has(category);
     const selected=suggested?suggestions.get(category):Object.hasOwn(choices,category)?choices[category]:current;
     hint.hidden=!suggested;
     hint.textContent=suggested?'Suggestion présélectionnée : '+(selected||'Sans tag'):'';
     for(const [tag,input] of inputs)input.checked=selected!==null&&lower(selected)===lower(tag);
    }
   }
   assist.onchange=()=>{session.assisted=assist.checked;updateAffinities()};
   const automatic=engine.automaticTagsFor(model,row);
   for(const [index,category] of (model.tagCategories||[]).entries()){
    const group=elt('fieldset',undefined,'retag-category');group.dataset.category=category.name;group.append(elt('legend',category.name));panel.append(group);
    const help=retagHelp(category.name,Number(row.amount)>0);
    if(help){const note=elt('p',help,'mutednote retag-help');note.dataset.help=category.name;group.append(note)}
    const values=engine.tagsByCategory(model,row,category);
    if(category.source==='type'){
     group.append(elt('p',(values.join(', ')||'Non renseignée')+' · périodicité existante (tags ou type), à modifier dans le détail de l’opération.','mutednote'));continue;
    }
    const allowed=new Set(category.tags.map(lower)),derived=automatic.filter(tag=>allowed.has(lower(tag)));
    if(values.length>1)group.append(elt('p','Tags actuels : '+values.join(', ')+'. Ils sont conservés tant que tu ne choisis pas un remplacement.','mutednote'));
    if(derived.length)group.append(elt('p','Par association : '+derived.join(', ')+'. Pour choisir un autre tag, modifie l’association de libellés.','mutednote'));
    const byAccount=engine.accountEntityFor(model,row,[...engine.manualTagsFor(model,row),...automatic]);
    if(byAccount&&allowedHas(category,byAccount))group.append(elt('p','D’après le compte : '+byAccount+'. Choisis un autre tag pour une exception.','mutednote'));
    const current=values.length===1?values[0]:values.length===0?'':null;
    const hint=elt('p',undefined,'mutednote');
    const inputs=new Map();
    affinityGroups.set(category.name,{hint,inputs,current});group.append(hint);
    const options=elt('div',undefined,'retag-options');group.append(options);
    for(const [tagIndex,tag] of ['',...category.tags].entries()){
     const label=elt('label',undefined,'retag-option'),input=elt('input');input.type='radio';input.name='retag-category-'+index;input.value=tag;
     input.id=`retag-option-${index}-${tagIndex}`;label.htmlFor=input.id;
     input.disabled=derived.length>0&&(derived.length!==1||lower(tag)!==lower(derived[0]));
     input.onchange=input.onclick=()=>{choices[category.name]=tag;updateAffinities()};
     inputs.set(tag,input);
     label.append(input,doc.createTextNode(tag||'Sans tag'));options.append(label);
    }
   }
   updateAffinities();
   const free=engine.organizedTags(model,row).other;
   const freeInfo=elt('p','Tags libres conservés : '+(free.join(', ')||'aucun'),'mutednote retag-free');freeInfo.id='editorRetagFreeTags';panel.append(freeInfo);
  }
  byId('editorRetag').onclick=()=>{
   const ids=visibleItems.filter(i=>(i.kind==='bank'||i.kind==='manual')&&(!selectedKeys.size||selectedKeys.has(i.key))).map(i=>i.id);
   if(!ids.length||byId('editorSearchError').textContent)return;
   detailOpener=doc.activeElement;byId('editorDetailTitle').textContent='Retaguer les opérations';
   retagSession={ids,index:0,drafts:new Map(),groupSelection:selectedKeys.size>0,saved:new Set(),feedback:'',assisted:selectedKeys.size>0};selectedKey='row:'+ids[0];
   renderRetag();doc.body.classList.add('editor-dialog-open');byId('editorDetailBackdrop').hidden=false;byId('editorDetail').parentElement.scrollTop=0;byId('editorRetagSave').focus();
  };
  function detailOpen(){return !byId('editorDetailBackdrop').hidden}
  // Le focus ne revient au bouton d'origine qu'à la fermeture réelle d'un panneau, jamais pendant la saisie d'un filtre.
  function closeDetail(){const wasOpen=detailOpen();doc.body.classList.remove('editor-dialog-open');byId('editorDetailBackdrop').hidden=true;retagSession=null;const opener=detailOpener;detailOpener=null;if(wasOpen&&opener?.isConnected)opener.focus()}
  function openDetail(key){
   retagSession=null;detailOpener=doc.activeElement;byId('editorDetailTitle').textContent={rule:'Modifier la récurrence',account:'Modifier le compte',orphan:'Modifier l’annotation'}[String(key).split(':')[0]]||'Modifier l’opération';
   selectedKey=key;
   renderDetail(itemList(getModel(),forecastFor(getModel())));
   doc.body.classList.add('editor-dialog-open');byId('editorDetailBackdrop').hidden=false;
   byId('editorClose').focus();
  }
  byId('editorClose').onclick=closeDetail;
  byId('editorDetailBackdrop').addEventListener('click',event=>{if(event.target===byId('editorDetailBackdrop'))closeDetail()});
  doc.addEventListener('keydown',event=>{
   if(!detailOpen())return;
   if(event.key==='Escape'){closeDetail();return}
   if(event.key==='Tab'){
    const available=[...byId('editorDetailBackdrop').querySelectorAll('button,input,select,textarea,[tabindex]')].filter(node=>!node.disabled&&node.tabIndex>=0&&node.getClientRects().length);
    const controls=available.filter(node=>{
     if(node.type!=='radio'||!node.name)return true;
     const group=available.filter(other=>other.type==='radio'&&other.name===node.name);
     return node===(group.find(other=>other.checked)||group[0]);
    });
    const target=event.shiftKey?controls.at(-1):controls[0];
    if(controls.length&&(event.shiftKey&&doc.activeElement===controls[0]||!event.shiftKey&&doc.activeElement===controls.at(-1))){event.preventDefault();target.focus()}
   }
  });
  function updateSelection(allowSuggestion=true){
   const matching=new Set(matchingEditableKeys);
   selectedKeys=new Set([...selectedKeys].filter(k=>matching.has(k)));
   const count=selectedKeys.size,input=byId('editorBulkTag');
   const retag=byId('editorRetag'),retagCount=count||matchingEditableIds.length;
   retag.disabled=!retagCount||!!byId('editorSearchError').textContent;
   retag.textContent=`Retaguer ${count?'la sélection':'les résultats'} (${retagCount})`;
   const selectedIds=visibleItems.filter(i=>selectedKeys.has(i.key)&&(i.kind==='bank'||i.kind==='manual')).map(i=>i.id);
   const proposed=tagSuggestions(currentTagReview,selectedIds.length?selectedIds:matchingEditableIds),suggestion=proposed.join(', ');
   if(allowSuggestion&&(!input.value.trim()||automaticTagValue!==null&&input.value===automaticTagValue)){input.value=suggestion;automaticTagValue=suggestion}
   byId('editorTagSuggestion').textContent=suggestion?`Suggestion ${selectedIds.length?'pour la sélection':'pour toutes les correspondances'} : ${suggestion} · tags communs aux opérations similaires déjà taguées. À vérifier avant application.`:currentTagReview&&matchingEditableIds.length?'Aucune suggestion commune pour ces correspondances. La saisie reste libre.':'';
   const tag=input.value.trim(),term=byId('editorSearch').value.trim();
   const selectedTotal=count?formatTotals(operationTotals((ids=>{const rows=getModel().rows||[];return rows.filter(r=>ids.has(r.id))})(new Set(selectedIds)))):'';
   byId('editorSelectedCount').textContent=`${count} opération(s) sélectionnée(s)`+(selectedTotal?' · '+selectedTotal:'');
   byId('editorApplySelectedTag').disabled=!count||!tag||!!byId('editorSearchError').textContent;
   byId('editorApplyTag').disabled=!matchingEditableIds.length||!(term||idFilter||tagFilterActive()||tagSelectionActive()||['editorAmountMin','editorAmountMax'].some(id=>byId(id).value.trim()))||!!byId('editorSearchError').textContent||!tag;
   byId('editorRemoveSelectedTag').disabled=byId('editorRemoveTag').disabled=true;
   if(tag.includes(','))byId('editorRemovePreview').textContent='Ajout : plusieurs tags séparés par des virgules. Pour un retrait, saisis un seul tag.';
   else if(tag&&!byId('editorSearchError').textContent){
    try{
     const ids=visibleItems.filter(i=>selectedKeys.has(i.key)&&(i.kind==='bank'||i.kind==='manual')).map(i=>i.id);
     const selected=root.QBudgetTags.removeTagPreview(getModel(),ids,tag),all=root.QBudgetTags.removeTagPreview(getModel(),matchingEditableIds,tag);
     byId('editorRemoveSelectedTag').disabled=!selected.changed;byId('editorRemoveTag').disabled=!all.changed;
     byId('editorRemovePreview').textContent=`Retrait manuel possible : ${selected.changed}/${selected.selected} sur la sélection · ${all.changed}/${all.selected} dans les résultats actuels.`+(all.automatic?` Le tag restera présent par association sur ${all.automatic} opération(s).`:'');
    }catch(error){byId('editorRemovePreview').textContent=error.message}
   }else byId('editorRemovePreview').textContent='Saisis le tag à retirer pour voir le nombre d’opérations concernées.';
   const lines=byId('editorItems').querySelectorAll('tr[data-key]');
   for(const row of lines){
    const active=selectedKeys.has(row.dataset.key);
    row.classList.toggle('active',active);
    row.setAttribute('aria-selected',String(active));
    const cb=row.querySelector('input.editor-checkbox');if(cb)cb.checked=active;
   }
  }
  function selectVisible(key,modifiers){
   const result=selectKeys(selectedKeys,matchingEditableKeys,selectionAnchor,key,modifiers);
   selectedKeys=result.keys;selectionAnchor=result.anchor;updateSelection();
  }
  function tagFilterActive(){return byId('editorWithoutTags').checked||byId('editorPartialTags').checked}
  function render(){
   const model=getModel(),scope=byId('editorScope').value||'all',term=byId('editorSearch').value.trim(),mode=byId('editorSearchMode').value;
   // Période et compte : ceux de la barre commune (Pilotage, Classer, Analyser).
   const shared=options.getPeriod?.()||{from:'',to:''},account=options.getAccount?.()||'';
   const rawBounds={min:byId('editorAmountMin').value,max:byId('editorAmountMax').value,absolute:byId('editorAmountAbsolute').checked};
   const rawPeriod={from:shared.from||'',to:shared.to||''};
   let regex=null,searchError='',bounds={active:false,min:null,max:null,from:'',to:''};
   try{regex=root.QBudgetEngine.compileSearch(term,mode)}catch(e){searchError=e.message}
   try{bounds=parseEditorFilters(rawBounds)}catch(e){searchError=[searchError,e.message].filter(Boolean).join(' · ')}
   // La période ne concerne que les opérations datées : opérations à dater, règles et comptes restent visibles.
   let period={from:'',to:''};
   try{period=parseEditorFilters(rawPeriod)}catch(e){searchError=[searchError,e.message].filter(Boolean).join(' · ')}
   const outOfPeriod=row=>!!row?.date&&((period.from&&row.date<period.from)||(period.to&&row.date>period.to));
   byId('editorSearchError').textContent=searchError;
   const forecast=forecastFor(model),all=itemList(model,forecast),rowById=new Map([...(model.rows||[]),...forecast].map(r=>[r.id,r]));
   const tagFilters={withoutTags:byId('editorWithoutTags').checked,partialTags:byId('editorPartialTags').checked},hasTagFilter=tagFilterActive(),review=hasTagFilter?tagReview(model):null;
   currentTagReview=review;
   const tags=tagSelection(),tagsActive=tagSelectionActive(),readContext=tagsActive?root.QBudgetEngine.createReadContext(model):null;
   const visible=sortItems(model,all.filter(i=>{
    if(scope!=='all'&&i.kind!==scope)return false;
    if(account){const owner=i.kind==='rule'?model.rules?.[i.id]?.account:i.kind==='account'?i.id:i.kind==='orphan'?null:rowById.get(i.id)?.bank;if(owner!==account)return false}
    if(searchError)return false;
    if(idFilter&&!idFilter.ids.has(i.id))return false;
    if(idFilter&&i.kind!=='bank'&&i.kind!=='manual')return false;
    if(hasTagFilter&&i.kind!=='bank'&&i.kind!=='manual')return false;
    if(!matchesTagReview(rowById.get(i.id),review,tagFilters))return false;
    if(i.kind==='forecast'?(period.from&&i.row.date<period.from):outOfPeriod(rowById.get(i.id)))return false;
    if(bounds.active&&!matchesEditorFilters(rowById.get(i.id),bounds))return false;
    if(term){const content=[i.label,i.detail,i.search].join(' ');if(mode==='regex'?!regex.test(content):!lower(content).includes(lower(term)))return false}
    if(!tagsActive)return true;
    const row=rowById.get(i.id);
    if(row)return matchesTagStates(root.QBudgetEngine.tagMatcher(model,row,readContext),tags);
    if(i.kind==='orphan'){const own=(model.notes[i.id]?.tags||[]).map(lower);return matchesTagStates(tag=>own.includes(lower(tag)),tags)}
    return false;
   }),sorting);
   visibleItems=visible;
   const editable=visible.filter(i=>i.kind==='manual'||i.kind==='bank');
   matchingEditableIds=editable.map(i=>i.id);
   matchingEditableKeys=editable.map(i=>i.key);
   // Total de la période : les opérations à dater n'ont pas de date, elles sont annoncées à part.
   const matchingRows=matchingEditableIds.map(id=>rowById.get(id)).filter(Boolean),undated=matchingRows.filter(r=>!r.date);
   const forecastShown=visible.filter(i=>i.kind==='forecast').map(i=>i.row);
   const filteredTotal=[formatTotals(operationTotals(matchingRows.filter(r=>r.date))),undated.length?`${undated.length} à dater non comptée(s) (${formatTotals(operationTotals(undated)).replace(/^total /,'')})`:'',forecastShown.length?`${forecastShown.length} prévision(s) en jaune jusqu’au ${frDate(forecastShown.reduce((d,r)=>r.date>d?r.date:d,''))}, non comptée(s) (${formatTotals(operationTotals(forecastShown)).replace(/^total /,'')})`:''].filter(Boolean).join(' · ');
   byId('editorCount').textContent=`${visible.length} / ${all.length} ligne(s)`+(idFilter?' · '+idFilter.label:'')+(tagsActive?' · tags'+(tags.include.length?' ✓ '+tags.include.join(tags.combine==='all'?' × ':' + '):'')+(tags.exclude.length?' ✕ '+tags.exclude.join(', '):'')+(tags.compose&&tags.exclude.length&&tags.include.length?' (compositions acceptées)':''):'')+(bounds.active?' · filtre montant':'')+(period.from||period.to?` · période ${period.from?'du '+frDate(period.from):'depuis le début'}${period.to?' au '+frDate(period.to):''}`:'')+(tagFilters.withoutTags&&review?(n=>n?` · ${n} sans tags hors période`:'')([...review.untagged].filter(id=>outOfPeriod(rowById.get(id))).length):'')+(tagFilters.withoutTags?' · sans tags':'')+(tagFilters.partialTags?' · libellés partiellement tagués':'')+(filteredTotal?' · '+filteredTotal:'')+(visible.length>visibleLimit?` · ${visibleLimit} affichés`:'')+` · ${matchingEditableIds.length} opération(s) taguables`;
   byId('editorMobileSort').value=sorting.column;
   byId('editorMobileSortDirection').textContent=sorting.direction==='asc'?'Croissant ↑':'Décroissant ↓';
   byId('editorMobileSortDirection').disabled=!sorting.column;
   renderCategoryOverview(model);
   const host=byId('editorItems');host.replaceChildren();
   const fragment=doc.createDocumentFragment();
   for(const i of visible.slice(0,visibleLimit)){
    const bankOrManual=i.kind==='bank'||i.kind==='manual',row=bankOrManual?rowById.get(i.id):i.kind==='forecast'?i.row:null,values=tableValues(model,i,row);
    const ruleKey=i.kind==='forecast'&&model.rules?.[i.row.ruleId]?'rule:'+i.row.ruleId:'';
    const tr=elt('tr',undefined,'editor-item'+(i.kind==='forecast'?' editor-forecast':''));tr.dataset.key=i.key;
    tr.tabIndex=0;tr.setAttribute('aria-label',i.label+' '+i.detail);tr.setAttribute('aria-selected','false');
    const checkCell=elt('td'),cb=elt('input',undefined,'editor-checkbox');cb.type='checkbox';cb.disabled=!bankOrManual;cb.setAttribute('aria-label','Sélectionner '+i.label);
    cb.addEventListener('click',event=>event.stopPropagation());
    cb.addEventListener('change',()=>{if(!bankOrManual)return;selectVisible(i.key,{ctrl:true})});
    checkCell.append(cb);tr.append(checkCell);
    const date=elt('td',values.date?frDate(values.date):'—');date.title=values.date?frDate(values.date):'Sans date';tr.append(date);
    const account=elt('td',values.account||'—','editor-account-cell');account.title=account.textContent;tr.append(account);
    const name=elt('td',undefined,'editor-row-desc'),label=elt('span',i.label);label.title=i.label;
    name.append(label);if(i.kind==='manual')name.append(elt('span','Manuel','editor-badge'));
    if(i.kind==='rule')name.append(elt('span','Règle','editor-badge'));
    if(i.kind==='account')name.append(elt('span','Compte','editor-badge'));
    if(i.kind==='orphan')name.append(elt('span','Référence','editor-badge'));
    if(i.kind==='forecast')name.append(elt('span','Prévision','editor-badge editor-badge-forecast'));
    tr.append(name);
    const amount=elt('td',values.amount===null?'—':amountFormatter.format(values.amount)+' €','editor-amount'+(values.amount<0?' negative':''));tr.append(amount);
    const tagCell=elt('td',values.tags||'—','editor-row-tags');tagCell.title=values.tags;tr.append(tagCell);
    const editCell=elt('td');const edit=elt('button','Modifier','secondary editor-row-detail');edit.type='button';if(i.kind==='forecast'){edit.title='Prévision calculée : ouvre sa récurrence';edit.disabled=!ruleKey}edit.onclick=event=>{event.stopPropagation();openDetail(ruleKey||i.key)};editCell.append(edit);tr.append(editCell);
    tr.addEventListener('click',event=>{if(bankOrManual)selectVisible(i.key,{ctrl:event.ctrlKey||event.metaKey,shift:event.shiftKey});else if(i.kind!=='forecast'||ruleKey)openDetail(ruleKey||i.key)});
    tr.addEventListener('keydown',event=>{
     if(event.target!==tr)return;
     if(event.key==='Enter'||event.key===' '){event.preventDefault();if(bankOrManual)selectVisible(i.key,{ctrl:event.ctrlKey||event.metaKey,shift:event.shiftKey});else if(i.kind!=='forecast'||ruleKey)openDetail(ruleKey||i.key)}
     if(event.key==='F2'){event.preventDefault();openDetail(i.key)}
    });
    fragment.append(tr);
   }
   host.append(fragment);
   const more=byId('editorMore');more.hidden=visible.length<=visibleLimit;more.textContent=`Afficher ${pageSize} lignes supplémentaires`;
   for(const button of host.closest('table').querySelectorAll('[data-editor-sort]')){
    const active=button.dataset.editorSort===sorting.column;
    button.closest('th').setAttribute('aria-sort',active?(sorting.direction==='asc'?'ascending':'descending'):'none');
    button.querySelector('span').textContent=active?(sorting.direction==='asc'?'↑':'↓'):'↕';
    button.title=`Trier ${active&&sorting.direction==='asc'?'par ordre décroissant':'par ordre croissant'}`;
   }
   if(detailOpen()){
    if(!all.some(i=>i.key===selectedKey))closeDetail();else renderDetail(all);
   }
   updateSelection();
  }
  for(const button of byId('editorItems').closest('table').querySelectorAll('[data-editor-sort]'))button.onclick=()=>{
   const column=button.dataset.editorSort;
   sorting={column,direction:sorting.column===column&&sorting.direction==='asc'?'desc':'asc'};render();
  };
  byId('editorMobileSort').onchange=()=>{sorting={column:byId('editorMobileSort').value,direction:'asc'};render()};
  byId('editorMobileSortDirection').onclick=()=>{sorting.direction=sorting.direction==='asc'?'desc':'asc';render()};
  byId('editorPageSize').onchange=()=>{
   const requested=Number(byId('editorPageSize').value);
   pageSize=[120,250,500,1000].includes(requested)?requested:120;
   byId('editorPageSize').value=pageSize;visibleLimit=pageSize;render();
  };
  byId('editorMore').onclick=()=>{visibleLimit+=pageSize;render()};
  byId('editorSelectMatching').onclick=()=>{selectedKeys=new Set(matchingEditableKeys);selectionAnchor=matchingEditableKeys[0]||'';updateSelection()};
  byId('editorClearSelection').onclick=()=>{selectedKeys.clear();selectionAnchor='';updateSelection()};
  byId('editorBulkTag').addEventListener('input',()=>{automaticTagValue=null;updateSelection(false)});
  function bulkTag(ids,kind){
   const tag=byId('editorBulkTag').value.trim();
   if(!ids.length||!tag||byId('editorSearchError').textContent)return;
   try{
    const values=root.QBudgetTags.parseTagList(tag);
    if(!root.confirm(`Ajouter les tags « ${values.join(', ')} » aux ${ids.length} opération(s) ${kind} ?\nLes tags existants sont conservés. Aucune prévision ne sera modifiée.`))return;
    const result=root.QBudgetTags.addTags(getModel(),ids,tag);options.onChange();
    byId('editorBulkStatus').textContent=`Tags « ${values.join(', ')} » : ${result.changed} opération(s) modifiée(s) · ${result.alreadyPresent} avec tous ces tags déjà présents.`;
   }
   catch(e){byId('editorBulkStatus').textContent=e.message}
  }
  function bulkRemoveTag(ids,kind){
   const tag=byId('editorBulkTag').value.trim();
   if(!tag||byId('editorSearchError').textContent)return;
   try{
    const preview=root.QBudgetTags.removeTagPreview(getModel(),ids,tag);
    if(!preview.changed){byId('editorBulkStatus').textContent=preview.automatic?'Aucun tag manuel à retirer ; modifie l’association de libellé pour retirer le tag automatique.':'Aucun tag manuel correspondant à retirer.';return}
    if(!root.confirm(`Retirer le tag manuel « ${tag} » de ${preview.changed} opération(s) parmi ${preview.selected} ${kind} ?\nLes autres tags et annotations sont conservés.`+(preview.automatic?`\nLe tag restera affiché par association sur ${preview.automatic} opération(s).`:'')))return;
    const result=root.QBudgetTags.removeTag(getModel(),ids,tag);options.onChange();
    byId('editorBulkStatus').textContent=`Tag manuel « ${tag} » retiré de ${result.changed} opération(s).`+(result.automatic?` Encore présent par association sur ${result.automatic} opération(s) : modifie l’association si nécessaire.`:'');
   }catch(error){byId('editorBulkStatus').textContent=error.message}
  }
  byId('editorApplySelectedTag').onclick=()=>{
   const selected=new Set(selectedKeys);
   const ids=visibleItems.filter(i=>selected.has(i.key)&&(i.kind==='bank'||i.kind==='manual')).map(i=>i.id);
   bulkTag(ids,'sélectionnée(s)');
  };
  byId('editorApplyTag').onclick=()=>{
   const ids=[...matchingEditableIds];
   if(!byId('editorSearch').value.trim()&&!idFilter&&!tagFilterActive()&&!tagSelectionActive()&&!['editorAmountMin','editorAmountMax'].some(id=>byId(id).value.trim()))return;
   bulkTag(ids,'trouvée(s)');
  };
  byId('editorRemoveSelectedTag').onclick=()=>{
   const ids=visibleItems.filter(i=>selectedKeys.has(i.key)&&(i.kind==='bank'||i.kind==='manual')).map(i=>i.id);
   bulkRemoveTag(ids,'sélectionnée(s)');
  };
  byId('editorRemoveTag').onclick=()=>bulkRemoveTag([...matchingEditableIds],'correspondant aux filtres actuels');
  function resetFilter(){selectedKey='';selectedKeys.clear();selectionAnchor='';visibleLimit=pageSize;closeDetail();render()}
  byId('editorScope').onchange=resetFilter;
  byId('editorSearchMode').onchange=resetFilter;
  byId('editorSearch').oninput=resetFilter;
  byId('editorWithoutTags').onchange=byId('editorPartialTags').onchange=resetFilter;
  for(const id of ['editorAmountMin','editorAmountMax'])byId(id).addEventListener('input',resetFilter);
  byId('editorAmountAbsolute').onchange=resetFilter;
  byId('editorClearRange').onclick=()=>{
   for(const id of ['editorAmountMin','editorAmountMax'])byId(id).value='';
   resetFilter();
  };
  // Filtre posé depuis un graphique : seules ces opérations restent visibles jusqu'à « Tout voir ».
  function renderIdFilter(){
   const banner=byId('editorIdFilter');if(!banner)return;
   banner.hidden=!idFilter;
   byId('editorIdFilterText').textContent=idFilter?`Filtré depuis ${idFilter.label} · ${idFilter.ids.size} opération(s)`:'';
  }
  function showIds(ids,label){
   idFilter={ids:new Set(ids),label:String(label||'une sélection')};
   selectedKey='';selectedKeys.clear();selectionAnchor='';visibleLimit=pageSize;closeDetail();renderIdFilter();render();
  }
  function clearIds(){idFilter=null;renderIdFilter();resetFilter()}
  if(byId('editorClearIdFilter'))byId('editorClearIdFilter').onclick=clearIds;
  return Object.freeze({render,showIds,clearIds,hasIdFilter:()=>!!idFilter});
 }
 return Object.freeze({version,ruleLabel,rulesTakenOn,mount,itemList,commaTags,selectKeys,parseEditorFilters,matchesEditorFilters,tagReview,matchesTagReview,tagSuggestions,sortItems,operationTotals,formatTotals,matchesTagStates});
});
