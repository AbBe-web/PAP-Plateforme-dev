'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const read=f=>fs.readFileSync(path.resolve(__dirname,'..',f),'utf8');
const source=read('shared/pap-gpaq-numeric-menu.js');
function fixture(touch=false){
 const win={innerWidth:390,innerHeight:800,matchMedia:()=>({matches:touch}),addEventListener(){},Event:class{constructor(type,opts){this.type=type;Object.assign(this,opts)}}};
 function node(tag='div',kind){
  const events={},attrs={};
  const x={tag,dataset:kind?{papGpaqKind:kind}:{},children:[],style:{},hidden:false,isConnected:true,scrollTop:0,clientHeight:250,scrollHeight:700,value:'',rect:{left:100,right:210,top:200,bottom:244,width:110,height:44},
   addEventListener(k,f){(events[k]??=[]).push(f)},fire(k,e={}){for(const f of events[k]||[])f({target:x,preventDefault(){},stopPropagation(){},...e});},
   setAttribute(k,v){attrs[k]=v},getAttribute:k=>attrs[k],matches:s=>tag==='input'&&!!kind,
   contains(el){return x===el||x.children.some(child=>child.contains(el))},append(el){x.children.push(el)},replaceChildren(...list){x.children=list},
   get firstElementChild(){return x.children[0]},getClientRects(){return x.hidden?[]:[x.rect]},getBoundingClientRect(){return x.rect},
   closest:s=>s==='button'&&tag==='button'?x:null,focus(){doc.activeElement=x;root.fire('focusin',{target:x});doc.fire('focusin',{target:x})},blur(){root.fire('focusout',{target:x});doc.activeElement=null},
   dispatchEvent(e){x.fire(e.type);root.fire(e.type,{target:x});}
  };return x;
 }
 const doc=node('document');doc.defaultView=win;doc.createElement=tag=>node(tag);
 const root=node(), host=node(),d=node('input','days'),h=node('input','hours'),m=node('input','minutes');
 root.ownerDocument=doc;root.querySelectorAll=()=>[d,h,m];root.replaceChildren(d,h,m);const c=vm.createContext({});vm.runInContext(source,c);
 const api=vm.runInContext('PAPGpaqNumericMenu',c),controller=api.install(root,host),menu=host.children[0];
 const list=menu.children[0],rail=menu.children[1];
 const choose=value=>{const b=list.children.find(b=>b.dataset.value===value);assert.ok(b);menu.fire('click',{target:b});};
 return {api,root,host,doc,d,h,m,menu,list,rail,controller,choose,win};
}
const plain=x=>JSON.parse(JSON.stringify(x));
test('R5 : valeurs GPAQ exactement 1–7, 0–23 et 00–55 par cinq',()=>{
 const {api}=fixture();
 assert.deepEqual(plain(api.values('days')),['1','2','3','4','5','6','7']);
 assert.deepEqual(plain(api.values('hours')),Array.from({length:24},(_,i)=>String(i)));
 assert.deepEqual(plain(api.values('minutes')),Array.from({length:12},(_,i)=>String(i*5)));
});
test('R5 : un menu unique par surface, clic direct, frappe libre et sélection sans mutation préalable',()=>{
 const x=fixture();let input=0,commit=0;
 x.m.addEventListener('input',()=>input++);x.m.addEventListener('papgpaqcommit',()=>commit++);
 x.m.focus();assert.equal(x.menu.hidden,false);assert.equal(x.m.getAttribute('aria-expanded'),'true');assert.equal(x.m.value,'');assert.equal(commit,0);
 x.choose('15');assert.equal(x.m.value,'15');assert.equal(input,1);assert.equal(commit,1);assert.equal(x.menu.hidden,true);
 x.root.fire('click',{target:x.m});x.m.value='17';x.m.dispatchEvent(new x.win.Event('input'));assert.equal(x.menu.hidden,true);assert.equal(x.m.value,'17');assert.equal(commit,1);
 x.h.focus();assert.equal(x.menu.hidden,false);assert.equal(x.m.getAttribute('aria-expanded'),'false');assert.equal(x.host.children.length,1);
 x.choose('');assert.equal(x.h.value,'');x.h.focus();x.choose('0');assert.equal(x.h.value,'0');
});
test('R5 : fermeture extérieure et Échap, menu en haut si manque de place, retour sans menu persistant',()=>{
 const x=fixture();x.m.rect={left:100,right:210,top:720,bottom:764,width:110,height:44};
 x.m.focus();assert.equal(x.menu.style.top,'407px');assert.equal(x.menu.hidden,false);
 x.doc.fire('keydown',{target:x.m,key:'Escape'});assert.equal(x.menu.hidden,true);
 x.root.fire('click',{target:x.m});x.doc.fire('pointerdown',{target:x.host}); // host contient le menu : clic intérieur
 assert.equal(x.menu.hidden,true); // le host lui-même n'est pas le menu
 x.root.fire('click',{target:x.m});x.controller.close();assert.equal(x.menu.hidden,true);
});
test('R5 : tactile, choix du menu sans clavier, autre valeur libre sans validation implicite',()=>{
 const x=fixture(true);let n=0;x.m.addEventListener('papgpaqcommit',()=>n++);
 let blocked=false;x.root.fire('pointerdown',{target:x.m,preventDefault(){blocked=true;}});assert.equal(blocked,true);assert.equal(x.doc.activeElement,undefined);assert.equal(x.m.readOnly,true);
 const other=x.list.children.find(b=>b.dataset.manual==='1');assert.ok(other);x.menu.fire('click',{target:other});
 assert.equal(x.menu.hidden,true);assert.equal(x.doc.activeElement,x.m);assert.equal(x.m.readOnly,false);assert.equal(n,0);
 x.m.value='17';x.m.dispatchEvent(new x.win.Event('input'));assert.equal(x.m.value,'17');assert.equal(n,0);
});
test('R5 : tous les champs GPAQ, patient et médecin, sont monovaleur et raccordés au même portail',()=>{
 const p=read('patient/auto-evaluation/index.html'),m=read('medecin/generateur-crc/index.html');
 for(const [html,count] of [[p,17],[m,5]]){
  assert.equal((html.match(/<input[^>]*data-pap-gpaq-kind=/g)||[]).length,count);
  assert.match(html,/shared\/pap-gpaq-numeric-menu.js/);assert.match(html,/shared\/pap-gpaq-numeric-menu.css/);
  assert.doesNotMatch(html,/<select[^>]*id="(?:[dhm][1-6]|papP21Gpaq(?:Days|Hours|Minutes|SedHours|SedMinutes))Menu"/);
 }
});

