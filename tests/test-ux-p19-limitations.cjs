'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(__dirname,'..');
const html=fs.readFileSync(path.join(root,'medecin/generateur-crc/index.html'),'utf8');
const registry=fs.readFileSync(path.join(root,'core/clinical-context/functional-limitation-reference-registry.js'),'utf8');
const from=html.indexOf('const papFunctionalLevels ='),to=html.indexOf('function updateFunctionalWalkingTM6Aid()',from);
assert.ok(from>=0&&to>from);
const code=html.slice(from,to);
function fixture(){
 const hosts=Object.fromEntries(['Locomotor','Cerebral','Sensory','Pain'].map(x=>['functionalDimensions'+x,{}]));
 let confirmation=true,asks=0,updates=0;
 const c=vm.createContext({window:{confirm(){asks++;return confirmation}},document:{getElementById:id=>hosts[id],querySelectorAll:()=>[]},updateAPALimitationsCompactText(){updates++},Event:class {constructor(type,options){this.type=type;this.bubbles=options.bubbles}}});
 vm.runInContext(registry+'\n'+code,c);
 function group(values,key='locomotor'){
   const attrs=new Map(),toggle={textContent:'▸ Fonctions',setAttribute:(k,v)=>attrs.set(k,v),getAttribute:k=>attrs.get(k)};
   const body={hidden:true},status={};
   const buttons=['none','minimal','moderate','severe'].map(value=>({dataset:{papFunctionalGroupAction:value},setAttribute(k,v){this[k]=v}}));
   const rows=values.map(value=>{
     const row={value,querySelector(selector){
       if(selector.includes(':checked'))return this.value?{value:this.value}:null;
       if(selector.includes('value="none"'))return {get checked(){return row.value==='none'},set checked(v){if(v)row.value='none'}};
       throw Error(selector);
     }};
     return row;
   });
   const g={dataset:{papFunctionalGroup:key},querySelector(q){return q==='.pap-functional-group-toggle'?toggle:q==='.apa-functional-group-content'?body:q==='.apa-functional-group-status'?status:null},querySelectorAll(q){return q==='[data-pap-functional-group-action]'?buttons:rows}};
   c.document.querySelectorAll=()=>[g];
   return {g,rows,body,status,buttons,noneButton:buttons[0],values:()=>rows.map(r=>r.value)};
 }
 return {c,hosts,group,confirm:v=>confirmation=v,asks:()=>asks,updates:()=>updates};
}
test('13 dimensions, quatre radios historiques par dimension, textes des aides conservés, douleur unique',()=>{
 const {c,hosts}=fixture();c.renderFunctionalLimitationDimensions();
 const markup=Object.values(hosts).map(x=>x.innerHTML).join('');
 const reg=c.window.FUNCTIONAL_LIMITATION_REFERENCE_REGISTRY;
 const seen=[...markup.matchAll(/name="(functional_limitation_[^"]+)" value="([^"]+)"/g)].map(m=>m[1]+':'+m[2]);
 const expected=Object.entries(reg.groups).flatMap(([g,group])=>Object.keys(group.dimensions).flatMap(d=>['none','minimal','moderate','severe'].map(l=>'functional_limitation_'+g+'_'+d+':'+l)));
 assert.equal(expected.length,52);assert.deepEqual(seen,expected);
 assert.equal((markup.match(/data-pap-functional-help /g)||[]).length,13);
 for(const group of Object.values(reg.groups))for(const dimension of Object.values(group.dimensions))for(const ref of Object.values(dimension.referenceLevels))assert.ok(markup.includes(ref));
 assert.equal((hosts.functionalDimensionsPain.innerHTML.match(/data-functional-dimension-row=/g)||[]).length,1);
});
test('Aucune conserve le raccourci, cotation globale indépendante, déclic sans effacer le détail',()=>{
 const f=fixture(),g=f.group([null,null,'none',null,null]);
 f.c.updateFunctionalLimitationSummaries();assert.match(g.status.textContent,/1\/5/);assert.equal(g.noneButton['aria-pressed'],'false');
 f.c.papFunctionalGroupAction(g.g,'none');assert.deepEqual(g.values(),Array(5).fill('none'));
 assert.equal(g.body.hidden,true);assert.equal(f.updates(),1);assert.equal(f.asks(),0);
 assert.equal(g.noneButton['aria-pressed'],'true');assert.equal(g.status.textContent,'Aucune limitation');
 assert.equal(f.c.papReadFunctionalGroupRatings().locomotor,'none');
 f.c.papFunctionalGroupAction(g.g,'none');assert.equal(g.noneButton['aria-pressed'],'false');assert.equal(f.c.papReadFunctionalGroupRatings().locomotor,null);
 assert.deepEqual(g.values(),Array(5).fill('none'));
});
test('Minime/modérée/sévère : sélection ou déclic sans ouverture ni propagation, même groupe ouvert',()=>{
 const f=fixture(),g=f.group([null,'minimal','severe',null,null]);
 for(const open of [false,true])for(const [i,level] of ['minimal','moderate','severe'].entries()){
  f.c.papSetFunctionalGroupOpen(g.g,open);
  f.c.papFunctionalGroupAction(g.g,level);assert.equal(g.body.hidden,!open);
  assert.deepEqual(g.values(),[null,'minimal','severe',null,null]);
  assert.equal(f.c.papReadFunctionalGroupRatings().locomotor,level);
  assert.equal(g.buttons[i+1]['aria-pressed'],'true');
  assert.equal(g.buttons.filter(b=>b['aria-pressed']==='true').length,1);
  f.c.papFunctionalGroupAction(g.g,level);assert.equal(g.body.hidden,!open);
  assert.equal(f.c.papReadFunctionalGroupRatings().locomotor,null);
 }
 assert.match(g.status.textContent,/Appréciation médicale nécessaire/);
 assert.equal(f.asks(),0);
});
test('Aucune sur limitation existante exige confirmation ; annulation ne modifie ni état ni ouverture',()=>{
 const f=fixture(),g=f.group(['moderate',null,'none']);
 f.c.papFunctionalGroupAction(g.g,'severe');
 f.confirm(false);f.c.papFunctionalGroupAction(g.g,'none');assert.deepEqual(g.values(),['moderate',null,'none']);assert.equal(g.body.hidden,true);assert.equal(f.c.papReadFunctionalGroupRatings().locomotor,'severe');
 f.confirm(true);f.c.papFunctionalGroupAction(g.g,'none');assert.deepEqual(g.values(),['none','none','none']);assert.equal(f.asks(),2);assert.equal(f.c.papReadFunctionalGroupRatings().locomotor,'none');
});
test('Cotation détaillée indépendante et reset : aucune cote globale dérivée ; effacement explicite',()=>{
 const f=fixture(),g=f.group(['none','none']);f.c.updateFunctionalLimitationSummaries();assert.equal(g.noneButton['aria-pressed'],'false');
 f.c.papFunctionalGroupAction(g.g,'moderate');assert.equal(g.status.textContent,'Détail : aucune limitation');
 g.rows[0].value=null;f.c.updateFunctionalLimitationSummaries();assert.equal(f.c.papReadFunctionalGroupRatings().locomotor,'moderate');assert.match(g.status.textContent,/1\/2/);
 g.rows[1].value=null;f.c.updateFunctionalLimitationSummaries();assert.equal(g.status.textContent,'Détail non renseigné');
 f.c.papClearFunctionalGroupRatings();f.c.updateFunctionalLimitationSummaries();assert.equal(g.status.textContent,'Non renseignées');assert.equal(f.c.papReadFunctionalGroupRatings().locomotor,null);
 assert.match(html,/function closeAPALimitationsPanelAfterReset\(\)[\s\S]*?papClearFunctionalGroupRatings\(\)[\s\S]*?papSetFunctionalGroupOpen\(group,false\)/);
 assert.match(html,/limitationsFonctionnelles.forEach\([\s\S]*?papClearFunctionalGroupRatings\(\)/);
 assert.match(html,/functionalLimitations,\s*functionalGroupRatings,\s*functionalProfile,/);
});
test('Radio détail : clic initial conservé, deuxième clic souris ou Espace efface et notifie',()=>{
 const f=fixture(),events={},labelEvents={};let changes=0;
 const input={checked:false,closest:()=>({addEventListener:(k,fn)=>labelEvents[k]=fn}),addEventListener:(k,fn)=>events[k]=fn,dispatchEvent:e=>{assert.equal(e.type,'change');assert.ok(e.bubbles);changes++}};
 f.c.papEnableFunctionalRadioUncheck(input);
 labelEvents.pointerdown();input.checked=true;events.click();assert.equal(input.checked,true);assert.equal(changes,0);
 labelEvents.pointerdown();events.click();assert.equal(input.checked,false);assert.equal(changes,1);
 input.checked=true;events.keydown({key:' '});events.click();assert.equal(input.checked,false);assert.equal(changes,2);
});
test('Tableau et groupes raccordés aux localisations, aide marche/TM6 conservée, profil global distinct',()=>{
 assert.match(html,/id="papFunctionalTable"[\s\S]*?Fonction<\/span><span>Aucune<\/span><span>Minime<\/span><span>Modérée<\/span><span>Sévère/);
 assert.match(html,/id="papFunctionalBodyLocomotor" hidden>[\s\S]*?body-map-wrapper[\s\S]*?id="functionalDimensionsLocomotor"/);
 assert.match(html,/function initFunctionalWalkingTM6Aid\(\)[\s\S]*?functionalWalkingTM6Aid[\s\S]*?updateFunctionalWalkingTM6Aid\(\)/);
 assert.match(html,/data-functional-dimension="walking"\] \[data-pap-functional-reference="none"\]/);
 assert.match(html,/Les cotations détaillées constituent des repères et ne sont pas\s+agrégées automatiquement/);
 assert.doesNotMatch(html,/Non calculé automatiquement à partir des cotations ci-dessus/);
 assert.match(html,/input\[data-functional-limitation-radio\]\[data-functional-group="\$\{groupKey\}"\]\[data-functional-dimension="\$\{dimensionKey\}"\]:checked/);
});
test('Modèle clinique : groupe modéré distinct des 13 détails et du profil, absent après effacement',()=>{
 const f=fixture(),g=f.group([null,null,null,null,null]);
 const a=html.indexOf('function buildActivityConsiderationsFromDOM()'),b=html.indexOf('function buildActivityConsiderationsLegacyPresentation(',a);
 assert.ok(a>=0&&b>a);
 const details={'locomotor:walking':'severe'};
 f.c.document.querySelectorAll=q=>q==='[data-pap-functional-group]'?[g.g]:[];
 f.c.document.querySelector=q=>{
  const m=q.match(/data-functional-group="([^"]+)"\]\[data-functional-dimension="([^"]+)"/);
  return m&&details[m[1]+':'+m[2]]?{value:details[m[1]+':'+m[2]]}:null;
 };
 vm.runInContext(html.slice(a,b),f.c);
 f.c.papFunctionalGroupAction(g.g,'moderate');
 let model=f.c.buildActivityConsiderationsFromDOM();
 assert.equal(model.functionalGroupRatings.locomotor,'moderate');
 assert.equal(model.functionalLimitations.locomotor.walking,'severe');
 assert.equal(model.functionalLimitations.locomotor.neuromuscular,null);
 assert.equal(model.functionalProfile,null);
 assert.equal(model.selectionStatus,'selected');
 f.c.papFunctionalGroupAction(g.g,'moderate');
 model=f.c.buildActivityConsiderationsFromDOM();
 assert.equal(model.functionalGroupRatings.locomotor,null);
 assert.equal(model.functionalLimitations.locomotor.walking,'severe');
});
test('R3 : titre Douleur à chevron, seule aide historique et aucune cotation dupliquée',()=>{
 const {c,hosts}=fixture();c.renderFunctionalLimitationDimensions();
 const pain=hosts.functionalDimensionsPain.innerHTML;
 assert.match(pain,/class="pap-functional-group-toggle pap-functional-pain-title" data-pap-functional-help[^>]*aria-controls="functional_limitation_pain_pain_help"/);
 assert.match(pain,/pap-functional-pain-chevron[^>]*><\/span> 🔸 Douleur/);
 assert.equal((pain.match(/data-pap-functional-help /g)||[]).length,1);
 assert.doesNotMatch(pain,/class="info-icon"/);
 assert.equal((pain.match(/type="radio"/g)||[]).length,4);
 assert.match(html,/pap-functional-pain-title\[aria-expanded=true\] .pap-functional-pain-chevron::before \{content:"▾"\}/);
 const panel={hidden:true},attrs={'aria-controls':'functional_limitation_pain_pain_help','aria-expanded':'false'};
 const button={getAttribute:k=>attrs[k],setAttribute:(k,v)=>attrs[k]=v};
 c.document.getElementById=id=>id===attrs['aria-controls']?panel:null;
 c.papFunctionalSetHelp(button,true);assert.equal(panel.hidden,false);assert.equal(attrs['aria-expanded'],'true');
 c.papFunctionalSetHelp(button,false);assert.equal(panel.hidden,true);assert.equal(attrs['aria-expanded'],'false');
});
test('R3 : rappel unique des colonnes à la qualification locomotrice, indentation adaptative',()=>{
 const header='<div class="pap-functional-grid pap-functional-head pap-functional-subhead"><span>Qualification fonctionnelle</span><span>Aucune</span><span>Minime</span><span>Modérée</span><span>Sévère</span></div>';
 assert.equal(html.split(header).length,2);
 const start=html.indexOf('id="papFunctionalBodyLocomotor"');
 const loc=html.indexOf('id="functionalDimensionsLocomotor"');
 const map=html.indexOf('body-map-wrapper',start);
 assert.ok(start<map&&map<html.indexOf(header)&&html.indexOf(header)<loc);
 assert.match(html,/pap-functional-detail-row .pap-functional-name \{padding-left:var\(--pap-functional-indent\)\}/);
 assert.match(html,/margin:4px 5px 5px var\(--pap-functional-aid-indent\)/);
 assert.match(html,/--pap-functional-indent:50px;--pap-functional-aid-indent:64px/);
 assert.match(html,/--pap-functional-indent:12px;--pap-functional-aid-indent:24px/);
});

