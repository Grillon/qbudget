// Interface navigateur, comportement et disposition.
'use strict';
const UI_VERSION='0.33.0';
globalThis.QBudgetUI=Object.freeze({version:UI_VERSION});
const $=id=>document.getElementById(id),KEY='qbudget-mvp-1',LAYOUT_KEY='qbudget-layout-v1';
$('appVersion').textContent='V'+QBudgetVersion.version;document.title='qbudget V'+QBudgetVersion.version+' — tableau de bord & éditeur';let model={rows:[],notes:{},references:{},rules:{},accounts:[],excludedAccounts:[],labelAssociations:[],tagCategories:QBudgetTags.defaults(),donutCategory:'',sunburstDepth:2,hierarchyView:'sunburst',excludeTransfersFromCharts:true,tagDefaultsVersion:QBudgetTags.defaultsVersion};let selected='';const selectedRowIds=new Set();let displayedEditableIds=[];let tableRowLimit=150;let editorApi=null;let chartSelection=null;let breakdownSnapshot=null;const currencyFormatter=new Intl.NumberFormat('fr-FR',{style:'currency',currency:'EUR'}),decimalFormatter=new Intl.NumberFormat('fr-FR');const amount=n=>currencyFormatter.format(n);const numeric=v=>{const x=String(v??'').trim().replace(/\s/g,'').replace(',','.');return x===''?null:Number.isFinite(Number(x))?Number(x):null};const dateStr=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;const asDate=s=>new Date(s+'T12:00:00');const today=dateStr(new Date());$('asof').value=today;
const views={pilotage:'viewDashboard',imports:'viewImports',editor:'viewEditor',analysis:'viewAnalysis',tools:'viewTools',settings:'viewSettings'};
const analysisTabs={expenses:'analysisExpenses',income:'analysisIncome',both:'analysisBoth'};
// Les vues Recettes réutilisent les cartes Dépenses / Répartition : même moteur, appliqué aux montants positifs.
// 0.24.0 : Analyser sur un seul écran. analysisPage = côté affiché : expenses, income ou both.
// Les anciens noms de pages restent acceptés (liens internes, tests) et sont ramenés à un côté.
const legacyAnalysisPages={breakdown:'expenses',incomeBreakdown:'income',flows:null,rows:null};
const analysisSideIds={expense:{sun:'sunburstChart',donut:'donutChart',title:'breakdownTitle',hidden:'donutHidden'},income:{sun:'sunburstIncomeChart',donut:'donutIncomeChart',title:'breakdownIncomeTitle',hidden:'donutIncomeHidden'}};
const visibleAnalysisSides=()=>analysisPage==='both'?['expense','income']:[analysisPage==='income'?'income':'expense'];
const donutHiddenBySide={expense:new Set(),income:new Set()},chartSnapshots=new Map();
let donutLinked=false,analysisExcludedIds=new Set(),lastDonutCategory='';
// Le moteur ventile les montants négatifs : les recettes lui sont présentées en miroir (même id, montant opposé).
const mirroredIncome=rows=>rows.filter(r=>Number(r.amount)>0).map(r=>({...r,amount:-Number(r.amount)}));
const settingsTabs={accounts:'settingsAccounts',rules:'settingsRules',files:'settingsFiles'};
// Classer : chaque tâche de classement a son onglet ; « Sans tags » est un journal pré-filtré.
const editorTabs={journal:'editorJournalTab',pending:'editorPendingTab',matches:'editorOpenBankMatches',transfers:'editorOpenTransfers',associations:'openLabelAssociations',categories:'editorCategoriesTab'};
const editorHosts={journal:'editorJournal',pending:'editorPendingHost',matches:'editorMatchesHost',transfers:'editorTransfersHost',associations:'editorAssociationsHost',categories:'editorCategoriesHost'};
let activeView='pilotage',analysisPage='expenses',settingsPage='accounts',editorPage='journal';
// horizonMode : nombre de mois de prévision après la date bancaire (0 = aucune, fin de mois), ou 'fixed' (Au saisi).
let followBankDate=true,horizonMode=1;
// Référentiel unique : une période et une sélection de tags partagées par Classer, Analyser et l'impact filtré du Pilotage.
// La date bancaire (dernière opération importée) sépare le réalisé de la prévision ; les soldes restent calculés sur tout l'historique.
const sharedFilter={tags:new Map(),combine:'any',compose:false};
let periodFromMode='12m';
const dayBefore=d=>dateStr(new Date(asDate(d).getTime()-86400000));
const dayAfter=d=>dateStr(new Date(asDate(d).getTime()+86400000));
function periodStartFor(mode,at){
 if(mode==='month')return at.slice(0,8)+'01';
 if(mode==='year')return at.slice(0,5)+'01-01';
 if(mode==='all')return '';
 return dayAfter(QBudgetEngine.addMonths(at,-12));
}
// Barre de temps unique : Du (début) et Au (fin). Au-delà de la date bancaire, la période est de la prévision ;
// #horizon (caché) en garde la fin pour les calculs de prévision : max(Au, date bancaire).
function refreshPeriod(){
 const at=$('asof').value||today;
 if(periodFromMode!=='fixed')$('periodFrom').value=periodStartFor(periodFromMode,at);
 for(const button of document.querySelectorAll('[data-period]'))button.setAttribute('aria-pressed',String(periodFromMode===button.dataset.period));
}
// Période validée : from vide = depuis le début ; to vide = date bancaire.
function analysisPeriod(){
 const at=$('asof').value||today,from=$('periodFrom').value,to=$('periodTo').value||at;
 const error=from&&!QBudgetEngine.validDate(from)?'Début de période invalide':!QBudgetEngine.validDate(to)?'Fin de période invalide':from&&from>to?'Début de période postérieur à la fin':'';
 return {from:error?'':from,to:error?at:to,at,error,forecast:!error&&to>at};
}
function sharedTagSelection(){
 const list=[...sharedFilter.tags.values()];
 return {include:list.filter(t=>t.state==='include').map(t=>t.tag),exclude:list.filter(t=>t.state==='exclude').map(t=>t.tag)};
}
function sharedFilterText(){
 const {include,exclude}=sharedTagSelection();
 if(!include.length&&!exclude.length)return '';
 return (include.length?'✓ '+include.join(sharedFilter.combine==='all'?' × ':' + '):'')+(include.length&&exclude.length?' ':'')+(exclude.length?'✕ '+exclude.join(', '):'')+(sharedFilter.compose&&include.length&&exclude.length?' (compositions acceptées)':'');
}
function setPeriod(from,to){
 periodFromMode=from?'fixed':'all';$('periodFrom').value=from||'';
 if(to){horizonMode='fixed';$('periodTo').value=to}
 refreshForecastDates();
}
function sharedFilterChanged(){clearChartSelection();clearBulkSelection();tableRowLimit=150;render()}
const readCsv=QBudgetEngine.readCsv;
let labelAssociationEditIndex=-1,labelAssociationPreviewLimit=100;
function initModel(){model.transferBacklog??=[];model.recurrenceBacklog??=[];model.rules??={};model.notes??={};model.references??={};model.rows??=[];model.accounts??=[];model.excludedAccounts??=[];model.tagCategories??=QBudgetTags.defaults();model.labelAssociations??=[];model.donutCategory??='';model.sunburstDepth??=2;model.hierarchyView=['sunburst','treemap'].includes(model.hierarchyView)?model.hierarchyView:'sunburst';model.excludeTransfersFromCharts??=true;model=QBudgetTags.normalizePersonalTag(QBudgetTags.upgradeCategories(model));}function save(){
 try{localStorage.setItem(KEY,JSON.stringify(model));$('storageWarning').hidden=true;return true}
 catch(e){$('storageWarning').textContent='Attention : stockage du navigateur indisponible. Les modifications restent en mémoire ; sauvegarde le budget avant de fermer la page.';$('storageWarning').hidden=false;return false}
}
// Le séparateur est autorisé dans un nom moderne. Seule une ancienne identité
// contenant explicitement banque + ancien compte prouve cette correspondance.
function migrateLegacyAccountNames(){
 const banks=new Set(model.rows.map(r=>r.bank).filter(Boolean)),aliases=new Map();
 for(const r of model.rows){
  const account=r.account,bank=r.bank;
  if(r.manual||!bank||typeof account!=='string'||!account.startsWith(bank+' · ')||banks.has(account))continue;
  const prefix=bank+'|'+account+'|'+r.date+'|';
  if(![r.id,r.legacyId].some(id=>typeof id==='string'&&id.startsWith(prefix)))continue;
  if(!aliases.has(account))aliases.set(account,new Set());aliases.get(account).add(bank);
 }
 const candidates=[...aliases].filter(([,targets])=>targets.size===1).map(([name,targets])=>[name,[...targets][0]]);
 const referenceTargets=new Map();
 for(const [name,bank] of candidates)if(Object.hasOwn(model.references,name)){if(!referenceTargets.has(bank))referenceTargets.set(bank,[]);referenceTargets.get(bank).push(name)}
 for(const [name,bank] of candidates){
  if(Object.hasOwn(model.references,name)){
   // Plusieurs références ne donnent aucun choix sûr : toutes sont conservées.
   if(Object.hasOwn(model.references,bank)||referenceTargets.get(bank).length!==1)continue;
   model.references[bank]=model.references[name];delete model.references[name];
  }
  for(const rule of Object.values(model.rules))if(rule.account===name)rule.account=bank;
  model.accounts=model.accounts.map(a=>a===name?bank:a);model.excludedAccounts=model.excludedAccounts.map(a=>a===name?bank:a);if(model.accountEntities&&Object.hasOwn(model.accountEntities,name)&&!Object.hasOwn(model.accountEntities,bank)){model.accountEntities={...model.accountEntities,[bank]:model.accountEntities[name]};delete model.accountEntities[name]}
 }
}

