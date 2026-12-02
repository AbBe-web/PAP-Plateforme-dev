// 7.4b-2 : contrôleur de présentation du Progressif rapide Renforcement.
// Aucun état métier parallèle : seules les saisies non appliquées et l'ouverture
// de la bulle sont locales. Les mutations passent par le modèle Progressif.
// P1c final : le bleu signale une saisie techniquement enregistrable et modifiée.
// Aucune mutation ni validation du plan lors du contrôle visuel.
// Réutiliser la fenêtre métier existante ; aucun état de progression parallèle.
function papRenfoDebutCible(c){return c?.semaineChangement??c?.fenetre?.debut??2;}
function papRenfoChoixDebut(r,ref,valeur,debut,ancien){
  const spec=PAP_RENFO_PROGRESSION_REGISTRE[ref.parametre],qual=['choix','texte'].includes(spec.type),h=papProgressionSemaines(papProgressionPlan(r)?.horizon);
  const choix={methode:'cible',cible:valeur};
  if(debut===''){if(ancien?.fenetre)choix.fenetre=ancien.fenetre;if(ancien?.semaineChangement)choix.semaineChangement=ancien.semaineChangement;else if(qual&&!ancien?.fenetre&&valeur!==papRenfoProgressionLireSource(r,ref).valeur&&valeur!==ancien?.cible)choix.semaineChangement=2;return choix;}
  const w=Number(debut||2);
  if(!Number.isSafeInteger(w)||w<2||w>2&&(!h.ok||w>h.semaines))throw Error('Début incompatible avec la durée du plan');
  if(qual){const src=papRenfoProgressionLireSource(r,ref);if(valeur!==src.valeur||ancien?.semaineChangement)choix.semaineChangement=w;}
  else if(w>2){choix.fenetre={debut:w,fin:h.semaines};}
  return choix;
}
function papRenfoSelectDebut(r,values){
  const h=papProgressionSemaines(papProgressionPlan(r)?.horizon),select=document.createElement('select');select.dataset.papProgressionDebut='';select.setAttribute('aria-label','Début de progression');
  const mixed=new Set(values).size>1;if(mixed)select.append(new Option('Divers — conserver',''));
  select.append(new Option('S2 (défaut)','2'));
  if(h.ok)for(let w=3;w<=h.semaines;w++)select.append(new Option('S'+w,String(w)));
  for(const w of new Set(values))if(w>2&&![...select.options].some(o=>o.value===String(w)))select.append(new Option('S'+w+' (hors horizon)',String(w)));
  select.value=mixed?'':String(values[0]??2);return select;
}
function papRenfoLigneDebut(select){const row=document.createElement('div'),label=document.createElement('label'),help=document.createElement('button');row.className='pv-progression-start-row';label.textContent='Début';help.type='button';help.className='pv-assist';help.dataset.pvHelp='papRenfoHelpProgressionDebut';help.setAttribute('aria-controls','papRenfoHelpProgressionDebut');help.setAttribute('aria-expanded','false');help.setAttribute('aria-label','Aide : Début de progression');help.textContent='i';label.append(' ',help);row.append(label,select);return row;}
function papRenfoOkSaisie(button,pret){button.dataset.papOkPret=String(!!pret);}
function papRenfoCiblesModifiees(r,demandes,options){
  try{return papProgressionModifierCibles({...r},demandes,options)===true;}catch(e){return false;}
}
// Déplacement uniquement si le nouveau contrôle nécessaire est hors de la zone visible.
function papRenfoVisibiliteMinimale(cible){
  if(!cible?.isConnected||!cible.getClientRects().length)return false;
  const vv=window.visualViewport,haut=vv?.offsetTop??0,bas=haut+(vv?.height??window.innerHeight),r=cible.getBoundingClientRect();
  if(r.top>=haut&&r.bottom<=bas)return false;
  cible.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'});return true;
}
// Conserver le repère visible avant/après un changement de présentation.
// Si le déclencheur disparaît, utiliser le contrôle équivalent de la vue d'arrivée.
function papRenfoGarderRepere(depart,action,arrivee=()=>depart,focus=false){
  const rect=depart?.getBoundingClientRect(),vv=window.visualViewport;
  const haut=vv?.offsetTop??0,bas=haut+(vv?.height??window.innerHeight);
  const visible=!!rect&&rect.height>0&&rect.bottom>haut&&rect.top<bas;
  const y=rect?.top;action();
  const cible=arrivee();if(!cible?.isConnected||!cible.getClientRects().length)return;
  if(focus)cible.focus({preventScroll:true});
  if(visible){const delta=cible.getBoundingClientRect().top-y;if(Math.abs(delta)>1)window.scrollBy({top:delta,behavior:'instant'});}
  if(visible||focus)papRenfoVisibiliteMinimale(cible);
}
function papRenfoInstallerProgressifRapide(host, {lireEtat,lireSeance,definirDetail,fermerMenus,menuSuggestions,ouvrirMenu,repositionnerMenu,lireNomExercice,suggestionsParametre,protegerDepart,syntheseInitiale,afficherExercicesProgression,replierExercicesProgression,actualiserFeedbackDosageCommun}) {
  const $=id=>host.querySelector('#'+id);
  const toggle=$('papRenfoProgressionToggle'),panel=$('papRenfoProgressionQuick');
  const horizon=$('papRenfoProgressionHorizon'),unite=$('papRenfoProgressionUnit'),info=$('papRenfoProgressionInfo');
  const modes=$('papRenfoProgressionModes');
  const horizonActions=$('papRenfoHorizonActions'),horizonFeedback=$('papRenfoHorizonFeedback'),horizonError=$('papRenfoProgressionHorizonError'),horizonClear=$('papRenfoHorizonClear');
  function horizonPending(){const h=papProgressionPlan(lireEtat())?.horizon;return horizon.value!==String(h?.valeur??'')|| (!!h&&unite.value!==h.unite);}
  function afficherHorizon(){horizon.dataset.pending=String(horizonPending());horizonClear.disabled=!papProgressionPlan(lireEtat())?.horizon&&!horizon.value;let pret=false;try{pret=!horizon.validity.badInput&&!!horizon.value.trim()&&papProgressionHorizon({...lireEtat()},{valeur:Number(horizon.value),unite:unite.value});}catch(e){}papRenfoOkSaisie($('papRenfoProgressionSetHorizon'),pret);}
  function ouvrirHorizon(){horizonActions.hidden=false;afficherHorizon();}
  function restaurerHorizon(){const h=papProgressionPlan(lireEtat())?.horizon;horizon.value=h?.valeur??'';unite.value=h?.unite??'semaines';afficherHorizon();}
  function terminerHorizon(message){papRenfoGarderRepere(horizon,()=>{restaurerHorizon();horizonActions.hidden=true;horizonError.textContent='';refresh();horizonFeedback.textContent=message;horizonFeedback.focus({preventScroll:true});});}

  let ouvert=false,detaille=false,simpleComplet=false,dernierProgressif='rapide',signatureHorizon=null,sequence=0;
  const simpleChevron=$('papRenfoSimpleChevron');
  const review=$('papRenfoProgressionReview'),reviewBody=$('papRenfoProgressionReviewBody'),reviewActions=$('papRenfoProgressionReviewActions'),reviewStatus=$('papRenfoProgressionReviewStatus'),validate=$('papRenfoProgressionValidate'),discard=$('papRenfoProgressionDiscardDrafts');
  let examen=null;
  const simpleValidate=$('papRenfoValidateSimple'),simpleStatus=$('papRenfoPlanStatusSimple'),objectifsSeuls=$('papRenfoObjectifsSeuls');
  let repliCalendrier=null, correctionCommune=null;
  const reviewAnchor=document.createComment('Position initiale examen Progressif');review.before(reviewAnchor);
  const champs=[],brouillons=new Map();
  const modeDuree=$('papRenfoDurationMode'),modeNote=$('papRenfoDurationModeNote');
  modeDuree.addEventListener('change',()=>{
    const r=lireEtat(),s=lireSeance(),old=papProgressionModeDuree(r,s.id),mode=modeDuree.value;
    if(!mode||saisiesEnCours().enCours){modeDuree.value=old??'';modeNote.textContent='Terminer les saisies avant de changer la source de durée.';return;}
    const plan=papProgressionPlan(r)?.seances.find(x=>x.seanceId===s.id);
    if((old||plan?.cibles.some(c=>!papProgressionModeAutorise(mode,c.reference.parametre))||plan?.calendrier)&&!window.confirm('Changer la source de durée de cette séance ? Les cibles et retouches incompatibles seront conservées mais non appliquées ; le calendrier devra être recalculé et examiné.')){modeDuree.value=old??'';return;}
    try{papProgressionModifierModeDuree(r,s.id,mode);refresh();}catch(e){modeDuree.value=old??'';modeNote.textContent=e.message;}
  });
  // Un seul éditeur de proximité au premier plan. Les autres saisies ouvertes
  // restent dans leur slot et peuvent être reprises ou appliquées ensemble.
  let champFlottant=null;
  function positionnerEditeur(){
    const c=champFlottant;if(!c?.editeur||!c.bouton.isConnected)return;
    const r=c.bouton.getBoundingClientRect(),vv=window.visualViewport;
    const left=vv?.offsetLeft??0,top=vv?.offsetTop??0,w=vv?.width??window.innerWidth,h=vv?.height??window.innerHeight;
    const margin=6,width=Math.min(340,Math.max(0,w-2*margin));
    if(!r.height||r.bottom<=top||r.top>=top+h||r.right<=left||r.left>=left+w){c.slot.style.visibility='hidden';return;}
    c.slot.style.visibility='visible';c.slot.style.width=width+'px';c.slot.style.maxHeight=Math.max(0,h-2*margin)+'px';
    // La saisie reste au niveau du déclencheur ; seulement la limite du viewport
    // impose un déplacement. Rien n'est ajouté à la grille de départ.
    const x=Math.max(left+margin,Math.min(r.left,left+w-width-margin));
    let y=Math.max(top+margin,Math.min(r.top,top+h-c.slot.offsetHeight-margin));
    // La commande collective reste accessible même lorsque la liste de choix
    // atteint le bas de l'écran. Préférer limiter la hauteur avant de déplacer
    // la ligne numérique ; ne jamais recouvrir le bouton Appliquer.
    const apply=$('papRenfoApplyCommon'),ar=apply?.getBoundingClientRect();
    if(c.editeur.options&&ar?.height&&ar.bottom>top&&ar.top<top+h&&ar.right>x&&ar.left<x+width&&y<ar.bottom&&y+c.slot.offsetHeight>ar.top){
      const room=ar.top-y-margin;
      if(room>=132)c.slot.style.maxHeight=room+'px';
      else if(ar.top-top>=c.slot.offsetHeight+2*margin)y=Math.max(top+margin,ar.top-c.slot.offsetHeight-margin);
      else if(top+h-ar.bottom>=c.slot.offsetHeight+2*margin)y=ar.bottom+margin;
      else {y=top+margin;c.slot.style.maxHeight=Math.max(0,ar.top-top-2*margin)+'px';}
    }
    c.slot.style.left=x+'px';c.slot.style.top=y+'px';
  }
  function premierPlan(c){
    if(champFlottant&&champFlottant!==c){champFlottant.slot.classList.remove('pv-editor-active');champFlottant.bouton.setAttribute('aria-expanded','false');}
    champFlottant=c;
    if(c){c.slot.classList.add('pv-editor-active');c.bouton.setAttribute('aria-expanded','true');positionnerEditeur();}
  }
  window.addEventListener('resize',positionnerEditeur);
  document.addEventListener('scroll',positionnerEditeur,{capture:true,passive:true});
  window.visualViewport?.addEventListener('resize',positionnerEditeur);
  window.visualViewport?.addEventListener('scroll',positionnerEditeur);
  // Les autres commandes et dépliages ne ferment pas une saisie en cours.
  // Le changement de champ change seulement le premier plan ; les brouillons
  // collectifs restent disponibles pour l'application groupée.
  function creerChamp(source,parametre,occurrenceId=null,seanceId=null){
    const slot=document.createElement('div'),bouton=document.createElement('button');
    slot.className='pv-progression-slot pv-editor-floating';slot.hidden=true;slot.id='papRenfoCible-'+(++sequence);slot.setAttribute('data-pap-progression-preparation','');
    bouton.type='button';bouton.className='pv-progression-trigger';bouton.hidden=true;bouton.setAttribute('data-pap-progression-preparation','');
    bouton.setAttribute('aria-controls',slot.id);bouton.setAttribute('aria-expanded','false');
    const depart=document.createElement('span');depart.className='pv-progression-start';
    const affichage=document.createElement('span');affichage.className='pv-progression-value';
    const chevron=document.createElement('span');chevron.textContent='▾';chevron.setAttribute('aria-hidden','true');
    const indicateur=document.createElement('span');indicateur.className='pv-progression-collective-info';indicateur.textContent='i';indicateur.setAttribute('aria-hidden','true');indicateur.hidden=true;
    bouton.append(depart,affichage,indicateur,chevron);source.before(bouton);
    (source.closest('.pv-dose-quick')||source.closest('.pv-dose-unit')||source.closest('.pv-suggest-wrap')||source).after(slot);
    const champ={source,slot,bouton,depart,affichage,indicateur,parametre,occurrenceId,seanceId,editeur:null};
    bouton.addEventListener('click',()=>{
      papRenfoGarderRepere(bouton,()=>{if(champ.editeur&&champFlottant===champ)fermer(champ,true);else if(champ.editeur){premierPlan(champ);const input=champ.editeur.input;if(!input.disabled){if(input.type==='number')ouvrirMenu(input);else input.focus({preventScroll:true});}}else ouvrir(champ);});
      if(champ.editeur&&!champ.editeur.input.disabled){const input=champ.editeur.input;papRenfoVisibiliteMinimale(champ.slot.querySelector('.pv-progression-edit-line'));if(input.type==='number')repositionnerMenu();}
    });
    champs.push(champ);return champ;
  }
  for(const [id,parametre] of [['papRenfoFrequency','seance.frequence'],['papRenfoDuration','seance.duree'],['papRenfoEffort','seance.intensite'],['papRenfoDoseRounds','organisation.rounds'],['papRenfoCircuitSeries','organisation.series'],['papRenfoCommonSeries','commun.series'],['papRenfoCommonReps','commun.reps'],['papRenfoCommonHold','commun.hold'],['papRenfoCommonTimed','commun.timedDuration']])creerChamp($(id),parametre);
  const individuels=new Set(['series','reps','hold','timedDuration','rightReps','leftReps','rightHold','leftHold','load','loadDetail']);
  function suspendre(c){
    if(c.editeur){const e=c.editeur;brouillons.set(papProgressionCle(e.ref),{signature:e.signature,cible:e.cible,raw:e.input.value,initial:e.initial,debut:e.debut.value,initialDebut:e.initialDebut,horizonSig:e.horizonSig,collectiveSig:e.signatureCollective,initialSelection:e.initialSelection,selection:selectionCollective(c.slot)});fermer(c,false,false);}
  }
  function retirerChamp(i){const c=champs[i];suspendre(c);c.source.classList.remove('pv-progression-masked');c.slot.remove();c.bouton.remove();champs.splice(i,1);}
  function nettoyerDynamiques(){for(let i=champs.length-1;i>=0;i--)if(champs[i].occurrenceId)retirerChamp(i);}
  function synchroniserDynamiques(s,visible){
    // Le champ rapide et le champ Adapter sont deux accès à la même référence.
    // Conserver leurs emplacements dans le renderer commun. Un seul brouillon
    // et un seul éditeur actif par référence (ouvrir/suspendre ci-dessous).
    const souhaites=new Map();
    if(visible&&s)for(const source of host.querySelectorAll('#papRenfoSelectedList [data-pap-dose-field]')){
      const key=source.dataset.papDoseField,row=source.closest('[data-pap-occurrence-id]');
      if(!individuels.has(key)||!row||row.dataset.papSeanceId!==s.id||!(source.getClientRects().length||champs.some(c=>c.source===source&&c.bouton.getClientRects().length)))continue;
      souhaites.set(source,{parametre:'exercice.'+key,occurrenceId:row.dataset.papOccurrenceId});
    }
    for(let i=champs.length-1;i>=0;i--){const c=champs[i];if(!c.occurrenceId)continue;
      if(souhaites.has(c.source)){souhaites.delete(c.source);continue;}retirerChamp(i);
    }
    for(const [source,c] of souhaites)creerChamp(source,c.parametre,c.occurrenceId,s.id);
  }
  const cible=(r,ref)=>papProgressionPlan(r)?.seances.find(s=>s.seanceId===ref.seanceId)?.cibles.find(c=>papProgressionCle(c.reference)===papProgressionCle(ref));
  const clesCommunes={ 'commun.series':['series'],'commun.reps':['reps','rightReps','leftReps'],'commun.hold':['hold','rightHold','leftHold'],'commun.rest':['rest'],'commun.restReps':['restReps'],'commun.timedDuration':['timedDuration']};
  const refsExercice=(r,s,item,parametre)=>(clesCommunes[parametre]||[]).map(k=>({seanceId:s.id,occurrenceId:item.occurrenceId,parametre:'exercice.'+k})).filter(ref=>['renseigne','non_renseigne'].includes(papRenfoProgressionLireSource(r,ref).etat));
  function refPour(champ,s){
    if(champ.occurrenceId)return {seanceId:champ.seanceId,parametre:champ.parametre,occurrenceId:champ.occurrenceId};
    // Accès collectif : référence du gabarit pour les gardes ; départ affiché dérivé des exercices.
    return {seanceId:s.id,parametre:champ.parametre};
  }
  // A8 : même résolution des références individuelles dans les deux modes.
  function choixCollectifs(r,s,parametre,reedition=false){
    return s.exercices.filter(item=>papProgressionExerciceInclus(r,s.id,item.occurrenceId)).map(item=>{
      const refs=refsExercice(r,s,item,parametre);
      const candidats=refs.filter(ref=>!cible(r,ref)||(reedition&&simple(cible(r,ref))));
      const proteges=candidats.filter(ref=>{
        const k=papProgressionCle(ref),d=brouillons.get(k);
        return (d&&(d.raw!==d.initial||d.debut!==d.initialDebut))||champs.some(c=>c.editeur&&papProgressionCle(c.editeur.ref)===k&&(c.editeur.input.value!==c.editeur.initial||c.editeur.debut.value!==c.editeur.initialDebut))||avance.hasDraft(k);
      });
      return {item,refs:candidats.filter(ref=>!proteges.includes(ref)),eligibles:refs.length,brouillons:proteges.length,protegees:refs.filter(ref=>cible(r,ref)&&!simple(cible(r,ref))).length};
    }).filter(x=>x.eligibles);
  }
  // Présentation dérivée des références individuelles éligibles, jamais de seconde cible commune stockée.
  function departCollectif(r,s,parametre){
    const refs=s.exercices.filter(e=>papProgressionExerciceInclus(r,s.id,e.occurrenceId)).flatMap(e=>refsExercice(r,s,e,parametre));
    const sources=refs.map(ref=>papRenfoProgressionLireSource(r,ref)),values=[...new Set(sources.filter(x=>x.etat==='renseigne').map(x=>x.valeur))];
    const missing=sources.filter(x=>x.etat==='non_renseigne');
    const names=[...new Set(missing.map(x=>{const e=s.exercices.find(e=>e.occurrenceId===x.reference.occurrenceId);return e?(lireNomExercice(e)||e.id):'Exercice';}))];
    return {valeur:values.length===1?values[0]:values.length>1?'Divers':null,info:[values.length>1?'Départs individuels différents.':'',missing.length?`${missing.length}/${refs.length} départ(s) non renseigné(s) : ${names.join(', ')}.`:''].filter(Boolean).join(' ')};
  }
  function resumeCollectif(r,s,parametre,depart){
    const groupes=s.exercices.filter(item=>papProgressionExerciceInclus(r,s.id,item.occurrenceId)).map(item=>refsExercice(r,s,item,parametre)).filter(refs=>refs.length);
    const refs=groupes.flat(),cibles=refs.map(ref=>cible(r,ref)).filter(Boolean);
    if(!cibles.length)return {valeur:'',info:''};
    const valeurs=new Set(cibles.map(c=>c.methode==='cible'?String(c.cible):null));
    const unique=valeurs.size===1&&!valeurs.has(null);
    const n=groupes.filter(refs=>refs.some(ref=>cible(r,ref))).length;
    const parts=[`${n}/${groupes.length} exercice(s) éligible(s) avec cible ; ${cibles.length}/${refs.length} paramètre(s) ciblé(s).`];
    if(n<s.exercices.length)parts.push('Seuls les exercices concernés par ce paramètre sont comptés.');
    if(!unique)parts.push('Cibles ou méthodes différentes selon les exercices.');const starts=new Set(cibles.map(papRenfoDebutCible));if(starts.size>1)parts.push('Débuts : Divers.');else if([...starts][0]>2)parts.push('Début S'+[...starts][0]+'.');
    if(cibles.some(c=>!simple(c)))parts.push('Modalités avancées présentes.');
    // Départ collectif dérivé dans refresh, sans écriture du gabarit.
    return {valeur:'→ '+(unique?[...valeurs][0]:'Divers'),info:parts.join(' ')};
  }
  // Retour visuel uniquement après une mutation effective. Les demandes inchangées ne déplient rien.
  function refsModifiees(r,demandes){
    const copie={...r};if(!papProgressionModifierCibles(copie,demandes))return [];
    return demandes.map(d=>d.reference).filter(ref=>ref.occurrenceId&&JSON.stringify(cible(r,ref)??null)!==JSON.stringify(cible(copie,ref)??null));
  }
  const selectionCollective=slot=>[...slot.querySelectorAll('.pv-progression-collectif input[type=checkbox]:checked:not(:disabled)')].map(x=>x.value);
  const signatureCollective=(r,options)=>JSON.stringify(options.map(o=>[o.item.occurrenceId,o.eligibles,o.brouillons,o.protegees,o.refs.map(ref=>[papProgressionCle(ref),papRenfoProgressionLireSource(r,ref).signature,cible(r,ref)??null])]));
  const selectionModifiee=(a,b)=>JSON.stringify(a??[])!==JSON.stringify(b??[]);
  const simple=c=>!c||c.reference.parametre!=='exercice.variante'&&c.methode==='cible'&&(!c.fenetre||c.fenetre.fin===papProgressionSemaines(papProgressionPlan(lireEtat())?.horizon).semaines);
  // Une séance retirée conserve son historique métier, hors du plan actif.
  const plansActifs=r=>(papProgressionPlan(r)?.seances??[]).filter(p=>r.seances.some(s=>s.id===p.seanceId));
  const statut={en_preparation:'En préparation',retenu:'Retenu',a_reexaminer:'À réexaminer'};
  function fermer(c,focus=false,effacerBrouillon=true){
    if(!c.editeur)return;
    if(effacerBrouillon)brouillons.delete(papProgressionCle(c.editeur.ref));
    if(c.slot.contains(document.activeElement))fermerMenus();
    if(champFlottant===c)premierPlan(null);c.slot.classList.remove('pv-editor-active');c.slot.removeAttribute('style');c.editeur=null;c.bouton.classList.remove('pv-editor-draft');c.bouton.title=c.bouton.getAttribute('aria-label')||'';c.slot.hidden=true;c.slot.replaceChildren();c.bouton.setAttribute('aria-expanded','false');
    if(focus&&c.bouton.getClientRects().length)c.bouton.focus({preventScroll:true});
    verifierExamen();
  }
  function fermerTous(){fermerMenus();for(const c of champs)suspendre(c);}
  function refresh(){
    const r=lireEtat(),s=lireSeance(),p=papProgressionPlan(r),actif=r.etat!=='desactive';
    if(!actif){ouvert=false;detaille=false;fermerTous();}
    const visible=ouvert&&actif;
    if(correctionCommune&&(!actif||visible||s?.id!==correctionCommune.seanceId))correctionCommune=null;
    actualiserFeedbackDosageCommun(visible);
    host.classList.toggle('pv-progression-active',visible);
    host.classList.toggle('pv-progression-simple-compact',visible&&!simpleComplet);
    simpleChevron.setAttribute('aria-expanded',String(simpleComplet));simpleChevron.setAttribute('aria-label',simpleComplet?'Replier Simple':'Déplier Simple — interface complète');simpleChevron.textContent=simpleComplet?'▾':'▸';
    host.classList.toggle('pv-progression-detailed',detaille&&actif);
    const progressif=visible||detaille,initialDetail=$('papRenfoDetailPanel').open;
    toggle.setAttribute('aria-pressed',String(progressif));toggle.setAttribute('aria-expanded',String(progressif));
    modes.hidden=true;
    const initialOuvert=actif&&!progressif&&initialDetail,progressionOuverte=actif&&progressif;
    for(const [id,selected] of [['papRenfoProgressionModeRapide',visible],['papRenfoProgressionModeDetaille',detaille],['papRenfoProgressionModeNormal',!progressif&&!initialDetail],['papRenfoDetailToggle',initialOuvert],['papRenfoBottomNormal',!progressif&&!initialDetail],['papRenfoBottomDetail',initialOuvert],['papRenfoBottomProgression',progressionOuverte]])$(id).setAttribute('aria-pressed',String(actif&&selected));
    for(const [id,expanded] of [['papRenfoDetailToggle',initialOuvert],['papRenfoBottomDetail',initialOuvert],['papRenfoBottomProgression',progressionOuverte]])$(id).setAttribute('aria-expanded',String(expanded));
    for(const [ids,expanded,nom] of [[['papRenfoDetailChevron','papRenfoBottomDetailChevron'],initialOuvert,'la vue détaillée'],[['papRenfoProgressionChevron','papRenfoBottomProgressionChevron'],progressionOuverte&&$('papRenfoAdvancedCalendar').open,'le calendrier hebdomadaire']])for(const id of ids){
      const b=$(id);b.setAttribute('aria-expanded',String(expanded));b.setAttribute('aria-label',(expanded?'Replier ':'Déplier ')+nom);b.textContent=expanded?'▾':'▸';
    }
    $('papRenfoBottomViews').hidden=!(initialOuvert||progressionOuverte);
    panel.hidden=!(visible||detaille);
    $('papRenfoProgressionAdvanced').hidden=!detaille;
    const sig=JSON.stringify(p?.horizon??null);
    if(sig!==signatureHorizon){signatureHorizon=sig;restaurerHorizon();horizonFeedback.textContent=p?.horizon?'Durée enregistrée':'';}
    afficherHorizon();
    synchroniserDynamiques(s,visible);
    const plan=s&&p?.seances.find(x=>x.seanceId===s.id);
    const state=plan&&papProgressionEtatSeance(r,s.id);
    modeDuree.value=s?papProgressionModeDuree(r,s.id)??'':'';modeDuree.disabled=!visible||!s;modeDuree.previousElementSibling.textContent=(r.seances.length>1&&s?(s.nom||'Séance '+(r.seances.indexOf(s)+1))+' — ':'')+'Durée de séance : source de progression';
    const suspended=plan?.ciblesSuspendues?.filter(c=>!papProgressionModeAutorise(plan.modeDuree,c.reference.parametre)).length??0;
    modeNote.textContent=(modeDuree.value==='souhaitee'?'Temps des exercices constants dans le Progressif.':modeDuree.value==='calculee'?'Durée totale dérivée, non modifiable dans le Progressif.':'À choisir avant le calcul ou la retenue des objectifs.')+(suspended?' · '+suspended+' cible(s) conservée(s), non appliquée(s).':'');
    info.textContent=plan?.cibles.length?`${plan.cibles.length} objectif(s) — ${statut[state.statut]}`:'';
    for(const champ of champs){
      const ref=s&&refPour(champ,s),spec=PAP_RENFO_PROGRESSION_REGISTRE[ref?.parametre||champ.parametre];
      const source=ref&&papRenfoProgressionLireSource(r,ref),c=ref&&cible(r,ref);
      const commun=ref?.parametre.startsWith('commun.');
      if(commun){const field=champ.source.closest('.pv-field');if(field){const pertinent=!s.exercices.length||s.exercices.some(item=>refsExercice(r,s,item,ref.parametre).length);field.toggleAttribute('data-pap-inapplicable',!pertinent);}}
      const displayed=champ.source.getClientRects().length>0||champ.bouton.getClientRects().length>0;
      const eligible=visible&&displayed&&source&&papProgressionParametreAutorise(r,ref)&&(!commun||!s.exercices.length||s.exercices.some(item=>refsExercice(r,s,item,ref.parametre).length))&&(!ref.occurrenceId||papProgressionExerciceInclus(r,ref.seanceId,ref.occurrenceId))&&['renseigne','non_renseigne'].includes(source.etat);
      const accessible=!!(visible&&displayed&&papProgressionParametreAutorise(r,ref)&&(eligible||c));
      if(champ.editeur&&(!accessible||papProgressionCle(champ.editeur.ref)!==papProgressionCle(ref)))suspendre(champ);
      champ.source.classList.toggle('pv-progression-masked',accessible);champ.bouton.hidden=!accessible;
      const depart=commun?departCollectif(r,s,ref.parametre):null;
      const proposed=commun?depart.valeur:source?.etat==='renseigne'?source.valeur:null;
      champ.depart.textContent=proposed==null?'—':String(proposed);
      const resume=commun?resumeCollectif(r,s,ref.parametre,proposed):null;
      champ.affichage.textContent=resume?resume.valeur:c?(c.methode==='cible'?'→ '+String(c.cible):'→ Incrément'):'';
      if(resume&&depart?.info)resume.info=[depart.info,resume.info].filter(Boolean).join(' ');
      champ.indicateur.hidden=!resume?.info;
      const description=commun?'Définir des cibles collectives':c?'Modifier la cible':'Définir une cible';
      const label=`${description} — ${spec.libelle} : ${champ.depart.textContent} ${champ.affichage.textContent}${resume?.info?' — '+resume.info:''}`;
      champ.bouton.title=champ.editeur?'':resume?.info||description;champ.bouton.setAttribute('aria-label',label);
      champ.bouton.classList.toggle('pv-editor-draft',!!champ.editeur);
      if(champ.editeur){const e=champ.editeur;const change=e.horizonSig!==JSON.stringify(p?.horizon??null)||e.signature!==source.signature||JSON.stringify(c??null)!==e.cible||e.options&&e.signatureCollective!==signatureCollective(r,choixCollectifs(r,s,ref.parametre,true));if(change){e.blocked=true;e.save.disabled=e.del.disabled=true;e.updateCollectif?.();papRenfoOkSaisie(e.save,false);e.error.textContent='Contexte modifié : fermer puis rouvrir cette cible pour la réexaminer.';}else e.updatePret?.();}
      if(accessible&&!champ.editeur&&brouillons.has(papProgressionCle(ref))&&!champs.some(x=>x.editeur&&papProgressionCle(x.editeur.ref)===papProgressionCle(ref)))ouvrir(champ,false);
    }
    if(!visible)fermerTous();
    // Les brouillons UI d’une séance explicitement retirée ne sont plus saisissables.
    // Les autres brouillons et toutes les données métier restent intacts.
    const ids=new Set(r.seances.map(s=>s.id));
    for(const k of brouillons.keys())if(!ids.has(JSON.parse(k).seanceId))brouillons.delete(k);
    avance.ecarterSeancesRetirees(ids);calendrier.ecarterSeancesRetirees(ids);
    $('papRenfoAdvancedCalendar').hidden=!visible;const titreCalendrier=$('papRenfoAdvancedCalendar').querySelector('[data-calendar-title]');titreCalendrier.textContent='Calendrier proposé'+(p?.horizon?' — '+p.horizon.valeur+' '+p.horizon.unite:'');
    if(visible)calendrier.render();else {$('papRenfoAdvancedCalendar').open=false;calendrier.leave();}
    simpleValidate.hidden=simpleStatus.hidden=objectifsSeuls.hidden=!visible;simpleValidate.textContent='Retenir le plan et calculer';
    if(visible){
      const row=simpleValidate.closest('.pv-dose-temporal');if(review.previousElementSibling!==row)row.after(review);
      if(!examen||examen.signature!==signatureExamen()||!examen.compactSimple)examiner(true,true);else verifierExamen();
    }else{
      if(review.previousSibling!==reviewAnchor)reviewAnchor.after(review);
      review.hidden=!detaille;
      if(!detaille)fermerExamen();else if(examen?.explicite)verifierExamen();else afficherRecapDirect();
    }
    actualiserSyntheses();
    protegerDepart(progressif);positionnerEditeur();afficherCorrection();
  }
  function ouvrir(champ,focus=true){
    fermerMenus();
    const r=lireEtat(),s=lireSeance();if(!ouvert||!s||r.etat==='desactive')return;
    const ref=refPour(champ,s),spec=PAP_RENFO_PROGRESSION_REGISTRE[ref.parametre],source=papRenfoProgressionLireSource(r,ref),c=cible(r,ref);
    const eligible=['renseigne','non_renseigne'].includes(source.etat);
    if(!papProgressionParametreAutorise(r,ref)||!eligible&&!c)return;
    // Les deux accès éventuels à une référence utilisent un seul brouillon.
    for(const autre of champs)if(autre!==champ&&autre.editeur&&papProgressionCle(autre.editeur.ref)===papProgressionCle(ref))suspendre(autre);
    const ancien=brouillons.get(papProgressionCle(ref));brouillons.delete(papProgressionCle(ref));
    const commun=ref.parametre.startsWith('commun.'),qualitatif=spec.type==='choix',textuel=spec.type==='texte';
    const optionsCollectives=commun?choixCollectifs(r,s,ref.parametre,true):null;
    const existantes=optionsCollectives?.flatMap(o=>o.refs.map(ref=>cible(r,ref)).filter(Boolean))??[];
    const valeurs=[...new Set(existantes.map(c=>c.cible))];
    const initial=valeurs.length>1?null:valeurs.length===1?valeurs[0]:c?.methode==='cible'?c.cible:!c&&source.etat==='renseigne'?source.valeur:null;
    const row=document.createElement('div');row.className='pv-progression-target-row';
    const label=document.createElement('label');label.textContent=commun?'Cibles':'Cible';
    const input=document.createElement(qualitatif?'select':'input');input.id=champ.slot.id+'-valeur';label.htmlFor=input.id;
    if(qualitatif)input.replaceChildren(new Option('—',''),...papRenfoProgressionChoix(ref.parametre).map(v=>new Option(v,v)));
    else{input.type=textuel?'text':'number';input.step=spec.type==='entier'?'1':'any';input.dataset.papProgressionSuggestions=JSON.stringify(textuel?[]:menuSuggestions(champ.source));}
    input.value=ancien?.raw??(initial==null?'':String(initial));row.append(label,input);
    if(!qualitatif&&!textuel){
      const steps=document.createElement('span');steps.className='pv-editor-steps';
      for(const delta of [-1,1]){const b=document.createElement('button');b.type='button';b.textContent=delta<0?'−':'+';b.setAttribute('aria-label',delta<0?'Diminuer la cible':'Augmenter la cible');b.dataset.papProgressionStep=String(delta);
        b.addEventListener('pointerdown',event=>event.preventDefault());
        b.addEventListener('click',()=>{if(input.disabled)return;const brut=input.value.trim(),v=brut===''?(spec.min??0):Number(brut)+delta;if(!Number.isFinite(v))return;const next=Math.min(spec.max??Number.MAX_SAFE_INTEGER,Math.max(spec.min??0,v));input.value=String(Math.round(next*1e6)/1e6);input.dispatchEvent(new Event('input',{bubbles:true}));positionnerEditeur();});steps.append(b);}
      row.append(steps);
    }
    const error=document.createElement('div');error.className='pv-progression-error';error.setAttribute('role','status');
    const actions=document.createElement('div');actions.className='pv-progression-actions';
    function action(texte,role){const b=document.createElement('button');b.type='button';b.textContent=texte;b.dataset.papProgressionAction=role;actions.append(b);return b;}
    const save=action('OK','save'),del=action('Effacer','delete'),cancel=action('Fermer','cancel');save.title='Enregistrer la cible';save.setAttribute('aria-label','Enregistrer la cible');
    const horizonSig=JSON.stringify(papProgressionPlan(r)?.horizon??null);const compatible=!ancien||(ancien.signature===source.signature&&ancien.cible===JSON.stringify(c??null)&&ancien.horizonSig===horizonSig);
    const autreBrouillon=avance.hasDraft(papProgressionCle(ref));
    const editable=eligible&&simple(c)&&compatible&&!autreBrouillon;
    input.disabled=save.disabled=!editable;del.disabled=!c||autreBrouillon;del.hidden=commun;
    error.textContent=autreBrouillon?'Saisie en cours dans Avancé.':!compatible?'Contexte modifié : fermer puis rouvrir cette cible.':!eligible?'Départ ou contexte indisponible.':!simple(c)?'Cible avec modalités particulières : modifier dans le calendrier.':source.etat==='non_renseigne'?'Départ non renseigné : calcul impossible.':'';
    const debut=papRenfoSelectDebut(r,commun?existantes.map(papRenfoDebutCible):[papRenfoDebutCible(c)]);if(ancien?.debut!==undefined)debut.value=ancien.debut;debut.disabled=!editable;
    const e={ref,debut,horizonSig,initialDebut:ancien?.initialDebut??debut.value,del,blocked:!compatible,signature:ancien?.signature??source.signature,cible:ancien?.cible??JSON.stringify(c??null),input,error,save,initial:ancien?.initial??input.value};champ.editeur=e;
    const line=document.createElement('div');line.className='pv-progression-edit-line';line.append(row,actions);champ.slot.replaceChildren(line,papRenfoLigneDebut(debut),error);
    if(commun){
      const options=optionsCollectives;e.options=options;e.signatureCollective=ancien?.collectiveSig??signatureCollective(r,options);if(e.signatureCollective!==signatureCollective(r,options))e.blocked=true;
      const group=document.createElement('div');group.className='pv-progression-collectif';group.setAttribute('role','group');group.setAttribute('aria-label','Exercices concernés');
      error.textContent=e.blocked?'Contexte modifié : fermer puis rouvrir ce dosage commun.':'Exercices concernés';
      const manque=document.createElement('div');manque.className='pv-progression-error';manque.setAttribute('role','status');e.manque=manque;
      for(const o of options){const l=document.createElement('label'),check=document.createElement('input'),txt=document.createElement('span');check.type='checkbox';check.value=o.item.occurrenceId;check.disabled=!o.refs.length;
        const actuelles=o.refs.map(ref=>cible(r,ref)).filter(Boolean);check.checked=!check.disabled&&(ancien?ancien.selection.includes(check.value):actuelles.length>0&&actuelles.length===o.refs.length);
        txt.textContent=(lireNomExercice(o.item)||o.item.id)+(actuelles.length?' — cible(s) : '+actuelles.map(c=>String(c.cible)+(papRenfoDebutCible(c)>2?' (S'+papRenfoDebutCible(c)+')':'')).join(' / '):'')+(actuelles.length&&actuelles.length<o.refs.length?' — autres cibles libres':'')+(o.brouillons?' — saisie protégée':'')+(o.protegees?' — modalités avancées protégées':'')+(o.refs.length&&o.refs.length!==o.eligibles?' — uniquement les paramètres disponibles':'');l.append(check,txt);group.append(l);}
      e.initialSelection=ancien?.initialSelection??[...group.querySelectorAll('input:checked:not(:disabled)')].map(x=>x.value);
      const avertissement=document.createElement('div');avertissement.className='pv-progression-error';avertissement.setAttribute('role','status');e.avertissement=avertissement;
      // La case Tous ne représente aucune occurrence ; elle n'agit que sur les choix libres.
      const allLabel=document.createElement('label'),all=document.createElement('input'),allText=document.createElement('span');
      allLabel.className='pv-progression-collectif-all';all.type='checkbox';all.dataset.papCollectiveAll='';allText.textContent='Tous les exercices éligibles';allLabel.append(all,allText);
      const libres=()=>[...group.querySelectorAll('input[type=checkbox]:not(:disabled)')];
      const update=()=>{const choix=libres(),n=choix.filter(x=>x.checked).length;all.disabled=!editable||e.blocked||!choix.length;all.checked=!!choix.length&&n===choix.length;all.indeterminate=n>0&&n<choix.length;save.disabled=e.blocked||!editable||!n;e.updatePret?.();};
      all.addEventListener('change',()=>{if(!all.disabled)for(const check of libres())check.checked=all.checked;update();verifierExamen();});
      champ.slot.append(allLabel,group,manque,avertissement);group.addEventListener('change',()=>{update();verifierExamen();});e.updateCollectif=update;update();
    }
    e.demandes=(live,refs)=>refs.map(reference=>{
      const old=cible(live,reference),raw=input.value.trim();if(!raw&&(!old||!e.options||debut.value===e.initialDebut||e.initial!==''))throw Error('Cible à renseigner');
      const valeur=raw?(qualitatif||textuel?input.value:Number(input.value)):old.cible;
      // Si le sélecteur n'a pas été modifié, conserver les débuts individuels existants.
      const d=debut.value===e.initialDebut&&old?'':debut.value;
      return {reference,choix:papRenfoChoixDebut(live,reference,valeur,d,old)};
    });
    e.updatePret=()=>{
      const live=lireEtat(),seance=lireSeance();
      const selection=e.options?new Set(selectionCollective(champ.slot)):null;
      const refs=selection?e.options.filter(o=>selection.has(o.item.occurrenceId)).flatMap(o=>o.refs):[ref];
      if(e.manque){const missing=refs.filter(reference=>papRenfoProgressionLireSource(live,reference).etat==='non_renseigne');const names=[...new Set(missing.map(reference=>{const item=seance?.exercices.find(x=>x.occurrenceId===reference.occurrenceId);return item?(lireNomExercice(item)||item.id):'Exercice';}))];e.manque.textContent=missing.length?'Départ non renseigné : '+names.join(', ')+'. Cible possible ; renseigner le départ en Détaillée avant calcul.':'';}
      const valide=editable&&!save.disabled&&!e.blocked&&seance?.id===ref.seanceId&&!avance.hasDraft(papProgressionCle(ref))&&papRenfoProgressionLireSource(live,ref).signature===e.signature&&JSON.stringify(cible(live,ref)??null)===e.cible&&(!e.options||signatureCollective(live,choixCollectifs(live,seance,ref.parametre,true))===e.signatureCollective)&&!input.validity.badInput&&(!!input.value.trim()||!!selection&&refs.every(reference=>cible(live,reference)))&&(!!selection||input.value!==e.initial||debut.value!==e.initialDebut);
      let demandes=[],pret=false;try{demandes=e.demandes(live,refs);pret=valide&&papRenfoCiblesModifiees(live,demandes);}catch(e){}papRenfoOkSaisie(save,pret);
      if(e.avertissement){const p=papProgressionPlan(live)?.seances.find(x=>x.seanceId===ref.seanceId);e.avertissement.textContent=pret&&(p?.retenueObjectifs||p?.retenueCalendrier)?'La modification nécessitera une nouvelle validation du plan progressif.':pret&&refs.some(reference=>cible(live,reference)&&String(cible(live,reference).cible)!==input.value)?'OK modifie les cibles existantes des exercices cochés.':'';}
    };
    debut.addEventListener('focus',fermerMenus);debut.addEventListener('change',()=>{e.updatePret();verifierExamen();positionnerEditeur();});input.addEventListener('input',()=>{e.updatePret();positionnerEditeur();});input.addEventListener('change',()=>{e.updatePret();positionnerEditeur();});e.updatePret();
    save.addEventListener('click',()=>{
      if(save.disabled)return;const r=lireEtat(),s=lireSeance();
      if(!s||s.id!==ref.seanceId||papProgressionCle(refPour(champ,s))!==papProgressionCle(ref)||avance.hasDraft(papProgressionCle(ref))||papRenfoProgressionLireSource(r,ref).signature!==e.signature||JSON.stringify(cible(r,ref)??null)!==e.cible){error.textContent='Contexte modifié : réexaminer la cible.';save.disabled=true;return;}
      try{if(!editable||e.blocked||input.validity.badInput||e.horizonSig!==JSON.stringify(papProgressionPlan(r)?.horizon??null)||!papProgressionParametreAutorise(r,ref))throw Error('Contexte non modifiable');
        if(e.options&&signatureCollective(r,choixCollectifs(r,s,ref.parametre,true))!==e.signatureCollective){error.textContent='Contexte modifié : réexaminer les exercices concernés.';save.disabled=true;return;}
        const selection=e.options?new Set(selectionCollective(champ.slot)):null;
        const refs=selection?e.options.filter(o=>selection.has(o.item.occurrenceId)).flatMap(o=>o.refs):[ref];if(!refs.length)throw new Error();
        const demandes=e.demandes(r,refs);const hw=papProgressionSemaines(papProgressionPlan(r)?.horizon);if(debut.value!==e.initialDebut&&hw.approximatif&&!window.confirm('Horizon en mois : '+hw.semaines+' semaines environ. Confirmer le début choisi ?'))return;
        if(e.options&&papRenfoCiblesModifiees(r,demandes)){
          const plan=papProgressionPlan(r)?.seances.find(x=>x.seanceId===ref.seanceId);
          if((plan?.retenueObjectifs||plan?.retenueCalendrier)&&!window.confirm('Modifier les cibles sélectionnées ? Le plan progressif de cette séance devra être revalidé. La prescription initiale et les retouches sont conservées.'))return;
        }
        const modifiees=refsModifiees(r,demandes);
        papProgressionModifierCibles(r,demandes);
        papRenfoGarderRepere(champ.bouton,()=>{fermer(champ,true);if(modifiees.length)afficherExercicesProgression(modifiees);refresh();});
      }catch(err){error.textContent='Cible non enregistrée : vérifier la valeur saisie.';}
    });
    input.addEventListener('keydown',event=>{if(event.key==='Enter'){event.preventDefault();event.stopPropagation();if(save.dataset.papOkPret==='true'&&!save.disabled)save.click();}});
    del.addEventListener('click',()=>{if(del.disabled||!lireSeance()||papProgressionCle(refPour(champ,lireSeance()))!==papProgressionCle(ref)||avance.hasDraft(papProgressionCle(ref))||JSON.stringify(cible(lireEtat(),ref)??null)!==e.cible)return;const modifie=papProgressionSupprimerCible(lireEtat(),ref);papRenfoGarderRepere(champ.bouton,()=>{fermer(champ,true);if(modifie&&ref.occurrenceId)afficherExercicesProgression([ref]);refresh();});});
    cancel.addEventListener('click',()=>papRenfoGarderRepere(champ.bouton,()=>fermer(champ,true)));
    champ.slot.hidden=false;champ.bouton.classList.add('pv-editor-draft');champ.bouton.title='';premierPlan(champ);
    if(focus&&editable){if(qualitatif||textuel)input.focus({preventScroll:true});else ouvrirMenu(input);if(!input.readOnly&&input.tagName==='INPUT'&&document.activeElement===input)input.select();}
  }
  function appliquerCollectifs(){
    if(!ouvert)return;
    const feedback=$('papRenfoDoseStatus'),r=lireEtat(),s=lireSeance();
    const ouverts=champs.filter(c=>c.editeur?.options&&c.editeur.ref.seanceId===s?.id);
    if(!ouverts.length){feedback.textContent='Ouvrir une case orange du dosage commun, préciser les cibles et choisir les exercices concernés.';return;}
    try{
      const demandes=[];
      for(const c of ouverts){const e=c.editeur;e.updatePret?.();if(e.save.dataset.papOkPret!=='true'||e.save.disabled)throw new Error('Cible collective à vérifier');
        const selection=new Set(selectionCollective(c.slot));
        for(const o of e.options.filter(o=>selection.has(o.item.occurrenceId)))for(const reference of o.refs){
          const existante=cible(r,reference);
          const demande=e.demandes(r,[reference])[0];if(existante){if(papRenfoCiblesModifiees(r,[demande]))throw new Error('Utiliser OK pour modifier les cibles existantes');continue;}
          demandes.push(demande);
        }
      }
      if(ouverts.some(c=>c.editeur.debut.value!==c.editeur.initialDebut)&&papProgressionSemaines(papProgressionPlan(r)?.horizon).approximatif&&!window.confirm('Confirmer la conversion approximative en semaines pour les débuts choisis ?'))return;
      if(!demandes.length||!papProgressionModifierCibles(r,demandes,{videsSeulement:true}))throw new Error('Aucune cible libre');
      for(const c of ouverts)fermer(c);afficherExercicesProgression(demandes.map(d=>d.reference));refresh();feedback.textContent=demandes.length+' cible(s) collective(s) enregistrée(s). Départs et cibles préexistantes conservés.';
    }catch(e){feedback.textContent=e.message==='Utiliser OK pour modifier les cibles existantes'?'Utiliser OK dans la case orange pour modifier les cibles existantes. Aucun changement effectué.':'Cibles collectives non appliquées : vérifier les valeurs et la sélection. Aucun départ modifié.';}
  }
  // L'examen est une vue temporaire, non un second plan. Les mutations
  // préparatoires ne changent pas les sorties existantes (étape 8).
  function saisiesEnCours(){
    const enCours=[...brouillons.values()].some(b=>b.raw!==b.initial||b.debut!==b.initialDebut||selectionModifiee(b.selection,b.initialSelection))||champs.some(c=>c.editeur&&(c.editeur.input.value!==c.editeur.initial||c.editeur.debut.value!==c.editeur.initialDebut||selectionModifiee(selectionCollective(c.slot),c.editeur.initialSelection)));
    const horizonModifie=horizonPending();
    return {enCours:!!enCours||avance.pending()||calendrier.pending(),horizonModifie};
  }
  const signatureExamen=()=>JSON.stringify(lireEtat());
  function fermerExamen(){examen=null;$('papRenfoProgressionCloseReview').hidden=false;delete reviewBody.dataset.examen;reviewBody.hidden=true;reviewActions.hidden=true;reviewBody.replaceChildren();reviewStatus.textContent='';validate.disabled=true;discard.hidden=true;}
  function etatGlobal(){
    const r=lireEtat(),plans=plansActifs(r).filter(s=>s.cibles.length||s.consignes);
    const etats=plans.map(s=>papProgressionEtatSeance(r,s.seanceId));
    return !plans.length?'':etats.some(e=>e.statut==='a_reexaminer')?'Plan à réexaminer.':etats.every(e=>e.statut==='retenu'&&e.retenueObjectifs?.references.length===e.cibles.length)?'Plan retenu.':'Plan en préparation.';
  }
  function afficherEtatGlobal(){reviewStatus.textContent=etatGlobal();}
  // Le raccourci ne change pas les conditions de retenue métier : les cas
  // complexes, départs absents et calendriers conservés gardent l'examen explicite.
  function directPossible(r){
    const actifs=plansActifs(r),plans=actifs.filter(s=>s.cibles.length||s.consignes);
    return r.etat!=='desactive'&&plans.length>0&&plans.every(s=>s.cibles.length>0)&&
      actifs.every(s=>!s.calendrier&&s.cibles.every(c=>simple(c)&&papRenfoProgressionLireSource(r,c.reference).etat==='renseigne'));
  }
  function afficherRecapDirect(){
    if(!directPossible(lireEtat())){fermerExamen();afficherEtatGlobal();return;}
    if(!examen||examen.signature!==signatureExamen())examiner(false);
    else verifierExamen();
  }
  function preparerRetenue(r,preserver=false){
    const copie=structuredClone(r);
    for(const s of plansActifs(copie).filter(s=>s.cibles.length)){if(!s.modeDuree)throw Error('Choisir la source de durée de chaque séance progressive.');if(preserver){const ret=papRenfoProgressionLireRetenue(copie,s.seanceId),etat=papProgressionEtatSeance(copie,s.seanceId);if(ret.calendrierValide)continue;if(ret.objectifsValides&&etat.statut==='retenu'&&ret.objectifs.length===s.cibles.length&&s.cibles.every(c=>ret.objectifs.some(ref=>papProgressionCle(ref)===papProgressionCle(c.reference))))continue;}papProgressionRetenirObjectifs(copie,s.seanceId);}
    return copie;
  }
  function verifierExamen(){
    if(!examen){simpleValidate.disabled=objectifsSeuls.disabled=true;return;}
    const pending=saisiesEnCours(),caduc=examen.signature!==signatureExamen();
    discard.hidden=!pending.enCours;
    validate.disabled=caduc||pending.enCours||pending.horizonModifie||!examen.ok||(!examen.explicite&&!directPossible(lireEtat()));
    reviewStatus.textContent=caduc?'Plan modifié : examiner à nouveau.':pending.enCours?'Enregistrer ou fermer les cibles modifiées avant validation.':pending.horizonModifie?'Appliquer la durée du plan avant validation.':examen.ok?(examen.explicite?'Aperçu à examiner.':etatGlobal()==='Plan retenu.'?'Objectifs retenus.':'Vérifier les objectifs avant retenue.'):'Points à vérifier avant validation.';
    if(ouvert&&examen.compactSimple){
      const etat=etatGlobal(),retained=etat==='Plan retenu.'&&!pending.enCours&&!pending.horizonModifie&&!caduc;
      simpleStatus.dataset.retained=String(retained);
      simpleStatus.textContent=retained?'✓ Plan progressif retenu':etat==='Plan à réexaminer.'?'Plan progressif à réexaminer':etat?'Plan progressif en préparation':'Aucun objectif progressif retenu';
      // Les objectifs seuls peuvent être préparés sans départ, mais le clic
      // combiné ne doit pas présenter une projection incomplète comme complète.
      objectifsSeuls.disabled=validate.disabled;
      simpleValidate.disabled=validate.disabled||examen.departsManquants>0;
      const blocker=caduc||pending.enCours||pending.horizonModifie||!examen.ok;
      if(!blocker)reviewStatus.textContent=examen.departsManquants?'Compléter les départs et données nécessaires signalés avant de calculer le plan. Objectifs seuls reste possible.':'';
      // No permanent target recap in Simple; warnings and actual blocking states only.
      reviewBody.hidden=!reviewBody.childElementCount;
      reviewActions.hidden=discard.hidden;
      review.hidden=!blocker&&reviewBody.hidden;
    }
  }
  const texte=(parent,tag,value)=>{const el=document.createElement(tag);el.textContent=value;parent.append(el);return el;};
  // Navigation uniquement : la Détaillée reste la seule source éditable du départ.
  const champsDepartSeance={frequence:'papRenfoFrequency',duree:'papRenfoDuration',intensite:'papRenfoEffort'};
  const champsDepartOrganisation={rounds:'papRenfoDoseRounds',series:'papRenfoCircuitSeries',warmup:'papRenfoDoseWarmup',cooldown:'papRenfoDoseCooldown'};
  // Le gabarit commun est un raccourci de saisie, jamais une source effective.
  const champsDepartCommun={series:'papRenfoCommonSeries',reps:'papRenfoCommonReps',hold:'papRenfoCommonHold',timedDuration:'papRenfoCommonTimed',rest:'papRenfoCommonRestWrap',restReps:'papRenfoCommonRestRepsWrap'};
  function communPourDepart(s,ref){
    const spec=PAP_RENFO_PROGRESSION_REGISTRE[ref.parametre];
    if(spec?.portee!=='exercice')return null;
    const item=s?.exercices.find(e=>e.occurrenceId===ref.occurrenceId);
    // Les dosages D/G spécifiques restent individuels : pas de fusion des côtés.
    if(!item||!Object.hasOwn(champsDepartCommun,spec.champ)||!Object.hasOwn(papRenfoValeursDosageCommun(s,item),spec.champ))return null;
    // Une valeur déjà renseignée mais invalide et protégée ne peut pas être
    // corrigée par le gabarit : conduire directement au champ individuel.
    const courant=String(item.dosage?.[spec.champ]??''),provenance=item.dosageCommunApplique||{};
    if(courant.trim()&&(!Object.hasOwn(provenance,spec.champ)||String(provenance[spec.champ])!==courant))return null;
    return spec.champ;
  }
  // Une liste de manques issue des sources effectives et du calculateur existant,
  // commune au blocage, à l'alerte et au parcours de correction. Pas de règle de dose parallèle.
  function manquesDureeInitiale(r,plan){
    if(plan?.modeDuree!=='calculee'||!plan.cibles.length)return [];
    const details=[];papRenfoCalculDuree(r,plan.seanceId,details);
    const uniques=new Map();for(const d of details)uniques.set(d.reference?papProgressionCle(d.reference):d.champ||d.label,d);
    return [...uniques.values()];
  }
  function manquesSeance(r,id){
    const plan=plansActifs(r).find(p=>p.seanceId===id);if(!plan)return [];
    const result=new Map();
    for(const c of papProgressionEtatSeance(r,id).cibles)if(c.source.etat==='non_renseigne')result.set(papProgressionCle(c.reference),{reference:c.reference});
    for(const d of manquesDureeInitiale(r,plan)){
      const k=d.reference?papProgressionCle(d.reference):d.champ||d.label;if(!result.has(k))result.set(k,d);
    }
    return [...result.values()];
  }
  function cibleDepart(s,reference,commun=null){
    if(commun)return ['rest','restReps'].includes(commun)?host.querySelector(`[data-pap-time][data-pap-time-kind="common"][data-pap-time="${commun}"] input`):$(champsDepartCommun[commun]);
    const spec=PAP_RENFO_PROGRESSION_REGISTRE[reference?.parametre];if(!spec)return null;
    if(spec.portee==='seance')return $(champsDepartSeance[spec.champ]);
    if(spec.portee==='organisation')return champsDepartOrganisation[spec.champ]?$(champsDepartOrganisation[spec.champ]):[...host.querySelectorAll('[data-pap-time][data-pap-time-kind="organisation"]')].find(el=>el.dataset.papTime===spec.champ)?.querySelector('input');
    if(spec.portee==='exercice'){
      const row=[...$('papRenfoSelectedList').querySelectorAll('[data-pap-occurrence-id]')].find(el=>el.dataset.papOccurrenceId===reference.occurrenceId&&el.dataset.papSeanceId===s.id);
      return [...row?.querySelectorAll('[data-pap-dose-field]')??[]].find(el=>el.dataset.papDoseField===spec.champ&&el.getClientRects().length)||row?.querySelector(`[data-pap-exercise-time="${spec.champ}"] input`)||row?.querySelector('[data-pap-dose-toggle]');
    }
    return null;
  }
  function afficherCorrection(){
    host.querySelectorAll('[data-pap-correction-manquante]').forEach(el=>el.removeAttribute('data-pap-correction-manquante'));
    const note=$('papRenfoCorrectionNote');note.hidden=true;
    const ctx=correctionCommune,s=lireSeance();if(!ctx||ouvert||s?.id!==ctx.seanceId)return;
    const manques=manquesSeance(lireEtat(),s.id);note.hidden=false;note.textContent=manques.length?'Champs orange : à compléter pour le calcul du plan. Appliquer le dosage commun si nécessaire.':'Données nécessaires complétées.';
    for(const d of manques){
      const t=d.reference?cibleDepart(s,d.reference,communPourDepart(s,d.reference)):d.champ?$(d.champ):null;
      if(!t?.getClientRects().length)continue;
      const groupe=t.closest('[data-pap-time],[data-pap-exercise-time]');
      for(const field of groupe?groupe.querySelectorAll('input'):[t])field.setAttribute('data-pap-correction-manquante','');
    }
  }
  function allerChamp(seanceId,id,reference=null,initial=false,commun=null){
    correctionCommune=null;
    const depuisProgressif=ouvert;
    if(seanceId&&!lireEtat().seances.some(s=>s.id===seanceId))return;
    if(initial||reference)mode('initialDetaille');
    if(seanceId&&lireSeance()?.id!==seanceId){const tab=[...$('papRenfoSessionTabs').querySelectorAll('[data-pap-session-id]')].find(b=>b.dataset.papSessionId===seanceId);tab?.click();}
    const s=lireSeance();
    if(depuisProgressif&&seanceId&&(initial||reference)&&manquesSeance(lireEtat(),seanceId).length){
      correctionCommune={seanceId};
      const refs=manquesSeance(lireEtat(),seanceId).map(d=>d.reference).filter(ref=>ref?.occurrenceId&&!communPourDepart(s,ref));
      if(refs.length)afficherExercicesProgression(refs);
    }
    if(reference?.occurrenceId&&!commun)afficherExercicesProgression([reference]);
    let target=id?$(id):cibleDepart(s,reference,commun);
    if(commun&&(!target?.getClientRects().length||target.disabled)){
      if(reference?.occurrenceId)afficherExercicesProgression([reference]);
      target=cibleDepart(s,reference);
    }
    afficherCorrection();
    if(target?.isConnected&&target.getClientRects().length&&!target.disabled){
      target.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'});target.focus({preventScroll:true});
      // Après changement de vue, resynchroniser le menu numérique tactile avant son ouverture.
      if(target instanceof HTMLInputElement&&target.type==='number'&&menuSuggestions(target).length){fermerMenus();ouvrirMenu(target);}
    }
  }
  // Retour après enregistrement de la dernière donnée nécessaire, et non à chaque champ.
  function retourApresDosageCommun(seanceId){
    const ctx=correctionCommune;
    if(!ctx||ouvert||ctx.seanceId!==seanceId||lireSeance()?.id!==seanceId)return;
    afficherCorrection();if(manquesSeance(lireEtat(),seanceId).length)return;
    correctionCommune=null;mode('rapide');
    if(!ouvert)return;
    const destination=!review.hidden&&review.getClientRects().length?review:simpleValidate;
    destination.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'});
    if(!simpleValidate.disabled)simpleValidate.focus({preventScroll:true});
    else{reviewStatus.tabIndex=-1;reviewStatus.focus({preventScroll:true});}
  }
  function retourApresSaisie(){
    const ctx=correctionCommune;if(!ctx)return;
    // Attend la fin des gestionnaires de la saisie (et les éventuels rerendus).
    queueMicrotask(()=>{if(correctionCommune===ctx)retourApresDosageCommun(ctx.seanceId);});
  }
  host.addEventListener('change',e=>{if(correctionCommune&&e.target.matches('input,select'))retourApresSaisie();});
  function raccourci(parent,action,label='Aller au champ'){
    const b=texte(parent,'button',label);b.type='button';b.className='has-missing-jump';b.addEventListener('click',action);return b;
  }
  const messages={variante_indisponible:'Variante devenue indisponible : réexaminer la cible',source_indisponible:'Départ ou contexte indisponible',fenetre_incompatible:'Fenêtre incompatible avec la durée du plan',limite_cible_incompatible:'Limite incompatible avec l’incrément',horizon_sans_transition:'Une semaine ne permet pas cette évolution (S1 est le départ)',depart_indisponible:'Départ non renseigné',plan_indisponible:'Durée du plan manquante',conversion_semaines_a_confirmer:'Conversion en semaines à examiner en Détaillé'};
  const msg=code=>messages[code]||'Projection indisponible : vérifier les paramètres.';
  const minutes=n=>n==null?'non déterminé':`${new Intl.NumberFormat('fr-FR',{maximumFractionDigits:2}).format(n/60)} min`;
  const bilan=b=>b?`${b.frequence??'non déterminé'} séance(s)/sem. ; ${minutes(b.volumeSecondes)}/sem.`:'non déterminé';
  function examiner(explicite=true,compactSimple=false){
    if(explicite&&!compactSimple)fermerMenus();const r=lireEtat(),p=papProgressionPlan(r),signature=signatureExamen();
    reviewBody.replaceChildren();reviewBody.hidden=false;reviewActions.hidden=false;reviewBody.dataset.examen=explicite?'detail':'compact';$('papRenfoProgressionCloseReview').hidden=!explicite;
    let ok=true,departsManquants=0;const alertes=[];
    const avertir=(parent,tag,value)=>{const e=texte(parent,tag,value);alertes.push(e);return e;};
    texte(reviewBody,'strong',(explicite?'Objectifs du plan — ':'Récapitulatif des objectifs — ')+(p?.horizon?`${p.horizon.valeur} ${p.horizon.unite}`:'durée à préciser'));
    const actifs=plansActifs(r),plans=actifs.filter(s=>s.cibles.length||s.consignes);
    const retirees=(p?.seances??[]).filter(s=>!r.seances.some(x=>x.id===s.seanceId));
    if(retirees.length)avertir(reviewBody,'p',`${retirees.length} séance(s) retirée(s) : anciennes données conservées, hors du plan actif.`);
    if(!plans.length){avertir(reviewBody,'p','Aucune cible enregistrée.');ok=false;}
    if(!p?.horizon){const line=avertir(reviewBody,'p','À compléter pour retenir le plan : durée du plan (puis OK).');raccourci(line,()=>allerChamp(null,'papRenfoProgressionHorizon'));ok=false;}
    const avancePresent=actifs.some(s=>s.calendrier||s.cibles.some(c=>!simple(c)));
    if(actifs.some(s=>s.calendrier))avertir(reviewBody,'p','Objectifs seuls : annule la retenue du calendrier sans l’effacer. La retenue des étapes reste distincte.');
    if(avancePresent&&actifs.some(s=>s.cibles.some(c=>c.methode==='increment')))avertir(reviewBody,'p','Anciennes cibles incrémentales conservées : vérifier dans le calendrier avant retenue.');
    for(const plan of plans){
      const s=r.seances.find(x=>x.id===plan.seanceId),state=papProgressionEtatSeance(r,plan.seanceId);
      texte(reviewBody,'strong',`${s?.nom||'Séance '+(s?r.seances.indexOf(s)+1:'retirée')} — ${statut[state.statut]}`);
      if(state.consignes)texte(reviewBody,'p','Consignes de progression : '+state.consignes);
      if(!state.cibles.length){avertir(reviewBody,'p','Consignes seules : préciser les objectifs avant validation.');ok=false;}
      const nomSeance=r.seances.length>1?(s?.nom||'Séance '+(r.seances.indexOf(s)+1))+' — ':'';
      const manqueFrequence=state.cibles.some(c=>c.reference.parametre==='seance.frequence'&&c.source.etat==='non_renseigne');
      if(!state.initialePrescriptible&&(!compactSimple||!manqueFrequence||r.seances.length>1)){
        const manquants=papRenfoVerifierSeance(r,plan.seanceId).manquants;
        if(manquants.includes('frequence')&&!manqueFrequence){const line=avertir(reviewBody,'p',nomSeance+'Fréquence initiale à préciser pour utiliser la séance dans la prescription.');raccourci(line,()=>allerChamp(plan.seanceId,'papRenfoFrequency',null,true));}
        else if(manquants.includes('duree')&&!manqueFrequence){const line=avertir(reviewBody,'p',nomSeance+'Durée initiale à préciser pour retenir la séance.');raccourci(line,()=>allerChamp(plan.seanceId,'papRenfoDuration',null,true));}
        else if(!manqueFrequence||r.seances.length>1){const line=avertir(reviewBody,'p',nomSeance+'Séance initiale à vérifier en Détaillée : retenir le plan ne retient pas cette séance.');raccourci(line,()=>allerChamp(plan.seanceId,'papRenfoSessionCard',null,true),'Voir la séance');}
      }
      if(!plan.modeDuree){const line=avertir(reviewBody,'p',nomSeance+'À compléter pour retenir le plan : source de durée.');raccourci(line,()=>allerChamp(plan.seanceId,'papRenfoDurationMode'));ok=false;}
      if(!state.cibles.length)continue;
      const table=texte(reviewBody,'table','');table.className='pv-objectifs-review-table';table.setAttribute('aria-label','Objectifs de '+(s?.nom||'la séance'));
      const head=texte(texte(table,'thead',''),'tr','');
      for(const label of ['Paramètre','Départ','Cible'])texte(head,'th',label).scope='col';
      const list=texte(table,'tbody',''),departsCommuns=new Map(),dejaSignales=new Set();
      for(const c of state.cibles){
        const ref=c.reference,spec=PAP_RENFO_PROGRESSION_REGISTRE[ref.parametre],item=s?.exercices.find(e=>e.occurrenceId===ref.occurrenceId),src=c.source;
        const nom=ref.occurrenceId?(item?lireNomExercice(item)||item.id:'Exercice retiré ('+ref.occurrenceId+')')+' — ':'';
        const u=spec.unite&&!['rep','serie','série','tour'].includes(spec.unite)?' '+spec.unite:'';
        const v=src.etat==='renseigne'?papRenfoProgressionValeurAffichee(ref,src.valeur,lireNomExercice)+u:'non renseigné';
        const target=papRenfoProgressionResumeCible(c,u,lireNomExercice);
        const row=texte(list,'tr','');const field=texte(row,'th',nom+spec.libelle);field.scope='row';
        texte(row,'td',v);const targetCell=texte(row,'td',target);targetCell.className='pv-objectifs-review-target';
        let li;const avertissement=()=>{if(!li){if(compactSimple){li=avertir(reviewBody,'p',nomSeance+nom+spec.libelle+' : ');li.className='pv-objectifs-review-warning';}else{li=texte(texte(list,'tr',''),'td','');li.colSpan=3;li.className='pv-objectifs-review-warning';}}return li;};
        if(ref.parametre==='exercice.variante')texte(avertissement(),'span','Vérifier le dosage, le matériel, la technique, la sécurité et la tolérance.');
        if(!['renseigne','non_renseigne'].includes(src.etat)){
          texte(avertissement(),'span','Contexte indisponible. ');ok=false;
          const btn=texte(avertissement(),'button','Supprimer cette cible');btn.type='button';btn.addEventListener('click',()=>{if(signatureExamen()!==signature){verifierExamen();return;}papProgressionSupprimerCible(lireEtat(),ref);refresh();examiner(true,ouvert);});
        }else if(src.etat==='non_renseigne'){
          departsManquants++;dejaSignales.add(papProgressionCle(ref));
          const commun=communPourDepart(s,ref);
          if(compactSimple&&commun){
            if(!departsCommuns.has(commun))departsCommuns.set(commun,[]);
            departsCommuns.get(commun).push(ref);
          }else{
            const line=avertissement();texte(line,'span','Départ à renseigner pour calculer cette progression.'+(compactSimple&&ref.parametre==='seance.frequence'&&!state.initialePrescriptible?' Nécessaire aussi à la prescription initiale.':''));
            raccourci(line,()=>allerChamp(ref.seanceId,null,ref,false,commun));
          }
        }
        if(p?.horizon&&['renseigne','non_renseigne'].includes(src.etat)){const v=papProgressionVerifierObjectif(r,p.horizon,c);if(!v.ok){ok=false;texte(avertissement(),'span',' '+msg(v.code)+'.');}}
      }
      for(const d of manquesDureeInitiale(r,plan)){
        const ref=d.reference;if(ref&&dejaSignales.has(papProgressionCle(ref)))continue;
        departsManquants++;
        const commun=ref&&communPourDepart(s,ref);
        if(compactSimple&&commun){if(!departsCommuns.has(commun))departsCommuns.set(commun,[]);departsCommuns.get(commun).push(ref);continue;}
        const spec=ref&&PAP_RENFO_PROGRESSION_REGISTRE[ref.parametre],item=ref?.occurrenceId&&s.exercices.find(e=>e.occurrenceId===ref.occurrenceId);
        const libelle=(item?(lireNomExercice(item)||item.id)+' — ':'')+(spec?.libelle||d.label);
        const line=avertir(reviewBody,'p',nomSeance+libelle+' : à renseigner pour calculer la durée issue des exercices.');line.className='pv-objectifs-review-warning';
        raccourci(line,()=>allerChamp(plan.seanceId,d.champ||(!ref?'papRenfoSessionCard':null),ref,true,commun),ref||d.champ?'Aller au champ':'Voir la séance');
      }
      for(const [commun,refs] of departsCommuns){
        const n=new Set(refs.map(ref=>ref.occurrenceId)).size,libelle=PAP_RENFO_PROGRESSION_REGISTRE['commun.'+commun].libelle;
        const line=avertir(reviewBody,'p',nomSeance+libelle+' : départ à renseigner pour '+n+' exercice'+(n>1?'s':'')+'. Compléter si nécessaire, puis appliquer le dosage commun.');
        line.className='pv-objectifs-review-warning';
        raccourci(line,()=>allerChamp(plan.seanceId,null,refs[0],false,commun));
      }
    }
    if(explicite&&retirees.some(s=>s.cibles.length)){
      const historique=texte(reviewBody,'details','');texte(historique,'summary','Cibles des séances retirées (hors plan actif)');
      for(const plan of retirees)for(const c of plan.cibles){
        const li=texte(historique,'p',PAP_RENFO_PROGRESSION_REGISTRE[c.reference.parametre].libelle+' : '+papRenfoProgressionResumeCible(c,'',lireNomExercice)+' ');
        const btn=texte(li,'button','Supprimer cette cible');btn.type='button';btn.addEventListener('click',()=>{if(signatureExamen()!==signature){verifierExamen();return;}papProgressionSupprimerCible(lireEtat(),c.reference);refresh();examiner(true,ouvert);});
      }
    }
    if(p?.horizon&&plans.length&&!actifs.some(s=>s.calendrier||s.cibles.some(c=>!simple(c)))){
      const a=papRenfoProgressionApercuFinal(r);
      texte(reviewBody,'strong','Bilan hebdomadaire de travail (toutes les séances)');
      texte(reviewBody,'p','Initial : '+bilan(a.initial?.travail));
      texte(reviewBody,'p','À l’échéance : '+bilan(a.final?.travail));
      texte(reviewBody,'p','Bilan final selon la source de durée choisie ; les durées calculées non exactes ne sont pas retenues comme exactes.');
      for(const line of a.final?.seances||[]){
        const s=r.seances.find(x=>x.id===line.seanceId),nom=s?.nom||'Séance '+(r.seances.indexOf(s)+1);
        if(!line.ok){const dejaSignale=compactSimple&&line.code==='depart_indisponible'&&papProgressionEtatSeance(r,line.seanceId).cibles.some(c=>c.source.etat==='non_renseigne');if(!dejaSignale)avertir(reviewBody,'p',nom+' : '+msg(line.code)+'.');continue;}
        if(r.seances.length>1)texte(reviewBody,'p',nom+' : '+bilan(line.bilan));
        if(line.coherenceJours.depassement)avertir(reviewBody,'p',nom+' : nombre de jours indicatifs supérieur à la fréquence visée ; à réexaminer.');
        if(line.calcul.nonInclus?.length){const d=document.createElement('details'),h=document.createElement('summary');h.textContent=nom+' : détail du calcul';d.append(h,document.createTextNode('Pauses entre répétitions non précisées : non comptabilisées.'));reviewBody.append(d);}
        if(line.ecartSecondes!==null&&line.ecartSecondes!==0)avertir(reviewBody,'p',nom+' : durée souhaitée '+minutes(Number(line.dureeSouhaitee)*60)+' ; durée issue des exercices '+(line.calcul.estimated?'estimée ':'calculée ')+minutes(line.calcul.total)+'.');
      }
    }
    if(ok){try{preparerRetenue(r);}catch(e){ok=false;avertir(reviewBody,'p','Objectifs non retenables : '+msg(e.message));}}
    texte(reviewBody,'p','Objectifs seuls : prescription initiale inchangée.');
    if(compactSimple)reviewBody.replaceChildren(...alertes);
    examen={signature,ok,explicite,compactSimple,departsManquants};verifierExamen();
  }
  $('papRenfoProgressionExamine').addEventListener('click',e=>{papRenfoGarderRepere(e.currentTarget,()=>examiner());if(!reviewBody.hidden)papRenfoVisibiliteMinimale(reviewBody.firstElementChild);});
  $('papRenfoProgressionCloseReview').addEventListener('click',()=>{fermerExamen();afficherRecapDirect();});
  discard.addEventListener('click',()=>{for(const c of champs)fermer(c);brouillons.clear();avance.discard();calendrier.discard();verifierExamen();});
  function retenirObjectifs(calculer=false){
    verifierExamen();if(validate.disabled||!examen?.ok||(calculer&&examen.departsManquants>0))return;
    const r=lireEtat();
    try{const copie=preparerRetenue(r,calculer);
      // Publication atomique : aucune séance n'est retenue si une autre échoue.
      r.progression=copie.progression;fermerExamen();if(!ouvert)syntheseProgressive.ouvrir();refresh();
      if(ouvert&&calculer){const cal=$('papRenfoAdvancedCalendar');repliCalendrier=null;cal.open=true;calendrier.render();calendrier.request(true);calendrier.reveal();cal.scrollIntoView({block:'start',inline:'nearest',behavior:'instant'});}
      else if(ouvert){
        // Ancrer sur les commandes finales après mise à jour de la synthèse.
        $('papRenfoBottomViews').scrollIntoView({block:'end',inline:'nearest',behavior:'instant'});
        const rect=simpleStatus.getBoundingClientRect(),vv=window.visualViewport,haut=vv?.offsetTop??0,bas=haut+(vv?.height??window.innerHeight);
        (rect.top>=haut&&rect.bottom<=bas?simpleStatus:$('papRenfoShowSummary')).focus({preventScroll:true});
      }
    }catch(e){reviewStatus.textContent='Plan non retenu : réexaminer les objectifs.';validate.disabled=simpleValidate.disabled=true;review.hidden=false;}
  }
  validate.addEventListener('click',()=>retenirObjectifs(false));
  objectifsSeuls.addEventListener('click',()=>retenirObjectifs(false));
  simpleValidate.addEventListener('click',()=>retenirObjectifs(true));
  host.addEventListener('input',verifierExamen);host.addEventListener('change',verifierExamen);
  toggle.addEventListener('click',()=>{if(!ouvert&&!detaille)papRenfoGarderRepere(toggle,()=>mode(dernierProgressif));});
  const avance=papRenfoInstallerObjectifsDetailles($('papRenfoProgressionAdvanced'),{lireEtat,lireSeance,lireNomExercice,suggestionsParametre,fermerMenus,refresh,verifierExamen,choixCollectifs,signatureCollective});
  const calendrier=papRenfoInstallerCalendrier($('papRenfoAdvancedCalendar'),{lireEtat,lireSeance,lireNomExercice,fermerMenus,refresh,saisiesEnCours,suggestionsParametre,ouvrirMenu,verifierExamen,apresRetenue:()=>syntheseProgressive.ouvrir()});
  $('papRenfoAdvancedCalendar').addEventListener('toggle',()=>{const open=ouvert&&$('papRenfoAdvancedCalendar').open;for(const id of ['papRenfoProgressionChevron','papRenfoBottomProgressionChevron']){const b=$(id);b.setAttribute('aria-expanded',String(open));b.setAttribute('aria-label',(open?'Replier ':'Déplier ')+'le calendrier hebdomadaire');b.textContent=open?'▾':'▸';}});
  const syntheseProgressive=papRenfoInstallerSyntheseProgressive($('papRenfoProgressionSummary'),{lireEtat,lireNomExercice});
  const autreBouton=$('papRenfoOtherSummary'),noticeSynthese=$('papRenfoSummaryContextNotice'),initialePanel=$('papRenfoSummary'),progressivePanel=$('papRenfoProgressionSummary'),summaryToggle=$('papRenfoShowSummary');
  const progressiveAnchor=document.createComment('Position historique synthèse progressive');progressivePanel.before(progressiveAnchor);
  let syntheseSimpleOuverte=false,autreSynthese=false;
  function actualiserSyntheses(){
    const r=lireEtat(),actif=r.etat!=='desactive',initialDetail=actif&&!ouvert&&!detaille&&$('papRenfoDetailPanel').open;
    autreBouton.hidden=true;noticeSynthese.hidden=true;
    if(ouvert&&actif){
      // Primary progressive; optional initial. Both reuse their existing renderer.
      if(progressivePanel.nextElementSibling!==initialePanel)initialePanel.before(progressivePanel);
      syntheseProgressive.render(syntheseSimpleOuverte,false,true);
      if(syntheseSimpleOuverte){
        if(progressivePanel.hidden){noticeSynthese.hidden=false;noticeSynthese.textContent='Aucun plan progressif retenu.';}else if(!progressivePanel.open)progressivePanel.open=true;
        autreBouton.hidden=false;autreBouton.textContent=(syntheseInitiale.ouverte()?'Masquer':'Afficher aussi')+' la synthèse initiale';
      }
      summaryToggle.textContent=syntheseSimpleOuverte?'Masquer la synthèse':'Afficher la synthèse';
      summaryToggle.setAttribute('aria-expanded',String(syntheseSimpleOuverte));
      summaryToggle.setAttribute('aria-controls','papRenfoProgressionSummary papRenfoSummaryContextNotice');
    }else if(initialDetail){
      // Primary initial; optional progressive beneath it.
      if(initialePanel.nextElementSibling!==progressivePanel)initialePanel.after(progressivePanel);
      const primary=syntheseInitiale.ouverte();if(!primary)autreSynthese=false;
      const hasPlan=plansActifs(r).some(p=>p.cibles.length||p.calendrier||p.consignes);
      syntheseProgressive.render(primary&&autreSynthese&&hasPlan,false,true);
      if(primary&&hasPlan){autreBouton.hidden=false;autreBouton.textContent=(autreSynthese?'Masquer':'Afficher aussi')+' la synthèse progressive';}
      if(primary&&autreSynthese&&hasPlan){if(progressivePanel.hidden){noticeSynthese.hidden=false;noticeSynthese.textContent='Aucun plan progressif retenu.';}else if(!progressivePanel.open)progressivePanel.open=true;}
      summaryToggle.setAttribute('aria-controls','papRenfoSummary');
    }else{
      if(progressivePanel.previousSibling!==progressiveAnchor)progressiveAnchor.after(progressivePanel);
      syntheseProgressive.render(detaille&&actif);
      summaryToggle.setAttribute('aria-controls','papRenfoSummary');
    }
  }
  function basculerSynthese(){
    if(!ouvert)return false;
    syntheseSimpleOuverte=!syntheseSimpleOuverte;
    if(!syntheseSimpleOuverte){syntheseInitiale.fermer();progressivePanel.open=false;}
    actualiserSyntheses();return true;
  }
  autreBouton.addEventListener('click',()=>{
    if(ouvert&&syntheseSimpleOuverte){if(syntheseInitiale.ouverte())syntheseInitiale.fermer();else syntheseInitiale.ouvrir();}
    else if(!ouvert&&!detaille&&syntheseInitiale.ouverte())autreSynthese=!autreSynthese;
    actualiserSyntheses();
  });
  $('papRenfoHideSummary').addEventListener('click',()=>{if(ouvert)actualiserSyntheses();});
  function mode(mode){
    correctionCommune=null;
    if(lireEtat().etat==='desactive')return;
    if((mode==='rapide'&&ouvert)||(mode==='detaille'&&detaille))return;
    fermerMenus();fermerExamen();
    syntheseSimpleOuverte=false;autreSynthese=false;progressivePanel.open=false;syntheseInitiale.fermer();
    if(mode==='synthetique'||mode==='initialDetaille'){
      if(ouvert)repliCalendrier=$('papRenfoAdvancedCalendar').open;
      ouvert=false;detaille=false;
      // Suspendre les brouillons avant le repli des sources.
      refresh();definirDetail(mode==='initialDetaille');if(mode==='initialDetaille'){$('papRenfoExerciseChoiceBody').hidden=false;$('papRenfoToggleExerciseChoice').setAttribute('aria-expanded','true');$('papRenfoExerciseHeadingToggle').setAttribute('aria-expanded','true');$('papRenfoToggleExerciseChoice').textContent='▾ Masquer';}
      return;
    }
    dernierProgressif='rapide';ouvert=true;detaille=false;simpleComplet=false;
    definirDetail(true);replierExercicesProgression();const choix=$('papRenfoExerciseChoiceBody');choix.hidden=true;$('papRenfoToggleExerciseChoice').setAttribute('aria-expanded','false');$('papRenfoExerciseHeadingToggle').setAttribute('aria-expanded','false');$('papRenfoToggleExerciseChoice').textContent='▸ Afficher';
    refresh();
    if(repliCalendrier??lireEtat().seances.some(s=>{const ret=papRenfoProgressionLireRetenue(lireEtat(),s.id);return ret.objectifsValides&&!!papProgressionLireCalendrier(lireEtat(),s.id);})){$('papRenfoAdvancedCalendar').open=true;calendrier.render();}
  }
  for(const [id,destination] of [['papRenfoProgressionModeRapide','rapide'],['papRenfoProgressionModeDetaille','rapide'],['papRenfoProgressionModeNormal','synthetique'],['papRenfoDetailToggle','initialDetaille']])$(id).addEventListener('click',e=>papRenfoGarderRepere(e.currentTarget,()=>mode(destination)));
  simpleChevron.addEventListener('click',()=>papRenfoGarderRepere(simpleChevron,()=>{if(!ouvert)mode('rapide');simpleComplet=!simpleComplet;fermerMenus();if(!simpleComplet)replierExercicesProgression();refresh();},()=>simpleChevron,true));
  // Les libellés sélectionnent une vue ; seuls les chevrons la replient.
  function navigation(destination,declencheur,depuisBas=false){
    // Accès bas au Progressif : retrouver volontairement le titre et les onglets hauts.
    // Les autres changements de vue et les éditeurs gardent leur repère historique.
    if(depuisBas&&destination==='progressif'){
      mode(dernierProgressif);toggle.focus({preventScroll:true});
      host.querySelector('.pv-head').scrollIntoView({block:'start',inline:'nearest',behavior:'instant'});return;
    }
    const id=destination==='synthetique'?'papRenfoShowSummary':destination==='initialDetaille'?'papRenfoBottomDetail':'papRenfoBottomProgression';
    papRenfoGarderRepere(declencheur,()=>mode(destination==='progressif'?dernierProgressif:destination),()=>depuisBas?$(id):declencheur,depuisBas);
  }
  for(const [id,destination] of [['papRenfoBottomNormal','synthetique'],['papRenfoBottomDetail','initialDetaille'],['papRenfoBottomProgression','progressif']])$(id).addEventListener('click',e=>navigation(destination,e.currentTarget,true));
  for(const [id,destination,bas] of [['papRenfoDetailChevron','initialDetaille',false],['papRenfoProgressionChevron','progressif',false],['papRenfoBottomDetailChevron','initialDetaille',true],['papRenfoBottomProgressionChevron','progressif',true]])$(id).addEventListener('click',e=>{
    if(destination==='progressif'){papRenfoGarderRepere(e.currentTarget,()=>{const wasOpen=ouvert&&$('papRenfoAdvancedCalendar').open;if(!ouvert)mode('rapide');const cal=$('papRenfoAdvancedCalendar');cal.open=!wasOpen;if(cal.open)calendrier.render();},()=>e.currentTarget,true);return;}
    const expanded=$(id).getAttribute('aria-expanded')==='true';navigation(expanded?'synthetique':destination,e.currentTarget,bas);
  });
  $('papRenfoProgressionBackRapid').addEventListener('click',()=>mode('rapide'));
  $('papRenfoProgressionBackSource').addEventListener('click',()=>mode('initialDetaille'));
  for(const field of [horizon,unite]){
    field.addEventListener('focus',ouvrirHorizon);
    for(const type of ['input','change'])field.addEventListener(type,()=>{ouvrirHorizon();horizonFeedback.textContent='';horizonError.textContent='';verifierExamen();});
  }
  function enregistrerHorizon(){
    try{if(!horizon.value.trim())throw new Error();papProgressionHorizon(lireEtat(),{valeur:Number(horizon.value),unite:unite.value});terminerHorizon('✓ Durée enregistrée');}
    catch(e){horizonError.textContent='Préciser un nombre entier positif de semaines ou de mois.';}
  }
  $('papRenfoProgressionSetHorizon').addEventListener('click',enregistrerHorizon);
  horizonClear.addEventListener('click',()=>{const modifie=papProgressionEffacerHorizon(lireEtat());terminerHorizon(modifie?'Durée effacée — objectifs conservés, plan à réexaminer':'Durée non renseignée');});
  $('papRenfoHorizonCancel').addEventListener('click',()=>terminerHorizon('Modification abandonnée'));
  horizon.addEventListener('keydown',event=>{if(event.key==='Enter'){event.preventDefault();enregistrerHorizon();}});
  horizon.closest('.pv-progression-horizon').addEventListener('keydown',event=>{if(event.key==='Escape'){event.preventDefault();terminerHorizon('Modification abandonnée');}});
  host.addEventListener('keydown',event=>{if(event.key==='Escape'){if(host.querySelector('.pv-progression-slot [data-pv-help][aria-expanded="true"]'))return;const c=champs.find(x=>x.slot.contains(event.target));if(c?.editeur){event.preventDefault();fermer(c,true);}}});
  return {refresh,appliquerCollectifs,retourApresDosageCommun,retourApresSaisie,basculerSynthese,actualiserSyntheses,avantRenduExercices:nettoyerDynamiques,reset(){correctionCommune=null;fermerTous();brouillons.clear();avance.reset();calendrier.reset();repliCalendrier=null;syntheseProgressive.reset();syntheseSimpleOuverte=false;autreSynthese=false;ouvert=false;detaille=false;simpleComplet=false;dernierProgressif='rapide';modes.hidden=true;signatureHorizon=null;horizonActions.hidden=true;horizonFeedback.textContent='';horizonError.textContent='';refresh();}};
}

