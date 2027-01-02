"use strict";

// GPAQ : même principe que le portail de suggestions de prescription, sans dépendance
// aux modules de prescription. Une seule valeur par champ ; aucun calcul clinique ici.
const PAPGpaqNumericMenu = (() => {
  const values = kind => kind === "eva" ? Array.from({length:11},(_,i)=>String(i)) : kind === "days" ? Array.from({length:7},(_,i)=>String(i+1)) :
    kind === "hours" ? Array.from({length:24},(_,i)=>String(i)) :
    kind === "minutes" ? Array.from({length:12},(_,i)=>String(5*i)) : [];
  function install(root, host, menuId = "papGpaqNumericMenu") {
    const doc = root.ownerDocument, win = doc.defaultView;
    const touch = win.matchMedia("(max-width:767px) and (pointer:coarse)");
    const menu = doc.createElement("div");
    menu.id = menuId;
    menu.className = "pap-gpaq-numeric-menu";
    menu.hidden = true;
    menu.setAttribute("role","group");
    menu.setAttribute("aria-label","Suggestions numériques");
    const list=doc.createElement("div"), rail=doc.createElement("div"), thumb=doc.createElement("div");
    list.id=menu.id+"List";list.className="pap-gpaq-numeric-list";
    rail.className="pap-gpaq-scrollbar";rail.hidden=true;rail.tabIndex=0;
    rail.setAttribute("role","scrollbar");rail.setAttribute("aria-label","Défiler les heures");
    rail.setAttribute("aria-controls",list.id);rail.setAttribute("aria-orientation","vertical");
    thumb.className="pap-gpaq-scroll-thumb";rail.append(thumb);menu.append(list);menu.append(rail);
    host.append(menu);
    let drag=null;
    function scrollGeometry(){
      const height=list.clientHeight, max=Math.max(0,list.scrollHeight-height);
      const size=Math.min(height,Math.max(28,height*height/(list.scrollHeight||1)));
      return {height,max,size,travel:height-size};
    }
    function syncThumb(){
      const {height,max,size,travel}=scrollGeometry();
      rail.hidden=active?.dataset.papGpaqKind!=="hours"||!max||!height;
      rail.style.height=height+"px";thumb.style.height=size+"px";
      thumb.style.top=(max?travel*list.scrollTop/max:0)+"px";
      rail.setAttribute("aria-valuemin","0");rail.setAttribute("aria-valuemax",String(max));
      rail.setAttribute("aria-valuenow",String(Math.round(list.scrollTop||0)));
    }
    function dragTo(y){
      const {max,travel}=scrollGeometry();
      list.scrollTop=travel?Math.max(0,Math.min(max,(y-rail.getBoundingClientRect().top-drag.offset)*max/travel)):0;
      syncThumb();
    }
    rail.addEventListener("pointerdown",e=>{
      if(e.button!==undefined&&e.button!==0)return;
      e.preventDefault();const {size}=scrollGeometry();
      drag={id:e.pointerId,offset:e.target===thumb?e.clientY-thumb.getBoundingClientRect().top:size/2};
      rail.setPointerCapture?.(e.pointerId);dragTo(e.clientY);
    });
    rail.addEventListener("pointermove",e=>{if(drag?.id===e.pointerId)dragTo(e.clientY);});
    for(const event of ["pointerup","pointercancel","lostpointercapture"])rail.addEventListener(event,()=>{drag=null;});
    rail.addEventListener("keydown",e=>{
      const delta={ArrowDown:28,ArrowUp:-28,PageDown:list.clientHeight,PageUp:-list.clientHeight,Home:-Infinity,End:Infinity}[e.key];
      if(delta===undefined)return;e.preventDefault();
      list.scrollTop=Math.max(0,Math.min(scrollGeometry().max,list.scrollTop+delta));syncThumb();
    });
    list.addEventListener("scroll",syncThumb);
    let active = null, manual = null, suppressFocus = false;
    const field = el => el?.matches?.("input[data-pap-gpaq-kind]") && root.contains(el) && !el.disabled;
    function sync() {
      root.querySelectorAll("input[data-pap-gpaq-kind]").forEach(input=>{
        input.readOnly=touch.matches&&input!==manual;
        input.setAttribute("inputmode",input.readOnly?"none":"numeric");
      });
    }
    function endManual(){if(manual){manual=null;sync();}}
    function close() {
      if(active) active.setAttribute("aria-expanded","false");
      active = null; menu.hidden = true; drag=null;
    }
    function position() {
      if(!active) return;
      if(!active.isConnected || !active.getClientRects().length) { close(); return; }
      const r=active.getBoundingClientRect(), vv=win.visualViewport;
      const left=vv?.offsetLeft??0, top=vv?.offsetTop??0, width=vv?.width??win.innerWidth, height=vv?.height??win.innerHeight;
      const right=left+width, bottom=top+height;
      if(r.bottom<=top || r.top>=bottom || r.right<=left || r.left>=right) { close(); return; }
      const w=Math.min(Math.max(r.width,153),245,width-12);
      const x=Math.min(Math.max(left+6,r.left),right-w-6);
      const desired=Math.min(310,list.children.length*(touch.matches?40:27)+8);
      const below=bottom-r.bottom-9, above=r.top-top-9;
      const up=below<desired && above>below, h=Math.min(desired,up?above:below);
      if(h<28 || w<24) { close(); return; }
      Object.assign(menu.style,{left:x+"px",width:w+"px",maxHeight:h+"px",top:(up?r.top-h-3:r.bottom+3)+"px"});
      list.style.maxHeight=Math.max(0,h-8)+"px";syncThumb();
    }
    function show(input) {
      if(!field(input) || input===manual || suppressFocus) return;
      if(active===input && !menu.hidden) { position(); return; }
      close(); active=input;
      input.setAttribute("aria-controls",menu.id); input.setAttribute("aria-expanded","true");
      const buttons=values(input.dataset.papGpaqKind).map(value=>{
        const b=doc.createElement("button");b.type="button";b.dataset.value=value;
        b.textContent=input.dataset.papGpaqKind==="minutes"?value.padStart(2,"0"):value;return b;
      });
      // Vide et zéro restent distincts. Aucune valeur n'est validée par l'ouverture.
      const clear=doc.createElement("button");clear.type="button";clear.dataset.value="";clear.textContent="Effacer";buttons.push(clear);
      if(touch.matches){
        const other=doc.createElement("button");other.type="button";other.dataset.manual="1";other.textContent="Autre valeur…";buttons.push(other);
      }
      list.replaceChildren(...buttons); list.className="pap-gpaq-numeric-list"+(input.dataset.papGpaqKind==="hours"?" pap-gpaq-hours-list":""); menu.hidden=false; list.scrollTop=0; position();
    }
    function focusWithoutMenu(input) {
      suppressFocus=true;try{input.focus({preventScroll:true});}finally{suppressFocus=false;}
    }
    root.addEventListener("pointerdown",e=>{
      if(!touch.matches||!field(e.target)||e.target===manual)return;
      e.preventDefault();endManual();
      if(doc.activeElement!==e.target)doc.activeElement?.blur();
      show(e.target);
    });
    root.addEventListener("focusin",e=>show(e.target));
    root.addEventListener("click",e=>show(e.target));
    root.addEventListener("input",e=>{if(e.target===active)close();});
    root.addEventListener("focusout",e=>{if(e.target===manual)endManual();});
    menu.addEventListener("pointerdown",e=>{if(!touch.matches)e.preventDefault();});
    menu.addEventListener("click",e=>{
      const button=e.target.closest("button"),input=active;
      if(!button||!input||!field(input)||!input.isConnected)return;
      close();
      if(button.dataset.manual==="1"){manual=input;sync();input.focus();return;}
      if(!Object.hasOwn(button.dataset,"value"))return;
      input.value=button.dataset.value;
      if(!touch.matches)focusWithoutMenu(input);
      input.dispatchEvent(new win.Event("input",{bubbles:true}));
      if(input.isConnected)input.dispatchEvent(new win.Event("papgpaqcommit",{bubbles:true}));
    });
    doc.addEventListener("pointerdown",e=>{if(active&&e.target!==active&&!menu.contains(e.target))close();});
    doc.addEventListener("focusin",e=>{if(active&&e.target!==active&&!menu.contains(e.target))close();});
    doc.addEventListener("keydown",e=>{
      if(!active)return;
      if(e.key==="Escape"){const input=active;close();e.preventDefault();e.stopPropagation();focusWithoutMenu(input);}
      else if(e.key==="Enter"&&e.target===active)close();
      else if(e.key==="ArrowDown"&&e.target===active){e.preventDefault();list.firstElementChild?.focus();}
      else if(e.target!==rail&&menu.contains(e.target)&&["ArrowDown","ArrowUp"].includes(e.key)){
        e.preventDefault();(e.key==="ArrowDown"?e.target.nextElementSibling:e.target.previousElementSibling)?.focus();
      }
    },true);
    win.addEventListener("scroll",position,true);win.addEventListener("resize",position);
    touch.addEventListener?.("change",()=>{endManual();sync();close();});
    sync();
    win.visualViewport?.addEventListener("resize",position);
    win.visualViewport?.addEventListener("scroll",position);
    return {close(){close();endManual();},sync};
  }
  return Object.freeze({values,install});
})();