function load(){try{const s=localStorage.getItem(KEY);if(s)model=JSON.parse(s);initModel();migrateLegacyAccountNames();for(const r of model.rows){r.account=r.bank;r.balance=null}model=QBudgetEngine.reimportBankRows(model,model.rows,resolveBankIdentity);model=QBudgetAnnotations.reconcileClassification(model);showOrphanAnnotations()}catch(error){$('storageWarning').textContent='Chargement : '+error.message+' Les données en mémoire restent exportables.';$('storageWarning').hidden=false}finally{initModel()}}function accounts(){return QBudgetEngine.accountNames(model)};function key(r){return r.bank}function inAccount(){return model.rows.filter(r=>!selected||key(r)===selected)}function aggregateRows(){const allowed=new Set(selected?[selected]:QBudgetEngine.includedAccountNames(model));return model.rows.filter(r=>allowed.has(key(r)))}function notes(r){return model.notes[r.id]||{}}
function renderModuleVersions(){const entries=[['Interface',QBudgetUI.version],['Courbes historiques',QBudgetHistoryPlot.version],['Moteur',QBudgetEngine.version],['Tags & lots',QBudgetTags.version],['Normalisation',QBudgetNormalize.version],['Sélection graphique',QBudgetVisualSelect.version],['Annotations',QBudgetAnnotations.version],['Archives de récurrences',QBudgetRecurrences.version],['Détection de transferts',QBudgetTransfers.version],['Éditeur',QBudgetEditor.version]];const host=$('modulesVersions');host.replaceChildren();for(const [name,v] of entries){const node=document.createElement('span');node.textContent=name+' · v'+v;host.append(node)}$('modulesVersionSummary').textContent=entries.map(([n,v])=>n+' '+v).join(' · ')}
function renderAccounts(){const list=accounts();$('account').replaceChildren(new Option('Tous les comptes',''),...list.map(a=>new Option(a,a)));if(selected&&!list.includes(selected))selected='';$('account').value=selected;const ref=model.references[selected];$('refBalance').value=ref?.balance??'';$('refDate').value=ref?.date??'';$('saveRef').disabled=!selected;const ma=$('manualAccount'),previous=ma.value;ma.replaceChildren(new Option('À attribuer (file d’attente)',''),...list.map(a=>new Option(a,a)));ma.value=list.includes(previous)?previous:(selected||list[0]||'');
 const toggles=$('accountToggles');toggles.replaceChildren();const excluded=new Set(model.excludedAccounts);
 for(const name of list){const label=document.createElement('label');label.className='account-toggle'+(excluded.has(name)?' excluded':'');label.title='Activé : inclus dans le cumul global. Désactivé : visible séparément sur le graphique.';
  const input=document.createElement('input');input.type='checkbox';input.checked=!excluded.has(name);input.setAttribute('aria-label','Inclure '+name+' dans le cumul global');input.onchange=()=>{const set=new Set(model.excludedAccounts);if(input.checked)set.delete(name);else set.add(name);model.excludedAccounts=[...set].sort();save();render()};label.append(input,document.createTextNode(name));toggles.append(label)}
 renderAccountEntities(list);
}
// 0.26.0 : Entité déduite du compte, tag de repli (voir docs/pilotage-sasu.md).
function renderAccountEntities(list){
 const host=$('accountEntities');host.replaceChildren();
 const category=(model.tagCategories||[]).find(c=>c.name==='Entité'&&c.source!=='type');
 if(!category||!category.tags.length){const p=document.createElement('p');p.className='mutednote';p.textContent='Aucune catégorie « Entité » dans le dictionnaire.';host.append(p);return}
 if(!list.length){const p=document.createElement('p');p.className='mutednote';p.textContent='Aucun compte pour l’instant.';host.append(p);return}
 const current=model.accountEntities||{};
 for(const name of list){
  const label=document.createElement('label');label.className='field account-entity';label.append(document.createTextNode(name));
  const select=document.createElement('select');select.dataset.account=name;select.setAttribute('aria-label','Entité du compte '+name);
  select.append(new Option('Aucune (tague à la main)',''),...category.tags.map(tag=>new Option(tag,tag)));
  const value=current[name]||'';select.value=category.tags.find(tag=>tag.toLocaleLowerCase('fr')===value.toLocaleLowerCase('fr'))||'';
  select.onchange=()=>{const next={...(model.accountEntities||{})};if(select.value)next[name]=select.value;else delete next[name];model.accountEntities=next;save();render()};
  label.append(select);host.append(label);
 }
}
function historicBalance(rows,on){return QBudgetEngine.totalBalance(model,on,selected)}
function shiftDate(iso,frequency,k){return QBudgetEngine.shiftDate(iso,frequency,k)}
function recurrenceEvents(rows,start,end){return QBudgetEngine.recurrenceEvents(model,start,end,selected)}
function uid(){return crypto.randomUUID?crypto.randomUUID():'id-'+Date.now()+'-'+Math.random().toString(36).slice(2)}
function normalizedLabel(label){return String(label||'').trim().replace(/\s+/g,' ').toLocaleLowerCase('fr')}
function connectRule(r){
  const n=notes(r),current=model.rules[n.ruleId];
  if(current){alert('Cette opération est déjà liée à la récurrence « '+current.desc+' ».');return}
  if(QBudgetEngine.isFloating(r)){alert('Attribue une date avant de créer une récurrence.');return}
  const matches=Object.values(model.rules).filter(q=>q.account===key(r)&&normalizedLabel(q.desc)===normalizedLabel(r.desc));
  // Une récurrence ne tombe qu'une fois par jour : une règle déjà liée à une opération de cette date ne peut pas reprendre celle-ci.
  const taken=QBudgetEditor.rulesTakenOn(model,r.date,r.id),free=matches.filter(q=>!taken.has(q.id));
  const attach=rule=>{
   if(r.date>=(rule.anchor||rule.start)){rule.anchor=r.date;rule.amount=r.amount}
   model.notes[r.id]={...notes(r),type:'recurrent',ruleId:rule.id};save();render();
  };
  const create=(note='',frequency='mensuel')=>{
   const dialog=$('ruleDialog');
   $('ruleDialogDescription').textContent='« '+r.desc+' » · '+key(r)+' · '+amount(r.amount);
   $('ruleDialogNote').textContent=note;$('ruleDialogNote').hidden=!note;
   $('newRuleFrequency').value=frequency;
   dialog.onclose=()=>{
    if(dialog.returnValue!=='confirm')return;
    const f=$('newRuleFrequency').value;
    if(!['quotidien','hebdomadaire','mensuel','trimestriel','semestriel','annuel'].includes(f))return;
    const id=uid();model.rules[id]={id,account:key(r),desc:r.desc,amount:r.amount,frequency:f,start:r.date,anchor:r.date,end:''};
    model.notes[r.id]={...notes(r),type:'recurrent',ruleId:id};save();render();
   };
   dialog.returnValue='';dialog.showModal();
  };
  if(!matches.length){create();return}
  if(!free.length){
   const twin=matches[0];
   create(`Une récurrence « ${twin.desc} » a déjà une opération le ${displayDate(r.date)} : ce deuxième paiement identique aura sa propre récurrence.`,twin.frequency||'mensuel');
   return;
  }
  // Choix explicite : rattacher à une récurrence existante ou en créer une de plus.
  const dialog=$('ruleChoiceDialog'),host=$('ruleChoiceOptions');host.replaceChildren();
  $('ruleChoiceText').textContent=`« ${r.desc} » · ${key(r)} · ${displayDate(r.date)} · ${amount(r.amount)}. Est-ce le même paiement qu’une récurrence existante, ou un paiement de plus ?`;
  const option=(title,detail,action)=>{const b=document.createElement('button');b.type='button';b.className='secondary';b.append(title);const small=document.createElement('small');small.textContent=detail;b.append(small);b.onclick=()=>{dialog.close();action()};host.append(b)};
  // Des récurrences jumelles (même libellé, même jour, mêmes liens) sont interchangeables : un seul bouton.
  const byLabel=new Map();for(const rule of free){const label=QBudgetEditor.ruleLabel(model,rule);if(!byLabel.has(label))byLabel.set(label,[]);byLabel.get(label).push(rule)}
  for(const [label,rules] of byLabel)option('C’est le même paiement : rattacher',label+(rules.length>1?` (${rules.length} récurrences identiques)`:''),()=>attach(rules[0]));
  option('C’est un paiement de plus : nouvelle récurrence',matches.length-free.length?'Une récurrence de ce libellé a déjà une opération ce jour-là.':'Une récurrence de plus, avec le même libellé, sera créée.',()=>create('',free[0].frequency||'mensuel'));
  $('ruleChoiceCancel').onclick=()=>dialog.close();
  dialog.showModal();$('ruleChoiceCancel').focus();// aucun choix par défaut : Entrée ne rattache pas
}
function renderRuleForm(){const select=$('newRuleAccount'),current=select.value||selected;select.replaceChildren();for(const name of QBudgetEngine.accountNames(model))select.add(new Option(name,name));if(current&&[...select.options].some(o=>o.value===current))select.value=current;$('addRule').disabled=!select.options.length}
function addRuleFromForm(){
 const account=$('newRuleAccount').value,desc=$('newRuleDesc').value.trim(),value=numeric($('newRuleAmount').value),frequency=$('newRuleFreq').value,anchor=$('newRuleAnchor').value,end=$('newRuleEnd').value;
 if(!account||!desc||value===null||!QBudgetEngine.validDate(anchor)){alert('Renseigne le compte, le libellé, le montant et la première échéance.');return false}
 if(end&&(!QBudgetEngine.validDate(end)||end<anchor)){alert('La date de fin doit suivre la première échéance.');return false}
 const id=uid();model.rules[id]={id,account,desc,amount:value,frequency,start:anchor,anchor,end};
 for(const field of ['newRuleDesc','newRuleAmount','newRuleAnchor','newRuleEnd'])$(field).value='';
 save();render();return true;
}
// 0.26.2 : mission au TJM, factures et TVA prévues (calcul dans le moteur).
const monthNames=new Intl.DateTimeFormat('fr-FR',{month:'long',year:'numeric'});
const monthLabel=key=>monthNames.format(new Date(key+'-15T12:00:00'));
const paymentModeLabels={net:'jours après la facture',fin_de_mois:'jours fin de mois',fin_de_mois_puis:'fin de mois +'};
const toMonthKey=text=>{const m=String(text||'').trim().match(/^(\d{1,2})\s*\/\s*(\d{4})$/);if(!m)return '';const mo=Number(m[1]);return mo>=1&&mo<=12?`${m[2]}-${String(mo).padStart(2,'0')}`:null};
const fromMonthKey=key=>key?key.slice(5)+'/'+key.slice(0,4):'';
function renderMission(){
 const m=model.mission,accounts=QBudgetEngine.accountNames(model),sel=$('missionAccount'),prev=sel.value;
 sel.replaceChildren(...accounts.map(a=>new Option(a,a)));
 if(m){
  $('missionLabel').value=m.label;sel.value=m.account;$('missionTjm').value=m.tjm;$('missionVatRate').value=m.vatRate;$('missionInvoiceDay').value=m.invoiceDay;
  $('missionPaymentDays').value=m.paymentDays;$('missionPaymentMode').value=m.paymentMode;$('missionCovers').value=m.covers;$('missionTags').value=(m.tags||[]).join(', ');$('missionStart').value=fromMonthKey(m.start);$('missionEnd').value=fromMonthKey(m.end);
  $('missionDefaultDays').value=m.defaultDays==='ouvres'?'':m.defaultDays;$('missionVatFrequency').value=m.vatFrequency;$('missionVatDay').value=m.vatDay;
 }else{
  sel.value=accounts.includes(prev)?prev:(accounts[0]||'');
 }
 $('deleteMission').hidden=!m;
 const body=$('missionSchedule');body.replaceChildren();
 if(!m){$('missionStatus').textContent=$('missionStatus').dataset.keep?$('missionStatus').textContent:'Aucune mission : renseigne le TJM, le premier mois travaillé, le jour d’émission, la règle de paiement et le jour de versement de la TVA.';delete $('missionStatus').dataset.keep;return}
 const at=$('asof').value||today,first=QBudgetEngine.addMonths(at,-3).slice(0,7);
 const schedule=QBudgetEngine.missionSchedule(model,QBudgetEngine.addMonths(at,12).slice(0,7)).filter(i=>i.month>=first);
 for(const inv of schedule.slice(0,18)){
  const tr=document.createElement('tr');tr.dataset.month=inv.month;
  const cell=(text,cls)=>{const td=document.createElement('td');td.textContent=text;if(cls)td.className=cls;tr.append(td);return td};
  cell(monthLabel(inv.month));
  const daysCell=cell(''),input=document.createElement('input');input.type='number';input.min='0';input.max='31';input.step='0.5';input.value=inv.days;
  input.setAttribute('aria-label','Jours facturés en '+monthLabel(inv.month));
  if(Object.hasOwn(m.days,inv.month))input.classList.add('is-custom');
  input.onchange=()=>{const days={...m.days},raw=input.value.trim();if(raw==='')delete days[inv.month];else days[inv.month]=Number(raw);try{model.mission=QBudgetEngine.validateMission({...m,days});save();render()}catch(error){$('missionStatus').textContent=error.message}};
  daysCell.append(input);
  cell(tableDate(inv.invoiceDate));cell(tableDate(inv.paymentDate));cell(amount(inv.ht),'right');cell(amount(inv.vat),'right');cell(amount(inv.ttc),'right');
  body.append(tr);
 }
 $('missionStatus').textContent=`${m.label} · ${amount(m.tjm)} HT par jour · paiement ${m.paymentMode==='fin_de_mois_puis'?'fin de mois + '+m.paymentDays+' j':m.paymentDays+' '+paymentModeLabels[m.paymentMode]} · ${m.defaultDays==='ouvres'?'jours ouvrés, fériés retirés':m.defaultDays+' j par mois'} · ${m.end?'jusqu’à '+monthLabel(m.end):'sans fin'}. Un nombre de jours modifié (congés) est mis en évidence ; vide = valeur par défaut.`;
}
$('saveMission').onclick=()=>{
 const start=toMonthKey($('missionStart').value),end=toMonthKey($('missionEnd').value);
 if(!start){$('missionStatus').textContent='Premier mois travaillé attendu au format MM/AAAA.';return}
 if(end===null){$('missionStatus').textContent='Dernier mois travaillé attendu au format MM/AAAA, ou vide.';return}
 const raw=$('missionDefaultDays').value.trim();
 try{
  model.mission=QBudgetEngine.validateMission({label:$('missionLabel').value,account:$('missionAccount').value,tjm:$('missionTjm').value,vatRate:$('missionVatRate').value,invoiceDay:$('missionInvoiceDay').value,paymentDays:$('missionPaymentDays').value,covers:$('missionCovers').value,start,end,defaultDays:raw===''?'ouvres':raw,vatFrequency:$('missionVatFrequency').value,vatDay:$('missionVatDay').value,paymentMode:$('missionPaymentMode').value,tags:$('missionTags').value.split(',').map(t=>t.trim()).filter(Boolean),days:model.mission?.days||{}});
  save();render();
 }catch(error){$('missionStatus').textContent='Mission non enregistrée : '+error.message}
};
$('deleteMission').onclick=()=>{if(!confirm('Supprimer la mission ? Ses factures et sa TVA prévues disparaissent des prévisions ; aucune opération n’est modifiée.'))return;delete model.mission;$('missionStatus').textContent='Mission supprimée.';$('missionStatus').dataset.keep='1';save();render()};
// 0.28.0 : forfait repas — réglage (Récurrences) et comparaison (Pilotage) ; calcul dans le moteur.
function fillAccounts(select,first){const accounts=QBudgetEngine.accountNames(model),prev=select.value;select.replaceChildren(new Option(first,''),...accounts.map(a=>new Option(a,a)));select.value=accounts.includes(prev)?prev:''}
function saveMeals(next,status){try{model.meals=QBudgetEngine.validateMeals(next);save();render();if(status)$('mealsStatus').textContent=status}catch(error){$('mealsStatus').textContent='Non enregistré : '+error.message}}
function renderMeals(){
 const meals=model.meals,status=$('mealsStatus');
 fillAccounts($('mealsPersonalAccount'),'Aucun : comparaison seule');fillAccounts($('mealsCompanyAccount'),'Aucun');
 $('deleteMeals').hidden=$('mealsWork').hidden=!meals;
 if(!meals){if(!status.dataset.keep)status.textContent='Aucun forfait : renseigne le montant par jour, le premier mois et les tags qui désignent tes repas.';delete status.dataset.keep;return}
 const last=meals.rates.at(-1);
 $('mealsAmount').value=decimalFormatter.format(last.amount);$('mealsFrom').value=fromMonthKey(last.from);$('mealsTags').value=meals.tags.join(', ');
 $('mealsPersonalAccount').value=meals.personalAccount;$('mealsCompanyAccount').value=meals.companyAccount;$('mealsDelay').value=meals.delay||'';
 status.textContent=(meals.personalAccount?`Versé sur ${meals.personalAccount}${meals.companyAccount?' par '+meals.companyAccount:''}.`:'Comparaison seule : aucun remboursement prévu.')+' Pour un nouveau montant, change aussi « À partir de » : les mois passés gardent l’ancien.';
 const rates=$('mealsRates');rates.replaceChildren();
 for(const r of meals.rates){const li=document.createElement('li');li.append(`${amount(r.amount)} par jour à partir de ${monthLabel(r.from)}`);if(meals.rates.length>1){const del=document.createElement('button');del.type='button';del.className='secondary';del.textContent='Retirer';del.onclick=()=>saveMeals({...model.meals,rates:model.meals.rates.filter(x=>x.from!==r.from)});li.append(del)}rates.append(li)}
 const at=$('asof').value||today,from=QBudgetEngine.addMonths(at,-3).slice(0,7),body=$('mealsSchedule');body.replaceChildren();
 for(const p of QBudgetEngine.mealSchedule(model,QBudgetEngine.addMonths(at,12).slice(0,7)).filter(p=>p.period>=from)){
  const tr=document.createElement('tr');tr.dataset.month=p.period;const cell=(text,cls)=>{const td=document.createElement('td');td.textContent=text;if(cls)td.className=cls;tr.append(td);return td};
  cell(monthLabel(p.period));const input=document.createElement('input');input.type='number';input.min='0';input.max='31';input.step='0.5';input.value=p.days;input.setAttribute('aria-label','Jours de déplacement en '+monthLabel(p.period));input.classList.toggle('is-custom',p.custom);
  input.onchange=()=>{const days={...model.meals.days};if(input.value.trim()==='')delete days[p.period];else days[p.period]=input.value;saveMeals({...model.meals,days})};
  cell('').append(input);cell(amount(p.rate),'right');cell(amount(p.amount),'right');cell(meals.personalAccount?tableDate(p.paymentDate):'—');body.append(tr);
 }
}
$('saveMeals').onclick=()=>{
 const from=toMonthKey($('mealsFrom').value);if(!from){$('mealsStatus').textContent='Premier mois du forfait attendu au format MM/AAAA.';return}
 saveMeals({rates:[...(model.meals?.rates||[]).filter(r=>r.from!==from),{from,amount:$('mealsAmount').value}],tags:$('mealsTags').value.split(','),personalAccount:$('mealsPersonalAccount').value,companyAccount:$('mealsCompanyAccount').value,delay:$('mealsDelay').value.trim()||0,days:model.meals?.days||{}});
};
$('addMealsMonth').onclick=()=>{const month=toMonthKey($('mealsMonth').value);if(!month){$('mealsStatus').textContent='Mois attendu au format MM/AAAA.';return}saveMeals({...model.meals,days:{...model.meals.days,[month]:$('mealsMonthDays').value}})};
$('deleteMeals').onclick=()=>{if(!confirm('Supprimer le forfait repas ? Aucune opération n’est modifiée.'))return;delete model.meals;for(const id of ['mealsAmount','mealsFrom','mealsTags','mealsDelay'])$(id).value='';$('mealsStatus').textContent='Forfait repas supprimé.';$('mealsStatus').dataset.keep='1';save();render()};
$('openMeals').onclick=()=>{showView('settings','rules');$('mealsCard').scrollIntoView({block:'start'})};
// Bloc de chiffres du Pilotage : titre, puis libellé / valeur / classe / note.
function figureBlock(title,rows,data={}){
 const section=document.createElement('section');section.className='treasury';Object.assign(section.dataset,data);const h=document.createElement('h3');h.textContent=title;const dl=document.createElement('dl');
 for(const [label,value,cls,note] of rows){const dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=label;dd.textContent=value;if(cls)dd.className=cls;if(note){const small=document.createElement('small');small.textContent=note;dd.append(small)}dl.append(dt,dd)}
 section.append(h,dl);return section;
}
// 0.32.0 : TVA d'une opération, saisie en montant ou en taux ; vider le champ rétablit la valeur importée.
function setVat(r,text){
 const value=QBudgetEngine.parseVat(text,r.amount),next={...notes(r)};
 if(value===null||value===r.vat)delete next.vat;else next.vat=value;
 if(Object.keys(next).length)model.notes[r.id]=next;else delete model.notes[r.id];
 save();
}
function vatInput(r){
 const input=document.createElement('input'),shown=()=>{const v=QBudgetEngine.vatOf(model,r);return v===null?'':decimalFormatter.format(v)};
 input.className='vat-input';input.value=shown();input.placeholder='3,60 ou 20 %';input.title='Montant de TVA ou taux ; 0 = pas de TVA à récupérer';input.setAttribute('aria-label','TVA de '+(r.desc||'l’opération'));
 input.addEventListener('change',()=>{try{setVat(r,input.value)}catch(error){alert(error.message);input.value=shown();return}render()});
 return input;
}
function renderVat(){
 const at=$('asof').value||today,s=QBudgetEngine.vatStatement(model,at,$('horizon').value||at),host=$('vatSummary'),body=$('vatPeriods'),missing=$('vatMissing'),status=$('vatStatus');
 host.replaceChildren();body.replaceChildren();missing.replaceChildren();
 $('vatStartDate').value=model.vat?.startDate||'';$('vatStartCredit').value=model.vat?.startCredit?decimalFormatter.format(model.vat.startCredit):'';$('deleteVat').hidden=!model.vat;
 $('vatPeriodsWrap').hidden=!s.periods.length;$('vatMissingWrap').hidden=!s.missing.length;
 if(!s.company.length&&!s.periods.length){$('vatMissingWrap').hidden=true;status.textContent='Aucun compte de société connu : renseigne la mission, ou l’Entité des comptes et celle du CCA. Tes opérations perso restent ignorées.';return}
 const monthly=s.frequency==='mensuel',name=p=>monthly?monthLabel(p.start.slice(0,7)):`${monthLabel(p.start.slice(0,7))} à ${monthLabel(p.end.slice(0,7))}`;
 status.textContent=(s.company.length?'Comptes de la société : '+s.company.join(' · ')+'. ':'')+(s.startDate?'Opérations comptées à partir du '+displayDate(s.startDate)+'. ':'')+(model.mission?'':'Sans mission réglée, aucun versement n’est ajouté aux prévisions. ')+'La TVA des dépenses récurrentes à venir n’est pas estimée.';
 const current=s.periods.find(p=>p.start<=at&&p.end>=at),next=s.periods.find(p=>p.payable>0&&(p.dueDate||p.end)>at),past=s.periods.filter(p=>p.end<at),credit=current?current.credit:past.length?past[past.length-1].credit:s.startCredit;
 if(current)host.append(figureBlock(monthly?'Mois en cours':'Trimestre en cours',[['Collectée',amount(current.collected)],['Récupérable',amount(current.deductible)]],{vat:'current'}));
 host.append(figureBlock('À prévoir',[['Prochain versement',amount(next?.payable||0),'',next?(next.dueDate?'Le '+displayDate(next.dueDate):name(next)):'Rien à verser sur la période'],['Crédit reporté',amount(credit)]],{vat:'next'}));
 for(const p of [...s.periods].reverse()){
  const tr=document.createElement('tr');tr.dataset.period=p.period;const cell=(text,cls)=>{const td=document.createElement('td');td.textContent=text;if(cls)td.className=cls;tr.append(td)};
  cell(name(p));for(const v of [p.collected,p.deductible,p.creditUsed,p.payable,p.credit])cell(amount(v),'right');cell(p.payable&&p.dueDate?tableDate(p.dueDate):'—');body.append(tr);
 }
 $('vatMissingTitle').textContent=`TVA à renseigner · ${s.missing.length} opération${s.missing.length>1?'s':''}`;
 $('openVatMissing').onclick=()=>{editorApi?.showIds(s.missing.map(i=>i.id),'TVA à renseigner');showView('editor','journal')};
 const rows=new Map(model.rows.map(r=>[r.id,r]));
 for(const item of s.missing.slice(0,30)){
  const tr=document.createElement('tr');tr.dataset.id=item.id;for(const [text,cls] of [[tableDate(item.date)],[item.desc],[item.bank],[amount(item.amount),'right']]){const td=document.createElement('td');td.textContent=text;if(cls)td.className=cls;tr.append(td)}
  const td=document.createElement('td');td.append(vatInput(rows.get(item.id)));tr.append(td);missing.append(tr);
 }
}
$('saveVat').onclick=()=>{try{model.vat=QBudgetEngine.validateVat({startDate:$('vatStartDate').value,startCredit:$('vatStartCredit').value})||undefined;save();render()}catch(error){$('vatStatus').textContent='Départ non enregistré : '+error.message}};
$('deleteVat').onclick=()=>{delete model.vat;save();render()};
function renderMealComparison(){
 const c=QBudgetEngine.mealComparison(model,$('asof').value||today,$('horizon').value),host=$('mealsSummary'),body=$('mealsCompare'),status=$('mealsCompareStatus');
 host.replaceChildren();body.replaceChildren();$('mealsCompareWrap').hidden=!c?.months.length;
 if(!c){status.textContent='Compare ce que tes repas te coûtent avec le forfait versé par la société. Aucun forfait réglé.';return}
 status.textContent=`Repas : opérations taguées ${model.meals.tags.join(', ')}, hors comptes de la société, avoirs déduits. `+(c.average===null?'Aucun mois complet importé : pas d’estimation des mois à venir.':`Mois à venir estimés à la moyenne de tes ${c.averageMonths} dernier(s) mois complet(s).`)+(c.months.length?'':' Le forfait commence après la fin de période : allonge la prévision.');
 const value=v=>v===null?'Indisponible':amount(v),negative=v=>v!==null&&v<0?'is-negative':'';
 if(c.average!==null)host.append(figureBlock('Mes repas',[['Par mois en moyenne',amount(c.average)]],{meals:'average'}));
 for(const [key,title,t] of [['done','Mois terminés',c.done],['upcoming','Mois à venir (estimation)',c.upcoming]])if(t.months)host.append(figureBlock(title,[['Forfait',amount(t.amount),'',decimalFormatter.format(t.days)+' jours'],['Repas payés',value(t.cost)],['Écart',value(t.gap),negative(t.gap),t.gap===null?'':t.gap<0?'Le forfait ne couvre pas tes repas':'Le forfait couvre tes repas']],{meals:key}));
 for(const p of [...c.months].reverse()){
  const tr=document.createElement('tr');tr.dataset.month=p.period;tr.dataset.state=p.state;const cell=(text,cls)=>{const td=document.createElement('td');td.textContent=text;if(cls)td.className=cls;tr.append(td)};
  cell(monthLabel(p.period)+(p.state==='en_cours'?' (mois en cours, partiel)':p.state==='estime'?' (estimation)':''));cell(decimalFormatter.format(p.days),'right');cell(amount(p.amount),'right');
  cell(value(p.cost)+(p.reimbursable?` + ${amount(p.reimbursable)} en notes de frais`:''),'right');cell(value(p.gap),'right'+(p.gap<0?' is-due':''));body.append(tr);
 }
}
// 0.29.0 : scénarios comparés au budget actuel (calcul dans le moteur, aucune prévision modifiée).
let editedScenario='';
function parseLeave(text){
 const leave={};
 for(const part of text.split(/[,;]/).map(x=>x.trim()).filter(Boolean)){
  const m=part.match(/^(\d{1,2}\s*\/\s*\d{4})\s*:\s*(\d+(?:\.\d+)?)\s*j?$/),month=m&&toMonthKey(m[1]);
  if(!month)throw Error('Congés attendus sous la forme 08/2027 : 10, 12/2027 : 5');
  leave[month]=(leave[month]||0)+Number(m[2]);
 }
 return leave;
}
function fillScenario(x){
 editedScenario=x?.id||'';$('scenarioName').value=x?.name||'';$('scenarioEnd').value=fromMonthKey(x?.missionEnd);$('scenarioLeave').value=Object.entries(x?.leave||{}).map(([m,d])=>fromMonthKey(m)+' : '+d).join(', ');
 for(const box of $('scenarioRules').querySelectorAll('input'))box.checked=!!x?.stopRules.includes(box.value);
 $('scenarioFormTitle').textContent=x?'Modifier « '+x.name+' »':'+ Ajouter un scénario';$('cancelScenario').hidden=!x;$('scenarioForm').open=!!x;
}
function renderScenarios(){
 const list=model.scenarios||[],host=$('scenarioList'),at=$('asof').value||today,until=addMonths(at,Number($('scenarioMonths').value)),rules=Object.values(model.rules||{});
 const checked=new Set([...$('scenarioRules').querySelectorAll('input:checked')].map(x=>x.value));
 $('scenarioRules').replaceChildren(...rules.map(r=>{const label=document.createElement('label'),box=document.createElement('input');box.type='checkbox';box.value=r.id;box.checked=checked.has(r.id);label.append(box,` ${r.desc} · ${r.account}`);return label}));
 $('scenarioRulesWrap').hidden=!rules.length;host.replaceChildren();
 $('scenarioStatus').textContent=(list.length?`Comparaison du ${displayDate(at)} au ${displayDate(until)}.`:'Aucun scénario enregistré.')+(model.mission?'':' Aucune mission réglée (Réglages › Récurrences) : seules les récurrences choisies peuvent changer.');
 const value=v=>v===null?'Indisponible':amount(v);
 for(const x of list){
  const section=document.createElement('section');section.className='scenario';section.dataset.scenario=x.id;
  const h=document.createElement('h3');h.textContent=x.name;const info=document.createElement('p');info.className='mutednote';
  const stopped=x.stopRules.map(id=>model.rules[id]?.desc).filter(Boolean);
  info.textContent=[x.missionEnd?'Dernier mois travaillé : '+monthLabel(x.missionEnd):'',...Object.entries(x.leave).map(([m,d])=>`${decimalFormatter.format(d)} j de congés en ${monthLabel(m)}`),stopped.length?'S’arrêtent aussi : '+stopped.join(', '):''].filter(Boolean).join(' · ');
  const table=document.createElement('table'),head=document.createElement('tr'),body=document.createElement('tbody'),thead=document.createElement('thead');
  for(const [t,c] of [['Trésorerie'],['Fin de période'],['Avec le scénario'],['Écart'],['Point bas'],['Point bas avec le scénario']].map((v,i)=>[v[0],i?'right':''])){const th=document.createElement('th');th.textContent=t;th.className=c;head.append(th)}thead.append(head);
  const line=(cells,key)=>{const tr=document.createElement('tr');tr.dataset.entity=key;cells.forEach(([text,negative],i)=>{const td=document.createElement('td');td.textContent=text;td.className=(i?'right':'')+(negative?' is-due':'');tr.append(td)});body.append(tr)};
  const c=QBudgetEngine.compareScenario(model,x,at,until),low=v=>[v.minimum===null?'Indisponible':`${amount(v.minimum)} le ${tableDate(v.minimumDate)}`,v.minimum<0];
  for(const t of c.treasuries)line([[t.all?'Tous les comptes':t.entity||'Sans entité'],[value(t.before.closing),t.before.closing<0],[value(t.after.closing),t.after.closing<0],[value(t.gap),t.gap<0],low(t.before),low(t.after)],t.entity);
  if(c.cca)line([['CCA (dû par la société)'],[value(c.cca.before)],[value(c.cca.after)],[value(Math.round((c.cca.after-c.cca.before)*100)/100)],['—'],['—']],'cca');
  table.append(thead,body);const wrap=document.createElement('div');wrap.className='tablewrap';wrap.append(table);
  const edit=document.createElement('button'),del=document.createElement('button');edit.type=del.type='button';edit.className='secondary';del.className='warn';edit.textContent='Modifier';del.textContent='Supprimer';
  edit.onclick=()=>{fillScenario(x);$('scenarioName').focus()};del.onclick=()=>{if(!confirm('Supprimer le scénario « '+x.name+' » ?'))return;model.scenarios=model.scenarios.filter(s=>s.id!==x.id);if(editedScenario===x.id)fillScenario();save();render()};
  section.append(h,info,wrap,edit,' ',del);host.append(section);
 }
}
$('scenarioMonths').onchange=()=>renderScenarios();
$('cancelScenario').onclick=()=>fillScenario();
$('saveScenario').onclick=()=>{
 try{
  const missionEnd=toMonthKey($('scenarioEnd').value);if(missionEnd===null)throw Error('Dernier mois travaillé attendu au format MM/AAAA');
  const next={id:editedScenario||uid(),name:$('scenarioName').value,missionEnd,leave:parseLeave($('scenarioLeave').value),stopRules:[...$('scenarioRules').querySelectorAll('input:checked')].map(x=>x.value)},list=model.scenarios||[];
  model.scenarios=QBudgetEngine.validateScenarios(editedScenario?list.map(x=>x.id===editedScenario?next:x):[...list,next]);fillScenario();save();render();
 }catch(error){$('scenarioStatus').textContent='Scénario non enregistré : '+error.message}
};
function renderRules(){renderRuleForm();const tbody=$('rules');tbody.replaceChildren();for(const r of Object.values(model.rules).filter(r=>!selected||r.account===selected)){const tr=document.createElement('tr');const cell=t=>{const td=document.createElement('td');td.textContent=t;tr.append(td);return td};cell(r.account);cell(r.desc);cell(r.amountMode==='moyenne3'?amount(QBudgetEngine.ruleAmount(model,r.id,$('asof').value))+' · moyenne des 3 dernières':amount(r.amount));const f=document.createElement('select');for(const name of ['quotidien','hebdomadaire','mensuel','trimestriel','semestriel','annuel'])f.add(new Option(name,name));f.value=r.frequency;f.onchange=()=>{r.frequency=f.value;save()};let td=cell('');td.append(f);const anchor=document.createElement('input');anchor.type='date';anchor.value=r.anchor;anchor.onchange=()=>{if(anchor.value){r.anchor=anchor.value;save()}};td=cell('');td.append(anchor);const fin=document.createElement('input');fin.type='date';fin.value=r.end||'';fin.onchange=()=>{r.end=fin.value;save()};td=cell('');td.append(fin);const del=document.createElement('button');del.className='warn';del.textContent='Supprimer';del.onclick=()=>{if(!confirm('Supprimer cette récurrence (les opérations restent conservées) ?'))return;delete model.rules[r.id];for(const n of Object.values(model.notes))if(n.ruleId===r.id){delete n.ruleId;n.type='ponctuel'}save();render()};td=cell('');td.append(del);tbody.append(tr)}}
// L’horizon du tableau de bord finit toujours à la fin du mois cible.
function addMonths(iso,n){const target=new Date(QBudgetEngine.addMonths(iso,n)+'T12:00:00Z');target.setUTCMonth(target.getUTCMonth()+1,0);return target.toISOString().slice(0,10)}
function latestBankDate(){
 const scope=new Set(selected?[selected]:QBudgetEngine.includedAccountNames(model));
 let latest='';
 for(const row of model.rows){
  if(row.manual||row.forecast||row.nature==='planned'||!scope.has(row.bank)||!Number(row.amount))continue;
  if(QBudgetEngine.validDate(row.date)&&row.date>latest)latest=row.date;
 }
 return latest;
}
function refreshForecastDates(){
 const start=$('asof'),end=$('horizon'),oldStart=start.value,oldEnd=end.value;
 if(followBankDate)start.value=latestBankDate()||today;
 const date=start.value||today;
 // Au : fin du mois, N mois après la date bancaire (0 = la date bancaire elle-même), sauf date saisie.
 if(typeof horizonMode==='number')$('periodTo').value=horizonMode>0?addMonths(date,horizonMode):date;
 else if(!QBudgetEngine.validDate($('periodTo').value))$('periodTo').value=addMonths(date,1);
 const to=$('periodTo').value;end.value=to>date?to:date;
 if(start.value!==oldStart)$('auditAt').value=start.value;
 if(end.value!==oldEnd)$('auditUntil').value=end.value;
 $('useBankDate').hidden=followBankDate;
 updateHorizonShortcuts();
 refreshPeriod();
}
function plotLayout(extra={}){return {separators:QBudgetPlotlyFr.separators,paper_bgcolor:'#fff',plot_bgcolor:'#fff',font:{family:'system-ui, sans-serif',color:'#334155',size:12},margin:{l:65,r:20,t:24,b:46},...extra}}
function curveFor(account,at,end){
 const rows=model.rows.filter(r=>r.bank===account&&!QBudgetEngine.isFloating(r));
 const actual=rows.filter(r=>r.date<=at&&r.nature!=='planned').sort((a,b)=>a.date.localeCompare(b.date));
 const dates=new Set(actual.map(r=>r.date));const reference=model.references[account]?.date;
 if(reference&&reference<=at)dates.add(reference);
 if(actual.length){const prev=asDate(actual[0].date);prev.setDate(prev.getDate()-1);dates.add(dateStr(prev))}
 dates.add(at);
 const calculated=QBudgetEngine.forecast(model,at,end,account);
 const history=QBudgetHistoryPlot.points(actual,[...dates].filter(d=>d<=at),calculated.opening);
 const future=calculated.opening===null?[]:[{date:at,v:calculated.opening},...calculated.events.map(ev=>({date:ev.date,v:ev.balance}))];
 if(calculated.closing!==null&&end>=at)future.push({date:end,v:calculated.closing});
 return {history,future};
}
function operationFilter(){
 const search=$('search').value,searchMode=$('searchMode').value;
 let searchRegex=null,error='';
 try{searchRegex=QBudgetEngine.compileSearch(search,searchMode)}catch(e){error=e.message;searchRegex=/(?!)/}
 $('searchError').textContent=error;
 return {search,searchMode,searchRegex,searchError:error,type:$('typeFilter').value,...(({include,exclude})=>({tags:include,excludeTags:exclude}))(sharedTagSelection()),tagMode:sharedFilter.combine,compose:sharedFilter.compose};
}
function filteredAnalysisRows(rows){const filter=operationFilter(),context=QBudgetEngine.createReadContext(model);return rows.filter(r=>QBudgetEngine.operationMatchesFilter(model,r,filter,context))}

