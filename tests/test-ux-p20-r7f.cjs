'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),vm=require('node:vm'),{test}=require('node:test');
const html=fs.readFileSync(path.resolve(__dirname,'../medecin/generateur-crc/index.html'),'utf8');
const ids=['papEnduranceHelpDeactivate','papRenfoHelpDeactivate','papSouplesseHelpExclude','papEquilibreHelpExclude','papRenfoHelpEffort','papRenfoHelpZones','papSouplesseHelpZones','papEquilibreHelpObjectives','papSedentariteHelp','papP20ResourcesHelp'];
test('R7F : dix textes simples uniques, sans liens, mêmes sources, palette et taille',()=>{
 const marked=[...html.matchAll(/<div\b[^>]*data-pap-simple-help>([^<]*)<\/div>/g)];
 assert.equal(marked.length,10);
 for(const id of ids){
  const source=marked.filter(m=>m[0].includes('id="'+id+'"'));
  assert.equal(source.length,1,id);assert.ok(source[0][1].trim());assert.doesNotMatch(source[0][1],/https?:|HAS/);
  assert.match(html,new RegExp('data-pv-help="'+id+'"'));
 }
 assert.match(html,/body > \.pv-renfo-help-portal\{[^}]*font:12px\/1\.4 system-ui,sans-serif/);
 assert.match(html,/body > \.pv-renfo-help-portal\[data-pap-simple-help\]\{background:#eff6ff;color:#1e3a8a/);
 assert.match(html,/\.pap-simple-help-close\{position:absolute;right:9px/);
});
test('R7F : gestionnaire réel isolé — clic texte/croix/dehors, alternance, Escape, sources restaurées, aide ordinaire préservée',()=>{
 const section=html.slice(html.indexOf('  let activeRenfoHelp=null;'),html.indexOf('  const souplesseHelpHost='));
 assert.ok(section.includes("activeRenfoHelp.closeButton=closeButton"));
 const listeners={},windowListeners={},nodes={},popups=[];
 let activeFocus,ordinaryPopupClosed=0;
 const parent={insertBefore(content){content.parentNode=this;},};
 const mk=(id,simple=false)=>{
  const attrs={},classes=new Set(),el={id,dataset:{},style:{},parentNode:parent,nextSibling:null,
   classList:{add:(...x)=>x.forEach(v=>classes.add(v)),remove:(...x)=>x.forEach(v=>classes.delete(v))},
   hasAttribute:k=>k==='data-pap-simple-help'&&simple,setAttribute:(k,v)=>attrs[k]=v,getAttribute:k=>attrs[k],
   contains:t=>t===el||t.parentNode===el,closest:()=>el,getClientRects:()=>[1],
   getBoundingClientRect:()=>({left:90,right:106,top:100,bottom:116,height:55}),
   removeAttribute:k=>{if(k==='style')el.style={};},focus:()=>{activeFocus=el;},
   append:child=>{child.parentNode=el;el.child=child;},remove:()=>{if(el.parentNode?.child===el)delete el.parentNode.child;el.parentNode=null;},
  };nodes[id]=el;return el;
 };
 const host={querySelectorAll:()=>buttons,contains:t=>buttons.includes(t),addEventListener:(k,fn)=>listeners.host=fn};
 const buttons=ids.concat('ordinary').map(id=>{mk(id,id!=='ordinary');const b=mk('trigger-'+id);b.dataset.pvHelp=id;return b;});
 const document={body:{append:el=>{el.parentNode=document.body;}},documentElement:{clientWidth:390},
  getElementById:()=>null,createElement:()=>mk('cross-'+popups.length),addEventListener:(k,fn)=>listeners[k]=fn};
 const window={innerHeight:900,addEventListener:(k,fn)=>windowListeners[k]=fn};
 const context={host,document,window,$:id=>nodes[id],closeInfoPopup:()=>ordinaryPopupClosed++,MutationObserver:class{observe(){}}};
 vm.runInNewContext(section,context);
 const open=b=>{listeners.host({target:b,preventDefault(){}});listeners.click({target:b});};
 const shut=b=>assert.equal(b.getAttribute('aria-expanded'),'false');
 for(const [i,id] of ids.entries()){
  const b=buttons[i],content=nodes[id];
  open(b);assert.equal(b.getAttribute('aria-expanded'),'true');assert.equal(content.parentNode,document.body);
  const x=content.child;assert.equal(x.textContent,'×');assert.equal(x.type,'button');assert.equal(x.getAttribute('aria-label'),'Fermer l’aide');
  if(i%3===0)listeners.click({target:content});
  if(i%3===1)listeners.click({target:x});
  if(i%3===2)listeners.pointerdown({target:{}});
  shut(b);assert.equal(content.parentNode,parent);assert.equal(content.child,undefined);
 }
 assert.equal(ordinaryPopupClosed,10);
 open(buttons[0]);open(buttons[1]);shut(buttons[0]);assert.equal(buttons[1].getAttribute('aria-expanded'),'true');
 listeners.keydown({key:'Escape'});shut(buttons[1]);assert.equal(activeFocus,buttons[1]);
 open(buttons[0]);open(buttons[0]);shut(buttons[0]);
 const b=buttons.at(-1),ordinary=nodes.ordinary;open(b);assert.equal(ordinary.child,undefined);listeners.click({target:ordinary});assert.equal(b.getAttribute('aria-expanded'),'true');listeners.pointerdown({target:{}});shut(b);
});
