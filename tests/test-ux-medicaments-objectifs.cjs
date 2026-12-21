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
 const ids=['traitementsActuels','medicationApaBlock','medicationApaClassContent','papMedicationClassesToggle','papMedicationClassesSummary','papMedicationPrescriptionSummary','papMedicationPrescriptionReminder','papMedicationPrescriptionLink','papMedicationClassesPanel','papMedicationReturnPrescription','papPrescriptionSection','medication_vigilance_autre','medication_vigilance_autre_text','engagement_patient_goal','objectif_functional_analysis','papObjectiveFunctionalLevel','papObjectiveRetainedTitle','papQuickObjectiveFunctionalSummary'];
 const nodes=Object.fromEntries(ids.map(id=>[id,node(id)])),doc=node('document');let rows=[],details=node('details');
 nodes.medicationApaBlock.hidden=true;nodes.papMedicationClassesToggle.setAttribute('aria-expanded','false');
 for(const id of ['papMedicationPrescriptionReminder','papMedicationClassesSummary'])nodes[id].hidden=true;
 Object.defineProperty(nodes.medicationApaClassContent,'innerHTML',{set(value){
  this.markup=value;details=node('details');
  rows=[...value.matchAll(/<input\s+type="checkbox"\s+class="medication-vigilance-class-checkbox"\s+name="medication_vigilance_class"\s+value="([^"]+)"\s*(checked)?/g)].map(m=>{const el=node(m[1]);el.value=m[1];el.checked=!!m[2];el.classList.add('medication-vigilance-class-checkbox');return el});
 }});
 nodes.medicationApaClassContent.querySelector=k=>k==='details'?details:null;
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
test('Compléter ouvre directement toutes les classes ; Masquer et réouverture préservent les saisies',()=>{
 const {nodes:n,c,check}=fixture();
 const details=()=>n.medicationApaClassContent.querySelector('details');
 assert.equal(n.medicationApaBlock.hidden,true);assert.equal(details().open,false);
 n.papMedicationClassesToggle.fire('click');assert.equal(n.medicationApaBlock.hidden,false);assert.equal(details().open,true);
 check('statines');assert.equal(details().open,true);assert.equal(c.getConfirmedMedicationVigilanceClasses().length,1);
 details().open=false;
 n.papMedicationClassesToggle.fire('click');assert.equal(n.medicationApaBlock.hidden,true);
 n.papMedicationClassesToggle.fire('click');assert.equal(details().open,true);assert.equal(c.getConfirmedMedicationVigilanceClasses()[0].id,'statines');
});
test('Navigation aller-retour : ouvre les deux niveaux, conserve les confirmations et revient à la prescription',()=>{
 const {nodes:n,c,edit,check}=fixture();
 edit('Bisoprolol');check('bradycardisants');
 const list=n.medicationApaClassContent.querySelector('details');
 assert.equal(list.open,false);
 n.papMedicationClassesToggle.fire('click');assert.equal(n.medicationApaBlock.hidden,true);
 n.papMedicationPrescriptionLink.fire('click');
 assert.equal(n.medicationApaBlock.hidden,false);assert.equal(list.open,true);
 assert.equal(n.papMedicationClassesPanel.scrolled,true);
 n.papMedicationReturnPrescription.fire('click');
 assert.equal(n.papPrescriptionSection.scrolled,true);assert.equal(n.papPrescriptionSection.focused,true);
 assert.equal(n.medicationApaBlock.hidden,false);assert.equal(c.getConfirmedMedicationVigilanceClasses()[0].id,'bradycardisants');
 check('statines');assert.equal(n.medicationApaClassContent.querySelector('details').open,true);
 n.papMedicationClassesToggle.fire('click');n.papMedicationReturnPrescription.fire('click');
 assert.equal(n.medicationApaBlock.hidden,true);assert.equal(c.getConfirmedMedicationVigilanceClasses().length,2);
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
 assert.match(html,/projectForFunctionalVisibility.addEventListener\("input", updatePapObjectiveFunctionalVisibility\)/);
 assert.match(fs.readFileSync(path.join(root,'medecin/generateur-crc/reset.js'),'utf8'),/papResetMedicationPanelAfterReset\(\);/);
});