// La sélection du graphique agit seulement sur les lignes du tableau, jamais sur les soldes.
function clearChartSelection(){
 chartSelection=null;
 $('chartDrilldown').classList.add('hidden');
}
function chooseGraphRows(kind,source,label,nodeId='',element=''){
 const breakdownSnapshot=chartSnapshots.get(element);
 if(!breakdownSnapshot)return;
 const result=QBudgetVisualSelect.select(model,breakdownSnapshot.rows,{
  kind,category:breakdownSnapshot.category,dimensions:breakdownSnapshot.dimensions,label,nodeId
 });
 if(!result||!result.count)return;
 chartSelection={ids:new Set(result.ids),source,label,total:result.total,count:result.count};
 $('chartDrilldownText').textContent=`${source} · ${label} · ${result.count} opération(s), réalisées ou prévues · ${amount(result.total)} de ${breakdownSnapshot.income?'recettes':'dépenses'}. Somme vérifiable dans le tableau.`;
 $('chartDrilldown').classList.remove('hidden');
 drilldownFrom=element;
 // La liste est sur le même écran : elle se limite à la sélection, sans changer de vue.
 clearBulkSelection();tableRowLimit=150;renderRows();
 $('chartDrilldown').focus({preventScroll:true});
 $('chartDrilldown').scrollIntoView({block:'start',behavior:'smooth'});
}
$('clearChartDrilldown').onclick=()=>{clearChartSelection();clearBulkSelection();renderRows()};
// Depuis le détail d'un graphique : revenir au graphique ou classer ses opérations réalisées dans le journal.
let drilldownFrom='sunburstChart';
$('backToChart').onclick=()=>{clearChartSelection();clearBulkSelection();renderRows();$(drilldownFrom)?.scrollIntoView({block:'center',behavior:'smooth'})};
$('classifyChartSelection').onclick=()=>{
 if(!chartSelection)return;
 const known=new Set(model.rows.map(r=>r.id)),ids=[...chartSelection.ids].filter(id=>known.has(id));
 editorApi?.showIds(ids,`${chartSelection.source} · ${chartSelection.label}`);
 showView('editor','journal');
};
// Pilotage : ce qui reste à traiter, avec un accès direct à chaque file.
// Le repérage des opérations sans tags parcourt tout l'historique : il est calculé après l'affichage,
// une seule fois pour une rafale de modifications, afin de ne jamais ralentir la saisie.
let todoTimer=0,todoPending=0;
function scheduleTodo(pending){todoPending=pending;clearTimeout(todoTimer);todoTimer=setTimeout(()=>renderTodo(todoPending),activeView==='pilotage'?0:250)}
function renderTodo(pending){
 const matches=Number($('bankMatchesCount').textContent)||0,transfers=Number($('transferBacklogCount').textContent)||0;
 const untagged=model.rows.length?QBudgetEditor.tagReview(model).untagged.size:0,hasRows=model.rows.some(r=>!r.manual);
 const items=[['todoMatches','todoMatchesCount',matches],['todoTransfers','todoTransfersCount',transfers],['todoUntagged','todoUntaggedCount',untagged],['pilotOpenPending','pilotPendingCount',pending]];
 for(const [item,count,value] of items){$(item).hidden=!value;$(count).textContent=String(value)}
 $('todoImportCount').textContent='⇪';
 $('todoImportText').textContent=hasRows?'Importer de nouveaux relevés':'Importer des relevés pour commencer';
 $('pilotOpenImports').classList.toggle('todo-primary',!hasRows);
 const total=matches+transfers+untagged+pending;
 $('todoDone').hidden=!hasRows||total>0;
 $('todoSummary').textContent=total?`${total} à traiter`:'';
 $('navTodoCount').hidden=!total;$('navTodoCount').textContent=total>999?'999+':String(total);
 $('navTodoCount').title=`${total} point(s) à classer ou vérifier`;
 $('editorUntaggedCount').textContent=untagged?String(untagged):'';
 $('editorMatchesCount').textContent=matches?String(matches):'';
}
function bindBreakdownClick(element,kind,side){
 const chart=$(element);
 if(chart.__qbudgetClickBound)return;
 chart.__qbudgetClickBound=true;
 chart.on('plotly_click',event=>{
  const point=event?.points?.[0];if(!point)return;
  if(kind==='pie')chooseGraphRows('pie','Camembert',point.label||point.data?.labels?.[point.pointNumber]||'','',element);
  else {
   const nodeId=point.id||point.data?.ids?.[point.pointNumber]||point.data?.ids?.[point.pointIndex];
   if(!nodeId)return;
   const name=point.label||point.data?.labels?.[point.pointNumber]||(side==='income'?'Recettes':'Dépenses');
   chooseGraphRows('hierarchy',model.hierarchyView==='treemap'?'Treemap':'Sunburst',name,nodeId,element);
  }
 });
 // Légende du camembert : les catégories retirées sont mémorisées (elles survivent aux changements de filtre).
 if(kind==='pie')chart.on('plotly_relayout',event=>{
  if(!event||!('hiddenlabels' in event))return;
  donutHiddenBySide[side]=new Set(event.hiddenlabels||[]);
  renderDonutHidden(side);
  if(donutLinked){renderVisuals({skipDonut:side});tableRowLimit=150;renderRows()}
 });
}
function renderDonutHidden(side){
 const host=$(analysisSideIds[side].hidden),hidden=[...donutHiddenBySide[side]];host.replaceChildren();host.hidden=!hidden.length;
 if(!hidden.length)return;
 host.append(document.createTextNode(`Retiré${hidden.length>1?'s':''} du camembert${donutLinked?', du Sunburst et de la liste':''} : ${hidden.join(', ')} · `));
 const b=document.createElement('button');b.type='button';b.className='editor-link';b.textContent='Tout réafficher';
 b.onclick=()=>{donutHiddenBySide[side]=new Set();renderVisuals();renderRows()};host.append(b);
}

function drawChart(actual,forecast,limit){
 const name=selected?selected:'Global (comptes actifs)';
 const traces=[{x:actual.map(q=>q.date),y:actual.map(q=>q.v),name,type:'scatter',mode:'lines+markers',line:{color:'#2563eb',width:2.5},marker:{size:5},legendgroup:'global',hovertemplate:'%{x}<br>%{y:,.2f} €<extra>'+name+' · historique</extra>'},
 {x:forecast.map(q=>q.date),y:forecast.map(q=>q.v),name:name+' · prévision',type:'scatter',mode:'lines+markers',showlegend:false,legendgroup:'global',line:{color:'#ea8b23',dash:'dash',width:2.5},marker:{size:5},hovertemplate:'%{x}<br>%{y:,.2f} €<extra>'+name+' · prévision</extra>'}];
 const active=QBudgetEngine.hasOperationFilter(operationFilter());
 if(active){
  const at=$('asof').value||today,period=analysisPeriod();
  // L'impact filtré démarre au début de la période partagée (inclus). L'historique commence la veille de la
  // première opération : démarrer plus tôt n'ajouterait aucun montant, seulement un axe vide.
  const first=actual.length?actual[0].date:at,from=period.from?dayBefore(period.from):first;
  const start=from>first?from:first;
  const effect=QBudgetEngine.filteredImpact(model,{at,until:limit,account:selected,startDate:start,filter:operationFilter(),includeRecurrences:true});
  const name='Impact filtré · cumul net (hors solde)';
  traces.push({x:effect.history.map(p=>p.date),y:effect.history.map(p=>p.value),name,type:'scatter',mode:'lines+markers',yaxis:'y2',line:{color:'#0891b2',width:3},marker:{size:5},legendgroup:'filtered',hovertemplate:'%{x}<br>%{y:,.2f} €<extra>Impact filtré · réalisé</extra>'});
  traces.push({x:effect.projection.map(p=>p.date),y:effect.projection.map(p=>p.value),name:name+' · projeté',type:'scatter',mode:'lines+markers',yaxis:'y2',line:{color:'#0891b2',width:2.5,dash:'dash'},marker:{size:5},showlegend:false,legendgroup:'filtered',hovertemplate:'%{x}<br>%{y:,.2f} €<extra>Impact filtré · projeté</extra>'});
  $('filteredInfo').textContent=`${sharedFilterText()?'Filtre partagé : '+sharedFilterText()+' · ':''}Impact des filtres, départ à 0 € au ${displayDate(start)} · ${effect.actualCount} mouvement(s) réalisé(s) · ${effect.futureCount} mouvement(s) futur(s) · cumul net à la consultation ${amount(effect.opening)}, à l’horizon ${amount(effect.closing)}. Axe droit : ce n’est PAS un solde bancaire. Les comptes hors cumul sont exclus de cet impact en vue globale.`;
 }else $('filteredInfo').textContent='';
 $('pilotOpenAnalysisFilters').hidden=!active;
 if(!selected){const palette=['#8756b3','#0d9488','#c05785','#5865b6','#b45309','#64748b'];
  QBudgetEngine.excludedAccountNames(model).forEach((account,index)=>{
   const {history,future}=curveFor(account,$('asof').value||today,limit);
   const series=[...history,...future.filter((p,i)=>i>0||!history.length)].filter((p,i,arr)=>i===0||p.date!==arr[i-1].date||p.v!==arr[i-1].v);
   traces.push({x:series.map(p=>p.date),y:series.map(p=>p.v),name:account+' (hors cumul)',type:'scatter',mode:'lines+markers',line:{color:palette[index%palette.length],width:2,dash:'dot'},marker:{size:4},hovertemplate:'%{x}<br>%{y:,.2f} €<extra>'+account+' · hors cumul</extra>'});
  });
 }
 // Affichage recadré sur la période (Du → Au) ; les soldes restent calculés sur tout l'historique.
 const view=analysisPeriod(),bankDate=$('asof').value||today,firstPoint=actual[0]?.date||bankDate;
 const rangeStart=view.from&&view.from>firstPoint?view.from:firstPoint,rangeEnd=view.to>rangeStart?view.to:bankDate;
 const bankLine={type:'line',xref:'x',yref:'paper',x0:bankDate,x1:bankDate,y0:0,y1:1,line:{color:'#94a3b8',width:1.5,dash:'dot'}};
 const bankLabel={x:bankDate,y:1,xref:'x',yref:'paper',text:'Date bancaire',showarrow:false,yanchor:'bottom',font:{size:11,color:'#64748b'}};
 Plotly.react('chart',traces,plotLayout({height:360,hovermode:'x unified',margin:{l:65,r:active?80:20,t:24,b:46},shapes:bankDate>=rangeStart&&bankDate<=rangeEnd?[bankLine]:[],annotations:bankDate>=rangeStart&&bankDate<=rangeEnd?[bankLabel]:[],xaxis:{type:'date',...QBudgetPlotlyFr.dateAxis,range:[rangeStart,rangeEnd],autorange:false,rangeslider:{visible:false}},yaxis:{title:'Solde bancaire (€)',tickformat:',.0f'},...(active?{yaxis2:{title:'Flux filtrés cumulés (€)',overlaying:'y',side:'right',showgrid:false,zeroline:true,tickformat:',.0f'}}:{}),legend:{orientation:'h',y:1.15}}),{responsive:true,displaylogo:false,locale:'fr'});
}
// Les catégories sont des dimensions sémantiques, sans impact sur les soldes.
function selectedDonutCategory(){
 const categories=QBudgetEngine.tagCategories(model);
 return categories.some(c=>c.name===model.donutCategory)?model.donutCategory:(categories[0]?.name||'');
}
function renderDonutRadios(){
 const host=$('donutRadios'),categories=QBudgetEngine.tagCategories(model);
 const signature=JSON.stringify(categories.map(c=>c.name));
 if(host.dataset.signature===signature){for(const radio of host.querySelectorAll('input[type=radio]'))radio.checked=radio.value===selectedDonutCategory();return}
 host.dataset.signature=signature;host.replaceChildren();
 if(!categories.length){host.textContent='Premier tag (aucune catégorie configurée)';return}
 for(const category of categories){
  const label=document.createElement('label');label.className='donut-radio';
  const radio=document.createElement('input');radio.type='radio';radio.name='donutCategory';radio.value=category.name;
  radio.checked=category.name===selectedDonutCategory();
  radio.onchange=()=>{model.donutCategory=category.name;for(const set of Object.values(donutHiddenBySide))set.clear();save();renderVisuals();renderRows()};
  label.append(radio,document.createTextNode(category.name));host.append(label);
 }
}
function renderPeriodInfo(period=analysisPeriod()){
 const info=$('periodInfo');
 info.classList.toggle('filter-error',!!period.error);
 const bank=followBankDate?'date bancaire':'date bancaire choisie dans Réglages';
 info.textContent=period.error?period.error+' · période ignorée, affichage jusqu’à la date bancaire.'
  :`${period.from?'Du '+displayDate(period.from):'Depuis le début'} au ${displayDate(period.to)} · réalisé jusqu’au ${displayDate(period.at)} (${bank})`+(period.forecast?` · prévision du ${displayDate(dayAfter(period.at))} au ${displayDate(period.to)}`:' · sans prévision');
}
// Filtre de tags partagé, version compacte : tags choisis visibles, liste complète à la demande.
let analysisTagListOpen=false,analysisTagFocus='';
function tagStateButton(tag,onChange){
 const key=tag.toLocaleLowerCase('fr'),state=sharedFilter.tags.get(key)?.state||'';
 const button=document.createElement('button');button.type='button';
 button.className='secondary editor-link'+(state?' editor-tag-'+state:'');
 button.textContent=(state==='include'?'✓ ':state==='exclude'?'✕ ':'')+tag;
 button.dataset.tag=key;button.setAttribute('aria-pressed',String(!!state));
 button.title=state==='include'?'Sélectionné · clic pour exclure':state==='exclude'?'Exclu · clic pour revenir à neutre':'Neutre · clic pour sélectionner';
 button.setAttribute('aria-label',`${tag}, ${state==='include'?'sélectionné':state==='exclude'?'exclu':'neutre'}`);
 button.onclick=()=>{
  const next=state===''?'include':state==='include'?'exclude':'';
  if(next)sharedFilter.tags.set(key,{tag,state:next});else sharedFilter.tags.delete(key);
  analysisTagFocus=key;onChange();
 };
 return button;
}
function renderAnalysisTagFilter(){
 const host=$('analysisTagFilter');host.replaceChildren();
 const label=document.createElement('span');label.className='shared-tag-label';label.textContent='Tags :';host.append(label);
 const chosen=[...sharedFilter.tags.values()];
 if(!chosen.length){const none=document.createElement('span');none.className='mutednote';none.textContent='aucun filtre';host.append(none)}
 for(const item of chosen)host.append(tagStateButton(item.tag,sharedFilterChanged));
 if(chosen.length){
  const combine=document.createElement('select');combine.id='analysisTagCombine';combine.setAttribute('aria-label','Combiner les tags sélectionnés');
  for(const [value,text] of [['any','Au moins un (OU, +)'],['all','Tous (ET, ×)']]){const o=document.createElement('option');o.value=value;o.textContent=text;combine.append(o)}
  combine.value=sharedFilter.combine;combine.onchange=()=>{sharedFilter.combine=combine.value;sharedFilterChanged()};
  const compose=document.createElement('label');const box=document.createElement('input');box.type='checkbox';box.id='analysisTagCompose';box.checked=sharedFilter.compose;
  box.onchange=()=>{sharedFilter.compose=box.checked;sharedFilterChanged()};compose.append(box,document.createTextNode(' Accepter les compositions'));
  const clear=document.createElement('button');clear.type='button';clear.className='secondary editor-link';clear.id='analysisTagClear';clear.textContent='Effacer les tags';
  clear.onclick=()=>{sharedFilter.tags.clear();sharedFilterChanged()};
  host.append(combine,compose,clear);
 }
 const details=document.createElement('details');details.open=analysisTagListOpen;
 const summary=document.createElement('summary');summary.textContent='+ Choisir des tags (1er clic ✓ sélectionné, 2e ✕ exclu, 3e neutre)';details.append(summary);
 details.addEventListener('toggle',()=>{if(analysisTagListOpen===details.open)return;analysisTagListOpen=details.open;renderAnalysisTagFilter()});
 if(analysisTagListOpen){
  for(const category of QBudgetEngine.tagCategories(model)){
   if(!(category.tags||[]).length)continue;
   const line=document.createElement('div');line.className='editor-category-line';
   const name=document.createElement('strong');name.textContent=category.name;line.append(name);
   for(const tag of category.tags)line.append(tagStateButton(tag,sharedFilterChanged));
   details.append(line);
  }
 }
 host.append(details);
 if(analysisTagFocus){const target=[...host.querySelectorAll('details button[data-tag]')].find(b=>b.dataset.tag===analysisTagFocus)||[...host.querySelectorAll('button[data-tag]')].find(b=>b.dataset.tag===analysisTagFocus);analysisTagFocus='';target?.focus({preventScroll:true})}
}
function renderFlows(period=analysisPeriod()){
 if(!$('flowsCard').open)return;
 const at=period.at,until=period.to;
 // Flux mensuels : réalisé jusqu'à la date bancaire, puis prévision (hachurée) si la période va au-delà.
 const rows=filteredAnalysisRows(aggregateRows().filter(r=>!QBudgetEngine.isFloating(r)&&r.date<=at&&r.date<=until&&(!period.from||r.date>=period.from)&&r.nature!=='planned'&&(!r.currency||r.currency==='EUR')));
 const past=$('estimatePast').checked;
 const future=period.forecast||past?QBudgetVisualSelect.analysisRows(model,{at,until,from:period.from,account:selected,filter:operationFilter(),past}).rows.filter(r=>(r.forecast||r.nature==='planned')&&(r.past||r.date>at)&&(!r.currency||r.currency==='EUR')):[];
 const monthly=new Map(),add=(r,kind)=>{const m=r.date.slice(0,7),v=monthly.get(m)||{income:0,expense:0,plannedIncome:0,plannedExpense:0};if(kind==='planned'){if(r.amount>=0)v.plannedIncome+=r.amount;else v.plannedExpense+=-r.amount}else{if(r.amount>=0)v.income+=r.amount;else v.expense+=-r.amount}monthly.set(m,v)};
 for(const r of rows)add(r,'actual');for(const r of future)add(r,'planned');
 const months=[...monthly.keys()].sort(),value=key=>months.map(m=>monthly.get(m)[key]);
 const traces=[{x:months,y:value('income'),name:'Recettes',type:'bar',marker:{color:'#12805c'}},{x:months,y:value('expense').map(v=>-v),name:'Dépenses',type:'bar',marker:{color:'#dc5e69'}}];
 if(future.length)traces.push({x:months,y:value('plannedIncome'),name:'Recettes prévues',type:'bar',marker:{color:'#a7d8c2',pattern:{shape:'/',fgcolor:'#12805c'}}},{x:months,y:value('plannedExpense').map(v=>-v),name:'Dépenses prévues',type:'bar',marker:{color:'#f3c1c6',pattern:{shape:'/',fgcolor:'#dc5e69'}}});
 $('flowsTitle').textContent=future.length?'Flux mensuels · recettes et dépenses, réalisées puis prévues':'Flux mensuels · recettes et dépenses réalisées';
 Plotly.react('flowsChart',traces,plotLayout({height:340,barmode:'relative',xaxis:{title:'Mois',type:'date',hoverformat:'%B %Y',tickformat:'%b %Y',dtick:'M1'},yaxis:{title:'Flux (€)',tickformat:',.0f',hoverformat:',.2f'},legend:{orientation:'h',y:1.17}}),{responsive:true,displaylogo:false,locale:'fr'});
}
// Un côté (dépenses ou recettes) : Sunburst / Treemap et camembert, chacun avec ses propres opérations pour le clic.
function renderAnalysisSide(side,ctx,skipDonut){
 const ids=analysisSideIds[side],income=side==='income',word=income?'recettes':'dépenses';
 const rows=income?mirroredIncome(ctx.scopedRows):ctx.scopedRows,hidden=donutHiddenBySide[side];
 const noData=text=>({annotations:[{text,showarrow:false,x:.5,y:.5,xref:'paper',yref:'paper'}]});
 // Lier au Sunburst : les catégories retirées du camembert sont retirées des mêmes opérations que le clic.
 let sunRows=rows;
 if(donutLinked&&hidden.size){
  const out=new Set();
  for(const label of hidden)for(const id of QBudgetVisualSelect.select(model,rows,{kind:'pie',category:ctx.category,label})?.ids||[])out.add(id);
  sunRows=rows.filter(r=>!out.has(r.id));for(const id of out)analysisExcludedIds.add(id);
 }
 $(ids.title).textContent=`Répartition des ${word} par ${ctx.category||'premier tag'}`;
 if(!skipDonut){
  const pie=QBudgetEngine.expenseCategoryTotals(model,rows,ctx.category);
  chartSnapshots.set(ids.donut,{rows,category:ctx.category,dimensions:[],income});
  // Étiquettes lisibles : pourcentage à l'intérieur, masqué quand le secteur est trop petit (la légende et le survol restent complets).
  Plotly.react(ids.donut,pie.length?[{type:'pie',hole:.57,labels:pie.map(x=>x[0]),values:pie.map(x=>x[1]),textinfo:'percent',textposition:'inside',insidetextorientation:'horizontal',hovertemplate:'%{label}<br>%{value:,.2f} € · %{percent}<extra></extra>'}]:[],
   plotLayout({height:360,margin:{l:12,r:12,t:12,b:12},showlegend:true,legend:{orientation:'h',y:-.08},uniformtext:{minsize:11,mode:'hide'},hiddenlabels:[...hidden],...(pie.length?{}:noData(`Aucune ${income?'recette':'dépense'} pour la période`))}),{responsive:true,displaylogo:false,locale:'fr'}).then(()=>bindBreakdownClick(ids.donut,'pie',side));
 }
 renderDonutHidden(side);
 const tree=QBudgetEngine.expenseBreakdown(model,sunRows,ctx.names);
 const has=ctx.names.length>0&&tree.values[0]>0;
 if(income&&tree.labels.length)tree.labels[0]='Recettes';
 chartSnapshots.set(ids.sun,{rows:sunRows,category:ctx.category,dimensions:ctx.names,income});
 Plotly.react(ids.sun,has?[{type:ctx.chartType,ids:tree.ids,labels:tree.labels,parents:tree.parents,values:tree.values,branchvalues:'total',maxdepth:ctx.depth+1,hovertemplate:'%{label}<br>%{value:,.2f} €<extra></extra>'}]:[],
  plotLayout({height:410,margin:{l:12,r:12,t:15,b:12},...(has?{}:noData(ctx.names.length?`Aucune ${income?'recette':'dépense'} pour la période`:`Choisis au moins une dimension pour explorer tes ${word}`))}),{responsive:true,displaylogo:false,locale:'fr'}).then(()=>bindBreakdownClick(ids.sun,'hierarchy',side));
 return rows.filter(r=>(r.forecast||r.nature==='planned')&&Number(r.amount)<0).reduce((sum,r)=>sum-Number(r.amount),0);
}
function renderVisuals({skipDonut=''}={}){
 const period=analysisPeriod(),at=period.at,until=period.to;
 renderPeriodInfo(period);
 const analysis=QBudgetVisualSelect.analysisRows(model,{at,until,from:period.from,account:selected,filter:operationFilter(),past:$('estimatePast').checked});
 const scopeText=`${period.from?'Du '+displayDate(period.from):'Depuis le début'} au ${displayDate(analysis.end)} · ${analysis.actualCount} réalisées`+(analysis.pastCount?` · ${analysis.pastCount} estimées avant le premier import`:$('estimatePast').checked?(period.from?' · rien à estimer avant le premier import':' · choisis une date « Du » pour estimer avant le premier import'):'')+(period.forecast||analysis.plannedCount||analysis.forecastCount?` · ${analysis.plannedCount} prévues · ${analysis.forecastCount} échéances calculées (après le ${displayDate(at)} : prévision, pas du réalisé)`:'')+'.';
 const sides=visibleAnalysisSides();
 $('analysisBoard').dataset.side=sides.length>1?'both':sides[0];
 $('expensesTitle').textContent=sides.length>1?'Explorer les dépenses et les recettes':sides[0]==='income'?'Explorer les recettes':'Explorer les dépenses';
 // Écarter les virements internes SEULEMENT des graphiques de répartition.
 // Les soldes, le tableau, l'impact filtré et les flux mensuels gardent toutes les écritures.
 const exclude=model.excludeTransfersFromCharts!==false;
 $('excludeTransfersDonut').checked=exclude;
 const scopedRows=exclude?QBudgetTags.withoutTag(model,analysis.rows,'transfert_intercomptes'):analysis.rows;
 const categories=QBudgetVisualSelect.hierarchyDimensions(model);
 renderHierarchyControls();
 const depth=Math.max(1,Math.min(8,Number($('sunburstDepth').value)||2));
 $('sunburstDepthText').textContent=depth;
 const names=categories.slice(0,depth);
 $('sunburstDimensions').textContent=names.length?names.join(' → ')+(categories.length<depth?' · profondeur limitée aux catégories disponibles':''):'Aucune dimension sélectionnée';
 // Sunburst et Treemap utilisent EXACTEMENT la même arborescence et les mêmes montants.
 const chartType=model.hierarchyView==='treemap'?'treemap':'sunburst';
 for(const radio of document.querySelectorAll('input[name="hierarchyView"]'))radio.checked=radio.value===chartType;
 renderDonutRadios();
 $('donutLinked').checked=donutLinked;
 // Lié : le camembert prend la première dimension du Sunburst.
 const category=donutLinked&&names[0]?names[0]:selectedDonutCategory();
 if(category!==lastDonutCategory){for(const set of Object.values(donutHiddenBySide))set.clear();lastDonutCategory=category}
 for(const radio of $('donutRadios').querySelectorAll('input[type=radio]')){radio.disabled=donutLinked;if(donutLinked)radio.checked=radio.value===category}
 analysisExcludedIds=new Set();
 const ctx={scopedRows,category,names,depth,chartType},planned={};
 for(const side of sides)planned[side]=renderAnalysisSide(side,ctx,skipDonut===side);
 const parts=[planned.expense>0.004?`dont ${amount(planned.expense)} de dépenses prévues`:'',planned.income>0.004?`dont ${amount(planned.income)} de recettes prévues`:''].filter(Boolean);
 $('analysisScopeInfo').textContent=parts.length?scopeText.replace(/\.$/,'')+' · '+parts.join(' · ')+'.':scopeText;
 renderFlows(period);
}
// Le vocabulaire est configurable sans transformer les tags enregistrés.
// Ordre des dimensions : onglets natifs glissables, sans nouvelle bibliothèque.
// Les catégories restent des métadonnées ; réordonner ne modifie aucune opération.
function reorderTagCategories(from,to){
 const dimensions=QBudgetVisualSelect.hierarchyDimensions(model);
 if(from===to||from<0||to<0||from>=dimensions.length||to>=dimensions.length)return;
 const [moved]=dimensions.splice(from,1);dimensions.splice(to,0,moved);
 model.hierarchyDimensions=dimensions;
 $('hierarchyPerspectiveStatus').textContent='Exploration libre · ordre des dimensions modifié.';
 save();renderVisuals();
}
function renderHierarchyControls(){
 const dimensions=QBudgetVisualSelect.hierarchyDimensions(model),categories=QBudgetEngine.tagCategories(model);
 renderCategoryTabs(dimensions.map(name=>({name})));
 const host=$('hierarchyPerspectives');host.replaceChildren();
 for(const perspective of QBudgetVisualSelect.perspectives(model)){
  const button=document.createElement('button');button.type='button';button.className='secondary';
  button.id='perspective-'+perspective.id;button.textContent=perspective.question;
  button.setAttribute('aria-pressed',String(JSON.stringify(dimensions)===JSON.stringify(perspective.dimensions)&&Number(model.sunburstDepth)===perspective.dimensions.length));
  button.onclick=()=>{
   model=QBudgetVisualSelect.applyPerspective(model,perspective.id);
   $('sunburstDepth').value=model.sunburstDepth;
   save();renderVisuals();
   $('hierarchyPerspectiveStatus').textContent=perspective.question+' · '+perspective.dimensions.join(' → ')+'. Les filtres restent actifs ; tu peux modifier les dimensions et la profondeur.';
   $(button.id)?.focus();
  };
  host.append(button);
 }
 host.hidden=!host.childElementCount;
 const choices=$('hierarchyDimensionChoices');choices.replaceChildren();
 for(const category of categories){
  const label=document.createElement('label'),checkbox=document.createElement('input');
  checkbox.type='checkbox';checkbox.checked=dimensions.includes(category.name);checkbox.value=category.name;
  checkbox.onchange=()=>{
   model.hierarchyDimensions=checkbox.checked?[...dimensions,category.name]:dimensions.filter(name=>name!==category.name);
   $('hierarchyPerspectiveStatus').textContent='Exploration libre · dimensions du graphique modifiées.';
   save();renderVisuals();
   [...choices.querySelectorAll('input')].find(input=>input.value===category.name)?.focus();
  };
  label.append(checkbox,document.createTextNode(category.name));
  const line=document.createElement('div');line.className='hierarchy-dimension-choice';line.append(label);
  const position=dimensions.indexOf(category.name);
  if(position>=0)for(const [direction,caption] of [[-1,'Monter'],[1,'Descendre']]){
   const button=document.createElement('button');button.type='button';button.className='secondary dimension-move';button.textContent=direction<0?'↑':'↓';button.setAttribute('aria-label',caption+' '+category.name);
   button.disabled=position+direction<0||position+direction>=dimensions.length;
   button.onclick=()=>{reorderTagCategories(position,position+direction);[...choices.querySelectorAll('.dimension-move')].find(b=>b.getAttribute('aria-label')===caption+' '+category.name)?.focus()};line.append(button);
  }
  choices.append(line);
 }
}
function renderCategoryTabs(categories){
 // Un rendu différé (recherche, redimensionnement) ne doit pas faire perdre le focus clavier à l'onglet actif.
 const host=$('tagCategoryOrder'),focusedName=host.contains(document.activeElement)?document.activeElement.dataset.category:null;host.replaceChildren();
 let draggedIndex=null;
 const clearIndicators=()=>{for(const node of host.querySelectorAll('.category-tab'))node.classList.remove('dragging','drop-before','drop-after')};
 for(let i=0;i<categories.length;i++){
  const tab=document.createElement('button');tab.type='button';tab.className='category-tab';tab.draggable=true;
  tab.textContent='⠿ '+categories[i].name;tab.dataset.category=categories[i].name;
  tab.title='Glisser pour déplacer cette catégorie ; Alt + flèche gauche/droite au clavier';
  tab.setAttribute('aria-label',categories[i].name+' : réorganiser (glisser ou Alt + flèches)');
  tab.addEventListener('dragstart',event=>{
   draggedIndex=i;clearIndicators();tab.classList.add('dragging');
   event.dataTransfer.effectAllowed='move';event.dataTransfer.setData('text/plain','category:'+i);
  });
  tab.addEventListener('dragover',event=>{
   if(draggedIndex===null||draggedIndex===i)return;
   event.preventDefault();event.dataTransfer.dropEffect='move';
   const rect=tab.getBoundingClientRect(),after=event.clientX>rect.left+rect.width/2;
   clearIndicators();host.children[draggedIndex]?.classList.add('dragging');
   tab.classList.add(after?'drop-after':'drop-before');
  });
  tab.addEventListener('dragleave',()=>tab.classList.remove('drop-before','drop-after'));
  tab.addEventListener('drop',event=>{
   if(draggedIndex===null)return;
   event.preventDefault();const rect=tab.getBoundingClientRect();
   const after=event.clientX>rect.left+rect.width/2;
   const insertion=i+(after?1:0),target=insertion-(draggedIndex<insertion?1:0);
   const source=draggedIndex;draggedIndex=null;clearIndicators();
   reorderTagCategories(source,target);
  });
  tab.addEventListener('dragend',()=>{draggedIndex=null;clearIndicators()});
  tab.addEventListener('keydown',event=>{
   if(!event.altKey||!['ArrowLeft','ArrowRight'].includes(event.key))return;
   event.preventDefault();const destination=i+(event.key==='ArrowRight'?1:-1);
   if(destination<0||destination>=categories.length)return;
   reorderTagCategories(i,destination);
   host.children[destination]?.focus();
  });
  host.append(tab);
  if(focusedName!==null&&categories[i].name===focusedName)tab.focus({preventScroll:true});
 }
}
// Le vocabulaire est configurable sans transformer les tags enregistrés.
function renderTagCategories(){
 const host=$('tagCategoryList');host.replaceChildren();
 const categories=QBudgetEngine.tagCategories(model);
 renderHierarchyControls();
 for(let i=0;i<categories.length;i++){
  const item=categories[i],row=document.createElement('div');row.className='tag-category-editor';row.id='tag-category-row-'+i;
  const field=(name,cls,val)=>{const label=document.createElement('label');label.className='field';label.textContent=name;const input=document.createElement('input');input.className=cls;input.value=val;label.append(input);row.append(label);return input};
  const name=field('Catégorie', 'tag-name',item.name),tags=field('Tags (virgules)', 'tag-values',item.tags.join(', '));
  const sourceLabel=document.createElement('label');sourceLabel.className='field';sourceLabel.textContent='Source';
  const source=document.createElement('select');source.className='tag-source';source.add(new Option('Tags libres','tags'));source.add(new Option('Périodicité (Récurrent / Ponctuel)','type'));source.value=item.source||'tags';sourceLabel.append(source);row.append(sourceLabel);
  const change=()=>{
   const next=categories.map(c=>({...c,tags:[...c.tags]}));
   next[i]={name:name.value.trim(),tags:tags.value.split(',').map(t=>t.trim()).filter(Boolean),source:source.value};
   try{const valid=QBudgetEngine.validateTagCategories(next);if(Array.isArray(model.hierarchyDimensions))model.hierarchyDimensions=model.hierarchyDimensions.map(n=>n===item.name?next[i].name:n);model.tagCategories=valid;model.donutCategory=selectedDonutCategory();save();renderTagCategories()}catch(error){$('tagCategoryStatus').textContent=error.message}
  };
  for(const el of [name,tags,source])el.addEventListener('change',change);
  const button=(label,tip,fn)=>{const b=document.createElement('button');b.className='secondary';b.textContent=label;b.title=tip;b.type='button';b.onclick=fn;row.append(b)};
  button('×','Retirer la catégorie (tags conservés)',()=>{model.tagCategories=categories.filter((_,index)=>index!==i);save();renderTagCategories()});
  host.append(row);
 }
 renderLabelAssociations();
 $('tagCategoryStatus').textContent=categories.length+' catégorie(s) · ordre du graphique modifiable via les onglets · tags non classés toujours visibles dans la ligne de détail.';
}

