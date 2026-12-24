'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),vm=require('node:vm'),{test}=require('node:test');
const html=fs.readFileSync(path.resolve(__dirname,'../medecin/generateur-crc/index.html'),'utf8');
const css=html.match(/<style id="papConsultationP19R2UxStyles">([\s\S]*?)<\/style>/)[1];
const cleanup=html.slice(html.indexOf('// P19-R2 : état du retour Orientation partagé'),html.indexOf('function initUI()'));
assert.match(cleanup,/function papOrientationT6ClearReturn\(\)/,'Le nettoyage doit être accessible hors initUI');
const nav=html.slice(html.indexOf('// P19-R2 : aller-retour volontaire'),html.indexOf('// T4.3 : mettre à jour Q2d'));
const render=html.slice(html.indexOf('function renderOrientationApaMissingInputsT6()'),html.indexOf('// T4.3 : simple projection du contrat'));
function fixture(){
 const calls=[],timers=new Map();
 let serial=0;
 function el(id,opts={}){
  return Object.assign({id,hidden:false,style:{},handlers:{},dataset:{},
   addEventListener(type,fn){this.handlers[type]=fn},
   click(){this.handlers.click?.()},scrollIntoView(){calls.push('scroll:'+id)},focus(){calls.push('focus:'+id)},
   getClientRects(){return this.hidden?[]:[{}]},compareDocumentPosition(){return 2}},opts);
 }
 const f=el('target-functional',{dataset:{papOrientationT6Target:'functional'}}),
       a=el('target-autonomy',{dataset:{papOrientationT6Target:'autonomy'}}),
       rf=el('back-functional',{hidden:true}),ra=el('back-autonomy',{hidden:true});
 const nodes={functionalProfileBlock:el('profile'),orientation_autonomy_u_block:el('autonomy'),
   orientation_ap_subgroup:el('subgroup',{style:{display:'block'}}),
   orientationLocalApaT44a:el('card'),papOrientationApaBenefitQuestion:el('question'),
   apaLimitationsPanel:el('panel',{hidden:true}),
   orientationApaMissingInputsT6:el('hint',{hidden:true,querySelector:s=>s.includes('functional')?f:a})};
 nodes.toggleApaLimitationsPanel=el('toggle-limit',{click(){nodes.apaLimitationsPanel.hidden=false;calls.push('open:profile')}});
 nodes.orientationApaToggleButton=el('toggle-orientation',{click(){nodes.orientation_ap_subgroup.style.display='block';calls.push('open:orientation')}});
 const selected={q2a:true,profile:false,autonomy:null};
 const document={getElementById:id=>nodes[id],querySelectorAll:s=>s.includes('-return')?[rf,ra]:[f,a],
  querySelector(s){
   if(s.includes('-return'))return s.includes('functional')?rf:ra;
   if(s.includes('orientation_apa_benefit_assessment'))return {checked:selected.q2a};
   if(s.includes('functional_profile'))return selected.profile?{value:'moderate'}:null;
   if(s.includes('orientation_autonomy_u'))return selected.autonomy?{value:selected.autonomy}:null;
  }};
 const context=vm.createContext({document,Node:{DOCUMENT_POSITION_FOLLOWING:4},
   window:{setTimeout(fn){timers.set(++serial,fn);return serial},clearTimeout(id){timers.delete(id)}}});
 vm.runInContext(cleanup+'\n'+nav+'\n'+render,context);
 const flush=()=>{for(const [id,fn] of [...timers]){timers.delete(id);fn()}};
 return {nodes,selected,context,f,a,rf,ra,calls,timers,flush,render:()=>context.renderOrientationApaMissingInputsT6(),clear:()=>context.papOrientationT6ClearReturn()};
}
test('P19 R2 : compacité locale, styles 1er lot préservés, boutons cachés au démarrage',()=>{
 assert.match(css,/label:has\(> input\[name="physical_chair_variant"\]\)\s*\{margin-block:0!important/);
 assert.match(css,/#papOrientationOrdinaryPreference label\s*\{margin-block:0!important/);
 assert.match(css,/#papOrientationApaLocalHeading\s*\{display:flex;flex-wrap:wrap/);
 assert.match(css,/\.pap-orientation-t6-nav\[hidden\]\s*\{display:none!important/);
 for(const type of ['functional','autonomy']){
  assert.equal((html.match(new RegExp('data-pap-orientation-t6-return="'+type+'" hidden','g'))||[]).length,1);
 }
});
test('Profil fermé : ouverture volontaire, retour temporaire, navigation et focus après délai',()=>{
 const x=fixture();x.render();x.f.click();
 assert.equal(x.nodes.apaLimitationsPanel.hidden,false);assert.equal(x.rf.hidden,false);assert.equal(x.ra.hidden,true);
 assert.equal(x.rf.textContent,"↓ Retour au bloc Orientation");assert.equal(x.timers.size,1);
 x.flush();assert.deepEqual(x.calls,['open:profile','scroll:profile','focus:back-functional']);
 x.rf.click();assert.equal(x.rf.hidden,true);assert.deepEqual(x.calls.slice(-2),['scroll:card','focus:card']);
 assert.deepEqual(x.selected,{q2a:true,profile:false,autonomy:null});
});
test('Autonomie : retour maintenu après re-rendu et disparition de la carte, ancre de repli',()=>{
 const x=fixture();x.selected.profile=true;x.render();assert.equal(x.f.hidden,true);assert.equal(x.a.hidden,false);
 x.a.click();assert.equal(x.ra.hidden,false);assert.equal(x.rf.hidden,true);assert.equal(x.ra.textContent,"Retour");
 x.selected.autonomy='partial';x.nodes.orientationLocalApaT44a.hidden=true;x.render();
 assert.equal(x.nodes.orientationApaMissingInputsT6.hidden,true);assert.equal(x.ra.hidden,false);
 x.ra.click();assert.equal(x.ra.hidden,true);assert.deepEqual(x.calls.slice(-2),['scroll:question','focus:question']);
 assert.equal(x.selected.autonomy,'partial');
});
test('Deux destinations successives : un seul bouton actif, minuterie annulée',()=>{
 const x=fixture();x.f.click();assert.equal(x.timers.size,1);x.a.click();
 assert.equal(x.rf.hidden,true);assert.equal(x.ra.hidden,false);assert.equal(x.timers.size,0);
 x.flush();assert.ok(!x.calls.includes('scroll:profile'));
 x.ra.click();assert.equal(x.ra.hidden,true);
});
test('Retour après fermeture manuelle de l’aide : réouverture volontaire et focus stable',()=>{
 const x=fixture();x.nodes.apaLimitationsPanel.hidden=false;x.f.click();
 x.nodes.orientation_ap_subgroup.style.display='none';x.rf.click();
 assert.deepEqual(x.calls.slice(-3),['open:orientation','scroll:card','focus:card']);
});
test('Reset/import : annulation du retour et des défilements en attente',()=>{
 const x=fixture();x.f.click();x.clear();x.flush();
 assert.equal(x.rf.hidden,true);assert.equal(x.ra.hidden,true);assert.equal(x.timers.size,0);
 assert.ok(!x.calls.includes('scroll:profile'));
 assert.match(html,/function resetOrientationPanelAfterReset\(\)\s*\{\s*papOrientationT6ClearReturn\(\)/);
 assert.match(html,/function importPatientJSON\(jsonText\)\s*\{\s*papOrientationT6ClearReturn\(\)/);
});