test('R6 : liste verticale des heures avec témoin déplaçable, accès à 23 sans saisie',()=>{
 const x=fixture();x.h.focus();assert.equal(x.rail.hidden,false);
 assert.equal(x.list.children.length,25);
 x.rail.fire('pointerdown',{pointerId:1,clientY:440,button:0});
 x.rail.fire('pointermove',{pointerId:1,clientY:500});
 assert.equal(x.list.scrollTop,450);
 x.rail.fire('pointerup',{pointerId:1});
 x.choose('23');assert.equal(x.h.value,'23');
 x.m.focus();assert.equal(x.rail.hidden,true);
});

test('Composant numérique partagé : mode EVA historique indépendant de l’interface R5',()=>{
 const x=fixture();assert.deepEqual(plain(x.api.values('eva')),Array.from({length:11},(_,i)=>String(i)));
 x.m.dataset.papGpaqKind='eva';x.m.focus();x.choose('0');assert.equal(x.m.value,'0');
 x.m.focus();x.choose('10');assert.equal(x.m.value,'10');x.m.focus();x.choose('');assert.equal(x.m.value,'');
 x.m.focus();x.m.value='7';x.m.dispatchEvent(new x.win.Event('input'));assert.equal(x.m.value,'7');
 const unique=x.api.install(x.root,x.host,'papP22EvaNumericMenu');assert.equal(x.host.children[1].id,'papP22EvaNumericMenu');unique.close();
});