function labelAssociationDraft(){
 return QBudgetEngine.validateLabelAssociations([{tag:$('labelAssociationTag').value,patterns:$('labelAssociationPatterns').value.split(/\r?\n/).map(p=>p.trim()).filter(Boolean)}])[0];
}
function resetLabelAssociationEditor(){
 labelAssociationEditIndex=-1;labelAssociationPreviewLimit=100;
 $('labelAssociationTag').value='';$('labelAssociationPatterns').value='';
 $('cancelLabelAssociation').hidden=true;
}
function renderLabelAssociationPreview(){
 const body=$('labelAssociationPreviewRows');body.replaceChildren();
 let rows=[];
 try{rows=QBudgetEngine.labelAssociationPreview(model,labelAssociationDraft());$('saveLabelAssociation').disabled=false}
 catch(error){$('saveLabelAssociation').disabled=true;$('moreLabelAssociationPreview').hidden=true;$('labelAssociationPreviewSummary').textContent=$('labelAssociationTag').value||$('labelAssociationPatterns').value.trim()?error.message:'Choisis un tag et saisis les motifs pour voir les correspondances, sans modifier les opérations.';return}
 const floating=rows.filter(QBudgetEngine.isFloating).length;
 $('labelAssociationPreviewSummary').textContent=`${rows.length} opération(s) correspondante(s), tous comptes · ${floating} à dater · ${Math.min(rows.length,labelAssociationPreviewLimit)}/${rows.length} affichées. L’association s’appliquera aussi aux futurs imports.`;
 for(const row of rows.slice(0,labelAssociationPreviewLimit)){
  const tr=document.createElement('tr');
  for(const value of [row.date?tableDate(row.date):'À dater',row.bank||'À attribuer',row.desc,amount(row.amount)]){const td=document.createElement('td');td.textContent=value;tr.append(td)}
  body.append(tr);
 }
 $('moreLabelAssociationPreview').hidden=rows.length<=labelAssociationPreviewLimit;
}
function renderLabelAssociations(){
 const rules=model.labelAssociations||[];
 if(labelAssociationEditIndex>=rules.length)resetLabelAssociationEditor();
 const selectedTag=$('labelAssociationTag').value,known=QBudgetEngine.knownTags(model);
 $('labelAssociationTag').replaceChildren(new Option('Choisir un tag existant',''),...known.map(tag=>new Option(tag,tag)));
 $('labelAssociationTag').value=known.includes(selectedTag)?selectedTag:'';
 const body=$('labelAssociationList');body.replaceChildren();$('labelAssociationEmpty').hidden=rules.length>0;
 rules.forEach((rule,index)=>{
  const tr=document.createElement('tr');
  for(const value of [rule.tag,rule.patterns.join(' OU '),QBudgetEngine.labelAssociationPreview(model,rule).length]){const td=document.createElement('td');td.textContent=value;tr.append(td)}
  const actions=document.createElement('td'),edit=document.createElement('button'),remove=document.createElement('button');
  edit.type=remove.type='button';edit.className=remove.className='secondary';edit.textContent='Modifier';remove.textContent='Supprimer';
  edit.onclick=()=>{labelAssociationEditIndex=index;labelAssociationPreviewLimit=100;$('labelAssociationTag').value=rule.tag;$('labelAssociationPatterns').value=rule.patterns.join('\n');$('cancelLabelAssociation').hidden=false;renderLabelAssociationPreview()};
  remove.onclick=()=>{
   if(!confirm('Supprimer l’association « '+rule.tag+' » ? Les tags manuels seront conservés.'))return;
   model.labelAssociations=rules.filter((_,i)=>i!==index);
   if(labelAssociationEditIndex===index)resetLabelAssociationEditor();else if(labelAssociationEditIndex>index)labelAssociationEditIndex--;
   clearChartSelection();clearBulkSelection();save();render();$('labelAssociationStatus').textContent='Association supprimée. Les tags manuels sont conservés.';
  };
  actions.append(edit,remove);tr.append(actions);body.append(tr);
 });
 renderLabelAssociationPreview();
}
$('openLabelAssociations').onclick=()=>showView('editor','associations');
for(const id of ['labelAssociationTag','labelAssociationPatterns'])$(id).addEventListener('input',()=>{labelAssociationPreviewLimit=100;renderLabelAssociationPreview()});
$('moreLabelAssociationPreview').onclick=()=>{labelAssociationPreviewLimit+=100;renderLabelAssociationPreview()};
$('cancelLabelAssociation').onclick=()=>{resetLabelAssociationEditor();renderLabelAssociationPreview()};
$('saveLabelAssociation').onclick=()=>{
 try{
  const draft=labelAssociationDraft();
  if(!QBudgetEngine.knownTags(model).some(tag=>tag.toLocaleLowerCase('fr')===draft.tag.toLocaleLowerCase('fr')))throw Error('Choisis un tag existant');
  const next=[...(model.labelAssociations||[])];
  if(labelAssociationEditIndex<0)next.push(draft);else next[labelAssociationEditIndex]=draft;
  model.labelAssociations=QBudgetEngine.validateLabelAssociations(next);
  resetLabelAssociationEditor();clearChartSelection();clearBulkSelection();const saved=save();render();
  $('labelAssociationStatus').textContent=(saved?'Association enregistrée.':'Association conservée en mémoire ; stockage indisponible.')+' Les opérations actuelles et les futurs imports utilisent ces motifs. Pour partager ces associations, exporte le classement.';
 }catch(error){$('labelAssociationStatus').textContent=error.message}
};

$('addTagCategory').onclick=()=>{
 const used=new Set(QBudgetEngine.tagCategories(model).map(c=>c.name.toLocaleLowerCase('fr')));let name='Nouvelle catégorie',i=2;while(used.has(name.toLocaleLowerCase('fr')))name='Nouvelle catégorie '+i++;
 model.tagCategories.push({name,tags:[],source:'tags'});save();renderTagCategories();
};
$('exportTagCategories').onclick=()=>download(QBudgetTags.exportJson(model.tagCategories),'qbudget-categories.json','application/json');
$('importTagCategories').onclick=()=>$('tagCategoriesFile').click();
$('tagCategoriesFile').onchange=async e=>{const file=e.target.files[0];if(!file)return;try{const next=QBudgetTags.parseJson(await file.text());model=QBudgetTags.normalizePersonalTag({...model,tagCategories:next});model.tagDefaultsVersion=QBudgetTags.defaultsVersion;if(!next.some(c=>c.name===model.donutCategory))model.donutCategory=next[0]?.name||'';save();render();$('tagCategoryStatus').textContent=next.length+' catégories importées. Les opérations et leurs tags n’ont pas été modifiés.'}catch(error){$('tagCategoryStatus').textContent='Import non effectué : '+error.message}finally{e.target.value=''}};
$('resetTagCategories').onclick=()=>{if(!confirm('Remplacer uniquement le dictionnaire de catégories par celui de départ ? Les tags des opérations seront conservés.'))return;model.tagCategories=QBudgetTags.defaults();model.tagDefaultsVersion=QBudgetTags.defaultsVersion;model.donutCategory='Poste';model.hierarchyDimensions=undefined;save();render()};
for(const radio of document.querySelectorAll('input[name="hierarchyView"]'))radio.onchange=()=>{
 if(!radio.checked)return;
 model.hierarchyView=radio.value;clearChartSelection();save();renderRows();renderVisuals();
};
$('estimatePast').onchange=sharedFilterChanged;
$('donutLinked').onchange=()=>{donutLinked=$('donutLinked').checked;
 // Le camembert peut changer de catégorie : les retraits faits sur l'ancienne n'ont plus de sens.
 for(const set of Object.values(donutHiddenBySide))set.clear();clearChartSelection();tableRowLimit=150;renderVisuals();renderRows()};
$('flowsCard').addEventListener('toggle',()=>{if($('flowsCard').open){renderFlows();resizePlots()}});
$('sunburstDepth').oninput=()=>{model.sunburstDepth=Number($('sunburstDepth').value);$('hierarchyPerspectiveStatus').textContent='Exploration libre · profondeur du graphique modifiée.';save();renderVisuals()};
$('excludeTransfersDonut').onchange=e=>{
 model.excludeTransfersFromCharts=e.target.checked;save();renderVisuals();
};