// 7.5c-2a : édition détaillée des objectifs, même plan que le Rapide.
// Les brouillons de saisie (non appliqués) sont uniquement des états UI.
function papRenfoProgressionValeurAffichee(ref,v,lireNomExercice){
  if(ref?.parametre==='exercice.variante'&&v!=null)return lireNomExercice({id:String(v)})||String(v);
  return String(v??'—');
}
function papRenfoProgressionResumeCible(c,u='',lireNomExercice){
  if(!c)return '—';
  let texte=c.methode==='cible'?(lireNomExercice?papRenfoProgressionValeurAffichee(c.reference,c.cible,lireNomExercice):String(c.cible))+u:'Incrément '+(c.increment>0?'+':'')+c.increment+u+' / '+c.palier+' sem.'+(Object.hasOwn(c,'cible')?' ; '+(c.limiteCible?'limite ':'cible ')+c.cible+u:'');
  if(c.fenetre)texte+=' · S'+c.fenetre.debut+'–S'+c.fenetre.fin;
  if(c.semaineChangement)texte+=' · changement S'+c.semaineChangement;
  return texte;
}
function papRenfoInstallerObjectifsDetailles(panel,{lireEtat,lireSeance,lireNomExercice,suggestionsParametre,fermerMenus,refresh,verifierExamen,choixCollectifs,signatureCollective}){
  const $=id=>panel.querySelector('#'+id), corps=$('papRenfoAdvancedTargets'),note=$('papRenfoAdvancedNotes'),status=$('papRenfoAdvancedStatus');
  const drafts=new Map(),notes=new Map(),expanded=new Set(),collectifs=new Map();let active=null,renderSig=null,sessionAffichee=null,compactColumns=false;
  const node=(tag,text,classe)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(classe)n.className=classe;return n;};
  const button=(label,fn)=>{const b=node('button',label);b.type='button';b.addEventListener('click',()=>{
    const row=b.closest('[data-advanced-ref]'),ed=b.closest('[data-advanced-editor]');
    const ref=ed?JSON.parse(ed.dataset.advancedEditor):row?{parametre:row.dataset.advancedRef,occurrenceId:row.dataset.advancedOccurrence??''}:null;
    if(!ref){fn();return;}
    const anchor=()=>[...corps.querySelectorAll('[data-advanced-ref]')].find(x=>x.dataset.advancedRef===ref.parametre&&(x.dataset.advancedOccurrence??'')===(ref.occurrenceId??''))?.querySelector('.pv-advanced-target');
    const trigger=anchor()||b;
    papRenfoGarderRepere(trigger,fn,anchor,document.activeElement===b);
  });return b;};
  const key=ref=>papProgressionCle(ref);
  const find=(r,ref)=>papProgressionPlan(r)?.seances.find(s=>s.seanceId===ref.seanceId)?.cibles.find(c=>key(c.reference)===key(ref));
  const sig=(r,ref)=>JSON.stringify([papRenfoProgressionLireSource(r,ref),find(r,ref)??null]);
  const unit=spec=>spec.unite&& !['rep','serie','série','tour'].includes(spec.unite)?' '+spec.unite:'';
  const pending=()=>drafts.size>0||notes.size>0||[...collectifs.values()].some(d=>d.raw!==''||d.selection.length||d.invalid);
  function notify(){const apply=corps.querySelector('[data-advanced-apply-direct]');if(apply){const r=lireEtat(),ds=[...drafts.values()].filter(d=>d.direct&&d.ref.seanceId===lireSeance()?.id);apply.disabled=!ds.length;papRenfoOkSaisie(apply,!!ds.length&&ds.every(d=>!d.invalid&&d.values.cible.trim()&&d.signature===sig(r,d.ref))&&papRenfoCiblesModifiees(r,ds.map(d=>({reference:d.ref,choix:{methode:'cible',cible:Number(d.values.cible)}}))));}const s=lireSeance(),d=s&&notes.get(s.id);papRenfoOkSaisie($('papRenfoAdvancedSaveNotes'),!!d&&d.original===papProgressionConsignes(lireEtat(),s.id)&&d.text.trim()!==d.original);status.textContent=pending()?'Saisies à valider.':'';verifierExamen();}
  function reRender(){renderSig=null;refresh();}
  function closeEditor(){active=null;reRender();}
  function editor(ref,spec,src,c){
    const r=lireEtat(),k=key(ref),initial={methode:c?.methode??'cible',cible:Object.hasOwn(c??{},'cible')?String(c.cible):(!c&&src.etat==='renseigne'?String(src.valeur):''),increment:c?.increment===undefined?'':String(c.increment),palier:c?.palier===undefined?'':String(c.palier),limite:!!c?.limiteCible,debut:c?.fenetre?.debut?.toString()??'',fin:c?.fenetre?.fin?.toString()??'',changement:c?.semaineChangement?.toString()??''};
    const ancien=drafts.get(k),values={...(ancien?.values??initial)},signature=ancien?.signature??sig(r,ref);
    let cibleProposee=ancien?.cibleProposee??(!c&&src.etat==='renseigne');
    const box=node('div',undefined,'pv-advanced-editor pv-progression-slot');box.dataset.advancedEditor=k;
    const row=node('div',undefined,'pv-advanced-inputs'),advanced=node('div',undefined,'pv-advanced-inputs'),actions=node('div',undefined,'pv-progression-actions'),err=node('div',undefined,'pv-progression-error');err.setAttribute('role','status');
    const fields={};const qualitatif=['choix','texte'].includes(spec.type);
    function change(event){
      // Le préremplissage du départ est une facilité de saisie en mode cible,
      // pas une cible implicite lorsqu'un incrément seul est choisi.
      if(event.target===fields.cible?.input)cibleProposee=false;
      if(event.target===fields.methode?.input&&event.target.value==='increment'&&values.methode!=='increment'&&cibleProposee){fields.cible.input.value='';cibleProposee=false;}
      for(const [name,x] of Object.entries(fields))values[name]=x.input.type==='checkbox'?x.input.checked:x.input.value;
      if(JSON.stringify(values)===JSON.stringify(initial)&&signature===sig(lireEtat(),ref))drafts.delete(k);else drafts.set(k,{ref,values:{...values},signature,cibleProposee});visibility();updatePret();notify();}
    function field(parent,name,label,type,options,suggestions){
      const l=node('label',undefined,'pv-advanced-field');l.append(node('span',label));const input=node(type==='select'?'select':'input');input.dataset.advancedField=name;
      if(type==='select'){input.replaceChildren(...options.map(([v,t])=>new Option(t,v)));if(spec.id==='exercice.variante'&&name==='cible'&&values[name]&&!options.some(([v])=>v===values[name])){const o=new Option(papRenfoProgressionValeurAffichee(ref,values[name],lireNomExercice)+' — indisponible',values[name]);o.disabled=true;input.append(o);}}else{input.type=type;if(type==='number'){input.step=spec.type==='decimal'&&['cible','increment'].includes(name)?'any':'1';if(suggestions?.length)input.dataset.papProgressionSuggestions=JSON.stringify(suggestions);}}
      if(type==='checkbox')input.checked=values[name];else input.value=values[name];l.append(input);parent.append(l);fields[name]={input,wrap:l};input.addEventListener('input',change);input.addEventListener('change',change);return input;
    }
    if(!qualitatif)field(row,'methode','Méthode','select',[['cible','Cible + échéance'],['increment','Incrément choisi']]);
    field(row,'cible','Cible'+unit(spec),spec.type==='choix'?'select':spec.type==='texte'?'text':'number',spec.type==='choix'?[['','—'],...papRenfoProgressionChoix(spec.id,r,ref).map(x=>[x,papRenfoProgressionValeurAffichee(ref,x,lireNomExercice)])]:null,suggestionsParametre(spec.id));
    if(!qualitatif){field(row,'increment','Incrément'+unit(spec),'number');field(row,'palier','Toutes les (sem.)','number',null,suggestionsParametre('seance.frequence'));field(row,'limite','Limiter à la cible','checkbox');field(advanced,'debut','Début (S)','number',null,suggestionsParametre('seance.frequence'));field(advanced,'fin','Fin (S)','number',null,suggestionsParametre('seance.frequence'));}
    else field(advanced,'changement','Changement (S)','number',null,suggestionsParametre('seance.frequence'));
    function visibility(){for(const name of ['increment','palier','limite'])if(fields[name])fields[name].wrap.hidden=values.methode!=='increment';if(!qualitatif)fields.cible.wrap.firstChild.textContent='Cible'+unit(spec)+(values.methode==='increment'?' (facultative)':'');}
    const details=node('details');details.append(node('summary',qualitatif?'Semaine de changement (facultative pour objectifs seuls)':'Fenêtre de progression (facultative)'),advanced);details.open=spec.id==='exercice.variante'||!!(values.debut||values.fin||values.changement);
    function demande(){
      const choix={methode:values.methode};if(values.methode==='cible'||values.cible.trim()){if(!values.cible.trim())throw Error('Cible à renseigner');choix.cible=qualitatif?values.cible:Number(values.cible);}
      if(values.methode==='increment'){if(!values.increment.trim()||!values.palier.trim())throw Error('Incrément et rythme à renseigner');choix.increment=Number(values.increment);choix.palier=Number(values.palier);if(values.limite)choix.limiteCible=true;}
      if(values.debut||values.fin){if(!values.debut||!values.fin)throw Error('Préciser les deux bornes de la fenêtre');choix.fenetre={debut:Number(values.debut),fin:Number(values.fin)};}
      if(values.changement)choix.semaineChangement=Number(values.changement);return {reference:ref,choix};
    }
    function updatePret(){let pret=false;try{pret=!save.disabled&&sig(lireEtat(),ref)===signature&&JSON.stringify(values)!==JSON.stringify(initial)&&!Object.values(fields).some(f=>!f.wrap.hidden&&f.input.validity.badInput)&&papRenfoCiblesModifiees(lireEtat(),[demande()]);}catch(e){}papRenfoOkSaisie(save,pret);}
    const save=button('OK',()=>{
      if(sig(lireEtat(),ref)!==signature){err.textContent='Contexte modifié : fermer puis rouvrir pour réexaminer.';return;}
      try{papProgressionModifierCibles(lireEtat(),[demande()]);drafts.delete(k);closeEditor();
      }catch(e){err.textContent='Objectif non enregistré : '+e.message+'.';}
    });
    const del=button('Effacer',()=>{if(sig(lireEtat(),ref)!==signature){err.textContent='Contexte modifié : réexaminer la cible.';return;}papProgressionSupprimerCible(lireEtat(),ref);drafts.delete(k);closeEditor();});del.disabled=!c;
    const cancel=button('Fermer',()=>{drafts.delete(k);closeEditor();});
    if(!['renseigne','non_renseigne'].includes(src.etat)||signature!==sig(r,ref)){save.disabled=true;for(const f of Object.values(fields))f.input.disabled=true;err.textContent='Contexte indisponible ou modifié : réexaminer cette cible.';}
    else if(src.etat==='non_renseigne')err.textContent='Départ non renseigné : objectif possible, trajectoire non calculable.';
    actions.append(save,del,cancel);const line=node('div',undefined,'pv-advanced-edit-line');line.append(row,actions);box.append(node('strong',spec.libelle+unit(spec),'pv-advanced-edit-name'),line,details,err);if(spec.id==='exercice.variante')box.append(node('small','Changement choisi par le médecin. Vérifier dosage, technique, matériel, sécurité et tolérance. Aucune adaptation automatique.'));visibility();updatePret();return box;
  }
  // Tableau v6 : une colonne par dosage, départ en lecture seule sous la cible.
  // Les saisies directes utilisent le même registre et les mêmes brouillons que l'éditeur avancé.
  const columns=[['Sér.',['series']],['Rép.',['reps','rightReps','leftReps']],['Tenue (s)',['hold','rightHold','leftHold']],['Durée/sér. (s)',['timedDuration']],['Durée/rép. (s)',['repDuration']],['Repos/rép. (s)',['restReps']],['Repos/sér. (s)',['rest']]];
  const isSimple=c=>!c||(c.methode==='cible'&&!c.fenetre&&!c.semaineChangement);
  const rowInfo=(r,ref)=>({ref,spec:PAP_RENFO_PROGRESSION_REGISTRE[ref.parametre],src:papRenfoProgressionLireSource(r,ref),c:find(r,ref)});
  const eligible=x=>x.c||['renseigne','non_renseigne'].includes(x.src.etat);
  function directCell(r,x,label){
    const {ref,spec,src,c}=x,k=key(ref),d=drafts.get(k),row=node('div',undefined,'pv-advanced-table-cell');
    row.dataset.advancedRef=spec.id;row.dataset.advancedOccurrence=ref.occurrenceId;
    const baseline=src.etat==='renseigne'?String(src.valeur):src.etat==='non_renseigne'?'—':'Indisponible';
    const side=/\.(right|left)/.exec(spec.id)?.[1];
    if(side)row.append(node('span',side==='right'?'D':'G','pv-table-side'));
    const line=node('div',undefined,'pv-table-value');
    const canDirect=isSimple(c)&&(!d||d.direct)&&['renseigne','non_renseigne'].includes(src.etat);
    if(canDirect){
      const proposed=c?String(c.cible):src.etat==='renseigne'?String(src.valeur):'';
      const input=node('input',undefined,'pv-table-input');input.type='number';input.step=spec.type==='decimal'?'any':'1';if(spec.min!==null)input.min=String(spec.min);if(spec.max!==null)input.max=String(spec.max);input.placeholder='—';input.value=d?.values.cible??proposed;
      input.dataset.advancedDirect=k;input.setAttribute('aria-label','Cible '+spec.libelle+' — '+label+(d?' ; saisie non enregistrée':''));input.title='Cible ; départ '+baseline;
      const suggestions=suggestionsParametre(spec.id);if(suggestions?.length)input.dataset.papProgressionSuggestions=JSON.stringify(suggestions);
      input.classList.toggle('pv-table-changed',!!c||!!d);input.classList.toggle('pv-table-draft',!!d);input.disabled=active===k||!!d&&d.signature!==sig(r,ref);
      const startSig=d?.signature??sig(r,ref);
      input.addEventListener('input',()=>{
        const invalid=input.validity.badInput;
        if(!invalid&&input.value===proposed)drafts.delete(k);
        else drafts.set(k,{ref,signature:startSig,direct:true,invalid,cibleProposee:false,values:{methode:'cible',cible:input.value,increment:'',palier:'',limite:false,debut:'',fin:'',changement:''}});
        input.classList.toggle('pv-table-changed',!!c||drafts.has(k));input.classList.toggle('pv-table-draft',drafts.has(k));input.setAttribute('aria-label','Cible '+spec.libelle+' — '+label+(drafts.has(k)?' ; saisie non enregistrée':''));notify();
      });
      input.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();applyDirect();}});
      line.append(input);
      const actions=node('div',undefined,'pv-direct-actions pv-progression-actions');actions.dataset.directActions='';actions.hidden=!d||active===k;
      const err=node('div',undefined,'pv-progression-error');err.setAttribute('role','status');
      const guard=()=>sig(lireEtat(),ref)===startSig;
      const updatePret=()=>papRenfoOkSaisie(save,!input.disabled&&guard()&&!input.validity.badInput&&!!input.value.trim()&&input.value!==proposed&&papRenfoCiblesModifiees(lireEtat(),[{reference:ref,choix:{methode:'cible',cible:Number(input.value)}}]));
      const save=button('OK',()=>{
        if(!guard()){err.textContent='Départ ou cible modifié : rouvrir la cible.';return;}
        if(input.validity.badInput||drafts.get(k)?.invalid||!input.value.trim()){err.textContent='Cible à renseigner.';return;}
        try{papProgressionModifierCibles(lireEtat(),[{reference:ref,choix:{methode:'cible',cible:Number(input.value)}}]);drafts.delete(k);reRender();}
        catch(e){err.textContent='Cible invalide : '+e.message+'.';}
      });save.dataset.directSave='';save.setAttribute('aria-label','Enregistrer la cible '+spec.libelle);
      const clear=button('Effacer',()=>{if(!guard()){err.textContent='Départ ou cible modifié : rouvrir la cible.';return;}papProgressionSupprimerCible(lireEtat(),ref);drafts.delete(k);reRender();});clear.dataset.directClear='';clear.disabled=!c;
      const close=button('Fermer',()=>{drafts.delete(k);reRender();});close.dataset.directCancel='';
      save.disabled=input.disabled;input.addEventListener('input',updatePret);input.addEventListener('change',updatePret);updatePret();actions.append(save,clear,close);
      function reveal(){if(active===k)return;for(const a of corps.querySelectorAll('[data-direct-actions]'))if(a!==actions&&!a.closest('.pv-advanced-table-cell').querySelector('.pv-table-draft'))a.hidden=true;actions.hidden=false;}
      input.addEventListener('focus',reveal);input.addEventListener('click',reveal);input.addEventListener('input',reveal);
      row.append(line,actions,err);
    }
    const b=button(canDirect?'⋯':(c?papRenfoProgressionResumeCible(c):'Définir')+(d?' · saisie en cours':''),()=>{fermerMenus();active=active===k?null:k;reRender();});
    b.className='pv-advanced-target'+(canDirect?' pv-table-method':'');b.setAttribute('aria-expanded',String(active===k));b.setAttribute('aria-label','Options de progression — '+spec.libelle+' — '+label+' ; départ '+baseline);b.title='Incrément, fenêtre, maintien explicite ou effacement';line.append(b);
    if(!line.parentElement)row.append(line);line.after(node('span','Départ '+baseline,'pv-advanced-source'));return row;
  }
  function applyDirect(){
    const r=lireEtat(),s=lireSeance(),ds=[...drafts.values()].filter(d=>d.direct&&d.ref.seanceId===s?.id);if(!ds.length)return;
    const err=corps.querySelector('[data-advanced-direct-error]');
    try{
      const demandes=ds.map(d=>{if(d.signature!==sig(r,d.ref))throw Error('Contexte modifié : réexaminer les cibles concernées');if(d.invalid||!d.values.cible.trim())throw Error('Cible vide ou invalide ; utiliser Effacer pour supprimer une cible');return {reference:d.ref,choix:{methode:'cible',cible:Number(d.values.cible)}};});
      papProgressionModifierCibles(r,demandes);for(const d of ds)drafts.delete(key(d.ref));active=null;reRender();
    }catch(e){if(err)err.textContent='Aucune cible de ce lot enregistrée : '+e.message+'.';}
  }
  function collectif(r,s){
    const params=[['commun.series','Séries'],['commun.reps','Répétitions'],['commun.hold','Tenue (s)'],['commun.rest','Repos entre séries (s)'],['commun.restReps','Repos entre répétitions (s)'],['commun.timedDuration','Durée / série (s)']];
    const d=collectifs.get(s.id);if(!d)return;
    const box=node('div',undefined,'pv-advanced-editor pv-progression-slot');box.dataset.advancedCollective='';
    const fields=node('div',undefined,'pv-advanced-inputs'),actions=node('div',undefined,'pv-progression-actions');
    const param=node('select');param.dataset.collectiveParam='';param.replaceChildren(...params.map(([v,t])=>new Option(t,v)));param.value=d.param;
    const pLabel=node('label',undefined,'pv-advanced-field');pLabel.append(node('span','Paramètre'),param);
    const input=node('input');input.type='number';input.step='1';input.min=String(PAP_RENFO_PROGRESSION_REGISTRE[d.param].min);input.value=d.raw;input.dataset.collectiveValue='';input.dataset.papProgressionSuggestions=JSON.stringify(suggestionsParametre(d.param)||[]);
    const vLabel=node('label',undefined,'pv-advanced-field');vLabel.append(node('span','Cible commune'),input);fields.append(pLabel,vLabel);
    const opts=choixCollectifs(r,s,d.param),group=node('div',undefined,'pv-progression-collectif');group.setAttribute('role','group');group.setAttribute('aria-label','Exercices concernés par le dosage commun');
    const context=()=>JSON.stringify([s.id,papProgressionPlan(lireEtat())?.horizon??null,signatureCollective(lireEtat(),choixCollectifs(lireEtat(),lireSeance(),d.param))]);
    const err=node('div',undefined,'pv-progression-error');err.setAttribute('role','status');
    const save=button('Appliquer aux cibles vides',()=>{
      if(lireSeance()?.id!==s.id||context()!==d.signature){err.textContent='Contexte modifié : fermer puis rouvrir le dosage commun.';save.disabled=true;return;}
      try{
        if(d.invalid||!d.raw.trim())throw Error('Cible à renseigner');
        const refs=opts.filter(o=>d.selection.includes(o.item.occurrenceId)).flatMap(o=>o.refs);
        if(!refs.length)throw Error('Choisir les exercices concernés');
        papProgressionModifierCibles(lireEtat(),refs.map(reference=>({reference,choix:{methode:'cible',cible:Number(d.raw)}})),{videsSeulement:true});
        collectifs.delete(s.id);reRender();status.textContent=refs.length+' cible(s) individuelle(s) complétée(s). '+status.textContent;
      }catch(e){err.textContent='Aucune cible enregistrée : '+e.message+'.';}
    });save.dataset.collectiveApply='';
    const cancel=button('Fermer',()=>{collectifs.delete(s.id);reRender();});
    const update=()=>{const caduc=context()!==d.signature;save.disabled=caduc||!d.selection.length||!d.raw.trim()||d.invalid;papRenfoOkSaisie(save,!save.disabled&&papRenfoCiblesModifiees(lireEtat(),opts.filter(o=>d.selection.includes(o.item.occurrenceId)).flatMap(o=>o.refs).map(reference=>({reference,choix:{methode:'cible',cible:Number(d.raw)}})),{videsSeulement:true}));param.disabled=!!(d.raw!==''||d.selection.length||d.invalid);if(caduc)err.textContent='Contexte modifié : fermer puis rouvrir le dosage commun.';notify();};
    param.addEventListener('change',()=>{if(param.disabled)return;d.param=param.value;d.signature=JSON.stringify([s.id,papProgressionPlan(lireEtat())?.horizon??null,signatureCollective(lireEtat(),choixCollectifs(lireEtat(),s,d.param))]);reRender();});
    input.addEventListener('input',()=>{d.raw=input.value;d.invalid=input.validity.badInput;update();});
    for(const o of opts){const l=node('label'),check=node('input');check.type='checkbox';check.value=o.item.occurrenceId;check.disabled=!o.refs.length;check.checked=!check.disabled&&d.selection.includes(check.value);const txt=node('span',(lireNomExercice(o.item)||o.item.id)+(!o.refs.length?' — cibles ou saisies protégées':o.refs.length<o.eligibles?' — côté restant uniquement':''));l.append(check,txt);group.append(l);check.addEventListener('change',()=>{d.selection=[...group.querySelectorAll('input:checked:not(:disabled)')].map(x=>x.value);update();});}
    if(!opts.length)group.append(node('span','Aucun exercice compatible.'));
    actions.append(save,cancel);box.append(fields,group,actions,err);corps.append(box);update();
  }
  function exerciseTable(r,s,refs){
    if(!s.exercices.length)return;
    const all=s.exercices.map(ex=>({ex,label:lireNomExercice(ex)||ex.id,rows:refs.filter(ref=>ref.occurrenceId===ex.occurrenceId).map(ref=>rowInfo(r,ref)).filter(eligible)}));
    const matches=(x,col)=>col[1].includes(x.spec.champ);
    const cols=columns.filter((col,i)=>i<3||!compactColumns||all.some(a=>a.rows.some(x=>matches(x,col)&&(x.c||drafts.has(key(x.ref))||active===key(x.ref)))));
    const controls=node('div',undefined,'pv-table-controls');controls.append(node('strong','Valeurs visées par exercice'));
    const toggle=button(compactColumns?'Afficher durée et repos':'Réduire durée et repos',()=>{compactColumns=!compactColumns;reRender();});toggle.setAttribute('aria-pressed',String(compactColumns));controls.append(toggle);const common=button('Dosage commun',()=>{fermerMenus();if(collectifs.has(s.id))return;const param=s.organisation?.format===PAP_RENFO_CIRCUIT_ENCHAINE?'commun.reps':'commun.series';collectifs.set(s.id,{param,raw:'',invalid:false,selection:[],signature:JSON.stringify([s.id,papProgressionPlan(r)?.horizon??null,signatureCollective(r,choixCollectifs(r,s,param))])});reRender();});common.dataset.advancedCollectiveToggle='';common.setAttribute('aria-expanded',String(collectifs.has(s.id)));common.disabled=collectifs.has(s.id);controls.append(common);corps.append(controls);collectif(r,s);
    const table=node('table',undefined,'pv-advanced-table');table.setAttribute('aria-label','Cibles par exercice');const head=node('thead'),hr=node('tr');
    for(const label of ['Exercice',...cols.map(c=>c[0]),'Options']){const th=node('th',label);th.scope='col';hr.append(th);}head.append(hr);table.append(head);const body=node('tbody');
    for(const a of all){
      const tr=node('tr',undefined,'pv-table-exercise');const th=node('th',a.label,'pv-table-name');th.scope='row';tr.append(th);
      for(const col of cols){const td=node('td');td.dataset.label=col[0];const items=a.rows.filter(x=>matches(x,col));if(items.length)for(const x of items)td.append(directCell(r,x,a.label));else td.append(node('span','—','pv-table-na'));tr.append(td);}
      const extra=a.rows.filter(x=>!columns.some(col=>matches(x,col))),td=node('td',undefined,'pv-table-options');td.dataset.label='Options';
      const count=extra.filter(x=>x.c||drafts.has(key(x.ref))).length;
      const more=button('Options'+(count?' ('+count+')':''),()=>{if(expanded.has(a.ex.occurrenceId))expanded.delete(a.ex.occurrenceId);else expanded.add(a.ex.occurrenceId);reRender();});more.setAttribute('aria-expanded',String(expanded.has(a.ex.occurrenceId)||extra.some(x=>key(x.ref)===active)));more.setAttribute('aria-label','Options de '+a.label+(count?' ('+count+' cible(s))':''));td.append(more);tr.append(td);body.append(tr);
      const selected=a.rows.find(x=>key(x.ref)===active);
      if(expanded.has(a.ex.occurrenceId)||extra.some(x=>key(x.ref)===active)){
        const er=node('tr',undefined,'pv-table-expanded'),cell=node('td');cell.colSpan=cols.length+2;const fields=node('div',undefined,'pv-advanced-rows');
        for(const x of extra){const row=node('div',undefined,'pv-advanced-row');row.dataset.advancedRef=x.spec.id;row.dataset.advancedOccurrence=a.ex.occurrenceId;row.append(node('span',x.spec.libelle+unit(x.spec),'pv-advanced-param'));const source=node('span',x.src.etat==='renseigne'?papRenfoProgressionValeurAffichee(x.ref,x.src.valeur,lireNomExercice):'—','pv-advanced-source');const b=button((x.c?papRenfoProgressionResumeCible(x.c,'',lireNomExercice):'Définir')+(drafts.has(key(x.ref))?' · saisie en cours':''),()=>{active=active===key(x.ref)?null:key(x.ref);reRender();});b.className='pv-advanced-target';b.setAttribute('aria-expanded',String(active===key(x.ref)));row.append(source,b);fields.append(row);}cell.append(fields);er.append(cell);body.append(er);
      }
      if(selected){const er=node('tr',undefined,'pv-table-expanded'),cell=node('td');cell.colSpan=cols.length+2;cell.append(editor(selected.ref,selected.spec,selected.src,selected.c));er.append(cell);body.append(er);}
    }
    table.append(body);corps.append(table);
    const actions=node('div',undefined,'pv-table-controls');const apply=button('Appliquer les cibles saisies',applyDirect);apply.dataset.advancedApplyDirect='';actions.append(apply);const err=node('span',undefined,'pv-progression-error');err.dataset.advancedDirectError='';err.setAttribute('role','status');actions.append(err);corps.append(actions);
  }
  function render(){
    const r=lireEtat(),s=lireSeance();if(!s)return;
    const signature=JSON.stringify([r,s.id]);if(signature===renderSig)return;renderSig=signature;
    if(sessionAffichee!==s.id){active=null;sessionAffichee=s.id;}
    fermerMenus();corps.replaceChildren();
    const basic=new Set(['seance.frequence','seance.duree','seance.intensite','organisation.rounds','organisation.series','exercice.series','exercice.reps','exercice.hold','exercice.rightReps','exercice.leftReps','exercice.rightHold','exercice.leftHold']);
    const specs=papRenfoProgressionRegistre(),refs=[];
    for(const spec of specs){if(spec.portee==='commun')continue;if(spec.portee==='exercice'){for(const ex of s.exercices)refs.push({seanceId:s.id,parametre:spec.id,occurrenceId:ex.occurrenceId});}else refs.push({seanceId:s.id,parametre:spec.id});}
    for(const c of papProgressionPlan(r)?.seances.find(x=>x.seanceId===s.id)?.cibles??[])if(!refs.some(ref=>key(ref)===key(c.reference)))refs.push(c.reference);
    function group(label,groupRefs,groupId){
      const sect=node('section',undefined,'pv-advanced-group');sect.append(node('strong',label,'pv-advanced-group-name'));
      const rows=groupRefs.map(ref=>({ref,spec:PAP_RENFO_PROGRESSION_REGISTRE[ref.parametre],src:papRenfoProgressionLireSource(r,ref),c:find(r,ref)})).filter(x=>x.c||['renseigne','non_renseigne'].includes(x.src.etat));
      if(!rows.length)return;
      const core=node('div',undefined,'pv-advanced-rows'),extra=node('div',undefined,'pv-advanced-rows');
      for(const {ref,spec,src,c} of rows){const k=key(ref),row=node('div',undefined,'pv-advanced-row');row.dataset.advancedRef=ref.parametre;row.dataset.advancedOccurrence=ref.occurrenceId??'';
        const court={'seance.frequence':'Séances/sem.','seance.duree':'Durée (min)','seance.intensite':'Intensité','organisation.rounds':'Tours','organisation.series':'Séries / tour','organisation.restSeries':'Repos séries / tour (s)','exercice.series':'Séries','exercice.reps':'Rép.','exercice.hold':'Tenue (s)','exercice.rightReps':'Rép. D','exercice.leftReps':'Rép. G','exercice.rightHold':'Tenue D (s)','exercice.leftHold':'Tenue G (s)','exercice.restReps':'Repos/rép. (s)','exercice.timedDuration':'Durée/sér. (s)','exercice.repDuration':'Durée/rép. (s)','exercice.rest':'Repos/sér. (s)','exercice.restAfter':'Transition spécifique (s)','organisation.restEx':'Transition (s)','organisation.restRounds':'Repos/tour (s)','organisation.warmup':'Échauff. (min)','organisation.cooldown':'Retour au calme (min)','exercice.load':'Résistance','exercice.loadDetail':'Précision résistance'};
        const name=node('span',court[spec.id]||spec.libelle+unit(spec),'pv-advanced-param');name.title=spec.libelle+unit(spec);
        const source=node('span',src.etat==='renseigne'?papRenfoProgressionValeurAffichee(ref,src.valeur,lireNomExercice):src.etat==='non_renseigne'?'—':'Indisponible','pv-advanced-source');source.title='Départ issu de la prescription initiale';
        const b=button((c?papRenfoProgressionResumeCible(c,'',lireNomExercice):'Définir')+(drafts.has(k)?' · saisie en cours':''),()=>{fermerMenus();active=active===k?null:k;reRender();});b.className='pv-advanced-target';b.setAttribute('aria-label','Cible '+spec.libelle+' — '+label+' ; départ '+source.textContent+' ; '+(c?papRenfoProgressionResumeCible(c,unit(spec),lireNomExercice):'non définie'));b.setAttribute('aria-expanded',String(active===k));const pair=node('div',undefined,'pv-advanced-pair');const arrow=node('span','→','pv-advanced-arrow');arrow.setAttribute('aria-hidden','true');pair.append(source,arrow,b);row.append(name,pair);
        const destination=basic.has(spec.id)?core:extra;destination.append(row);if(active===k)destination.append(editor(ref,spec,src,c));}
      if(core.childElementCount)sect.append(core);
      if(extra.childElementCount){const d=node('details',undefined,'pv-advanced-extra');const n=rows.filter(x=>!basic.has(x.spec.id)&&(x.c||drafts.has(key(x.ref)))).length;d.append(node('summary','Options'+(n?' ('+n+')':'')),extra);d.firstChild.title='Paramètres supplémentaires de '+label;d.open=expanded.has(groupId)||rows.some(x=>!basic.has(x.spec.id)&&key(x.ref)===active);d.addEventListener('toggle',()=>{if(d.open)expanded.add(groupId);else expanded.delete(groupId);});sect.append(d);}corps.append(sect);
    }
    group(s.nom||'Séance '+(r.seances.indexOf(s)+1),refs.filter(ref=>!ref.occurrenceId),'session:'+s.id);
    exerciseTable(r,s,refs);
    const orphans=refs.filter(ref=>ref.occurrenceId&&!s.exercices.some(ex=>ex.occurrenceId===ref.occurrenceId));if(orphans.length)group('Exercices retirés — cibles à réexaminer',orphans,'orphans:'+s.id);
    const original=papProgressionConsignes(r,s.id),draft=notes.get(s.id);note.value=draft?.text??original;
    $('papRenfoAdvancedNotesWrap').open=!!(original||draft)||$('papRenfoAdvancedNotesWrap').open;
    $('papRenfoAdvancedNotesStatus').textContent=draft&&draft.original!==original?'Consigne modifiée ailleurs : annuler puis réexaminer.':'';notify();
  }
  note.addEventListener('input',()=>{const s=lireSeance();if(!s)return;const original=notes.get(s.id)?.original??papProgressionConsignes(lireEtat(),s.id);if(note.value===original)notes.delete(s.id);else notes.set(s.id,{original,text:note.value});notify();});
  $('papRenfoAdvancedSaveNotes').addEventListener('click',()=>{const r=lireEtat(),s=lireSeance(),d=s&&notes.get(s.id);if(!d)return;if(d.original!==papProgressionConsignes(r,s.id)){$('papRenfoAdvancedNotesStatus').textContent='Contexte modifié : annuler puis réexaminer.';return;}papProgressionModifierConsignes(r,s.id,d.text);notes.delete(s.id);reRender();});
  $('papRenfoAdvancedCancelNotes').addEventListener('click',()=>{const s=lireSeance();if(s)notes.delete(s.id);reRender();});
  function discard(){drafts.clear();notes.clear();collectifs.clear();active=null;renderSig=null;if(!panel.hidden)render();notify();}
  return {render,pending,discard,hasDraft:k=>drafts.has(k),ecarterSeancesRetirees(ids){for(const [k,d] of drafts)if(!ids.has(d.ref.seanceId))drafts.delete(k);for(const m of [notes,collectifs])for(const id of m.keys())if(!ids.has(id))m.delete(id);if(active&&!ids.has(JSON.parse(active).seanceId))active=null;},reset(){drafts.clear();notes.clear();collectifs.clear();expanded.clear();active=null;renderSig=null;sessionAffichee=null;compactColumns=false;corps.replaceChildren();note.value='';status.textContent='';}};
}

