'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const read=p=>fs.readFileSync(path.resolve(__dirname,'..',p),'utf8');
const html=read('medecin/generateur-crc/index.html'),css=read('css/style-global.css');
function slice(start,end){const a=html.indexOf(start),b=html.indexOf(end,a);assert.ok(a>=0&&b>a);return html.slice(a,b)}
function node(value=''){
 const cl=new Set(),attrs=new Map(),events={};
 return {value,checked:false,style:{},classList:{add:k=>cl.add(k),remove:k=>cl.delete(k),contains:k=>cl.has(k),toggle:(k,v)=>{const on=v===undefined?!cl.has(k):v;on?cl.add(k):cl.delete(k);return on}},getAttribute:k=>attrs.get(k),setAttribute:(k,v)=>attrs.set(k,v),addEventListener(k,f){(events[k]??=[]).push(f)},fire(k){for(const f of events[k]||[]) f.call(this)}};
}
test('R7 : le bouton du bloc 5 pilote la visibilité du stade, indépendamment du bloc AP',()=>{
 const groups=Object.fromEntries(['actif-subgroup','inactif-subgroup','month-subgroup','sixmois-subgroup','papQuickApDetailsToggle','papQuickMotivationToggle','papQuickMotivationDetail'].map(id=>[id,node()]));
 const radios=Object.fromEntries(Object.entries({niveau_actuel:['actif','inactif'],questionnaire:['GPAQ','Marshall'],actif_depuis:['plus_6_mois','moins_6_mois'],augmentation_deja_engagee:['oui','non'],ap_envisagee:['oui','non'],ap_6_mois:['oui','non'],sedentaire:['sedentaire','non_sedentaire']}).map(([k,vals])=>[k,vals.map(node)]));
 const body=node(),details=[node(),node()],apButton=groups.papQuickApDetailsToggle,button=groups.papQuickMotivationToggle;
 const doc={body,getElementById:id=>groups[id],querySelectorAll:s=>s==='.pap-quick-ap-detail'?details:radios[s.match(/name="([^"]+)"/)?.[1]]||[],querySelector:s=>s.includes(':checked')?radios[s.match(/name="([^"]+)"/)[1]].find(r=>r.checked):null};
 const c=vm.createContext({document:doc,isImporting:false});c.window=c;
 vm.runInContext(read('core/engagement/engagement-rules.js'),c);
 vm.runInContext(slice('function initActivitePhysique()','// 5-RENFO-02c2'),c);
 vm.runInContext(slice('function getStadeMotivation()','function getStadeMotivationPatient'),c);
 vm.runInContext(slice('  const apToggle =','// ÉVALUATION MOTIVATIONNELLE'),c);
 vm.runInContext(slice('  const motivationToggle =','// RÉSUMÉS FACTUELS'),c);
 c.initActivitePhysique();button.setAttribute('aria-expanded','false');apButton.setAttribute('aria-expanded','false');
 body.classList.add('pap-quick-mode');
 for(const id of ['actif-subgroup','inactif-subgroup','sixmois-subgroup'])assert.ok(!css.includes('body.pap-quick-mode:not(.pap-quick-show-ap-details) #'+id));
 function choose(name,value){const r=radios[name].find(r=>r.value===value);radios[name].forEach(x=>x.checked=x===r);r.fire('change')}
 function shown(id){return !groups[id].classList.contains('hidden')&&groups[id].style.display!=='none'&&(!body.classList.contains('pap-quick-mode')||groups.papQuickMotivationDetail.classList.contains('pap-quick-optional-open'))}
 choose('niveau_actuel','inactif');assert.equal(shown('inactif-subgroup'),false);
 apButton.fire('click');assert.equal(shown('inactif-subgroup'),false);assert.ok(details.every(d=>d.classList.contains('pap-quick-optional-open')));
 button.fire('click');assert.ok(shown('inactif-subgroup'));assert.ok(!shown('month-subgroup'));
 apButton.fire('click');assert.ok(shown('inactif-subgroup'));
 choose('augmentation_deja_engagee','non');assert.ok(shown('month-subgroup'));
 choose('ap_envisagee','non');assert.ok(shown('sixmois-subgroup'));
 choose('ap_6_mois','oui');const stage=c.getStadeMotivation();assert.ok(stage);
 button.fire('click');assert.ok(!shown('inactif-subgroup'));assert.equal(c.getStadeMotivation(),stage);
 button.fire('click');assert.ok(shown('sixmois-subgroup'));assert.equal(c.getStadeMotivation(),stage);
 assert.ok(radios.ap_6_mois[0].checked);
 choose('niveau_actuel','actif');assert.ok(shown('actif-subgroup'));assert.ok(!shown('inactif-subgroup'));
 choose('actif_depuis','plus_6_mois');assert.ok(c.getStadeMotivation());
 button.fire('click');body.classList.remove('pap-quick-mode');assert.ok(shown('actif-subgroup'));
});
test('Compacité limitée aux champs AP; visibilité conditionnelle et champs préservés',()=>{
 const style=slice('<style id="papApCompactUxStyles">','<style id="papObjectivesUxStyles">');
 assert.match(style,/#papSedentariteHoursRow\s*\{[^}]*flex-direction:row!important/);
 assert.match(style,/#papSedentariteHoursRow:not\(\.pap-quick-optional-open\)\s*\{display:none!important\}/);
 assert.match(style,/#papSedentariteHoursRow input\[name="heures_assises"\]\s*\{[^}]*width:90px[^}]*height:30px/);
 assert.match(style,/#activities_past,#activities_current\s*\{font-size:13px\}/);
 for(const id of ['activity_experience_comment','current_activity_experience_comment']){
  assert.match(html,new RegExp('id="'+id+'"[\\s\\S]*?rows="2"[\\s\\S]*?font-size:13px'));
 }
 assert.match(style,/#activities_past_competition:empty,#activities_current_competition:empty/);
 assert.match(html,/id="papSedentariteHoursRow" class="pap-quick-hide pap-quick-ap-detail"/);
});
