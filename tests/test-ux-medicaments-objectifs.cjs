'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(__dirname,'..'), html=fs.readFileSync(path.join(root,'medecin/generateur-crc/index.html'),'utf8');
const registry=fs.readFileSync(path.join(root,'core/clinical-context/medication-vigilance-registry.js'),'utf8');
const section=(a,b)=>{const i=html.indexOf(a),j=html.indexOf(b,i+1);assert.ok(i>=0&&j>i,[a,b]);return html.slice(i,j)};
const funcs=section('function getConfirmedMedicationClassIds()','// PROTOTYPE UX — AIDE COGNITIVE CLINIQUE V2')+
 section('function getConfirmedMedicationVigilanceClasses()','function resetPhysicalTestsPanelAfterReset()')+
 section('function updatePapObjectiveFunctionalVisibility()','function initPapObjectiveTextareaAutosize()');
function node(id){
 const attrs=new Map(),events={},classes=new Set();
 return {id,hidden:false,textContent:'',value:'',checked:false,open:false,dataset:{},
  classList:{contains:k=>classes.has(k),add:k=>classes.add(k),remove:k=>classes.delete(k),toggle(k,v){if(v)classes.add(k);else classes.delete(k)}},
  setAttribute:(k,v)=>attrs.set(k,v),getAttribute:k=>attrs.get(k),addEventListener(k,f){(events[k]??=[]).push(f)},fire(k,e={}){for(const f of events[k]||[])f(e)},scrollIntoView(){this.scrolled=true},focus(){this.focused=true},querySelector(){return null},querySelectorAll(){return []}};
}
function fixture(){
 const ids=['traitementsActuels','medicationApaBlock','medicationApaClassContent','papMedicationNoDetection','papMedicationClassesToggle','papMedicationClassesSummary','papMedicationPrescriptionSummary','papMedicationPrescriptionReminder','papMedicationPrescriptionLink','papMedicationClassesPanel','papMedicationReturnPrescription','papPrescriptionSection','medication_vigilance_autre','medication_vigilance_autre_text','engagement_patient_goal','objectif_functional_analysis','papObjectiveFunctionalLevel','papObjectiveRetainedTitle','papQuickObjectiveFunctionalSummary'];
 const nodes=Object.fromEntries(ids.map(id=>[id,node(id)])),doc=node('document');let rows=[];
 nodes.medicationApaBlock.hidden=true;nodes.papMedicationClassesToggle.setAttribute('aria-expanded','false');
 for(const id of ['papMedicationPrescriptionReminder','papMedicationClassesSummary','papMedicationReturnPrescription'])nodes[id].hidden=true;
 Object.defineProperty(nodes.medicationApaClassContent,'innerHTML',{set(value){
  this.markup=value;
  rows=[...value.matchAll(/<input\s+type="checkbox"\s+class="medication-vigilance-class-checkbox"\s+name="medication_vigilance_class"\s+value="([^"]+)"\s*(checked)?/g)].map(m=>{const el=node(m[1]);el.value=m[1];el.checked=!!m[2];el.classList.add('medication-vigilance-class-checkbox');return el});
 }});
 doc.getElementById=id=>nodes[id]||null;doc.querySelectorAll=sel=>sel==='.medication-vigilance-class-checkbox:checked'?rows.filter(x=>x.checked):[];doc.body=node('body');
 const c=vm.createContext({window:{},document:doc});vm.runInContext(registry+'\n'+funcs,c);
 c.initMedicationApaPanel();
 const edit=v=>{nodes.traitementsActuels.value=v;nodes.traitementsActuels.fire('input')};
 const check=(id,v=true)=>{const row=rows.find(x=>x.value===id);assert.ok(row,id);row.checked=v;doc.fire('change',{target:row})};
 const other=(v,text='')=>{nodes.medication_vigilance_autre.checked=v;doc.fire('change',{target:nodes.medication_vigilance_autre});if(v){nodes.medication_vigilance_autre_text.value=text;nodes.medication_vigilance_autre_text.fire('input')}};
 return {nodes,doc,c,edit,check,other,rows:()=>rows};
}
test('Classes automatiquement probables, ouverture au nouveau résultat, résumé et lien après repli',()=>{
 const {nodes:n,c,edit,check,rows}=fixture();
 assert.equal(n.medicationApaBlock.hidden,true);assert.equal(n.papMedicationPrescriptionReminder.hidden,true);
 edit('Metformine 850 mg');assert.equal(n.medicationApaBlock.hidden,true);assert.equal(n.papMedicationPrescriptionReminder.hidden,true);
 edit('Bisoprolol 2,5 mg');assert.equal(n.medicationApaBlock.hidden,false);assert.equal(n.papMedicationPrescriptionReminder.hidden,false);
 assert.match(n.papMedicationPrescriptionSummary.textContent,/À confirmer/);assert.equal(rows().filter(x=>x.checked).length,0);
 assert.equal(c.getConfirmedMedicationVigilanceClasses().length,0);
 n.papMedicationClassesToggle.fire('click');assert.equal(n.medicationApaBlock.hidden,true);
 c.updateMedicationApaPanel();assert.equal(n.medicationApaBlock.hidden,true);
 n.papMedicationPrescriptionLink.fire('click');assert.equal(n.medicationApaBlock.hidden,false);assert.equal(n.papMedicationClassesPanel.scrolled,true);
 check('bradycardisants');assert.match(n.papMedicationClassesSummary.textContent,/Confirmées/);assert.doesNotMatch(n.papMedicationClassesSummary.textContent,/À confirmer/);
 assert.equal(c.getConfirmedMedicationVigilanceClasses()[0].source,'confirmed-by-physician');
 n.papMedicationClassesToggle.fire('click');edit('Bisoprolol 2,5 mg\nApixaban 5 mg');assert.equal(n.medicationApaBlock.hidden,false);
 assert.match(n.papMedicationPrescriptionSummary.textContent,/Confirmées.*À confirmer/);
 assert.equal(c.getConfirmedMedicationVigilanceClasses().length,1);
});
test('Cochage manuel sans texte, modes, autre classe et reset sans perte ni auto-confirmation',()=>{
 const {nodes:n,doc,c,edit,check,other}=fixture();
 doc.body.classList.add('pap-quick-mode');c.updateMedicationApaPanel();
 n.papMedicationClassesToggle.fire('click');check('statines');assert.equal(c.getConfirmedMedicationVigilanceClasses()[0].id,'statines');
 n.papMedicationClassesToggle.fire('click');c.updateMedicationApaPanel();
 assert.equal(c.getConfirmedMedicationVigilanceClasses().length,1);
 assert.equal(n.papMedicationPrescriptionReminder.hidden,false);
 doc.body.classList.remove('pap-quick-mode');c.updateMedicationApaPanel();assert.equal(c.getConfirmedMedicationVigilanceClasses().length,1);
 n.papMedicationPrescriptionLink.fire('click');other(true,'Autre fictive <test>');assert.match(n.papMedicationClassesSummary.textContent,/Autre fictive <test>/);
 edit('');assert.equal(c.getConfirmedMedicationVigilanceClasses().length,2);
 check('statines',false);other(false);assert.equal(n.papMedicationPrescriptionReminder.hidden,true);
 edit('Apixaban');check('anticoagulants-antiagregants');check('anticoagulants-antiagregants',false);
 n.traitementsActuels.value='';c.papResetMedicationPanelAfterReset();
 assert.equal(n.medicationApaBlock.hidden,true);assert.equal(n.papMedicationPrescriptionReminder.hidden,true);
 edit('Apixaban');assert.equal(n.medicationApaBlock.hidden,false);
});
test('R4 : un seul niveau, toutes les classes disponibles, aucune perte au repli',()=>{
 const {nodes:n,c,check,rows}=fixture();
 const ids=()=>rows().map(x=>x.value).sort();
 const expected=Array.from(c.window.MEDICATION_VIGILANCE_REGISTRY,x=>x.id).sort();
 assert.equal(n.medicationApaBlock.hidden,true);
 assert.deepEqual(ids(),expected);
 assert.doesNotMatch(n.medicationApaClassContent.markup,/<details|<summary|Afficher.*cocher les autres/);
 n.papMedicationClassesToggle.fire('click');assert.equal(n.medicationApaBlock.hidden,false);
 check('statines');assert.deepEqual(ids(),expected);assert.equal(c.getConfirmedMedicationVigilanceClasses().length,1);
 n.papMedicationClassesToggle.fire('click');assert.equal(n.medicationApaBlock.hidden,true);
 n.papMedicationClassesToggle.fire('click');assert.equal(n.medicationApaBlock.hidden,false);assert.equal(c.getConfirmedMedicationVigilanceClasses()[0].id,'statines');
});
test('R4 : retour contextuel, origine exacte, conservation des coches et retour de secours',()=>{
 const {nodes:n,c,edit,check}=fixture();
 const back=n.papMedicationReturnPrescription,link=n.papMedicationPrescriptionLink;
 assert.equal(back.hidden,true);
 back.fire('click');assert.equal(n.papPrescriptionSection.scrolled,undefined);
 n.papMedicationClassesToggle.fire('click');assert.equal(back.hidden,true);
 edit('Bisoprolol');check('bradycardisants');assert.equal(back.hidden,true);
 n.papMedicationClassesToggle.fire('click');assert.equal(n.medicationApaBlock.hidden,true);
 link.fire('click');assert.equal(n.medicationApaBlock.hidden,false);assert.equal(back.hidden,false);
 assert.equal(n.papMedicationClassesPanel.scrolled,true);
 check('statines');n.papMedicationClassesToggle.fire('click');assert.equal(back.hidden,false);
 back.fire('click');assert.equal(back.hidden,true);
 assert.equal(link.scrolled,true);assert.equal(link.focused,true);
 assert.equal(n.medicationApaBlock.hidden,true);assert.equal(c.getConfirmedMedicationVigilanceClasses().length,2);
 link.fire('click');assert.equal(back.hidden,false);
 edit('');check('bradycardisants',false);check('statines',false);
 assert.equal(n.papMedicationPrescriptionReminder.hidden,true);assert.equal(back.hidden,false);
 back.fire('click');assert.equal(back.hidden,true);
 assert.equal(n.papPrescriptionSection.scrolled,true);assert.equal(n.papPrescriptionSection.focused,true);
 edit('Apixaban');link.fire('click');assert.equal(back.hidden,false);
 n.traitementsActuels.value='';c.papResetMedicationPanelAfterReset();assert.equal(back.hidden,true);
});
test('Analyse et numérotation dépendent du projet OU de l’analyse conservée, indépendantes du mode',()=>{
 const {nodes:n,c}=fixture();
 c.updatePapQuickOptionalSummaries();assert.equal(n.papObjectiveFunctionalLevel.hidden,true);assert.equal(n.papObjectiveRetainedTitle.textContent,'2 — Objectifs retenus');
 n.engagement_patient_goal.value='   ';c.updatePapObjectiveFunctionalVisibility();assert.equal(n.papObjectiveFunctionalLevel.hidden,true);
 n.engagement_patient_goal.value='Randonnée';c.updatePapObjectiveFunctionalVisibility();assert.equal(n.papObjectiveFunctionalLevel.hidden,false);assert.match(n.papObjectiveRetainedTitle.textContent,/^3/);
 n.objectif_functional_analysis.value='Dénivelé';n.engagement_patient_goal.value='';c.updatePapQuickOptionalSummaries();assert.equal(n.papObjectiveFunctionalLevel.hidden,false);assert.equal(n.objectif_functional_analysis.value,'Dénivelé');
 n.objectif_functional_analysis.value='';c.updatePapQuickOptionalSummaries();assert.equal(n.papObjectiveFunctionalLevel.hidden,true);assert.match(n.papObjectiveRetainedTitle.textContent,/^2/);
});
test('Structure, saisie unique, aides autonomes et raccordement au reset réel',()=>{
 const at=id=>html.indexOf('id="'+id+'"');
 const rcv=html.indexOf('3/ Évaluation du RCV');
 assert.ok(at('traitementsActuels')<at('medicationApaBlock')&&at('medicationApaBlock')<rcv);
 assert.ok(at('papMedicationPrescriptionReminder')>at('papPrescriptionSection'));
 for(const id of ['medicationApaBlock','medication_vigilance_autre','medication_vigilance_autre_text','objectif_functional_analysis'])assert.equal(html.split('id="'+id+'"').length,2);
 for(const id of ['objectiveEngagementContextV2','clinicalObjectiveGuidanceV2','clinicalCognitiveObjectiveDiscussionV2'])assert.ok(at(id)>at('papObjectiveRetainedTitle'),id);
 assert.match(html,/id="papObjectiveFunctionalLevel"[^>]+hidden/);
 assert.match(html,/id="papMedicationPrescriptionReminder" hidden/);
 assert.match(html,/id="papMedicationReturnPrescription"[^>]+hidden/);
 assert.match(html,/projectForFunctionalVisibility.addEventListener\("input", updatePapObjectiveFunctionalVisibility\)/);
 assert.match(fs.readFileSync(path.join(root,'medecin/generateur-crc/reset.js'),'utf8'),/papResetMedicationPanelAfterReset\(\);/);
});