// 7.5c-2b-1 : sélection et lecture du calendrier. Les calculs et mutations
// restent ceux des modules métier ; sélection et pagination sont des états UI.
function papRenfoInstallerCalendrier(panel,{lireEtat,lireSeance,lireNomExercice,fermerMenus,refresh,saisiesEnCours,suggestionsParametre,ouvrirMenu,verifierExamen,apresRetenue}){
  const $=id=>panel.querySelector('#'+id),choices=$('papRenfoCalendarChoices'),body=$('papRenfoCalendarBody'),status=$('papRenfoCalendarStatus'),confirm=$('papRenfoCalendarConfirm');
  const selected=new Map(),pages=new Map();let signature=null,draft=null,firstWeek=1,extraDirty=false,ignoreExtra=false;
  const make=(tag,text,cls)=>{const el=document.createElement(tag);if(text!==undefined)el.textContent=text;if(cls)el.className=cls;return el;};
  const btn=(text,fn)=>{const b=make('button',text);b.type='button';b.addEventListener('click',fn);return b;};
  const key=ref=>papProgressionCle(ref),stateSig=()=>JSON.stringify(lireEtat());
  const planFor=(r,s)=>papProgressionPlan(r)?.seances.find(x=>x.seanceId===s.id);
  const nom=(s,ref)=>{const x=s.exercices.find(e=>e.occurrenceId===ref.occurrenceId);return x?(lireNomExercice(x)||x.id):ref.occurrenceId?'Exercice retiré ('+ref.occurrenceId+')':'Séance';};
  const label=(s,ref)=>{const spec=PAP_RENFO_PROGRESSION_REGISTRE[ref.parametre];return nom(s,ref)+' — '+spec.libelle+(spec.unite?' ('+spec.unite+')':'');};
  const formatMinutes=n=>n==null?'—':new Intl.NumberFormat('fr-FR',{maximumFractionDigits:2}).format(n/60)+' min';
  const formatTotal=b=>`${b?.frequence==null?'Nombre de séances non déterminé':b.frequence+' séance(s)'} · ${b?.volumeSecondes==null?'volume non déterminé':formatMinutes(b.volumeSecondes)+'/sem.'}`;
  function cancel(){confirm.hidden=true;confirm.replaceChildren();closeReview();}
  function activeRefs(r,s){return (planFor(r,s)?.cibles??[]).filter(c=>papRenfoProgressionLireSource(r,c.reference).etat==='renseigne').map(c=>c.reference);}
  const explain=code=>({collision_variantes:'Conflit : deux occurrences auraient la même variante',variante_indisponible:'Variante devenue indisponible : réexaminer la cible ou la retouche',plan_indisponible:'Plan indisponible',limite_technique_calendrier:'Durée hors limite technique du calendrier',horizon_invalide:'Durée invalide',depart_absent:'Départ non renseigné',depart_invalide:'Départ invalide',source_indisponible:'Source indisponible',non_eligible:'Paramètre non applicable',exercice_absent:'Exercice retiré',cible_invalide:'Cible invalide',fenetre_incompatible:'Fenêtre incompatible avec la durée du plan',increment_invalide:'Incrément ou rythme invalide',limite_cible_incompatible:'Limite incompatible avec l’incrément',horizon_sans_transition:'S1 est le départ : prévoir une durée compatible avec le changement',semaine_changement_requise:'Préciser la semaine de changement du paramètre qualitatif',semaine_changement_incompatible:'Semaine de changement incompatible',valeur_hors_limites:'Une valeur calculée dépasse les limites de saisie',arrondi_non_representable:'Précision numérique non représentable',cible_non_atteinte_par_increment:'Cible non atteinte avec l’incrément choisi',calendrier_a_reexaminer:'calendrier à réexaminer',calendrier_partiel:'calendrier partiel',semaine_hors_horizon:'semaine hors durée actuelle',semaine_hors_calendrier:'semaine non calculée',calendrier_absent:'calendrier absent',depart_indisponible:'départ indisponible'})[code]||'Paramètres à vérifier';
  function guard(savingExtra=false){ignoreExtra=savingExtra;const p=saisiesEnCours();ignoreExtra=false;if(p.enCours||p.horizonModifie){status.textContent='Enregistrer ou abandonner les saisies en cours et appliquer la durée du plan avant le calcul.';return false;}return true;}
  // Toutes les séances dans le même calendrier, publication atomique du calcul.
  function execute(c,mode){
    cancel();if(!guard())return;
    if(c.signature!==stateSig()){status.textContent='Contexte modifié : relancer le calcul.';return;}
    try{
      const live=lireEtat(),copie=structuredClone(live),messages=[];
      for(const {id,refs} of c.demandes){
        const result=papRenfoProgressionGenererCalendrier(copie,id,refs,mode);
        if(!result.ok)throw Error((live.seances.find(s=>s.id===id)?.nom||'Séance '+(live.seances.findIndex(s=>s.id===id)+1))+' : '+(result.problemes??[]).map(x=>explain(x.code)).join(' ; '));
        for(const p of result.problemes??[])messages.push(explain(p.code));
      }
      live.progression=copie.progression;tableOpen=true;firstWeek=1;signature=null;refresh();status.textContent='Calendriers calculés, non retenus.'+(messages.length?' Points à examiner : '+messages.join(' ; '):'');
    }catch(e){status.textContent='Aucun calendrier publié : '+e.message;}
  }
  function request(necessaire=false){
    fermerMenus();cancel();if(!guard())return;
    const r=lireEtat(),h=papProgressionSemaines(papProgressionPlan(r)?.horizon);
    if(!h.ok){status.textContent='Durée du plan absente ou non convertible en calendrier.';return;}
    const tous=r.seances.map(s=>({id:s.id,refs:activeRefs(r,s)})).filter(d=>d.refs.length);
    const demandes=necessaire?tous.filter(d=>{const cal=papProgressionLireCalendrier(r,d.id);return !cal||cal.aReexaminer||cal.bilanAReexaminer||cal.semaines!==h.semaines||JSON.stringify(cal.contexte.horizon)!==JSON.stringify(papProgressionPlan(r).horizon)||cal.lignes.length!==d.refs.length||d.refs.some(ref=>!cal.lignes.some(l=>key(l.reference)===key(ref)));}):tous;
    if(!demandes.length){status.textContent=tous.length?'Calendrier actuel conservé, aucun recalcul nécessaire. Les objectifs hors calendrier restent distincts.':'Objectifs retenus si valides ; aucune cible calculable. Préciser les départs en Détaillée.';return;}
    if(demandes.some(d=>!papProgressionModeDuree(r,d.id))){status.textContent='Choisir la source de durée de chaque séance progressive (en haut du Progressif).';return;}
    const hasRetouches=demandes.some(d=>papProgressionLireCalendrier(r,d.id)?.retouches.length);
    const c={demandes,signature:stateSig()};
    if(!h.approximatif&&!hasRetouches){execute(c);return;}
    confirm.hidden=false;
    if(h.approximatif)confirm.append(make('p',`${papProgressionPlan(r).horizon.valeur} mois ≈ ${h.semaines} semaines. Conversion approximative pour le calendrier seulement.`));
    if(hasRetouches)confirm.append(make('p','Retouches existantes : choisir leur devenir pour les séances recalculées.'),btn('Recalculer en conservant les retouches',()=>execute(c,'conserver')),btn('Recalculer en remplaçant les retouches',()=>execute(c,'remplacer')));
    else confirm.append(btn('Confirmer la conversion et calculer',()=>execute(c)));
    confirm.append(btn('Annuler',()=>{cancel();status.textContent='Calcul annulé ; calendriers conservés.';}));
  }
  // Une seule retouche en cours, conservée lors des changements de vue.
  // Aucune valeur du calendrier n'est modifiée avant OK.
  const editor=make('div',undefined,'pv-calendar-editor pv-progression-actions');editor.hidden=true;editor.id='papRenfoCalendarEdit';body.before(editor);
  function findCell(d){return [...body.querySelectorAll('[data-calendar-edit]')].find(e=>e.dataset.calendarSession===d.id&&e.dataset.calendarEdit===d.ref.parametre&&e.dataset.calendarOccurrence===(d.ref.occurrenceId??'')&&e.closest('tr')?.dataset.calendarWeek===String(d.w));}
  function positionEdit(){if(!draft||editor.hidden)return;const a=findCell(draft);if(!a?.getClientRects().length){editor.style.visibility='hidden';return;}const r=a.getBoundingClientRect(),vv=window.visualViewport,x=vv?.offsetLeft??0,y=vv?.offsetTop??0,w=vv?.width??window.innerWidth,h=vv?.height??window.innerHeight,m=6;
    if(r.bottom<y||r.top>y+h){editor.style.visibility='hidden';return;}editor.style.visibility='visible';editor.style.width=Math.min(340,w-2*m)+'px';editor.style.maxHeight=Math.max(0,h-2*m)+'px';const er=editor.getBoundingClientRect();editor.style.left=Math.max(x+m,Math.min(r.left,x+w-er.width-m))+'px';editor.style.top=Math.max(y+m,Math.min(r.bottom+3,y+h-er.height-m))+'px';}
  window.addEventListener('resize',positionEdit);window.addEventListener('scroll',positionEdit,true);window.visualViewport?.addEventListener('resize',positionEdit);window.visualViewport?.addEventListener('scroll',positionEdit);
  function restoreCell(d){const a=findCell(d);if(a?.getClientRects().length){a.focus({preventScroll:true});papRenfoVisibiliteMinimale(a);}}
  function discardEdit(restore=false){const d=draft;fermerMenus();draft=null;editor.hidden=true;editor.replaceChildren();editor.removeAttribute('style');verifierExamen();if(restore&&d)restoreCell(d);}

  function editCell(s,ref,w,v,declencheur){
    if(draft){status.textContent='Terminer ou fermer la retouche en cours avant d’en ouvrir une autre.';papRenfoVisibiliteMinimale(editor.querySelector('#papRenfoCalendarEditValue'));return;}
    if(!guard())return;
    const live=cellValue(lireEtat(),s.id,ref,w);
    if(!lireEtat().seances.some(x=>x.id===s.id)||JSON.stringify(live)!==JSON.stringify(v)){signature=null;render();status.textContent='Cellule modifiée : examiner la valeur actuelle.';return;}
    let inputRepere=null;papRenfoGarderRepere(declencheur,()=>{
    cancel();fermerMenus();
    const spec=PAP_RENFO_PROGRESSION_REGISTRE[ref.parametre],qual=['choix','texte'].includes(spec.type);
    const d={id:s.id,ref,w,signature:stateSig()};draft=d;editor.replaceChildren();editor.hidden=false;
    const title=make('strong',`Séance ${lireEtat().seances.findIndex(x=>x.id===s.id)+1} · S${w} — ${label(s,ref)}`),input=make(spec.type==='choix'?'select':'input');input.id='papRenfoCalendarEditValue';input.setAttribute('aria-label',title.textContent);
    if(spec.type==='choix'){const opts=papRenfoProgressionChoix(spec.id,lireEtat(),ref);input.replaceChildren(new Option('—',''),...opts.map(x=>new Option(papRenfoProgressionValeurAffichee(ref,x,lireNomExercice),x)));if(v.valeur!=null&&!opts.includes(v.valeur)){const o=new Option(papRenfoProgressionValeurAffichee(ref,v.valeur,lireNomExercice)+' — indisponible',v.valeur);o.disabled=true;input.append(o);}}
    else{input.type=qual?'text':'number';if(!qual){input.step=spec.type==='entier'?'1':'any';const menu=suggestionsParametre(spec.id);if(menu.length)input.dataset.papProgressionSuggestions=JSON.stringify(menu);}}
    input.value=v.valeur==null?'':String(v.valeur);const err=make('span',undefined,'pv-calendar-warning');err.setAttribute('role','status');
    function apply(remove){
      if(draft!==d||d.signature!==stateSig()||!lireEtat().seances.some(x=>x.id===d.id)){err.textContent='Contexte modifié : fermer et rouvrir la cellule pour réexaminer.';return;}
      try{let changed=false;if(remove)changed=papProgressionSupprimerRetouche(lireEtat(),d.id,d.ref,d.w);else{if(!input.value.trim())throw Error('Valeur à renseigner');const value=qual?input.value:Number(input.value);if(value!==v.valeur)changed=papProgressionModifierRetouche(lireEtat(),d.id,d.ref,d.w,value);}
        discardEdit();signature=null;refresh();restoreCell(d);status.textContent=!changed?'Aucune modification de la cellule.':remove?'Retouche supprimée ; valeur calculée restaurée.':'Cellule enregistrée ; calendrier de travail.';
      }catch(e){err.textContent='Retouche non enregistrée : '+e.message;}
    }
    const save=btn('OK',()=>apply(false)),remove=btn('Restaurer la valeur de base',()=>apply(true));remove.disabled=!v.personnalisee;
    const updatePret=()=>{let pret=false;try{const value=qual?input.value:Number(input.value);pret=draft===d&&d.signature===stateSig()&&lireEtat().seances.some(x=>x.id===d.id)&&!input.validity.badInput&&!!input.value.trim()&&value!==v.valeur&&papProgressionModifierRetouche({...lireEtat()},d.id,d.ref,d.w,value);}catch(e){}papRenfoOkSaisie(save,pret);};input.addEventListener('input',updatePret);input.addEventListener('change',updatePret);updatePret();
    editor.append(title,input,save,remove,btn('Fermer la retouche',()=>discardEdit(true)),err);verifierExamen();
    inputRepere=input;});
    positionEdit();if(inputRepere.type==='text'||inputRepere.tagName==='SELECT')inputRepere.focus({preventScroll:true});else ouvrirMenu(inputRepere);
  }
  function requestClear(s){
    if(!guard())return;cancel();const sig=stateSig();confirm.hidden=false;confirm.append(make('p','Effacer le calendrier de cette séance et ses retouches ? Les objectifs et la prescription initiale sont conservés.'),btn('Confirmer l’effacement du calendrier',()=>{cancel();if(!guard())return;if(sig!==stateSig()||!lireEtat().seances.some(x=>x.id===s.id)){status.textContent='Contexte modifié : relancer la demande.';return;}papProgressionEffacerCalendrier(lireEtat(),s.id);signature=null;refresh();status.textContent='Calendrier effacé ; objectifs conservés.';}),btn('Annuler',cancel));
  }
  // Examen local à la séance : même moteur et même contrat que la retenue.
  const review=make('div',undefined,'pv-calendar-review');review.id='papRenfoCalendarReview';review.hidden=true;body.before(review);
  function closeReview(){review.hidden=true;review.replaceChildren();}
  function describeIssue(s,x,semaines){
    const week=x.semaine??(x.code==='cible_finale_differente'?semaines:null);
    const where=(week?`S${week} — `:'')+(x.reference?label(s,x.reference)+' : ':'');
    const display=v=>papRenfoProgressionValeurAffichee(x.reference,v,lireNomExercice);
    if(x.code==='changement_variante_a_examiner')return where+display(x.depart)+' → '+display(x.valeur)+' ; vérifier dosage, matériel, technique, sécurité et tolérance. Aucune adaptation automatique.';
    return where+({retouche_hors_calendrier_conservee:'Retouche hors calendrier conservée, non retenue',retouche_hors_fenetre:'Retouche hors fenêtre de progression',jours_indicatifs_incoherents:'Jours indicatifs à réexaminer',cible_finale_differente:`Valeur finale ${display(x.valeur)} différente de la cible ${display(x.cible)}`}[x.code]||explain(x.code));
  }
  function describeLine(p){return p?.ok?`${p.bilan.frequence??'—'} séance(s) × ${formatMinutes(p.bilan.dureeSecondes)} · ${p.bilan.volumeSecondes==null?'volume non déterminé':formatMinutes(p.bilan.volumeSecondes)+'/sem.'}`:'Bilan non déterminé';}
  function requestReview(s){
    fermerMenus();cancel();if(!guard())return;
    const r=lireEtat(),cal=papProgressionLireCalendrier(r,s.id);if(!cal||!lireEtat().seances.some(x=>x.id===s.id))return;
    const sig=stateSig(),refs=cal.lignes.map(l=>l.reference);
    review.hidden=false;review.append(make('strong','Examen du calendrier — '+(s.nom||'Séance '+(r.seances.indexOf(s)+1))));
    review.append(make('p',`S1–S${cal.semaines} · ${refs.length} paramètre(s).`));
    const opts=make('div',undefined,'pv-calendar-choices');
    const checkbox=(text)=>{const l=make('label'),c=make('input');c.type='checkbox';l.append(c,make('span',text));opts.append(l);return c;};
    const reexam=checkbox('Réexaminer et conserver les paliers existants sans recalcul');
    const prior=papRenfoProgressionLireRetenue(r,s.id);
    const mode=papProgressionModeDuree(r,s.id);
    const duration={checked:mode==='calculee'};
    if(!mode){review.append(make('p','Choisir la source de durée puis recalculer avant de retenir.'));review.append(btn('Fermer l’examen',closeReview));return;}
    review.append(make('p',mode==='calculee'?'Durée issue des exercices (S2+).':'Durée totale souhaitée (S2+).'));
    reexam.parentElement.hidden=!(cal.aReexaminer||cal.bilanAReexaminer);
    const details=make('div');const actions=make('div',undefined,'pv-progression-actions');
    const close=btn('Fermer l’examen',closeReview);
    const save=btn('Retenir ce calendrier',()=>{
      if(!guard())return;
      if(sig!==stateSig()||!lireEtat().seances.some(x=>x.id===s.id)){save.disabled=true;details.textContent='Contexte modifié : fermer puis examiner à nouveau.';return;}
      if(save.disabled)return;
      try{papRenfoProgressionRetenirCalendrier(lireEtat(),s.id,{reexaminer:reexam.checked,dureeCalculee:duration.checked});closeReview();signature=null;apresRetenue();refresh();status.textContent='Calendrier retenu pour cette séance ; prescription initiale et autres séances inchangées.';}
      catch(e){save.disabled=true;details.textContent='Calendrier non retenu : '+e.message;}
    });save.className='pv-calendar-retain';
    function examine(){
      save.disabled=true;details.replaceChildren();
      if(sig!==stateSig()||!lireEtat().seances.some(x=>x.id===s.id)){details.textContent='Contexte modifié : examiner à nouveau.';return;}
      if(!guard()){details.textContent='Saisies en cours : terminer avant de retenir.';return;}
      const options={reexaminer:reexam.checked,dureeCalculee:duration.checked};
      try{
        const result=papRenfoProgressionExaminerCalendrier(r,s.id,options);
        // Simulation éphémère uniquement pour présenter le bilan qui serait retenu.
        const vue=structuredClone(r);papRenfoProgressionRetenirCalendrier(vue,s.id,options);
        const initial=papRenfoProgressionProjeterSemaine(vue,s.id,1),fin=papRenfoProgressionProjeterSemaine(vue,s.id,cal.semaines,{references:refs,dureeCalculee:options.dureeCalculee});
        details.append(make('p','Départ : '+describeLine(initial)+' ; échéance : '+describeLine(fin)));
        details.append(make('p',options.dureeCalculee?'Durées S2+ calculées des éléments renseignés ; S1 inchangée.':'Durées souhaitées conservées pour S2+ ; S1 inchangée.'));
        if(options.reexaminer)details.append(make('p','Paliers existants conservés, sans recalcul : vérifier leur cohérence avec le départ actuel.','pv-calendar-warning'));
        if(result.partiel)details.append(make('p','Retenue partielle : seules les cibles du calendrier seront retenues ; les autres restent en préparation.','pv-calendar-warning'));
        if(!papRenfoProgressionLireRetenue(vue,s.id).initialePrescriptible)details.append(make('p','Séance initiale non prescriptible : cette retenue ne rend pas la séance initiale prescriptible.','pv-calendar-warning'));
        const notes=planFor(r,s)?.consignes;if(notes)details.append(make('p','Consignes : '+notes));
        let nonInclus=false;for(let w=1;w<=cal.semaines;w++){const x=papRenfoProgressionProjeterSemaine(vue,s.id,w,{references:refs,dureeCalculee:options.dureeCalculee});if(x.ok&&x.calcul.nonInclus?.length)nonInclus=true;}
        if(nonInclus)details.append(make('p','Repos/rép. non renseignés : non inclus dans certaines durées calculées.','pv-calendar-warning'));
        for(const x of result.problemes)details.append(make('p',describeIssue(s,x,cal.semaines),'pv-calendar-warning'));
        if(r.seances.length>1)details.append(make('p','Toutes séances prescriptibles à l’échéance après cette retenue : '+formatTotal(papRenfoProgressionBilanSemaine(vue,cal.semaines).retenues)));
        details.append(make('p','Cette séance uniquement. Prescription initiale inchangée.'));
        save.disabled=false;
      }catch(e){if(e.message==='Réexamen explicite requis'||e.message.startsWith('Base de calcul non confirmée'))reexam.parentElement.hidden=false;details.append(make('p','Calendrier non retenable avec ces choix : '+(e.message==='duree_exacte_indisponible'?'durée calculée complète non estimée indisponible pour au moins une semaine. Compléter les données initiales ou choisir explicitement une autre source puis recalculer.':e.message),'pv-calendar-warning'));}
    }
    reexam.addEventListener('change',examine);
    actions.append(save,close);review.append(opts,details,actions);examine();
  }
  const courts={'exercice.variante':'Variante effective','seance.frequence':'Séances/sem.','seance.duree':'Durée souhaitée (min)','seance.intensite':'Intensité','organisation.rounds':'Tours','organisation.series':'Séries / tour','organisation.restSeries':'Repos séries / tour (s)','exercice.series':'Sér.','exercice.reps':'Rép.','exercice.hold':'Tenue (s)','exercice.rightReps':'Rép. D','exercice.leftReps':'Rép. G','exercice.rightHold':'Tenue D (s)','exercice.leftHold':'Tenue G (s)','exercice.restReps':'Repos/rép. (s)','exercice.timedDuration':'Durée/sér. (s)','exercice.repDuration':'Durée/rép. (s)','exercice.rest':'Repos/sér. (s)','exercice.restAfter':'Transition spécifique (s)','organisation.restEx':'Transition (s)','organisation.restRounds':'Repos/tour (s)','organisation.warmup':'Échauff. (min)','organisation.cooldown':'Retour au calme (min)','exercice.load':'Résistance','exercice.loadDetail':'Précision résistance'};
  // Un seul tableau, ordonné semaine > séance > exercice. Aucune mutation au rendu.
  const sessionParams=['seance.frequence','seance.duree','seance.intensite','organisation.rounds','organisation.series','organisation.restSeries','organisation.restEx','organisation.restRounds','organisation.warmup','organisation.cooldown'];
  const exerciseParams=['exercice.series','exercice.reps','exercice.rightReps','exercice.leftReps','exercice.hold','exercice.rightHold','exercice.leftHold','exercice.timedDuration','exercice.repDuration','exercice.restReps','exercice.restAfter','exercice.rest','exercice.variante','exercice.load','exercice.loadDetail'];
  const refFor=(s,parametre,item)=>({seanceId:s.id,parametre,...(item?{occurrenceId:item.occurrenceId}:{})});
  const actual=(r,ref)=>papRenfoProgressionLireSource(r,ref);
  const eligible=(r,ref)=>['renseigne','non_renseigne'].includes(actual(r,ref).etat);
  const excluded=(r,ref)=>ref.occurrenceId&&!papProgressionExerciceInclus(r,ref.seanceId,ref.occurrenceId);
  const allRefs=(r,s)=>[...sessionParams.map(p=>refFor(s,p)),...s.exercices.flatMap(e=>exerciseParams.map(p=>refFor(s,p,e)))].filter(ref=>eligible(r,ref)&&papProgressionParametreAutorise(r,ref));
  let targetsOpen=false,constantsOpen=true;
  function discardExtra(){extraDirty=false;signature=null;}
  function markExtra(){extraDirty=true;verifierExamen();}
  function permitSwitch(){if(!extraDirty)return true;if(!window.confirm('Abandonner la saisie complémentaire non enregistrée ?'))return false;extraDirty=false;verifierExamen();return true;}
  function syncChoices(r){
    choices.replaceChildren();
    const constants=make('label'),constantToggle=make('input');constantToggle.type='checkbox';constantToggle.checked=constantsOpen;constants.append(constantToggle,make('span','Afficher les paramètres constants (et les personnaliser si autorisés)'));constantToggle.addEventListener('change',()=>{if(draft){constantToggle.checked=constantsOpen;status.textContent='Terminer la retouche avant de modifier la vue.';return;}constantsOpen=constantToggle.checked;renderBody(lireEtat());});constants.hidden=!r.seances.some(s=>planFor(r,s)?.calendrier);constants.id="papRenfoCalendarConstants";$("papRenfoCalendarCommands").querySelector("#papRenfoCalendarConstants")?.remove();$("papRenfoCalendarCommands").append(constants);
    const all=r.seances.flatMap(s=>s.exercices.filter(e=>exerciseParams.some(p=>actual(r,refFor(s,p,e)).etat==='renseigne')).map(e=>({s,e})));
    function changeInclusion(entries,include){
      if(!guard()){signature=null;render();return;}
      try{const copy=structuredClone(lireEtat());for(const {s,e} of entries)papProgressionModifierInclusion(copy,s.id,e.occurrenceId,include);lireEtat().progression=copy.progression;signature=null;refresh();status.textContent='Inclusion enregistrée ; objectifs et calendriers concernés à réexaminer. Départ inchangé.';}
      catch(e){signature=null;render();status.textContent='Inclusion non modifiée : '+e.message;}
    }
    function check(text,checked,change){const l=make('label'),i=make('input');i.type='checkbox';i.checked=checked;l.append(i,make('span',text));i.addEventListener('change',()=>change(i.checked));return {l,i};}
    if(all.length){const incl=all.filter(({s,e})=>papProgressionExerciceInclus(r,s.id,e.occurrenceId));const h=check('Tous les exercices éligibles',incl.length===all.length,v=>changeInclusion(all,v));h.i.indeterminate=incl.length>0&&incl.length<all.length;choices.append(h.l);
      const group=make('div',undefined,'pv-calendar-choices');
      for(const {s,e} of all){const incl=papProgressionExerciceInclus(r,s.id,e.occurrenceId),name=(r.seances.length>1?(s.nom||'Séance '+(r.seances.indexOf(s)+1))+' — ':'')+(lireNomExercice(e)||e.id);const one=check('Inclure '+name+(incl?'':' · maintien'),incl,v=>changeInclusion([{s,e}],v));one.i.dataset.calendarInclude=e.occurrenceId;one.i.dataset.calendarSession=s.id;group.append(one.l);}choices.append(group);
    }
    // Accès compact aux paramètres non couverts par les contrôles historiques Simple.
    // Une seule cible à la fois, sans méthode, incrément ni fenêtre intermédiaire.
    const targets=make('details',undefined,'pv-calendar-options');targets.open=targetsOpen;targets.addEventListener('toggle',()=>{targetsOpen=targets.open;});const sum=make('summary',undefined,'pv-disclosure-heading');sum.append(make('span','Cible complémentaire / consignes (facultatif)','pv-disclosure-title'),make('span','', 'pap-quick-optional-toggle pap-quick-inline-toggle pap-always-visible-toggle pv-disclosure-mark'));targets.append(sum);
    const select=make('select');select.setAttribute('aria-label','Paramètre à faire évoluer');select.append(new Option('Choisir un paramètre…',''));
    for(const s of r.seances)for(const ref of allRefs(r,s).filter(ref=>!excluded(r,ref))){select.append(new Option((s.nom||'Séance '+(r.seances.indexOf(s)+1))+' · '+label(s,ref),key(ref)));}
    const editorTarget=make('div');targets.append(select,editorTarget);
    let previousTarget='';select.addEventListener('change',()=>{if(!permitSwitch()){select.value=previousTarget;return;}previousTarget=select.value;editorTarget.replaceChildren();notes.replaceChildren();ns.value='';previousNote='';if(!select.value)return;
      const ref=JSON.parse(select.value),s=r.seances.find(s=>s.id===ref.seanceId),spec=PAP_RENFO_PROGRESSION_REGISTRE[ref.parametre],c=planFor(r,s)?.cibles.find(c=>key(c.reference)===key(ref)),src=actual(r,ref),qual=['choix','texte'].includes(spec.type);
      const field=make(spec.type==='choix'?'select':'input');field.setAttribute('aria-label','Cible complémentaire');
      if(spec.type==='choix'){field.append(new Option('—',''));for(const x of papRenfoProgressionChoix(spec.id,r,ref))field.append(new Option(papRenfoProgressionValeurAffichee(ref,x,lireNomExercice),x));}else{field.type=qual?'text':'number';if(!qual)field.step=spec.type==='entier'?'1':'any';}
      field.value=String(c?.cible??'');field.addEventListener('input',markExtra);field.addEventListener('change',markExtra);const hint=make('p','Départ : '+(src.etat==='renseigne'?papRenfoProgressionValeurAffichee(ref,src.valeur,lireNomExercice):'non renseigné')+(c?.methode==='increment'?' · ancienne cible incrémentale : OK la remplace par une cible à échéance.':''));
      const begin=papRenfoSelectDebut(r,[papRenfoDebutCible(c)]),initialBegin=begin.value;begin.addEventListener('change',markExtra);const snap=stateSig();const save=btn('OK',()=>{if(!guard(true)||snap!==stateSig()){status.textContent='Contexte modifié : rouvrir le paramètre.';return;}try{if(!field.value.trim())throw Error('Cible à renseigner');if(begin.value!==initialBegin&&papProgressionSemaines(papProgressionPlan(r)?.horizon).approximatif&&!window.confirm('Confirmer la conversion approximative en semaines ?'))return;if(begin.value!==initialBegin&&c?.fenetre&&c.fenetre.fin!==papProgressionSemaines(papProgressionPlan(r)?.horizon).semaines&&!window.confirm('Remplacer explicitement la fenêtre historique par un début choisi et une fin à l’échéance actuelle ?'))return;const choix=papRenfoChoixDebut(r,ref,qual?field.value:Number(field.value),begin.value===initialBegin&&c?'':begin.value,c);if(c?.methode==='increment'&&!window.confirm('Remplacer explicitement l’ancienne méthode incrémentale par une cible à échéance ?'))return;papProgressionModifierCibles(lireEtat(),[{reference:ref,choix}]);discardExtra();refresh();status.textContent='Cible enregistrée.';}catch(e){status.textContent='Cible non enregistrée : '+e.message;}});
      const remove=btn('Effacer la cible',()=>{if(!guard(true)||snap!==stateSig()||!window.confirm('Effacer cette cible ? Les retouches existantes restent conservées.'))return;papProgressionSupprimerCible(lireEtat(),ref);discardExtra();refresh();});remove.disabled=!c;
      editorTarget.append(hint,field,papRenfoLigneDebut(begin),save,remove,btn('Annuler la saisie',()=>{discardExtra();render();verifierExamen();}));
    });
    // Les notes restent propres à la séance ; aucune modification au simple affichage.
    const ns=make('select');ns.setAttribute('aria-label','Séance pour les consignes');ns.append(new Option('Consignes de progression…',''));r.seances.forEach((s,i)=>ns.append(new Option(s.nom||'Séance '+(i+1),s.id)));const notes=make('div');targets.append(ns,notes);
    let previousNote='';ns.addEventListener('change',()=>{if(!permitSwitch()){ns.value=previousNote;return;}previousNote=ns.value;notes.replaceChildren();editorTarget.replaceChildren();select.value='';previousTarget='';if(!ns.value)return;const id=ns.value,snap=stateSig(),text=make('textarea');text.setAttribute('aria-label','Consignes de progression');text.value=papProgressionConsignes(r,id);text.addEventListener('input',markExtra);notes.append(text,btn('OK consignes',()=>{if(!guard(true)||snap!==stateSig()){status.textContent='Contexte modifié : annuler et rouvrir les consignes.';return;}papProgressionModifierConsignes(lireEtat(),id,text.value);discardExtra();refresh();status.textContent='Consignes enregistrées.';}),btn('Annuler la saisie',()=>{discardExtra();render();verifierExamen();}));});
    choices.append(targets);
  }
  function cellValue(r,id,ref,w,lecture=undefined){
    const cal=lecture===undefined?papProgressionLireCalendrier(r,id):lecture,line=cal?.lignes.find(l=>key(l.reference)===key(ref));
    const active=cal?.retouches.find(t=>t.semaine===w&&key(t.reference)===key(ref)&&papProgressionRetoucheCompatible(cal,t,r,id));
    if(active)return {semaine:w,valeur:active.valeur,personnalisee:true};
    if(line?.valeurs[w-2])return line.valeurs[w-2];
    if(cal&&papProgressionRetouchePonctuellePossible(r,id,ref,w,cal))return {semaine:w,valeur:actual(r,ref).valeur,personnalisee:false};
    return null;
  }
  let tableOpen=true;const tableToggle=$('papRenfoCalendarTableToggle');
  function syncTableVisibility(){const has=!!body.querySelector('table');body.hidden=!tableOpen;tableToggle.disabled=!has;tableToggle.textContent=tableOpen?'▾':'▸';tableToggle.setAttribute('aria-expanded',String(tableOpen&&has));tableToggle.setAttribute('aria-label',(tableOpen?'Masquer':'Afficher')+' le tableau calculé');}
  tableToggle.addEventListener('click',()=>{if(tableToggle.disabled)return;if(draft){status.textContent='Terminer ou fermer la retouche avant de replier le tableau.';return;}tableOpen=!tableOpen;syncTableVisibility();});
  function renderBody(r){
    body.replaceChildren();const h=papProgressionPlan(r)?.horizon,hw=papProgressionSemaines(h),data=r.seances.map((s,i)=>({s,name:s.nom||'Séance '+(i+1),cal:papProgressionLireCalendrier(r,s.id),plan:planFor(r,s),ret:papRenfoProgressionLireRetenue(r,s.id)}));
    const total=hw.ok&&data.some(x=>x.cal&&x.cal.semaines===hw.semaines&&JSON.stringify(x.cal.contexte.horizon)===JSON.stringify(h))?hw.semaines:1;
    const summary=panel.querySelector('[data-calendar-title]');summary.textContent='Calendrier proposé'+(h?' — '+h.valeur+' '+h.unite:'');
    const needsRecalc=data.some(({s,cal,plan})=>cal&&activeRefs(r,s).length&&(cal.aReexaminer||cal.bilanAReexaminer||plan.cibles.some(c=>!cal.lignes.some(l=>key(l.reference)===key(c.reference))&&actual(r,c.reference).etat==='renseigne')));
    $('papRenfoCalendarGenerate').textContent=needsRecalc?'Recalculer le calendrier':'Calculer le calendrier';
    body.append(make('p','S1 : départ protégé. — : non renseigné ou non projeté. Orange et gras : paramètre évolutif. * : retouche manuelle ; † : à réexaminer. Calcul sur action explicite.'));
    for(const {s,name,cal,plan,ret} of data){if(!cal)continue;
      const actions=make('div',undefined,'pv-progression-actions');actions.append(make('strong',name+' — '+(ret.calendrierValide?'Retenu':'Travail, non retenu')));
      const ex=btn('Examiner le calendrier',()=>{papRenfoGarderRepere(ex,()=>requestReview(s));if(!review.hidden)papRenfoVisibiliteMinimale(review.firstElementChild);});actions.append(ex,btn('Effacer le calendrier',()=>requestClear(s)));body.append(actions);
      const missing=plan.cibles.filter(c=>!cal.lignes.some(l=>key(l.reference)===key(c.reference))),calculables=missing.filter(c=>actual(r,c.reference).etat==='renseigne');
      if(cal.aReexaminer||cal.bilanAReexaminer||calculables.length){
        const notice=make('p',name+' : calendrier à réexaminer. Les semaines doivent être actualisées pour ces objectifs. '+(calculables.length?calculables.length+' cible(s) avec départ renseigné non encore calculée(s). ':'')+(activeRefs(r,s).length?'Utiliser « Recalculer le calendrier ». ':'Aucune cible calculable pour cette séance actuellement. ')+'Anciennes valeurs conservées (†).','pv-calendar-recalculate');notice.setAttribute('role','status');body.append(notice);
      }
      if(missing.length)body.append(make('p',name+' : calendrier partiel — '+(plan.cibles.length-missing.length)+'/'+plan.cibles.length+' cibles présentes dans le calendrier.'+(missing.length>calculables.length?' '+(missing.length-calculables.length)+' cible(s) sans départ utilisable.':''),'pv-calendar-warning'));
      const orphan=cal.retouches.filter(t=>[...cal.retouchesHorsCalendrier,...cal.retouchesSansCibleDisponible,...cal.retouchesHorsFenetre].some(x=>x.semaine===t.semaine&&key(x.reference)===key(t.reference)));
      if(orphan.length){const d=make('details',undefined,'pv-calendar-warning');d.append(make('summary',name+' : '+orphan.length+' retouche(s) à réexaminer'));for(const t of orphan){const snap=stateSig();d.append(make('p',`S${t.semaine} — ${label(s,t.reference)} : ${papRenfoProgressionValeurAffichee(t.reference,t.valeur,lireNomExercice)}${excluded(r,t.reference)?' (exercice exclu, non appliquée)':!papProgressionParametreAutorise(r,t.reference)?' (source de durée incompatible, non appliquée)':''}`),btn('Supprimer cette retouche',()=>{if(!guard()||snap!==stateSig()||!window.confirm('Supprimer cette retouche ?'))return;papProgressionSupprimerRetouche(lireEtat(),s.id,t.reference,t.semaine);signature=null;refresh();}));}body.append(d);}
    }
    if(!data.some(x=>x.cal)){body.append(make('p','Aucun calendrier calculé. Les objectifs seuls restent possibles.'));tableOpen=true;syncTableVisibility();return;}
    const count=6;firstWeek=Math.min(firstWeek,Math.floor((total-1)/count)*count+1);const last=Math.min(firstWeek+count-1,total);
    if(total>count){const paging=make('div',undefined,'pv-progression-actions pv-calendar-page'),prev=btn('← Précédentes',()=>{if(draft)return;firstWeek-=count;closeReview();renderBody(r);}),next=btn('Suivantes →',()=>{if(draft)return;firstWeek=last+1;closeReview();renderBody(r);});prev.disabled=firstWeek===1;next.disabled=last===total;paging.append(prev,make('span',`S${firstWeek}–S${last} / ${total}`),next);body.append(paging);}
    // Colonnes communes aux exercices, uniquement si réellement renseignées ou ciblées.
    const evolves=(s,cal,plan,ref)=>{if(!papProgressionParametreAutorise(r,ref)||excluded(r,ref))return false;const src=actual(r,ref),k=key(ref);return !!(plan?.cibles.some(c=>key(c.reference)===k&&(c.methode!=='cible'||c.cible!==src.valeur))||cal?.lignes.some(l=>key(l.reference)===k&&l.valeurs.some(v=>v.valeur!==src.valeur||v.personnalisee))||cal?.retouches.some(t=>key(t.reference)===k&&!excluded(r,ref)));};
    const showRef=(s,cal,plan,ref)=>eligible(r,ref)&&(evolves(s,cal,plan,ref)||constantsOpen&&!(ref.parametre==='seance.duree'&&papProgressionModeDuree(r,s.id)==='calculee'));
    // Les constantes communes sont affichées une fois par séance, jamais répétées dans chaque semaine.
    if(!constantsOpen)for(const {s,name,cal,plan} of data){const items=[];for(const p of sessionParams){const ref=refFor(s,p),src=actual(r,ref);if(src.etat==='renseigne'&&!evolves(s,cal,plan,ref))items.push(courts[p]+' : '+papRenfoProgressionValeurAffichee(ref,src.valeur,lireNomExercice));}for(const p of exerciseParams){if(['exercice.variante','exercice.loadDetail'].includes(p))continue;const refs=s.exercices.map(e=>refFor(s,p,e)).filter(ref=>eligible(r,ref));if(!refs.length||refs.some(ref=>evolves(s,cal,plan,ref)))continue;const values=refs.map(ref=>actual(r,ref));if(values.every(v=>v.etat==='renseigne'&&v.valeur===values[0].valeur))items.push(courts[p]+' : '+papRenfoProgressionValeurAffichee(refs[0],values[0].valeur,lireNomExercice)+(refs.length<s.exercices.length?' ('+refs.length+' ex. concernés)':''));}if(items.length)body.append(make('p',name+' — constantes : '+items.join(' · '),'pv-calendar-constants'));}
    const exCols=exerciseParams.filter(p=>data.some(({s,cal,plan})=>s.exercices.some(e=>showRef(s,cal,plan,refFor(s,p,e)))));
    const wrap=make('div',undefined,'pv-calendar-scroll'),table=make('table',undefined,'pv-calendar-table pv-unified-calendar-table'),head=make('thead'),hr=make('tr'),tb=make('tbody');table.setAttribute('aria-label','Calendrier unique : semaines, séances, exercices');const cols=make('colgroup'),first=make('col');first.style.width=exCols.length?Math.max(20,Math.min(42,100/(exCols.length+1)*1.8))+'%':'100%';cols.append(first);for(const p of exCols)cols.append(make('col'));table.append(cols,tb);table.style.minWidth=String(Math.max(0,112+exCols.length*43))+'px';
    const wide=(cls,text)=>{const tr=make('tr',undefined,cls),td=make('td');td.colSpan=exCols.length+1;if(text)td.append(make('strong',text));tr.append(td);tb.append(tr);return td;};
    function cell(r,s,cal,plan,ref,w,projection){
      const src=actual(r,ref),l=cal?.lignes.find(l=>key(l.reference)===key(ref)),c=plan?.cibles.find(c=>key(c.reference)===key(ref)),v=w>1?cellValue(r,s.id,ref,w,cal):null,off=excluded(r,ref)||!papProgressionParametreAutorise(r,ref),display=x=>x==null?'—':papRenfoProgressionValeurAffichee(ref,x,lireNomExercice);
      const old=!!(cal&&(cal.aReexaminer||cal.bilanAReexaminer||!c&&l));
      const val=w===1||off?src.etat==='renseigne'?src.valeur:null:v?v.valeur:!c&&!l&&projection?.ok&&src.etat==='renseigne'?src.valeur:null;
      const missing=w>1&&!off&&!!c&&!l&&!v;
      const td=make('td',missing?(src.etat==='renseigne'?'À calculer':'Départ à préciser'):val==null?'—':display(val)+(w>1&&!off&&v?.personnalisee?' *':'')+(w>1&&!off&&v&&old?' †':''));if(missing)td.classList.add('pv-calendar-not-computed');td.dataset.label=courts[ref.parametre]||PAP_RENFO_PROGRESSION_REGISTRE[ref.parametre].libelle;
      if(evolves(s,cal,plan,ref))td.classList.add('pv-calendar-evolves');if(!eligible(r,ref))td.classList.add('pv-calendar-na');if(!off&&v?.personnalisee)td.classList.add('pv-calendar-retouched');
      if(w>1&&v&&!off&&!old&&(c&&l||papProgressionRetouchePonctuellePossible(r,s.id,ref,w,cal))&&['renseigne','non_renseigne'].includes(src.etat)){const edit=btn(display(v.valeur)+(v.personnalisee?' *':'')+(old?' †':''),()=>editCell(s,ref,w,v,edit));edit.className='pv-calendar-cell-edit';edit.dataset.calendarEdit=ref.parametre;edit.dataset.calendarOccurrence=ref.occurrenceId??'';edit.dataset.calendarSession=s.id;edit.setAttribute('aria-label',`Modifier S${w} — ${label(s,ref)} : ${display(v.valeur)}`);td.replaceChildren(edit);}
      return td;
    }
    for(let w=firstWeek;w<=last;w++){
      const week=wide('pv-calendar-bilan pv-calendar-week-row','S'+w+(w===1?' — départ protégé':''));week.parentElement.dataset.calendarWeek=String(w);
      for(const {s,name,cal,plan,ret} of data){
        let pr;try{pr=papRenfoProgressionProjeterSemaine(r,s.id,w,w>1&&cal?.lignes.length?{references:cal.lignes.map(l=>l.reference)}:{});}catch(e){pr={ok:false,code:'calendrier_a_reexaminer'};}
        const session=wide('pv-calendar-bilan pv-unified-session',name);session.parentElement.dataset.calendarSession=s.id;session.parentElement.dataset.calendarWeek=String(w);
        const fields=make('div',undefined,'pv-unified-session-fields'),prep=make('div',undefined,'pv-unified-prep-pair');for(const p of sessionParams){const ref=refFor(s,p);if(!showRef(s,cal,plan,ref))continue;
          const box=make('div');box.append(make('small',courts[p]||PAP_RENFO_PROGRESSION_REGISTRE[p].libelle));const content=cell(r,s,cal,plan,ref,w,pr);if(content.classList.contains('pv-calendar-evolves'))box.classList.add('pv-calendar-evolves');box.append(...content.childNodes);(['organisation.warmup','organisation.cooldown'].includes(p)?prep:fields).append(box);}
        if(prep.childElementCount)fields.append(prep);session.append(fields);
        if(pr?.ok){const a=pr.calcul,mode=papProgressionModeDuree(r,s.id),derived=w>1&&mode==='calculee';
          const estimate=a.complete?(a.estimated?'≈ ':'')+formatMinutes(a.total):a.total>0?formatMinutes(a.total)+' (partielle)':'à préciser';
          const wanted=pr.bilan.dureeSecondes==null?'à préciser':formatMinutes(pr.bilan.dureeSecondes);
          const duration=derived?'Durée/séance issue des exercices : '+estimate:'Durée/séance : '+wanted+' ('+(pr.bilan.sourceDuree==='calculee_retenue'?'calculée retenue':pr.bilan.sourceDuree==='souhaitee'?'souhaitée':'source à préciser')+')';
          session.append(make('div',duration));
          if(pr.ecartSecondes!=null&&pr.ecartSecondes!==0)session.append(make('div',(a.estimated?'Écart estimé':'Écart')+' calcul / durée souhaitée : '+(pr.ecartSecondes>0?'+':'−')+formatMinutes(Math.abs(pr.ecartSecondes)),'pv-calendar-warning'));
          if(!a.complete&&mode==='souhaitee')session.append(make('div','Calcul des exercices partiel : '+estimate));
          if(pr.coherenceJours.depassement)session.append(make('div','Jours indicatifs à réexaminer.','pv-calendar-warning'));if(a.nonInclus?.length)session.append(make('div','Repos/rép. non renseignés : non inclus.'));}
        else session.append(make('div','Bilan de séance non déterminé : '+explain(pr?.code)));
        if(ret.calendrierValide){const kept=papRenfoProgressionProjeterSemaine(r,s.id,w,{references:ret.calendrier.references,dureeCalculee:ret.calendrier.dureeCalculee});session.append(make('div','Retenue : '+describeLine(kept)+(ret.initialePrescriptible?'':' · séance initiale non prescriptible')));}
        const header=make('tr',undefined,'pv-calendar-column-head');header.append(make('th','Exercice'));for(const p of exCols)header.append(make('th',courts[p]||PAP_RENFO_PROGRESSION_REGISTRE[p].libelle));tb.append(header);
        for(const e of s.exercices){const row=make('tr',undefined,'pv-calendar-row');row.dataset.calendarWeek=String(w);row.dataset.calendarSession=s.id;row.dataset.calendarOccurrence=e.occurrenceId;row.append(make('th',(lireNomExercice(e)||e.id)+(papProgressionExerciceInclus(r,s.id,e.occurrenceId)?'':' · maintien'),'pv-calendar-exercise'));for(const p of exCols)row.append(cell(r,s,cal,plan,refFor(s,p,e),w,pr));tb.append(row);}
      }
      if(data.length>1){const g=papRenfoProgressionBilanSemaine(r,w);wide('pv-calendar-bilan','Toutes séances — travail : '+formatTotal(g.travail)+(!g.ok?' (partiel ou indisponible)':''));if(data.some(x=>x.ret.objectifsValides))wide('pv-calendar-bilan','Toutes séances prescriptibles — retenues : '+formatTotal(g.retenues));}
    }
    wrap.append(table);body.append(wrap);syncTableVisibility();positionEdit();
  }
  function render(){
    if(!panel.open)return;
    const r=lireEtat();const sig=stateSig();if(sig===signature)return;if(extraDirty){status.textContent='Contexte modifié : annuler la saisie complémentaire avant actualisation.';return;}signature=sig;cancel();status.textContent='';syncChoices(r);renderBody(r);
  }
  panel.addEventListener('toggle',()=>{if(panel.open)render();else cancel();});
  $('papRenfoCalendarGenerate').addEventListener('click',()=>request(false));
  return {render,request,reveal(){tableOpen=true;syncTableVisibility();},leave:cancel,pending:()=>!!draft||(!ignoreExtra&&extraDirty),discard(){discardExtra();discardEdit();render();},ecarterSeancesRetirees(ids){if(draft&&!ids.has(draft.id))discardEdit();for(const m of [selected,pages])for(const id of m.keys())if(!ids.has(id))m.delete(id);},reset(){discardExtra();discardEdit();panel.open=false;tableOpen=true;targetsOpen=false;constantsOpen=true;selected.clear();pages.clear();firstWeek=1;signature=null;cancel();status.textContent='';$('papRenfoCalendarGenerate').textContent='Calculer le calendrier';body.replaceChildren();choices.replaceChildren();$('papRenfoCalendarConstants')?.remove();syncTableVisibility();}};
}

