'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const html=fs.readFileSync(path.resolve(__dirname,'../medecin/generateur-crc/index.html'),'utf8');
const css=html.match(/<style id="papP20FinalConsultationStyles">([\s\S]*?)<\/style>/)[1];
const source=html.match(/<script id="papP20GeneralObjectivesView">([\s\S]*?)<\/script>/)[1];
function setup(){
 const values=['augmenter_ap','maintenir_ap','reduire_sedentarite','progresser_recommandations'];
 const fields=values.map(value=>({value,checked:false}));
 const elem=()=>{const events={},attrs={};return {textContent:'',getAttribute:k=>attrs[k],setAttribute:(k,v)=>attrs[k]=v,addEventListener:(k,fn)=>{(events[k]??=[]).push(fn)},fire:k=>(events[k]||[]).forEach(fn=>fn())}};
 const detail=elem();detail.querySelectorAll=sel=>{assert.equal(sel,'input[name="objectif_ap"]:checked');return fields.filter(f=>f.checked)};
 const summary=elem(),toggle=elem(),full=elem(),quick=elem(),direct=elem(),doc=elem();
 const nodes={papP20GeneralObjectivesDetail:detail,papP20GeneralObjectivesSummary:summary,papP20GeneralObjectivesToggle:toggle,papQuickModeBtn:quick,papFullModeBtn:full,papDirectModeBtn:direct};
 doc.getElementById=id=>nodes[id];let modeName="full";doc.body={classList:{contains:k=>k==="pap-p22-full-mode"&&modeName==="full"}};for(const [el,name] of [[full,"full"],[quick,"quick"],[direct,"direct"]])el.addEventListener("click",()=>{modeName=name});const window={};
 vm.runInNewContext(source,{document:doc,window});doc.fire('DOMContentLoaded');
 return {fields,summary,toggle,detail,full,quick,direct,refresh:window.papP20RefreshGeneralObjectivesSummary};
}
test('R5 : quatre valeurs historiques uniques, repli mode rapide et complet',()=>{
 assert.deepEqual([...html.matchAll(/<input\s+type="checkbox"\s+name="objectif_ap"\s+value="([^"]+)"/g)].map(m=>m[1]),['augmenter_ap','maintenir_ap','reduire_sedentarite','progresser_recommandations']);
 assert.match(css,/body:is\(\.pap-quick-mode,\.pap-p22-full-mode\) #papP20GeneralObjectivesHeading:has\(> #papP20GeneralObjectivesToggle\[aria-expanded="false"\]\) \+ #papP20GeneralObjectivesDetail \{display:none\}/);
 assert.match(css,/#papP20GeneralObjectivesToggle,#papP20GeneralObjectivesSummary \{display:none\}/);
 assert.match(html,/id="papObjectiveGeneralReferenceDetails"\s+class="pap-cognitive-ux-section pap-cognitive-ux-section-clinician"/);
 assert.doesNotMatch(source,/\.checked\s*=|\.value\s*=|dispatchEvent\(|updateHAS\(/);
});
test('R5 : résumé exact, aucune présélection, conservation après repli, changements de mode, import/reset',()=>{
 const {fields,summary,toggle,detail,full,quick,direct,refresh}=setup();
 assert.equal(toggle.getAttribute('aria-expanded'),'true');assert.equal(summary.textContent,'Non renseignés');assert.ok(fields.every(f=>!f.checked));
 toggle.fire('click');assert.equal(toggle.getAttribute('aria-expanded'),'false');assert.equal(toggle.textContent,'▸ Afficher');toggle.fire('click');
 fields[0].checked=true;fields[2].checked=true;detail.fire('change');
 assert.equal(summary.textContent,'Commencer / reprendre / augmenter l’AP · Réduire la sédentarité');
 toggle.fire('click');assert.equal(toggle.getAttribute('aria-expanded'),'false');
 for(const mode of [full,quick,direct,quick]){mode.fire('click');assert.deepEqual(fields.map(f=>f.checked),[true,false,true,false]);assert.equal(toggle.getAttribute('aria-expanded'),mode===full?'true':'false');}
 fields[1].checked=true;fields[3].checked=true;refresh();assert.match(summary.textContent,/Maintenir l’AP.*Progresser vers les repères HAS \/ OMS/);
 for(const f of fields)f.checked=false;refresh();assert.equal(summary.textContent,'Non renseignés');
 assert.match(html,/window\.papP20RefreshGeneralObjectivesSummary\?\.\(\)/);
 assert.match(fs.readFileSync(path.resolve(__dirname,'../medecin/generateur-crc/reset.js'),'utf8'),/updatePapQuickOptionalSummaries\(\)/);
});
test('R5 : analyse conditionnelle directe, décisions et actions historiques conservées',()=>{
 assert.match(html,/<div id="papObjectiveFunctionalLevel" class="sub-group pap-objectives-level" hidden>/);
 assert.match(html,/<div id="papQuickObjectiveFunctionalDetail">\s*<textarea\s+id="objectif_functional_analysis"/);
 assert.doesNotMatch(html,/papQuickObjectiveFunctional(?:Toggle|Summary)/);
 assert.match(html,/const visible = Boolean\(project.value.trim\(\) \|\| analysis.value.trim\(\)\)/);
 assert.match(html,/6\/ Consultation médicale d’AP préconisée :/);
 assert.match(html,/7\/ Épreuve d’effort préconisée :/);
 assert.match(css,/#toggleApaLimitationsPanel,#orientationApaToggleButton\) \{\s*margin:0 0 0 auto/);
});
test('R5 : restitution HAS, ordre et textes de recommandations conservés, bouton identique',()=>{
 const render=html.slice(html.indexOf('function displayHASRecommendations(reco)'),html.indexOf('/* =====================================',html.indexOf('function displayHASRecommendations(reco)')));
 const el={};const c=vm.createContext({document:{getElementById:id=>{assert.equal(id,'hasContent');return el;}},formatHASRecommendation:r=>r});
 vm.runInContext(render,c);
 c.displayHASRecommendations({cmap:['A'],pneumo:['B'],cardio:['C'],effort:['D'],bio:['E']});
 assert.match(el.innerHTML,/• A<br>• B<br>• C<br>• D<br>• E<br><em>À interpréter selon le contexte clinique\.<\/em>/);
 c.displayHASRecommendations({cmap:[],pneumo:[],cardio:[],effort:[],bio:[]});
 assert.match(el.innerHTML,/Aucune recommandation spécifique\.<br><em>À interpréter selon le contexte clinique\./);
 assert.equal((html.match(/id="refreshHAS"/g)||[]).length,1);assert.match(html,/refreshBtn\.addEventListener\("click", updateHAS\)/);
 assert.match(css,/#hasBlock > div:has\(> #refreshHAS\) \{margin:0 0 0 auto!important/);
});
