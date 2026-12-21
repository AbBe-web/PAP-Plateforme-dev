'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const html=fs.readFileSync(path.resolve(__dirname,'../medecin/generateur-crc/index.html'),'utf8');
const start=html.indexOf('function papSynchroniserAppelOrganisation('),end=html.indexOf('function initPapRenfoSynthesis()',start);
const c=vm.createContext({});vm.runInContext(html.slice(start,end),c);
function node(){const attrs=new Map(),events={};return {dataset:{},value:'',disabled:false,hidden:false,focused:0,hasAttribute:k=>attrs.has(k),setAttribute:(k,v)=>attrs.set(k,v),removeAttribute:k=>attrs.delete(k),toggleAttribute:(k,v)=>v?attrs.set(k,''):attrs.delete(k),getAttribute:k=>attrs.get(k),matches(sel){return sel===':disabled'&&this.disabled},closest(sel){return sel==='[hidden]'&&this.hidden},focus(){this.focused++},addEventListener(k,f){(events[k]??=[]).push(f)},fire(k,v={}){for(const f of events[k]||[])f(v)}}}
test('Neutre : clic ou clavier sur Tours/cycles, orange uniquement après sollicitation, pas de valeur imposée',()=>{
 const select=node(),wrap=node(),sync=(neutral=true,id='S1')=>c.papSynchroniserAppelOrganisation(select,wrap,neutral,id);
 sync();assert.ok(wrap.hasAttribute('data-pap-organisation-prompt'));assert.equal(wrap.getAttribute('tabindex'),'0');assert.ok(!select.hasAttribute('data-pap-organisation-needed'));
 wrap.fire('click');assert.ok(select.hasAttribute('data-pap-organisation-needed'));assert.equal(select.getAttribute('aria-invalid'),'true');assert.equal(select.value,'');assert.equal(select.focused,1);
 sync();assert.ok(select.hasAttribute('data-pap-organisation-needed'));sync(true,'S2');assert.ok(!select.hasAttribute('data-pap-organisation-needed'));
 let prevented=false;wrap.fire('keydown',{key:'Enter',preventDefault(){prevented=true}});assert.ok(prevented&&select.hasAttribute('data-pap-organisation-needed'));
 select.value='successive';select.fire('change');sync(false,'S2');assert.ok(!select.hasAttribute('data-pap-organisation-needed'));assert.ok(!wrap.hasAttribute('tabindex'));wrap.fire('click');assert.ok(!select.hasAttribute('data-pap-organisation-needed'));
 select.value='';sync(true,'S2');assert.ok(!select.hasAttribute('data-pap-organisation-needed'));select.disabled=true;wrap.fire('click');assert.ok(!select.hasAttribute('data-pap-organisation-needed'));select.disabled=false;wrap.hidden=true;wrap.fire('click');assert.ok(!select.hasAttribute('data-pap-organisation-needed'));
});
test('Les trois contrôleurs partagent le comportement, la CSS réutilise le marquage couleur et les aides existent',()=>{
 assert.equal([...html.matchAll(/papSynchroniserAppelOrganisation\(/g)].length,4);
 assert.match(html,/\[data-pap-organisation-prompt\] > input:disabled\{pointer-events:none\}/);
 assert.match(html,/select\[data-pap-organisation-needed\]\{border-color:#b85b08!important;background:#ffedcf!important/);
 for(const prefix of ['papSouplesse','papEquilibre'])for(const suffix of ['HelpCommonRestSeries','HelpCommonRestReps']){
  assert.ok(html.includes('id="'+prefix+suffix+'"'));assert.ok(html.includes('data-pv-help="'+prefix+suffix+'"'));
 }
 assert.match(html,/Récup\. entre séries/);assert.match(html,/8 répétitions = 7 intervalles/);
});