// P1b-2 : lecture transversale, sans calcul/publication d'un calendrier ni retenue.
// Les seules valeurs intermédiaires affichées proviennent d'un calendrier enregistré.
function papRenfoInstallerCalendrierGlobal(panel,{lireEtat,lireNomExercice,ouvrirCalendrierLocal}){
  const body=panel.querySelector('#papRenfoGlobalCalendarBody'),note=panel.querySelector('#papRenfoGlobalCalendarNote');
  const local=panel.querySelector('#papRenfoGlobalCalendarLocal'),prev=panel.querySelector('#papRenfoGlobalCalendarPrev'),next=panel.querySelector('#papRenfoGlobalCalendarNext'),range=panel.querySelector('#papRenfoGlobalCalendarRange');
  const pagination=prev.parentElement,taille=12;
  let first=1,signature=null,visible=false;
  const make=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e;};
  const key=papProgressionCle,format=n=>n==null?'—':new Intl.NumberFormat('fr-FR',{maximumFractionDigits:2}).format(n);
  const mins=n=>n==null?'—':format(n/60);
  function draw(){
    if(!visible||!panel.open)return;
    const r=lireEtat(),p=papProgressionPlan(r),h=p?.horizon;
    const sig=JSON.stringify([r,first]);if(sig===signature)return;
    const data=r.seances.map((s,i)=>({s,nom:s.nom||'Séance '+(i+1),plan:p?.seances.find(x=>x.seanceId===s.id),cal:papProgressionLireCalendrier(r,s.id),ret:papRenfoProgressionLireRetenue(r,s.id)}));
    const hw=papProgressionSemaines(h);
    // Un horizon en mois sans conversion déjà matérialisée ne crée pas de semaines fictives.
    const conversion=hw.ok&&h.unite==='mois'&&data.some(x=>x.cal&&JSON.stringify(x.cal.contexte.horizon)===JSON.stringify(h)&&x.cal.semaines===hw.semaines);
    const total=hw.ok&&(h.unite==='semaines'||conversion)?hw.semaines:1;
    first=Math.min(first,Math.floor((total-1)/taille)*taille+1);signature=JSON.stringify([r,first]);
    const last=Math.min(first+taille-1,total),weeks=Array.from({length:last-first+1},(_,i)=>first+i);
    pagination.hidden=total<=taille;prev.disabled=first===1;next.disabled=last===total;range.textContent=`S${first}–S${last} / ${total}`;
    const notes=[];
    if(!h)notes.push('Durée du plan non renseignée : départ seul.');
    else if(!hw.ok)notes.push('Durée hors limites du calendrier : départ seul.');
    else if(h.unite==='mois')notes.push(conversion?`${h.valeur} mois ≈ ${total} semaines (conversion du calendrier enregistré).`:'Horizon en mois : aucune conversion enregistrée ; départ seul.');
    if(!data.some(x=>x.cal))notes.push('Aucun calendrier calculé. Les objectifs seuls ne définissent pas de valeurs intermédiaires.');
    notes.push('S1 = départ actuel. — = valeur non renseignée ou non projetée ; * = retouche ; † = valeur ou bilan à réexaminer. Faire défiler horizontalement si nécessaire.');
    note.textContent=notes.join(' ');
    const bilans=weeks.map(w=>papRenfoProgressionBilanSemaine(r,w));
    const table=make('table',undefined,'pv-global-calendar-table');table.setAttribute('aria-label','Calendrier global de toutes les séances actives');
    const head=make('thead'),hr=make('tr');const firstHead=make('th','Paramètre');firstHead.scope='col';hr.append(firstHead);
    for(const w of weeks){const th=make('th','S'+w);th.scope='col';hr.append(th);}head.append(hr);table.append(head);
    const rows=make('tbody');table.append(rows);
    function row(label,values,cls='',id=''){
      const tr=make('tr',undefined,cls);if(id)tr.dataset.globalRow=id;const th=make('th',label);th.scope='row';tr.append(th);
      values.forEach((v,i)=>{const td=make('td',v.text,v.cls);td.dataset.globalWeek=String(weeks[i]);if(v.title)td.title=v.title;tr.append(td);});rows.append(tr);
    }
    function group(text){const tr=make('tr',undefined,'pv-global-calendar-group'),th=make('th',text);th.colSpan=weeks.length+1;tr.append(th);rows.append(tr);}
    function value(text,mark='',title=''){return {text:text+(text==='—'?'':mark),cls:mark?'pv-global-calendar-mark':'',title};}
    for(const {s,nom,plan,cal,ret} of data){
      const cibles=plan?.cibles??[],keys=new Set(cibles.map(c=>key(c.reference)));
      const lines=new Map((cal?.lignes??[]).map(l=>[key(l.reference),l]));
      const stale=!!cal&&(cal.aReexaminer||JSON.stringify(cal.contexte.horizon)!==JSON.stringify(h));
      const partial=!!cal&&(lines.size!==keys.size||[...keys].some(k=>!lines.has(k)));
      const state=papProgressionEtatSeance(r,s.id);
      const etat=stale?'Calendrier à réexaminer':cal?(partial?'Calendrier partiel'+(ret.calendrierValide?', retenu':', non retenu'):ret.calendrierValide?'Calendrier retenu':'Calendrier calculé, non retenu'):cibles.length?'Objectifs sans calendrier':'Sans cible de progression';
      group(nom+' — '+etat+(cal?.bilanAReexaminer?' · bilan à réexaminer':'')+(state?.statut==='a_reexaminer'?' · objectifs à réexaminer':ret.objectifsValides&&!ret.calendrierValide?' · objectifs retenus':'')+(!ret.initialePrescriptible?' · séance initiale non prescriptible':''));
      const refs=new Map();
      for(const parametre of ['seance.frequence','seance.duree','seance.intensite']){const ref={seanceId:s.id,parametre};refs.set(key(ref),ref);}
      for(const c of cibles)refs.set(key(c.reference),c.reference);
      for(const l of lines.values())refs.set(key(l.reference),l.reference);
      for(const [k,ref] of refs){
        const spec=PAP_RENFO_PROGRESSION_REGISTRE[ref.parametre],src=papRenfoProgressionLireSource(r,ref),l=lines.get(k),target=keys.has(k);
        const item=s.exercices.find(e=>e.occurrenceId===ref.occurrenceId);
        const label=(ref.occurrenceId?(item?lireNomExercice(item)||item.id:'Exercice retiré')+' — ':'')+spec.libelle+(spec.unite?' ('+spec.unite+')':'')+(!target&&l?' [ancienne cible]':'');
        const display=v=>papRenfoProgressionValeurAffichee(ref,v,lireNomExercice);
        row(label,weeks.map((w,i)=>{
          if(w===1)return value(src.etat==='renseigne'?display(src.valeur):'—');
          const proj=bilans[i].seances.find(x=>x.seanceId===s.id);
          const v=l?.valeurs[w-2];
          if(v){const invalid=stale||!target||!proj?.ok&&proj?.code!=='calendrier_partiel';return value(display(v.valeur),(v.personnalisee?' *':'')+(invalid?' †':''),invalid?'Ancienne valeur ou projection à réexaminer':v.personnalisee?'Retouche manuelle':'Valeur de calendrier enregistré');}
          if(target||l||!proj?.ok)return value('—');
          return value(src.etat==='renseigne'?display(src.valeur):'—');
        }),'',s.id+'|'+k);
      }
      row('Volume de travail (min/sem.)',bilans.map(b=>{const q=b.seances.find(x=>x.seanceId===s.id);return value(mins(q?.ok?q.bilan.volumeSecondes:null),q?.bilanAReexaminer?' †':'');}),'pv-global-calendar-volume',s.id+'|volume');
      if(cal&&(cal.retouchesHorsCalendrier.length||cal.retouchesSansCibleDisponible.length||cal.retouchesHorsFenetre.length)){
        group('Retouches à examiner dans le calendrier de cette séance.');
      }
    }
    group('Toutes séances actives — travail');
    const marked=b=>b.seances.some(q=>q.bilanAReexaminer)?' †':'';
    row('Séances/sem.',bilans.map(b=>value(format(b.travail.frequence),marked(b))),'pv-global-calendar-volume','travail-frequence');
    row('Volume (min/sem.)',bilans.map(b=>value(mins(b.travail.volumeSecondes),marked(b))),'pv-global-calendar-volume','travail-volume');
    if(data.some(x=>x.ret.objectifsValides)){
      group('Séances initiales prescriptibles — selon retenues valides (éventuellement partielles)');
      row('Séances/sem.',bilans.map(b=>value(format(b.retenues.frequence))),'pv-global-calendar-volume','retenues-frequence');
      row('Volume (min/sem.)',bilans.map(b=>value(mins(b.retenues.volumeSecondes))),'pv-global-calendar-volume','retenues-volume');
    }
    const left=body.scrollLeft;body.replaceChildren(table);body.scrollLeft=left;
  }
  function safeDraw(){try{draw();}catch(e){signature=null;body.replaceChildren();note.textContent='Lecture du calendrier indisponible : vérifier les paramètres. Aucun plan modifié.';console.error('Guide PAP — calendrier global',e);}}
  panel.addEventListener('toggle',()=>{if(panel.open)safeDraw();});
  local.addEventListener('click',ouvrirCalendrierLocal);
  prev.addEventListener('click',()=>{first=Math.max(1,first-taille);safeDraw();});next.addEventListener('click',()=>{first+=taille;safeDraw();});
  return {render(active,rapide){visible=active;panel.hidden=!active;local.hidden=!rapide;if(active)safeDraw();},reset(){first=1;signature=null;panel.open=false;body.replaceChildren();note.textContent='';}};
}

