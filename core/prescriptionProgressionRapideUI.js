// 7.4b-2 : contrôleur de présentation du Progressif rapide Renforcement.
// Aucun état métier parallèle : seules les saisies non appliquées et l'ouverture
// de la bulle sont locales. Les mutations passent par le modèle Progressif.
function papRenfoInstallerProgressifRapide(host, {lireEtat,lireSeance,definirDetail,fermerMenus,menuSuggestions,ouvrirMenu,repositionnerMenu,lireNomExercice,suggestionsParametre}) {
  const $=id=>host.querySelector('#'+id);
  const toggle=$('papRenfoProgressionToggle'),panel=$('papRenfoProgressionQuick');
  const horizon=$('papRenfoProgressionHorizon'),unite=$('papRenfoProgressionUnit'),info=$('papRenfoProgressionInfo');
  const modes=$('papRenfoProgressionModes');
  const horizonActions=$('papRenfoHorizonActions'),horizonFeedback=$('papRenfoHorizonFeedback'),horizonError=$('papRenfoProgressionHorizonError'),horizonClear=$('papRenfoHorizonClear');
  function horizonPending(){const h=papProgressionPlan(lireEtat())?.horizon;return horizon.value!==String(h?.valeur??'')|| (!!h&&unite.value!==h.unite);}
  function afficherHorizon(){horizon.dataset.pending=String(horizonPending());horizonClear.disabled=!papProgressionPlan(lireEtat())?.horizon&&!horizon.value;}
  function ouvrirHorizon(){horizonActions.hidden=false;afficherHorizon();}
  function restaurerHorizon(){const h=papProgressionPlan(lireEtat())?.horizon;horizon.value=h?.valeur??'';unite.value=h?.unite??'semaines';afficherHorizon();}
  function terminerHorizon(message){restaurerHorizon();horizonActions.hidden=true;horizonError.textContent='';refresh();horizonFeedback.textContent=message;horizonFeedback.focus({preventScroll:true});}

  let ouvert=false,detaille=false,dernierProgressif='rapide',signatureHorizon=null,sequence=0;
  const review=$('papRenfoProgressionReview'),reviewBody=$('papRenfoProgressionReviewBody'),reviewActions=$('papRenfoProgressionReviewActions'),reviewStatus=$('papRenfoProgressionReviewStatus'),validate=$('papRenfoProgressionValidate'),discard=$('papRenfoProgressionDiscardDrafts');
  let examen=null;
  const champs=[],brouillons=new Map(),doublons=new Set();
  function creerChamp(source,parametre,occurrenceId=null,seanceId=null){
    const slot=document.createElement('div'),bouton=document.createElement('button');
    slot.className='pv-progression-slot';slot.hidden=true;slot.id='papRenfoCible-'+(++sequence);slot.setAttribute('data-pap-progression-preparation','');
    bouton.type='button';bouton.className='pv-progression-trigger';bouton.hidden=true;bouton.setAttribute('data-pap-progression-preparation','');
    bouton.setAttribute('aria-controls',slot.id);bouton.setAttribute('aria-expanded','false');
    const depart=document.createElement('span');depart.className='pv-progression-start';
    const affichage=document.createElement('span');affichage.className='pv-progression-value';
    const chevron=document.createElement('span');chevron.textContent='▾';chevron.setAttribute('aria-hidden','true');
    bouton.append(depart,affichage,chevron);source.before(bouton);
    (source.closest('.pv-dose-quick')||source.closest('.pv-dose-unit')||source.closest('.pv-suggest-wrap')||source).after(slot);
    const champ={source,slot,bouton,depart,affichage,parametre,occurrenceId,seanceId,editeur:null};
    bouton.addEventListener('click',()=>{if(champ.editeur)fermer(champ,true);else ouvrir(champ);});
    champs.push(champ);return champ;
  }
  for(const [id,parametre] of [['papRenfoFrequency','seance.frequence'],['papRenfoDuration','seance.duree'],['papRenfoEffort','seance.intensite'],['papRenfoDoseRounds','organisation.rounds'],['papRenfoCommonSeries','commun.series'],['papRenfoCommonReps','commun.reps'],['papRenfoCommonHold','commun.hold']])creerChamp($(id),parametre);
  const individuels=new Set(['series','reps','hold','rightReps','leftReps','rightHold','leftHold','load','loadDetail']);
  function suspendre(c){
    if(c.editeur){const e=c.editeur;brouillons.set(papProgressionCle(e.ref),{signature:e.signature,cible:e.cible,raw:e.input.value,initial:e.initial,collectiveSig:e.signatureCollective,selection:[...c.slot.querySelectorAll('input[type=checkbox]:checked')].map(x=>x.value)});fermer(c,false,false);}
  }
  function retirerChamp(i){const c=champs[i];suspendre(c);c.source.classList.remove('pv-progression-masked');c.slot.remove();c.bouton.remove();champs.splice(i,1);}
  function nettoyerDynamiques(){for(let i=champs.length-1;i>=0;i--)if(champs[i].occurrenceId)retirerChamp(i);}
  function synchroniserDynamiques(s,visible){
    // Une seule cible par occurrence et paramètre. Préférer Adapter ouvert.
    const souhaites=new Map(),sourcesVues=[];
    for(const el of doublons){el.inert=false;el.classList.remove('pv-progression-duplicate');}doublons.clear();
    if(visible&&s)for(const source of host.querySelectorAll('#papRenfoSelectedList [data-pap-dose-field]')){
      const key=source.dataset.papDoseField,row=source.closest('[data-pap-occurrence-id]');
      if(!individuels.has(key)||!row||row.dataset.papSeanceId!==s.id||!(source.getClientRects().length||champs.some(c=>c.source===source&&c.bouton.getClientRects().length)))continue;
      const parametre='exercice.'+key,occurrenceId=row.dataset.papOccurrenceId,cle=papProgressionCle({seanceId:s.id,parametre,occurrenceId});
      sourcesVues.push({source,cle});
      if(!souhaites.has(cle)||!source.dataset.papQuickDose)souhaites.set(cle,{source,parametre,occurrenceId});
    }
    for(const {source,cle} of sourcesVues)if(souhaites.get(cle)?.source!==source){source.inert=true;source.classList.add('pv-progression-duplicate');doublons.add(source);}
    for(let i=champs.length-1;i>=0;i--){const c=champs[i];if(!c.occurrenceId)continue;const cle=papProgressionCle({seanceId:c.seanceId,parametre:c.parametre,occurrenceId:c.occurrenceId});
      if(souhaites.get(cle)?.source===c.source){souhaites.delete(cle);continue;}retirerChamp(i);
    }
    for(const c of souhaites.values())creerChamp(c.source,c.parametre,c.occurrenceId,s.id);
  }
  const cible=(r,ref)=>papProgressionPlan(r)?.seances.find(s=>s.seanceId===ref.seanceId)?.cibles.find(c=>papProgressionCle(c.reference)===papProgressionCle(ref));
  const clesCommunes={ 'commun.series':['series'],'commun.reps':['reps','rightReps','leftReps'],'commun.hold':['hold','rightHold','leftHold'],'commun.rest':['rest']};
  const refsExercice=(r,s,item,parametre)=>(clesCommunes[parametre]||[]).map(k=>({seanceId:s.id,occurrenceId:item.occurrenceId,parametre:'exercice.'+k})).filter(ref=>['renseigne','non_renseigne'].includes(papRenfoProgressionLireSource(r,ref).etat));
  function refPour(champ,s){
    if(champ.occurrenceId)return {seanceId:champ.seanceId,parametre:champ.parametre,occurrenceId:champ.occurrenceId};
    // Un raccourci à un seul exercice et une seule référence est individuel,
    // même si la cible existe. Le départ lu est celui de l'occurrence.
    if(clesCommunes[champ.parametre]&&s.exercices.length===1){
      const refs=refsExercice(lireEtat(),s,s.exercices[0],champ.parametre);
      if(refs.length===1)return refs[0];
    }
    return {seanceId:s.id,parametre:champ.parametre};
  }
  // A8 : même résolution des références individuelles dans les deux modes.
  function choixCollectifs(r,s,parametre){
    return s.exercices.map(item=>{
      const refs=refsExercice(r,s,item,parametre);
      const libres=refs.filter(ref=>!cible(r,ref));
      const proteges=libres.filter(ref=>{
        const k=papProgressionCle(ref),d=brouillons.get(k);
        return (d&&d.raw!==d.initial)||champs.some(c=>c.editeur&&papProgressionCle(c.editeur.ref)===k&&c.editeur.input.value!==c.editeur.initial)||avance.hasDraft(k);
      });
      return {item,refs:libres.filter(ref=>!proteges.includes(ref)),eligibles:refs.length,brouillons:proteges.length};
    }).filter(x=>x.eligibles);
  }
  const signatureCollective=(r,options)=>JSON.stringify(options.map(o=>[o.item.occurrenceId,o.refs.map(ref=>papRenfoProgressionLireSource(r,ref).signature)]));
  const simple=c=>!c||c.reference.parametre!=='exercice.variante'&&c.methode==='cible'&&!c.fenetre&&!c.semaineChangement;
  // Une séance retirée conserve son historique métier, hors du plan actif.
  const plansActifs=r=>(papProgressionPlan(r)?.seances??[]).filter(p=>r.seances.some(s=>s.id===p.seanceId));
  const statut={en_preparation:'En préparation',retenu:'Retenu',a_reexaminer:'À réexaminer'};
  function fermer(c,focus=false,effacerBrouillon=true){
    if(!c.editeur)return;
    if(effacerBrouillon)brouillons.delete(papProgressionCle(c.editeur.ref));
    if(c.slot.contains(document.activeElement))fermerMenus();
    c.editeur=null;c.slot.hidden=true;c.slot.replaceChildren();c.bouton.setAttribute('aria-expanded','false');
    if(focus&&c.bouton.getClientRects().length)c.bouton.focus({preventScroll:true});
    verifierExamen();
  }
  function fermerTous(){fermerMenus();for(const c of champs)suspendre(c);}
  function refresh(){
    const r=lireEtat(),s=lireSeance(),p=papProgressionPlan(r),actif=r.etat!=='desactive';
    if(!actif){ouvert=false;detaille=false;fermerTous();}
    const visible=ouvert&&actif;host.classList.toggle('pv-progression-active',visible);
    host.classList.toggle('pv-progression-detailed',detaille&&actif);
    host.classList.toggle('pv-progression-single',visible&&s?.exercices.length===1);
    const progressif=visible||detaille,initialDetail=$('papRenfoDetailPanel').open;
    toggle.setAttribute('aria-pressed',String(progressif));toggle.setAttribute('aria-expanded',String(progressif));
    modes.hidden=!progressif;
    const initialOuvert=actif&&!progressif&&initialDetail,progressionOuverte=actif&&progressif;
    for(const [id,selected] of [['papRenfoProgressionModeRapide',visible],['papRenfoProgressionModeDetaille',detaille],['papRenfoProgressionModeNormal',!progressif&&!initialDetail],['papRenfoDetailToggle',initialOuvert],['papRenfoBottomNormal',!progressif&&!initialDetail],['papRenfoBottomDetail',initialOuvert],['papRenfoBottomProgression',progressionOuverte]])$(id).setAttribute('aria-pressed',String(actif&&selected));
    for(const [id,expanded] of [['papRenfoDetailToggle',initialOuvert],['papRenfoBottomDetail',initialOuvert],['papRenfoBottomProgression',progressionOuverte]])$(id).setAttribute('aria-expanded',String(expanded));
    for(const [ids,expanded,nom] of [[['papRenfoDetailChevron','papRenfoBottomDetailChevron'],initialOuvert,'la vue détaillée'],[['papRenfoProgressionChevron','papRenfoBottomProgressionChevron'],progressionOuverte,'le Progressif']])for(const id of ids){
      const b=$(id);b.setAttribute('aria-expanded',String(expanded));b.setAttribute('aria-label',(expanded?'Replier ':'Déplier ')+nom);b.textContent=expanded?'▾':'▸';
    }
    $('papRenfoBottomViews').hidden=!(initialOuvert||progressionOuverte);
    panel.hidden=!(visible||detaille);
    $('papRenfoProgressionAdvanced').hidden=!detaille;
    const sig=JSON.stringify(p?.horizon??null);
    if(sig!==signatureHorizon){signatureHorizon=sig;restaurerHorizon();horizonFeedback.textContent=p?.horizon?'Durée enregistrée':'';}
    afficherHorizon();
    // Ne pas dupliquer les champs individuels déjà présentés en haut de la
    // vue rapide. Les côtés D/G et autres paramètres restent disponibles.
    const couverts=new Set(visible&&s?.exercices.length===1?champs.filter(c=>clesCommunes[c.parametre]).map(c=>refPour(c,s)).filter(ref=>ref.occurrenceId).map(ref=>ref.parametre):[]);
    for(const el of host.querySelectorAll('#papRenfoSelectedList [data-pap-dose-field]')){
      const parent=el.closest('.pv-dose-quick')||el.closest('.pv-field');
      if(parent)parent.classList.toggle('pv-progression-covered',couverts.has('exercice.'+el.dataset.papDoseField));
    }
    for(const b of host.querySelectorAll('#papRenfoSelectedList [data-pap-dose-toggle]'))b.textContent=visible&&s?.exercices.length===1?(b.getAttribute('aria-expanded')==='true'?'Réduire':'Autres paramètres'):(b.getAttribute('aria-expanded')==='true'?'Réduire':'Adapter');
    synchroniserDynamiques(s,visible);
    const plan=s&&p?.seances.find(x=>x.seanceId===s.id);
    const state=plan&&papProgressionEtatSeance(r,s.id);
    info.textContent=plan?.cibles.length?`${plan.cibles.length} objectif(s) — ${statut[state.statut]}`:'';
    const titreCommun=host.querySelector('.pv-dose-section-title');if(titreCommun)titreCommun.textContent=visible&&s?.exercices.length===1?lireNomExercice(s.exercices[0]):'Dosage commun de cette séance';
    for(const champ of champs){
      const ref=s&&refPour(champ,s),spec=PAP_RENFO_PROGRESSION_REGISTRE[ref?.parametre||champ.parametre];
      const source=ref&&papRenfoProgressionLireSource(r,ref),c=ref&&cible(r,ref);
      const commun=ref?.parametre.startsWith('commun.');
      const aucuneCibleLibre=commun&&s&&!champ.editeur&&!brouillons.has(papProgressionCle(ref))&&!choixCollectifs(r,s,ref.parametre).some(o=>o.refs.length);
      if(champ.parametre.startsWith('commun.'))champ.source.closest('.pv-field').classList.toggle('pv-progression-common-unavailable',!!(visible&&aucuneCibleLibre));
      const displayed=champ.source.getClientRects().length>0||champ.bouton.getClientRects().length>0;
      const eligible=visible&&displayed&&source&&['renseigne','non_renseigne'].includes(source.etat);
      const accessible=!!(visible&&displayed&&(eligible||c));
      if(champ.editeur&&(!accessible||papProgressionCle(champ.editeur.ref)!==papProgressionCle(ref)))suspendre(champ);
      champ.source.classList.toggle('pv-progression-masked',accessible);champ.bouton.hidden=!accessible;
      const proposed=source?.etat==='renseigne'?source.valeur:null;
      champ.depart.textContent=proposed==null?'—':String(proposed);
      champ.affichage.textContent=c?(c.methode==='cible'?'→ '+String(c.cible):'→ Incrément'):'';
      const description=commun?'Dosage commun':c?'Modifier la cible':'Définir une cible';
      champ.bouton.title=description;champ.bouton.setAttribute('aria-label',`${description} — ${spec.libelle} : ${champ.depart.textContent} ${champ.affichage.textContent}`);
      if(champ.editeur){const e=champ.editeur;const change=e.signature!==source.signature||JSON.stringify(c??null)!==e.cible||e.options&&JSON.stringify(e.options.map(o=>o.refs))!==JSON.stringify(choixCollectifs(r,s,ref.parametre).map(o=>o.refs));if(change){e.blocked=true;e.save.disabled=e.del.disabled=true;e.error.textContent='Contexte modifié : fermer puis rouvrir cette cible pour la réexaminer.';}}
      if(accessible&&!champ.editeur&&brouillons.has(papProgressionCle(ref))&&!champs.some(x=>x.editeur&&papProgressionCle(x.editeur.ref)===papProgressionCle(ref)))ouvrir(champ,false);
    }
    if(!visible)fermerTous();
    // Les brouillons UI d’une séance explicitement retirée ne sont plus saisissables.
    // Les autres brouillons et toutes les données métier restent intacts.
    const ids=new Set(r.seances.map(s=>s.id));
    for(const k of brouillons.keys())if(!ids.has(JSON.parse(k).seanceId))brouillons.delete(k);
    avance.ecarterSeancesRetirees(ids);calendrier.ecarterSeancesRetirees(ids);
    if(detaille){avance.render();calendrier.render();}else calendrier.leave();
    review.hidden=!(visible||detaille);
    if(!visible&&!detaille)fermerExamen();else if(examen)verifierExamen();else afficherEtatGlobal();
  }
  function ouvrir(champ,focus=true){
    fermerMenus();
    const r=lireEtat(),s=lireSeance();if(!ouvert||!s||r.etat==='desactive')return;
    const ref=refPour(champ,s),spec=PAP_RENFO_PROGRESSION_REGISTRE[ref.parametre],source=papRenfoProgressionLireSource(r,ref),c=cible(r,ref);
    const eligible=['renseigne','non_renseigne'].includes(source.etat);
    if(!eligible&&!c)return;
    // Les deux accès éventuels à une référence utilisent un seul brouillon.
    for(const autre of champs)if(autre!==champ&&autre.editeur&&papProgressionCle(autre.editeur.ref)===papProgressionCle(ref))suspendre(autre);
    const ancien=brouillons.get(papProgressionCle(ref));brouillons.delete(papProgressionCle(ref));
    const commun=ref.parametre.startsWith('commun.'),qualitatif=spec.type==='choix',textuel=spec.type==='texte';
    const initial=c?.methode==='cible'?c.cible:!c&&source.etat==='renseigne'?source.valeur:null;
    const row=document.createElement('div');row.className='pv-progression-target-row';
    const label=document.createElement('label');label.textContent=commun?'Cibles':'Cible';
    const input=document.createElement(qualitatif?'select':'input');input.id=champ.slot.id+'-valeur';label.htmlFor=input.id;
    if(qualitatif)input.replaceChildren(new Option('—',''),...papRenfoProgressionChoix(ref.parametre).map(v=>new Option(v,v)));
    else{input.type=textuel?'text':'number';input.step=spec.type==='entier'?'1':'any';input.dataset.papProgressionSuggestions=JSON.stringify(textuel?[]:menuSuggestions(champ.source));}
    input.value=ancien?.raw??(initial==null?'':String(initial));row.append(label,input);
    const error=document.createElement('div');error.className='pv-progression-error';error.setAttribute('role','status');
    const actions=document.createElement('div');actions.className='pv-progression-actions';
    function action(texte,role){const b=document.createElement('button');b.type='button';b.textContent=texte;b.dataset.papProgressionAction=role;actions.append(b);return b;}
    const save=action('OK','save'),del=action('Effacer','delete'),cancel=action('Fermer','cancel');save.title='Enregistrer la cible';save.setAttribute('aria-label','Enregistrer la cible');
    const compatible=!ancien||(ancien.signature===source.signature&&ancien.cible===JSON.stringify(c??null));
    const autreBrouillon=avance.hasDraft(papProgressionCle(ref));
    const editable=eligible&&simple(c)&&compatible&&!autreBrouillon;
    input.disabled=save.disabled=!editable;del.disabled=!c||autreBrouillon;del.hidden=commun;
    error.textContent=autreBrouillon?'Saisie en cours dans le Détaillé.':!compatible?'Contexte modifié : fermer puis rouvrir cette cible.':!eligible?'Départ ou contexte indisponible.':!simple(c)?'Modalités avancées conservées.':source.etat==='non_renseigne'?'Départ non renseigné : calcul impossible.':'';
    const e={ref,del,blocked:!compatible,signature:ancien?.signature??source.signature,cible:ancien?.cible??JSON.stringify(c??null),input,error,save,initial:ancien?.initial??input.value};champ.editeur=e;
    const line=document.createElement('div');line.className='pv-progression-edit-line';line.append(row,actions);champ.slot.replaceChildren(line,error);
    if(commun){
      const options=choixCollectifs(r,s,ref.parametre);e.options=options;e.signatureCollective=ancien?.collectiveSig??signatureCollective(r,options);if(e.signatureCollective!==signatureCollective(r,options))e.blocked=true;
      const group=document.createElement('div');group.className='pv-progression-collectif';group.setAttribute('role','group');group.setAttribute('aria-label','Exercices concernés');
      error.textContent=e.blocked?'Contexte modifié : fermer puis rouvrir ce dosage commun.':'Exercices concernés';
      for(const o of options){const l=document.createElement('label'),check=document.createElement('input'),txt=document.createElement('span');check.type='checkbox';check.value=o.item.occurrenceId;check.disabled=!o.refs.length;check.checked=!check.disabled&&!!ancien?.selection.includes(check.value);txt.textContent=(lireNomExercice(o.item)||o.item.id)+(!o.refs.length?(o.brouillons?' — saisie individuelle protégée':' — cibles déjà renseignées'):o.refs.length!==o.eligibles?' — côté restant uniquement':'');l.append(check,txt);group.append(l);}
      champ.slot.append(group);const update=()=>save.disabled=e.blocked||!editable||!group.querySelector('input:checked:not(:disabled)');group.addEventListener('change',update);update();
    }
    save.addEventListener('click',()=>{
      if(save.disabled)return;const r=lireEtat(),s=lireSeance();
      if(!s||s.id!==ref.seanceId||papProgressionCle(refPour(champ,s))!==papProgressionCle(ref)||avance.hasDraft(papProgressionCle(ref))||papRenfoProgressionLireSource(r,ref).signature!==e.signature||JSON.stringify(cible(r,ref)??null)!==e.cible){error.textContent='Contexte modifié : réexaminer la cible.';save.disabled=true;return;}
      try{const raw=input.value;if(!raw.trim())throw new Error();
        if(e.options&&signatureCollective(r,choixCollectifs(r,s,ref.parametre))!==e.signatureCollective){error.textContent='Contexte modifié : réexaminer les exercices concernés.';save.disabled=true;return;}
        const selection=e.options?new Set([...champ.slot.querySelectorAll('input:checked:not(:disabled)')].map(x=>x.value)):null;
        const refs=selection?e.options.filter(o=>selection.has(o.item.occurrenceId)).flatMap(o=>o.refs):[ref];if(!refs.length)throw new Error();
        papProgressionModifierCibles(r,refs.map(reference=>({reference,choix:{methode:'cible',cible:qualitatif||textuel?raw:Number(raw)}})),{videsSeulement:!!selection});
        fermer(champ,true);refresh();
      }catch(err){error.textContent='Cible non enregistrée : vérifier la valeur saisie.';}
    });
    del.addEventListener('click',()=>{if(del.disabled||!lireSeance()||papProgressionCle(refPour(champ,lireSeance()))!==papProgressionCle(ref)||avance.hasDraft(papProgressionCle(ref))||JSON.stringify(cible(lireEtat(),ref)??null)!==e.cible)return;papProgressionSupprimerCible(lireEtat(),ref);fermer(champ,true);refresh();});
    cancel.addEventListener('click',()=>fermer(champ,true));
    champ.slot.hidden=false;champ.bouton.setAttribute('aria-expanded','true');
    if(focus&&editable){if(qualitatif||textuel)input.focus({preventScroll:true});else ouvrirMenu(input);}
  }
  // L'examen est une vue temporaire, non un second plan. Les mutations
  // préparatoires ne changent pas les sorties existantes (étape 8).
  function saisiesEnCours(){
    const enCours=[...brouillons.values()].some(b=>b.raw!==b.initial||b.selection.length>0)||champs.some(c=>c.editeur&&(c.editeur.input.value!==c.editeur.initial||c.slot.querySelector('input[type=checkbox]:checked')));
    const horizonModifie=horizonPending();
    return {enCours:!!enCours||avance.pending()||calendrier.pending(),horizonModifie};
  }
  const signatureExamen=()=>JSON.stringify(lireEtat());
  function fermerExamen(){examen=null;$('papRenfoProgressionExamine').setAttribute('aria-expanded','false');reviewBody.hidden=true;reviewActions.hidden=true;reviewBody.replaceChildren();reviewStatus.textContent='';validate.disabled=true;discard.hidden=true;}
  function afficherEtatGlobal(){
    const r=lireEtat(),plans=plansActifs(r).filter(s=>s.cibles.length||s.consignes);
    const etats=plans.map(s=>papProgressionEtatSeance(r,s.seanceId));
    reviewStatus.textContent=!plans.length?'':etats.some(e=>e.statut==='a_reexaminer')?'Plan à réexaminer.':etats.every(e=>e.statut==='retenu'&&e.retenueObjectifs?.references.length===e.cibles.length)?'Plan retenu.':'Plan en préparation.';
  }
  function verifierExamen(){
    if(!examen)return;
    const pending=saisiesEnCours(),caduc=examen.signature!==signatureExamen();
    discard.hidden=!pending.enCours;
    validate.disabled=caduc||pending.enCours||pending.horizonModifie||!examen.ok;
    reviewStatus.textContent=caduc?'Plan modifié : examiner à nouveau.':pending.enCours?'Enregistrer ou fermer les cibles modifiées avant validation.':pending.horizonModifie?'Appliquer la durée du plan avant validation.':examen.ok?'Aperçu à examiner.':'Points à vérifier avant validation.';
  }
  const texte=(parent,tag,value)=>{const el=document.createElement(tag);el.textContent=value;parent.append(el);return el;};
  const messages={variante_indisponible:'Variante devenue indisponible : réexaminer la cible',source_indisponible:'Départ ou contexte indisponible',fenetre_incompatible:'Fenêtre incompatible avec la durée du plan',limite_cible_incompatible:'Limite incompatible avec l’incrément',horizon_sans_transition:'Une semaine ne permet pas cette évolution (S1 est le départ)',depart_indisponible:'Départ non renseigné',plan_indisponible:'Durée du plan manquante',conversion_semaines_a_confirmer:'Conversion en semaines à examiner en Détaillé'};
  const msg=code=>messages[code]||'Projection indisponible : vérifier les paramètres.';
  const minutes=n=>n==null?'non déterminé':`${new Intl.NumberFormat('fr-FR',{maximumFractionDigits:2}).format(n/60)} min`;
  const bilan=b=>b?`${b.frequence??'non déterminé'} séance(s)/sem. ; ${minutes(b.volumeSecondes)}/sem.`:'non déterminé';
  function examiner(){
    fermerMenus();const r=lireEtat(),p=papProgressionPlan(r),signature=signatureExamen();
    reviewBody.replaceChildren();reviewBody.hidden=false;reviewActions.hidden=false;$('papRenfoProgressionExamine').setAttribute('aria-expanded','true');
    let ok=true;
    texte(reviewBody,'strong','Objectifs du plan — '+(p?.horizon?`${p.horizon.valeur} ${p.horizon.unite}`:'durée à préciser'));
    const actifs=plansActifs(r),plans=actifs.filter(s=>s.cibles.length||s.consignes);
    const retirees=(p?.seances??[]).filter(s=>!r.seances.some(x=>x.id===s.seanceId));
    if(retirees.length)texte(reviewBody,'p',`${retirees.length} séance(s) retirée(s) : anciennes données conservées, hors du plan actif.`);
    if(!plans.length){texte(reviewBody,'p','Aucune cible enregistrée.');ok=false;}
    if(!p?.horizon){texte(reviewBody,'p','Renseigner et appliquer la durée du plan.');ok=false;}
    const avancePresent=actifs.some(s=>s.calendrier||s.cibles.some(c=>!simple(c)));
    if(avancePresent&&!detaille){texte(reviewBody,'p','Modalités avancées ou calendrier conservés : leur examen relève du Progressif détaillé.');ok=false;}
    if(detaille&&actifs.some(s=>s.calendrier))texte(reviewBody,'p','Retenir les objectifs seuls annule la retenue du calendrier, sans effacer celui-ci.');
    for(const plan of plans){
      const s=r.seances.find(x=>x.id===plan.seanceId),state=papProgressionEtatSeance(r,plan.seanceId);
      texte(reviewBody,'strong',`${s?.nom||'Séance '+(s?r.seances.indexOf(s)+1:'retirée')} — ${statut[state.statut]}`);
      if(state.consignes)texte(reviewBody,'p','Consignes de progression : '+state.consignes);
      if(!state.cibles.length){texte(reviewBody,'p','Consignes seules : préciser les objectifs dans le Progressif détaillé avant validation.');ok=false;}
      if(!state.initialePrescriptible)texte(reviewBody,'p','Séance initiale non prescriptible à ce stade : retenir les objectifs ne retient pas la séance initiale.');
      if(!state.cibles.length)continue;
      const table=texte(reviewBody,'table','');table.className='pv-objectifs-review-table';table.setAttribute('aria-label','Objectifs de '+(s?.nom||'la séance'));
      const head=texte(texte(table,'thead',''),'tr','');
      for(const label of ['Paramètre','Départ','Cible'])texte(head,'th',label).scope='col';
      const list=texte(table,'tbody','');
      for(const c of state.cibles){
        const ref=c.reference,spec=PAP_RENFO_PROGRESSION_REGISTRE[ref.parametre],item=s?.exercices.find(e=>e.occurrenceId===ref.occurrenceId),src=c.source;
        const nom=ref.occurrenceId?(item?lireNomExercice(item)||item.id:'Exercice retiré ('+ref.occurrenceId+')')+' — ':'';
        const u=spec.unite&&!['rep','serie','série','tour'].includes(spec.unite)?' '+spec.unite:'';
        const v=src.etat==='renseigne'?papRenfoProgressionValeurAffichee(ref,src.valeur,lireNomExercice)+u:'non renseigné';
        const target=papRenfoProgressionResumeCible(c,u,lireNomExercice);
        const row=texte(list,'tr','');const field=texte(row,'th',nom+spec.libelle);field.scope='row';
        texte(row,'td',v);const targetCell=texte(row,'td',target);targetCell.className='pv-objectifs-review-target';
        let li;const avertissement=()=>{if(!li){li=texte(texte(list,'tr',''),'td','');li.colSpan=3;li.className='pv-objectifs-review-warning';}return li;};
        if(ref.parametre==='exercice.variante')texte(avertissement(),'span','Vérifier le dosage, le matériel, la technique, la sécurité et la tolérance.');
        if(!['renseigne','non_renseigne'].includes(src.etat)){
          texte(avertissement(),'span','Contexte indisponible. ');ok=false;
          const btn=texte(avertissement(),'button','Supprimer cette cible');btn.type='button';btn.addEventListener('click',()=>{if(signatureExamen()!==signature){verifierExamen();return;}papProgressionSupprimerCible(lireEtat(),ref);refresh();examiner();});
        }else if(src.etat==='non_renseigne')texte(avertissement(),'span','Départ absent : calendrier non calculable.');
        if(p?.horizon&&['renseigne','non_renseigne'].includes(src.etat)){const v=papProgressionVerifierObjectif(r,p.horizon,c);if(!v.ok){ok=false;texte(avertissement(),'span',' '+msg(v.code)+'.');}}
      }
    }
    if(retirees.some(s=>s.cibles.length)){
      const historique=texte(reviewBody,'details','');texte(historique,'summary','Cibles des séances retirées (hors plan actif)');
      for(const plan of retirees)for(const c of plan.cibles){
        const li=texte(historique,'p',PAP_RENFO_PROGRESSION_REGISTRE[c.reference.parametre].libelle+' : '+papRenfoProgressionResumeCible(c,'',lireNomExercice)+' ');
        const btn=texte(li,'button','Supprimer cette cible');btn.type='button';btn.addEventListener('click',()=>{if(signatureExamen()!==signature){verifierExamen();return;}papProgressionSupprimerCible(lireEtat(),c.reference);refresh();examiner();});
      }
    }
    if(p?.horizon&&plans.length&&!actifs.some(s=>s.calendrier||s.cibles.some(c=>!simple(c)))){
      const a=papRenfoProgressionApercuFinal(r);
      texte(reviewBody,'strong','Bilan hebdomadaire de travail (toutes les séances)');
      texte(reviewBody,'p','Initial : '+bilan(a.initial?.travail));
      texte(reviewBody,'p','À l’échéance : '+bilan(a.final?.travail));
      texte(reviewBody,'p','Bilan final selon les durées souhaitées.');
      for(const line of a.final?.seances||[]){
        const s=r.seances.find(x=>x.id===line.seanceId),nom=s?.nom||'Séance '+(r.seances.indexOf(s)+1);
        if(!line.ok){texte(reviewBody,'p',nom+' : '+msg(line.code)+'.');continue;}
        if(r.seances.length>1)texte(reviewBody,'p',nom+' : '+bilan(line.bilan));
        if(line.coherenceJours.depassement)texte(reviewBody,'p',nom+' : nombre de jours indicatifs supérieur à la fréquence visée ; à réexaminer.');
        if(line.calcul.nonInclus?.length)texte(reviewBody,'p',nom+' : repos entre répétitions non renseignés, non inclus dans la durée issue des exercices.');
        if(line.ecartSecondes!==null&&line.ecartSecondes!==0)texte(reviewBody,'p',nom+' : durée souhaitée '+minutes(Number(line.dureeSouhaitee)*60)+' ; durée issue des exercices '+(line.calcul.estimated?'estimée ':'calculée ')+minutes(line.calcul.total)+'.');
      }
    }
    if(ok){try{const copie=structuredClone(r);for(const s of plans)papProgressionRetenirObjectifs(copie,s.seanceId);}catch(e){ok=false;texte(reviewBody,'p','Objectifs non retenables : '+msg(e.message));}}
    texte(reviewBody,'p','Objectifs seuls : prescription initiale inchangée.');
    examen={signature,ok};verifierExamen();
  }
  $('papRenfoProgressionExamine').addEventListener('click',()=>{examiner();reviewBody.scrollIntoView({block:'nearest'});});
  $('papRenfoProgressionCloseReview').addEventListener('click',()=>{fermerExamen();afficherEtatGlobal();});
  discard.addEventListener('click',()=>{for(const c of champs)fermer(c);brouillons.clear();avance.discard();calendrier.discard();verifierExamen();});
  validate.addEventListener('click',()=>{
    verifierExamen();if(validate.disabled||!examen?.ok)return;
    const r=lireEtat(),copie=structuredClone(r);
    try{for(const s of plansActifs(copie).filter(s=>s.cibles.length))papProgressionRetenirObjectifs(copie,s.seanceId);
      // Publication atomique : aucune séance n'est retenue si une autre échoue.
      r.progression=copie.progression;fermerExamen();refresh();
    }catch(e){reviewStatus.textContent='Plan non retenu : réexaminer les objectifs.';validate.disabled=true;}
  });
  host.addEventListener('input',verifierExamen);host.addEventListener('change',verifierExamen);
  toggle.addEventListener('click',()=>{if(!ouvert&&!detaille)mode(dernierProgressif);});
  const avance=papRenfoInstallerObjectifsDetailles($('papRenfoProgressionAdvanced'),{lireEtat,lireSeance,lireNomExercice,suggestionsParametre,fermerMenus,refresh,verifierExamen,choixCollectifs,signatureCollective});
  const calendrier=papRenfoInstallerCalendrier($('papRenfoAdvancedCalendar'),{lireEtat,lireSeance,lireNomExercice,fermerMenus,refresh,saisiesEnCours,suggestionsParametre,ouvrirMenu,verifierExamen});
  function mode(mode){
    if(lireEtat().etat==='desactive')return;
    if((mode==='rapide'&&ouvert)||(mode==='detaille'&&detaille))return;
    fermerMenus();fermerExamen();
    if(mode==='synthetique'||mode==='initialDetaille'){
      ouvert=false;detaille=false;
      // Suspendre les brouillons avant le repli des sources.
      refresh();definirDetail(mode==='initialDetaille');
      return;
    }
    dernierProgressif=mode;ouvert=mode==='rapide';detaille=mode==='detaille';
    definirDetail(true);
    if(ouvert&&lireSeance()?.exercices.length&&$('papRenfoToggleSelected').getAttribute('aria-expanded')==='false')$('papRenfoToggleSelected').click();
    refresh();
  }
  $('papRenfoProgressionModeRapide').addEventListener('click',()=>mode('rapide'));
  $('papRenfoProgressionModeDetaille').addEventListener('click',()=>mode('detaille'));
  $('papRenfoProgressionModeNormal').addEventListener('click',()=>mode('synthetique'));
  $('papRenfoDetailToggle').addEventListener('click',()=>mode('initialDetaille'));
  // Les libellés sélectionnent une vue ; seuls les chevrons la replient.
  function navigation(destination,depuisBas=false){
    mode(destination==='progressif'?dernierProgressif:destination);
    if(depuisBas){
      // La barre du bas reste le repère du changement de vue. En Synthétique
      // elle disparaît : garder la fin du bloc visible plutôt que remonter.
      const id=destination==='synthetique'?'papRenfoShowSummary':destination==='initialDetaille'?'papRenfoBottomDetail':'papRenfoBottomProgression';
      $(id).focus({preventScroll:true});
      const anchor=destination==='synthetique'?host.querySelector('.pv-actions'):$('papRenfoBottomViews');
      anchor.scrollIntoView({block:'end',behavior:'instant'});
    }
  }
  for(const [id,destination] of [['papRenfoBottomNormal','synthetique'],['papRenfoBottomDetail','initialDetaille'],['papRenfoBottomProgression','progressif']])$(id).addEventListener('click',()=>navigation(destination,true));
  for(const [id,destination,bas] of [['papRenfoDetailChevron','initialDetaille',false],['papRenfoProgressionChevron','progressif',false],['papRenfoBottomDetailChevron','initialDetaille',true],['papRenfoBottomProgressionChevron','progressif',true]])$(id).addEventListener('click',()=>{
    const expanded=$(id).getAttribute('aria-expanded')==='true';navigation(expanded?'synthetique':destination,bas);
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
  host.addEventListener('keydown',event=>{if(event.key==='Escape'){const c=champs.find(x=>x.slot.contains(event.target));if(c?.editeur){event.preventDefault();fermer(c,true);}}});
  return {refresh,avantRenduExercices:nettoyerDynamiques,reset(){fermerTous();brouillons.clear();avance.reset();calendrier.reset();ouvert=false;detaille=false;dernierProgressif='rapide';modes.hidden=true;signatureHorizon=null;horizonActions.hidden=true;horizonFeedback.textContent='';horizonError.textContent='';refresh();}};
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
  const button=(label,fn)=>{const b=node('button',label);b.type='button';b.addEventListener('click',fn);return b;};
  const key=ref=>papProgressionCle(ref);
  const find=(r,ref)=>papProgressionPlan(r)?.seances.find(s=>s.seanceId===ref.seanceId)?.cibles.find(c=>key(c.reference)===key(ref));
  const sig=(r,ref)=>JSON.stringify([papRenfoProgressionLireSource(r,ref),find(r,ref)??null]);
  const unit=spec=>spec.unite&& !['rep','serie','série','tour'].includes(spec.unite)?' '+spec.unite:'';
  const pending=()=>drafts.size>0||notes.size>0||[...collectifs.values()].some(d=>d.raw!==''||d.selection.length||d.invalid);
  function notify(){const apply=corps.querySelector('[data-advanced-apply-direct]');if(apply)apply.disabled=![...drafts.values()].some(d=>d.direct&&d.ref.seanceId===lireSeance()?.id);status.textContent=pending()?'Saisies à valider.':'';verifierExamen();}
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
      if(JSON.stringify(values)===JSON.stringify(initial)&&signature===sig(lireEtat(),ref))drafts.delete(k);else drafts.set(k,{ref,values:{...values},signature,cibleProposee});visibility();notify();}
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
    const save=button('OK',()=>{
      if(sig(lireEtat(),ref)!==signature){err.textContent='Contexte modifié : fermer puis rouvrir pour réexaminer.';return;}
      try{const choix={methode:values.methode};if(values.methode==='cible'||values.cible.trim()){if(!values.cible.trim())throw Error('Cible à renseigner');choix.cible=qualitatif?values.cible:Number(values.cible);}
        if(values.methode==='increment'){if(!values.increment.trim()||!values.palier.trim())throw Error('Incrément et rythme à renseigner');choix.increment=Number(values.increment);choix.palier=Number(values.palier);if(values.limite)choix.limiteCible=true;}
        if(values.debut||values.fin){if(!values.debut||!values.fin)throw Error('Préciser les deux bornes de la fenêtre');choix.fenetre={debut:Number(values.debut),fin:Number(values.fin)};}
        if(values.changement)choix.semaineChangement=Number(values.changement);
        papProgressionModifierCibles(lireEtat(),[{reference:ref,choix}]);drafts.delete(k);closeEditor();
      }catch(e){err.textContent='Objectif non enregistré : '+e.message+'.';}
    });
    const del=button('Effacer',()=>{if(sig(lireEtat(),ref)!==signature){err.textContent='Contexte modifié : réexaminer la cible.';return;}papProgressionSupprimerCible(lireEtat(),ref);drafts.delete(k);closeEditor();});del.disabled=!c;
    const cancel=button('Fermer',()=>{drafts.delete(k);closeEditor();});
    if(!['renseigne','non_renseigne'].includes(src.etat)||signature!==sig(r,ref)){save.disabled=true;for(const f of Object.values(fields))f.input.disabled=true;err.textContent='Contexte indisponible ou modifié : réexaminer cette cible.';}
    else if(src.etat==='non_renseigne')err.textContent='Départ non renseigné : objectif possible, trajectoire non calculable.';
    actions.append(save,del,cancel);const line=node('div',undefined,'pv-advanced-edit-line');line.append(row,actions);box.append(node('strong',spec.libelle+unit(spec),'pv-advanced-edit-name'),line,details,err);if(spec.id==='exercice.variante')box.append(node('small','Changement choisi par le médecin. Vérifier dosage, technique, matériel, sécurité et tolérance. Aucune adaptation automatique.'));visibility();return box;
  }
  // Tableau v6 : une colonne par dosage, départ en lecture seule sous la cible.
  // Les saisies directes utilisent le même registre et les mêmes brouillons que l'éditeur avancé.
  const columns=[['Sér.',['series']],['Rép.',['reps','rightReps','leftReps']],['Tenue (s)',['hold','rightHold','leftHold']],['Durée/rép. (s)',['repDuration']],['Repos/rép. (s)',['restReps']],['Repos/sér. (s)',['rest']]];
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
      const save=button('OK',()=>{
        if(!guard()){err.textContent='Départ ou cible modifié : rouvrir la cible.';return;}
        if(input.validity.badInput||drafts.get(k)?.invalid||!input.value.trim()){err.textContent='Cible à renseigner.';return;}
        try{papProgressionModifierCibles(lireEtat(),[{reference:ref,choix:{methode:'cible',cible:Number(input.value)}}]);drafts.delete(k);reRender();}
        catch(e){err.textContent='Cible invalide : '+e.message+'.';}
      });save.dataset.directSave='';save.setAttribute('aria-label','Enregistrer la cible '+spec.libelle);
      const clear=button('Effacer',()=>{if(!guard()){err.textContent='Départ ou cible modifié : rouvrir la cible.';return;}papProgressionSupprimerCible(lireEtat(),ref);drafts.delete(k);reRender();});clear.dataset.directClear='';clear.disabled=!c;
      const close=button('Fermer',()=>{drafts.delete(k);reRender();});close.dataset.directCancel='';
      save.disabled=input.disabled;actions.append(save,clear,close);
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
    const params=[['commun.series','Séries'],['commun.reps','Répétitions'],['commun.hold','Tenue (s)'],['commun.rest','Repos entre séries (s)']];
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
    const update=()=>{const caduc=context()!==d.signature;save.disabled=caduc||!d.selection.length||!d.raw.trim()||d.invalid;param.disabled=!!(d.raw!==''||d.selection.length||d.invalid);if(caduc)err.textContent='Contexte modifié : fermer puis rouvrir le dosage commun.';notify();};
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
    const toggle=button(compactColumns?'Afficher durée et repos':'Réduire durée et repos',()=>{compactColumns=!compactColumns;reRender();});toggle.setAttribute('aria-pressed',String(compactColumns));controls.append(toggle);const common=button('Dosage commun',()=>{fermerMenus();if(collectifs.has(s.id))return;const param='commun.series';collectifs.set(s.id,{param,raw:'',invalid:false,selection:[],signature:JSON.stringify([s.id,papProgressionPlan(r)?.horizon??null,signatureCollective(r,choixCollectifs(r,s,param))])});reRender();});common.dataset.advancedCollectiveToggle='';common.setAttribute('aria-expanded',String(collectifs.has(s.id)));common.disabled=collectifs.has(s.id);controls.append(common);corps.append(controls);collectif(r,s);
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
    const basic=new Set(['seance.frequence','seance.duree','seance.intensite','organisation.rounds','exercice.series','exercice.reps','exercice.hold','exercice.rightReps','exercice.leftReps','exercice.rightHold','exercice.leftHold']);
    const specs=papRenfoProgressionRegistre(),refs=[];
    for(const spec of specs){if(spec.portee==='commun')continue;if(spec.portee==='exercice'){for(const ex of s.exercices)refs.push({seanceId:s.id,parametre:spec.id,occurrenceId:ex.occurrenceId});}else refs.push({seanceId:s.id,parametre:spec.id});}
    for(const c of papProgressionPlan(r)?.seances.find(x=>x.seanceId===s.id)?.cibles??[])if(!refs.some(ref=>key(ref)===key(c.reference)))refs.push(c.reference);
    function group(label,groupRefs,groupId){
      const sect=node('section',undefined,'pv-advanced-group');sect.append(node('strong',label,'pv-advanced-group-name'));
      const rows=groupRefs.map(ref=>({ref,spec:PAP_RENFO_PROGRESSION_REGISTRE[ref.parametre],src:papRenfoProgressionLireSource(r,ref),c:find(r,ref)})).filter(x=>x.c||['renseigne','non_renseigne'].includes(x.src.etat));
      if(!rows.length)return;
      const core=node('div',undefined,'pv-advanced-rows'),extra=node('div',undefined,'pv-advanced-rows');
      for(const {ref,spec,src,c} of rows){const k=key(ref),row=node('div',undefined,'pv-advanced-row');row.dataset.advancedRef=ref.parametre;row.dataset.advancedOccurrence=ref.occurrenceId??'';
        const court={'seance.frequence':'Séances/sem.','seance.duree':'Durée (min)','seance.intensite':'Intensité','organisation.rounds':'Tours','exercice.series':'Séries','exercice.reps':'Rép.','exercice.hold':'Tenue (s)','exercice.rightReps':'Rép. D','exercice.leftReps':'Rép. G','exercice.rightHold':'Tenue D (s)','exercice.leftHold':'Tenue G (s)','exercice.restReps':'Repos/rép. (s)','exercice.repDuration':'Durée/rép. (s)','exercice.rest':'Repos/sér. (s)','exercice.restAfter':'Repos après ex. (s)','organisation.restEx':'Repos/ex. (s)','organisation.restRounds':'Repos/tour (s)','organisation.warmup':'Échauff. (min)','organisation.cooldown':'Retour au calme (min)','exercice.load':'Résistance','exercice.loadDetail':'Précision résistance'};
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
function papRenfoInstallerCalendrier(panel,{lireEtat,lireSeance,lireNomExercice,fermerMenus,refresh,saisiesEnCours,suggestionsParametre,ouvrirMenu,verifierExamen}){
  const $=id=>panel.querySelector('#'+id),choices=$('papRenfoCalendarChoices'),body=$('papRenfoCalendarBody'),status=$('papRenfoCalendarStatus'),confirm=$('papRenfoCalendarConfirm');
  const selected=new Map(),pages=new Map();let signature=null,draft=null;
  const make=(tag,text,cls)=>{const el=document.createElement(tag);if(text!==undefined)el.textContent=text;if(cls)el.className=cls;return el;};
  const btn=(text,fn)=>{const b=make('button',text);b.type='button';b.addEventListener('click',fn);return b;};
  const key=ref=>papProgressionCle(ref),stateSig=()=>JSON.stringify(lireEtat());
  const planFor=(r,s)=>papProgressionPlan(r)?.seances.find(x=>x.seanceId===s.id);
  const nom=(s,ref)=>{const x=s.exercices.find(e=>e.occurrenceId===ref.occurrenceId);return x?(lireNomExercice(x)||x.id):ref.occurrenceId?'Exercice retiré ('+ref.occurrenceId+')':'Séance';};
  const label=(s,ref)=>{const spec=PAP_RENFO_PROGRESSION_REGISTRE[ref.parametre];return nom(s,ref)+' — '+spec.libelle+(spec.unite?' ('+spec.unite+')':'');};
  const formatMinutes=n=>n==null?'—':new Intl.NumberFormat('fr-FR',{maximumFractionDigits:2}).format(n/60)+' min';
  const formatTotal=b=>`${b?.frequence==null?'Nombre de séances non déterminé':b.frequence+' séance(s)'} · ${b?.volumeSecondes==null?'volume non déterminé':formatMinutes(b.volumeSecondes)+'/sem.'}`;
  function cancel(){confirm.hidden=true;confirm.replaceChildren();closeReview();}
  function activeRefs(r,s){return (planFor(r,s)?.cibles??[]).filter(c=>selected.get(s.id)?.has(key(c.reference))&&papRenfoProgressionLireSource(r,c.reference).etat==='renseigne').map(c=>c.reference);}
  const explain=code=>({collision_variantes:'Conflit : deux occurrences auraient la même variante',variante_indisponible:'Variante devenue indisponible : réexaminer la cible ou la retouche',plan_indisponible:'Plan indisponible',limite_technique_calendrier:'Durée hors limite technique du calendrier',horizon_invalide:'Durée invalide',depart_absent:'Départ non renseigné',depart_invalide:'Départ invalide',source_indisponible:'Source indisponible',non_eligible:'Paramètre non applicable',exercice_absent:'Exercice retiré',cible_invalide:'Cible invalide',fenetre_incompatible:'Fenêtre incompatible avec la durée du plan',increment_invalide:'Incrément ou rythme invalide',limite_cible_incompatible:'Limite incompatible avec l’incrément',horizon_sans_transition:'S1 est le départ : prévoir une durée compatible avec le changement',semaine_changement_requise:'Préciser la semaine de changement du paramètre qualitatif',semaine_changement_incompatible:'Semaine de changement incompatible',valeur_hors_limites:'Une valeur calculée dépasse les limites de saisie',arrondi_non_representable:'Précision numérique non représentable',cible_non_atteinte_par_increment:'Cible non atteinte avec l’incrément choisi',calendrier_a_reexaminer:'calendrier à réexaminer',calendrier_partiel:'calendrier partiel',semaine_hors_horizon:'semaine hors durée actuelle',semaine_hors_calendrier:'semaine non calculée',calendrier_absent:'calendrier absent',depart_indisponible:'départ indisponible'})[code]||'Paramètres à vérifier';
  function guard(){const p=saisiesEnCours();if(p.enCours||p.horizonModifie){status.textContent='Enregistrer ou abandonner les saisies en cours et appliquer la durée du plan avant le calcul.';return false;}return true;}
  function execute(c,mode){
    cancel();if(!guard())return;
    if(c.signature!==stateSig()||lireSeance()?.id!==c.id||JSON.stringify(activeRefs(lireEtat(),lireSeance()))!==JSON.stringify(c.refs)){status.textContent='Contexte modifié : relancer la demande de calcul.';return;}
    try{
      const result=papRenfoProgressionGenererCalendrier(lireEtat(),c.id,c.refs,mode);
      if(!result.ok){status.textContent='Calcul non réalisé : '+(result.problemes??[]).map(x=>explain(x.code)+(x.semaine?` (S${x.semaine})`:``)+(x.reference?' — '+label(lireSeance(),x.reference):'')).join(' ; ');return;}
      pages.set(c.id,1);signature=null;refresh();status.textContent='Calendrier calculé, non retenu.'+(result.problemes.length?' Points à examiner : '+result.problemes.map(x=>explain(x.code)+(x.semaine?` (S${x.semaine})`:``)+(x.reference?' — '+label(lireSeance(),x.reference):'')).join(' ; '):'');
    }catch(e){status.textContent='Calcul non réalisé : '+e.message;}
  }
  function request(){
    fermerMenus();cancel();if(!guard())return;
    const r=lireEtat(),s=lireSeance(),h=papProgressionSemaines(papProgressionPlan(r)?.horizon);
    if(!s||!h.ok){status.textContent='Durée du plan absente ou non convertible en calendrier (limite technique de '+PAP_PROGRESSION_MAX_SEMAINES+' semaines).';return;}
    const refs=activeRefs(r,s);if(!refs.length){status.textContent='Sélectionner au moins une cible enregistrée avec départ renseigné.';return;}
    const cal=papProgressionLireCalendrier(r,s.id),hasRetouches=!!cal?.retouches.length;
    const c={id:s.id,refs,signature:stateSig()};
    if(!h.approximatif&&!hasRetouches){execute(c);return;}
    confirm.hidden=false;
    if(h.approximatif)confirm.append(make('p',`${papProgressionPlan(r).horizon.valeur} mois ≈ ${h.semaines} semaines. Conversion approximative pour le calendrier seulement.`));
    if(hasRetouches){confirm.append(make('p',`${cal.retouches.length} retouche(s) existante(s). Choisir leur devenir ; les retouches incompatibles conservées seront signalées.`),btn('Recalculer en conservant les retouches',()=>execute(c,'conserver')),btn('Recalculer en remplaçant les retouches',()=>execute(c,'remplacer')));}
    else confirm.append(btn('Confirmer la conversion et calculer',()=>execute(c)));
    confirm.append(btn('Annuler',()=>{cancel();status.textContent='Calcul annulé ; calendrier conservé.';}));
  }
  // Une seule retouche en cours, conservée lors des changements de vue.
  // Aucune valeur du calendrier n'est modifiée avant OK.
  const editor=make('div',undefined,'pv-calendar-editor pv-progression-actions');editor.hidden=true;editor.id='papRenfoCalendarEdit';body.before(editor);
  function discardEdit(){fermerMenus();draft=null;editor.hidden=true;editor.replaceChildren();verifierExamen();}
  function editCell(s,ref,w,v){
    if(draft){status.textContent='Terminer ou fermer la retouche en cours avant d’en ouvrir une autre.';editor.scrollIntoView({block:'nearest'});return;}
    if(!guard())return;
    const live=papProgressionLireCalendrier(lireEtat(),s.id)?.lignes.find(l=>key(l.reference)===key(ref))?.valeurs[w-2];
    if(lireSeance()?.id!==s.id||JSON.stringify(live)!==JSON.stringify(v)){signature=null;render();status.textContent='Cellule modifiée : examiner la valeur actuelle.';return;}
    cancel();fermerMenus();
    const spec=PAP_RENFO_PROGRESSION_REGISTRE[ref.parametre],qual=['choix','texte'].includes(spec.type);
    const d={id:s.id,ref,w,signature:stateSig()};draft=d;editor.replaceChildren();editor.hidden=false;
    const title=make('strong',`Séance ${lireEtat().seances.findIndex(x=>x.id===s.id)+1} · S${w} — ${label(s,ref)}`),input=make(spec.type==='choix'?'select':'input');input.id='papRenfoCalendarEditValue';input.setAttribute('aria-label',title.textContent);
    if(spec.type==='choix'){const opts=papRenfoProgressionChoix(spec.id,lireEtat(),ref);input.replaceChildren(...opts.map(x=>new Option(papRenfoProgressionValeurAffichee(ref,x,lireNomExercice),x)));if(!opts.includes(v.valeur)){const o=new Option(papRenfoProgressionValeurAffichee(ref,v.valeur,lireNomExercice)+' — indisponible',v.valeur);o.disabled=true;input.append(o);}}
    else{input.type=qual?'text':'number';if(!qual){input.step=spec.type==='entier'?'1':'any';const menu=suggestionsParametre(spec.id);if(menu.length)input.dataset.papProgressionSuggestions=JSON.stringify(menu);}}
    input.value=String(v.valeur);const err=make('span',undefined,'pv-calendar-warning');err.setAttribute('role','status');
    function apply(remove){
      if(draft!==d||d.signature!==stateSig()||lireSeance()?.id!==d.id){err.textContent='Contexte modifié : fermer et rouvrir la cellule pour réexaminer.';return;}
      try{let changed=false;if(remove)changed=papProgressionSupprimerRetouche(lireEtat(),d.id,d.ref,d.w);else{if(!input.value.trim())throw Error('Valeur à renseigner');const value=qual?input.value:Number(input.value);if(value!==v.valeur)changed=papProgressionModifierRetouche(lireEtat(),d.id,d.ref,d.w,value);}
        discardEdit();signature=null;refresh();status.textContent=!changed?'Aucune modification de la cellule.':remove?'Retouche supprimée ; valeur calculée restaurée.':'Cellule enregistrée ; calendrier de travail.';
      }catch(e){err.textContent='Retouche non enregistrée : '+e.message;}
    }
    const save=btn('OK',()=>apply(false)),remove=btn('Restaurer le calcul',()=>apply(true));remove.disabled=!v.personnalisee;
    editor.append(title,input,save,remove,btn('Fermer la retouche',discardEdit),err);verifierExamen();
    editor.scrollIntoView({block:'nearest'});if(qual)input.focus({preventScroll:true});else ouvrirMenu(input);
  }
  function requestClear(s){
    if(!guard())return;cancel();const sig=stateSig();confirm.hidden=false;confirm.append(make('p','Effacer le calendrier de cette séance et ses retouches ? Les objectifs et la prescription initiale sont conservés.'),btn('Confirmer l’effacement du calendrier',()=>{cancel();if(!guard())return;if(sig!==stateSig()||lireSeance()?.id!==s.id){status.textContent='Contexte modifié : relancer la demande.';return;}papProgressionEffacerCalendrier(lireEtat(),s.id);signature=null;refresh();status.textContent='Calendrier effacé ; objectifs conservés.';}),btn('Annuler',cancel));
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
    const r=lireEtat(),cal=papProgressionLireCalendrier(r,s.id);if(!cal||lireSeance()?.id!==s.id)return;
    const sig=stateSig(),refs=cal.lignes.map(l=>l.reference);
    review.hidden=false;review.append(make('strong','Examen du calendrier — '+(s.nom||'Séance '+(r.seances.indexOf(s)+1))));
    review.append(make('p',`S1–S${cal.semaines} · ${refs.length} paramètre(s).`));
    const opts=make('div',undefined,'pv-calendar-choices');
    const checkbox=(text)=>{const l=make('label'),c=make('input');c.type='checkbox';l.append(c,make('span',text));opts.append(l);return c;};
    const reexam=checkbox('Réexaminer et conserver les paliers existants sans recalcul');
    const prior=papRenfoProgressionLireRetenue(r,s.id);
    const duration=checkbox('Retenir la durée calculée des éléments renseignés pour S2 et suivantes (si complète, non estimée et positive)'+(prior.calendrierValide&&prior.calendrier.dureeCalculee?' — choix déjà retenu':''));
    duration.checked=!!(prior.calendrierValide&&prior.calendrier.dureeCalculee);
    reexam.parentElement.hidden=!(cal.aReexaminer||cal.bilanAReexaminer);
    const details=make('div');const actions=make('div',undefined,'pv-progression-actions');
    const close=btn('Fermer l’examen',closeReview);
    const save=btn('Retenir ce calendrier',()=>{
      if(!guard())return;
      if(sig!==stateSig()||lireSeance()?.id!==s.id){save.disabled=true;details.textContent='Contexte modifié : fermer puis examiner à nouveau.';return;}
      if(save.disabled)return;
      try{papRenfoProgressionRetenirCalendrier(lireEtat(),s.id,{reexaminer:reexam.checked,dureeCalculee:duration.checked});closeReview();signature=null;refresh();status.textContent='Calendrier retenu pour cette séance ; prescription initiale et autres séances inchangées.';}
      catch(e){save.disabled=true;details.textContent='Calendrier non retenu : '+e.message;}
    });save.className='pv-calendar-retain';
    function examine(){
      save.disabled=true;details.replaceChildren();
      if(sig!==stateSig()||lireSeance()?.id!==s.id){details.textContent='Contexte modifié : examiner à nouveau.';return;}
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
      }catch(e){if(e.message==='Réexamen explicite requis'||e.message.startsWith('Base de calcul non confirmée'))reexam.parentElement.hidden=false;details.append(make('p','Calendrier non retenable avec ces choix : '+(e.message==='duree_exacte_indisponible'?'durée calculée complète non estimée indisponible pour au moins une semaine. Décocher ce choix pour conserver les durées souhaitées.':e.message),'pv-calendar-warning'));}
    }
    reexam.addEventListener('change',examine);duration.addEventListener('change',examine);
    actions.append(save,close);review.append(opts,details,actions);examine();review.scrollIntoView({block:'nearest'});
  }
  const courts={'exercice.variante':'Variante effective','seance.frequence':'Séances/sem.','seance.duree':'Durée souhaitée (min)','seance.intensite':'Intensité','organisation.rounds':'Tours','exercice.series':'Sér.','exercice.reps':'Rép.','exercice.hold':'Tenue (s)','exercice.rightReps':'Rép. D','exercice.leftReps':'Rép. G','exercice.rightHold':'Tenue D (s)','exercice.leftHold':'Tenue G (s)','exercice.restReps':'Repos/rép. (s)','exercice.repDuration':'Durée/rép. (s)','exercice.rest':'Repos/sér. (s)','exercice.restAfter':'Repos après ex. (s)','organisation.restEx':'Repos/ex. (s)','organisation.restRounds':'Repos/tour (s)','organisation.warmup':'Échauff. (min)','organisation.cooldown':'Retour au calme (min)','exercice.load':'Résistance','exercice.loadDetail':'Précision résistance'};
  function renderBody(r,s,cal){
    body.replaceChildren();if(!cal){body.append(make('p','Aucun calendrier calculé pour cette séance. Les objectifs seuls restent possibles.'));return;}
    const plan=planFor(r,s),h=papProgressionPlan(r).horizon,ret=papRenfoProgressionLireRetenue(r,s.id);
    body.append(make('strong',`Calendrier de la séance · ${cal.semaines} semaines · ${ret.calendrierValide?'Retenu':'Travail, non retenu'}`));
    body.append(make('p','S1 : départ. — : non projeté ou non renseigné.'+(cal.lignes.some(l=>l.reference.parametre==='exercice.variante')?' Variante effective : variante de chaque semaine.':'')));
    const commands=make('div',undefined,'pv-progression-actions');commands.append(btn('Examiner le calendrier',()=>requestReview(s)));body.append(commands);
    if(cal.aReexaminer||cal.bilanAReexaminer)body.append(make('p','Calendrier à réexaminer : anciennes valeurs conservées. S1 affiche le départ actuel.','pv-calendar-warning'));
    if(cal.lignes.length!==plan.cibles.length)body.append(make('p','Sélection partielle : certaines cibles ne figurent pas dans ce calendrier.','pv-calendar-warning'));
    if(cal.retouchesHorsCalendrier.length||cal.retouchesSansCibleDisponible.length||cal.retouchesHorsFenetre.length)body.append(make('p',`Retouches à examiner (comptages non exclusifs) : ${cal.retouchesHorsCalendrier.length} hors calendrier, ${cal.retouchesSansCibleDisponible.length} sans cible disponible, ${cal.retouchesHorsFenetre.length} hors fenêtre.`,'pv-calendar-warning'));
    if(h?.unite==='mois')body.append(make('p',`${h.valeur} mois à l’échéance actuelle ; calendrier enregistré de ${cal.semaines} semaines (conversion approximative).`));
    const count=6,first=Math.min(pages.get(s.id)??1,Math.floor((cal.semaines-1)/count)*count+1),last=Math.min(first+count-1,cal.semaines);
    const paging=make('div',undefined,'pv-progression-actions pv-calendar-page');
    const prev=btn('← Semaines précédentes',()=>{closeReview();pages.set(s.id,first-count);renderBody(r,s,cal);});prev.disabled=first===1;
    const next=btn('Semaines suivantes →',()=>{closeReview();pages.set(s.id,last+1);renderBody(r,s,cal);});next.disabled=last===cal.semaines;
    paging.append(prev,make('span',`S${first}–S${last} / ${cal.semaines}`),next);body.append(paging);
    const cols=[...new Set(cal.lignes.map(l=>l.reference.parametre))].sort((a,b)=>Number(a.startsWith('exercice.'))-Number(b.startsWith('exercice.')));
    const items=[...new Set(cal.lignes.map(l=>l.reference.occurrenceId).filter(Boolean))];if(!items.length)items.push(null);
    const lookup=new Map(cal.lignes.map(l=>[key(l.reference),l]));
    const wrap=make('div',undefined,'pv-calendar-scroll'),table=make('table',undefined,'pv-calendar-table'),thead=make('thead'),head=make('tr');
    head.append(make('th','Sem.'),make('th',cols.includes('exercice.variante')?'Exercice (départ)':'Exercice'));for(const c of cols){const spec=PAP_RENFO_PROGRESSION_REGISTRE[c];const th=make('th',courts[c]||spec.libelle);th.title=spec.libelle;head.append(th);}thead.append(head);table.append(thead);
    const tbody=make('tbody');
    for(let w=first;w<=last;w++){
      for(const [i,occurrenceId] of items.entries()){
        const row=make('tr',undefined,'pv-calendar-row'+(i===0?' pv-calendar-first':''));row.dataset.calendarWeek=String(w);
        if(i===0){const th=make('th','S'+w,'pv-calendar-week');th.rowSpan=items.length;row.append(th);}
        row.append(make('th',occurrenceId?nom(s,{occurrenceId}):'Séance','pv-calendar-exercise'));
        for(const parametre of cols){
          const ex=parametre.startsWith('exercice.'),ref={seanceId:s.id,parametre,...(ex&&occurrenceId?{occurrenceId}:{})},l=lookup.get(key(ref)),v=w===1?null:l?.valeurs[w-2];
          const display=value=>papRenfoProgressionValeurAffichee(ref,value,lireNomExercice);
          const td=make('td',l?(w===1?(l.depart.etat==='renseigne'?display(l.depart.valeur):'—'):display(v?.valeur)):'—');td.dataset.label=(ex?'':'Séance : ')+(courts[parametre]||PAP_RENFO_PROGRESSION_REGISTRE[parametre].libelle);if(!l)td.classList.add('pv-calendar-na');if(!ex&&i!==0)td.classList.add('pv-calendar-repeat');if(parametre==='exercice.variante'&&v&&!papRenfoProgressionChoix(parametre,r,ref).includes(v.valeur)){td.classList.add('pv-calendar-warning');td.title='Variante indisponible : corriger ou restaurer la cellule';}if(v?.personnalisee){td.classList.add('pv-calendar-retouched');td.title='Retouche manuelle conservée';td.append(make('small',' *'));}
          if(w>=2&&v&&['renseigne','non_renseigne'].includes(l.depart.etat)&&plan.cibles.some(c=>key(c.reference)===key(ref))){const edit=btn(display(v.valeur)+(v.personnalisee?' *':''),()=>editCell(s,ref,w,v));edit.className='pv-calendar-cell-edit';edit.dataset.calendarEdit=parametre;edit.dataset.calendarOccurrence=ref.occurrenceId??'';edit.setAttribute('aria-label',`Modifier S${w} — ${label(s,ref)} : ${display(v.valeur)}`);td.replaceChildren(edit);}row.append(td);
        }tbody.append(row);
      }
      const line=make('tr',undefined,'pv-calendar-bilan'),cell=make('td');cell.colSpan=cols.length+2;
      // Ne pas assimiler la projection partielle à la totalité des objectifs.
      const projection=papRenfoProgressionProjeterSemaine(r,s.id,w,{references:cal.lignes.map(l=>l.reference)});
      const global=r.seances.length>1?papRenfoProgressionBilanSemaine(r,w):null;
      const text=projection.ok?`${projection.bilan.frequence??'—'} séance(s) × ${formatMinutes(projection.bilan.dureeSecondes)} · ${projection.bilan.volumeSecondes==null?'volume non déterminé':formatMinutes(projection.bilan.volumeSecondes)+'/sem.'} (${projection.bilan.sourceDuree==='calculee_retenue'?'durée initiale retenue':projection.bilan.sourceDuree==='souhaitee'?'durée souhaitée':'durée non renseignée'})`:'Bilan de séance non déterminé ('+explain(projection.code)+').';
      cell.append(make('strong','S'+w+' — '+text));
      if(projection.ok){const a=projection.calcul;if(a.complete)cell.append(make('span',` · Exercices : ${a.estimated?'estimés ':'calculés '}${formatMinutes(a.total)}`));else if(a.total>0)cell.append(make('span',' · Durée des éléments renseignés : '+formatMinutes(a.total)+' (incomplète)'));if(a.nonInclus?.length)cell.append(make('span',' · Repos/rép. non renseignés, non inclus.'));if(projection.coherenceJours.depassement)cell.append(make('span',' · Jours indicatifs à réexaminer.','pv-calendar-warning'));}
      if(ret.calendrierValide){const retained=papRenfoProgressionProjeterSemaine(r,s.id,w,{references:ret.calendrier.references,dureeCalculee:ret.calendrier.dureeCalculee});cell.append(make('div','Séance — retenue : '+describeLine(retained)+(ret.initialePrescriptible?'':' (séance initiale non prescriptible)')+(ret.calendrier.dureeCalculee&&w>1?' · durée calculée des éléments renseignés':'')));}
      if(global){cell.append(make('div','Toutes séances — travail : '+formatTotal(global.travail)+(!global.ok?' (projection partielle ou indisponible).':'')));if(r.seances.some(x=>papRenfoProgressionLireRetenue(r,x.id).objectifsValides))cell.append(make('div','Toutes séances prescriptibles — retenues : '+formatTotal(global.retenues)));}
      line.append(cell);tbody.append(line);
    }
    table.append(tbody);wrap.append(table);body.append(wrap);if(cal.retouches.length)body.append(make('p','* Valeur modifiée.'));body.append(btn('Effacer le calendrier',()=>requestClear(s)));
    if(cal.retouchesHorsCalendrier.length||cal.retouchesSansCibleDisponible.length){const orphan=make('div',undefined,'pv-calendar-warning');for(const t of cal.retouches.filter(t=>[...cal.retouchesHorsCalendrier,...cal.retouchesSansCibleDisponible].some(x=>x.semaine===t.semaine&&key(x.reference)===key(t.reference)))){const sig=stateSig();orphan.append(make('p',`S${t.semaine} — ${label(s,t.reference)} : ${papRenfoProgressionValeurAffichee(t.reference,t.valeur,lireNomExercice)}`),btn('Supprimer cette retouche',()=>{if(!guard())return;if(sig!==stateSig()||lireSeance()?.id!==s.id){status.textContent='Contexte modifié : réexaminer.';return;}papProgressionSupprimerRetouche(lireEtat(),s.id,t.reference,t.semaine);signature=null;refresh();}));}body.append(orphan);}
  }
  function render(){
    if(!panel.open)return;
    const r=lireEtat(),s=lireSeance();if(!s)return;
    const sig=JSON.stringify([r,s.id]);if(sig===signature)return;signature=sig;cancel();status.textContent='';
    const p=planFor(r,s),cal=papProgressionLireCalendrier(r,s.id),cibles=p?.cibles??[];
    if(!selected.has(s.id))selected.set(s.id,new Set(cal?.lignes.map(l=>key(l.reference))??[]));
    const set=selected.get(s.id);choices.replaceChildren();
    const eligible=cibles.filter(c=>papRenfoProgressionLireSource(r,c.reference).etat==='renseigne');
    const valid=new Set(eligible.map(c=>key(c.reference)));for(const k of set)if(!valid.has(k))set.delete(k);
    if(!cibles.length)choices.append(make('p','Enregistrer des cibles pour cette séance avant de calculer.'));
    else{
      const actions=make('div',undefined,'pv-progression-actions');const all=btn('Sélectionner toutes les cibles calculables',()=>{for(const k of valid)set.add(k);signature=null;render();});all.disabled=!valid.size;const none=btn('Tout désélectionner',()=>{set.clear();signature=null;render();});actions.append(all,none);choices.append(actions);
      const list=make('div',undefined,'pv-calendar-choices');list.setAttribute('role','group');list.setAttribute('aria-label','Cibles à inclure dans le calendrier');for(const c of cibles){const ref=c.reference,k=key(ref),l=make('label'),input=make('input');input.type='checkbox';input.checked=set.has(k);input.disabled=!valid.has(k);input.dataset.calendarChoice=ref.parametre;input.dataset.calendarOccurrence=ref.occurrenceId??'';l.append(input,make('span',label(s,ref)+(input.disabled?' — départ indisponible':'')));input.addEventListener('change',()=>{cancel();if(input.checked)set.add(k);else set.delete(k);status.textContent='';});list.append(l);}choices.append(list);
    }
    renderBody(r,s,cal);
  }
  panel.addEventListener('toggle',()=>{if(panel.open)render();else cancel();});
  $('papRenfoCalendarGenerate').addEventListener('click',request);
  return {render,leave:cancel,pending:()=>!!draft,discard:discardEdit,ecarterSeancesRetirees(ids){if(draft&&!ids.has(draft.id))discardEdit();for(const m of [selected,pages])for(const id of m.keys())if(!ids.has(id))m.delete(id);},reset(){discardEdit();panel.open=false;selected.clear();pages.clear();signature=null;cancel();status.textContent='';body.replaceChildren();choices.replaceChildren();}};
}