test('R4 : clic directement sur aide, sauf sélection de texte ou élément interactif',()=>{
 const {c}=fixture(),inside={},outside={};
 const panel={contains:node=>node===inside},plain={target:{closest:()=>null}},control={target:{closest:()=>({})}};
 assert.equal(c.papFunctionalHelpCanDismiss(plain,panel),true);
 assert.equal(c.papFunctionalHelpCanDismiss(control,panel),false);
 c.window.getSelection=()=>({isCollapsed:false,anchorNode:inside,focusNode:outside});
 assert.equal(c.papFunctionalHelpCanDismiss(plain,panel),false);
 c.window.getSelection=()=>({isCollapsed:false,anchorNode:outside,focusNode:inside});
 assert.equal(c.papFunctionalHelpCanDismiss(plain,panel),false);
 c.window.getSelection=()=>({isCollapsed:true,anchorNode:inside,focusNode:inside});
 assert.equal(c.papFunctionalHelpCanDismiss(plain,panel),true);
 c.window.getSelection=()=>({isCollapsed:false,anchorNode:outside,focusNode:outside});
 assert.equal(c.papFunctionalHelpCanDismiss(plain,panel),true);
 const listeners={},btnListeners={},attrs={'aria-controls':'help','aria-expanded':'false'};
 const aid={hidden:true,contains:()=>false,addEventListener:(type,fn)=>listeners[type]=fn};
 const button={getAttribute:k=>attrs[k],setAttribute:(k,v)=>attrs[k]=v,addEventListener:(type,fn)=>btnListeners[type]=fn};
 c.document.querySelectorAll=q=>q==='[data-pap-functional-help]'?[button]:[];
 c.document.getElementById=id=>id==='help'?aid:null;
 c.initFunctionalDimensionAccordion();
 btnListeners.click();assert.equal(aid.hidden,false);
 listeners.click(control);assert.equal(aid.hidden,false);
 listeners.click(plain);assert.equal(aid.hidden,true);assert.equal(attrs['aria-expanded'],'false');
});
test('R4 : profil compact, aide intacte, Effacer solidaire de Sévère, adaptations extensibles',()=>{
 assert.match(html,/infoPanel.addEventListener\("click",event=>\{\s*if \(papFunctionalHelpCanDismiss\(event,infoPanel\)\) setFunctionalProfileInfoOpen\(false\)/);
 assert.match(html,/#functionalProfileBlock \{margin-top:8px;padding:0;border:0\}/);
 assert.match(html,/class="pap-functional-profile-last">[\s\S]*?value="severe"[\s\S]*?id="clearFunctionalProfile"[\s\S]*?Effacer[\s\S]*?<\/span>/);
 assert.match(html,/#papFunctionalAdaptationsGroup \{margin:6px 0 8px\}/);
 assert.match(html,/#apa_exercise_adaptations \{[^}]*min-height:calc\(2lh \+ 14px\);field-sizing:content[^}]*resize:vertical/);
 assert.match(html,/id="apa_exercise_adaptations"\s+rows="2"/);
});