const shortDate=new Intl.DateTimeFormat('fr-FR',{month:'short',day:'numeric',year:'numeric'});
// Deux formats seulement : 01/09/2026 dans les tableaux et listes, « 1 sept. 2026 » dans les phrases.
const tableDate=value=>QBudgetEngine.validDate(value)?value.split('-').reverse().join('/'):'—';
const displayDate=value=>QBudgetEngine.validDate(value)?shortDate.format(asDate(value)):'—';
function renderSummary(){
 const date=$('asof').value||today,end=$('horizon').value||addMonths(date,1);
 const rows=aggregateRows().filter(r=>!QBudgetEngine.isFloating(r));
 const forecast=QBudgetEngine.forecast(model,date,end,selected);
 const {opening:balance,closing:prediction,events}=forecast;
 $('balance').textContent=balance===null?'Indisponible':amount(balance);
 $('balanceInfo').textContent=selected||'Tous les comptes du cumul';
 // Fin de période : prévision si Au dépasse la date bancaire, sinon solde réalisé à cette date.
 const periodEnd=analysisPeriod().to,pastEnd=periodEnd<date,endBalance=pastEnd?historicBalance(rows,periodEnd):prediction;
 $('projection').textContent=endBalance===null||endBalance===undefined||end<date?'Indisponible':amount(endBalance);
 $('forecastInfo').textContent=end<date?'Horizon antérieur à la consultation':'Au '+displayDate(pastEnd?periodEnd:end)+(pastEnd?' · réalisé':end>date?' · prévision':' · date bancaire');
 // Une courbe historique en soldes de fin de journée, autour du solde de référence.
 const history=rows.filter(r=>r.nature!=='planned'&&r.date<=date).sort((a,b)=>a.date.localeCompare(b.date));
 const pointDates=new Set(history.map(r=>r.date));
 const refDates=selected?[model.references[selected]?.date]:QBudgetEngine.includedAccountNames(model).map(a=>model.references[a]?.date);
 for(const d of refDates)if(d&&d<=date)pointDates.add(d);
 if(history.length){const previous=asDate(history[0].date);previous.setDate(previous.getDate()-1);pointDates.add(dateStr(previous))}
 pointDates.add(date);
 const points=QBudgetHistoryPlot.points(history,[...pointDates].filter(d=>d<=date),balance);
 const projected=balance===null||end<date?[]:[{date,v:balance},...events.map(e=>({date:e.date,v:e.balance}))];
 if(prediction!==null&&end>=date)projected.push({date:end,v:prediction});
 drawChart(points,projected,end);
 return forecast;
}
// 0.26.1 : trésoreries séparées par Entité de compte (Réglages › Comptes). Même période que le Pilotage.
function renderTreasuries(){
 const at=$('asof').value||today,until=$('horizon').value||addMonths(at,1),host=$('treasuryList');host.replaceChildren();
 const list=until>=at?QBudgetEngine.treasuries(model,at,until):[];
 $('pilotOpenEntities').hidden=list.length>0;
 if(!list.length){$('treasuryStatus').textContent=until<at?'Fin de période antérieure à la date bancaire.':'Associe une Entité à chaque compte (Réglages › Comptes) pour suivre chaque trésorerie et son point bas.';return}
 $('treasuryStatus').textContent='Chaque trésorerie suit l’argent de ses comptes : une dépense de la société payée avec une carte perso pèse sur la trésorerie perso jusqu’à son remboursement.';
 const value=v=>v===null||v===undefined?'Indisponible':amount(v);
 for(const t of list){
  const block=document.createElement('section');block.className='treasury';block.dataset.entity=t.entity;
  const title=document.createElement('h3');title.textContent=t.entity||'Sans entité';
  const accounts=document.createElement('small');accounts.textContent=t.accounts.join(' · ');
  const figures=document.createElement('dl');
  const add=(label,text,cls,note)=>{const dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=label;dd.textContent=text;if(cls)dd.className=cls;if(note){const s=document.createElement('small');s.textContent=note;dd.append(s)}figures.append(dt,dd)};
  add('Date bancaire',value(t.opening),t.opening<0?'is-negative':'');
  add('Fin de période',value(t.closing),t.closing<0?'is-negative':'');
  add('Point bas',value(t.minimum),t.minimum!==null&&t.minimum<0?'is-negative':'',t.minimum===null?'':t.minimumDate===at?'À la date bancaire':'Le '+displayDate(t.minimumDate));
  block.append(title,accounts,figures);host.append(block);
 }
}
// 0.27.0 : Outils › indemnités kilométriques (calcul dans le moteur). Aucun trajet, compte ni rythme par défaut.
const ikFrequencyLabels={mensuel:'chaque mois',trimestriel:'chaque trimestre',annuel:'chaque année'};
const ikScaleFields={a1:'ikA1',a2:'ikA2',b2:'ikB2',a3:'ikA3'};
const ikNumber=v=>decimalFormatter.format(v);
function fillIkScale(scale){for(const [k,id] of Object.entries(ikScaleFields))$(id).value=scale?ikNumber(scale[k]):''}
$('ikCv').onchange=()=>fillIkScale(QBudgetEngine.ikScales[$('ikCv').value]);
function ikSettingsFromForm(){
 return {cv:$('ikCv').value,electric:$('ikElectric').checked,frequency:$('ikFrequency').value,delay:$('ikDelay').value.trim()||0,personalAccount:$('ikPersonalAccount').value,companyAccount:$('ikCompanyAccount').value,
  scale:Object.fromEntries(Object.entries(ikScaleFields).map(([k,id])=>[k,$(id).value.replace(/\s/g,'')])),trips:model.ik?.trips||[],journeys:model.ik?.journeys||[]};
}
function saveIk(next,status){try{model.ik=QBudgetEngine.validateIk(next);save();render();if(status)$('ikStatus').textContent=status;return true}catch(error){$('ikStatus').textContent='Non enregistré : '+error.message;return false}}
function renderIk(){
 const ik=model.ik,accounts=QBudgetEngine.accountNames(model);
 const fill=(sel,first)=>{const prev=sel.value;sel.replaceChildren(new Option(first,''),...accounts.map(a=>new Option(a,a)));sel.value=accounts.includes(prev)?prev:''};
 fill($('ikPersonalAccount'),'Choisir…');fill($('ikCompanyAccount'),'Aucun');
 if(ik){$('ikCv').value=ik.cv;$('ikElectric').checked=ik.electric;$('ikFrequency').value=ik.frequency;$('ikDelay').value=ik.delay||'';$('ikPersonalAccount').value=ik.personalAccount;$('ikCompanyAccount').value=ik.companyAccount;fillIkScale(ik.scale)}
 $('deleteIk').hidden=!ik;$('ikWork').hidden=!ik;
 const status=$('ikStatus');
 if(!ik){if(!status.dataset.keep)status.textContent='Choisis la puissance fiscale, le rythme de remboursement et le compte perso, puis enregistre pour saisir tes trajets.';delete status.dataset.keep;return}
 const trips=$('ikTrips');trips.replaceChildren();
 for(const t of ik.trips){const li=document.createElement('li');li.dataset.trip=t.id;li.append(document.createTextNode(t.label+' · '+ikNumber(t.km)+' km'));const del=document.createElement('button');del.type='button';del.className='secondary';del.textContent='Retirer';del.setAttribute('aria-label','Retirer le trajet '+t.label);del.onclick=()=>saveIk({...model.ik,trips:model.ik.trips.filter(x=>x.id!==t.id)});li.append(del);trips.append(li)}
 if(!ik.trips.length){const li=document.createElement('li');li.className='mutednote';li.textContent='Aucun trajet enregistré : ils évitent de ressaisir les distances.';trips.append(li)}
 const tripSel=$('ikJourneyTrip'),prevTrip=tripSel.value;tripSel.replaceChildren(new Option('Saisie libre',''),...ik.trips.map(t=>new Option(t.label+' ('+ikNumber(t.km)+' km)',t.id)));tripSel.value=ik.trips.some(t=>t.id===prevTrip)?prevTrip:'';
 const schedule=QBudgetEngine.ikSchedule(model),body=$('ikSchedule');body.replaceChildren();
 const events=new Set(QBudgetEngine.ikEvents(model,'1900-01-01','2999-12-31',new Set([ik.personalAccount])).map(e=>e.ik));
 for(const p of [...schedule].reverse()){const tr=document.createElement('tr');tr.dataset.period=p.period;const cell=(t,c)=>{const td=document.createElement('td');td.textContent=t;if(c)td.className=c;tr.append(td)};
  cell(p.period);cell(ikNumber(p.km),'right');cell(ikNumber(p.yearKm),'right');cell(amount(p.amount),'right');cell(events.has(p.period)?'Prévu le '+tableDate(p.paymentDate):'Reçu (virement du même montant)');body.append(tr)}
 const years=new Map();for(const p of schedule){const y=p.start.slice(0,4),v=years.get(y)||{km:0,amount:0};v.km=p.yearKm;v.amount=Math.round((v.amount+p.amount)*100)/100;years.set(y,v)}
 $('ikTotal').textContent=[...years].map(([y,v])=>`${y} : ${ikNumber(v.km)} km, ${amount(v.amount)}`).join(' · ')||'Aucun déplacement pour l’instant.';
 $('exportIk').disabled=!ik.journeys.length;
 const jb=$('ikJourneys');jb.replaceChildren();
 for(const j of [...ik.journeys].reverse().slice(0,200)){const tr=document.createElement('tr');tr.dataset.journey=j.id;const cell=(t,c)=>{const td=document.createElement('td');td.textContent=t;if(c)td.className=c;tr.append(td);return td};
  cell(tableDate(j.date));cell(j.label);cell(ikNumber(j.km),'right');cell(j.roundTrip?'oui':'non');cell(String(j.count),'right');cell(ikNumber(Math.round(j.km*(j.roundTrip?2:1)*j.count*10)/10),'right');
  const del=document.createElement('button');del.type='button';del.className='warn';del.textContent='Supprimer';del.onclick=()=>saveIk({...model.ik,journeys:model.ik.journeys.filter(x=>x.id!==j.id)});cell('').append(del);jb.append(tr)}
 status.textContent=`${ik.cv==='3'?'3 CV et moins':ik.cv==='7'?'7 CV et plus':ik.cv+' CV'}${ik.electric?' électrique':''} · remboursement ${ikFrequencyLabels[ik.frequency]}${ik.delay?', '+ik.delay+' j après la fin de période':''} sur ${ik.personalAccount}${ik.companyAccount?', payé par '+ik.companyAccount:''}.`;
}
$('saveIk').onclick=()=>saveIk(ikSettingsFromForm(),'Réglages des IK enregistrés.');
$('deleteIk').onclick=()=>{if(!confirm('Supprimer les réglages, trajets et déplacements des IK ? Aucune opération n’est modifiée.'))return;delete model.ik;$('ikStatus').textContent='IK supprimées.';$('ikStatus').dataset.keep='1';save();render()};
$('ikJourneyTrip').onchange=()=>{const t=model.ik?.trips.find(x=>x.id===$('ikJourneyTrip').value);if(t){$('ikJourneyLabel').value=t.label;$('ikJourneyKm').value=ikNumber(t.km)}};
$('addIkTrip').onclick=()=>{if(saveIk({...model.ik,trips:[...model.ik.trips,{id:uid(),label:$('ikTripLabel').value,km:$('ikTripKm').value.replace(/\s/g,'')}]},'Trajet enregistré.')){$('ikTripLabel').value='';$('ikTripKm').value=''}};
$('addIkJourney').onclick=()=>{if(saveIk({...model.ik,journeys:[...model.ik.journeys,{id:uid(),date:$('ikJourneyDate').value,label:$('ikJourneyLabel').value,km:$('ikJourneyKm').value.replace(/\s/g,''),roundTrip:$('ikJourneyRoundTrip').checked,count:$('ikJourneyCount').value}]},'Déplacement ajouté.'))$('ikJourneyCount').value='1'};
$('exportIk').onclick=()=>{
 const ik=model.ik,num=v=>String(v).replace('.',','),q=v=>/[;"\n]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v;
 const lines=['date;libellé;km aller;aller-retour;fois;km'];
 for(const j of ik.journeys)lines.push([j.date.split('-').reverse().join('/'),q(j.label),num(j.km),j.roundTrip?'oui':'non',j.count,num(Math.round(j.km*(j.roundTrip?2:1)*j.count*10)/10)].join(';'));
 lines.push('','période;km;cumul de l’année;IK (€)');
 for(const p of QBudgetEngine.ikSchedule(model))lines.push([p.period,num(p.km),num(p.yearKm),num(p.amount.toFixed(2))].join(';'));
 lines.push('',`barème;${ik.cv} CV${ik.electric?' électrique':''};${num(ik.scale.a1)};${num(ik.scale.a2)};${num(ik.scale.b2)};${num(ik.scale.a3)}`);
 download('\ufeff'+lines.join('\r\n'),'qbudget-ik.csv','text/csv;charset=utf-8');
};
// 0.26.4 : compte courant d'associé (calcul dans le moteur). Aucun réglage par défaut.
const ccaStates={remboursee:'Remboursée',partielle:'Partiellement remboursée',a_rembourser:'À rembourser'};
function renderCca(){
 const category=(model.tagCategories||[]).find(c=>c.name==='Entité'&&c.source!=='type'),entities=category?.tags||[];
 const sel=$('ccaCompany'),c=model.cca,prev=sel.value;
 sel.replaceChildren(new Option('Choisir…',''),...entities.map(t=>new Option(t,t)));
 if(c){sel.value=entities.find(t=>t.toLocaleLowerCase('fr')===c.company.toLocaleLowerCase('fr'))||'';$('ccaStartAmount').value=c.startAmount===null?'':decimalFormatter.format(c.startAmount);$('ccaStartDate').value=c.startDate||''}
 else if(entities.includes(prev))sel.value=prev;
 $('deleteCca').hidden=!c;
 const host=$('ccaSummary'),body=$('ccaFrais');host.replaceChildren();body.replaceChildren();$('ccaFraisWrap').hidden=true;
 const status=$('ccaStatus');
 if(!c){status.textContent=status.dataset.keep?status.textContent:'Choisis l’Entité de la société pour suivre le CCA. Le solde de départ (celui de ton comptable) est facultatif.';delete status.dataset.keep;return}
 const at=$('asof').value||today,until=$('horizon').value||at,s=QBudgetEngine.ccaStatement(model,at,until);
 if(!s){status.textContent='Date bancaire invalide.';return}
 status.textContent=(s.companyAccounts.length?'Comptes de la société : '+s.companyAccounts.join(' · ')+'.':'Aucun compte n’a l’Entité « '+s.company+' » (Réglages › Comptes) : tous les comptes sont lus comme perso.')+(s.startDate?' Opérations comptées après le '+displayDate(s.startDate)+'.':'');
 const block=(entity,title,rows)=>host.append(figureBlock(title,rows,{cca:entity}));
 const due=s.frais.items.filter(i=>i.state!=='remboursee');
 block('apports','Apports',[['Solde de départ',amount(s.apports.start),'',s.startDate?'Au '+displayDate(s.startDate):''],['Apports ajoutés',amount(s.apports.added)],['Remboursés',amount(s.apports.repaid)],['Reste dû',amount(s.apports.balance)]]);
 block('frais','Notes de frais',[['Dépensé',amount(s.frais.spent)],['Remboursé',amount(s.frais.repaid)],
  s.frais.overpaid>0?['Trop remboursé',amount(s.frais.overpaid),'is-warning','Remboursement en double ou frais non tagués']:['Reste dû',amount(Math.max(0,s.frais.balance)),'',due.length?due.length+' note'+(due.length>1?'s':'')+' à rembourser':'Tout est remboursé']]);
 const rows=[['À la date bancaire',amount(s.total),s.total<0?'is-negative':'']];
 if(s.until>s.at)rows.push(['Fin de période',amount(s.projected),s.projected<0?'is-negative':'',s.projected!==s.total?'Avec les opérations prévues':'Aucune opération prévue']);
 block('total','CCA total',rows);
 const items=[...s.frais.items].reverse().slice(0,60);
 for(const item of items){const tr=document.createElement('tr');tr.dataset.id=item.id;tr.dataset.state=item.state;
  const cell=(text,cls)=>{const td=document.createElement('td');td.textContent=text;if(cls)td.className=cls;tr.append(td)};
  cell(tableDate(item.date));cell(item.desc);cell(item.bank);cell(amount(item.amount),'right');
  cell(item.state==='remboursee'?ccaStates.remboursee+' le '+tableDate(item.paidDate):item.state==='partielle'?ccaStates.partielle+' · reste '+amount(item.remaining):ccaStates.a_rembourser,item.state==='remboursee'?'':'is-due');
  const source=model.rows.find(r=>r.id===item.id),vatCell=document.createElement('td');if(source&&Number(source.amount)<0)vatCell.append(vatInput(source));else vatCell.textContent='—';tr.append(vatCell);
  body.append(tr)}
 $('ccaFraisWrap').hidden=!items.length;
}
$('saveCca').onclick=()=>{
 try{model.cca=QBudgetEngine.validateCca({company:$('ccaCompany').value,startAmount:$('ccaStartAmount').value,startDate:$('ccaStartDate').value});save();render()}
 catch(error){$('ccaStatus').textContent='CCA non enregistré : '+error.message}
};
$('deleteCca').onclick=()=>{if(!confirm('Supprimer le réglage du CCA ? Aucune opération n’est modifiée.'))return;delete model.cca;$('ccaStartAmount').value='';$('ccaStartDate').value='';$('ccaStatus').textContent='Réglage du CCA supprimé.';$('ccaStatus').dataset.keep='1';save();render()};
function renderPilotDetails(forecast){
 const {at,until,opening,minimum,events,diagnostics=[]}=forecast;
 const minimumDate=minimum===opening?at:events.find(event=>event.balance===minimum)?.date;
 const validPeriod=until>=at;
 const low=$('minBalance');
 low.textContent=minimum===null||!validPeriod?'Indisponible':amount(minimum);
 low.classList.toggle('is-negative',minimum!==null&&minimum<0&&validPeriod);
 $('minBalanceDate').textContent=minimum===null||!validPeriod?'':until<=at?'Sans prévision sur la période':minimumDate===at?'À la date bancaire':'Le '+displayDate(minimumDate);
 const list=$('agendaList');
 list.replaceChildren();
 for(const event of events){
  const item=document.createElement('li');item.className='agenda-item';
  const date=document.createElement('time');date.dateTime=event.date;date.textContent=displayDate(event.date);
  const detail=document.createElement('div');detail.className='agenda-detail';
  const label=document.createElement('strong');label.textContent=event.desc;
  const account=document.createElement('small');account.textContent=event.account;
  detail.append(label,account);
  const value=document.createElement('span');value.className='agenda-amount '+(event.amount<0?'minus':'plus');
  value.textContent=event.currency&&event.currency!=='EUR'?decimalFormatter.format(event.amount)+' '+event.currency:amount(event.amount);
  item.append(date,detail,value);list.append(item);
 }
 const euros=events.filter(e=>!e.currency||e.currency==='EUR'),sum=test=>euros.filter(test).reduce((t,e)=>t+e.amount,0);
 $('agendaStatus').textContent=!validPeriod?'L’horizon précède la date de consultation.'
  :!events.length?'Aucune échéance sur cet horizon.'
  :`${events.length} échéance(s) jusqu’au ${displayDate(until)} · entrées ${amount(sum(e=>e.amount>0))} · sorties ${amount(sum(e=>e.amount<0))}`+(events.length>5?' · faire défiler la liste':'');
 list.classList.toggle('is-scrollable',events.length>5);
 const missing=(selected?[selected]:QBudgetEngine.includedAccountNames(model)).some(account=>!model.references[account]);
 const warning=$('warning');
 $('cashWarningText').textContent=diagnostics.join(' ')||(missing?'Renseigne un solde de référence pour calculer la trésorerie.':'');
 const late=missing||diagnostics.length?[]:QBudgetEngine.lateAccounts(model,at,selected),count=late.reduce((n,l)=>n+l.events,0);
 $('lateAccounts').hidden=!late.length;
 const byDate=new Map();for(const l of late){if(!byDate.has(l.until))byDate.set(l.until,[]);byDate.get(l.until).push(l.account)}
 $('lateTitle').textContent='Relevés à compléter : '+[...byDate].map(([date,names])=>`${names.join(', ')} (arrêté${names.length>1?'s':''} au ${displayDate(date)})`).join(' · ');
 $('lateDetail').textContent=(count?`${count} échéance${count>1?'s':''} tombée${count>1?'s':''} depuis ${count>1?'restent prévues':'reste prévue'}. `:'')+'Un virement récent entre tes comptes peut compter deux fois d’ici là.';
 $('pilotOpenAccounts').hidden=!missing;
 warning.hidden=!diagnostics.length&&!missing;
}
function clearBulkSelection(){selectedRowIds.clear();updateBulkStatus()}
function updateBulkStatus(message=''){
 const count=selectedRowIds.size;
 $('bulkStatus').textContent=message||count+' opération(s) sélectionnée(s). Les prévisions calculées sont exclues.';
 $('applyBulkTag').disabled=!count;
 $('clearSelectedRows').disabled=!count;
 $('selectVisibleRows').disabled=!displayedEditableIds.length;
 updateTagRemovalPreview();
}
$('selectVisibleRows').onclick=()=>{for(const id of displayedEditableIds)selectedRowIds.add(id);updateBulkStatus();renderRows()};
$('clearSelectedRows').onclick=()=>{clearBulkSelection();renderRows()};
$('applyBulkTag').onclick=()=>{
 if(!selectedRowIds.size)return;
 try{
  const values=QBudgetTags.parseTagList($('bulkTag').value);
  const result=QBudgetTags.addTags(model,[...selectedRowIds],values.join(', '));
  save();selectedRowIds.clear();render();
  updateBulkStatus(`Tags « ${values.join(', ')} » : ${result.changed} opération(s) modifiée(s) sur ${result.selected} sélectionnée(s) · ${result.alreadyPresent} avec tous ces tags déjà présents.`);
 }catch(error){updateBulkStatus(error.message)}
};
// Taguer les correspondances sans pagination : action explicite après aperçu et confirmation.
// Ne modifie jamais les lignes FORECAST (générées et absentes du modèle enregistré).
let matchingSavedRows=[];
function updateMatchingTagButton(){
 $('applyMatchingTag').disabled=!matchingSavedRows.length||!$('search').value.trim()||!!$('searchError').textContent||!$('bulkTag').value.trim();
}
$('bulkTag').addEventListener('input',()=>{updateMatchingTagButton();updateBulkStatus()});
$('applyMatchingTag').onclick=()=>{
 const filter=operationFilter();
 if(!filter.search.trim()||filter.searchError)return;
 // Mêmes opérations que l'aperçu : période partagée comprise.
 const period=analysisPeriod(),context=QBudgetEngine.createReadContext(model);
 const matches=inAccount().filter(r=>!QBudgetEngine.isFloating(r)&&r.date<=period.to&&(!period.from||r.date>=period.from)&&QBudgetEngine.operationMatchesFilter(model,r,filter,context)&&(!chartSelection||chartSelection.ids.has(r.id)));
 const tag=$('bulkTag').value.trim();
 if(!matches.length||!tag)return;
 try{
  const values=QBudgetTags.parseTagList(tag);
  if(!confirm(`Ajouter les tags « ${values.join(', ')} » aux ${matches.length} opération(s) enregistrée(s) correspondant à la recherche ?\nLes tags existants sont conservés. Les prévisions ne seront pas modifiées.`))return;
  const result=QBudgetTags.addTags(model,matches.map(r=>r.id),tag);
  save();clearBulkSelection();render();
  updateBulkStatus(`Tags « ${values.join(', ')} » : ${result.changed} opération(s) modifiée(s) / ${result.selected} correspondance(s) · ${result.alreadyPresent} avec tous ces tags déjà présents.`);
 }catch(e){updateBulkStatus(e.message)}
};
function updateTagRemovalPreview(){
 const tag=$('bulkTag').value.trim(),error=!!$('searchError').textContent;
 $('removeBulkTag').disabled=$('removeMatchingTag').disabled=true;
 if(!tag){$('bulkRemovePreview').textContent='Saisis le tag à retirer pour voir le nombre d’opérations concernées.';return}
 if(tag.includes(',')){$('bulkRemovePreview').textContent='Ajout : plusieurs tags séparés par des virgules. Pour un retrait, saisis un seul tag.';return}
 try{
  const selected=QBudgetTags.removeTagPreview(model,[...selectedRowIds],tag),all=QBudgetTags.removeTagPreview(model,matchingSavedRows.map(r=>r.id),tag);
  $('removeBulkTag').disabled=error||!selected.changed;$('removeMatchingTag').disabled=error||!all.changed;
  $('bulkRemovePreview').textContent=`Retrait manuel possible : ${selected.changed}/${selected.selected} sur la sélection · ${all.changed}/${all.selected} dans les résultats actuels.`+(all.automatic?` Le tag restera présent par association sur ${all.automatic} opération(s).`:'');
 }catch(error){$('bulkRemovePreview').textContent=error.message}
}
function removeManualTags(ids,scope){
 const tag=$('bulkTag').value.trim();
 try{
  if(operationFilter().searchError)return;
  const preview=QBudgetTags.removeTagPreview(model,ids,tag);
  if(!preview.changed){updateBulkStatus(preview.automatic?'Aucun tag manuel à retirer ; ce tag provient d’une association. Modifie cette association dans l’éditeur.':'Aucun tag manuel correspondant à retirer.');return}
  if(!confirm(`Retirer le tag manuel « ${tag} » de ${preview.changed} opération(s) parmi ${preview.selected} ${scope} ?\nLes autres tags et annotations sont conservés.`+(preview.automatic?`\nIl restera affiché par association sur ${preview.automatic} opération(s).`:'')))return;
  const result=QBudgetTags.removeTag(model,ids,tag);
  clearChartSelection();save();clearBulkSelection();render();
  updateBulkStatus(`Tag manuel « ${tag} » retiré de ${result.changed} opération(s).`+(result.automatic?` Encore présent par association sur ${result.automatic} opération(s) : modifie l’association si nécessaire.`:''));
 }catch(error){updateBulkStatus(error.message)}
}
$('removeBulkTag').onclick=()=>removeManualTags([...selectedRowIds],'sélectionnée(s)');
$('removeMatchingTag').onclick=()=>removeManualTags(matchingSavedRows.map(r=>r.id),'correspondant aux filtres actuels');
$('moreOperations').onclick=()=>{tableRowLimit+=150;renderRows()};
function renderRows(){
 const period=analysisPeriod(),at=period.at,until=period.to,inPeriod=r=>r.date<=until&&(!period.from||r.date>=period.from);
 renderPeriodInfo(period);
 const saved=inAccount().filter(r=>!QBudgetEngine.isFloating(r)&&inPeriod(r));
 const forecastUntil=$('horizon').value||at,inForecastPeriod=r=>r.date<=forecastUntil&&(!period.from||r.date>=period.from);
 const forecastRows=forecastUntil>at?QBudgetEngine.recurrencePreview(model,at,forecastUntil,selected).filter(inForecastPeriod):[];
 if($('estimatePast').checked&&period.from)forecastRows.push(...QBudgetEngine.pastPreview(model,period.from,selected).filter(inPeriod));
 const filter=operationFilter();
 let rows=filteredAnalysisRows([...saved,...forecastRows]);
 if(chartSelection)rows=rows.filter(r=>chartSelection.ids.has(r.id));
 // Lier au Sunburst : les catégories retirées du camembert quittent aussi la liste (signalé sous la liste).
 let linkedHidden=0;
 if(!chartSelection&&donutLinked&&analysisExcludedIds.size){const before=rows.length;rows=rows.filter(r=>!analysisExcludedIds.has(r.id));linkedHidden=before-rows.length;}
 matchingSavedRows=rows.filter(r=>!r.forecast);
 const futureCount=rows.length-matchingSavedRows.length;
 $('searchPreview').textContent=filter.searchError
  ?filter.searchError
  :`${matchingSavedRows.length} opération(s) enregistrée(s) correspondante(s) · ${futureCount} prévision(s) en lecture seule. La liste ci-dessous constitue l’aperçu avant taggage.`;
 $('searchPreview').classList.toggle('filter-error',!!filter.searchError);
 updateMatchingTagButton();
 const mode=$('sort').value;
 rows.sort((a,b)=>mode==='amount'?a.amount-b.amount:mode==='asc'?a.date.localeCompare(b.date):b.date.localeCompare(a.date));
 const context=QBudgetEngine.createReadContext(model),body=$('rows');body.replaceChildren();
 displayedEditableIds=rows.slice(0,tableRowLimit).filter(r=>!r.forecast).map(r=>r.id);
 for(const id of [...selectedRowIds])if(!displayedEditableIds.includes(id))selectedRowIds.delete(id);
 updateBulkStatus();
 $('moreOperations').hidden=rows.length<=tableRowLimit;
 $('tableInfo').textContent=chartSelection
  ?`${chartSelection.source} · ${rows.length} opération(s) à l'origine de ${amount(chartSelection.total)} de dépenses · sélection sans effet sur les soldes`
  :`${saved.length} opération(s) datée(s) enregistrée(s) · ${forecastRows.length} prévision(s) calculée(s), non enregistrée(s) · ${Math.min(rows.length,tableRowLimit)}/${rows.length} lignes affichées${linkedHidden?` · ${linkedHidden} masquée(s) : catégories retirées du camembert (lié au Sunburst)`:''} · prévisions en jaune du ${displayDate(at)} au ${displayDate(forecastUntil)} · tags et contrôles sous chaque opération`;
 for(const r of rows.slice(0,tableRowLimit)){
  const n=r.forecast?{}:notes(r),tr=document.createElement('tr');
  tr.className='operation-main'+(r.forecast?' forecast-row':!selected&&(model.excludedAccounts||[]).includes(r.bank)?' excluded-row':'');
  function cell(v,cls=''){const td=document.createElement('td');td.textContent=v;td.className=cls;tr.append(td);return td}
  if(r.forecast)cell('—');else{
   const check=document.createElement('input');check.type='checkbox';check.className='bulk-checkbox';check.checked=selectedRowIds.has(r.id);
   check.title='Sélectionner pour ajouter un tag';check.setAttribute('aria-label','Sélectionner '+r.desc);
   check.onchange=()=>{if(check.checked)selectedRowIds.add(r.id);else selectedRowIds.delete(r.id);updateBulkStatus()};cell('').append(check);
  }
  if(r.manual){
   const dt=document.createElement('input');dt.type='date';dt.value=r.date;dt.title='Effacer la date pour remettre l’opération à dater';
   dt.addEventListener('change',()=>{if(dt.value&&dt.value!==(r.date||'')&&r.nature==='planned'&&dt.value<=($('asof').value||today)){alert('Pour une opération prévue, choisis une date après la consultation ou passe-la en « Réalisé » dans l’éditeur.');dt.value=r.date||'';return}r.date=dt.value||null;if(!dt.value)r.nature='planned';save();render()});cell('').append(dt);
  }else cell(tableDate(r.date));
  cell(key(r));cell(r.desc);cell(amount(r.amount),'right '+(r.amount<0?'minus':'plus'));
  const origin=cell('');const badge=document.createElement('span');
  badge.className='status'+(r.forecast?' forecast-status':r.nature==='planned'?' planned-status':'');
  badge.textContent=(r.past?'ESTIMÉ · avant import':r.forecast?'PRÉVISION · calculée':r.nature==='planned'?'PRÉVU · saisi':r.manual?'RÉALISÉ · manuel':'RÉALISÉ · importé')+(!selected&&(model.excludedAccounts||[]).includes(r.bank)?' · HORS CUMUL':'');origin.append(badge);

  // Une opération = deux lignes visuelles, mais une seule écriture dans le moteur.
  const detail=document.createElement('tr');detail.className='operation-detail'+(r.forecast?' forecast-row':!selected&&(model.excludedAccounts||[]).includes(r.bank)?' excluded-row':'');
  const detailCell=document.createElement('td');detailCell.colSpan=6;detail.append(detailCell);
  const content=document.createElement('div');content.className='operation-detail-content';detailCell.append(content);
  const labels=document.createElement('div');labels.className='operation-tag-groups';content.append(labels);
  const organized=QBudgetEngine.organizedTags(model,r,context);
  let visible=0;
  function group(name,values,extraClass=''){
   if(!values.length)return;
   visible++;
   const el=document.createElement('span');el.className='operation-tag-group '+extraClass;
   const label=document.createElement('strong');label.textContent=name+' :';
   const value=document.createElement('span');value.textContent=values.join(' · ');
   el.append(label,value);labels.append(el);
  }
  for(const dimension of organized.values)group(dimension.name,dimension.values);
  group('Libres',organized.other,'operation-tag-other');
  if(!visible){const none=document.createElement('span');none.className='operation-no-tags';none.textContent='Aucun tag';labels.append(none)}

  const controls=document.createElement('div');controls.className='operation-detail-controls';content.append(controls);
  if(r.forecast){
   const rule=document.createElement('span');rule.className='operation-detail-note';rule.textContent='Récurrence : '+(model.rules[r.ruleId]?.desc||r.ruleId||'règle calculée');controls.append(rule);
  }else{
   function field(labelText,control){const label=document.createElement('label');label.className='operation-detail-field';const name=document.createElement('span');name.textContent=labelText;label.append(name,control);controls.append(label);return control}
   const tag=document.createElement('input');tag.className='tag';tag.value=QBudgetEngine.manualTagsFor(model,r).join(', ');tag.placeholder=r.category||'Ajouter un tag';
   tag.addEventListener('change',()=>{setTags(r,tag.value);render()});field('Tags manuels',tag);
   field('TVA (€ ou %)',vatInput(r));
   const automatic=QBudgetEngine.automaticTagsFor(model,r,context);
   if(automatic.length){const manualSet=new Set(QBudgetEngine.manualTagsFor(model,r).map(t=>t.toLocaleLowerCase('fr'))),guessed=automatic.filter(t=>!manualSet.has(t.toLocaleLowerCase('fr')));const info=document.createElement('span');info.className='operation-detail-note';info.textContent=guessed.length?'Tags devinés : '+guessed.join(', ')+' · à confirmer dans Classer › À vérifier':'Associations : '+automatic.join(', ')+' · confirmés';controls.append(info)}
   const typ=document.createElement('select');for(const [value,label] of [['','Non défini'],['ponctuel','Ponctuel'],['recurrent','Récurrent']])typ.add(new Option(label,value));
   typ.value=n.type||'';typ.addEventListener('change',()=>{if(typ.value==='recurrent')connectRule(r);else{update(r,{type:typ.value,ruleId:null});render()}});field('Périodicité',typ);
   const rule=document.createElement('button');rule.className='secondary';rule.type='button';const linked=model.rules[n.ruleId];rule.textContent=linked?linked.desc:'Lier / créer';rule.onclick=()=>connectRule(r);controls.append(rule);
   if(r.duplicate?.toLowerCase()==='oui'){
    const duplicate=document.createElement('span');duplicate.className='operation-duplicate';duplicate.textContent='Doublon potentiel';controls.append(duplicate);
   }
  }
  body.append(tr,detail);
 }
 $('empty').style.display=rows.length?'none':'block';$('empty').textContent=rows.length>0?'':'Aucune opération à afficher.';
}

function update(r,patch){model.notes[r.id]={...notes(r),...patch};save()}
function setTags(r,text){const tags=[...new Set(text.split(',').map(s=>s.trim()).filter(Boolean))];model.notes[r.id]={...notes(r),tags,tag:tags[0]||''};save()}
function renderPending(){
 const tags=$('pendingTags').value.split(',').map(s=>s.trim()).filter(Boolean);
 const all=QBudgetEngine.pendingOperations(model,{account:selected});
 const rows=QBudgetEngine.pendingOperations(model,{account:selected,tags,mode:$('pendingTagMode').value,search:$('pendingSearch').value});
 $('pendingCount').textContent=all.length;
 const context=QBudgetEngine.createReadContext(model),body=$('pendingRows');body.replaceChildren();$('pendingEmpty').style.display=rows.length?'none':'block';
 $('pendingEmpty').textContent=all.length?'Aucun résultat pour ces filtres.':'Aucune opération à dater.';
 for(const r of rows){
   const tr=document.createElement('tr');const cell=()=>{const td=document.createElement('td');tr.append(td);return td};
   const acct=document.createElement('select');acct.add(new Option('À attribuer',''));for(const name of accounts())acct.add(new Option(name,name));acct.value=r.bank||'';acct.onchange=()=>{r.bank=acct.value;r.account=acct.value;save();render()};cell().append(acct);
   const desc=document.createElement('input');desc.value=r.desc||'';desc.onchange=()=>{if(!desc.value.trim()){alert('Libellé requis');desc.value=r.desc;return}r.desc=desc.value.trim();save();renderPending()};cell().append(desc);
   const val=document.createElement('input');val.type='number';val.step='0.01';val.value=r.amount;val.onchange=()=>{const n=numeric(val.value);if(n===null){alert('Montant invalide');val.value=r.amount;return}r.amount=n;save();renderPending()};cell().append(val);
   const tag=document.createElement('input');tag.className='tag';tag.value=QBudgetEngine.manualTagsFor(model,r).join(', ');tag.onchange=()=>{setTags(r,tag.value);renderPending()};const tagCell=cell();tagCell.append(tag);const automatic=QBudgetEngine.automaticTagsFor(model,r,context);if(automatic.length){const info=document.createElement('small');info.textContent='Associations : '+automatic.join(', ');tagCell.append(info)}
   const date=document.createElement('input');date.type='date';cell().append(date);
   const nature=document.createElement('select');nature.add(new Option('Prévu','planned'));nature.add(new Option('Réalisé','actual'));nature.value=r.nature==='actual'?'actual':'planned';cell().append(nature);
   const actions=document.createElement('div');actions.className='queue-actions';const schedule=document.createElement('button');schedule.textContent='Dater';schedule.onclick=()=>{if(!date.value){alert('Choisis une date dans le calendrier.');return}if(!r.bank){alert('Attribue un compte pour dater cette opération.');return}if(nature.value==='planned'&&date.value<=($('asof').value||today)){alert('Pour une opération prévue, choisis une date après la consultation ; sinon sélectionne « Réalisé ».');return}r.date=date.value;r.nature=nature.value;save();render()};const del=document.createElement('button');del.className='warn';del.textContent='Supprimer';del.onclick=()=>{if(!confirm('Supprimer définitivement cette opération manuelle à dater ?'))return;model.rows=model.rows.filter(row=>row!==r);delete model.notes[r.id];save();render()};actions.append(schedule,del);cell().append(actions);body.append(tr);
 }
}
// Ne jamais recalculer Plotly ni reconstruire les milliers de lignes d'une vue cachée.
function render(){
 refreshForecastDates();renderPeriodInfo();
 renderBankMatches();renderTransferBacklog();
 const pending=model.rows.filter(QBudgetEngine.isFloating).length;
 for(const id of ['pilotPendingCount','editorPendingCount'])$(id).textContent=pending?String(pending):'';
 scheduleTodo(pending);
 if(activeView==='editor'){
  if(editorPage==='pending')renderPending();
  else if(editorPage==='associations')renderLabelAssociations();
  else if(editorPage==='categories')renderTagCategories();
  else if(editorPage==='journal')editorApi?.render();
 }else{
  renderAccounts();
  if(activeView==='pilotage'){renderPilotDetails(renderSummary());renderTreasuries();renderCca();renderVat();renderMealComparison();renderScenarios()}
  else if(activeView==='analysis'){
   renderAnalysisTagFilter();
   renderVisuals();renderRows();
  }else if(activeView==='settings'&&settingsPage==='rules'){renderMission();renderMeals();renderRules()}
  else if(activeView==='tools')renderIk();
 }
 renderImportHistory();
 $('importStatus').textContent=`${model.rows.length} opérations chargées · ${accounts().length} compte(s) · ${$('storageWarning').hidden?'stockage local au navigateur':'modifications en mémoire'}`;
}
// Prévisualisation isolée : aucun changement du modèle tant que l'import n'est pas confirmé.
let normalization=null,bankConfig=QBudgetBankConfig;
function clearNormalization(message){normalization=null;$('importRaw').disabled=true;$('downloadNormalized').disabled=true;$('normalizationPreview').classList.add('hidden');$('normalizationRows').replaceChildren();$('normalizationStatus').textContent=message}
$('rawCsv').onchange=()=>clearNormalization('Prêt à normaliser : '+$('rawCsv').files.length+' fichier(s) sélectionné(s).');
$('bankConfigFile').onchange=async()=>{const file=$('bankConfigFile').files[0];if(!file)return;try{const cfg=JSON.parse(await file.text());if(!Array.isArray(cfg.banques)||!cfg.banques.length)throw Error('banques[] manquant');QBudgetNormalize.outputSpec(cfg);bankConfig=cfg;clearNormalization('Configuration personnalisée chargée. Relance la normalisation.')}catch(e){alert('Configuration invalide : '+e.message)}};
$('resetBankConfig').onclick=()=>{bankConfig=QBudgetBankConfig;$('bankConfigFile').value='';clearNormalization('Profils bancaires fournis restaurés. Relance la normalisation.')};
$('normalizeRaw').onclick=async()=>{
 clearNormalization('Normalisation locale en cours…');$('normalizeRaw').disabled=true;
 try{
  const files=Array.from($('rawCsv').files);
  if(!files.length)throw Error('Sélectionne au moins un CSV bancaire brut');
  const raw=await Promise.all(files.map(async file=>({name:file.name,content:await file.arrayBuffer()})));
  const result=await QBudgetNormalize.normalizeFiles(raw,bankConfig);
  // Vérification de bout en bout avant import : l'importeur de qbudget doit accepter la sortie.
  const items=readCsv(result.csv);
  if(items.length!==result.rows.length)throw Error('Nombre de lignes incohérent entre normalisation et lecture qbudget');
  normalization={...result,items};
  const detail=result.sources.map(x=>`${x.banque} : ${x.count} (${x.name})${x.ignored?`, ${x.ignored} en cours ignorée(s), à réimporter une fois réglée(s)`:''}${x.badVat?`, ${x.badVat} TVA incohérente(s) à renseigner`:''}`).join(' · ');
  $('normalizationStatus').textContent=`${result.rows.length} opération(s) prêtes · ${result.duplicates} doublon(s) potentiel(s) conservé(s). ${detail}. Aperçu des 20 premières lignes.`;
  const tbody=$('normalizationRows');tbody.replaceChildren();
  for(const r of result.rows.slice(0,20)){
   const tr=document.createElement('tr');
   for(const col of [r.date,r.banque,r.description,r.montant,r.doublon_potentiel||'—',r.source]){const td=document.createElement('td');td.textContent=col;tr.append(td)}
   tbody.append(tr);
  }
  $('normalizationPreview').classList.remove('hidden');$('importRaw').disabled=false;$('downloadNormalized').disabled=false;
 }catch(e){const details=e.details?.slice(0,20).join(' | ');clearNormalization(e.message+(details?' — '+details:''))}finally{$('normalizeRaw').disabled=false}
};
// Les ambiguïtés sont conservées dans le registre ; aucune question pendant l’import.
function resolveBankIdentity(){return 'defer'}
function openBankMatches(){
 showView('editor','matches');
}
function renderBankMatches(){
 const pending=(model.bankIdentities||[]).filter(e=>e.pendingMatch),ids=new Set(model.rows.map(r=>r.id));
 const present=pending.filter(e=>ids.has(e.id)).length;
 refreshAutoAttachments();guessedGroups=QBudgetTags.guessedTags(model);
 const guessedCount=guessedGroups.reduce((n,g)=>n+g.rows.length,0);
 const classificationCount=model.pendingClassifications?.length||0,reviewCount=validImportReviews().length,recurrenceCount=pendingRecurrences().length+guessedCount;
 $('bankMatchesCount').textContent=pending.length+classificationCount+reviewCount+recurrenceCount;
 $('bankMatchesNotice').hidden=pending.length+classificationCount+reviewCount+recurrenceCount===0||activeView==='editor'&&editorPage==='matches';
 $('bankMatchesNoticeText').textContent=[
  reviewCount?`${reviewCount} doublon(s) possible(s) à examiner`:'',
  pending.length?`${pending.length} opération(s) à reconnaître`:'',
  classificationCount?`${classificationCount} classement(s) à replacer`:'',
  recurrenceCount-guessedCount?`${recurrenceCount-guessedCount} récurrence(s) à traiter`:'',
  guessedCount?`${guessedCount} tag(s) deviné(s) à confirmer`:''
 ].filter(Boolean).join(' · ');
 if(!$('bankMatchesDetails').open||$('editorScreen').hidden)return;
 const host=$('bankMatchesList');host.replaceChildren();renderImportReviews();renderRecurrenceDetection();renderGuessedTags();
 if(!pending.length&&!classificationCount){if(!reviewCount&&!(model.importIgnored||[]).length)host.textContent='Aucun doublon ni opération à reconnaître.';return}
 const describe=n=>[...(n.tags||[]),...(n.tag?String(n.tag).split(','):[])].filter((v,i,all)=>all.indexOf(v)===i).join(', ')||'aucun tag manuel';
 const issues=QBudgetEngine.pendingBankMatches(model);
 if(issues.length)renderBankMatchGroups(host,issues,describe);
 if(classificationCount)renderClassificationMatches(host);
}
// Rapprochements groupés : un traitement global des cas sans risque, puis des groupes par compte, libellé et montant.
const openMatchGroups=new Set();
function applyBankMatches(update,message){
 try{
  model=QBudgetAnnotations.reconcileClassification(update(model));clearChartSelection();clearBulkSelection();
  const saved=save();render();showOrphanAnnotations();
  $('bankMatchesStatus').textContent=message+(saved?' Les montants restent inchangés.':' Traité en mémoire : exporte tes annotations pour le conserver.');
 }catch(error){$('bankMatchesStatus').textContent=error.message}
}
function resolveSafeMatches(ids,scope){
 const preview=ids?ids.length:QBudgetEngine.pendingBankMatches(model).filter(i=>QBudgetEngine.safeBankMatchChoice(model,i)!==null).length;
 if(!preview||!confirm(`Traiter ${preview} cas évident(s)${scope}?\nChaque opération reprend les tags déjà posés quand toutes les réponses possibles donnent le même résultat, ou reste telle quelle s’il n’y a rien à reprendre. Les cas qui demandent ton avis restent dans la liste.`))return;
 let summary=null;
 applyBankMatches(current=>{const result=QBudgetEngine.resolveSafeBankMatches(current,ids);summary=result;return result.model},'');
 if(summary)$('bankMatchesStatus').textContent=`${summary.attached} opération(s) reconnue(s), tags repris · ${summary.distinct} nouvelle(s)${summary.skipped?' · '+summary.skipped+' laissée(s) à ton choix':''} · ${summary.remaining} restante(s) à vérifier. `+$('bankMatchesStatus').textContent;
}
function confirmGroupDistinct(ids,label){
 if(!confirm(`Les ${ids.length} opération(s) « ${label} » sont-elles toutes nouvelles ?\nElles restent comptées, sans reprendre les tags d’une ancienne opération.`))return;
 applyBankMatches(current=>ids.reduce((next,id)=>QBudgetEngine.resolveBankMatch(next,id,'new'),current),`${ids.length} opération(s) gardée(s) comme nouvelles.`);
}
// 0.33.0 : un choix = une réponse en clair et, dessous, ce qu'elle change.
function choiceButton(title,effect,primary=false){
 const b=document.createElement('button'),strong=document.createElement('strong'),small=document.createElement('small');
 b.type='button';b.className='choice'+(primary?'':' secondary');strong.textContent=title;small.textContent=effect;b.append(strong,small);return b;
}
function renderBankMatchGroups(host,issues,describe){
 const safe=new Set(issues.filter(i=>QBudgetEngine.safeBankMatchChoice(model,i)!==null).map(i=>i.id));
 const bar=document.createElement('div');bar.className='bank-match-bulk';
 const summary=document.createElement('p');summary.textContent=`Opérations à reconnaître · ${issues.length}, dont ${safe.size} cas évident(s)`;
 const all=document.createElement('button');all.type='button';all.id='resolveSafeMatches';all.textContent=`Traiter les ${safe.size} cas évidents`;all.disabled=!safe.size;
 all.onclick=()=>resolveSafeMatches(null,' ');
 const help=document.createElement('details');help.className='help';help.innerHTML='<summary title="Aide" aria-label="Aide">?</summary>';
 const helpText=document.createElement('p');helpText.className='mutednote';helpText.textContent='Ces opérations importées ressemblent à des opérations que tu avais déjà classées. qbudget demande s’il s’agit des mêmes, pour leur redonner leurs tags. Cas évident : quelle que soit la réponse, les tags obtenus sont identiques. Ni les montants ni les soldes ne changent.';help.append(helpText);
 bar.append(summary,all,help);host.append(bar);
 const groups=new Map();
 for(const issue of issues){
  const r=issue.row,key=JSON.stringify([r.bank,r.sourceAccount||'',String(r.desc||'').trim().toLocaleLowerCase('fr'),Number(r.amount),r.currency||'EUR']);
  if(!groups.has(key))groups.set(key,[]);groups.get(key).push(issue);
 }
 const ordered=[...groups.entries()].sort((a,b)=>b[1].length-a[1].length||a[0].localeCompare(b[0]));
 for(const [key,list] of ordered){
  const r=list[0].row,dates=list.map(i=>i.row.date).filter(Boolean).sort(),groupSafe=list.filter(i=>safe.has(i.id));
  const account=r.sourceAccount&&r.sourceAccount!==r.bank?r.bank+' · '+r.sourceAccount:r.bank;
  const group=document.createElement('details');group.className='bank-match-group';group.dataset.group=key;
  const head=document.createElement('summary');
  const title=document.createElement('strong');title.textContent=`${r.desc} · ${(r.currency||'EUR')==='EUR'?amount(Number(r.amount)):decimalFormatter.format(Number(r.amount))+' '+r.currency}`;
  const meta=document.createElement('span');meta.className='mutednote';
  meta.textContent=` ${account} · ${list.length} opération(s)${dates.length?' · '+(dates[0]===dates.at(-1)?tableDate(dates[0]):tableDate(dates[0])+' → '+tableDate(dates.at(-1))):''}`;
  head.append(title,meta);
  if(groupSafe.length){const badge=document.createElement('span');badge.className='bank-match-safe';badge.textContent=groupSafe.length===list.length?'cas évident':groupSafe.length+' cas évident(s)';head.append(badge)}
  group.append(head);
  const fill=()=>{
   if(group.dataset.filled)return;group.dataset.filled='1';
   const actions=document.createElement('div');actions.className='toolbar bank-match-group-actions';
   const safeButton=document.createElement('button');safeButton.type='button';safeButton.textContent=`Traiter les ${groupSafe.length} cas évidents du groupe`;safeButton.disabled=!groupSafe.length;
   safeButton.onclick=()=>resolveSafeMatches(groupSafe.map(i=>i.id),` du groupe « ${r.desc} » `);
   const distinctButton=document.createElement('button');distinctButton.type='button';distinctButton.className='secondary';distinctButton.textContent=`Toutes nouvelles (${list.length})`;
   distinctButton.onclick=()=>confirmGroupDistinct(list.map(i=>i.id),r.desc);
   if(groupSafe.length)actions.append(safeButton);actions.append(distinctButton);group.append(actions);
   for(const issue of list)group.append(bankMatchCard(issue,describe,safe.has(issue.id)));
  };
  group.addEventListener('toggle',()=>{if(group.open){openMatchGroups.add(key);fill()}else openMatchGroups.delete(key)});
  if(openMatchGroups.has(key)||ordered.length<=3){group.open=true;fill()}
  host.append(group);
 }
}
function bankMatchCard(issue,describe,isSafe){
  const row=issue.row,card=document.createElement('div');card.className='bank-match-item'+(isSafe?' is-safe':'');
  const account=row.sourceAccount&&row.sourceAccount!==row.bank?row.bank+' · '+row.sourceAccount:row.bank;
  const title=document.createElement('strong');title.textContent=`${row.date?tableDate(row.date):'Sans date'} · ${account} · ${row.desc} · ${decimalFormatter.format(Number(row.amount))} ${row.currency||'EUR'}`;card.append(title);
  const info=document.createElement('p');info.className='mutednote';info.textContent=(issue.present?'':'Absente du dernier relevé importé. ')+'Tags actuels : '+describe(model.notes[issue.id]||{});card.append(info);
  const controls=document.createElement('div');controls.className='toolbar';
  const label=document.createElement('label');label.className='field';label.textContent='L’avais-tu déjà classée ? Choisis laquelle';
  const select=document.createElement('select');select.setAttribute('aria-label','Rattacher '+row.desc);select.add(new Option('Choisir une ancienne opération',''));
  for(const candidate of issue.candidates){const n=candidate.note;select.add(new Option(`${candidate.reference||'Opération '+candidate.id.slice(-4)} · ${describe(n)}${n.ruleId?' · récurrence liée':''}`,candidate.id))}
  if(!issue.candidates.length){const empty=document.createElement('p');empty.className='mutednote';empty.textContent='Aucune ancienne opération ne correspond : il n’y a pas de tags à reprendre.';card.append(empty)}
  const attach=choiceButton('Oui, c’est elle','Reprend ses tags et sa récurrence.',true),distinct=choiceButton('Non, elle est nouvelle','Reste comptée, sans reprendre de tags.');attach.disabled=true;
  select.onchange=()=>{attach.disabled=!select.value};
  const decide=choice=>{
   try{model=QBudgetAnnotations.reconcileClassification(QBudgetEngine.resolveBankMatch(model,issue.id,choice));clearChartSelection();clearBulkSelection();const saved=save();render();showOrphanAnnotations();$('bankMatchesStatus').textContent=saved?(choice==='new'?'Gardée comme nouvelle opération.':'Opération reconnue : ses tags sont repris.')+' Les montants restent inchangés.':'Traité en mémoire : sauvegarde le budget pour le conserver.'}
   catch(error){$('bankMatchesStatus').textContent=error.message.startsWith('Conflit d’annotations')?'Les deux opérations ont des tags ou réglages différents. Rien n’a été écrasé : corrige-les dans le Journal, ou réponds « Non, elle est nouvelle ».':error.message}
  };
  attach.onclick=()=>decide(select.value);distinct.onclick=()=>decide('new');
  label.append(select);if(issue.candidates.length)controls.append(label,attach);controls.append(distinct);card.append(controls);
  return card;
}
function renderClassificationMatches(host){
 const matches=QBudgetAnnotations.pendingClassificationMatches(model);
 const waiting=matches.filter(match=>!match.candidates.length).length;
 const title=document.createElement('h3');title.textContent='Tags à replacer sur une opération';host.append(title);
 if(waiting){
  const info=document.createElement('p');info.className='mutednote';
  info.textContent=`${waiting} sans correspondance disponible. Ils seront recherchés à nouveau au prochain import bancaire.`;host.append(info);
 }
 for(const {key,entry,candidates} of matches){
  if(!candidates.length)continue;
  const card=document.createElement('div');card.className='bank-match-item';
  const heading=document.createElement('strong');
  heading.textContent=(entry.label||'Opération '+entry.id.slice(-8))+' · '+(entry.tags.join(', ')||'Sans tag');card.append(heading);
  const controls=document.createElement('div');controls.className='toolbar';
  const select=document.createElement('select');select.setAttribute('aria-label','Opération à laquelle rattacher le classement');
  select.add(new Option('Choisir une opération',''));
  for(const row of candidates){
   const detail=row.bankReference||row.id.slice(-8);
   const current=QBudgetEngine.manualTagsFor(model,row).join(', ')||'sans tag';
   select.add(new Option(`${row.date||'Sans date'} · ${row.bank} · ${row.desc} · ${detail} · ${current}`,row.id));
  }
  const attach=document.createElement('button');attach.type='button';attach.textContent='Mettre ces tags sur l’opération choisie';attach.disabled=true;
  const ignore=document.createElement('button');ignore.type='button';ignore.className='secondary';ignore.textContent='Abandonner ces tags';
  select.onchange=()=>{attach.disabled=!select.value};
  const resolve=target=>{
   try{
    model=QBudgetAnnotations.resolveClassificationMatch(model,key,target);
    clearChartSelection();clearBulkSelection();const saved=save();render();
    $('bankMatchesStatus').textContent=(target?'Tags remis sur l’opération.':'Tags abandonnés.')+(saved?'':' Modification conservée en mémoire.');
   }catch(error){$('bankMatchesStatus').textContent=error.message}
  };
  attach.onclick=()=>resolve(select.value);ignore.onclick=()=>resolve('');
  controls.append(select,attach,ignore);card.append(controls);host.append(card);
 }
}
$('openBankMatches').onclick=$('editorOpenBankMatches').onclick=openBankMatches;
$('bankMatchesDetails').addEventListener('toggle',()=>{if($('bankMatchesDetails').open)renderBankMatches()});
function openTransferBacklog(){
 showView('editor','transfers');
}
function detectTransfers(){
 try{
  model=QBudgetTransfers.scan(model);save();openTransferBacklog();
  const context=QBudgetEngine.createReadContext(model),pending=model.transferBacklog.filter(c=>QBudgetTransfers.status(model,c,context)==='pending');
  $('transferBacklogStatus').textContent=`Détection terminée : ${pending.length} proposition(s) à examiner. Aucun tag ajouté. La validation consiste à taguer les deux lignes ; ces décisions sont incluses dans les annotations JSON.`;
 }catch(error){$('transferBacklogStatus').textContent=error.message}
}
function tagTransfers(ids){
 if(!ids.length)return;
 try{model=QBudgetTransfers.acceptMany(model,ids);clearChartSelection();clearBulkSelection();save();render();$('transferBacklogStatus').textContent=`${ids.length} transfert(s) tagué(s). Retirer le tag d’une ligne rouvre la proposition. Les tags ajoutés depuis le tableau sont aussi reconnus.`}
 catch(error){$('transferBacklogStatus').textContent=error.message}
}
function renderTransferBacklog(){
 const context=QBudgetEngine.createReadContext(model),backlog=model.transferBacklog||[],states=new Map(backlog.map(c=>[c.id,QBudgetTransfers.status(model,c,context)])),pending=backlog.filter(c=>states.get(c.id)==='pending'),reviewed=backlog.filter(c=>states.get(c.id)!=='pending');
 $('transferBacklogCount').textContent=pending.length;$('editorOpenTransfers').textContent=pending.length?`Transferts · ${pending.length}`:'Transferts';$('transferReviewedCount').textContent=reviewed.length;
 if(!$('transferBacklogDetails').open||$('editorScreen').hidden)return;
 const analysis=QBudgetTransfers.analyze(model,context),fresh=new Map(analysis.candidates.map(c=>[c.id,c]));
 const ready=c=>fresh.has(c.id)&&JSON.stringify(fresh.get(c.id).evidence)===JSON.stringify(c.evidence);
 const readyIds=pending.filter(ready).map(c=>c.id);
 $('acceptAllTransfers').disabled=!readyIds.length;$('acceptAllTransfers').textContent=`Taguer les ${readyIds.length} transfert(s) proposé(s)`;$('acceptAllTransfers').onclick=()=>tagTransfers(readyIds);
 const node=(tag,text,cls='')=>{const n=document.createElement(tag);n.textContent=text;n.className=cls;return n};
 const describe=c=>`${c.evidence[0].date} · ${decimalFormatter.format(Math.abs(c.evidence[0].amount))} ${c.evidence[0].currency}`;
 const evidenceTable=rows=>{
  const wrap=node('div','','table-wrap');wrap.style.maxHeight='300px';wrap.style.overflow='auto';
  const table=document.createElement('table'),head=document.createElement('thead'),tr=document.createElement('tr');
  for(const caption of ['Date','Banque / compte source','Libellé','Montant','Tags actuels'])tr.append(node('th',caption));head.append(tr);table.append(head);
  const body=document.createElement('tbody');
  for(const e of rows){const r=document.createElement('tr');for(const value of [e.date,e.bank+(e.sourceAccount?' / '+e.sourceAccount:''),e.desc,decimalFormatter.format(Number(e.amount))+' '+e.currency,QBudgetEngine.tagsFor(model,context.rowsById.get(e.id)||e,context).join(', ')])r.append(node('td',value));body.append(r)}
  table.append(body);wrap.append(table);return wrap;
 };
 const host=$('transferBacklogList');host.replaceChildren();
 if(!pending.length)host.textContent='Aucune proposition à traiter. Les transferts déjà tagués restent consultables ci-dessous.';
 for(const c of pending){
  const card=node('div','','bank-match-item transfer-candidate');card.dataset.candidate=c.id;card.append(node('strong',describe(c)),evidenceTable(c.evidence));
  if(!ready(c))card.append(node('p','Paire absente, modifiée ou devenue ambiguë dans les données actuelles. Réimporte l’historique utile et relance la détection, ou ignore la proposition.','filter-error'));
  const controls=node('div','','toolbar'),accept=choiceButton('Oui, virement entre mes comptes','Tague les deux lignes : ni dépense, ni recette.',true),ignore=choiceButton('Non','Reste une dépense et une recette.');accept.disabled=!ready(c);accept.onclick=()=>tagTransfers([c.id]);
  ignore.onclick=()=>{try{model=QBudgetTransfers.ignore(model,c.id);save();render();$('transferBacklogStatus').textContent='Proposition ignorée. Elle reste réexaminable dans les décisions.'}catch(error){$('transferBacklogStatus').textContent=error.message}};
  controls.append(accept,ignore);card.append(controls);host.append(card);
 }
 // 0.30.0 : virements jumeaux, appariés à la main.
 $('transferChoices').replaceChildren(...analysis.choices.map(c=>{
  const line=node('div','','toolbar transfer-choice'),side=r=>r.bank+(r.sourceAccount?' / '+r.sourceAccount:'')+' · '+r.desc,select=document.createElement('select'),button=node('button','Taguer cette paire');line.dataset.out=c.out.id;
  select.setAttribute('aria-label','Entrée correspondant à '+side(c.out));select.append(...c.incoming.map(r=>new Option(side(r),r.id)));button.type='button';
  button.onclick=()=>{try{model=QBudgetTransfers.scan(QBudgetTransfers.pair(model,c.out.id,select.value));clearChartSelection();clearBulkSelection();save();render();$('transferBacklogStatus').textContent='Paire taguée. Les virements restants sont recalculés.'}catch(error){$('transferBacklogStatus').textContent=error.message}};
  line.append(node('span',`${tableDate(c.out.date)} · ${decimalFormatter.format(Math.abs(c.out.amount))} ${c.out.currency} · ${side(c.out)} →`),select,button);return line}));
 $('transferAmbiguousCount').textContent=analysis.ambiguous.length;$('transferAmbiguousList').replaceChildren(evidenceTable(analysis.ambiguous));
 const history=$('transferReviewedList'),opened=new Set([...history.querySelectorAll('[data-candidate]')].filter(card=>card.open).map(card=>card.dataset.candidate));history.replaceChildren();
 for(const c of reviewed){
  const validated=states.get(c.id)==='validated',card=node('details','','bank-match-item');card.dataset.candidate=c.id;card.open=opened.has(c.id);card.append(node('summary',describe(c)+' · '+(validated?'Tag présent sur les deux lignes':'Ignorée')),evidenceTable(c.evidence));
  if(!validated){const reopen=node('button','Réexaminer','secondary');reopen.type='button';reopen.onclick=()=>{try{model=QBudgetTransfers.reopen(model,c.id);save();render()}catch(error){$('transferBacklogStatus').textContent=error.message}};card.append(reopen)}history.append(card);
 }
}
$('editorDetectTransfers').onclick=detectTransfers;
$('editorOpenTransfers').onclick=openTransferBacklog;
$('transferBacklogDetails').addEventListener('toggle',()=>{if($('transferBacklogDetails').open)renderTransferBacklog()});
function showOrphanAnnotations(){
 const ids=new Set(model.rows.map(r=>r.id));
 const waiting=new Set(QBudgetEngine.pendingBankMatches(model).flatMap(p=>[p.id,...p.candidates.map(c=>c.id)]));
 const count=Object.keys(model.notes).filter(id=>!ids.has(id)&&!waiting.has(id)).length;
 if(count)$('importStatus').textContent=`${count} annotation(s) sans opération dans cet import, conservées. L’éditeur permet de les consulter et de les rattacher.`;
}
// 0.23.1 : par défaut, un relevé s'ajoute ; le remplacement total doit être choisi explicitement.
function applyBankRows(items,source=''){
 const at=new Date().toISOString(),replace=$('importModeReplace').checked;let summary;
 if(replace){
  if(model.rows.length&&!confirm('Remplacer TOUTES les opérations bancaires par ce fichier ?\nLes opérations absentes du fichier, y compris celles des autres comptes, disparaîtront. Les comptes, opérations manuelles et annotations sont conservés.'))return false;
  const lines=items.filter(r=>!r.manual).length;
  model={...QBudgetAnnotations.reconcileClassification(QBudgetEngine.reimportBankRows(model,items,resolveBankIdentity)),importReviews:[],
   importLog:[{id:'import-'+at,at,source,mode:'remplacement',lines,added:[],recognized:0,skipped:0,review:0,accounts:[]},...(model.importLog||[])].slice(0,100)};
  summary=`${source||'Fichier'} : toutes les opérations bancaires remplacées par ${lines} ligne(s).`;
  $('importModeAdd').checked=true;
 }else{
  const result=QBudgetEngine.mergeBankRows(model,items,resolveBankIdentity,{at,source});
  model=QBudgetAnnotations.reconcileClassification(result.model);summary=importLogText(result.log,true);
 }
 selected='';clearChartSelection();clearBulkSelection();save();render();showOrphanAnnotations();
 $('importSummary').textContent=summary;$('importSummary').hidden=false;return true;
}
function importLogText(log,detailed){
 const parts=[`${log.source||'Fichier'} : ${log.added.length} opération(s) ajoutée(s), ${log.recognized} déjà présente(s)`];
 if(log.skipped)parts.push(`${log.skipped} déjà écartée(s) auparavant`);
 if(log.review)parts.push(`${log.review} doublon(s) possible(s) à examiner dans Classer › À vérifier`);
 if(log.vatUpdated)parts.push(`TVA complétée sur ${log.vatUpdated} opération(s)`);
 let text=parts.join(' · ')+'.';
 if(detailed)for(const a of log.accounts)text+=`\n${a.bank}${a.account&&a.account!==a.bank?' · '+a.account:''} (du ${tableDate(a.from)} au ${tableDate(a.to)}) : ${a.added} ajoutée(s), ${a.recognized} reconnue(s)`;
 return text;
}
function renderImportHistory(){
 const log=model.importLog||[],host=$('importHistoryList');$('importHistoryCount').textContent=String(log.length);
 if(!$('importHistory').open){host.replaceChildren();return}
 const rows=new Map(model.rows.map(r=>[r.id,r]));host.replaceChildren();
 if(!log.length){host.textContent='Aucun import enregistré depuis la version 0.23.1.';return}
 for(const entry of log){
  const item=document.createElement('details');item.className='import-log-entry';
  const when=new Date(entry.at).toLocaleString('fr-FR',{dateStyle:'short',timeStyle:'short'});
  const summary=document.createElement('summary');
  summary.textContent=entry.mode==='remplacement'?`${when} · ${entry.source||'Fichier'} · remplacement (${entry.lines} ligne(s))`:`${when} · ${importLogText(entry,false)}`;
  item.append(summary);
  if(entry.mode!=='remplacement'){
   const accounts=document.createElement('ul');
   for(const a of entry.accounts){const li=document.createElement('li');li.textContent=`${a.bank}${a.account&&a.account!==a.bank?' · '+a.account:''} : du ${tableDate(a.from)} au ${tableDate(a.to)} · ${a.added} ajoutée(s), ${a.recognized} reconnue(s)`;accounts.append(li)}
   item.append(accounts);
   if(entry.added.length){
    const list=document.createElement('ul');
    for(const id of entry.added.slice(0,300)){
     const li=document.createElement('li'),r=rows.get(id);
     if(r)li.textContent=`${tableDate(r.date)} · ${r.desc} · ${amount(r.amount)} · ${r.bank}`;else{li.textContent='Opération retirée depuis';li.className='import-log-removed'}
     list.append(li);
    }
    if(entry.added.length>300){const li=document.createElement('li');li.textContent=`… et ${entry.added.length-300} autre(s)`;list.append(li)}
    const title=document.createElement('strong');title.textContent='Opérations ajoutées';item.append(title,list);
   }
  }
  host.append(item);
 }
}
$('importHistory').addEventListener('toggle',renderImportHistory);
function validImportReviews(){const ids=new Set(model.rows.map(r=>r.id));return (model.importReviews||[]).filter(v=>ids.has(v.leftId)&&(v.kind!=='pair'||ids.has(v.rightId)))}
function renderImportReviews(){
 const host=$('importReviewList'),reviews=validImportReviews();host.replaceChildren();
 renderIgnoredList(host);
 if(!reviews.length)return;
 const box=document.createElement('section');box.className='import-reviews';
 const title=document.createElement('h3');title.textContent=`Doublons à examiner · ${reviews.length}`;
 const help=document.createElement('p');help.className='mutednote';help.textContent='Même compte, même montant, à 3 jours près : est-ce une seule opération arrivée deux fois, ou deux opérations ? Tant que tu ne réponds pas, les deux sont comptées dans le solde. Une opération retirée peut toujours être rétablie.';
 box.append(title,help);
 const rows=new Map(model.rows.map(r=>[r.id,r])),logs=new Map((model.importLog||[]).map(l=>[l.id,l]));
 const side=(label,row)=>{
  const div=document.createElement('div');div.className='import-review-side';
  const h=document.createElement('h4');h.textContent=label;div.append(h);
  const tags=QBudgetEngine.manualTagsFor(model,row);
  for(const text of [displayDate(row.date),row.desc,amount(row.amount),row.bank+(row.sourceAccount&&row.sourceAccount!==row.bank?' · '+row.sourceAccount:''),tags.length?'Tags : '+tags.join(', '):'Aucun tag']){const p=document.createElement('span');p.textContent=text;div.append(p)}
  return div;
 };
 for(const v of reviews){
  const card=document.createElement('div');card.className='import-review';card.dataset.review=v.id;
  const left=rows.get(v.leftId),log=logs.get(v.importId),when=log?tableDate(log.at.slice(0,10)):'';
  const sides=document.createElement('div');sides.className='import-review-sides';
  if(v.kind==='pair')sides.append(side(left.manual?`Ancienne · saisie à la main (${left.nature==='planned'?'prévue':'réalisée'})`:'Ancienne · déjà dans ton budget',left),side(`Nouvelle · arrivée par import${when?' le '+when:''}`,rows.get(v.rightId)));
  else sides.append(side(`Absente du relevé importé${when?' le '+when:''}, sur la période qu’il couvre`,left));
  const actions=document.createElement('div');actions.className='import-review-actions';
  const report=document.createElement('input');report.type='checkbox';report.checked=true;
  const label=document.createElement('label');label.append(report,v.kind==='pair'?' Copier aussi les tags de l’une à l’autre':'');
  if(v.kind!=='pair')label.hidden=true;
  actions.append(label);
  const choices=v.kind==='pair'?[['left','C’est la même : garder l’ancienne','La nouvelle est retirée. Compté une fois.'],['right','C’est la même : garder la nouvelle','L’ancienne est retirée. Compté une fois.'],['both','Ce sont deux opérations','Les deux restent. Compté deux fois.']]:[['keep','Garder','Elle reste comptée dans le solde.'],['remove','Retirer','Elle n’est plus comptée. Tu peux la rétablir.']];
  for(const [choice,text,effect] of choices){
   const b=choiceButton(text,effect);b.dataset.choice=choice;
   b.onclick=()=>{
    try{
     model=QBudgetEngine.resolveImportReview(model,v.id,choice,{reportTags:report.checked});clearChartSelection();clearBulkSelection();
     const saved=save();render();
     $('bankMatchesStatus').textContent=`${text}${v.kind==='pair'&&report.checked?' · tags copiés':''}.`+(saved?'':' Traité en mémoire : sauvegarde le budget pour le conserver.');
    }catch(error){$('bankMatchesStatus').textContent=error.message}
   };
   actions.append(b);
  }
  card.append(sides,actions);box.append(card);
 }
 host.prepend(box);
}
// 0.25.0 : détection des récurrences, lancée à la demande. Les propositions ne sont pas enregistrées :
// elles sont recalculées à chaque clic sur « Lancer la détection » et après chaque décision.
var recurrenceScan=null,recurrenceIgnoredOpen=false;
var perPeriod={mensuel:'par mois',trimestriel:'par trimestre',semestriel:'par semestre',annuel:'par an',hebdomadaire:'par semaine',quotidien:'par jour'};
function pendingRecurrences(){
 if(!recurrenceScan)return [];
 return [...recurrenceScan.proposals.filter(p=>!p.ignored),...recurrenceScan.attachments].filter(item=>QBudgetRecurrences.fresh(model,item)&&(item.kind!=='attach'||model.rules[item.ruleId]));
}
function rescanRecurrences(){recurrenceScan={...QBudgetRecurrences.detect(model),manual:true};return recurrenceScan}
// Après une décision : détection complète si elle a été lancée, sinon seulement les rattachements.
function updateRecurrenceScan(){if(recurrenceScan?.manual)rescanRecurrences();else{autoAttachKey='';refreshAutoAttachments()}}
// 0.25.2 : après un import (ou au chargement), les nouvelles occurrences des récurrences existantes
// sont proposées au rattachement sans relancer la détection. Les nouvelles récurrences restent à la demande.
var autoAttachKey='';
function refreshAutoAttachments(){
 const key=[model.rows.length,(model.importLog||[]).length,Object.keys(model.rules||{}).length,(model.recurrenceIgnored||[]).length].join('|');
 if(key===autoAttachKey)return;autoAttachKey=key;
 const scan=QBudgetRecurrences.detect(model);
 recurrenceScan=recurrenceScan?.manual?{...scan,manual:true}:{proposals:[],attachments:scan.attachments,manual:false};
}
function renderRecurrenceDetection(){
 const host=$('recurrenceList');host.replaceChildren();
 const items=pendingRecurrences();
 if(recurrenceScan?.manual&&!items.length&&!$('recurrenceStatus').textContent)$('recurrenceStatus').textContent='Aucune nouvelle récurrence trouvée.';
 const evidenceLine=item=>{const p=document.createElement('p');p.className='recurrence-evidence';p.textContent=item.evidence.map(e=>`${tableDate(e.date)} ${amount(e.amount)}`).join(' · ');return p};
 const act=(item,text,run)=>{const b=document.createElement('button');b.type='button';b.className='secondary';b.textContent=text;b.onclick=()=>{
  try{const message=run();updateRecurrenceScan();clearChartSelection();clearBulkSelection();const saved=save();$('recurrenceStatus').textContent=message+(saved?'':' Traité en mémoire : sauvegarde le budget pour le conserver.');render()}
  catch(error){$('recurrenceStatus').textContent=error.message}
 };return b};
 for(const item of items){
  const card=document.createElement('div');card.className='recurrence-card';card.dataset.recurrence=item.key;
  const title=document.createElement('strong'),detail=document.createElement('p');detail.className='mutednote';
  const actions=document.createElement('div');actions.className='import-review-actions';
  if(item.kind==='attach'){
   const rule=model.rules[item.ruleId];
   title.textContent=`« ${rule.desc} » · ${rule.account} : ${item.evidence.length} nouvelle(s) opération(s) à lier`;
   detail.textContent=`Ces opérations tombent sur les échéances de la récurrence existante (${rule.frequency||'mensuel'})${rule.amountMode==='moyenne3'?' ; sa moyenne des 3 dernières sera recalculée':''}. Les lier ne change aucun montant réalisé.`;
   actions.append(act(item,'Lier à la récurrence',()=>{QBudgetRecurrences.attach(model,item);return `${item.evidence.length} opération(s) liée(s) à « ${rule.desc} ».`}),
    act(item,'Ne plus proposer',()=>{QBudgetRecurrences.ignore(model,item);return 'Ces opérations ne seront plus proposées.'}));
  }else{
   title.textContent=`« ${item.desc} » · ${item.account}${item.sourceAccount&&item.sourceAccount!==item.account?' · '+item.sourceAccount:''} · ${item.frequency}`;
   detail.textContent=item.variable
    ?`Montant variable : prévision de ${amount(item.amount)} ${perPeriod[item.frequency]}, moyenne des 3 dernières, recalculée à chaque opération liée.`
    :`Prévision de ${amount(item.amount)} ${perPeriod[item.frequency]}.`;
   actions.append(act(item,'Créer la récurrence',()=>{
    const rule=QBudgetRecurrences.accept(model,item,{id:uid()});
    return `Récurrence « ${rule.desc} » créée : ${item.evidence.length} opérations liées, prévision de ${amount(QBudgetEngine.ruleAmount(model,rule.id,$('asof').value))} ${perPeriod[rule.frequency]} à partir du ${displayDate(QBudgetEngine.shiftDate(rule.anchor,rule.frequency,1))}.`;
   }),act(item,'Ne plus proposer',()=>{QBudgetRecurrences.ignore(model,item);return `« ${item.desc} » ne sera plus proposée.`}));
  }
  card.append(title,detail,evidenceLine(item),actions);host.append(card);
 }
 const ignored=model.recurrenceIgnored||[];
 if(ignored.length){
  const details=document.createElement('details');details.className='import-ignored';details.id='recurrenceIgnoredDetails';details.open=recurrenceIgnoredOpen;
  details.addEventListener('toggle',()=>{recurrenceIgnoredOpen=details.open});
  const summary=document.createElement('summary');summary.textContent=`Récurrences écartées · ${ignored.length}`;details.append(summary);
  const ul=document.createElement('ul');
  ignored.forEach((entry,index)=>{
   const li=document.createElement('li'),span=document.createElement('span');
   span.textContent=`${entry.desc||'Sans libellé'} · ${entry.account||''}${entry.key.startsWith('row|')?' · opération à lier':' · '+(entry.frequency||'')}${entry.at?' · écartée le '+tableDate(entry.at.slice(0,10)):''}`;
   const b=document.createElement('button');b.type='button';b.className='secondary';b.textContent='Rétablir';b.dataset.recurrenceRestore=String(index);
   b.onclick=()=>{QBudgetRecurrences.restore(model,index);updateRecurrenceScan();const saved=save();$('recurrenceStatus').textContent='Proposition rétablie.'+(saved?'':' Traité en mémoire : sauvegarde le budget pour le conserver.');render()};
   li.append(span,b);ul.append(li);
  });
  details.append(ul);host.append(details);
 }
}
$('detectRecurrences').onclick=()=>{
 const scan=rescanRecurrences(),n=pendingRecurrences().length;
 const created=scan.proposals.filter(p=>!p.ignored).length,attach=scan.attachments.length;
 $('recurrenceStatus').textContent=n?`${created} récurrence(s) à créer · ${attach} groupe(s) d’opérations à lier à une récurrence existante.`:'Aucune nouvelle récurrence trouvée.';
 render();
};
// 0.25.3 : tags devinés par les associations de libellés, à confirmer ou refuser.
var guessedGroups=[],guessedExpanded=new Set(),guessedRefusedOpen=false;
function renderGuessedTags(){
 const host=$('guessedList');host.replaceChildren();
 const total=guessedGroups.reduce((n,g)=>n+g.rows.length,0);$('guessedCount').textContent=String(total);
 const done=(message)=>{clearChartSelection();clearBulkSelection();const saved=save();$('guessedStatus').textContent=message+(saved?'':' Traité en mémoire : sauvegarde le budget pour le conserver.');render()};
 const button=(text,run,cls='secondary')=>{const b=document.createElement('button');b.type='button';b.className=cls;b.textContent=text;b.onclick=()=>{try{done(run())}catch(error){$('guessedStatus').textContent=error.message}};return b};
 const line=r=>`${tableDate(r.date)} · ${r.desc||'Sans libellé'} · ${amount(Number(r.amount))} · ${r.bank||'à dater'}`;
 if(!total){const empty=document.createElement('p');empty.className='mutednote';empty.textContent=(model.labelAssociations||[]).length?'Aucun tag deviné en attente.':'Aucune association de libellés : rien n’est deviné.';host.append(empty)}
 for(const group of guessedGroups){
  const card=document.createElement('div');card.className='recurrence-card guessed-card';card.dataset.guessed=group.tag;
  const title=document.createElement('strong');title.textContent=`« ${group.tag} » · ${group.rows.length} opération(s)`;
  const detail=document.createElement('p');detail.className='mutednote';detail.textContent='Deviné par le libellé : '+group.patterns.join(', ');
  const actions=document.createElement('div');actions.className='import-review-actions';
  actions.append(button(`Tout confirmer (${group.rows.length})`,()=>{const r=QBudgetTags.confirmGuessed(model,group.rows.map(x=>x.id),group.tag);return `« ${group.tag} » confirmé sur ${r.changed} opération(s).`}));
  const list=document.createElement('ul');list.className='guessed-rows';
  const expanded=guessedExpanded.has(group.tag),shown=expanded?group.rows:group.rows.slice(0,10);
  for(const r of shown){
   const li=document.createElement('li'),span=document.createElement('span');span.textContent=line(r);
   li.dataset.row=r.id;
   li.append(span,button('Confirmer',()=>{QBudgetTags.confirmGuessed(model,[r.id],group.tag);return `« ${group.tag} » confirmé.`}),button('Refuser',()=>{QBudgetTags.refuseGuessed(model,r.id,group.tag);return `« ${group.tag} » retiré de cette opération.`}));
   list.append(li);
  }
  card.append(title,detail,actions,list);
  if(group.rows.length>10){const more=document.createElement('button');more.type='button';more.className='secondary';more.textContent=expanded?'Afficher moins':`Afficher les ${group.rows.length} opérations`;more.onclick=()=>{if(expanded)guessedExpanded.delete(group.tag);else guessedExpanded.add(group.tag);renderGuessedTags()};card.append(more)}
  host.append(card);
 }
 const refused=QBudgetTags.refusedGuesses(model);
 if(refused.length){
  const details=document.createElement('details');details.className='import-ignored';details.id='guessedRefusedDetails';details.open=guessedRefusedOpen;
  details.addEventListener('toggle',()=>{guessedRefusedOpen=details.open});
  const summary=document.createElement('summary');summary.textContent=`Tags refusés · ${refused.length}`;details.append(summary);
  const ul=document.createElement('ul');
  for(const {row,tag} of refused){const li=document.createElement('li'),span=document.createElement('span');span.textContent=`« ${tag} » · ${line(row)}`;li.append(span,button('Rétablir',()=>{QBudgetTags.restoreRefused(model,row.id,tag);return `« ${tag} » de nouveau deviné pour cette opération.`}));ul.append(li)}
  details.append(ul);host.append(details);
 }
}
// 0.23.3 : opérations écartées lors d'un examen de doublons, rétablissables.
function renderIgnoredList(host){
 const list=model.importIgnored||[];if(!list.length)return;
 const details=document.createElement('details');details.className='import-ignored';details.id='importIgnoredDetails';details.open=ignoredListOpen;
 details.addEventListener('toggle',()=>{ignoredListOpen=details.open});
 const summary=document.createElement('summary');summary.textContent=`Opérations écartées · ${list.length}`;
 const help=document.createElement('p');help.className='mutednote';help.textContent='Elles ne reviennent pas quand tu réimportes un relevé. « Rétablir » les remet dans le budget, avec leurs tags.';
 details.append(summary,help);
 const ul=document.createElement('ul');
 list.forEach((entry,index)=>{
  const li=document.createElement('li');let text;
  if(typeof entry==='string'||!entry.row){const [bank,account,desc,date,value]=JSON.parse(typeof entry==='string'?entry:entry.key);text=`${tableDate(date)} · ${desc} · ${amount(Number(value))} · ${bank}${account&&account!==bank?' · '+account:''}`}
  else{const r=entry.row;text=`${tableDate(r.date)} · ${r.desc} · ${amount(r.amount)} · ${r.bank}${r.sourceAccount&&r.sourceAccount!==r.bank?' · '+r.sourceAccount:''}${r.manual?' · saisie manuelle':''}${entry.at?' · écartée le '+tableDate(entry.at.slice(0,10)):''}`}
  const span=document.createElement('span');span.textContent=text;
  const b=document.createElement('button');b.type='button';b.className='secondary';b.textContent='Rétablir';b.dataset.restore=String(index);
  b.onclick=()=>{try{model=QBudgetEngine.restoreIgnored(model,index);clearChartSelection();clearBulkSelection();const saved=save();render();$('bankMatchesStatus').textContent='Opération rétablie.'+(saved?'':' Traité en mémoire : sauvegarde le budget pour le conserver.')}catch(error){$('bankMatchesStatus').textContent=error.message}};
  li.append(span,b);ul.append(li);
 });
 details.append(ul);host.append(details);
}
let ignoredListOpen=false;
$('importRaw').onclick=()=>{if(!normalization)return;try{if(applyBankRows(normalization.items,[...$('rawCsv').files].map(f=>f.name).join(', ')||'Relevés normalisés'))$('normalizationStatus').textContent+=` · ${normalization.items.length} lignes importées dans qbudget.`}catch(e){alert('Import interrompu : '+e.message)}};
$('downloadNormalized').onclick=()=>{if(normalization)download(normalization.csv,'operations_normalisees.csv','text/csv;charset=utf-8')};
$('csv').addEventListener('change',async ev=>{const f=ev.target.files[0];if(!f)return;try{const items=readCsv(await f.text());applyBankRows(items,f.name)}catch(e){alert('Import interrompu : '+e.message)}});
$('sample').onclick=()=>{
 if(model.rows.length&&!confirm('Charger la démo fictive remplacera les opérations et annotations actuellement en mémoire dans ce navigateur. Exporte d’abord tes annotations si nécessaire. Continuer ?'))return;
 try{
  if(!globalThis.QBudgetDemo)throw Error('src/demo.js introuvable');
  const demo=QBudgetDemo;
  const rows=readCsv(demo.csv);
  model=QBudgetEngine.mergeAnnotations(rows,structuredClone(demo.annotations));
  model.tagCategories=QBudgetTags.defaults();model.hierarchyDimensions=['Entité','Poste','Finalité'];
  model.donutCategory='Poste';model.excludeTransfersFromCharts=true;model.tagDefaultsVersion=QBudgetTags.defaultsVersion;model.sunburstDepth=3;$('sunburstDepth').value=3;
  selected='';clearChartSelection();clearBulkSelection();followBankDate=true;horizonMode=1;periodFromMode='12m';
  model=QBudgetTags.normalizePersonalTag(model);
  save();render();
  $('importStatus').textContent=`Démonstration fictive : ${rows.length} bancaires + ${model.rows.length-rows.length} manuelles (${model.rows.filter(QBudgetEngine.isFloating).length} à dater), ${Object.keys(model.rules).length} récurrences · du 01/09 au 25/10/2026`;
 }catch(e){alert('Démo impossible : '+e.message)}
};
$('account').onchange=()=>{selected=$('account').value;clearChartSelection();clearBulkSelection();render()};
$('asof').onchange=()=>{
 followBankDate=!QBudgetEngine.validDate($('asof').value);
 clearChartSelection();render();
};
$('addRule').onclick=addRuleFromForm;
$('useBankDate').onclick=()=>{followBankDate=true;clearChartSelection();render();$('asof').focus()};
// Période d'analyse : raccourcis relatifs à la date bancaire, ou dates libres.
for(const button of document.querySelectorAll('[data-period]'))button.onclick=()=>{periodFromMode=button.dataset.period;refreshPeriod();sharedFilterChanged()};
$('periodFrom').onchange=()=>{periodFromMode=$('periodFrom').value?'fixed':'all';refreshPeriod();sharedFilterChanged()};
$('periodTo').onchange=()=>{horizonMode=QBudgetEngine.validDate($('periodTo').value)?'fixed':1;refreshForecastDates();sharedFilterChanged()};
let filterTimer=0;
for(const id of ['search','searchMode','typeFilter'])$(id).addEventListener('input',()=>{
 clearTimeout(filterTimer);clearChartSelection();clearBulkSelection();tableRowLimit=150;
 filterTimer=setTimeout(()=>{if(activeView==='analysis'){renderVisuals();renderRows()}},220);
});
$('sort').addEventListener('input',()=>{clearBulkSelection();tableRowLimit=150;renderRows()});$('saveRef').onclick=()=>{if(!selected)return;const b=numeric($('refBalance').value),date=$('refDate').value;if(b===null||!date){alert('Renseigne une date et un solde valides.');return}model.references[selected]={date,balance:b};save();renderSummary()};$('clearData').onclick=()=>{if(!confirm('Effacer opérations, tags et références stockés dans ce navigateur ?'))return;model={rows:[],notes:{},references:{},rules:{},accounts:[],excludedAccounts:[],labelAssociations:[],tagCategories:QBudgetTags.defaults(),donutCategory:'',sunburstDepth:2,hierarchyView:'sunburst',excludeTransfersFromCharts:true,tagDefaultsVersion:QBudgetTags.defaultsVersion};selected='';followBankDate=true;horizonMode=1;periodFromMode='12m';clearChartSelection();clearBulkSelection();try{localStorage.removeItem(KEY);$('storageWarning').hidden=true}catch{save()}$('sunburstDepth').value=2;render()};
$('exportCli').onclick=()=>download(QBudgetAnnotations.exportJson(model),'qbudget-data.json','application/json');$('auditAt').value=$('asof').value;
$('horizon').value=addMonths($('asof').value,1);$('auditUntil').value=$('horizon').value;
$('asof').addEventListener('change',()=>{$('auditAt').value=$('asof').value});
$('horizon').addEventListener('change',()=>{$('auditUntil').value=$('horizon').value});
function exportAuditCsv(){
  try {
    const scope=$('auditScope').value,at=$('auditAt').value,until=$('auditUntil').value;
    const records=QBudgetEngine.auditOperations(model,{scope,at,until,account:''});
    const csv=QBudgetEngine.auditCsv(records);
    download(csv,'qbudget-audit-'+scope+'-'+until+'.csv','text/csv;charset=utf-8');
    $('importStatus').textContent=`Audit : ${records.length} opérations exportées · ${scope} · jusqu’au ${until}`;
  }catch(e){alert('Export impossible : '+e.message)}
}
$('downloadAudit').onclick=exportAuditCsv;
$('exportAudit').onclick=()=>{
 showView('settings','files');
 const card=$('auditCard');
 card.querySelector('details').open=true;
 card.querySelector('summary').focus();
 card.scrollIntoView({block:'center'});
};
$('exportBackup').onclick=()=>{
 try{download(QBudgetAnnotations.exportBackupJson(model,{asof:$('asof').value,horizon:$('horizon').value}),'qbudget-sauvegarde.json','application/json')}
 catch(error){alert('Sauvegarde impossible : '+error.message)}
};
$('importBackup').onclick=()=>$('backupFile').click();
$('backupFile').onchange=async event=>{
 const file=event.target.files[0];if(!file)return;
 try{
  const restored=QBudgetAnnotations.importBackup(JSON.parse(await file.text()),QBudgetTags,resolveBankIdentity);
  const bankCount=restored.model.rows.filter(row=>!row.manual).length,manualCount=restored.model.rows.filter(row=>row.manual).length;
  if((model.rows.length||Object.keys(model.notes).length||Object.keys(model.rules).length||accounts().length)&&!confirm(`Restaurer cette sauvegarde complète : ${bankCount} opérations bancaires et ${manualCount} opérations manuelles ?\nLe budget local actuel sera remplacé, y compris ses annotations et règles. Exporte une sauvegarde avant de continuer si nécessaire.`))return;
  model=restored.model;initModel();selected='';clearChartSelection();clearBulkSelection();resetLabelAssociationEditor();
  followBankDate=!restored.view.asof||restored.view.asof===latestBankDate();
  horizonMode=restored.view.horizon?'fixed':1;
  $('asof').value=restored.view.asof||latestBankDate()||today;$('horizon').value=restored.view.horizon||addMonths($('asof').value,1);$('periodTo').value=$('horizon').value;
  $('auditAt').value=$('asof').value;$('auditUntil').value=$('horizon').value;$('sunburstDepth').value=model.sunburstDepth;
  $('search').value='';$('typeFilter').value='';$('searchMode').value='text';sharedFilter.tags.clear();periodFromMode='12m';
  clearNormalization('Sauvegarde restaurée. Tu peux importer de nouveaux relevés si nécessaire.');
  const persisted=save();showView('dashboard');showOrphanAnnotations();
  $('importStatus').textContent=`Sauvegarde restaurée : ${bankCount} opérations bancaires et ${manualCount} manuelles, dont ${model.rows.filter(row=>row.manual&&QBudgetEngine.isFloating(row)).length} à dater.`+(persisted?'':' Modifications en mémoire : exporte une sauvegarde avant de fermer la page.');
 }catch(error){alert('Restauration non effectuée : '+error.message)}
 finally{event.target.value=''}
};
$('exportSettings').onclick=()=>download(QBudgetAnnotations.exportJson(model),'qbudget-annotations.json','application/json');
 $('exportClassification').onclick=()=>download(QBudgetAnnotations.exportClassification(model),'qbudget-classement.json','application/json');
 $('importClassification').onclick=()=>$('classificationFile').click();
 $('classificationFile').onchange=async event=>{
  const file=event.target.files[0];if(!file)return;
  const status=$('editorStatus');
  try{
   const input=JSON.parse(await file.text());
   const {model:updated,matched}=QBudgetAnnotations.importClassification(model,input,QBudgetTags);
   const pending=updated.pendingClassifications.length;
   if(!confirm(`Importer le classement ? Les catégories et associations seront remplacées. ${matched} opération(s) retrouveront les tags du fichier, ${pending} classement(s) seront à rattacher. Les montants, soldes et règles restent inchangés.`))return;
   model=updated;resetLabelAssociationEditor();clearChartSelection();clearBulkSelection();const saved=save();render();
   status.classList.toggle('editor-error',!saved);
   status.textContent=`Classement importé. ${matched} opération(s) reconnue(s), ${pending} classement(s) à rattacher.`+(saved?'':' Modifications conservées en mémoire.');
  }catch(error){status.classList.toggle('editor-error',true);status.textContent='Import du classement non effectué : '+error.message}
  finally{event.target.value=''}
 };
function download(data,name,type){const blob=new Blob([data],{type}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),2000)}
$('importSettings').onclick=()=>$('annotationsFile').click();
$('annotationsFile').onchange=async e=>{const f=e.target.files[0];if(!f)return;try{const imported=QBudgetAnnotations.importInto(model,JSON.parse(await f.text()),QBudgetTags,resolveBankIdentity);if((model.rows.length||Object.keys(model.notes).length)&&!confirm('Remplacer les annotations, saisies manuelles, soldes de référence et récurrences par ceux de ce fichier ? Les lignes bancaires chargées seront conservées.'))return;model=imported;resetLabelAssociationEditor();selected='';clearChartSelection();clearBulkSelection();$('sunburstDepth').value=model.sunburstDepth;save();render();showOrphanAnnotations()}catch(err){alert(err.message)}finally{e.target.value=''}};$('addAccount').onclick=()=>{
 const name=$('newAccountName').value.trim(),balance=numeric($('newAccountBalance').value),at=$('asof').value;
 if(!name||balance===null||!at){alert('Renseigne le compte, son solde et une date de consultation.');return}
 if(accounts().includes(name)){selected=name;render();alert('Ce compte existe déjà.');return}
 model.accounts.push(name);model.references[name]={date:at,balance};selected=name;save();render();
};
$('manualDate').value='';$('addManual').onclick=()=>{const account=$('manualAccount').value,dt=$('manualDate').value||null,desc=$('manualDesc').value.trim(),n=numeric($('manualAmount').value),nature=$('manualNature').value;
 if(!desc||n===null||(!account&&dt)||(!dt&&nature==='actual')){alert('Indique un libellé et un montant. Une opération réalisée doit avoir une date et un compte.');return}
 const r={id:uid(),bank:account,account,date:dt,desc,amount:n,balance:null,currency:'EUR',category:'',duplicate:'',nature,manual:true};
 if(dt&&nature==='planned'&&dt<=($('asof').value||today)){alert('Pour une opération prévue, choisis une date après la consultation.');return}
 model.rows.push(r);setTags(r,$('manualTags').value);save();render();$('manualDesc').value='';$('manualAmount').value='';$('manualTags').value='';$('manualDate').value='';
 if($('manualDialog').open)$('manualDialog').close();
 if(dt&&Object.values(model.rules).some(q=>q.account===key(r)&&normalizedLabel(q.desc)===normalizedLabel(r.desc)))connectRule(r)
} ;for(const id of ['pendingSearch','pendingTags','pendingTagMode'])$(id).addEventListener('input',renderPending);// Petite API d'inspection en lecture seule pour DevTools (aucune mutation du modèle).
const qbudget=Object.freeze({
 help(){const commands=['qbudget.test() — invariants sur les données courantes','qbudget.demo() — exemples fictifs Qonto / IK / notes de frais','qbudget.pending(["SASU","IK"]) — opérations à dater filtrées (ET)','qbudget.forecast("Qonto") — évolution du compte pro','qbudget.recurrences() — échéances calculées du tableau','qbudget.snapshot() — copie indépendante du modèle','qbudget.comptes() — comptes actifs / hors cumul','qbudget.impact() — impact financier des filtres actifs'];console.table(commands.map(cmd=>({commande:cmd})));return commands;},
 impact(){const at=$('asof').value||today,until=$('horizon').value||addMonths(at,1);const startDate=$('chart').data?.[0]?.x?.[0]||at;const r=QBudgetEngine.filteredImpact(model,{at,until,account:selected,startDate,filter:operationFilter(),includeRecurrences:true});console.table({...r,history:undefined,projection:undefined});return r;},
 comptes(){const result=QBudgetEngine.accountNames(model).map(name=>({compte:name,cumul:!model.excludedAccounts.includes(name)?'inclus':'hors cumul'}));console.table(result);return result;},
 snapshot(){return structuredClone(model)},
 pending(tags=[]){const r=QBudgetEngine.pendingOperations(model,{tags});const result=r.map(x=>({id:x.id,compte:x.bank,date:x.date,libelle:x.desc,montant:x.amount,tags:QBudgetEngine.tagsFor(model,x)}));console.table(result);return result;},
 forecast(account=''){const r=QBudgetEngine.forecast(model,$('asof').value,$('horizon').value,account);console.log('Prévision',r);return r;},
 recurrences(){const r=QBudgetEngine.recurrencePreview(model,$('asof').value,$('horizon').value,selected);console.table(r.map(x=>({date:x.date,compte:x.bank,libelle:x.desc,montant:x.amount,origine:'FORECAST'})));return r;},
 test(){
  const at=$('asof').value,until=$('horizon').value,before=JSON.stringify(model);
  const withoutPending={...model,rows:model.rows.filter(r=>!QBudgetEngine.isFloating(r))};
  const frozen=QBudgetEngine.forecast(model,at,until),base=QBudgetEngine.forecast(withoutPending,at,until);
  const pending=QBudgetEngine.pendingOperations(model),audit=QBudgetEngine.auditOperations(model,{scope:'all',at,until});
  const preview=QBudgetEngine.recurrencePreview(model,at,until);
  const checks={
   'Moteur valide':QBudgetEngine.check(model).ok,
   'Flottantes hors des soldes et prévisions':JSON.stringify(frozen)===JSON.stringify(base),
   'Flottantes absentes de l’audit':pending.every(x=>!audit.some(a=>a.identifiant===x.id)),
   'Prévisions récurrentes alignées sur l’audit':preview.length===audit.filter(x=>['recurrence','mission','ik','forfait_repas'].includes(x.origine)).length,
   'Consultation sans modification des données':before===JSON.stringify(model),
   'Cumul = somme des seuls comptes actifs':(()=>{const names=QBudgetEngine.includedAccountNames(model);const values=names.map(name=>QBudgetEngine.totalBalance(model,at,name));return values.every(v=>v!==null)&&Math.abs((QBudgetEngine.totalBalance(model,at)||0)-values.reduce((a,b)=>a+b,0))<0.011})()
  };
  console.table(Object.entries(checks).map(([test,ok])=>({test,ok:ok?'OK':'ÉCHEC'})));
  if(!Object.values(checks).every(Boolean))throw Error('Échec de vérification qbudget — consulter le tableau');
  return checks;
 },
 demo(){
  const r=this.test();
  const find=id=>model.rows.find(x=>x.id===id);
  const ids=['DEMO-PERSO-ESSENCE','DEMO-PERSO-PEAGE','DEMO-PERSO-RESTO','DEMO-IK-PRO','DEMO-IK-PERSO','DEMO-NDF-PRO','DEMO-NDF-PERSO'];
  if(ids.some(id=>!find(id)))throw Error('Charge d’abord la démo fictive pour qbudget.demo()');
  const checks={
   'Qonto présent, solde initial nul':QBudgetEngine.accountNames(model).includes('Qonto')&&QBudgetEngine.totalBalance(model,'2026-10-25','Qonto')===0,
   'Essence, péage, resto réellement datés':ids.slice(0,3).every(id=>!!find(id).date&&find(id).nature==='actual'&&find(id).amount<0),
   'IK symétriques flottantes':find('DEMO-IK-PRO').amount===-find('DEMO-IK-PERSO').amount&&ids.slice(3,5).every(id=>QBudgetEngine.isFloating(find(id))),
   'Note de frais symétrique flottante':find('DEMO-NDF-PRO').amount===-find('DEMO-NDF-PERSO').amount&&ids.slice(5).every(id=>QBudgetEngine.isFloating(find(id)))
  };
  console.table(Object.entries(checks).map(([test,ok])=>({test,ok:ok?'OK':'ÉCHEC'})));
  if(!Object.values(checks).every(Boolean))throw Error('Échec des exemples de démo');
  return {...r,...checks};
 }
});
globalThis.qbudget=qbudget;