test('P19 R3 : message en ligne après le titre, visible uniquement sans classe principale',()=>{
 const {nodes:n,c,edit,check}=fixture();
 assert.match(html,/<strong>Classes à confirmer par le médecin :<\/strong>\s*<span id="papMedicationNoDetection" hidden>Aucune classe médicamenteuse repérée automatiquement\. Le médecin peut cocher manuellement une classe pertinente ci-dessous\.<\/span>/);
 assert.equal(n.papMedicationNoDetection.hidden,false);
 assert.doesNotMatch(n.medicationApaClassContent.markup,/Aucune classe médicamenteuse repérée automatiquement/);
 edit('Metformine');assert.equal(n.papMedicationNoDetection.hidden,false);
 edit('Bisoprolol');assert.equal(n.papMedicationNoDetection.hidden,true);
 check('bradycardisants');edit('');assert.equal(n.papMedicationNoDetection.hidden,true);
 check('bradycardisants',false);assert.equal(n.papMedicationNoDetection.hidden,false);
 c.window.MEDICATION_VIGILANCE_REGISTRY=[];c.updateMedicationApaPanel();
 assert.equal(n.papMedicationNoDetection.hidden,true);
 assert.match(n.medicationApaClassContent.markup,/Registre de classes médicamenteuses non disponible/);
});
