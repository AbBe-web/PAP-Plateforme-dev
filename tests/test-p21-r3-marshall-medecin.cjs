'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const read=f=>fs.readFileSync(path.resolve(__dirname,'..',f),'utf8').replace(/\r\n/g,'\n');
const html=read('medecin/generateur-crc/index.html'),patient=read('patient/auto-evaluation/index.html');
const ui=html.match(/<script id="papP21QuestionnaireUI">([\s\S]*?)<\/script>/)[1];
const modal=html.match(/<dialog id="papP21QuestionnaireDialog"[\s\S]*?<\/dialog>/)[0];
function between(a,b){const i=html.indexOf(a),j=html.indexOf(b,i);assert.ok(i>=0&&j>i,a);return html.slice(i,j)}
const plain=x=>JSON.parse(JSON.stringify(x));
function fixture(){
 const classes=()=>{const set=new Set();return {add:k=>set.add(k),remove:k=>set.delete(k),contains:k=>set.has(k),toggle:(k,on)=>on?set.add(k):set.delete(k)}};
 const nodes=new Map(),radios={},events=[],load=[],domListeners={};
 const node=(value='')=>{const listeners={},attrs={};const label={style:{setProperty(k,v){this[k]=v}}};
  return {value,hidden:false,textContent:'',disabled:false,style:{},classList:classes(),dataset:{},open:false,checked:false,
   closest:()=>label,getClientRects:()=>[{}],focus(){this.focused=true},setAttribute:(k,v)=>attrs[k]=v,getAttribute:k=>attrs[k],
   addEventListener(k,f){(listeners[k]??=[]).push(f)},fire(k,event){for(const f of listeners[k]||[])f.call(this,event)},
   dispatchEvent(e){this.fire(e.type,e);events.push(e);for(const cb of domListeners[e.type]||[])cb({target:this});},click(){if(!this.disabled)this.fire('click')},
   showModal(){this.open=true},close(){this.open=false;this.fire('close')},
  };};
 for(const [name,values] of Object.entries({questionnaire:['GPAQ','Marshall'],niveau_actuel:['tres_actif','actif','moyennement_actif','inactif'],actif_depuis:['plus_6_mois','moins_6_mois'],augmentation_deja_engagee:['oui','non'],ap_envisagee:['oui','non'],ap_6_mois:['oui','non'],sedentaire:['sedentaire','non_sedentaire','non_recherche']})){
  radios[name]=values.map(value=>{const n=node(value);n.name=name;let checked=false;
   Object.defineProperty(n,'checked',{get:()=>checked,set:v=>{checked=Boolean(v);if(v)for(const r of radios[name]||[])if(r!==n)r.checked=false}});
   return n;});
 }
 const id=k=>{if(!nodes.has(k))nodes.set(k,node());return nodes.get(k)};
 const choices=[...modal.matchAll(/data-pap-p21-question="([^"]+)" data-pap-p21-value="([^"]+)"/g)].map(m=>{const n=node();n.dataset={papP21Question:m[1],papP21Value:m[2]};return n});
 id('papP21QuestionnaireDialog').querySelectorAll=()=>choices;
 id('papP21Open').textContent=html.match(/<button[^>]*id="papP21Open"[^>]*>([^<]+)<\/button>/)[1];
 const sedInput=node();
 const getRadio=(name,value)=>radios[name].find(r=>r.value===value);
 const document={getElementById:id,querySelector(q){const name=q.match(/name="([^"]+)"/)?.[1];if(!name)return null;
  if(name==="heures_assises")return sedInput;
  if(!radios[name])return null;const value=q.match(/value="([^"]+)"/)?.[1];
  return q.includes(':checked')?radios[name].find(r=>r.checked):value?getRadio(name,value):null;},
  querySelectorAll:q=>radios[q.match(/name="([^"]+)"/)?.[1]]||[],addEventListener(k,fn){if(k==='DOMContentLoaded')load.push(fn);else (domListeners[k]??=[]).push(fn)}};
 const ctx=vm.createContext({document,isImporting:false,isProgrammaticUpdate:false,CustomEvent:class{constructor(type,opts){this.type=type;Object.assign(this,opts)}},Event:class{constructor(type,opts){this.type=type;Object.assign(this,opts)}},console,queueMicrotask,papSedAssisesInit(){},papSedAssisesSync(){}});
 ctx.window=ctx;ctx.confirm=()=>true;ctx.PAPGpaqNumericMenu={install:()=>({close(){},sync(){}})};
 vm.runInContext(read('core/activity-assessment/questionnaire-rules.js'),ctx);
 vm.runInContext(read('core/engagement/engagement-rules.js'),ctx);
 vm.runInContext(between('function updateNiveauButtons(mode)','// AGE + ATCD FAMILIAL'),ctx);
 vm.runInContext(between('function papSedAssisesStatut(heures)','function importPatientJSON'),ctx);
 vm.runInContext(between('function papSedAssisesValeur(raw)','function papSedAssisesSync'),ctx);
 vm.runInContext(between('function papSedAssisesSet(raw)','function papSedAssisesInit'),ctx);
 vm.runInContext(between('function initActivitePhysique()','// 5-RENFO-02c2'),ctx);
 vm.runInContext(between('function getStadeMotivation()','function getStadeMotivationPatient'),ctx);
 vm.runInContext(between('function buildEvaluationAP(model)','function buildMotivation(model'),ctx);
 vm.runInContext(html.match(/<script id="papP21StageView">([\s\S]*?)<\/script>/)[1],ctx);
 vm.runInContext(ui,ctx);ctx.initActivitePhysique();load.forEach(f=>f());
 const checked=name=>radios[name].find(r=>r.checked)?.value??null;
 const select=(name,value,fire=true)=>{const r=getRadio(name,value);r.checked=true;if(fire)r.dispatchEvent({type:'change'});};
 const click=(q,v)=>choices.find(b=>b.dataset.papP21Question===q&&Number(b.dataset.papP21Value)===v).click();
 const snapshot=()=>Object.fromEntries(Object.keys(radios).map(name=>[name,checked(name)]));
 return {ctx,id,radios,events,checked,select,click,snapshot,sedInput};
}
test('R3 : emplacement unique, modal hors formulaire, moteur commun et textes historiques',()=>{
 assert.equal((html.match(/id="papP21Open"/g)||[]).length,1);
 assert.ok(html.indexOf('4/ Évaluation de l’activité physique')<html.indexOf('id="papP21Open"'));
 assert.ok(html.indexOf('</form>')<html.indexOf('<dialog id="papP21QuestionnaireDialog"'));
 assert.doesNotMatch(modal.split('<div id="papP21GpaqPanel"')[0],/<input|<textarea|<select/);
 assert.doesNotMatch(modal,/<(?:input|textarea|select)[^>]*\bname=/);
 for(const l of [...modal.matchAll(/<legend>(.*?)<\/legend>/g)].map(m=>m[1]))assert.ok(patient.includes(l));
 assert.equal((html.match(/core\/activity-assessment\/questionnaire-rules\.js/g)||[]).length,1);
 assert.match(ui,/PAPActivityQuestionnaires\.calculateMarshall/);
 assert.doesNotMatch(ui,/importPatientJSON\(|resetBlocAutoEvaluationPatient\(|sessionStorage|localStorage|fetch\(/);
});
for(const q1 of [0,2,4])for(const q2 of [0,1,2,4])test('R3 : Marshall '+q1+'+'+q2+', résultat et provenance seulement sur retenue',()=>{
 const x=fixture();x.select('sedentaire','sedentaire');const before=x.snapshot();const count=x.events.length;
 x.id('papP21Open').click();assert.equal(x.id('papP21Apply').disabled,true);
 x.click('q1',q1);assert.equal(x.id('papP21Apply').disabled,true);x.id('papP21Apply').click();
 assert.deepEqual(x.snapshot(),before);assert.equal(x.events.length,count);
 x.click('q2',q2);assert.equal(x.id('papP21Apply').disabled,false);
 assert.match(x.id('papP21Preview').textContent,new RegExp((q1+q2)+'/8'));
 assert.deepEqual(x.snapshot(),before);assert.equal(x.events.length,count);
 x.id('papP21Apply').click();assert.equal(x.id('papP21QuestionnaireDialog').open,false);
 assert.equal(x.checked('questionnaire'),'Marshall');assert.equal(x.checked('niveau_actuel'),q1+q2>=4?'actif':'inactif');assert.equal(x.checked('sedentaire'),'sedentaire');
 assert.equal(x.events.length,count+1);
 const model={evaluation:{classification:x.checked('niveau_actuel'),questionnaire_source:'Marshall',sedentarite:'sedentaire'},patient:{questionnaire:'Marshall',pas_moyens:'6500',heures_assises:'8'}};
 const phrase=x.ctx.buildEvaluationAP(model);assert.match(phrase,/questionnaire Marshall/);assert.match(phrase,/6500/);assert.match(phrase,/8 heures/);
});
for(const [old,newActive] of [['actif',true],['moyennement_actif',true],['tres_actif',true],['inactif',false],['actif',false],['inactif',true]])test('R3 : motivation '+old+' → '+(newActive?'actif':'inactif'),()=>{
 const x=fixture();if(old!=='actif')x.select('questionnaire','GPAQ',false);x.select('niveau_actuel',old);
 if(old==='inactif'){x.select('augmentation_deja_engagee','non');x.select('ap_envisagee','non');x.select('ap_6_mois','oui');}
 else x.select('actif_depuis','plus_6_mois');
 const previousStage=x.ctx.getStadeMotivation();assert.ok(previousStage);
 const first=x.snapshot();const same=(old!=='inactif')===newActive;
 x.id('papP21Open').click();x.click('q1',newActive?4:0);x.click('q2',0);
 assert.equal(x.id('papP21MotivationNotice').hidden,same);
 assert.deepEqual(x.snapshot(),first);x.id('papP21Apply').click();
 assert.equal(x.checked('niveau_actuel'),newActive?'actif':'inactif');
 for(const k of ['actif_depuis','augmentation_deja_engagee','ap_envisagee','ap_6_mois'])assert.equal(x.checked(k),same?first[k]:null);
 assert.equal(x.ctx.getStadeMotivation(),same?previousStage:null);
 assert.equal(x.id(newActive?'actif-subgroup':'inactif-subgroup').classList.contains('hidden'),false);
});
test('R3 : annulation, fermeture, reset/import du brouillon et nouvelle ouverture sans mutation',()=>{
 const x=fixture();x.select('niveau_actuel','actif');x.select('actif_depuis','plus_6_mois');const before=x.snapshot(),count=x.events.length;
 for(const close of [()=>x.id('papP21Cancel').click(),()=>x.id('papP21QuestionnaireDialog').close(),()=>x.ctx.papP21CancelQuestionnaire()]){
  x.id('papP21Open').click();x.click('q1',0);x.click('q2',0);close();
  assert.equal(x.id('papP21QuestionnaireDialog').open,false);assert.deepEqual(x.snapshot(),before);assert.equal(x.events.length,count);
 }
 x.id('papP21Open').click();assert.equal(x.id('papP21Apply').disabled,true);
 x.click('q1',4);x.click('q2',4);x.ctx.isImporting=true;x.id('papP21Apply').click();assert.deepEqual(x.snapshot(),before);
});
test('R3 : retenir deux fois le même statut/source ne réinitialise pas ni rend dirty',()=>{
 const x=fixture();x.select('questionnaire','Marshall',false);x.select('niveau_actuel','actif');x.select('actif_depuis','plus_6_mois');
 const before=x.snapshot(),count=x.events.length;x.id('papP21Open').click();x.click('q1',4);x.click('q2',4);x.id('papP21Apply').click();
 assert.deepEqual(x.snapshot(),before);assert.equal(x.events.length,count);
});
test('R3 : réponses retenues restaurées, correction annulée puis correction appliquée',()=>{
 const x=fixture();x.id('papP21Open').click();x.click('q1',2);x.click('q2',2);
 x.id('papP21Apply').click();assert.equal(x.ctx.papP21CurrentScore(),4);
 assert.equal(x.id('papP21RetainedScore').hidden,false);
 x.id('papP21Open').click();assert.equal(x.id('papP21Apply').disabled,false);
 assert.match(x.id('papP21Preview').textContent,/4\/8/);
 x.click('q1',0);assert.match(x.id('papP21Preview').textContent,/2\/8/);
 x.id('papP21Cancel').click();assert.equal(x.ctx.papP21CurrentScore(),4);
 x.id('papP21Open').click();assert.match(x.id('papP21Preview').textContent,/4\/8/);
 x.click('q1',0);x.id('papP21Apply').click();assert.equal(x.ctx.papP21CurrentScore(),2);
 assert.equal(x.checked('niveau_actuel'),'inactif');
});
test('R3 : correction manuelle du niveau invalide la provenance, réponses retrouvables',()=>{
 const x=fixture();x.id('papP21Open').click();x.click('q1',4);x.click('q2',0);x.id('papP21Apply').click();
 x.select('niveau_actuel','inactif');
 assert.equal(x.checked('questionnaire'),null);assert.equal(x.ctx.papP21CurrentScore(),null);
 assert.equal(x.id('papP21RetainedScore').hidden,true);
 x.id('papP21Open').click();assert.match(x.id('papP21Previous').textContent,/résultat non appliqué/);
 assert.match(x.id('papP21Preview').textContent,/4\/8/);
 x.id('papP21Cancel').click();assert.equal(x.checked('niveau_actuel'),'inactif');
});
test('R3 : résultat papier manuel après questionnaire ne réactive pas le score calculé',()=>{
 const x=fixture();x.id('papP21Open').click();x.click('q1',4);x.click('q2',0);x.id('papP21Apply').click();
 x.select('questionnaire','GPAQ');x.select('niveau_actuel','moyennement_actif');
 x.select('questionnaire','Marshall');x.select('niveau_actuel','actif');
 assert.equal(x.checked('questionnaire'),'Marshall');assert.equal(x.ctx.papP21CurrentScore(),null);
 x.id('papP21Open').click();assert.match(x.id('papP21Previous').textContent,/résultat non appliqué/);
});
test('R3 : reset/import efface résultat et réponses retenues ou partielles',()=>{
 const x=fixture();x.id('papP21Open').click();x.click('q1',0);x.click('q2',0);x.id('papP21Apply').click();
 assert.equal(x.ctx.papP21CurrentScore(),0);
 x.id('papP21Open').click();x.click('q1',2);x.ctx.papP21ResetQuestionnaire();
 assert.equal(x.ctx.papP21CurrentScore(),null);assert.equal(x.id('papP21QuestionnaireDialog').open,false);
 x.id('papP21Open').click();assert.equal(x.id('papP21Apply').disabled,true);
 assert.match(x.id('papP21Preview').textContent,/Répondre aux deux questions/);
 assert.match(html,/function resetFormulaireComplet\(\) \{\s*window\.papP21ResetQuestionnaire/);
 assert.match(html,/function resetBlocAutoEvaluationPatient\(\) \{\s*window\.papP21ResetQuestionnaire/);
});
test('R3 : reset du formulaire réel (bouton Nouvelle consultation de reset.js)',()=>{
 const x=fixture();x.id('papP21Open').click();x.click('q1',4);x.click('q2',0);x.id('papP21Apply').click();
 assert.equal(x.ctx.papP21CurrentScore(),4);
 assert.match(read('medecin/generateur-crc/reset.js'),/form\.reset\(\)/);
 x.id('consultationForm').fire('reset');
 assert.equal(x.ctx.papP21CurrentScore(),null);
 x.id('papP21Open').click();assert.equal(x.id('papP21Apply').disabled,true);
});

// R4 : la même fixture exécute les véritables contrôleurs Marshall/GPAQ et les handlers médecin.
const G=(x,s)=>x.id('papP21Gpaq'+s);
const startG=x=>{x.id('papP21Open').click();x.id('papP21ChooseGpaq').click();if(!G(x,'Presentation').hidden)next(x);};
const answer=(x,yes)=>G(x,yes?'Yes':'No').click();
const fill=(x,id,v)=>{G(x,id).value=String(v);G(x,id).fire('input');};
const next=x=>G(x,'Next').click();
const duration=(x,d,h,m)=>{fill(x,'Days',d);fill(x,'Hours',h);fill(x,'Minutes',m);};
const noAll=x=>{for(let i=0;i<5;i++)answer(x,false);};
const finish=x=>{next(x);assert.equal(G(x,'Review').hidden,false);};
test('R4 : moteur unique, questions et consignes reprises du patient, brouillon hors formulaire',()=>{
 assert.match(ui,/PAPActivityQuestionnaires\.calculateGpaq\(data\)/);
 assert.match(ui,/PAPActivityQuestionnaires\.validGpaqDuration/);
 for(const q of ['gpaqQ1','gpaqQ4','gpaqQ7','gpaqQ10','gpaqQ13']){
  const text=patient.split('function '+q+'(){')[1].match(/<p>(.*?)<\/p>/s)[1];
  assert.ok(ui.includes(text),q);
 }
 assert.match(modal,/papP21GpaqEdit5/);
});
for(let mask=0;mask<32;mask++)test('R4 : 5 domaines, combinaison Oui/Non '+mask.toString(2).padStart(5,'0'),()=>{
 const x=fixture();x.sedInput.value='7.5';x.select('sedentaire','non_sedentaire');
 const before=x.snapshot();startG(x);assert.equal(G(x,'Back').disabled,false);
 let met=0;
 for(let i=0;i<5;i++){
  const yes=!!(mask&(1<<i));answer(x,yes);
  if(yes){assert.equal(G(x,'Duration').hidden,false);assert.equal(G(x,'Next').disabled,true);duration(x,5,0,30);met+=5*30*([0,3].includes(i)?8:4);assert.equal(G(x,'Next').disabled,false);next(x);}
  assert.equal(G(x,'Progress').textContent,'Étape '+(i+2)+' / 7');
 }
 assert.equal(G(x,'SedHours').value,'7');assert.equal(G(x,'SedMinutes').value,'30');
 finish(x);assert.match(G(x,'Preview').textContent,new RegExp('GPAQ : '+met+' MET'));
 assert.deepEqual(x.snapshot(),before);assert.equal(x.sedInput.value,'7.5');
 x.id('papP21Apply').click();assert.equal(x.checked('questionnaire'),'GPAQ');
 assert.equal(x.checked('niveau_actuel'),met>=3000?'tres_actif':met>=600?'moyennement_actif':'inactif');
 assert.equal(x.ctx.papP21CurrentResultLabel(),met+' MET-min/sem.');
 assert.equal(x.checked('sedentaire'),'non_sedentaire'); // choix manuel conservé, durée inchangée
});
test('R4 : retours, correction directe, Oui → Non exclut et efface les données, autres réponses conservées',()=>{
 const x=fixture();startG(x);answer(x,true);duration(x,3,1,0);next(x);
 answer(x,true);duration(x,5,0,30);G(x,'Back').click();
 assert.equal(G(x,'Days').value,'3');assert.equal(G(x,'Hours').value,'1');assert.equal(G(x,'Minutes').value,'0');
 next(x);assert.equal(G(x,'Days').value,'5');assert.equal(G(x,'Minutes').value,'30');next(x);
 for(let i=2;i<5;i++){answer(x,false);}
 finish(x);assert.match(G(x,'Preview').textContent,/2040 MET/);
 G(x,'Edit0').click();answer(x,false);assert.equal(G(x,'Review').hidden,false);assert.match(G(x,'Preview').textContent,/600 MET/);
 G(x,'Edit0').click();answer(x,true);assert.equal(G(x,'Days').value,'');assert.equal(G(x,'Hours').value,'0');
 assert.equal(G(x,'ReviewBack').disabled,true);answer(x,false);
 assert.match(G(x,'Review1').textContent,/5 j\/sem.*30/);
 x.id('papP21Apply').click();startG(x);assert.equal(G(x,'Review').hidden,false);assert.match(G(x,'Preview').textContent,/600 MET/);
 G(x,'Edit1').click();assert.equal(G(x,'Days').value,'5');fill(x,'Days',6);G(x,'ReviewBack').click();
 x.id('papP21Cancel').click();assert.equal(x.ctx.papP21CurrentResultLabel(),'600 MET-min/sem.');
 startG(x);assert.match(G(x,'Preview').textContent,/600 MET/);
});
test('R4 : gardes, retour possible malgré donnée incomplète, aucun calcul si invalide',()=>{
 const x=fixture();startG(x);answer(x,false);answer(x,true);
 duration(x,8,0,30);assert.equal(G(x,'Next').disabled,true);
 duration(x,5,0,9);assert.equal(G(x,'Next').disabled,true);
 duration(x,5,0,10);assert.equal(G(x,'Next').disabled,false);
 fill(x,'Minutes',60);assert.equal(G(x,'Next').disabled,true);
 G(x,'Back').click();assert.equal(G(x,'No').getAttribute('aria-pressed'),'true');next(x);
 assert.equal(G(x,'Minutes').value,'60');assert.equal(G(x,'Next').disabled,true);
 fill(x,'Minutes',30);next(x);assert.match(G(x,'StepTitle').textContent,/Déplacements/);
});
for(const [raw,h,m,expected,statut] of [['8','0','0','0','non_sedentaire'],['','7','30','7.5','sedentaire'],['>12','','','>12','non_recherche'],['7.5','','','7.5','non_recherche'],['','','','','non_recherche']])test('R4 : durée assise '+JSON.stringify([raw,h,m]),()=>{
 const x=fixture();x.sedInput.value=raw;x.select('sedentaire','non_recherche');startG(x);noAll(x);
 fill(x,'SedHours',h);fill(x,'SedMinutes',m);finish(x);assert.equal(x.sedInput.value,raw);
 x.id('papP21Apply').click();assert.equal(x.sedInput.value,expected);assert.equal(x.checked('sedentaire'),statut);
});
test('R4 : motivation compatible et incompatible, provenance après correction manuelle, reset réel',()=>{
 const x=fixture();x.select('niveau_actuel','actif');x.select('actif_depuis','plus_6_mois');
 startG(x);answer(x,true);duration(x,5,1,15);next(x);
 for(let i=1;i<5;i++){answer(x,false);}finish(x);
 assert.equal(G(x,'Notice').hidden,true);x.id('papP21Apply').click();
 assert.equal(x.checked('niveau_actuel'),'tres_actif');assert.equal(x.checked('actif_depuis'),'plus_6_mois');
 assert.equal(x.ctx.papP21CurrentResultLabel(),'3000 MET-min/sem.');
 x.select('niveau_actuel','moyennement_actif');assert.equal(x.ctx.papP21CurrentResultLabel(),'niveau corrigé manuellement');
 startG(x);G(x,'Edit0').click();answer(x,false);assert.match(G(x,'Preview').textContent,/0 MET/);
 x.id('papP21Cancel').click();assert.equal(x.checked('niveau_actuel'),'moyennement_actif');
 x.select('actif_depuis','plus_6_mois');startG(x);G(x,'Edit0').click();answer(x,false);
 assert.equal(G(x,'Notice').hidden,false);x.id('papP21Apply').click();
 assert.equal(x.checked('actif_depuis'),null);assert.equal(x.checked('niveau_actuel'),'inactif');
 x.id('consultationForm').fire('reset');startG(x);assert.equal(G(x,'Review').hidden,true);assert.equal(G(x,'Next').disabled,true);
});
test('R4 : Marshall ↔ GPAQ, conservation indépendante des réponses, annulation et reset',()=>{
 const x=fixture();x.id('papP21Open').click();x.click('q1',4);x.click('q2',0);x.id('papP21Apply').click();
 startG(x);noAll(x);finish(x);assert.equal(x.ctx.papP21CurrentScore(),4);
 x.id('papP21Apply').click();assert.equal(x.ctx.papP21CurrentScore(),null);assert.equal(x.ctx.papP21CurrentResultLabel(),'0 MET-min/sem.');
 x.id('papP21Open').click();x.id('papP21ChooseMarshall').click();assert.match(x.id('papP21Preview').textContent,/4\/8/);
 x.id('papP21Apply').click();assert.equal(x.ctx.papP21CurrentScore(),4);
 startG(x);assert.match(G(x,'Preview').textContent,/0 MET/);x.id('papP21Cancel').click();
 assert.equal(x.ctx.papP21CurrentScore(),4);x.ctx.papP21ResetQuestionnaire();startG(x);assert.equal(G(x,'Next').disabled,true);
});

test('R4bis : présentation seule, retour depuis la 1re question et démarrage sans perdre les réponses',()=>{
 const x=fixture();x.id('papP21Open').click();x.id('papP21ChooseGpaq').click();
 assert.equal(G(x,'Presentation').hidden,false);assert.equal(G(x,'Domain').hidden,true);
 assert.equal(G(x,'Progress').hidden,true);assert.equal(G(x,'Next').textContent,'Commencer le questionnaire');
 next(x);assert.equal(G(x,'Intro').hidden,true);answer(x,true);duration(x,3,0,17);
 G(x,'Back').click();assert.equal(G(x,'Presentation').hidden,false);next(x);
 assert.equal(G(x,'Days').value,'3');assert.equal(G(x,'Minutes').value,'17');
});
test('R5 : champs médecin uniques, menu partagé et plages conservées',()=>{
 for(const [id,kind] of [['Days','days'],['Hours','hours'],['Minutes','minutes'],['SedHours','hours'],['SedMinutes','minutes']]){
  assert.match(modal,new RegExp('<input[^>]*data-pap-gpaq-kind="'+kind+'"[^>]*id="papP21Gpaq'+id+'"'));
  assert.doesNotMatch(modal,new RegExp('<select[^>]*id="papP21Gpaq'+id+'Menu"'));
 }
 assert.match(html,/shared\/pap-gpaq-numeric-menu.js/);
});
const selectG=(x,id,v)=>{fill(x,id,v);G(x,id).fire('papgpaqcommit');};
test('R4ter : saisie rapide médecin, zéro par défaut, pas de passage avant sélection confirmée',()=>{
 const x=fixture();startG(x);answer(x,true);assert.equal(G(x,'Hours').value,'0');assert.equal(G(x,'Minutes').value,'');
 const before=x.snapshot();
 selectG(x,'Days',3);selectG(x,'Minutes',5);assert.match(G(x,'StepTitle').textContent,/intensité élevée/);assert.equal(G(x,'Next').disabled,true);
 fill(x,'Minutes',30);assert.match(G(x,'StepTitle').textContent,/intensité élevée/);
 G(x,'Minutes').fire('change');assert.match(G(x,'StepTitle').textContent,/intensité élevée/);G(x,'Minutes').fire('keydown',{key:'Enter',preventDefault(){}});assert.match(G(x,'StepTitle').textContent,/intensité modérée/);
 answer(x,true);selectG(x,'Days',5);selectG(x,'Hours',1);assert.match(G(x,'StepTitle').textContent,/intensité modérée/);
 selectG(x,'Minutes',0);assert.match(G(x,'StepTitle').textContent,/Déplacements/);
 G(x,'Back').click();assert.equal(G(x,'Hours').value,'1');selectG(x,'Days',4);selectG(x,'Minutes',15);
 assert.match(G(x,'StepTitle').textContent,/intensité modérée/);next(x);assert.match(G(x,'StepTitle').textContent,/Déplacements/);
 for(let i=2;i<5;i++)answer(x,false);
 selectG(x,'SedHours',7);assert.equal(G(x,'Sed').hidden,false);selectG(x,'SedMinutes',30);assert.equal(G(x,'Review').hidden,false);
 assert.match(G(x,'Preview').textContent,/1920 MET/);assert.deepEqual(x.snapshot(),before);
 G(x,'Edit1').click();selectG(x,'Hours',2);selectG(x,'Minutes',0);assert.equal(G(x,'Review').hidden,true);
 G(x,'ReviewBack').click();assert.match(G(x,'Preview').textContent,/2640 MET/);
});
test('R4ter : durée inhabituelle, durée assise vide, zéro explicite et fallback',()=>{
 const x=fixture();startG(x);answer(x,true);selectG(x,'Days',1);selectG(x,'Hours',19);selectG(x,'Minutes',0);
 assert.equal(G(x,'Guard').hidden,false);assert.equal(G(x,'Next').disabled,false);next(x);
 for(let i=1;i<5;i++)answer(x,false);
 assert.equal(G(x,'SedHours').value,'');assert.equal(G(x,'SedMinutes').value,'');selectG(x,'SedHours',0);
 assert.equal(G(x,'Review').hidden,true);selectG(x,'SedMinutes',0);assert.equal(G(x,'Review').hidden,false);x.id('papP21Apply').click();
 assert.equal(x.sedInput.value,'0');
});
test('R4ter : minutes assises précises préexistantes, aucune perte ni arrondi',()=>{
 const x=fixture();x.sedInput.value=String(7+17/60);startG(x);noAll(x);
 assert.equal(G(x,'SedMinutes').value,'17');next(x);x.id('papP21Apply').click();assert.equal(x.sedInput.value,String(7+17/60));
});
for(let mask=0;mask<32;mask++)test('R4ter : parcours auto médecin '+mask.toString(2).padStart(5,'0'),()=>{
 const x=fixture();startG(x);let met=0;
 for(let i=0;i<5;i++){
  const yes=Boolean(mask&(1<<i));answer(x,yes);
  if(yes){selectG(x,'Days',3);selectG(x,'Hours',1);selectG(x,'Minutes',15);met+=3*75*([0,3].includes(i)?8:4);}
  assert.equal(G(x,'Progress').textContent,'Étape '+(i+2)+' / 7');
 }
 selectG(x,'SedHours',7);selectG(x,'SedMinutes',30);assert.equal(G(x,'Review').hidden,false);
 assert.match(G(x,'Preview').textContent,new RegExp('GPAQ : '+met+' MET'));x.id('papP21Apply').click();assert.equal(x.ctx.papP21CurrentResultLabel(),met+' MET-min/sem.');
});

test('R4quater : saisie libre exacte, validation explicite, Oui/Non restaurés',()=>{
 const x=fixture();startG(x);answer(x,true);fill(x,'Days',3);
 for(const bad of ['1e1','1.5','60','-1',' ']){fill(x,'Minutes',bad);assert.equal(G(x,'Next').disabled,true);}
 fill(x,'Minutes',17);G(x,'Minutes').fire('change');assert.match(G(x,'StepTitle').textContent,/intensité élevée/);
 G(x,'Minutes').fire('keydown',{key:'Enter',preventDefault(){}});assert.match(G(x,'StepTitle').textContent,/intensité modérée/);
 G(x,'Back').click();assert.equal(G(x,'Yes').getAttribute('aria-pressed'),'true');assert.equal(G(x,'Minutes').value,'17');next(x);
 answer(x,false);G(x,'Back').click();assert.equal(G(x,'No').getAttribute('aria-pressed'),'true');next(x);
 for(let i=2;i<5;i++)answer(x,false);
 fill(x,'SedHours',7);fill(x,'SedMinutes',17);G(x,'SedMinutes').fire('keydown',{key:'Enter',preventDefault(){}});
 assert.match(G(x,'Preview').textContent,/408 MET/);x.id('papP21Apply').click();assert.equal(x.sedInput.value,String(7+17/60));
});
test('R4quater : recommencer les deux brouillons, confirmation, annulation et nouvelle retenue',()=>{
 const x=fixture();x.id('papP21Open').click();x.click('q1',4);x.click('q2',0);x.id('papP21Apply').click();
 startG(x);noAll(x);next(x);x.id('papP21Apply').click();
 x.select('augmentation_deja_engagee','oui');const before=x.snapshot();
 x.id('papP21Open').click();assert.equal(x.id('papP21Restart').hidden,false);
 x.ctx.confirm=()=>false;x.id('papP21Restart').click();assert.equal(G(x,'Review').hidden,false);
 x.ctx.confirm=()=>true;x.id('papP21Restart').click();assert.equal(G(x,'Presentation').hidden,false);
 x.id('papP21ChooseMarshall').click();assert.equal(x.id('papP21Apply').disabled,true);
 assert.deepEqual(x.snapshot(),before);assert.equal(x.ctx.papP21CurrentResultLabel(),'0 MET-min/sem.');
 x.id('papP21Cancel').click();x.id('papP21Open').click();assert.equal(G(x,'Review').hidden,false);
 x.id('papP21Restart').click();x.id('papP21ChooseMarshall').click();x.click('q1',0);x.click('q2',0);x.id('papP21Apply').click();
 x.id('papP21Open').click();x.id('papP21ChooseGpaq').click();assert.equal(G(x,'Presentation').hidden,false);
});

const M=(x,s)=>x.id('papP21Motivation'+s);
const startMot=(x,active,tool)=>{
 if(tool==='GPAQ'){startG(x);if(active){answer(x,true);duration(x,5,0,30);next(x);for(let i=1;i<5;i++)answer(x,false);}else noAll(x);finish(x);}
 else {x.id('papP21Open').click();x.click('q1',active?4:0);x.click('q2',0);}
};
for(const tool of ['Marshall','GPAQ'])for(const [active,answers,stage] of [
 [true,[true],'consolidation'],[true,[false],'action'],
 [false,[true],'préparation'],[false,[false,true],'préparation'],
 [false,[false,false,true],'intention'],[false,[false,false,false],'indétermination']
])test('R6 '+tool+' : motivation '+stage+' et transfert explicite',()=>{
 const x=fixture();const initial=x.snapshot();startMot(x,active,tool);
 assert.equal(M(x,'Continue').hidden,false);M(x,'Continue').click();
 for(const yes of answers){assert.equal(M(x,'Choices').hidden,false);M(x,yes?'Yes':'No').click();assert.deepEqual(x.snapshot(),initial);}
 assert.equal(M(x,'Choices').hidden,true);assert.match(M(x,'Question').textContent,new RegExp(stage));
 M(x,'Back').click();assert.equal(M(x,answers.at(-1)?'Yes':'No').getAttribute('aria-pressed'),'true');
 M(x,answers.at(-1)?'Yes':'No').click();x.id('papP21Apply').click();
 assert.equal(x.ctx.getStadeMotivation(),stage);assert.equal(x.checked('questionnaire'),tool);
});
test('R6 : complété compatible non reproposé ; incomplet compatible complété sans ressaisie',()=>{
 const x=fixture();x.select('questionnaire','Marshall');x.select('niveau_actuel','inactif');
 x.select('augmentation_deja_engagee','non');x.select('ap_envisagee','non');
 startMot(x,false,'Marshall');M(x,'Continue').click();assert.match(M(x,'Question').textContent,/6 mois/);
 M(x,'Yes').click();x.id('papP21Apply').click();
 assert.equal(x.ctx.getStadeMotivation(),'intention');assert.equal(x.checked('augmentation_deja_engagee'),'non');
 x.id('papP21Open').click();assert.equal(M(x,'Continue').hidden,true);
});
test('R6 : changement de branche, Annuler et passer la motivation ne retiennent pas le brouillon',()=>{
 const x=fixture();x.select('questionnaire','Marshall');x.select('niveau_actuel','actif');x.select('actif_depuis','plus_6_mois');
 const initial=x.snapshot();startMot(x,false,'Marshall');M(x,'Continue').click();M(x,'No').click();
 x.id('papP21Cancel').click();assert.deepEqual(x.snapshot(),initial);
 startMot(x,false,'Marshall');M(x,'Continue').click();M(x,'No').click();x.id('papP21Apply').click();
 assert.equal(x.checked('niveau_actuel'),'inactif');assert.equal(x.checked('actif_depuis'),null);
 assert.equal(x.checked('augmentation_deja_engagee'),null);
});
test('R6 : corriger un embranchement et revenir au bilan, aucune réponse aval obsolète retenue',()=>{
 const x=fixture();startMot(x,false,'Marshall');M(x,'Continue').click();M(x,'No').click();M(x,'No').click();M(x,'Yes').click();
 M(x,'Back').click();M(x,'Back').click();M(x,'Back').click();M(x,'Yes').click();x.id('papP21Apply').click();
 assert.equal(x.ctx.getStadeMotivation(),'préparation');assert.equal(x.checked('ap_envisagee'),null);assert.equal(x.checked('ap_6_mois'),null);
});
test('R7 : champs uniques, dans le détail du bloc 5 et avant les leviers',()=>{
 const start=html.indexOf('id="papQuickMotivationDetail"'),end=html.indexOf('name="leviers"',start);
 assert.ok(start>html.indexOf('5/ Évaluation motivationnelle')&&start<end);
 for(const name of ['actif-subgroup','inactif-subgroup','month-subgroup','sixmois-subgroup']){
  assert.equal((html.match(new RegExp('id="'+name+'"','g'))||[]).length,1);
  assert.ok(html.indexOf('id="'+name+'"')>start&&html.indexOf('id="'+name+'"')<end);
 }
 for(const name of ['actif_depuis','augmentation_deja_engagee','ap_envisagee','ap_6_mois']){
  assert.equal((html.match(new RegExp('<input[^>]*name="'+name+'"','g'))||[]).length,2);
 }
});
test('R7 : synthèse réactive, absence de niveau, saisie manuelle et changement de branche',()=>{
 const x=fixture(),fields=x.id('papP21StageFields'),summary=x.id('papP21StageQuickSummary');
 assert.equal(fields.hidden,true);assert.equal(summary.hidden,true);
 x.select('niveau_actuel','inactif');assert.equal(fields.hidden,false);assert.equal(summary.textContent,'Stade : Non déterminé');
 x.select('augmentation_deja_engagee','non');x.select('ap_envisagee','non');x.select('ap_6_mois','oui');
 assert.equal(summary.textContent,'Stade : Intention');
 x.select('ap_6_mois','non');assert.equal(summary.textContent,'Stade : Indétermination');
 x.select('niveau_actuel','actif');assert.equal(summary.textContent,'Stade : Non déterminé');
 x.select('actif_depuis','plus_6_mois');assert.equal(summary.textContent,'Stade : Consolidation');
 x.select('questionnaire','Marshall');assert.equal(fields.hidden,true);assert.equal(summary.textContent,'');
});
test('R7 : brouillons Marshall/GPAQ non projetés avant retenue, résumé mis à jour sur retenue',()=>{
 for(const tool of ['Marshall','GPAQ']){
  const x=fixture(),summary=x.id('papP21StageQuickSummary');
  startMot(x,false,tool);M(x,'Continue').click();M(x,'Yes').click();
  assert.equal(summary.textContent,'');assert.equal(summary.hidden,true);
  x.id('papP21Apply').click();assert.equal(summary.textContent,'Stade : Préparation');
  startMot(x,true,tool);M(x,'Continue').click();M(x,'Yes').click();x.id('papP21Cancel').click();assert.equal(summary.textContent,'Stade : Préparation');
 }
});
test('R7 : projection après restauration des radios importées et effacement après reset natif',async()=>{
 const x=fixture();x.select('questionnaire','GPAQ');x.select('niveau_actuel','inactif');
 vm.runInContext(between('function appliquerMotivation(','function updateNiveauButtons(mode)'),x.ctx);
 x.ctx.appliquerMotivation(null,'non','non','oui');
 x.ctx.papP21RefreshStageView(); // appelé par updatePapQuickOptionalSummaries après import
 assert.equal(x.id('papP21StageQuickSummary').textContent,'Stade : Intention');
 assert.equal(x.id('month-subgroup').classList.contains('hidden'),false);
 assert.equal(x.id('sixmois-subgroup').classList.contains('hidden'),false);
 assert.match(html,/appliquerMotivation\([\s\S]*?updatePapQuickOptionalSummaries\(\);/);
 x.id('consultationForm').fire('reset');
 for(const list of Object.values(x.radios))for(const r of list)r.checked=false;
 await Promise.resolve();
 assert.equal(x.id('papP21StageFields').hidden,true);
 assert.equal(x.id('papP21StageQuickSummary').hidden,true);
 assert.equal(x.id('papP21StageQuickSummary').textContent,'');
});
test('R7 CSS : grille stable, texte normal, adaptation petit écran, repli bloc 5',()=>{
 const css=html.match(/<style id="papP21QuestionnaireStyles">([\s\S]*?)<\/style>/)[1];
 assert.match(css,/#papP21StageFields[\s\S]*?grid-template-columns:max-content minmax\(0,1fr\)/);
 assert.match(css,/\.pap-p21-stage-questions\s*\{\s*display:grid;grid-template-columns:minmax\(0,1fr\) max-content max-content/);
 assert.match(css,/\.pap-motivation-question-row > span \{font-weight:400;font-size:inherit/);
 assert.match(css,/#papP21StageFields h4 \{[^}]*font-size:\.875rem/);
 assert.match(css,/@media\(max-width:720px\)\s*\{/);
 assert.match(css,/\.pap-quick-section-heading:has\(> #papP21StageQuickSummary\) \{align-items:baseline;flex-wrap:wrap\}/);
 assert.match(css,/#papP21StageQuickSummary \{font-size:\.8rem;font-weight:400;line-height:1\.3;color:#475569/);
 assert.doesNotMatch(html,/id="papP21StageValue"/);
 assert.equal((html.match(/id="papP21StageQuickSummary"/g)||[]).length,1);
});

test('R7bis : libellé selon les réponses locales conservées, indépendant de la saisie clinique',()=>{
 const x=fixture(),open=x.id('papP21Open');
 const initial='Évaluer par questionnaire',review='Revoir le questionnaire';
 assert.equal(open.textContent,initial);
 x.select('questionnaire','GPAQ');x.select('niveau_actuel','actif');assert.equal(open.textContent,initial);
 open.click();x.click('q1',4);x.click('q2',0);assert.equal(open.textContent,initial);
 x.id('papP21Cancel').click();assert.equal(open.textContent,initial);
 open.click();x.click('q1',4);x.click('q2',0);x.id('papP21Apply').click();assert.equal(open.textContent,review);
 x.select('niveau_actuel','inactif');assert.equal(open.textContent,review);
 x.ctx.papP21ResetQuestionnaire();assert.equal(open.textContent,initial);
 startG(x);noAll(x);finish(x);assert.equal(open.textContent,initial);x.id('papP21Apply').click();assert.equal(open.textContent,review);
 open.click();x.id('papP21Restart').click();x.id('papP21Cancel').click();assert.equal(open.textContent,review);
 x.id('consultationForm').fire('reset');assert.equal(open.textContent,initial);
});
