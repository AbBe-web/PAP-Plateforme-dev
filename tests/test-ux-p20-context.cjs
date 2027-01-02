const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const html=fs.readFileSync(path.join(__dirname,'../medecin/generateur-crc/index.html'),'utf8');
const script=html.match(/<script id="papP20ContextView">([\s\S]*?)<\/script>/)[1];
const style=html.match(/<style id="papP20ContextStyles">([\s\S]*?)<\/style>/)[1];
function setup(){
 const values=new Map(),selectors=new Map(),window={};
 const body={classList:{contains:()=>false}};
 const document={body,getElementById:id=>values.get(id),querySelector:s=>selectors.get(s),addEventListener(){}};
 const context=vm.createContext({document,window});
 vm.runInContext(script.replace(/\}\)\(\);\s*$/,'window.unit={imcConflict,data,update,checkedItems,specificFields,openGroup,closeGroup,treatmentItems};})();'),context);
 return {values,selectors,body,api:window.unit};
}
function group(key,choices=[]){
 const marker={textContent:''},attrs={},classList={toggle(){}};
 return {key,grid:{querySelectorAll:()=>choices},confirmed:false,open:false,parts:[{classList}],bottom:{hidden:true},
 none:{setAttribute:(k,v)=>attrs[k]=v,querySelector:()=>marker},attrs,
 summary:{},toggle:{setAttribute(){},focus(){}},confirmButton:{},validateButton:{},message:{},panel:{hidden:true},
 row:{scrollIntoView(){}},initial:null,restoreAlert:false};
}
test('P20 : présentation seule, biologie canonique après traitements, actions sur une ligne',()=>{
 assert.doesNotMatch(script,/\.checked\s*=|\.value\s*=|dispatchEvent\(|buildClinicalModel\(|runHAS\(|updateHAS\(|markPrescriptionDirty\(/);
 assert.doesNotMatch(script,/navigateGuide|startGuide|Précédent|Suivant/);
 assert.match(script,/parts\.filter\(el=>el\.id!=="symptomes_alert"\)/);
 assert.match(style,/body:is\(\.pap-quick-mode,\.pap-p22-full-mode\) :is\(\.pap-p20-row,#papBiologySection\)\s*\{\s*display:grid;grid-template-columns:/);
 assert.match(style,/\.pap-p20-actions \{display:flex;gap:6px;align-items:center;flex-wrap:wrap\}/);
 assert.match(style,/\.pap-p20-bio-end \{white-space:nowrap\}/);
 assert.equal((html.match(/<input type="checkbox" name="bio_ok">/g)||[]).length,1);
 assert.ok(html.indexOf('id="papBiologySection"')>html.indexOf('id="papMedicationClassesPanel"'));
 assert.ok(html.indexOf('id="papBiologySection"')<html.indexOf('3/ Évaluation du RCV'));
});
test('P20 : absence explicite, invalidation sur sélection sans mutation des champs',()=>{
 const {selectors,api}=setup(),g=group('specific');
 api.update(g);assert.equal(g.summary.textContent,'Non renseigné');
 g.confirmed=true;api.update(g);assert.equal(g.attrs['aria-checked'],'true');
 const positive={checked:true};selectors.set('#symptomes_checkbox',positive);
 api.update(g);assert.equal(g.attrs['aria-checked'],'false');assert.equal(g.summary.textContent,'Symptômes signalés');
 assert.equal(g.confirmButton.disabled,true);assert.equal(positive.checked,true);
 positive.checked=false;api.update(g);assert.equal(g.summary.textContent,'Non renseigné');
});
test('P20 : IMC exact, absence de mesure et catégorie manuelle >=35',()=>{
 const {values,selectors,api}=setup();
 assert.equal(api.imcConflict(),false);
 values.set('taille_input',{value:'200'});values.set('poids_input',{value:'99.99'});assert.equal(api.imcConflict(),false);
 values.get('poids_input').value='100';assert.equal(api.imcConflict(),true);
 values.get('poids_input').value='';selectors.set('input[name="imc_condition"][value=">=35"]:checked',{});assert.equal(api.imcConflict(),true);
});
test('P20 : maladies et ATCD textuel restent visibles, IMC contradictoire empêche absence',()=>{
 const {values,api}=setup(),patientField={checked:true,closest:()=>({textContent:' HTA '})};
 const g=group('chronic',[patientField]);g.confirmed=true;api.update(g);
 assert.equal(g.summary.textContent,'HTA');assert.equal(g.confirmButton.disabled,true);assert.equal(patientField.checked,true);
 g.grid.querySelectorAll=()=>[];values.set('autresAtcd',{value:' Allergie '});api.update(g);
 assert.equal(g.summary.textContent,'Autres ATCD : Allergie');assert.equal(g.confirmButton.disabled,true);
 values.set('autresAtcd',{value:''});values.set('taille_input',{value:'200'});values.set('poids_input',{value:'100'});
 api.update(g);assert.equal(g.summary.textContent,'IMC ≥ 25 : à vérifier');assert.equal(g.confirmButton.disabled,true);
});
test('P20 : Vérifier ouvre directement le bloc, Retour sans modification restitue l’alerte',()=>{
 const {api}=setup(),g=group('specific');
 g.panel.hidden=false;api.openGroup(g);assert.equal(g.open,true);assert.equal(g.panel.hidden,true);
 assert.equal(g.validateButton.textContent,'Absence de situations spécifiques');
 api.closeGroup(g,'return',false);assert.equal(g.open,false);assert.equal(g.panel.hidden,false);assert.equal(g.confirmed,false);
 api.openGroup(g);api.closeGroup(g,'validate',false);assert.equal(g.panel.hidden,true);assert.equal(g.confirmed,true);
});
test('P20 : Retour avec modifications supprime l’alerte sans confirmer ; Valider ne change pas les données',()=>{
 const {api,selectors}=setup(),g=group('specific'),positive={checked:false};selectors.set('#symptomes_checkbox',positive);
 g.panel.hidden=false;api.openGroup(g);positive.checked=true;api.update(g);
 assert.equal(g.validateButton.textContent,'Valider');
 api.closeGroup(g,'return',false);assert.equal(g.panel.hidden,true);assert.equal(g.confirmed,false);assert.equal(positive.checked,true);
 api.openGroup(g);api.closeGroup(g,'validate',false);assert.equal(g.confirmed,false);assert.equal(positive.checked,true);
});
test('P20 : simple Compléter/Retour sans confirmation ne crée aucune alerte',()=>{
 const {api}=setup(),g=group('chronic');api.openGroup(g);api.closeGroup(g,'return',false);assert.equal(g.panel.hidden,true);assert.equal(g.confirmed,false);
 api.openGroup(g);api.closeGroup(g,'validate',false);assert.equal(g.confirmed,true);
});
test('P20 : traitements homogènes, texte et classes préservés, aucune absence contradictoire',()=>{
 const {values,api}=setup(),g=group('treatment');
 api.openGroup(g);assert.equal(g.validateButton.textContent,'Absence de traitement');api.closeGroup(g,'validate',false);assert.equal(g.confirmed,true);
 const tx={value:'Ramipril'};values.set('traitementsActuels',tx);api.update(g);
 assert.equal(g.summary.textContent,'Ramipril');assert.equal(g.confirmed,false);assert.equal(g.validateButton.textContent,'Valider');
 tx.value='';values.set('papMedicationClassesSummary',{textContent:'Confirmées : Bêtabloquants'});api.update(g);
 assert.equal(g.confirmButton.disabled,true);assert.match(g.summary.textContent,/Bêtabloquants/);
 api.openGroup(g);api.closeGroup(g,'validate',false);assert.equal(g.confirmed,false);assert.equal(tx.value,'');
 assert.match(html,/prescriptionLink\?\.addEventListener\("click", \(\) => \{\s*window\.papP20OpenTreatmentView\?\.\(\);\s*papSetMedicationPanelOpen\(true\);/);
});
test('P20 : démontage au changement de mode, reset et import nettoient uniquement la présentation',()=>{
 assert.match(script,/group\.parts\.forEach\(el=>el\.classList\.remove\("pap-p20-folded"\)\)/);
 assert.match(script,/group\.row\.remove\(\);group\.bottom\.remove\(\)/);
 assert.match(script,/Object\.keys\(savedConfirmations\)\)savedConfirmations\[key\]=false/);
 assert.match(html,/function importPatientJSON\(jsonText\)\s*\{\s*papOrientationT6ClearReturn\(\);\s*papHasGuideStop\(\);\s*window\.papP20ResetContextView\?\.\(\)/);
});
test('P20 R1C : lignes sans séparateur, cases identiques, retrait des titres et du détail, résumé compact',()=>{
 const rowStyle=style.match(/:is\(\.pap-p20-row,#papBiologySection\)\s*\{([^}]+)\}/)[1];
 assert.doesNotMatch(rowStyle,/border-bottom/);
 assert.match(style,/\.pap-p20-none \{[^}]*width:80px;height:26px;justify-content:flex-start/);
 assert.match(style,/:is\(\.pap-p20-label,#papBiologyHeading\) \{padding-inline-start:10px;box-sizing:border-box\}/);
 assert.match(style,/\.crc-page \.pathologies-grid \{padding-inline-start:9px;box-sizing:border-box\}/);
 assert.match(style,/\.pap-p20-summary \{[^}]*font-size:\.8rem/);
 assert.match(style,/#papBiologySection \{margin-top:4px\}/);
});
test('P20 R1C : absence et information couvrent les autres situations sans changer la logique',()=>{
 const {api}=setup(),g=group('chronic');
 api.update(g);
 assert.match(g.message.textContent,/situation figurant dans ce bloc/);
 assert.match(g.message.textContent,/IMC < 25\)/);
 assert.doesNotMatch(g.message.textContent,/si renseigné/);
 assert.equal(g.validateButton.textContent,'Absence de maladie ou situation listée');
 assert.match(script,/info\.className="info-trigger pap-p20-chronic-info"/);
 assert.match(script,/openCompactConsultationInfo\("Maladies chroniques","[^"]*vieillissement, la grossesse et le post-partum\."\)/);
 assert.match(style,/button:not\(\.pap-p20-chronic-info\)/);
 api.openGroup(g);api.closeGroup(g,'validate',false);assert.equal(g.confirmed,true);
 g.grid.querySelectorAll=()=>[{closest:()=>({textContent:'Grossesse'}),checked:true}];
 api.update(g);assert.equal(g.confirmed,false);assert.equal(g.validateButton.textContent,'Valider');
});

test('P20 R1D : biologie native de même dimension, décalage identique au cadre et pluriel traitements',()=>{
 assert.match(style,/#papBiologySection > label \{[^}]*padding-inline-start:8px/);
 assert.match(style,/#papBiologySection input\[name="bio_ok"\] \{width:12px;height:12px;[^}]*transform:none/);
 assert.equal((html.match(/<input type="checkbox" name="bio_ok">/g)||[]).length,1);
 const {api}=setup(),g=group('treatment');api.update(g);assert.equal(g.summary.textContent,'Non renseignés');
});
test('P20 R1D : modalités compactes limitées aux sept aides historiques et au i des maladies',()=>{
 for(const name of ['showSymptomesInfo','showBlessureInfo','showContreIndicationsInfo','showContreIndicationsMSKInfo','showRCVInfo','showBiologieInfo','showIntensiteInfo']){
  assert.ok(html.includes('function '+name+'() {\r\n  openCompactConsultationInfo(')||html.includes('function '+name+'() {\n  openCompactConsultationInfo('),name);
 }
 assert.match(html,/function showSitAndReachInfo\(\) \{\s*openInfoModal\(/);
 assert.match(style,/#infoModal\.pap-compact-consultation-info \.modal-content \{[^}]*font-size:\.875rem/);
 assert.match(style,/#infoModal\.pap-compact-consultation-info #infoModalBody \{font-size:inherit/);
});
test('P20 R1D : le i maladies ne déclenche pas la fenêtre bleue, ancien mécanisme préservé',()=>{
 const source=html.match(/document.addEventListener\("pointerup", function\(e\) \{\s*const popup = document.getElementById\("infoPopup"\);[\s\S]*?\n\}\);/)[0];
 let pointer,opened=0,closed=0;
 const document={addEventListener:(type,fn)=>pointer=fn,getElementById:()=>({})};
 vm.runInNewContext(source,{document,showInfo:()=>opened++,closeInfoPopup:()=>closed++});
 const event=custom=>({target:{closest:()=>({classList:{contains:()=>custom},dataset:{info:'Aide'}})},preventDefault(){},stopPropagation(){}});
 pointer(event(true));assert.equal(opened,0);assert.equal(closed,1);
 pointer(event(false));assert.equal(opened,1);
});
test('P20 R1D : format compact non persistant, clic texte ferme sauf sélection, lien ou autre aide',()=>{
 const source=html.match(/function openInfoModal\(title, content, link = null, compact = false\) \{[\s\S]*?document.addEventListener\("click", papCloseCompactInfoOnTextClick\);/)[0];
 const classes=new Set(['hidden']),nodes={infoModal:{classList:{toggle:(k,on)=>on?classes.add(k):classes.delete(k),remove:k=>classes.delete(k)}},infoModalTitle:{},infoModalBody:{},infoModalLink:{style:{}}};
 let click,closed=0,popupClosed=0,selection=false;
 const document={getElementById:id=>nodes[id],addEventListener:(type,fn)=>click=fn};
 const ctx=vm.createContext({document,window:{getSelection:()=>({isCollapsed:!selection})},closeInfoPopup:()=>popupClosed++,closeInfoModal:()=>closed++});
 vm.runInContext(source,ctx);
 ctx.openCompactConsultationInfo('Titre','<b>Texte</b>','https://example.test');
 assert.equal(popupClosed,1);assert.ok(classes.has('pap-compact-consultation-info'));assert.equal(nodes.infoModalBody.innerHTML,'<b>Texte</b>');assert.equal(nodes.infoModalLink.href,'https://example.test');
 const event=(inside=true,link=false,defaultPrevented=false)=>({defaultPrevented,target:{closest:s=>s.startsWith('#infoModal')?inside:link}});
 click(event(true,true));assert.equal(closed,0);
 selection=true;click(event());assert.equal(closed,0);
 selection=false;click(event(false));click(event(true,false,true));assert.equal(closed,0);
 click(event());assert.equal(closed,1);
 ctx.openInfoModal('Autre aide','Autre texte');assert.ok(!classes.has('pap-compact-consultation-info'));assert.equal(nodes.infoModalLink.style.display,'none');
});

test('P22 : Masquer/Afficher en mode complet, sans modifier la saisie ni confirmer une absence',()=>{
 const {api,selectors,body}=setup(),g=group('specific'),positive={checked:true};selectors.set('#symptomes_checkbox',positive);
 body.classList.contains=k=>k==='pap-p22-full-mode';
 api.openGroup(g);assert.equal(g.toggle.textContent,'▾ Masquer');assert.equal(g.open,true);
 api.closeGroup(g,'return',false);assert.equal(g.toggle.textContent,'▸ Afficher');assert.equal(g.confirmed,false);
 assert.equal(positive.checked,true);assert.equal(g.summary.textContent,'Symptômes signalés');
 api.openGroup(g);assert.equal(g.toggle.textContent,'▾ Masquer');
 positive.checked=false;api.closeGroup(g,'return',false);assert.equal(g.confirmed,false);
 assert.equal(g.summary.textContent,'Non renseigné');
 body.classList.contains=()=>false;api.update(g);assert.equal(g.toggle.textContent,'▸ Compléter');
});

test('P22 R2bis : titres uniques, synthèses seulement repliées et absence sans changement de logique',()=>{
 const {api,values}=setup();
 for(const key of ['specific','chronic','treatment']){
  const g=group(key);api.update(g);assert.equal(g.summary.hidden,false);
  api.openGroup(g);assert.equal(g.summary.hidden,true);assert.equal(g.attrs['aria-checked'],'false');
  api.closeGroup(g,'return',false);assert.equal(g.summary.hidden,false);assert.equal(g.confirmed,false);
  api.openGroup(g);api.closeGroup(g,'validate',false);assert.equal(g.summary.hidden,false);assert.equal(g.attrs['aria-checked'],'true');
 }
 assert.equal((html.match(/class="pap-p20-duplicate-heading"/g)||[]).length,3);
 assert.match(style,/\.pap-p20-duplicate-heading \{display:none!important\}/);
 assert.doesNotMatch(script,/data-p20-action="return"/);
 assert.match(style,/\.pap-p20-toggle \{grid-column:4;grid-row:1;/);
 assert.match(style,/\.pap-p20-toggle \{grid-column:3;width:94px\}/);
});