// Disposition visuelle indépendante du modèle financier et de ses exports.
// Déplace toutes les cartes dans une grille commune, en conservant les largeurs d'origine.
function initializeLayout(){
 const dashboard=$('dashboard');
 const cards=[...dashboard.children].filter(el=>el.classList.contains('card'));
 for(let i=0;i<cards.length;i++){
  const card=cards[i];card.dataset.panel=card.id||'panel-'+i;
  const toolbar=document.createElement('div');toolbar.className='layout-tools';
  const grip=document.createElement('button');grip.type='button';grip.className='layout-grip';grip.draggable=true;grip.textContent='⠿ Déplacer';grip.title='Glisser pour réorganiser';grip.setAttribute('aria-label','Déplacer la section');
  grip.addEventListener('dragstart',ev=>{draggedCard=card;card.classList.add('is-dragged');ev.dataTransfer.effectAllowed='move';ev.dataTransfer.setData('text/plain',card.dataset.panel)});
  grip.addEventListener('dragend',()=>{draggedCard=null;cards.forEach(el=>el.classList.remove('drop-before','drop-after','is-dragged'))});
  const move=(direction)=>{const arr=[...dashboard.querySelectorAll(':scope > .card')].filter(item=>item.dataset.workspace===card.dataset.workspace),idx=arr.indexOf(card),newIndex=idx+direction;if(newIndex<0||newIndex>=arr.length)return;
    const neighbor=arr[newIndex];dashboard.insertBefore(card,direction<0?neighbor:neighbor.nextSibling);storeLayout();resizePlots()};
  const up=document.createElement('button');up.type='button';up.textContent='↑';up.title='Monter cette section';up.setAttribute('aria-label','Monter la section');up.onclick=()=>move(-1);
  const down=document.createElement('button');down.type='button';down.textContent='↓';down.title='Descendre cette section';down.setAttribute('aria-label','Descendre la section');down.onclick=()=>move(1);
  toolbar.append(grip,up,down);if(card.matches('details'))card.querySelector('summary').after(toolbar);else card.prepend(toolbar);
  card.addEventListener('dragover',ev=>{if(!draggedCard||draggedCard===card||draggedCard.dataset.workspace!==card.dataset.workspace)return;ev.preventDefault();ev.dataTransfer.dropEffect='move';card.classList.remove('drop-before','drop-after');card.classList.add(dropAfter(ev,card)?'drop-after':'drop-before')});
  card.addEventListener('dragleave',ev=>{if(!card.contains(ev.relatedTarget))card.classList.remove('drop-before','drop-after')});
  card.addEventListener('drop',ev=>{if(!draggedCard||draggedCard===card||draggedCard.dataset.workspace!==card.dataset.workspace)return;ev.preventDefault();const after=dropAfter(ev,card);dashboard.insertBefore(draggedCard,after?card.nextSibling:card);storeLayout();draggedCard.classList.remove('is-dragged');draggedCard=null;cards.forEach(c=>c.classList.remove('drop-after','drop-before'));resizePlots()});
 }
 let saved=[];try{const value=JSON.parse(localStorage.getItem(LAYOUT_KEY)||'[]');if(Array.isArray(value))saved=value}catch{}
 const byId=new Map(cards.map(card=>[card.dataset.panel,card]));
 // Append known cards in saved order, then new cards for forward compatibility.
 for(const id of saved){if(byId.has(id)){dashboard.append(byId.get(id));byId.delete(id)}}
 for(const card of byId.values())dashboard.append(card);
 $('layoutMode').onchange=e=>document.body.classList.toggle('layout-editing',e.target.checked);
 $('resetLayout').onclick=()=>{for(const card of cards)dashboard.append(card);try{localStorage.removeItem(LAYOUT_KEY)}catch{}resizePlots()};
}
let draggedCard=null;
function dropAfter(event,card){const r=card.getBoundingClientRect();return event.clientY>r.top+r.height/2}
function storeLayout(){try{localStorage.setItem(LAYOUT_KEY,JSON.stringify([...$('dashboard').querySelectorAll(':scope > .card')].map(c=>c.dataset.panel)))}catch{}}
function resizePlots(){if(typeof Plotly==='undefined')return;for(const id of ['chart','flowsChart','donutChart','sunburstChart','donutIncomeChart','sunburstIncomeChart']){if($(id).offsetWidth)try{Plotly.Plots.resize($(id))}catch{}}}

