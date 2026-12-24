'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const html=fs.readFileSync(path.resolve(__dirname,'../medecin/generateur-crc/index.html'),'utf8');
const css=html.match(/<style id="papP20OrientationCompactStyles">([\s\S]*?)<\/style>/)[1];
const source=html.match(/<script id="papP20OrientationView">([\s\S]*?)<\/script>/)[1];
const card=html.slice(html.indexOf('id="papOrientationRetainedCard"'),html.indexOf('id="orientation_coordination_details"'));
test('R6 : vue compacte uniquement rapide et aide fermée, quatre vrais contrôles conservés avec libellés complets',()=>{
 assert.deepEqual([...card.matchAll(/name="orientation_framework"\s+value="([^"]+)"/g)].map(m=>m[1]),['rehabilitation','apa','supervisedOrdinaryAP','autonomousOrdinaryAP']);
 assert.deepEqual([...card.matchAll(/name="orientation_ap"\s+value="([^"]+)"/g)].map(m=>m[1]),['kine','ergo','psychomot']);
 for(const [full,short] of [
  ['Niveau 1 — Rééducation / réadaptation','Rééducation'],['Niveau 2 — Programme d’APA (enseignant APA)','APA'],
  ['Niveau 3 — AP ordinaire supervisée / sport-santé (éducateur sportif)','Sport-santé'],['Niveau 4 — AP ordinaire en autonomie','Autonomie']
 ])assert.ok(card.includes('>'+full+'</span><span class="pap-p20-orientation-short-label" aria-hidden="true" data-pap-label="'+short+'"></span>'));
 assert.match(css,/body\.pap-quick-mode \.pap-orientation-section:has\(#orientation_ap_toggle:not\(:checked\)\) #papOrientationRetainedCard \{\s*display:grid/);
 assert.match(css,/#papOrientationRetainedCard \.pap-p20-orientation-short-label \{display:none\}/);
 assert.match(css,/#papOrientationRetainedCard \.pap-p20-orientation-short-label::after \{content:attr\(data-pap-label\)\}/);
 assert.match(css,/@media\(max-width:600px\)[\s\S]*grid-template-columns:minmax\(0,1fr\)/);
});
test('R6 : professions affichées si rééducation OU professionnel retenu, alertes et coordination non masquées',()=>{
 assert.match(css,/#papOrientationRetainedCard:not\(:has\(input\[name="orientation_framework"\]\[value="rehabilitation"\]:checked,input\[name="orientation_ap"\]:checked\)\) #papP20OrientationProfessions \{display:none!important\}/);
 assert.match(css,/#papP20OrientationProfessions \{\s*order:1;flex:0 0 100%/);
 assert.match(css,/#orientationCoherencePanelT4,div:last-child\) \{grid-column:1\/-1\}/);
 assert.doesNotMatch(css,/(?:#orientationCoherencePanelT4|#orientation_coordination_details)[^{}]*\{[^}]*display:\s*none/);
 assert.match(html,/id="orientation_coordination_details"/);
 assert.match(html,/id="orientation_plan_details"/);
 assert.match(html,/Un relais vers un autre cadre peut être précisé si nécessaire\./);
});
test('R6 : synthèses et titres sur même ligne de base',()=>{
 assert.match(css,/#papP20GeneralObjectivesHeading \{align-items:baseline\}/);
 assert.match(css,/:is\(#apaLimitationsCompact,\.pap-orientation-heading\) \{align-items:baseline;margin-top:8px\}/);
 assert.match(css,/:is\(#apaLimitationsCompact,\.pap-orientation-heading\) > h2 \{margin-top:0;margin-bottom:0\}/);
});
function fixture(){
 const attrs=new Map([['aria-expanded','false']]),events={},calls=[];
 let quick=false,observeCb,ready;
 const detail={style:{display:'none'}},button={textContent:'▸ Aide au choix / critères détaillés',getAttribute:k=>attrs.get(k),parentElement:{scrollIntoView:o=>calls.push(['scroll',o.block])},focus:o=>calls.push(['focus',o.preventScroll]),click(){calls.push(['click']);const open=detail.style.display!=='block';detail.style.display=open?'block':'none';attrs.set('aria-expanded',String(open));button.textContent=open?'▾ Masquer':'▸ Aide au choix / critères détaillés';}},back={addEventListener:(k,fn)=>events[k]=fn};
 const doc={getElementById:id=>({orientationApaToggleButton:button,orientation_ap_subgroup:detail,papP20OrientationReturn:back}[id]),body:{classList:{contains:k=>k==='pap-quick-mode'&&quick}},addEventListener:(k,fn)=>ready=fn};
 class Observer{constructor(cb){observeCb=cb;}observe(){}}
 vm.runInNewContext(source,{document:doc,MutationObserver:Observer});ready();
 return {button,detail,calls,back:()=>events.click(),mode:q=>{quick=q;observeCb();},sync:()=>observeCb()};
}
test('R6 : libellé rapide sans changement de la commande historique; retour appelle uniquement le bouton existant',()=>{
 const x=fixture();assert.equal(x.button.textContent,'▸ Aide au choix / critères détaillés');
 x.mode(true);assert.equal(x.button.textContent,'▸ Aide au choix / Détailler');
 x.button.click();x.sync();assert.equal(x.button.textContent,'▾ Masquer');assert.equal(x.detail.style.display,'block');
 x.back();x.sync();assert.equal(x.detail.style.display,'none');assert.equal(x.button.textContent,'▸ Aide au choix / Détailler');assert.deepEqual(x.calls,[['click'],['click'],['scroll','start'],['focus',true]]);
 x.mode(false);assert.equal(x.button.textContent,'▸ Aide au choix / critères détaillés');
 x.mode(true);x.button.click();x.sync();x.mode(false);assert.equal(x.detail.style.display,'block');assert.equal(x.button.textContent,'▾ Masquer');
 assert.doesNotMatch(source,/\.checked\s*=|\.value\s*=|dispatchEvent\(|detail\.style\.display\s*=(?!=)/);
 assert.match(css,/#papP20OrientationReturnRow \{display:none\}/);
 assert.match(css,/body\.pap-quick-mode #papP20OrientationReturnRow \{display:flex/);
});
