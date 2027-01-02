'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const html=fs.readFileSync(path.resolve(__dirname,'../medecin/generateur-crc/index.html'),'utf8');
const a=html.indexOf('function updatePapQuickPastPracticeSummary()'),b=html.indexOf('function updatePapQuickOptionalSummaries()',a);
assert.ok(a>=0&&b>a);
function make(){
 const nodes={};
 for(const id of ['papQuickPastPracticeToggle','papQuickPastPracticeDetail','papQuickPastPracticeSummary','activities_past','activity_experience_comment','patient_activity_experience_imported']){
  const attrs=new Map(),classes=new Set(),events={};
  nodes[id]={value:'',dataset:{},classList:{toggle:(k,v)=>v?classes.add(k):classes.delete(k),contains:k=>classes.has(k)},getAttribute:k=>attrs.get(k),setAttribute:(k,v)=>attrs.set(k,v),addEventListener(k,f){(events[k]??=[]).push(f)},fire(k){for(const f of events[k]||[])f()}};
 }
 nodes.papQuickPastPracticeToggle.setAttribute('aria-expanded','false');
 const c=vm.createContext({document:{body:{classList:{contains:()=>false}},getElementById:id=>nodes[id]||null}});vm.runInContext(html.slice(a,b),c);
 c.initPapQuickPastPractice();c.initPapQuickPastPractice();c.setPapQuickPastPracticeOpen(false);
 return {n:nodes,c};
}
test('Un clic ouvre et ferme uniquement la pratique antérieure, sans dupliquer les écouteurs ni effacer les valeurs',()=>{
 const {n,c}=make(),button=n.papQuickPastPracticeToggle,detail=n.papQuickPastPracticeDetail;
 assert.equal(button.textContent,'▸ Compléter');assert.equal(detail.classList.contains('pap-past-practice-open'),false);
 button.fire('click');assert.equal(button.textContent,'▾ Masquer');assert.equal(detail.classList.contains('pap-past-practice-open'),true);
 n.activities_past.value='Natation';n.activity_experience_comment.value='Arrêt';detail.fire('input');
 button.fire('click');assert.equal(detail.classList.contains('pap-past-practice-open'),false);
 assert.equal(n.papQuickPastPracticeSummary.classList.contains('hidden'),false);
 button.fire('click');assert.equal(n.activities_past.value,'Natation');assert.equal(n.activity_experience_comment.value,'Arrêt');
 assert.equal(n.papQuickPastPracticeSummary.classList.contains('hidden'),true);
 c.setPapQuickPastPracticeOpen(false);assert.equal(n.activities_past.value,'Natation');
});
test('Résumé factuel incluant la réponse importée si aucun champ médecin renseigné ; disparition après reset',()=>{
 const {n,c}=make();
 assert.equal(n.papQuickPastPracticeSummary.classList.contains('hidden'),true);
 n.patient_activity_experience_imported.value='Réponse patient';c.updatePapQuickPastPracticeSummary();
 assert.equal(n.papQuickPastPracticeSummary.classList.contains('hidden'),false);
 n.patient_activity_experience_imported.value='';c.updatePapQuickPastPracticeSummary();
 assert.equal(n.papQuickPastPracticeSummary.classList.contains('hidden'),true);
});
test('CSS en consultation rapide et complète, contrôle local indépendant du bouton global et données existantes conservées',()=>{
 assert.match(html,/body:is\(\.pap-quick-mode,\.pap-p22-full-mode\) #papQuickPastPracticeDetail:not\(\.pap-past-practice-open\)\s*\{display:none!important\}/);
 assert.match(html,/id="papQuickPastPracticeToggle"\s+class="pap-quick-optional-toggle pap-quick-inline-toggle"\s+aria-expanded="false" aria-controls="papQuickPastPracticeDetail"/);
 assert.match(html,/if \(isQuickMode \|\| isFullMode\) setPapQuickPastPracticeOpen\(isFullMode\)/);
 const detail=html.slice(html.indexOf('id="papQuickPastPracticeDetail"'),html.indexOf('pap-ap-current-subtitle">'));
 for(const id of ['activities_past','activities_past_competition','activity_experience_comment','patient_activity_experience_imported'])assert.ok(detail.includes('id="'+id+'"'));
 assert.doesNotMatch(detail,/class="[^"]*pap-quick-ap-detail|id="niveau-container"/);
});
