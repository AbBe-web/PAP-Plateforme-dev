'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const html=fs.readFileSync(path.resolve(__dirname,'../medecin/generateur-crc/index.html'),'utf8');
const script=html.match(/<script id="papP20ApView">([\s\S]*?)<\/script>/)[1],css=html.match(/<style id="papP20ApStyles">([\s\S]*?)<\/style>/)[1];
function setup(){
 const values=new Map(),queries=new Map(),summary={hidden:true,textContent:''},window={};
 values.set('papP20ApSummary',summary);
 const document={getElementById:id=>values.get(id),querySelector:s=>queries.get(s),addEventListener(){}};
 const ctx=vm.createContext({document,window});
 vm.runInContext(script,ctx);
 return {values,queries,summary,refresh:window.papP20RefreshApSummary};
}
test('P20 R2 : grille même axe que contexte, modes rapide et complet replié, niveaux historiques intacts',()=>{
 assert.match(css,/grid-template-columns:minmax\(0,27%\) minmax\(0,1fr\)/);
 assert.match(css,/padding:0 0 0 8px!important/);
 assert.match(css,/grid-template-columns:repeat\(3,minmax\(0,1fr\)\)/);
 assert.match(css,/body:is\(\.pap-quick-mode,\.pap-p22-full-mode\):not\(\.pap-quick-show-ap-details\) :is\(\.pap-physical-tests-heading,#physicalTestsBlock\) \{display:none!important\}/);
 assert.doesNotMatch(script,/\.checked\s*=|\.value\s*=|dispatchEvent\(|updateHAS\(|getPhysicalTestsModel\(/);
 for(const id of ['niveau_tres_actif','niveau_actif','niveau_moyen','niveau_inactif'])assert.equal((html.match(new RegExp('id="'+id+'"','g'))||[]).length,1);
});
test('P20 R2 : synthèse vide, saisies et données patient importées préservées, zéro et durée explicite',()=>{
 const {values,queries,summary,refresh}=setup();
 refresh();assert.equal(summary.hidden,true);
 values.set('activities_current',{value:'marche, vélo'});
 values.set('patient_activity_experience_imported',{value:'Réponse du patient'});
 queries.set('input[name="heures_assises"]',{value:'0'});
 refresh();assert.equal(summary.hidden,false);assert.equal(summary.textContent,'Activités actuelles : marche, vélo · Vécu antérieur renseigné · Temps assis : 0 h/j');
 queries.get('input[name="heures_assises"]').value='>12';
 values.set('engagement_preferences_summary',{textContent:'préférences renseignées'});
 values.set('physicalTestsStatusSummary',{textContent:'tests à prévoir / à confier'});
 refresh();assert.match(summary.textContent,/Temps assis : >12 h\/j/);assert.match(summary.textContent,/Préférences renseignées/);assert.match(summary.textContent,/Tests physiques : tests à prévoir \/ à confier/);
 assert.equal(values.get('patient_activity_experience_imported').value,'Réponse du patient');
 values.delete('activities_current');values.delete('patient_activity_experience_imported');values.delete('engagement_preferences_summary');values.delete('physicalTestsStatusSummary');queries.clear();
 refresh();assert.equal(summary.hidden,true);assert.equal(summary.textContent,'');
});
test('P20 R2 : repli réutilise le bouton général, sans action sur les tests physiques, import/reset via synthèses historiques',()=>{
 assert.match(script,/heading\.before\(row\);row\.append\(heading,rcv\)/);
 assert.match(script,/row\.replaceWith\(heading,rcv\)/);
 assert.match(script,/if\(toggle\.getAttribute\("aria-expanded"\)==="true"\)toggle\.click\(\)/);
 assert.match(script,/physical\.insertAdjacentElement\("afterend",returnRow\)/);
 assert.doesNotMatch(script,/physical_tests_enabled|physicalTestsToggleButton/);
 assert.match(html,/function updatePapQuickOptionalSummaries\(\) \{\s*updatePapObjectiveFunctionalVisibility\(\);\s*updatePapQuickPastPracticeSummary\(\);\s*window\.papP20RefreshApSummary\?\.\(\)/);
 assert.match(script,/observer\.observe\(el,\{childList:true,subtree:true,characterData:true\}\)/);
});

test('P20 R2B : colonne de départ conservée, largeur commune plafonnée et alignement RCV local',()=>{
 assert.match(css,/grid-column:2;display:grid!important;grid-template-columns:repeat\(3,minmax\(0,1fr\)\);align-items:center;gap:3px 8px!important;/);
 assert.match(css,/width:100%;min-width:0;max-width:510px;justify-self:start;box-sizing:border-box;margin:0!important;padding:0 0 0 8px!important/);
 assert.match(css,/@media\(min-width:601px\)\{\s*body:is\(\.pap-quick-mode,\.pap-p22-full-mode\) #papP20RcvRow > #rcv-container \{position:relative;top:2px\}/);
});
