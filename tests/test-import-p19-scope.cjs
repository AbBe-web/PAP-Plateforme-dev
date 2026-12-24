'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const html=fs.readFileSync(process.env.PAP_IMPORT_HTML||path.join(__dirname,'../medecin/generateur-crc/index.html'),'utf8');
function block(a,b){const i=html.indexOf(a),j=html.indexOf(b,i);assert.ok(i>=0&&j>i);return html.slice(i,j);}
const full={meta:{questionnaire:'GPAQ'},questionnaires:{gpaq:{sedentarite:{heures_par_jour:8}}},resultats:{niveau_activite:'moyennement_actif',pas_moyens_jour_1_mois:6500},motivation:{importance_eva_0_10:7,importance_commentaire:'test',confiance_eva_0_10:6,confiance_commentaire:'test'},engagement:{activities_past:[{label:'Natation'}],activities_current:[{label:'Marche'}],preferences:{activities:[{label:'vélo'}],intensity:'moderee',settings:['exterieur'],social_modes:['seul']}}};
function fixture(){
 const nodes=new Map(),tasks=new Map(),alerts=[],returned=[{hidden:false},{hidden:false}];let timer=0;
 function node(k,value=''){
  if(!nodes.has(k))nodes.set(k,{value,checked:false,textContent:'',hidden:false,style:{},dataset:{},events:{},classList:{add(){},remove(){},toggle(){}},setAttribute(){},addEventListener(t,fn){this.events[t]=fn;},dispatchEvent(){}});
  return nodes.get(k);
 }
 function selector(q){return node(q,q.match(/\[value="([^"]*)"\]/)?.[1]||'');}
 const radioVals={questionnaire:['GPAQ','Marshall'],niveau_actuel:['tres_actif','actif','moyennement_actif','inactif'],sedentaire:['sedentaire','non_sedentaire','non_recherche'],engagement_preferred_intensity:['moderee'],engagement_preferred_setting:['exterieur'],engagement_preferred_social_mode:['seul']};
 function all(q){if(q==='[data-pap-orientation-t6-return]')return returned;const n=q.match(/^input\[name="([^"]+)"\]$/)?.[1];return n&&radioVals[n]?radioVals[n].map(v=>selector(q+'[value="'+v+'"]')):[];}
 const document={getElementById:id=>node(id),querySelector:selector,querySelectorAll:all,addEventListener(){}};
 const ctx=vm.createContext({document,window:null,console,Event:class{},FileReader:class{readAsText(file){this.result=file.text;this.onload();}},LZString:{decompressFromBase64:()=>null,decompressFromEncodedURIComponent:()=>null},alert:s=>alerts.push(s),setTimeout:f=>{tasks.set(++timer,f);return timer;},clearTimeout:id=>tasks.delete(id),requestAnimationFrame:f=>{tasks.set(++timer,f);return timer;},papHasGuideStop(){},papSedAssisesSet(v){selector('input[name="heures_assises"]').value=v===null?'':String(v);},papSedAssisesValeur:v=>v,renderEngagementCompetitionForPeriod(){},updateEngagementPreferencesSummary(){},appliquerMotivation(){},updatePapQuickOptionalSummaries(){ctx.papP20RefreshApSummary?.();},updateOrientationCoordinationVisibilityT4(){},syncOrientationProfessionalLinksT41e(){}});
 ctx.window=ctx;
 // Charger la vraie portée externe, pas une fonction factice ni une extraction du corps d'initUI.
 vm.runInContext(block('function openOrientationAPIfClinicalCue()','function initUI()'),ctx);
 vm.runInContext(block('function resetBlocAutoEvaluationPatient()','function appliquerMotivation('),ctx);
 vm.runInContext(block('function initImportExport()','// 🔥 AUTO UPDATE HAS'),ctx);
 vm.runInContext(block('function resetOrientationPanelAfterReset()','function getTM6ReferenceModel()'),ctx);
 for(const id of ['papP20ContextView','papP20ApView']){
  const script=html.match(new RegExp('<script id="'+id+'">([\\s\\S]*?)<\\/script>'))?.[1];if(script)vm.runInContext(script,ctx);
 }
 const flush=()=>{while(tasks.size){const [id,f]=tasks.entries().next().value;tasks.delete(id);f();}};
 return {ctx,node,selector,returned,tasks,alerts,flush};
}
test('P19/R2 : importateur externe accède réellement au nettoyage Orientation, fichier JSON GPAQ complet',()=>{
 const x=fixture();
 // Ce test échoue sur le candidat précédent : fonction locale à initUI, ReferenceError.
 assert.equal(typeof x.ctx.papOrientationT6ClearReturn,'function');
 vm.runInContext('papOrientationT6ScrollTimer = setTimeout(()=>{throw Error("minuteur non annulé")},150)',x.ctx);
 x.ctx.initImportExport();
 x.node('importJSONFile').events.change({target:{files:[{text:JSON.stringify(full)}]}});
 assert.equal(x.alerts.length,1);assert.match(x.alerts[0],/^Données patient importées/);
 x.flush();assert.ok(x.returned.every(e=>e.hidden));assert.equal(x.node('activities_current').value,'Marche');
 assert.equal(x.node('activities_past').value,'Natation');assert.equal(x.selector('input[name="heures_assises"]').value,'8');
 assert.equal(x.selector('input[name="niveau_actuel"][value="moyennement_actif"]').checked,true);
 assert.equal(x.selector('input[name="nombre_pas"]').value,6500);assert.equal(x.node('importance_patient_comment').value,'test');
});
test('P19/R2 : entrée compacte du QR (décompression simulée) et reset Orientation externe, sans perdre le nettoyage',()=>{
 const x=fixture();
 x.ctx.LZString.decompressFromBase64=()=>JSON.stringify({q:'Marshall',n:'actif',p:4100,sd:0,ec:[['Marche']]});
 x.ctx.importPatientJSON('QR-fictif');x.flush();
 assert.equal(x.alerts.length,0);assert.ok(x.returned.every(e=>e.hidden));assert.equal(x.selector('input[name="niveau_actuel"][value="actif"]').checked,true);
 assert.equal(x.selector('input[name="heures_assises"]').value,'0');
 x.returned.forEach(e=>e.hidden=false);vm.runInContext('papOrientationT6ScrollTimer = setTimeout(()=>{throw Error("minuteur non annulé")},150)',x.ctx);
 x.ctx.resetOrientationPanelAfterReset();x.flush();assert.ok(x.returned.every(e=>e.hidden));
 assert.equal(x.node('orientation_ap_subgroup').style.display,'none');
});
