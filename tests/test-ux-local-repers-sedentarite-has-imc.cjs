'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(__dirname,'..'),html=fs.readFileSync(path.join(root,'medecin/generateur-crc/index.html'),'utf8').replace(/\r\n/g,'\n');
function fragment(a,b){const x=html.indexOf(a),y=html.indexOf(b,x+a.length);assert.ok(x>=0&&y>x,[a,b].join(' / '));return html.slice(x,y);}
let n=0;function test(label,fn){fn();n++;console.log('OK '+label);}
global.window=global;
require('../core/clinical-context/renderClinicalCognitiveMessageHtml.js');
require('../core/clinical-context/renderClinicalCognitiveUxHtml.js');
const item=(id,text,type='always')=>({knowledgeItemId:id,condition:{type},messages:{clinician:text,patient:''}});
const view={clinician:[{id:'general',title:'Général',items:[item('a','Repère A'),item('b','Repère B'),item('c','Repère C','clinicianCheck')]},{id:'strength',title:'Renfo',items:[item('d','Repère D','clinicianCheck')]}],orientationByArea:{rehabilitation:{id:'orientation.rehabilitation',title:'Rééducation',items:[item('arthrose-orientation-physiotherapy-before-activity-001','Spécial','clinicianCheck'),item('e','Autre','clinicianCheck')]}},patient:{id:'patientInformation',title:'Patient',items:[{knowledgeItemId:'patient-1',messages:{patient:'Texte patient'},condition:{type:'always'}}]}};
const render=(state,show=false)=>renderClinicalCognitiveUxHtml(view,{localRepers:state,showAllClinicalSituations:show,isQuickMode:true});
test('compteurs distincts et disponibles même si les repères à vérifier sont masqués',()=>{
 const h=render(new Map()).clinicianSectionHtmlById.general;
 assert.match(h,/pap-repers-count-always[^>]*>2<\/button>/);
 assert.match(h,/pap-repers-count-checks[^>]*>1<\/button>/);
 assert.match(h,/Repère A/);assert.doesNotMatch(h,/Repère C/);
 assert.doesNotMatch(render(new Map()).clinicianSectionHtmlById.strength,/pap-repers-count-always/);
});
test('ouverture locale indépendante et conservation des sections distinctes',()=>{
 const options=new Map([['general',{open:true,always:false,checks:true}]]);
 const out=render(options);
 assert.match(out.clinicianSectionHtmlById.general,/data-section-id="general" open/);
 assert.match(out.clinicianSectionHtmlById.general,/list-always" hidden/);
 assert.match(out.clinicianSectionHtmlById.general,/Repère C/);assert.match(out.clinicianSectionHtmlById.general,/pap-repers-collapse-mark/);
 assert.doesNotMatch(out.clinicianSectionHtmlById.strength,/Repère D/);
 assert.equal(render(new Map()).patientHtml,out.patientHtml);
 assert.doesNotMatch(out.patientHtml,/data-pap-local-repers/);
});
test('bandeau général, dérogation locale et repère arthrose niveau 1',()=>{
 assert.match(render(new Map(),true).clinicianSectionHtmlById.strength,/Repère D/);
 assert.doesNotMatch(render(new Map([['strength',{checks:false}]]),true).clinicianSectionHtmlById.strength,/Repère D/);
 const rehab=render(new Map()).orientationSectionHtmlByArea.rehabilitation;
 assert.match(rehab,/Spécial/);assert.doesNotMatch(rehab,/Autre/);
 assert.match(render(new Map([['orientation.rehabilitation',{checks:true}]])).orientationSectionHtmlByArea.rehabilitation,/Autre/);
});
class El {
 constructor(id='',value=''){this.id=id;this.value=value;this.checked=false;this.disabled=false;this.style={};this.handlers={};this.classList={add(){},remove(){},contains(){return false;}};}
 addEventListener(type,fn){this.handlers[type]=fn;}
 dispatchEvent(e){this.handlers[e.type]?.(e);return true;}
 replaceChildren(...opts){this.options=opts;this.value=opts[0]?.value??'';}
 closest(){return this;}
 getClientRects(){return [1];}
 focus(){this.focused=true;}
 scrollIntoView(){this.scrolled=true;}
 insertAdjacentElement(_,e){this.adjacent=e;}
 remove(){}
 compareDocumentPosition(other){return this.order<other.order?4:2;}
}
function context(document,extra={}){return vm.createContext({document,window:{},Option:class{constructor(text,value){this.text=text;this.value=value;}},Event:class{constructor(type,opts){this.type=type;this.bubbles=opts?.bubbles;}},Node:{DOCUMENT_POSITION_FOLLOWING:4},isImporting:false,isProgrammaticUpdate:false,...extra});}
test('sédentarité : quart d’heure, vide, zéro, 12h, >12h, import exact HH:MM/decimal et reset',()=>{
 const input=new El('canonical'),h=new El('papSedHeures'),m=new El('papSedMinutes');
 const c=context({querySelector:()=>input,getElementById:id=>id===h.id?h:m});
 vm.runInContext(fragment('function papSedAssisesValeur(raw)','        function initActivitePhysique()'),c);
 c.papSedAssisesInit();assert.equal(h.value,'');assert.equal(m.disabled,true);
 h.value='8';h.dispatchEvent({type:'change'});assert.equal(input.value,'8');m.value='30';m.dispatchEvent({type:'change'});assert.equal(input.value,'8.5');
 assert.equal(m.options.map(x=>x.value).join(','),'0,15,30,45');
 c.papSedAssisesSet('7:20');assert.equal(Number(input.value),7+20/60);assert.equal(h.value,'7');assert.equal(m.value,'20');
 c.papSedAssisesSet(6.75);assert.equal(m.value,'45');
 assert.equal(h.options.map(x=>x.value).join(','),',0,1,2,3,4,5,6,7,8,9,10,11,12,>12');
 h.value='12';h.dispatchEvent({type:'change'});assert.equal(input.value,'12');assert.equal(m.value,'0');assert.equal(m.disabled,true);
 h.value='>12';h.dispatchEvent({type:'change'});assert.equal(input.value,'>12');assert.equal(m.disabled,true);
 c.papSedAssisesSet('13:20');assert.equal(Number(input.value),13+20/60);assert.equal(h.value,'>12');assert.equal(m.disabled,true);
 c.papSedAssisesSet(12.25);assert.equal(input.value,'12.25');assert.equal(h.value,'>12');
 c.papSedAssisesSet('>12');assert.equal(input.value,'>12');
 h.value='0';h.dispatchEvent({type:'change'});assert.equal(input.value,'0');
 c.papSedAssisesSet(null);assert.equal(input.value,'');assert.equal(h.value,'');assert.equal(m.disabled,true);
 assert.equal(c.papSedAssisesValeur('25:00'),null);
});
test('sédentarité : catégorie dans le CR sans durée inventée',()=>{
 const c=context({});vm.runInContext('function phraseFor(p,e){let phrase="";'+fragment('// Sédentarité différenciée','if (e.sedentarite === "non_sedentaire")')+'return phrase;}',c);
 assert.match(c.phraseFor({heures_assises:">12"},{sedentarite:"sedentaire"}),/plus de 12 heures assises par jour/);
 assert.match(c.phraseFor({heures_assises:"13.5"},{sedentarite:"sedentaire"}),/environ 13.5 heures/);
 // Le seuil historique >7 h a été harmonisé sur >=7 h en R2c (validation médecin).
 vm.runInContext(fragment('function papSedAssisesStatut(heures)','function importPatientJSON(jsonText)'),c);
 assert.equal(c.papSedAssisesStatut(6.75),'non_sedentaire');
 assert.equal(c.papSedAssisesStatut(7),'sedentaire');
 assert.equal(c.papSedAssisesStatut(">12"),'sedentaire');
 assert.equal(c.papSedAssisesStatut(null),null);
});
test('HAS : aucun défilement passif, ordre DOM, nouvelle condition IMC, retour et interruption',()=>{
 const ids=['age_input','imc_fallback','rcv-container','niveau-container','niveau-vise-container','hasBlock','hasContent','refreshHAS'];
 const els=Object.fromEntries(ids.map((id,i)=>{const e=new El(id);e.order=i;return [id,e]}));
 const vals={},inputs={},visited=[];let analyzed=0;
 const doc={getElementById:id=>els[id]||null,querySelectorAll:s=>[inputs[s]||new El()],querySelector:s=>{const name=/name="([^"]+)"/.exec(s)?.[1];return vals[name]?{value:vals[name]}:null;},createElement:()=>new El()};
 const c=context(doc,{highlightMissing(){},clearHighlight(){},getImcCategoryForHAS:()=>vals.imc_condition||null,scrollToHASMissingField:id=>visited.push(id),buildClinicalModel:()=>({}),runHAS:()=>({}),displayHASRecommendations:()=>analyzed++});
 vm.runInContext(fragment('let papHasGuideActive=false','// =====================================\n// 🔒 HELPERS EXTRACTION FIABLE'),c);
 c.updateHAS();assert.deepEqual(visited,[]);
 c.papHasGuideStart();assert.deepEqual(visited,['age_input']);
 els.age_input.value='55';c.updateHAS();assert.equal(visited.at(-1),'rcv-container');
 vals.rcv='faible';c.updateHAS();assert.equal(visited.at(-1),'niveau-container');
 vals.niveau_actuel='inactif';c.updateHAS();assert.equal(visited.at(-1),'niveau-vise-container');
 vals.niveau_vise='eleve';c.updateHAS();assert.equal(visited.at(-1),'imc_fallback');
 vals.imc_condition='>=35';c.updateHAS();assert.equal(analyzed,1);assert.equal(els.hasBlock.scrolled,true);assert.equal(els.refreshHAS.focused,true);
 els.age_input.value='';c.papHasGuideStart();c.papHasGuideStop();const before=visited.length;els.age_input.value='53';c.updateHAS();assert.equal(visited.length,before);
});
test('IMC : provenance, correction, suppression, choix manuel, catégorie et import',()=>{
 const taille=new El('taille_input'),poids=new El('poids_input'),result=new El('imc_result'),fallback=new El('imc_fallback'),radio=new El('', '>=35'),low=new El('', '<35'),ob=new El(),alert=new El('papImcDiscordance');
 const els={taille_input:taille,poids_input:poids,imc_result:result,imc_fallback:fallback,papImcDiscordance:alert};
 const c=context({getElementById:id=>els[id],querySelectorAll:()=>[radio,low],querySelector:()=>ob});
 vm.runInContext(fragment('let papImcMesureQualifiante = false;',' function initGrossesse()'),c);
 c.initIMC();
 const change=(el,v)=>{el.value=v;el.dispatchEvent({type:'input'});el.dispatchEvent({type:'change',isTrusted:true});};
 const manual=v=>{ob.checked=v;ob.dispatchEvent({type:'change',isTrusted:true});};
 const click=el=>{el.checked=true;el.dispatchEvent({type:'click',isTrusted:true});};
 click(radio);assert.equal(ob.checked,true);click(low);assert.equal(ob.checked,false);
 change(taille,'163');change(poids,'77');assert.equal(ob.checked,true);change(poids,'57');assert.equal(ob.checked,false);assert.equal(alert.hidden,true);
 manual(true);assert.equal(alert.hidden,false);change(poids,'77');assert.equal(alert.hidden,true);change(poids,'57');assert.equal(ob.checked,true);assert.equal(alert.hidden,false);
 manual(false);change(poids,'77');assert.equal(ob.checked,true);manual(false);change(poids,'78');assert.equal(ob.checked,false);
 change(poids,'57');change(poids,'77');assert.equal(ob.checked,true);change(taille,'');assert.equal(ob.checked,false);
 change(taille,'200');change(poids,'100');assert.equal(ob.checked,true);change(poids,'99.9');assert.equal(ob.checked,false);
 c.isImporting=true;change(poids,'102');assert.equal(ob.checked,false);c.isImporting=false;
 assert.match(html,/papImcObesiteOrigine = null;\s*document.getElementById\("papImcDiscordance"\).hidden = true;/);
 assert.equal(fragment('function getPatientPathologyShortLabel(pathologyId)','function buildCRCPathoBloc').includes('obesite: "Surpoids / obésité"'),true);
});
test('raccordement clic local : ouverture indépendante, fermeture locale, réinitialisation globale',()=>{
 let handler,rendered=0,prevented=0;
 const section={dataset:{sectionId:'general'},open:false,closest:()=>null,getBoundingClientRect:()=>({top:100}),querySelector:s=>s.includes('always')?gray:s.includes('checks')?orange:null};
 const gray={dataset:{papRepersKind:'always'},classList:{contains:()=>false},getAttribute:()=>gray.expanded?'true':'false',closest:()=>section,focus(){}};
 const orange={...gray,dataset:{papRepersKind:'checks'},getAttribute:()=>orange.expanded?'true':'false'};
 const document={body:{classList:{contains:()=>false}},addEventListener:(type,fn)=>{handler=fn;},querySelectorAll:s=>s.includes('[open]')?(section.open?[section]:[]):[section],querySelector:()=>section};
 const c=context(document,{window:{getSelection:()=>null,scrollBy(){}},CSS:{escape:x=>x},renderClinicalCognitiveAidV2:()=>{rendered++;c.papRepersCaptureOpen();const state=vm.runInContext('papLocalRepers.get("general")',c);orange.expanded=state.checks??vm.runInContext('showAllClinicalSituations',c);gray.expanded=state.always!==false;}});
 vm.runInContext(fragment('let showAllClinicalSituations = false;','const consultationState = {'),c);
 vm.runInContext(fragment('function initClinicalSituationsToggle()','function escapeObjectiveEngagementTextV2'),c);
 c.initClinicalSituationsToggle();
 function click(kind){handler({target:{closest:s=>s==='[data-pap-repers-kind]'?(kind==='always'?gray:kind==='checks'?orange:null):s==='.pap-clinical-situations-toggle-button'&&kind==='global'?{}:null},preventDefault:()=>prevented++,stopPropagation(){}});}
 click('checks');assert.equal(section.open,true);assert.equal(orange.expanded,true);assert.equal(gray.expanded,false);assert.equal(prevented,1);
 click('checks');assert.equal(orange.expanded,false);assert.equal(gray.expanded,false);
 click('always');assert.equal(gray.expanded,true);assert.equal(orange.expanded,false);
 click('global');assert.equal(orange.expanded,true);click('global');assert.equal(orange.expanded,false);assert.equal(rendered,5);
});
console.log(n+' tests ciblés UX P18 OK');
