'use strict';
// R2b : reprise intégrale des scénarios R1b ; chargement du module commun dans le même ordre que le HTML.
// Tests des scripts originaux dans un faux DOM minimal ; ce n'est pas une recette navigateur.
// Les anomalies connues sont caractérisées séparément, sans imposer leur maintien.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=process.env.PAP_ROOT||path.resolve(__dirname,'..');
const read=f=>fs.readFileSync(path.join(root,f),'utf8').replace(/\r\n/g,'\n');
const patient=read('patient/auto-evaluation/index.html');
const print=read('patient/auto-evaluation/print.html');
const medical=read('medecin/generateur-crc/index.html');
const engagement=read('core/engagement/engagement-rules.js');
const commonScript='../../core/activity-assessment/questionnaire-rules.js';
const commonTag='<script src="'+commonScript+'"></script>';
assert.ok(patient.includes(commonTag),'module partagé chargé');
assert.ok(patient.indexOf(commonTag)<patient.indexOf('<script>'),'module chargé avant le script principal');
const common=read('core/activity-assessment/questionnaire-rules.js');
function between(t,a,b){const i=t.indexOf(a),j=t.indexOf(b,i);assert.ok(i>=0&&j>i,a);return t.slice(i,j)}
const plain=x=>JSON.parse(JSON.stringify(x));
function fixture(patientSource=patient,initialStorage=[],search="",hash=""){
 const cache=new Map(),storage=new Map(initialStorage),handlers={},app={};
 const el=id=>cache.get(id)||null;
 Object.defineProperty(app,'innerHTML',{get(){return this.html||''},set(v){this.html=v;cache.clear();
  for(const m of v.matchAll(/<(?:input|button|div|textarea|select)\b[^>]*\bid="([^"]+)"[^>]*>/g)){
   cache.set(m[1],{value:m[0].match(/\bvalue="([^"]*)"/)?.[1]??'',disabled:/\bdisabled\b/.test(m[0]),style:{},tag:m[0],handlers:{},addEventListener(k,f){this.handlers[k]=f}});
  }
 }});
 const document={getElementById:id=>id==='app'?app:el(id),querySelector:s=>el(s.replace(/^#/,''))};
 const c=vm.createContext({document,PAPGpaqNumericMenu:{install:()=>({close(){},sync(){}})},sessionStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,String(v)),removeItem:k=>storage.delete(k)},Event:class{constructor(type){this.type=type}},window:{confirm:()=>true,addEventListener:(k,f)=>handlers[k]=f},console,location:{search,hash,href:"",replace(v){this.href=v},reload(){}},setTimeout(){},alert(){}});
 vm.runInContext(engagement,c);
 if(patientSource.includes(commonTag)) vm.runInContext(common,c);
 const main=patientSource.match(/<script>\s*const app\s*=([\s\S]*?)<\/script>/);
 assert.ok(main,'Script patient identifiable');vm.runInContext('const app ='+main[1],c);
 const run=code=>vm.runInContext(code,c),state=()=>run('state');
 const click=label=>{const m=[...app.innerHTML.matchAll(/<button\b([^>]*)>([^<]*)<\/button>/g)].find(m=>m[2].trim()===label);assert.ok(m,'Bouton '+label);const id=m[1].match(/\bid="([^"]+)"/)?.[1];assert.ok(id?!el(id).disabled:!(/\bdisabled\b/.test(m[1])),'bouton désactivé '+label);const code=m[1].match(/onclick="([^"]*)"/)?.[1];assert.ok(code,label);run(code)};
 const input=(id,value)=>{const n=el(id);assert.ok(n,id);n.value=String(value);n.nextElementSibling=el(id.replace('_range','_value'));const code=n.tag.match(/oninput="([^"]*)"/)?.[1];assert.ok(code,id);c.__input=n;run('(function(){'+code+'}).call(__input)')};
 const select=(id,value)=>{const n=el(id);input(id,value);assert.ok(n.handlers.papgpaqcommit,id);n.handlers.papgpaqcommit();};
 const enter=id=>{const n=el(id);c.__input=n;c.event={key:'Enter',preventDefault(){}};run('(function(){'+n.tag.match(/onkeydown="([^"]*)"/)[1]+'}).call(__input)')};
 return {run,state,click,input,select,enter,app,el,storage,handlers};
}
const parts=[
 {key:'wi',q:'GPAQ-Q1',detail:'GPAQ-Q2',d:2,h:0,m:30,w:8},
 {key:'wm',q:'GPAQ-Q4',detail:'GPAQ-Q5',d:3,h:0,m:20,w:4},
 {key:'tr',q:'GPAQ-Q7',detail:'GPAQ-Q8',d:5,h:0,m:30,w:4},
 {key:'li',q:'GPAQ-Q10',detail:'GPAQ-Q11',d:2,h:0,m:20,w:8},
 {key:'lm',q:'GPAQ-Q13',detail:'GPAQ-Q14',d:2,h:0,m:15,w:4}
];
function at(x,id){assert.equal(x.state().navStack.at(-1),id)}
function gpaqFlow(mask,makeFixture=fixture){
 const x=makeFixture();x.run("start('gpaq')");x.click('Commencer le questionnaire');
 let expected=0;
 parts.forEach((p,i)=>{
  if(i===2){at(x,'GPAQ-INTRO-TRANSPORT');x.click('Continuer')}
  at(x,p.q);const yes=Boolean(mask&(1<<i));x.click(yes?'Oui':'Non');assert.equal(x.state().gpaq[p.key],+yes);
  if(yes){at(x,p.detail);let n=i+1;assert.equal(x.el('c'+n).disabled,true);x.input('d'+n,p.d);assert.equal(x.el('c'+n).disabled,true);x.input('h'+n,p.h);x.input('m'+n,p.m);assert.equal(x.el('c'+n).disabled,false);expected+=p.d*(60*p.h+p.m)*p.w;x.click('Continuer')}
  else assert.equal(x.state().gpaq[p.key+'_d'],undefined);
 });
 at(x,'GPAQ-INTRO-SED');x.click('Continuer');at(x,'GPAQ-Q16');
 assert.equal(x.el('c6').disabled,true);x.input('h6',7);x.input('m6',30);x.click('Terminer');at(x,'GPAQ-STEPS');
 assert.equal(x.state().result.met,expected);
 assert.equal(x.state().result.niveau,expected>=3000?'très_actif':expected>=600?'moyennement_actif':'insuffisamment_actif');
 return x;
}
const aLabels=['Jamais','1–2 fois / semaine','≥ 3 fois / semaine'];
const bLabels=['Jamais','1–2 fois / semaine','3–4 fois / semaine','≥ 5 fois / semaine'];
for(let a=0;a<3;a++)for(let b=0;b<4;b++) test('Marshall parcours '+a+'/'+b,()=>{
 const x=fixture();x.run("start('marshall')");at(x,'MAR-Q1');x.click(aLabels[a]);at(x,'MAR-Q2');x.click(bLabels[b]);at(x,'MAR-STEPS');
 const score=[0,2,4][a]+[0,1,2,4][b];
 assert.equal(x.state().result.marshall_score,score);assert.equal(x.state().result.niveau,score>=4?'suffisamment_actif':'insuffisamment_actif');
 const j=plain(x.run('buildExportJSON()'));assert.equal(j.meta.questionnaire,'Marshall');assert.equal(j.questionnaires.marshall.q1,[0,2,4][a]);assert.equal(j.questionnaires.marshall.q2,[0,1,2,4][b]);assert.equal(j.resultats.niveau_activite,x.state().result.niveau);assert.equal(j.resultats.met_minutes_semaine,null);
});
for(let mask=0;mask<32;mask++)test('GPAQ parcours conditionnel '+mask.toString(2).padStart(5,'0'),()=>gpaqFlow(mask));
for(const [n,input,met,level] of [
 ['596',{lm:1,lm_d:1,lm_h:2,lm_m:29},596,'insuffisamment_actif'],
 ['600',{lm:1,lm_d:5,lm_m:30},600,'moyennement_actif'],
 ['2996',{wm:1,wm_d:7,wm_h:1,wm_m:47},2996,'moyennement_actif'],
 ['3000',{li:1,li_d:5,li_h:1,li_m:15},3000,'très_actif'],
 ['3004',{li:1,li_d:5,li_h:1,li_m:14,lm:1,lm_d:1,lm_m:11},3004,'très_actif']
])test('GPAQ seuil '+n,()=>{let x=fixture();x.run("start('gpaq')");Object.assign(x.state().gpaq,{wi:0,wm:0,tr:0,li:0,lm:0},input);x.run("gpaqQ16()");x.input("h6",0);x.click("Terminer");assert.equal(x.state().result.met,met);assert.equal(x.state().result.niveau,level)});
const stages=[
 ['active plus 6 mois',{actif_depuis:'oui'},'consolidation',true],
 ['active moins 6 mois',{actif_depuis:'non'},'action',true],
 ['active incomplet',{},null,true],
 ['augmentation engagée',{augmentation_deja_engagee:'oui'},'préparation',false],
 ['30 jours oui',{augmentation_deja_engagee:'non',ap_envisagee:'oui'},'préparation',false],
 ['6 mois oui',{augmentation_deja_engagee:'non',ap_envisagee:'non',ap_6_mois:'oui'},'intention',false],
 ['6 mois non',{augmentation_deja_engagee:'non',ap_envisagee:'non',ap_6_mois:'non'},'indétermination',false],
 ['6 mois absent',{ap_envisagee:'non'},null,false],
 ['inactif incomplet',{},null,false]
];
for(const tool of ['marshall','gpaq'])for(const [name,answers,expected,active] of stages)test(tool+' motivation '+name,()=>{
 const x=fixture();x.run("start('"+tool+"')");Object.assign(x.state().result,{niveau:active?(tool==='gpaq'?'moyennement_actif':'suffisamment_actif'):'insuffisamment_actif'},answers);
 x.run('updatePatientStageOfChange()');assert.equal(x.state().result.stade,expected);assert.equal(x.run('buildExportJSON().motivation.stade'),expected);
 // Comparaison à l'adaptateur médecin original (pas de réimplémentation du calcul).
 const level=active?(tool==='gpaq'?'moyennement_actif':'actif'):'inactif';
 const fields={niveau_actuel:level,questionnaire:tool==='gpaq'?'GPAQ':'Marshall',actif_depuis:answers.actif_depuis==='oui'?'plus_6_mois':answers.actif_depuis==='non'?'moins_6_mois':null,...answers};
 fields.actif_depuis=answers.actif_depuis==='oui'?'plus_6_mois':answers.actif_depuis==='non'?'moins_6_mois':null;
 const c=vm.createContext({window:{},document:{querySelector:s=>{let key=s.match(/name="([^"]+)"/)?.[1];return fields[key]==null?null:{value:fields[key]}}}});
 vm.runInContext(engagement,c);vm.runInContext(between(medical,'function getStadeMotivation()','function getStadeMotivationPatient'),c);assert.equal(c.getStadeMotivation(),expected);
});
function payload(data){
 const c=vm.createContext({data});vm.runInContext(between(print,'let niveau = data.resultats.niveau_activite;','let qrData = LZString.compressToBase64'),c);
 return plain(vm.runInContext('qrPayload',c));
}
test('JSON GPAQ exhaustif : domaines, unités, provenance, nulls, zéro et QR avant compression',()=>{
 const x=gpaqFlow(31);Object.assign(x.state().result,{pas_mois:'0',importance:0,confiance:6,actif_depuis:'oui'});x.run('updatePatientStageOfChange()');
 const j=plain(x.run('freezeExportJSON()'));
 assert.equal(j.meta.format_version,'1.0');assert.equal(j.meta.questionnaire,'GPAQ');assert.equal(j.meta.donnees_enregistrees,false);
 assert.deepEqual(j.questionnaires.gpaq,{travail:{intense:{oui_non:1,jours_par_semaine:'2',heures_par_jour:'0',minutes_par_jour:'30'},moderee:{oui_non:1,jours_par_semaine:'3',heures_par_jour:'0',minutes_par_jour:'20'}},deplacements:{oui_non:1,jours_par_semaine:'5',heures_par_jour:'0',minutes_par_jour:'30'},loisirs:{intense:{oui_non:1,jours_par_semaine:'2',heures_par_jour:'0',minutes_par_jour:'20'},moderee:{oui_non:1,jours_par_semaine:'2',heures_par_jour:'0',minutes_par_jour:'15'}},sedentarite:{heures_par_jour:'7',minutes_par_jour:'30'}});
 assert.deepEqual(j.resultats,{met_minutes_semaine:1760,niveau_activite:'moyennement_actif',pas_moyens_jour_1_mois:'0'});assert.equal(j.motivation.importance_eva_0_10,0);
 assert.deepEqual(JSON.parse(x.storage.get('preconsultation_final')),j);const qr=payload(j);assert.equal(qr.q,'GPAQ');assert.equal(qr.sd,'7:30');assert.equal(qr.m,1760);assert.equal(qr.p,'0');assert.equal(qr.i,0);
});
test('Marshall export : score nul, distingué de non renseigné pour durée assise JSON',()=>{
 const x=fixture();x.run("start('marshall')");x.click('Jamais');x.click('Jamais');const j=plain(x.run('buildExportJSON()'));assert.equal(j.questionnaires.marshall.q1,0);assert.equal(j.questionnaires.marshall.sedentarite.heures_par_jour,null);
 x.state().marshall.sed_h='0';x.state().marshall.sed_m='0';const z=plain(x.run('buildExportJSON()'));assert.equal(z.questionnaires.marshall.sedentarite.heures_par_jour,'0');assert.equal(payload(z).sd,'0:0');assert.equal(payload(z).n,'inactif');
});
test('Retour Marshall puis autre réponse et nouveau calcul',()=>{let x=fixture();x.run("start('marshall')");x.click(aLabels[2]);x.click(bLabels[0]);assert.equal(x.state().result.marshall_score,4);x.click('Retour');at(x,'MAR-Q2');x.click(bLabels[3]);assert.equal(x.state().result.marshall_score,8)});
test('Démarrage d’un nouveau questionnaire : réponses AP précédentes réinitialisées',()=>{let x=gpaqFlow(31);x.run("start('marshall')");assert.deepEqual(plain(x.state().gpaq),{});assert.deepEqual(plain(x.state().result),{});at(x,'MAR-Q1')});
test('R2c : GPAQ retour Oui → Non, anciennes durées supprimées',()=>{
 const x=fixture();x.run("start('gpaq')");x.click('Commencer le questionnaire');x.click('Oui');x.input('d1',3);x.input('h1',1);x.click('Continuer');x.click('Retour');at(x,'GPAQ-Q2');x.click('Retour');at(x,'GPAQ-Q1');x.click('Non');at(x,'GPAQ-Q4');x.click('Non');x.click('Continuer');x.click('Non');x.click('Non');x.click('Non');x.click('Continuer');x.input('h6',7);x.click('Terminer');assert.equal(x.state().result.met,0);assert.equal(x.state().gpaq.wi,0);assert.equal(x.state().gpaq.wi_d,undefined);assert.equal(x.run('buildExportJSON().questionnaires.gpaq.travail.intense.jours_par_semaine'),null);
});
test('R2c : QR sans durée assise distinct du zéro explicite',()=>{const x=fixture();x.run("start('marshall')");x.click('Jamais');x.click('Jamais');const j=plain(x.run('buildExportJSON()'));assert.equal(payload(j).sd,null);assert.deepEqual(j.questionnaires.marshall.sedentarite,{heures_par_jour:null,minutes_par_jour:null});});

// Réutilisation du banc P19 existant pour l'adaptateur médecin ; capteurs DOM simulés.
// On remplace uniquement son faux parseur des durées par la fonction de production.
function doctorFixture(){
 const source=read('tests/test-import-p19-scope.cjs');
 const c=vm.createContext({vm,assert,html:medical,console});
 vm.runInContext(between(source,'function block(a,b)','const full=')+between(source,'function fixture(){',"test('P19/R2"),c);
 const x=c.fixture();
 vm.runInContext(between(medical,'function papSedAssisesValeur(raw)','function papSedAssisesSync()'),x.ctx);
 return x;
}
test('Échange complet Marshall patient → fichier JSON médecin : classification, source, pas',()=>{
 const p=fixture();p.run("start('marshall')");p.click(aLabels[2]);p.click(bLabels[0]);Object.assign(p.state().marshall,{sed_h:'8',sed_m:'0'});p.state().result.pas_mois='6500';
 const j=plain(p.run('buildExportJSON()')),x=doctorFixture();x.ctx.initImportExport();x.node('importJSONFile').events.change({target:{files:[{text:JSON.stringify(j)}]}});x.flush();
 assert.match(x.alerts[0],/^Données patient importées/);assert.equal(x.selector('input[name="questionnaire"][value="Marshall"]').checked,true);assert.equal(x.selector('input[name="niveau_actuel"][value="actif"]').checked,true);assert.equal(x.selector('input[name="nombre_pas"]').value,'6500');assert.equal(x.selector('input[name="heures_assises"]').value,'8');
});
test('Échange GPAQ patient → contenu QR avant compression → médecin, décompression simulée',()=>{
 const p=gpaqFlow(31),j=plain(p.run('buildExportJSON()')),q=payload(j),x=doctorFixture();x.ctx.LZString.decompressFromBase64=()=>JSON.stringify(q);x.ctx.importPatientJSON('QR-simulé');x.flush();
 assert.equal(x.selector('input[name="questionnaire"][value="GPAQ"]').checked,true);assert.equal(x.selector('input[name="niveau_actuel"][value="moyennement_actif"]').checked,true);assert.equal(x.selector('input[name="heures_assises"]').value,'7.5');
});
test('R2c : durée assise GPAQ 7 h 30 conservée dans fichier JSON et QR',()=>{
 const p=gpaqFlow(31),j=plain(p.run('buildExportJSON()')),x=doctorFixture();x.ctx.initImportExport();x.node('importJSONFile').events.change({target:{files:[{text:JSON.stringify(j)}]}});x.flush();
 assert.equal(x.selector('input[name="heures_assises"]').value,'7.5');assert.equal(payload(j).sd,'7:30');
});
// Repère PAP validé : >=7 h ; aucune inférence si durée absente.
for(const [raw,expected,h,m] of [
 [null,null,null,null],["0:0","non_sedentaire",0,0],
 ["6:45","non_sedentaire",6,45],["6:59","non_sedentaire",6,59],
 ["7:0","sedentaire",7,0],["7:15","sedentaire",7,15],
 ["13:20","sedentaire",13,20],[">12","sedentaire",">12",null]
])test("R2c : seuil assis commun saisie/JSON/QR "+String(raw),()=>{
 const arr=[{checked:false},{checked:false},{checked:false}];
 const doc={querySelector:s=>s.includes('value="sedentaire"')?arr[0]:arr[1]};
 const c=vm.createContext({heuresAssisesInput:{value:raw??""},sedentaireRadios:arr,document:doc});
 vm.runInContext(between(medical,'function papSedAssisesValeur(raw)','function papSedAssisesSync()'),c);
 vm.runInContext(between(medical,'function papSedAssisesStatut(heures)','function importPatientJSON(jsonText)'),c);
 vm.runInContext(between(medical,'function updateSedentariteAuto()','// 🎯 QUESTIONNAIRE'),c);
 c.updateSedentariteAuto();
 assert.equal(arr[0].checked,expected==="sedentaire");
 assert.equal(arr[1].checked,expected==="non_sedentaire");
 for(const format of ["JSON","QR"]){
   const x=doctorFixture();
   if(format==="JSON"){
     const data={meta:{questionnaire:"Marshall"},questionnaires:{marshall:{sedentarite:{heures_par_jour:h,minutes_par_jour:m}}},resultats:{niveau_activite:"suffisamment_actif"}};
     x.ctx.initImportExport();x.node("importJSONFile").events.change({target:{files:[{text:JSON.stringify(data)}]}});
   }else{
     x.ctx.LZString.decompressFromBase64=()=>JSON.stringify({q:"Marshall",n:"actif",sd:raw});x.ctx.importPatientJSON("QR-simulé");
   }
   x.flush();
   assert.equal(x.selector('input[name="sedentaire"][value="sedentaire"]').checked,expected==="sedentaire",format);
   assert.equal(x.selector('input[name="sedentaire"][value="non_sedentaire"]').checked,expected==="non_sedentaire",format);
 }
});
for(const [classification,q,sed,hours,re] of [
 [null,null,null,null,/n’a pas pu être précisément évalué/],
 ['actif','Marshall','non_sedentaire','0',/actif au regard des recommandations actuelles \(questionnaire Marshall\), sans sédentarité/],
 ['moyennement_actif','GPAQ','sedentaire','7.5',/moyennement actif \(questionnaire GPAQ\), et avec une sédentarité associée \(environ 7.5 heures/],
 ['tres_actif','GPAQ','sedentaire','>12',/très actif \(questionnaire GPAQ\), et avec une sédentarité associée \(plus de 12 heures/],
 ['inactif',null,'non_recherche',null,/insuffisamment actif au regard des recommandations actuelles, le statut de sédentarité n’ayant pas été recherché/]
])test('CR évaluation AP : '+classification,()=>{
 const c=vm.createContext({});vm.runInContext(between(medical,'function buildEvaluationAP(model)','function buildMotivation(model'),c);
 assert.match(c.buildEvaluationAP({patient:{questionnaire:q,heures_assises:hours},evaluation:{classification,questionnaire_source:q,sedentarite:sed}}),re);
});
test('GPAQ validateur JavaScript : champ obligatoire, temps positif, avertissement durée inhabituelle',()=>{
 const x=fixture();x.run("start('gpaq')");x.click('Commencer le questionnaire');x.click('Oui');
 assert.equal(x.el('c1').disabled,true);x.input('d1',2);x.input('h1',0);x.input('m1',0);assert.equal(x.el('c1').disabled,true);
 x.input('m1',10);assert.equal(x.el('c1').disabled,false);x.input('h1',19);assert.equal(x.el('g1').style.display,'block');x.input('h1',1);assert.equal(x.el('g1').style.display,'none');
});
test('R2c : jours et durées hors limites bloqués',()=>{
 const x=fixture();x.run("start('gpaq')");x.click('Commencer le questionnaire');x.click('Oui');
 x.input('d1',0);x.input('m1',10);assert.equal(x.el('c1').disabled,true);x.input('d1',8);assert.equal(x.el('c1').disabled,true);x.input('d1',1);x.input('m1',9);assert.equal(x.el('c1').disabled,true);x.input('m1',10);assert.equal(x.el('c1').disabled,false);
});

// Comparaison intégrale des parcours valides avec le fichier du commit attesté.
// Git permet de conserver la référence même après les futures éditions du HTML.
const originalPatient=require('node:child_process').execFileSync('git',[
 'show','b566b67ee8bf6e43531f962142fb26fa76716209:patient/auto-evaluation/index.html'
],{cwd:root,encoding:'utf8'}).replace(/\r\n/g,'\n');
const oldFixture=()=>fixture(originalPatient);
function snapshot(x){
 const state=plain(x.state());
 const json=plain(x.run('buildExportJSON()'));
 delete json.meta.date; // horodatage réel, pas une différence de contenu
 const qr=payload(json);
 return {state,html:x.app.innerHTML,json,qr};
}
function marshallFlow(make,a,b){
 const x=make();x.run("start('marshall')");x.click(aLabels[a]);x.click(bLabels[b]);return x;
}
for(let a=0;a<3;a++)for(let b=0;b<4;b++)test('R2b parité complète Marshall '+a+'/'+b,()=>{
 assert.deepEqual(snapshot(marshallFlow(fixture,a,b)),snapshot(marshallFlow(oldFixture,a,b)));
});
for(let mask=0;mask<32;mask++)test('R2b parité complète GPAQ '+mask.toString(2).padStart(5,'0'),()=>{
 assert.deepEqual(snapshot(gpaqFlow(mask)),snapshot(gpaqFlow(mask,oldFixture)));
});
test('R2b : les handlers délèguent l’arithmétique, une seule source de calcul',()=>{
 const mar=between(patient,'function finishMarshall(q2)','function stepsQuestion()');
 const gpaq=between(patient,'function finishGPAQ()', '\n  \nrender(');
 assert.match(mar,/PAPActivityQuestionnaires\.calculateMarshall\(/);
 assert.match(gpaq,/PAPActivityQuestionnaires\.calculateGpaq\(/);
 assert.doesNotMatch(mar,/score\s*>=|q1\s*\+/);
 assert.doesNotMatch(gpaq,/MET\s*>=|\*\s*[48]|function minutes/);
 // R3 : le médecin charge à son tour le moteur commun, sans calcul dupliqué.
 assert.equal(medical.split(commonTag).length-1,1);
 assert.match(medical,/PAPActivityQuestionnaires\.calculateMarshall\(q1,q2\)/);
});

for(const [tool,h,m,expected,qr] of [
 ["marshall",null,null,"",null],["marshall","","","",null],
 ["marshall","0","0","0","0:0"],["marshall",undefined,"30","0.5","0:30"],
 ["marshall","7","30","7.5","7:30"],["marshall","7.0","30.0","7.5","7:30"],["marshall","7.5",null,"7.5","7.5"],["gpaq","13","20",String(13+20/60),"13:20"]
])test("R2c : JSON et QR assis "+tool+" "+String(h)+":"+String(m),()=>{
 const p=tool==="gpaq"?gpaqFlow(0):fixture();
 if(tool==="marshall"){p.run("start('marshall')");p.click(aLabels[0]);p.click(bLabels[0]);}
 Object.assign(p.state()[tool],{sed_h:h,sed_m:m});
 const j=plain(p.run("buildExportJSON()")),q=payload(j);
 assert.equal(q.sd,qr);
 for(const kind of ["JSON","QR"]){
   const x=doctorFixture();
   if(kind==="JSON"){x.ctx.initImportExport();x.node("importJSONFile").events.change({target:{files:[{text:JSON.stringify(j)}]}});}
   else{x.ctx.LZString.decompressFromBase64=()=>JSON.stringify(q);x.ctx.importPatientJSON("QR-simulé");}
   x.flush();
   assert.equal(x.selector('input[name="heures_assises"]').value,expected);
   if(expected==="") {
     assert.equal(x.selector('input[name="sedentaire"][value="sedentaire"]').checked,false);
     assert.equal(x.selector('input[name="sedentaire"][value="non_sedentaire"]').checked,false);
   }
 }
});

test("R2c : restitution imprimée/copier distingue absent, zéro et minutes seules",()=>{
 const c=vm.createContext({});
 vm.runInContext(between(print,'function patientSedDurationText(data)','function goBack()'),c);
 const format=(h,m)=>c.patientSedDurationText({meta:{questionnaire:'Marshall'},questionnaires:{marshall:{sedentarite:{heures_par_jour:h,minutes_par_jour:m}},gpaq:{sedentarite:{heures_par_jour:12,minutes_par_jour:0}}}});
 assert.equal(format(null,null),null);
 assert.equal(format("",""),null);
 assert.equal(format(0,0),'0 h 0 min / jour');
 assert.equal(format(null,30),'0 h 30 min / jour');
});
test("R2d : retour, unité visible conservée puis effacée explicitement",()=>{
 const x=fixture();x.run("start('gpaq')");x.click('Commencer le questionnaire');x.click('Oui');
 x.input('d1',2);x.input('h1',1);x.input('m1',15);x.click('Continuer');x.click('Retour');
 assert.equal(x.el('d1').value,'2');assert.equal(x.el('h1').value,'1');assert.equal(x.el('m1').value,'15');
 assert.equal(x.el('c1').disabled,false);x.input('m1','');x.click('Continuer');
 assert.equal(x.state().gpaq.wi_m,undefined);
 assert.equal(x.state().gpaq.wi_h,'1');
});
test("R2c : bilan GPAQ affiche zéro MET explicitement",()=>{
 const x=gpaqFlow(0);x.run("final()");
 assert.equal(x.run("location.href"),"print.html");assert.equal(JSON.parse(x.storage.get("preconsultation_final")).resultats.met_minutes_semaine,0);
});

// R2d : contrôle de restauration au rendu, sans stockage ni mutation par la seule navigation.
for(const [i,p] of parts.entries())test('R2d : détail '+p.key+' retrouvé, utilisable et modifiable',()=>{
 const x=fixture();x.run("start('gpaq')");
 x.run('goToScreen('+JSON.stringify(p.q)+')');x.click('Oui');
 const n=i+1;
 assert.equal(x.el('c'+n).disabled,true);
 x.input('d'+n,2);x.input('h'+n,0);x.input('m'+n,30);x.click('Continuer');
 const before=plain(x.state().gpaq);x.click('Retour');
 assert.deepEqual(plain(x.state().gpaq),before);
 assert.equal(x.el('d'+n).value,'2');assert.equal(x.el('h'+n).value,'0');assert.equal(x.el('m'+n).value,'30');
 assert.equal(x.el('c'+n).disabled,false);
 x.click('Continuer');assert.deepEqual(plain(x.state().gpaq),before);x.click('Retour');
 x.input('m'+n,'');assert.equal(x.el('c'+n).disabled,true);
 x.input('m'+n,45);x.click('Continuer');assert.equal(x.state().gpaq[p.key+'_m'],'45');
 x.click('Retour');x.click('Retour');assert.match(x.app.innerHTML,/Réponse précédente : <strong>Oui/);
 x.click('Non');x.click('Retour');assert.match(x.app.innerHTML,/Réponse précédente : <strong>Non/);
 x.click('Oui');assert.equal(x.el('d'+n).value,'');assert.equal(x.el('m'+n).value,'');assert.equal(x.el('c'+n).disabled,true);
});
for(const [h,m,enabled,warn] of [['0','0',true,false],['','30',true,false],['19','',true,true],['','',false,false],['24','0',false,true]])test('R2d : sédentarité GPAQ '+h+':'+m,()=>{
 const x=gpaqFlow(0);x.click('Retour');x.input('h6',h);x.input('m6',m);
 x.click('Retour');x.click('Continuer');
 assert.equal(x.el('h6').value,h);assert.equal(x.el('m6').value,m);assert.equal(x.el('c6').disabled,!enabled);
 assert.equal(x.el('g6').style.display,warn?'block':'none');
 if(enabled){x.click('Terminer');assert.equal(x.state().gpaq.sed_h,h||undefined);assert.equal(x.state().gpaq.sed_m,m||undefined);}
});
test('R2d : Marshall choix précédents, zéro et changement',()=>{
 const x=fixture();x.run("start('marshall')");x.click('Jamais');x.click('Jamais');x.click('Retour');
 assert.match(x.app.innerHTML,/Réponse précédente : <strong>Jamais/);x.click('Retour');
 assert.match(x.app.innerHTML,/Réponse précédente : <strong>Jamais/);x.click('≥ 3 fois / semaine');
 assert.match(x.app.innerHTML,/Réponse précédente : <strong>Jamais/);x.click('1–2 fois / semaine');
 assert.equal(x.state().result.marshall_score,5);
});
for(const tool of ['marshall','gpaq'])test('R2d : '+tool+' EVA, raisons et contexte, aller-retour avant confirmation et export',()=>{
 const x=fixture();x.run("start('"+tool+"')");
 x.state().result.niveau='insuffisamment_actif';x.run('motivation()');x.click('Non');x.click('Non');x.click('Oui');
 assert.equal(x.el('eva_importance_range').value,'5');assert.equal(x.state().result.importance,undefined);
 x.input('eva_importance_range',0);x.click('Retour');assert.match(x.app.innerHTML,/Réponse précédente : <strong>Oui/);x.click('Oui');
 assert.equal(x.el('eva_importance_range').value,'0');assert.equal(x.el('eva_importance_value').textContent,'0');
 x.click('Continuer');const note='Texte "essai" <test>\nLigne 2';
 x.input('eva_importance_comment',note);x.click('Retour');x.input('eva_importance_range',3);x.click('Continuer');
 assert.equal(x.el('eva_importance_comment').value,note);x.click('Continuer');
 x.input('eva_confiance_range',2);x.click('Retour');x.click('Continuer');assert.equal(x.el('eva_confiance_range').value,'2');
 x.click('Continuer');x.input('eva_confiance_comment',note);x.click('Retour');x.click('Continuer');
 assert.equal(x.el('eva_confiance_comment').value,note);x.input('eva_confiance_comment','');x.click('Continuer');
 x.input('patient_engagement_difficulties',note);x.input('patient_engagement_helpers','Aide');x.click('Retour');x.click('Continuer');
 assert.equal(x.el('patient_engagement_difficulties').value,note);assert.equal(x.el('patient_engagement_helpers').value,'Aide');
 x.click('Terminer');x.click('Voir mon résumé');
 const j=plain(x.run('buildExportJSON()'));
 assert.equal(j.motivation.importance_eva_0_10,'3');assert.equal(j.motivation.confiance_eva_0_10,'2');
 assert.equal(j.motivation.importance_commentaire,note);assert.equal(j.motivation.confiance_commentaire,'');
 assert.equal(j.engagement.patient_difficulties,note);assert.equal(j.engagement.patient_helpers,'Aide');
});
test('R2d : texte activités et préférences restauré par propriété DOM, non injecté dans HTML',()=>{
 const x=fixture();x.run("start('marshall')");
 // Ces deux fonctions construisent des éléments DOM hors du périmètre du faux DOM.
 // Leur interaction complète est couverte par le banc navigateur R2d.
 x.run('renderPatientEngagementCompetition=()=>{};initPatientEngagementActivityAutocomplete=()=>{}');
 const note='Activité "test" <essai>';
 x.run('engagementActivities()');x.input('patient_activities_past',note);x.input('patient_activities_current','Marche');
 x.input('patient_activity_experience_comment',note);x.input('patient_current_activity_experience_comment','Expérience');
 x.click('Continuer');x.input('patient_preferred_activities',note);x.click('Retour');
 assert.equal(x.el('patient_activities_past').value,note);assert.equal(x.el('patient_activities_current').value,'Marche');
 assert.equal(x.el('patient_activity_experience_comment').value,note);assert.equal(x.el('patient_current_activity_experience_comment').value,'Expérience');
 assert.ok(!x.app.innerHTML.includes(note));x.click('Continuer');assert.equal(x.el('patient_preferred_activities').value,note);
 assert.ok(!x.app.innerHTML.includes(note));
});

// R2d-bis : reproduction de « Retour au questionnaire » de print.html, nouvel environnement JS
// et même sessionStorage (comme le nouvel onglet). Aucun objet state ne survit.
function finishForReload(x,variant=0){
 x.run('renderPatientEngagementCompetition=()=>{};initPatientEngagementActivityAutocomplete=()=>{}');
 x.click('Continuer');x.click('Continuer');x.click('Continuer');
 if(x.state().result.niveau==='insuffisamment_actif'){
  x.click(variant===1?'Oui':'Non');x.click(variant===2?'Oui':'Non');
  if(variant!==2)x.click(variant===3?'Non':'Oui');
 }else x.click(variant===1?'Non':'Oui');
 x.input('eva_importance_range',0);x.click('Continuer');x.input('eva_importance_comment','Importance "test"\nLigne 2');
 x.click('Continuer');x.input('eva_confiance_range',2);x.click('Continuer');x.input('eva_confiance_comment','Confiance test');
 x.click('Continuer');x.input('patient_engagement_difficulties','Difficulté');x.input('patient_engagement_helpers','Aide');
 x.click('Terminer');x.click('Voir mon résumé');
}
function refreshed(x,storage=x.storage){
 const fresh=fixture(patient,[...storage]);fresh.handlers.load();return fresh;
}
function assertRestored(x,fresh){
 const original=JSON.parse(x.storage.get('preconsultation_final'));
 assert.deepEqual(JSON.parse(fresh.storage.get('preconsultation_final')),original,'le chargement ne doit pas écraser le bilan');
 const rebuilt=plain(fresh.run('buildExportJSON()'));
 delete rebuilt.meta.date;delete original.meta.date;
 assert.deepEqual(rebuilt,original,'aller-retour JSON → état → JSON complet');
 assert.deepEqual(plain(fresh.state().navStack),plain(x.state().navStack),'même chemin conditionnel');
 assert.ok(fresh.state().progress.total>0);
 assert.equal(fresh.state().progress.current,fresh.state().progress.total);
 assert.equal(fresh.state().result.marshall_score??null,x.state().result.marshall_score??null);
 assert.deepEqual(payload(rebuilt),payload(original));
}
for(let mask=0;mask<32;mask++)test('R2d-bis : bilan imprimé GPAQ → retour '+mask.toString(2).padStart(5,'0'),()=>{
 const x=gpaqFlow(mask);x.state().result.pas_mois='6500';
 finishForReload(x,mask%4);
 const fresh=refreshed(x);
 assertRestored(x,fresh);
 // Sans nav_stack : le chemin doit rester éditable, sans réinventer de réponse.
 const only=new Map([['preconsultation_final',x.storage.get('preconsultation_final')]]);
 assertRestored(x,refreshed(x,only));
});
for(let a=0;a<3;a++)for(let b=0;b<4;b++)test('R2d-bis : bilan imprimé Marshall → retour '+a+'/'+b,()=>{
 const x=marshallFlow(fixture,a,b);
 if(a===0){x.state().marshall.sed_h='0';x.state().marshall.sed_m='0';}
 if(a===1){x.state().marshall.sed_m='30';}
 finishForReload(x,b);
 assertRestored(x,refreshed(x));
});
test('R2d-bis : récupération d’un bilan ne crée pas de réponse manquante',()=>{
 const x=gpaqFlow(0);finishForReload(x);
 const j=JSON.parse(x.storage.get('preconsultation_final'));
 j.questionnaires.gpaq.travail.intense.oui_non=null;
 j.questionnaires.gpaq.sedentarite.heures_par_jour=null;
 j.questionnaires.gpaq.sedentarite.minutes_par_jour=null;
 j.motivation.importance_commentaire=null;
 const storage=new Map([['preconsultation_final',JSON.stringify(j)],['nav_stack','["MAR-Q1","MAR-Q2"]']]);
 const y=refreshed(x,storage);
 assert.equal(y.state().gpaq.wi??null,null);assert.equal(y.state().gpaq.sed_h??null,null);
 assert.equal(y.state().result.importance_comment??null,null);assert.equal(y.state().navStack[0],'GPAQ-INTRO');
 assert.deepEqual(JSON.parse(y.storage.get('preconsultation_final')),j);
});
test('R2d-bis : retour réel rechargé puis modification du temps assis et des EVA',()=>{
 const x=gpaqFlow(18);finishForReload(x,0);
 const y=fixture(patient,[...x.storage],'','#retour');y.run('renderPatientEngagementCompetition=()=>{};initPatientEngagementActivityAutocomplete=()=>{}');y.handlers.load();
 for(let i=0;i<30 && y.state().navStack.at(-1)!=='GPAQ-Q16';i++)y.click('Retour');
 at(y,'GPAQ-Q16');assert.equal(y.el('h6').value,'7');assert.equal(y.el('m6').value,'30');
 assert.equal(y.el('c6').disabled,false);y.input('m6',45);y.click('Terminer');
 y.click('Continuer');y.click('Continuer');y.click('Continuer');
 // reprendre les choix précédents selon la branche réelle.
 if(y.state().result.niveau==='insuffisamment_actif'){y.click('Non');y.click('Non');y.click('Oui');}
 else y.click('Oui');
 assert.equal(y.el('eva_importance_range').value,'0');y.input('eva_importance_range',3);y.click('Continuer');
 assert.equal(y.el('eva_importance_comment').value,'Importance "test"\nLigne 2');y.click('Continuer');
 assert.equal(y.el('eva_confiance_range').value,'2');y.click('Continuer');
 assert.equal(y.el('eva_confiance_comment').value,'Confiance test');y.click('Continuer');
 y.click('Terminer');y.click('Voir mon résumé');
 const j=JSON.parse(y.storage.get('preconsultation_final'));
 assert.equal(j.questionnaires.gpaq.sedentarite.minutes_par_jour,'45');assert.equal(j.motivation.importance_eva_0_10,'3');
 assert.equal(j.motivation.confiance_commentaire,'Confiance test');assert.equal(j.resultats.met_minutes_semaine,x.state().result.met);
});

test('R5 : champs patient uniques et minutes anciennes conservées',()=>{
 const x=fixture();x.run("start('gpaq')");x.click('Commencer le questionnaire');x.click('Oui');
 for(const [id,kind] of [['d1','days'],['h1','hours'],['m1','minutes']]){
  assert.match(x.el(id).tag,new RegExp('data-pap-gpaq-kind="'+kind+'"'));
  assert.equal(x.el(id+'Menu'),null);
 }
 x.input('d1',7);x.input('m1',17);x.click('Continuer');x.click('Retour');assert.equal(x.el('m1').value,'17');
});
test('R4bis : ancienne durée numérique avec zéros initiaux restaurée dans les menus sans perdre les minutes',()=>{
 const x=fixture();x.run("start('gpaq')");Object.assign(x.state().gpaq,{wi:1,wi_d:'03',wi_h:'01',wi_m:'007',sed_h:'00',sed_m:'00'});
 x.run('gpaqQ2()');assert.equal(x.el('d1').value,'3');assert.equal(x.el('h1').value,'1');assert.equal(x.el('m1').value,'7');assert.equal(x.el('c1').disabled,false);
 x.run('gpaqQ16()');assert.equal(x.el('h6').value,'0');assert.equal(x.el('m6').value,'0');assert.equal(x.el('c6').disabled,false);
});

test('R4ter : patient, auto après choix confirmé, heures 0, retour et corrections multiples',()=>{
 const x=fixture();x.run("start('gpaq')");x.click('Commencer le questionnaire');x.click('Oui');
 assert.equal(x.el('h1').value,'0');assert.equal(x.el('m1').value,'');
 x.select('d1',3);x.select('m1',5);at(x,'GPAQ-Q2');assert.equal(x.el('c1').disabled,true);
 x.select('m1',30);at(x,'GPAQ-Q4');assert.equal(x.state().gpaq.wi_h,'0');
 x.click('Retour');x.select('d1',4);x.select('h1',1);x.select('m1',15);at(x,'GPAQ-Q2');x.click('Continuer');
 x.click('Oui');x.select('d2',5);x.select('h2',1);at(x,'GPAQ-Q5');x.select('m2',0);at(x,'GPAQ-INTRO-TRANSPORT');
 x.click('Continuer');x.click('Non');x.click('Non');x.click('Non');x.click('Continuer');
 x.select('h6',7);at(x,'GPAQ-Q16');x.select('m6',30);at(x,'GPAQ-STEPS');assert.equal(x.state().result.met,3600);
});
test('R4ter : patient, durée inhabituelle exige action explicite et garde conservée',()=>{
 const x=fixture();x.run("start('gpaq')");x.click('Commencer le questionnaire');x.click('Oui');
 x.select('d1',1);x.select('h1',19);x.select('m1',0);at(x,'GPAQ-Q2');assert.equal(x.el('g1').style.display,'block');x.click('Continuer');at(x,'GPAQ-Q4');
 x.click('Non');x.click('Continuer');x.click('Non');x.click('Non');x.click('Non');x.click('Continuer');
 x.select('h6',19);x.select('m6',0);at(x,'GPAQ-Q16');assert.equal(x.el('g6').style.display,'block');x.click('Terminer');at(x,'GPAQ-STEPS');
});
for(let mask=0;mask<32;mask++)test('R4ter : parcours auto patient '+mask.toString(2).padStart(5,'0'),()=>{
 const x=fixture();x.run("start('gpaq')");x.click('Commencer le questionnaire');let met=0;
 parts.forEach((p,i)=>{
  if(i===2){at(x,'GPAQ-INTRO-TRANSPORT');x.click('Continuer');}
  at(x,p.q);const yes=Boolean(mask&(1<<i));x.click(yes?'Oui':'Non');
  if(yes){const n=i+1;x.select('d'+n,p.d);assert.equal(x.el('h'+n).value,'0');x.select('m'+n,p.m);met+=p.d*p.m*p.w;}
 });
 at(x,'GPAQ-INTRO-SED');x.click('Continuer');x.select('h6',7);x.select('m6',30);
 at(x,'GPAQ-STEPS');assert.equal(x.state().result.met,met);assert.equal(x.run('buildExportJSON().resultats.met_minutes_semaine'),met);
});

test('R4quater : GPAQ patient saisie libre, Enter, réponses restaurées et libellé',()=>{
 const x=fixture();x.run("start('gpaq')");x.click('Commencer le questionnaire');x.click('Oui');
 assert.match(x.app.innerHTML,/Habituellement, combien de jours par semaine effectuez-vous ces activités physiques de forte intensité/);
 x.input('d1',3);for(const bad of ['1e1','1.5','60','-1',' ']){x.input('m1',bad);assert.equal(x.el('c1').disabled,true);}
 x.input('m1',17);at(x,'GPAQ-Q2');x.enter('m1');at(x,'GPAQ-Q4');
 x.click('Retour');assert.equal(x.el('m1').value,'17');x.click('Retour');
 assert.match(x.app.innerHTML,/aria-pressed="true"[^>]*>Oui/);x.click('Oui');x.click('Continuer');x.click('Non');
 x.click('Retour');assert.match(x.app.innerHTML,/aria-pressed="true"[^>]*>Non/);
});
test('R4quater : reset patient confirmé seulement',()=>{
 const x=fixture();x.storage.set('preconsultation_final','{}');x.storage.set('nav_stack','[]');
 assert.equal(resetFromPrint(x,false,false),undefined);assert.equal(x.storage.has('preconsultation_final'),true);assert.equal(x.storage.has('nav_stack'),true);
 assert.equal(resetFromPrint(x,false,true),'index.html');assert.equal(x.storage.has('preconsultation_final'),false);assert.equal(x.storage.has('nav_stack'),false);
});

for(const tool of ['marshall','gpaq'])for(const [fn,key,active] of [
 ['motivation','actif_depuis',true],['motivation','augmentation_deja_engagee',false],
 ['motivation30Days','ap_envisagee',false],['motivation2','ap_6_mois',false]
])for(const answer of ['oui','non'])test('R6 patient '+tool+' '+key+' : réponse précédente '+answer+' et Retour',()=>{
 const x=fixture();x.run("start('"+tool+"')");
 Object.assign(x.state().result,{niveau:active?(tool==='gpaq'?'moyennement_actif':'suffisamment_actif'):'insuffisamment_actif',[key]:answer});
 x.run(fn+'()');
 const buttons=[...x.app.innerHTML.matchAll(/<button\b([^>]*)>(Oui|Non)<\/button>/g)];
 assert.equal(buttons.length,2);
 for(const [,attrs,label] of buttons){assert.match(attrs,/pap-gpaq-yesno/);assert.match(attrs,new RegExp('aria-pressed="'+(label.toLowerCase()===answer)+'"'));}
 assert.match(x.app.innerHTML,/<button class="btn secondary" onclick="back\(\)">Retour<\/button>/);
});

// P22 R3 : le même moteur de questionnaire, parcours court sur URL explicite.
function shortDoctorFixture(){
 const x=doctorFixture(),doc=x.ctx.document,originalQuery=doc.querySelector;
 doc.querySelector=q=>{
  if(q.endsWith(':checked'))return doc.querySelectorAll(q.slice(0,-8)).find(e=>e.checked)||null;
  return originalQuery(q);
 };
 vm.runInContext(between(medical,'function appliquerMotivation(','function updateNiveauButtons('),x.ctx);
 return x;
}
function resetFromPrint(x,short,confirm){
 const c=vm.createContext({patientShortPrint:short,patientPrintKey:short?'preconsultation_final_simplifie':'preconsultation_final',window:{confirm:()=>confirm},sessionStorage:{removeItem:k=>x.storage.delete(k)},location:{replace(v){this.href=v}}});
 vm.runInContext(between(print,'function restart()','function patientReviewHref(id)')+'\nrestart()',c);
 return c.location.href;
}
function shortFixture(initialStorage=[]){return fixture(patient,initialStorage,'?parcours=simplifie');}
function shortMarshall(active,answers){
 const x=shortFixture();x.handlers.load();assert.match(x.app.innerHTML,/Évaluation simplifiée/);
 x.click('Questionnaire court (Marshall)');x.click(active?'≥ 3 fois / semaine':'Jamais');x.click('Jamais');
 at(x,'MAR-STAGE1');
 for(const a of answers)x.click(a);
 at(x,'MAR-SUMMARY');
 assert.doesNotMatch(x.app.innerHTML,/Importance de l'activité physique|Confiance pour augmenter/);
 assert.ok(!x.state().navStack.some(id=>/STEPS|ACTIVITIES|PREFERENCES|EVA|ENGAGEMENT/.test(id)));
 return x;
}
for(const [active,answers,stage] of [
 [true,['Oui'],'consolidation'],[true,['Non'],'action'],
 [false,['Oui'],'préparation'],[false,['Non','Oui'],'préparation'],
 [false,['Non','Non','Oui'],'intention'],[false,['Non','Non','Non'],'indétermination']
])test('P22 R3 simplifié Marshall : '+stage+' '+answers.join('/'),()=>{
 const x=shortMarshall(active,answers),j=plain(x.run('buildExportJSON()')),q=payload(j);
 assert.equal(j.motivation.stade,stage);assert.equal(j.motivation.importance_eva_0_10,null);assert.equal(j.motivation.confiance_eva_0_10,null);
 assert.equal(j.resultats.pas_moyens_jour_1_mois,null);assert.equal(q.sd,null);assert.equal(q.i,null);assert.equal(q.c,null);
 const d=shortDoctorFixture();d.ctx.initImportExport();d.node("importJSONFile").events.change({target:{files:[{text:JSON.stringify(j)}]}});d.flush();
 assert.equal(d.selector('input[name="questionnaire"][value="Marshall"]').checked,true);
 assert.equal(d.selector('input[name="niveau_actuel"][value="'+(active?'actif':'inactif')+'"]').checked,true);
 const qr=shortDoctorFixture();qr.ctx.LZString.decompressFromBase64=()=>JSON.stringify(q);qr.ctx.importPatientJSON('QR-simulé');qr.flush();
 assert.equal(qr.selector('input[name="niveau_actuel"][value="'+(active?'actif':'inactif')+'"]').checked,true);
 if(active)assert.equal(qr.selector('input[name="actif_depuis"][value="'+(answers[0]==='Oui'?'plus_6_mois':'moins_6_mois')+'"]').checked,true);
 else assert.equal(qr.selector('input[name="augmentation_deja_engagee"][value="'+answers[0].toLowerCase()+'"]').checked,true);
});
test('P22 R3 GPAQ simplifié : temps assis, calcul, motivation et transfert historique',()=>{
 const x=shortFixture();x.run("start('gpaq')");x.click('Commencer le questionnaire');
 x.click('Non');x.click('Non');x.click('Continuer');x.click('Non');x.click('Non');x.click('Oui');
 x.input('d5',5);x.input('m5',30);x.click('Continuer');x.click('Continuer');x.input('h6',12);x.input('m6',35);x.click('Terminer');
 at(x,'GPAQ-STAGE1');x.click('Oui');at(x,'GPAQ-SUMMARY');
 const j=plain(x.run('buildExportJSON()')),q=payload(j);
 assert.equal(j.resultats.met_minutes_semaine,600);assert.equal(j.motivation.stade,'consolidation');assert.equal(q.sd,'12:35');
 assert.equal(q.i,null);assert.equal(q.c,null);
 const d=shortDoctorFixture();d.ctx.LZString.decompressFromBase64=()=>JSON.stringify(q);d.ctx.importPatientJSON('QR-simulé');d.flush();
 assert.equal(d.selector('input[name="questionnaire"][value="GPAQ"]').checked,true);
 assert.equal(d.selector('input[name="niveau_actuel"][value="moyennement_actif"]').checked,true);
 assert.equal(d.selector('input[name="actif_depuis"][value="plus_6_mois"]').checked,true);
});
test('P22 R3 parcours court : reprise du bilan, retour et branche modifiée, reset isolé du complet',()=>{
 const full=fixture();full.run("start('marshall')");full.click('Jamais');full.click('Jamais');full.run('freezeExportJSON()');
 const x=shortMarshall(false,['Non','Non','Oui']);
 const store=[...full.storage,...x.storage];
 const y=fixture(patient,store,'?parcours=simplifie','#retour');y.handlers.load();at(y,'MAR-STAGE2');y.click('Retour');at(y,'MAR-STAGE1B');y.click('Retour');at(y,'MAR-STAGE1');y.click('Oui');
 at(y,'MAR-SUMMARY');assert.equal(y.state().result.stade,'préparation');
 assert.equal(y.state().result.ap_envisagee,undefined);assert.equal(y.state().result.ap_6_mois,undefined);
 const z=fixture(patient,[...y.storage],'?parcours=simplifie','#retour');z.handlers.load();at(z,'MAR-STAGE1');
 assert.equal(resetFromPrint(z,true,false),undefined);assert.ok(z.storage.has('preconsultation_final_simplifie'));
 assert.equal(resetFromPrint(z,true,true),'index.html?parcours=simplifie');assert.ok(!z.storage.has('preconsultation_final_simplifie'));assert.ok(z.storage.has('preconsultation_final'));
 assert.equal(z.storage.get('preconsultation_final'),full.storage.get('preconsultation_final'));
});

function review(x,target,short=false){
 const y=fixture(patient,[...x.storage],short?'?parcours=simplifie':'','#revoir='+target);
 y.run('renderPatientEngagementCompetition=()=>{};initPatientEngagementActivityAutocomplete=()=>{}');
 y.handlers.load();at(y,target);assert.match(y.app.innerHTML,/Retour au bilan/);return y;
}
test('P22 R4 Marshall : zéro sélectionné, aller-retour sans modifier le bilan',()=>{
 const x=shortMarshall(false,['Non','Non','Oui']);
 for(const id of ['MAR-Q1','MAR-Q2']){
  const y=review(x,id,true);
  assert.match(y.app.innerHTML,/aria-pressed="true"[^>]*>Jamais/);
  assert.equal((y.app.innerHTML.match(/aria-pressed="true"/g)||[]).length,1);
  y.click('Retour au bilan');assert.equal(y.run('location.href'),'print.html?parcours=simplifie');
  assert.equal(y.storage.get('preconsultation_final_simplifie'),x.storage.get('preconsultation_final_simplifie'));
 }
});
test('P22 R4 Marshall : changement inactif → actif, seule nouvelle question requise',()=>{
 const x=shortMarshall(false,['Non','Non','Oui']),y=review(x,'MAR-Q1',true);
 y.click('≥ 3 fois / semaine');at(y,'MAR-STAGE1');
 assert.match(y.app.innerHTML,/depuis plus de 6 mois/);
 assert.equal(y.storage.get('preconsultation_final_simplifie'),x.storage.get('preconsultation_final_simplifie'));
 y.click('Oui');assert.equal(y.run('location.href'),'print.html?parcours=simplifie');
 const j=JSON.parse(y.storage.get('preconsultation_final_simplifie'));
 assert.equal(j.questionnaires.marshall.q2,0);assert.equal(j.motivation.stade,'consolidation');assert.equal(j.motivation.augmentation_deja_engagee,null);
 assert.equal(payload(j).q,'Marshall');
});
test('P22 R4 Marshall : actif → inactif en complet, préserve EVA et commentaires',()=>{
 const x=marshallFlow(fixture,2,0);finishForReload(x);
 const y=review(x,'MAR-Q1');y.click('Jamais');at(y,'MAR-STAGE1');
 y.click('Non');at(y,'MAR-STAGE1B');y.click('Non');at(y,'MAR-STAGE2');y.click('Oui');
 const j=JSON.parse(y.storage.get('preconsultation_final')),old=JSON.parse(x.storage.get('preconsultation_final'));
 assert.equal(y.run('location.href'),'print.html');assert.equal(j.motivation.stade,'intention');
 assert.equal(j.motivation.importance_eva_0_10,old.motivation.importance_eva_0_10);
 assert.equal(j.motivation.confiance_commentaire,old.motivation.confiance_commentaire);
 assert.deepEqual(j.engagement,old.engagement);
});
test('P22 R4 GPAQ : Non → Oui, durée obligatoire, niveau puis motivation revalidés',()=>{
 const x=gpaqFlow(0);finishForReload(x);const y=review(x,'GPAQ-Q1');
 y.click('Oui');at(y,'GPAQ-Q2');y.click('Retour au bilan');at(y,'GPAQ-Q2');
 y.input('d1',3);y.input('m1','1e1');y.click('Retour au bilan');at(y,'GPAQ-Q2');
 assert.equal(y.storage.get('preconsultation_final'),x.storage.get('preconsultation_final'));
 y.input('m1',30);y.click('Continuer');at(y,'GPAQ-STAGE1');y.click('Non');
 const j=JSON.parse(y.storage.get('preconsultation_final')),old=JSON.parse(x.storage.get('preconsultation_final'));
 assert.equal(j.resultats.met_minutes_semaine,720);assert.equal(j.motivation.stade,'action');
 assert.deepEqual(j.questionnaires.gpaq.sedentarite,old.questionnaires.gpaq.sedentarite);
 assert.equal(j.questionnaires.gpaq.travail.moderee.oui_non,0);assert.equal(payload(j).m,720);
});
test('P22 R4 GPAQ : correction durée sans reposer motivation, temps assis zéro',()=>{
 const x=gpaqFlow(31);finishForReload(x);const y=review(x,'GPAQ-Q2');
 y.input('m1',35);y.click('Retour au bilan');assert.equal(y.run('location.href'),'print.html');
 const j=JSON.parse(y.storage.get('preconsultation_final'));assert.equal(j.questionnaires.gpaq.travail.intense.minutes_par_jour,'35');
 assert.equal(j.motivation.stade,JSON.parse(x.storage.get('preconsultation_final')).motivation.stade);
 const z=review(y,'GPAQ-Q16');z.input('h6',0);z.input('m6',0);z.click('Retour au bilan');
 assert.equal(payload(JSON.parse(z.storage.get('preconsultation_final'))).sd,'0:0');
});
test('P22 R4 tous écrans complets accessibles depuis le bilan, retour sans ressaisie',()=>{
 const x=gpaqFlow(31);finishForReload(x);
 for(const id of x.state().navStack.filter(id=>!id.endsWith('-SUMMARY'))){
  const y=review(x,id);y.click('Retour au bilan');assert.equal(y.run('location.href'),'print.html',id);
  assert.equal(y.storage.get('preconsultation_final'),x.storage.get('preconsultation_final'),id);
 }
});
test('P22 R4 lien hors parcours simplifié ignoré, bilan intact',()=>{
 const x=shortMarshall(true,['Oui']);
 const y=fixture(patient,[...x.storage],'?parcours=simplifie','#revoir=MAR-EVA-IMP');
 y.handlers.load();at(y,'MAR-SUMMARY');assert.equal(y.storage.get('preconsultation_final_simplifie'),x.storage.get('preconsultation_final_simplifie'));
});
test('P22 R4 bilan détaillé : cibles cliquables selon Oui/Non, deux parcours et aucun résultat dans URL',()=>{
 const make=(dataset={})=>({dataset,children:[],classList:{add(){}},get firstChild(){return this.children[0]??null},appendChild(n){if(n.parent)n.parent.children.splice(n.parent.children.indexOf(n),1);this.children.push(n);n.parent=this;return n},append(n){this.appendChild(n)},prepend(n){this.children.unshift(n)},insertBefore(n){this.children.push(n)},addEventListener(k,f){this[k]=f}});
 const rows=parts.map(p=>Object.assign(make({reviewDomain:p.key}),{cells:[make(),make(),make()]}));
 const labels=['AP','STEPS','SED','STAGE1','EVA-IMP','EVA-CONF'].map(key=>make({review:key}));
 const content=make(),mar=make();
 content.querySelectorAll=s=>s==='[data-review]'?labels:rows;content.querySelector=()=>null;
 const document={createElement:()=>make(),getElementById:id=>id==='content'?content:mar};
 const x=gpaqFlow(1);finishForReload(x);
 const j=JSON.parse(x.storage.get('preconsultation_final'));
 for(const short of [false,true]){
  const context={document,patientShortPrint:short,location:{replace(v){this.href=v}}};
  vm.runInNewContext(between(print,'function patientReviewHref(id)','function safePrint()')+between(print,'function bindPatientReviewLinks(data)','bindPatientReviewLinks(data);'),context);
  context.patientSedDurationText=()=>null;context.bindPatientReviewLinks(j);
  const url=short?'index.html?parcours=simplifie#revoir=':'index.html#revoir=';
  assert.equal(rows[0].cells[0].firstChild.href,url+'GPAQ-Q1');
  assert.equal(rows[0].cells[1].firstChild.href,url+'GPAQ-Q2');
  assert.equal(rows[1].cells[1].firstChild.href,url+'GPAQ-Q4');
  assert.equal(labels[2].firstChild.href,url+'GPAQ-Q16');
  rows[0].cells[1].firstChild.click({preventDefault(){}});
  assert.equal(context.location.href,url+'GPAQ-Q2');
 }
});
test('P22 R4 GPAQ : Oui → Non efface la durée, sans toucher les autres domaines',()=>{
 const x=gpaqFlow(31);finishForReload(x);const y=review(x,'GPAQ-Q1');
 y.click('Non');assert.equal(y.run('location.href'),'print.html');
 const j=JSON.parse(y.storage.get('preconsultation_final')),old=JSON.parse(x.storage.get('preconsultation_final'));
 assert.equal(j.questionnaires.gpaq.travail.intense.oui_non,0);assert.equal(j.questionnaires.gpaq.travail.intense.jours_par_semaine,null);
 assert.equal(j.resultats.met_minutes_semaine,old.resultats.met_minutes_semaine-480);
 assert.deepEqual(j.questionnaires.gpaq.loisirs,old.questionnaires.gpaq.loisirs);
});
test('P22 R4 parcours complet : modifier EVA ou motif directement, sans perdre les autres valeurs',()=>{
 const x=marshallFlow(fixture,2,0);finishForReload(x);
 const y=review(x,'MAR-EVA-IMP');y.input('eva_importance_range',7);y.click('Continuer');
 assert.equal(y.run('location.href'),'print.html');
 const z=review(y,'MAR-EVA-CONF-REASONS');z.input('eva_confiance_comment','Nouvelle raison');z.click('Retour au bilan');
 const j=JSON.parse(z.storage.get('preconsultation_final')),old=JSON.parse(x.storage.get('preconsultation_final'));
 assert.equal(j.motivation.importance_eva_0_10,'7');assert.equal(j.motivation.confiance_commentaire,'Nouvelle raison');
 assert.equal(j.motivation.importance_commentaire,old.motivation.importance_commentaire);
 assert.deepEqual(j.questionnaires,old.questionnaires);assert.deepEqual(j.engagement,old.engagement);
});

// P22 R4bis — le bilan détaillé est la seule destination finale, dans les deux parcours.
function shortGpaqR4bis(){
 const x=shortFixture();x.run("start('gpaq')");x.click('Commencer le questionnaire');
 x.click('Non');x.click('Non');x.click('Continuer');x.click('Non');x.click('Non');x.click('Non');
 x.click('Continuer');x.input('h6',10);x.input('m6',0);x.click('Terminer');
 x.click('Non');x.click('Non');x.click('Oui');return x;
}
function completeR4bis(tool,short){
 if(short)return tool==='Marshall'?shortMarshall(false,['Non','Non','Oui']):shortGpaqR4bis();
 const x=tool==='Marshall'?marshallFlow(fixture,2,0):gpaqFlow(31);finishForReload(x);return x;
}
for(const short of [false,true])for(const tool of ['Marshall','GPAQ']){
 test('P22 R4bis '+tool+' '+(short?'simplifié':'complet')+' : bilan unique, retour depuis toutes les étapes, rechargement',()=>{
  const x=completeR4bis(tool,short);
  const search=short?'?parcours=simplifie':'',url='print.html'+search,key='preconsultation_final'+(short?'_simplifie':'');
  assert.equal(x.run('location.href'),url);
  const snapshot=x.storage.get(key);assert.ok(snapshot);
  const fresh=fixture(patient,[...x.storage],search);fresh.handlers.load();assert.equal(fresh.run('location.href'),url);
  assert.equal(fresh.storage.get(key),snapshot);
  const route=plain(x.state().navStack).filter(id=>!id.endsWith('-SUMMARY')&&!id.endsWith('-THANKS'));
  for(let n=0;n<route.length;n++){
   const y=fixture(patient,[...x.storage],search,'#retour');
   y.run('renderPatientEngagementCompetition=()=>{};initPatientEngagementActivityAutocomplete=()=>{}');
   y.handlers.load();
   for(let i=0;i<n;i++)y.click('Retour');
   at(y,route.at(-1-n));
   y.click('Retour au bilan');
   assert.equal(y.run('location.href'),url,route.at(-1-n));
   assert.equal(y.storage.get(key),snapshot);
  }
 });
}
test('P22 R4bis reset du complet : annulation intacte, confirmation préserve le simplifié',()=>{
 const full=completeR4bis('GPAQ',false),short=completeR4bis('Marshall',true);
 const x=fixture(patient,[...full.storage,...short.storage]);
 const snapshot=[...x.storage];
 assert.equal(resetFromPrint(x,false,false),undefined);assert.deepEqual([...x.storage],snapshot);
 assert.equal(resetFromPrint(x,false,true),'index.html');
 assert.ok(!x.storage.has('preconsultation_final'));assert.ok(!x.storage.has('nav_stack'));
 assert.equal(x.storage.get('preconsultation_final_simplifie'),short.storage.get('preconsultation_final_simplifie'));
 assert.equal(x.storage.get('nav_stack_simplifie'),short.storage.get('nav_stack_simplifie'));
});
