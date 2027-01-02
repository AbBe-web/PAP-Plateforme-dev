'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const html=fs.readFileSync(path.resolve(__dirname,'../medecin/generateur-crc/index.html'),'utf8');
const source=html.match(/<script id="papP22MajorDisclosure">([\s\S]*?)<\/script>/)[1];
test('P22 R2 : suppression des commandes générales, boutons locaux uniques',()=>{
 assert.doesNotMatch(html,/papP22AllControls|papP22ShowAll|papP22HideAll|papP22AllDisclosure/);
 for(const id of ['papP22ContextToggle','papP22ObjectivesToggle','papP22OrientationToggle','papP22PrescriptionToggle'])
  assert.equal((html.match(new RegExp('id="'+id+'"','g'))||[]).length,1,id);
 assert.match(html,/setAllOpen\(!groups.some\(g=>g.open\)\)/);
 assert.match(html,/papP22PrescriptionFields.pap-p22-major-folded > :not\(#papMedicationPrescriptionReminder\)/);
});
test('P22 R2 : replis indépendants, synthèses, changement de mode, aucune mutation des valeurs',()=>{
 const nodes={},events={};let init;
 function node(id,value=''){
  const attrs={},classes=new Set(),handlers={};
  return nodes[id]={value,textContent:'',classList:{toggle:(k,on)=>on?classes.add(k):classes.delete(k),contains:k=>classes.has(k)},setAttribute:(k,v)=>attrs[k]=v,getAttribute:k=>attrs[k],addEventListener:(k,fn)=>handlers[k]=fn,fire:k=>handlers[k]?.(),closest:()=>nodes.orientationSection};
 }
 for(const id of ['papP22ObjectivesToggle','papP22OrientationToggle','papP22PrescriptionToggle','papP22ObjectivesSummary','papP22PrescriptionSummary','papP22PrescriptionFields','orientationSection','papP20GeneralObjectivesSummary','orientationApaToggleButton','papPrescriptionSection','papFullModeBtn','papQuickModeBtn','papDirectModeBtn'])node(id);
 for(const id of ['papP22ObjectivesToggle','papP22OrientationToggle','papP22PrescriptionToggle'])nodes[id].setAttribute('aria-expanded','true');
 node('engagement_patient_goal','Marche');node('duree_prescription','3 mois');node('retained','Randonnée');
 nodes.papP20GeneralObjectivesSummary.textContent='Maintenir l’AP';
 const document={getElementById:id=>nodes[id],querySelector:()=>nodes.retained,addEventListener:(k,fn)=>k==='DOMContentLoaded'?init=fn:events[k]=fn};
 vm.runInNewContext(source,{document,queueMicrotask:fn=>fn(),MutationObserver:class{observe(){}}});init();
 nodes.papP22ObjectivesToggle.fire('click');assert.equal(nodes.papP22ObjectivesToggle.getAttribute('aria-expanded'),'false');
 assert.match(nodes.papP22ObjectivesSummary.textContent,/Marche.*Maintenir.*Randonnée/);
 assert.equal(nodes.papP22OrientationToggle.getAttribute('aria-expanded'),'true');
 nodes.papP22OrientationToggle.fire('click');assert.ok(nodes.orientationSection.classList.contains('pap-p22-major-folded'));
 nodes.orientationApaToggleButton.fire('click');assert.ok(!nodes.orientationSection.classList.contains('pap-p22-major-folded'));
 nodes.papP22PrescriptionToggle.fire('click');assert.ok(nodes.papP22PrescriptionFields.classList.contains('pap-p22-major-folded'));
 assert.match(nodes.papP22PrescriptionSummary.textContent,/3 mois/);
 nodes.papQuickModeBtn.fire('click');for(const id of ['papP22ObjectivesToggle','papP22OrientationToggle','papP22PrescriptionToggle'])assert.equal(nodes[id].getAttribute('aria-expanded'),'true');
 assert.equal(nodes.engagement_patient_goal.value,'Marche');assert.equal(nodes.duree_prescription.value,'3 mois');assert.equal(nodes.retained.value,'Randonnée');
 assert.doesNotMatch(source,/\.checked\s*=|\.value\s*=|markPrescriptionDirty\(/);
});
test('P22 : les alertes et les contrôles canoniques restent indépendants des commandes de repli',()=>{
 assert.match(html,/parts\.filter\(el=>el\.id!=="symptomes_alert"\)/);
 assert.match(html,/body:is\(\.pap-quick-mode,\.pap-p22-full-mode\):not\(\.pap-quick-show-ap-details\) :is\(\.pap-physical-tests-heading,#physicalTestsBlock\)/);
 assert.match(html,/body\.pap-p22-full-mode #papQuickMotivationDetail:not\(\.pap-quick-optional-open\) \{display:none!important\}/);
 assert.match(html,/function syncMode\(\)\{\s*const full=document\.body\.classList\.contains\("pap-p22-full-mode"\);\s*window\.papP22SetApOpen\?\.\(full\)/);
 for(const id of ['papP21Open','papQuickMotivationDetail','activities_current','traitementsActuels','papP20GeneralObjectivesDetail','papQuickPastPracticeToggle'])assert.equal((html.match(new RegExp('id="'+id+'"','g'))||[]).length,1,id);
});

test('P22 R5 : EVA cliquables 0–10, aucune valeur par défaut, effacement et synchronisation',()=>{
 const script=html.match(/<script id="papP22EvaScale">([\s\S]*?)<\/script>/)[1];
 const groups=[],fields={},events=[],pending=[];let init,reset;
 function node(dataset={}){
  const handlers={},attrs={};
  return {dataset,hidden:true,textContent:'',disabled:false,addEventListener:(k,fn)=>handlers[k]=fn,fire:k=>handlers[k]?.(),setAttribute:(k,v)=>attrs[k]=v,getAttribute:k=>attrs[k]};
 }
 for(const name of ['importance_ap','confiance_ap']){
  const fieldTag=html.match(new RegExp('<input[^>]*name="'+name+'"[^>]*>'))[0];
  assert.doesNotMatch(fieldTag,/\bvalue=/);
  assert.match(fieldTag,/min="0" max="10" placeholder="—" data-pap-p22-eva-field/);
  const markup=html.slice(html.indexOf('data-pap-p22-eva="'+name+'"'),html.indexOf('id="'+(name==='importance_ap'?'importance':'confiance')+'_patient_block"'));
  assert.deepEqual([...markup.matchAll(/type="button" data-pap-p22-eva-value="(\d+)" aria-pressed="false"/g)].map(m=>m[1]),Array.from({length:11},(_,i)=>String(i)));
  const field=fields[name]=Object.assign(node(),{value:'',get validity(){return {valid:true}}});
  Object.defineProperty(field,'validity',{get:()=>({valid:field.value===''||/^(?:[0-9]|10)$/.test(field.value)})});
  field.dispatchEvent=e=>{events.push([name,e.type,e.bubbles]);field.fire(e.type)};
  const options=Array.from({length:11},(_,i)=>node({papP22EvaValue:String(i)})),clear=node(),status=node(),group=node({papP22Eva:name});
  Object.assign(group,{options,clear,status,querySelectorAll:()=>options,querySelector:s=>s.includes('clear')?clear:status});groups.push(group);
 }
 const document={querySelectorAll:()=>groups,querySelector:s=>fields[s.match(/name="([^"]+)"/)[1]],getElementById:()=>({addEventListener:(k,fn)=>reset=fn}),addEventListener:(k,fn)=>init=fn};
 const window={};vm.runInNewContext(script,{document,window,Event:class{constructor(type,opts){this.type=type;this.bubbles=opts.bubbles}},queueMicrotask:fn=>pending.push(fn)});init();
 const selected=g=>g.options.filter(o=>o.getAttribute('aria-pressed')==='true').map(o=>o.dataset.papP22EvaValue);
 for(const g of groups){
  const f=fields[g.dataset.papP22Eva];assert.equal(f.value,'');assert.equal(f.hidden,true);assert.equal(g.hidden,false);assert.deepEqual(selected(g),[]);assert.ok(g.clear.disabled);
  for(let i=0;i<11;i++){g.options[i].fire('click');assert.equal(f.value,String(i));assert.deepEqual(selected(g),[String(i)]);}
  const count=events.length;g.options[10].fire('click');assert.equal(events.length,count);
  g.clear.fire('click');assert.equal(f.value,'');assert.deepEqual(selected(g),[]);
 }
 assert.equal(events.length,48);assert.ok(events.every(e=>e[2]===true));
 fields.importance_ap.value='0';fields.confiance_ap.value='7';window.papP22SyncEva();
 assert.deepEqual(selected(groups[0]),['0']);assert.deepEqual(selected(groups[1]),['7']);assert.equal(events.length,48);
 groups[0].clear.fire('click');assert.deepEqual(selected(groups[1]),['7']);
 fields.importance_ap.value='11';window.papP22SyncEva();assert.equal(fields.importance_ap.hidden,false);assert.equal(groups[0].status.hidden,false);assert.deepEqual(selected(groups[0]),[]);
 groups[0].options[0].fire('click');assert.equal(fields.importance_ap.hidden,true);assert.equal(groups[0].status.hidden,true);
 reset();for(const f of Object.values(fields))f.value='';pending.shift()();for(const g of groups)assert.deepEqual(selected(g),[]);
 assert.doesNotMatch(html,/papP22EvaNumericMenu/);
 assert.equal((html.match(/window\.papP22SyncEva\?\.\(\);/g)||[]).length,3);
});
test('P22 R5 : trois questionnaires dans la même grille, QR accessibles, aide indépendante et ouverte par défaut',()=>{
 const top=html.match(/<section id="papP22TopPanel"[^>]*>([\s\S]*?)<\/section>/)[1];
 assert.equal((top.match(/class="pap-p22-patient-pair"/g)||[]).length,3);
 assert.equal((top.match(/class="pap-p22-patient-links"/g)||[]).length,1);
 assert.equal((top.match(/pap-p22-qr-trigger" data-pap-p22-qr=/g)||[]).length,3);
 assert.equal((top.match(/aria-haspopup="dialog"/g)||[]).length,3);
 assert.match(html,/#papP22TopPanel \.pap-p22-patient-links \{display:grid;grid-template-columns:repeat\(3,minmax\(0,1fr\)\)/);
 assert.ok(html.indexOf('<details id="papP22HelpResources" open>')<html.indexOf('<section id="papP22TopPanel"'));
 assert.doesNotMatch(top,/papP22HelpResources|pap-p22-secondary-links/);
});

test('P22 R5bis : aide au même niveau, ouverte par défaut, commandes natives, liens inchangés et grille responsive',()=>{
 const help=html.match(/<details id="papP22HelpResources" open>([\s\S]*?)<\/details>/)[1];
 assert.match(help,/<summary>\s*<h2 class="pap-p22-top-title"><span>📚 Aide et ressources<\/span>/);
 assert.match(help,/<span class="pap-p22-help-toggle" aria-hidden="true"><span class="pap-p22-help-show">▸ Afficher<\/span><span class="pap-p22-help-hide">▾ Masquer<\/span>/);
 assert.deepEqual([...help.matchAll(/<a class="pap-p22-top-action" href="([^"]+)" target="_blank" rel="noopener noreferrer">([^<]+)<\/a>/g)].map(m=>[m[1],m[2]]),[
  ['premiere-utilisation.html','Première utilisation'],
  ['https://zgqwa4.short.gy/guide-pap-pc','Guide clinique A4 (PDF)'],
  ['../bibliotheque-ressources/','Bibliothèque ressources']
 ]);
 const css=html.match(/<style id="papP22TopStyles">([\s\S]*?)<\/style>/)[1];
 assert.match(css,/#papP22HelpResources \.pap-p22-top-title \{display:flex;align-items:center;justify-content:space-between/);
 assert.match(css,/#papP22HelpResources:not\(\[open\]\) \.pap-p22-help-hide,\s*#papP22HelpResources\[open\] \.pap-p22-help-show,\s*#papP22HelpResources:not\(\[open\]\) \.pap-p22-help-links \{display:none!important\}/);
 assert.match(css,/#papP22HelpResources \.pap-p22-help-links \{display:grid;grid-template-columns:repeat\(3,minmax\(0,1fr\)\);gap:8px\}/);
 assert.match(css,/@media\(max-width:700px\) \{\s*#papP22TopPanel \.pap-p22-patient-links,\s*#papP22HelpResources \.pap-p22-help-links \{grid-template-columns:minmax\(0,1fr\)\}/);
 assert.match(css,/#papP22HelpResources summary:focus-visible/);
});

test('P22 R3 : accès indépendants, QR local encodant exactement le lien, copie et retour du focus',async()=>{
 const qrcode=require('../assets/vendor/qrcode-generator/qrcode.js');
 const script=html.match(/<script id="papP22PatientAccess">([\s\S]*?)<\/script>/)[1];
 const qrFunctions=html.slice(html.indexOf('function buildLocalQrSvg('),html.indexOf('function buildResourceQrMarkup('));
 const nodes={},buttons=[],encoded=[],copied=[];let init,opened=0,focused=null;
 function node(id){
  const events={};
  return nodes[id]={textContent:'',addEventListener:(k,fn)=>events[k]=fn,fire:k=>events[k]?.()};
 }
 for(const id of ['Dialog','Title','Image','Open','Status','Local','Copy','Close'])node('papP22PatientQr'+id);
 const image=nodes.papP22PatientQrImage;Object.defineProperty(image,'innerHTML',{set(v){this.svg=v;this.firstElementChild=v.startsWith('<svg')?{}:null}});
 const dialog=nodes.papP22PatientQrDialog;dialog.showModal=()=>opened++;dialog.close=()=>dialog.fire('close');
 const base='http://127.0.0.1:8799/medecin/generateur-crc/';
 for(const kind of ['Full','Short','Paper']){
  const id='papP22Patient'+kind+'Link',link=node(id);
  const a=html.match(new RegExp('<a id="'+id+'"[^>]*href="([^"]+)"[^>]*>([^<]+)<\\/a>'));
  link.href=new URL(a[1],base).href;link.textContent=a[2];
  const btn=node(kind);btn.dataset={papP22Qr:id};btn.focus=()=>focused=kind;buttons.push(btn);
 }
 const document={getElementById:id=>nodes[id],querySelectorAll:()=>buttons,addEventListener:(k,fn)=>init=fn};
 vm.runInNewContext(qrFunctions+script,{document,URL,console,window:{qrcode:(...args)=>{const qr=qrcode(...args),add=qr.addData;qr.addData=v=>{encoded.push(v);add(v)};return qr}},navigator:{clipboard:{writeText:async v=>copied.push(v)}}});
 init();
 for(const kind of ['Full','Short','Paper']){
  nodes[kind].fire('click');
  const url=nodes['papP22Patient'+kind+'Link'].href;
  assert.equal(encoded.at(-1),url);assert.equal(nodes.papP22PatientQrOpen.href,url);
  assert.match(image.svg,/<svg width="240" height="240"/);
  assert.equal(nodes.papP22PatientQrLocal.hidden,kind==='Paper');
  await nodes.papP22PatientQrCopy.fire('click');assert.equal(copied.at(-1),url);
  nodes.papP22PatientQrClose.fire('click');assert.equal(focused,kind);
 }
 assert.equal(opened,3);assert.equal(new Set(encoded).size,3);
 assert.equal(encoded[1],encoded[0]+'?parcours=simplifie');
 for(const id of ['resetConsultationBtnTop','scanQRBtn','importJSONBtn','papP22HelpResources'])assert.equal((html.match(new RegExp('id="'+id+'"','g'))||[]).length,1,id);
});

test('P22 R3 : impression et retour du bilan respectent le parcours sélectionné',()=>{
 const print=fs.readFileSync(path.resolve(__dirname,'../patient/auto-evaluation/print.html'),'utf8');
 const init=print.slice(print.indexOf('const patientShortPrint='),print.indexOf('// Présentation de la durée'));
 const back=print.slice(print.indexOf('function goBack()'),print.indexOf('function safePrint()'));
 const getter=print.slice(print.indexOf('function getJSONFromURL()'),print.indexOf('\n}',print.indexOf('function getJSONFromURL()'))+2);
 for(const search of ['','?parcours=simplifie']){
  const location={search,href:'',replace(v){this.href=v}},read=[];
  const data={resultats:{niveau_activite:'actif'}};
  const context={location,window:{location},sessionStorage:{getItem:k=>{read.push(k);return JSON.stringify(data)}},console};
  const result=vm.runInNewContext(init+back+getter+'\ngoBack(); getJSONFromURL()',context);
  assert.equal(read[0],search?'preconsultation_final_simplifie':'preconsultation_final');
  assert.equal(location.href,search?'index.html?parcours=simplifie#retour':'index.html#retour');
  assert.equal(result.resultats.niveau_activite,'actif');
 }
 assert.match(print,/\$\{patientShortPrint\?"":`<p class="synthese-line" data-review="EVA-IMP">\s*<strong>Importance/);
 assert.match(print,/document.getElementById\("content"\).appendChild\(qrContainer\)/);assert.doesNotMatch(print,/prepend\(qrContainer\)/);
});

test('P22 R4ter : commandes du bilan visibles, forme commune, retour et reset non imprimés',()=>{
 const print=fs.readFileSync(path.resolve(__dirname,'../patient/auto-evaluation/print.html'),'utf8');
 const css=print.match(/\.nav-back button\s*\{([^}]+)\}/)[1];
 assert.match(css,/border:\s*1px solid/);
 assert.match(css,/border-radius:\s*10px/);
 assert.match(css,/min-height:\s*40px/);
 assert.match(css,/font-weight:\s*600/);
 assert.match(print,/\.nav-back button:focus-visible\s*\{[^}]*outline:/);
 assert.match(print,/@media print\s*\{\s*\.nav-back\s*\{\s*display:\s*none/);
 assert.match(print,/<div class="nav-back">\s*<button onclick="goBack\(\)">← Retour au questionnaire<\/button>\s*<button onclick="restart\(\)">Recommencer<\/button>/);
});
