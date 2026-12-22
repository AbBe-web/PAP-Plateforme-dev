'use strict';
// 7.4a : contrat du raccordement dans l'index réel. DOM minimal simulé ;
// ne remplace pas les essais navigateur/PWA du formulaire complet.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),test=require('node:test');
const root=path.join(__dirname,'..');
const html=fs.readFileSync(path.join(root,'medecin/generateur-crc/index.html'),'utf8').replace(/\r\n/g,'\n');
const modules=['prescriptionModel.js','prescriptionProgressionModel.js','prescriptionProgressionEngine.js','prescriptionProgressionProjection.js','prescriptionRenderer.js'];
const fragment=(a,b)=>{const start=html.indexOf(a),end=html.indexOf(b,start);assert.ok(start>=0&&end>start);return html.slice(start,end);};
function setup(){
  const events={},buttons={},state={dirty:0,report:0,orientation:0,confirm:0,reset:0,allow:true};
  const node=id=>buttons[id]??=( {addEventListener:(kind,fn)=>events[id+':'+kind]=fn,click:()=>events[id+':click'](),value:'',open:false});
  const no=()=>{};
  const c=vm.createContext({structuredClone,$:node,document:{getElementById:()=>({addEventListener:(kind,fn)=>events['form:'+kind]=fn})},window:{confirm:()=>{state.confirm++;return state.allow;}},markPrescriptionDirty:()=>state.dirty++,handleFormModification:()=>state.report++,updateOrientationHelp:()=>state.orientation++,papRenfoClearPresetFeedback:no,papRenfoEndManual:no,closeSessionCreateChoices:no,closeSummary:no,footerMessage:no,message:no,render:no,closeRenfoHelp:no,papRenfoCloseMenu:no,renderDetail:no,papRenfoDosageAppliqueUI:new Map([["fixture","dosage"]]),papRenfoExpandedDoses:new Set(),papRenfoVisibleLists:new Set(),papRenfoPresetPreviewSessions:new Set(),papRenfoAllCatalog:false,progressionRapide:null,activeSessionId:null,generalFields:{},host:{querySelectorAll:()=>[]}});
  for(const f of modules)vm.runInContext(fs.readFileSync(path.join(root,'core',f),'utf8'),c,{filename:f});
  vm.runInContext('let prescriptionModel=createPrescriptionModel();',c);
  vm.runInContext(fragment('function papRenfoState() {','function initPapRenfoSynthesis() {'),c);
  vm.runInContext(fragment('  function papRenfoSignatureProjectionInitiale(){','  const renfoDayButtons='),c);
  vm.runInContext(fragment('  function setOff(off){','  // UX6 :'),c);
  vm.runInContext(fragment('  window.papResetRenfoSynthesis=function(){','  // L’ouverture/repli'.replace('’',"'")),c);
  vm.runInContext(fragment('const consultationForm =','/* =====================================\n3. INITIALISATION UI'),c);
  const r=c.papRenfoState();return {c,r,events,state};
}
const snap=x=>JSON.stringify(x),ref=r=>({seanceId:r.seances[0].id,parametre:'seance.frequence'});
const horizon=({c,r})=>c.papProgressionHorizon(r,{valeur:6,unite:'semaines'});
const target=({c,r})=>c.papProgressionModifierCibles(r,[{reference:ref(r),choix:{methode:'cible',cible:4}}]);
function ready(x){const {c,r}=x;c.papRenfoModifierSeance(r,r.seances[0].id,{frequence:{source:'seance',valeur:'2'},duree:{source:'seance',valeur:'20'}});horizon(x);target(x);c.papProgressionRetenirObjectifs(r,r.seances[0].id);}
const fire=(x,kind,marked,type='text',id='test')=>x.events['form:'+kind]({target:{id,type,closest:()=>marked?{}:null}});
test('Scripts classiques chargés une fois et dans l’ordre avant initialisation',()=>{let last=-1;for(const f of modules){const tag=`<script src="../../core/${f}${f==="prescriptionRenderer.js"?"?v=p17-rsmeq-r4":""}"></script>`;assert.equal(html.split(tag).length,2);const at=html.indexOf(tag);assert.ok(at>last);last=at;}assert.ok(last<html.indexOf('let prescriptionModel = createPrescriptionModel()'));});
test('Initialisation canonique sans plan, sans activation',()=>{const {c,r}=setup();assert.equal(c.papProgressionPlan(r),null);assert.equal(r.etat,'non_renseigne');});
test('Brouillon seul : protection contre reset sans activation clinique',()=>{const x=setup();horizon(x);target(x);assert.equal(x.c.papRenfoEtatRenseigne(x.r),false);assert.equal(x.r.etat,'non_renseigne');x.state.allow=false;const before=snap(x.r);x.events['papRenfoReset:click']();assert.equal(x.state.confirm,1);assert.equal(snap(x.r),before);assert.equal(x.state.dirty,0);});
test('Reset haut utilise reset existant, progression effacée après accord',()=>{const x=setup();horizon(x);target(x);x.events['papRenfoResetTop:click']();assert.equal(x.state.confirm,1);assert.equal(x.c.papProgressionPlan(x.r),null);assert.equal(x.r.etat,'non_renseigne');assert.equal(x.state.dirty,1);assert.equal(x.state.report,0);assert.equal(x.c.papRenfoDosageAppliqueUI.size,0);});
test('Reset direct de consultation : effacement du plan sans confirmation redondante',()=>{const x=setup();ready(x);x.c.window.papResetRenfoSynthesis();assert.equal(x.c.papProgressionPlan(x.r),null);assert.equal(x.state.confirm,0);assert.equal(x.r.etat,'non_renseigne');});
test('Exclusion annulée : retenue et modèle inchangés',()=>{const x=setup();ready(x);x.state.allow=false;const before=snap(x.r);x.events['papRenfoDeactivate:click']();assert.equal(snap(x.r),before);assert.equal(x.state.dirty,0);});
test('Exclusion puis réactivation : conservation des cibles et retenue révoquée',()=>{const x=setup();ready(x);const id=x.r.seances[0].id;const before=snap(x.r.progression.seances[0].cibles);x.events['papRenfoDeactivate:click']();assert.equal(x.r.etat,'desactive');assert.equal(x.c.papProgressionEtatSeance(x.r,id).statut,'a_reexaminer');assert.equal(x.r.progression.seances[0].retenueObjectifs,null);x.events['papRenfoReactivate:click']();assert.equal(x.r.etat,'actif');assert.equal(snap(x.r.progression.seances[0].cibles),before);assert.equal(x.c.papProgressionEtatSeance(x.r,id).statut,'a_reexaminer');assert.equal(x.state.report,2);});
test('Événements préparatoires marqués : aucune invalidation documentaire générique',()=>{const x=setup();fire(x,'input',true);fire(x,'change',true);assert.equal(x.state.report,0);assert.equal(x.state.orientation,0);});
test('Événements historiques non marqués : comportement historique préservé',()=>{const x=setup();fire(x,'input',false);fire(x,'change',false,'select-one');assert.equal(x.state.report,2);assert.equal(x.state.orientation,1);fire(x,'input',false,'checkbox');fire(x,'change',false,'textarea','finalTextOutput');assert.equal(x.state.report,2);assert.equal(x.state.orientation,1);});