$('editorPendingHost').append($('pendingCard'));
initializeLayout();
editorApi=QBudgetEditor.mount({getModel:()=>model,getForecast:m=>{const at=$('asof').value||today,until=$('horizon').value||at;return until>at?QBudgetEngine.recurrencePreview(m,at,until,selected):[]},getAccount:()=>selected,createRule:id=>{const r=model.rows.find(row=>row.id===id);if(r)connectRule(r)},asOf:()=>$('asof').value||today,tagFilter:sharedFilter,onFilterChange:sharedFilterChanged,getPeriod:()=>{const p=analysisPeriod();return {from:p.from,to:p.to}},setPeriod,onChange:()=>{clearChartSelection();const saved=save();render();return saved}});
function showView(name,page,scroll=true){
 activeView=name;
 if(page&&name==='analysis'){
  // Anciennes pages : flux → ouvrir le bloc repliable ; liste → défiler jusqu'à elle.
  if(page==='flows')$('flowsCard').open=true;
  const mapped=Object.hasOwn(legacyAnalysisPages,page)?legacyAnalysisPages[page]:page;
  if(mapped)analysisPage=mapped;
  if(page==='rows')scroll=false,setTimeout(()=>$('analysisRowsCard').scrollIntoView({block:'start'}),0);
 }
 if(page&&name==='settings')settingsPage=page;
 if(page&&name==='editor')editorPage=page;
 updateWorkspace();
 render();
 resizePlots();
 if(scroll)window.scrollTo(0,0);
}
function updateWorkspace(){
 const editor=activeView==='editor',analysis=activeView==='analysis',settings=activeView==='settings',pilotage=activeView==='pilotage';
 document.body.dataset.view=activeView;
 const panel=analysis?'analysis':settings?settingsPage:activeView;
 $('analysisBoard').hidden=!analysis;
 $('dashboardScreen').hidden=editor;
 $('editorScreen').hidden=!editor;
 // Barre de temps unique : Pilotage, Analyser et le journal de Classer (les autres pages ne dépendent pas de la période).
 // Réglages › Comptes : seul le choix du compte reste utile (date bancaire et solde de référence du compte affiché).
 const accountOnly=settings&&settingsPage==='accounts';
 $('workspaceContext').hidden=!(pilotage||analysis||accountOnly||editor&&['journal'].includes(editorPage));
 $('workspaceContext').classList.toggle('account-only',accountOnly);
 $('analysisNav').hidden=!analysis;
 $('analysisFilters').hidden=!analysis;
 $('analysisExpenseScope').hidden=!analysis;
 $('settingsNav').hidden=!settings;
 const untaggedOnly=editorPage==='journal'&&$('editorWithoutTags').checked;
 for(const [name,id] of Object.entries(editorHosts))$(id).hidden=name!==editorPage;
 for(const [name,id] of Object.entries(editorTabs))$(id).setAttribute('aria-pressed',String(name===editorPage&&!(name==='journal'&&untaggedOnly)));
 $('editorUntaggedTab').setAttribute('aria-pressed',String(untaggedOnly));
 for(const details of ['bankMatchesDetails','transferBacklogDetails','labelAssociationsDetails'])$(details).open=true;
 for(const [name,id] of Object.entries(views))$(id).setAttribute('aria-selected',String(name===activeView));
 for(const [name,id] of Object.entries(analysisTabs))$(id).setAttribute('aria-pressed',String(name===analysisPage));
 for(const [name,id] of Object.entries(settingsTabs))$(id).setAttribute('aria-pressed',String(name===settingsPage));
 for(const card of $('dashboard').querySelectorAll('.card[data-workspace]'))card.hidden=card.dataset.workspace!==panel;
 if(!pilotage)$('warning').hidden=$('lateAccounts').hidden=true;
 updateHorizonShortcuts();
}
function updateHorizonShortcuts(){
 for(const button of document.querySelectorAll('[data-horizon]'))button.setAttribute('aria-pressed',String(horizonMode===Number(button.dataset.horizon)));
}
for(const [name,id] of Object.entries(views))$(id).onclick=()=>showView(name);
for(const [name,id] of Object.entries(analysisTabs))$(id).onclick=()=>showView('analysis',name,false);
for(const [name,id] of Object.entries(settingsTabs))$(id).onclick=()=>showView('settings',name,false);
$('editorJournalTab').onclick=()=>{if($('editorWithoutTags').checked){$('editorWithoutTags').checked=false;$('editorWithoutTags').dispatchEvent(new Event('change'))}showView('editor','journal')};
$('editorUntaggedTab').onclick=$('todoUntagged').onclick=()=>{editorApi?.clearIds();if(!$('editorWithoutTags').checked){$('editorWithoutTags').checked=true;$('editorPartialTags').checked=false;$('editorWithoutTags').dispatchEvent(new Event('change'))}showView('editor','journal')};
$('editorWithoutTags').addEventListener('change',()=>{if(activeView==='editor')updateWorkspace()});
$('editorPendingTab').onclick=$('pilotOpenPending').onclick=()=>showView('editor','pending');
$('editorCategoriesTab').onclick=()=>showView('editor','categories');
$('todoMatches').onclick=openBankMatches;
$('todoTransfers').onclick=()=>showView('editor','transfers');
$('pilotOpenImports').onclick=()=>showView('imports');
$('lateImport').onclick=()=>$('pilotOpenImports').click();
$('pilotOpenAccounts').onclick=()=>showView('settings','accounts');$('pilotOpenEntities').onclick=()=>showView('settings','accounts');
$('pilotOpenRules').onclick=()=>showView('settings','rules');
$('pilotOpenAnalysisFilters').onclick=()=>showView('analysis');
$('openManual').onclick=$('editorOpenManual').onclick=()=>{
 renderAccounts();
 if(selected)$('manualAccount').value=selected;
 $('manualDialog').showModal();
 $('manualDesc').focus();
};
$('manualClose').onclick=()=>$('manualDialog').close();
$('manualDialog').addEventListener('keydown',event=>{
 if(event.key==='Enter'&&event.target.matches('input')){
  event.preventDefault();$('addManual').click();
 }
});
for(const button of document.querySelectorAll('[data-horizon]'))button.onclick=()=>{
 horizonMode=Number(button.dataset.horizon);
 refreshForecastDates();sharedFilterChanged();
};
renderModuleVersions();load();$('sunburstDepth').value=Math.max(1,Math.min(8,Number(model.sunburstDepth)||2));
updateWorkspace();render();
let resizeFrame=0;
window.addEventListener('resize',()=>{if(!$('dashboardScreen').hidden&&!resizeFrame)
 resizeFrame=requestAnimationFrame(()=>{resizeFrame=0;resizePlots()})});

// 0.33.0 : recherche de fonctions (Ctrl+K) ; la dernière proposition cherche le texte dans le journal.
QBudgetFinder.mount({showView,searchOperations:text=>{$('editorJournalTab').click();editorApi?.clearIds();const field=$('editorSearch');field.value=text;field.dispatchEvent(new Event('input',{bubbles:true}));field.focus()}});