// P1b-4 : synthèse de consultation, indépendante de la prescription initiale.
// Les états proviennent du modèle ; aucune mutation ni génération de calendrier.
function papRenfoInstallerSyntheseProgressive(panel,{lireEtat,lireNomExercice}){
  const body=panel.querySelector('[data-progression-summary-body]'),heading=panel.querySelector('summary');
  let signature=null,vuRetenu=false;
  const make=(parent,tag,text='',cls='')=>{const el=document.createElement(tag);el.textContent=text;if(cls)el.className=cls;parent.append(el);return el;};
  const fmt=n=>n==null?'non déterminé':new Intl.NumberFormat('fr-FR',{maximumFractionDigits:2}).format(n);
  const volume=b=>b?.volumeSecondes==null?'non déterminé':fmt(b.volumeSecondes/60)+' min/sem.';
  const bilan=b=>`${fmt(b?.frequence)} séance(s)/sem. · ${volume(b)}`;
  const vide=()=>({frequence:null,volumeSecondes:null});
  const cle=ref=>papProgressionCle(ref);
  const simple=c=>c.methode==='cible'&&!c.fenetre&&!c.semaineChangement&&c.reference.parametre!=='exercice.variante';
  // L'aperçu direct existant sait lire des objectifs simples sans calendrier.
  // Isoler une séance et les références choisies sur une copie de lecture
  // permet de ne pas confondre objectifs seuls et calendrier de travail.
  function finObjectifs(r,s,plan,cibles){
    if(!cibles.length||!cibles.every(simple))return null;
    const vue=structuredClone(r),p=papProgressionPlan(vue),q=structuredClone(plan);
    vue.seances=vue.seances.filter(x=>x.id===s.id);p.seances=[q];q.cibles=structuredClone(cibles);delete q.calendrier;
    const a=papRenfoProgressionApercuFinal(vue),line=a.final?.seances[0];
    return line?.ok?line.bilan:null;
  }
  function finCalendrier(r,s,cal,options){
    if(!cal||cal.aReexaminer||cal.bilanAReexaminer)return null;
    const x=papRenfoProgressionProjeterSemaine(r,s.id,cal.semaines,options);
    return x.ok&&!x.bilanAReexaminer?x.bilan:null;
  }
  function render(active,autoOpen=true,retenuesSeulement=false){
    const r=lireEtat(),p=papProgressionPlan(r);
    if(!active||r.etat==='desactive'){panel.hidden=true;return;}
    const rows=r.seances.map(s=>({s,plan:p?.seances.find(x=>x.seanceId===s.id),state:papProgressionEtatSeance(r,s.id),ret:papRenfoProgressionLireRetenue(r,s.id)}));
    const pertinent=rows.some(x=>x.ret.objectifsValides||x.state?.statut==='a_reexaminer'||x.plan?.retenueObjectifs||x.plan?.retenueCalendrier);
    panel.hidden=!pertinent;
    if(!pertinent){panel.open=false;vuRetenu=false;signature=null;body.replaceChildren();return;}
    const retained=rows.some(x=>x.ret.objectifsValides||x.ret.calendrierValide);
    if(autoOpen&&retained&&!vuRetenu)panel.open=true;
    vuRetenu=retained;
    const sig=JSON.stringify([r,retenuesSeulement]);if(sig===signature)return;
    body.replaceChildren();
    const aRevoir=rows.some(x=>x.state?.statut==='a_reexaminer'||(x.plan?.retenueObjectifs&&!x.ret.objectifsValides)||(x.plan?.retenueCalendrier&&!x.ret.calendrierValide));
    const calendrierARevoir=rows.some(x=>x.state?.calendrier?.aReexaminer||x.state?.calendrier?.bilanAReexaminer);
    const calendrierRetenu=rows.some(x=>x.ret.calendrierValide);
    const complet=rows.every(x=>!x.plan?.cibles.length&&!x.plan?.consignes||x.ret.objectifsValides&&x.ret.objectifs.length===x.plan.cibles.length);
    heading.textContent='Synthèse progressive — '+(aRevoir?'à réexaminer':complet&&retained?(calendrierRetenu?'objectifs / calendrier retenus':'objectifs retenus'):'retenue partielle / en préparation')+(!aRevoir&&calendrierARevoir?' · calendrier de travail à réexaminer':'');
    heading.textContent+=p?.horizon?` · ${p.horizon.valeur} ${p.horizon.unite}`:' · Durée non renseignée';
    const travail=[],retenues=[],departs=[],departsRetenus=[];
    const identiques=(a,b)=>a?.frequence!=null&&a?.volumeSecondes!=null&&a.frequence===b?.frequence&&a.volumeSecondes===b?.volumeSecondes;
    let concordants=true;
    for(const {s,plan,state,ret} of rows){
      const initial=papRenfoProgressionProjeterSemaine(r,s.id,1),depart=initial.ok?initial.bilan:vide();
      const cal=state?.calendrier,cibles=state?.cibles??[],cles=new Set(ret.objectifs.map(cle));
      const selection=(plan?.cibles??[]).filter(c=>cles.has(cle(c.reference)));
      const stale=state?.statut==='a_reexaminer'||!!(plan?.retenueObjectifs&&!ret.objectifsValides)||!!(plan?.retenueCalendrier&&!ret.calendrierValide);
      const section=make(body,'section','','pv-progression-summary-session');
      const main=make(section,'p');make(main,'strong',(s.nom||'Séance '+(r.seances.indexOf(s)+1))+' : ');
      const obj=ret.objectifsValides?`Objectifs retenus (${selection.length}/${cibles.length})`:cibles.length?(stale?'Objectifs à réexaminer':'Objectifs non retenus'):'Sans cible de progression';
      const calStale=!!cal&&(cal.aReexaminer||cal.bilanAReexaminer||JSON.stringify(cal.contexte.horizon)!==JSON.stringify(p?.horizon));
      const calPartiel=!!cal&&(cal.lignes.length!==cibles.length||cibles.some(c=>!cal.lignes.some(l=>cle(l.reference)===cle(c.reference))));
      const calLabel=ret.calendrierValide?'Calendrier retenu'+(calPartiel?' (partiel)':''):calStale?'Calendrier à réexaminer':cal?'Calendrier de travail calculé, non retenu'+(calPartiel?' (partiel)':''):'Calendrier non calculé';
      const groupes=new Map();
      const ciblesAffichees=retenuesSeulement?cibles.filter(c=>cles.has(cle(c.reference))):cibles;
      for(const c of ciblesAffichees){
        const ref=c.reference,spec=PAP_RENFO_PROGRESSION_REGISTRE[ref.parametre],item=s.exercices.find(e=>e.occurrenceId===ref.occurrenceId);
        const key=ref.occurrenceId??null;
        if(!groupes.has(key))groupes.set(key,{nom:key?(item?lireNomExercice(item)||item.id:'Exercice retiré'):'',cibles:[]});
        groupes.get(key).cibles.push(c);
      }
      function afficherGroupe(line,group){
        group.cibles.forEach((c,index)=>{
          const ref=c.reference,spec=PAP_RENFO_PROGRESSION_REGISTRE[ref.parametre],u=spec.unite?' '+spec.unite:'';
          if(index)line.append(document.createTextNode(' · '));
          const depart=c.source.etat==='renseigne'?papRenfoProgressionValeurAffichee(ref,c.source.valeur,lireNomExercice)+u:'non renseigné';
          line.append(document.createTextNode(spec.libelle+' : '+depart+' → '));
          make(line,'span',papRenfoProgressionResumeCible(c,u,lireNomExercice),'pv-objectifs-review-target');
          const retenu=cles.has(cle(ref));
          if(!retenu||stale)line.append(document.createTextNode(' ('+(retenu?'objectif retenu — plan à réexaminer':stale?'à réexaminer':'non retenu')+')'));
          if(ret.calendrierValide&&ret.calendrier.references.some(x=>cle(x)===cle(ref))){
            const l=cal.lignes.find(x=>cle(x.reference)===cle(ref)),last=l?.valeurs.at(-1);
            const fin=cal.semaines===1?l?.depart?.valeur:last?.valeur;
            if(fin!=null&&(last?.personnalisee||fin!==c.cible))line.append(document.createTextNode(' ; S'+cal.semaines+' retenue : '+papRenfoProgressionValeurAffichee(ref,fin,lireNomExercice)+u+(last?.personnalisee?' (retouche)':'')));
          }
        });
      }
      if(groupes.has(null))afficherGroupe(main,groupes.get(null));else main.firstChild.textContent=main.firstChild.textContent.replace(/ : $/,'');
      if(s.organisation?.format===PAP_RENFO_CIRCUIT_ENCHAINE)make(section,'p','Circuit ; séries communes par tour.','pv-progression-summary-status');
      for(const [key,group] of groupes)if(key!==null){const line=make(section,'p','','pv-progression-summary-exercise');make(line,'strong','• '+group.nom+' : ');afficherGroupe(line,group);}
      make(section,'p',obj+' · '+calLabel+(stale?' · Plan à réexaminer':'')+(cal?` · S1–S${cal.semaines}`:''),'pv-progression-summary-status'+(stale||calStale?' pv-calendar-warning':''));
      if(!ret.initialePrescriptible)make(section,'p','Séance initiale non prescriptible : exclue du bilan des retenues.','pv-calendar-warning');
      if(plan?.modeDuree)make(section,'p','Source de durée : '+(plan.modeDuree==='calculee'?'issue des exercices':'souhaitée')+'.');
      if(cal?.retouches.length){make(section,'p',`${cal.retouches.length} retouche(s) manuelle(s) conservée(s) — voir le tableau hebdomadaire.`);if(ret.calendrierValide){for(const t of cal.retouches.filter(t=>t.ponctuelle&&papProgressionRetoucheCompatible(cal,t,r,s.id)&&(!plan.cibles.some(c=>cle(c.reference)===cle(t.reference))||ret.calendrier.references.some(ref=>cle(ref)===cle(t.reference))))){const e=s.exercices.find(e=>e.occurrenceId===t.reference.occurrenceId),spec=PAP_RENFO_PROGRESSION_REGISTRE[t.reference.parametre];make(section,'p','S'+t.semaine+' · '+(e?(lireNomExercice(e)||e.id)+' : ':'')+spec.libelle+' '+papRenfoProgressionValeurAffichee(t.reference,t.valeur,lireNomExercice)+(spec.unite?' '+spec.unite:'')+' (retouche ponctuelle retenue).');}}}
      if(plan?.ciblesSuspendues?.length&&!retenuesSeulement)make(section,'p',plan.ciblesSuspendues.length+' cible(s) suspendue(s), non appliquée(s).');
      if(state?.consignes)make(section,'p','Consignes '+(ret.objectifsValides&&!stale?'du plan':'de travail')+' : '+state.consignes);
      // Ne pas convertir un horizon en mois ni calculer un calendrier transitoire.
      const sansPlan=!cibles.length&&!cal&&!state?.consignes;
      const work=sansPlan?depart:cal?(!calPartiel?finCalendrier(r,s,cal):null):finObjectifs(r,s,plan,plan?.cibles??[]);
      // Une retenue partielle ne permet pas d'annoncer un bilan complet.
      const validFull=ret.objectifsValides&&!stale&&selection.length===cibles.length;
      const kept=sansPlan?depart:validFull?(ret.calendrierValide?finCalendrier(r,s,cal,{references:ret.calendrier.references,dureeCalculee:ret.calendrier.dureeCalculee}):finObjectifs(r,s,plan,selection)):null;
      const concorde=ret.initialePrescriptible&&identiques(depart,depart)&&identiques(work,kept);
      concordants=concordants&&concorde;
      if(rows.length>1){
        if(concorde)make(section,'p','Volume hebdomadaire (travail et retenue) : '+volume(depart)+' → '+volume(work));
        else{
          make(section,'p','Volume hebdomadaire de travail : '+volume(depart)+' → '+volume(work));
          if(ret.initialePrescriptible)make(section,'p','Volume hebdomadaire selon retenue : '+volume(depart)+' → '+volume(kept)+(ret.calendrierValide?' (calendrier)':validFull?' (objectifs seuls)':''));
        }
      }
      departs.push(depart);travail.push(work??vide());
      if(ret.initialePrescriptible){departsRetenus.push(depart);retenues.push(kept??vide());}
    }
    const total=make(body,'section','','pv-progression-summary-total');
    body.prepend(total);
    const totalTravail=bilan(papRenfoBilanTotal(departs))+' → '+bilan(papRenfoBilanTotal(travail));
    const totalRetenu=bilan(papRenfoBilanTotal(departsRetenus))+' → '+bilan(papRenfoBilanTotal(retenues));
    function bilanLigne(label,texte){const p=make(total,'p');make(p,'strong',label+' : ');p.append(document.createTextNode(texte));}
    if(concordants&&rows.length&&retenues.length===rows.length)bilanLigne('Bilan hebdomadaire (travail et retenue)',totalTravail);
    else{
      bilanLigne('Bilan hebdomadaire — travail (toutes séances actives)',totalTravail);
      bilanLigne('Bilan selon retenues (séances initiales prescriptibles)',totalRetenu);
    }
    if(rows.some(x=>!x.ret.initialePrescriptible))make(total,'p','Les séances initiales non prescriptibles ne sont pas incluses dans ce second bilan.');
    if([...travail,...retenues].some(x=>x.volumeSecondes==null||x.frequence==null)||!retenues.length)make(total,'p','Un bilan non déterminé signifie que les données ou retenues ne permettent pas un total complet.');
    signature=sig;
  }
  return {render(active,autoOpen=true,retenuesSeulement=false){try{render(active,autoOpen,retenuesSeulement);}catch(e){signature=null;body.replaceChildren();make(body,'p','Synthèse indisponible : vérifier le plan. Aucun changement appliqué.');heading.textContent='Synthèse progressive — à vérifier';console.error('Guide PAP — synthèse progressive',e);}},ouvrir(){panel.open=true;},reset(){signature=null;vuRetenu=false;panel.open=false;panel.hidden=true;body.replaceChildren();}};
}
