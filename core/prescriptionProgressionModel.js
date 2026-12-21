// 7.2b — candidat de modèle du Progressif. Aucun DOM, calcul de calendrier
// ou décision clinique. Le seul état métier est r.progression.
// Les sources restent dans le canonique. Les captures 4e.4 sont des preuves techniques.
const PAP_PROGRESSION_VERSION = 1;
function papProgressionPlan(r,estCanonique=papRenfoEstCanonique) {
  if (!estCanonique(r)) throw new Error('État canonique requis');
  const p = r.progression;
  if (p === undefined) return null;
  if (!p || p.version !== PAP_PROGRESSION_VERSION || !Array.isArray(p.seances)) throw new Error('Version ou structure du Progressif inconnue');
  return p;
}
function papProgressionCopie(r,estCanonique=papRenfoEstCanonique) {
  return structuredClone(papProgressionPlan(r,estCanonique) || {version:PAP_PROGRESSION_VERSION,horizon:null,seances:[]});
}
function papProgressionCle(ref) { return JSON.stringify(papRenfoProgressionReference(ref)); }
function papProgressionSeance(p,id,creer=false) {
  let s=p.seances.find(x=>x.seanceId===id);
  if (!s && creer) { s={seanceId:id,cibles:[],sources:null,aReexaminer:false,retenueObjectifs:null,retenueCalendrier:null}; p.seances.push(s); }
  return s;
}
// Inclusion de l'occurrence dans la progression, indépendante de la prescription initiale.
// Les cibles suspendues restent dans le même plan, mais aucune projection/retention ne les lit comme actives.
function papProgressionExerciceInclus(r,id,occurrenceId){
  const p=papProgressionPlan(r),s=p&&papProgressionSeance(p,id);
  return !s?.exercicesExclus?.includes(occurrenceId);
}
// Source issue de l'initiale : lecture pure. Une ancienne source calculée
// devenue indisponible ne peut pas redevenir souhaitée sans nouvelle retenue.
function papProgressionSourceDureeInitiale(r,id){
  const s=r.seances.find(x=>x.id===id);
  if(!s||r.etat==='desactive')return {mode:null,motif:'seance_indisponible'};
  const a=papRenfoArbitrageDuree(r,id);
  if(papRenfoDureeRetenue(r,id)!==null)return {mode:'calculee',motif:null};
  if(a.requis)return {mode:null,motif:'arbitrage_duree'};
  if(papRenfoDureeSouhaiteeArbitreeRetenue(r,id,a))return {mode:'souhaitee',motif:null};
  if(a.complete&&(a.ecart||a.saisie===null&&(a.exacte||a.choix==='calculee'))||s.sourceDureeInitiale==='calculee'||s.dureeCalculeeRetenue)return {mode:null,motif:'retenue_initiale_requise'};
  return a.saisie===null?{mode:null,motif:'duree_initiale_absente'}:{mode:'souhaitee',motif:null};
}
function papProgressionSourceDuree(r,id){
  const source=papProgressionSourceDureeInitiale(r,id),p=papProgressionPlan(r),s=p&&papProgressionSeance(p,id);
  if(source.mode&&s?.modeDuree&&s.modeDuree!==source.mode)return {mode:null,motif:'ancienne_source_a_reexaminer'};
  return source;
}
function papProgressionModeDuree(r,id){return papProgressionSourceDuree(r,id).mode;}
// Synchronisation seulement après retenue initiale explicite. Pas de plan vide.
// Une cible ou retouche suspendue pour changement de source n'est jamais
// réactivée par une simple modification de source ou réinclusion d'exercice.
function papProgressionSynchroniserDureeRetenue(r,id){
  const p=papProgressionPlan(r),s=p&&papProgressionSeance(p,id),mode=papProgressionSourceDureeInitiale(r,id).mode;
  if(!s||!mode)return false;
  const old=s.modeDuree??s.calendrier?.contexte?.modeDuree??null;
  let changed=!!old&&old!==mode;
  if(s.cibles.some(c=>!papProgressionModeAutorise(mode,c.reference.parametre)))changed=true;
  if(s.calendrier?.retouches.some(t=>!papProgressionModeAutorise(mode,t.reference.parametre)))changed=true;
  if(changed){
    for(const c of [...s.cibles,...(s.ciblesSuspendues??[])])if(!papProgressionModeAutorise(mode,c.reference.parametre)||s.ciblesSuspendues?.includes(c)&&!papProgressionModeAutorise(old,c.reference.parametre))c.sourceDureeSuspendue=true;
    for(const t of s.calendrier?.retouches??[])if(!papProgressionModeAutorise(mode,t.reference.parametre)||!papProgressionModeAutorise(old,t.reference.parametre))t.sourceDureeSuspendue=true;
    papProgressionInvalider(s);
  }
  s.modeDuree=mode;
  papProgressionRepartirCibles(s,mode);
  if(changed)s.sources=papProgressionCapture(r,s);
  return changed;
}
const PAP_PROGRESSION_TEMPS=new Set(['organisation.restRounds','organisation.restCycles','organisation.restEx','organisation.restSeries','organisation.warmup','organisation.cooldown','exercice.baseDuration','exercice.hold','exercice.rightHold','exercice.leftHold','exercice.timedDuration','exercice.repDuration','exercice.restReps','exercice.rest','exercice.restAfter','commun.baseDuration','commun.hold','commun.timedDuration','commun.rest','commun.restReps']);
function papProgressionModeAutorise(mode,parametre){return mode==='souhaitee'?!PAP_PROGRESSION_TEMPS.has(parametre):mode==='calculee'?parametre!=='seance.duree':true;}
function papProgressionParametreAutorise(r,ref){
  const p=papProgressionPlan(r),s=p&&papProgressionSeance(p,ref.seanceId);
  return papProgressionModeAutorise(papProgressionModeDuree(r,ref.seanceId)??s?.modeDuree,ref.parametre);
}
function papProgressionRepartirCibles(s,mode=s.modeDuree){
  const all=[...s.cibles,...(s.ciblesSuspendues??[])];s.cibles=[];s.ciblesSuspendues=[];
  for(const c of all)(c.exerciceRetire||c.sourceDureeSuspendue||s.exercicesExclus?.includes(c.reference.occurrenceId)||!papProgressionModeAutorise(mode,c.reference.parametre)?s.ciblesSuspendues:s.cibles).push(c);
  if(!s.ciblesSuspendues.length)delete s.ciblesSuspendues;
}
function papProgressionModifierModeDuree(r,id,mode){
  // Ancien point d'entrée : ne peut plus imposer une deuxième source.
  if(mode===papProgressionModeDuree(r,id))return false;
  throw Error('Source de durée définie en Détaillée : retenir la séance initiale.');
}
function papProgressionModifierInclusion(r,id,occurrenceId,inclure){
  if(typeof inclure!=='boolean'||r.etat==='desactive'||!r.seances.find(s=>s.id===id)?.exercices.some(e=>e.occurrenceId===occurrenceId))throw Error('Exercice indisponible');
  if(papProgressionExerciceInclus(r,id,occurrenceId)===inclure)return false;
  const p=papProgressionCopie(r),s=papProgressionSeance(p,id,true);
  if(inclure)s.exercicesExclus=(s.exercicesExclus??[]).filter(x=>x!==occurrenceId);
  else s.exercicesExclus=[...(s.exercicesExclus??[]),occurrenceId];
  if(!s.exercicesExclus.length)delete s.exercicesExclus;
  papProgressionRepartirCibles(s,papProgressionModeDuree(r,id)??s.modeDuree);
  papProgressionInvalider(s);s.sources=papProgressionCapture(r,s);
  r.progression=p;return true;
}
// Consignes propres au plan, jamais copiées dans les consignes initiales.
// Une note seule est un brouillon : la retenue d'objectifs nécessite une cible.
function papProgressionConsignes(r,id){
  const p=papProgressionPlan(r),s=p&&papProgressionSeance(p,id);
  return s?.consignes??'';
}
function papProgressionModifierConsignes(r,id,texte){
  if(typeof texte!=='string')throw new Error('Consignes invalides');
  const p=papProgressionCopie(r),existant=papProgressionSeance(p,id);
  const valeur=texte.trim();
  if((existant?.consignes??'')===valeur)return false;
  if(valeur&&(r.etat==='desactive'||!r.seances.some(s=>s.id===id)))throw new Error('Séance indisponible');
  const s=existant||papProgressionSeance(p,id,true);
  // Une modification textuelle révoque la retenue mais ne rend pas les paliers
  // caducs : aucune raison de recalculer ou effacer leurs retouches.
  if(s.maintienRenfo)delete s.maintienRenfo;
  if(s.retenueObjectifs||s.retenueCalendrier){s.aReexaminer=true;s.retenueObjectifs=null;s.retenueCalendrier=null;}
  if(valeur)s.consignes=valeur;else delete s.consignes;
  if(!s.cibles.length&&!s.calendrier&&!s.consignes&&!s.exercicesExclus?.length&&!s.ciblesSuspendues?.length&&!s.horizonRenfo&&!s.maintienRenfo)p.seances=p.seances.filter(x=>x!==s);
  r.progression=p;return true;
}
function papProgressionCalendrierCaduc(s) {
  if(s.calendrier) s.calendrier.aReexaminer=true;
  s.retenueCalendrier=null;
}
function papProgressionInvalider(s) { delete s.maintienRenfo; s.aReexaminer=true; s.retenueObjectifs=null; papProgressionCalendrierCaduc(s); }
function papProgressionHorizon(r,horizon,estCanonique=papRenfoEstCanonique) {
  if (!horizon || !Number.isSafeInteger(horizon.valeur) || horizon.valeur<1 || !['semaines','mois'].includes(horizon.unite)) throw new Error('Horizon invalide');
  const p=papProgressionCopie(r,estCanonique), h={valeur:horizon.valeur,unite:horizon.unite};
  if (JSON.stringify(p.horizon)===JSON.stringify(h)) return false;
  if (p.horizon!==null) for (const s of p.seances) papProgressionInvalider(s);
  p.horizon=h; r.progression=p; return true;
}
// Effacement volontaire de la durée seule : mêmes invalidations qu'un changement.
function papProgressionEffacerHorizon(r,estCanonique=papRenfoEstCanonique) {
  const p=papProgressionCopie(r,estCanonique);
  if(p.horizon===null)return false;
  for(const s of p.seances)papProgressionInvalider(s);
  p.horizon=null;r.progression=p;return true;
}
// R4b : échéance locale Renfo. Les anciens plans globaux restent lisibles.
// La longueur du calendrier d'une séance est locale ; le calendrier commun lit
// la dernière semaine locale après échéance, sans dupliquer les cellules.
function papRenfoProgressionHorizonSeance(r,id){return papProgressionHorizonLocal(r,id,papRenfoEstCanonique);}
function papProgressionHorizonLocal(r,id,estCanonique){
  const p=papProgressionPlan(r,estCanonique),q=p&&papProgressionSeance(p,id);
  return p?.horizonsParSeanceRenfo?q?.horizonRenfo??null:p?.horizon??null;
}
function papRenfoProgressionSemainesSeance(r,id){return papProgressionSemaines(papRenfoProgressionHorizonSeance(r,id));}
function papRenfoProgressionActualiserHorizonCommun(r,p=r.progression){
  if(!p?.horizonsParSeanceRenfo)return false;
  const max=Math.max(0,...p.seances.filter(q=>r.seances.some(s=>s.id===q.seanceId)).map(q=>{const h=papProgressionSemaines(q.horizonRenfo);return h.ok?h.semaines:0;}));
  const h=max?{valeur:max,unite:'semaines'}:null;
  if(JSON.stringify(h)===JSON.stringify(p.horizon))return false;
  for(const q of p.seances)if(q.maintienRenfo&&!q.horizonRenfo)delete q.maintienRenfo;
  p.horizon=h;return true;
}
function papRenfoProgressionHorizonsManquants(r){
  const p=papProgressionPlan(r);
  return p?.horizonsParSeanceRenfo?p.seances.filter(q=>q.cibles.length&&r.seances.some(s=>s.id===q.seanceId)&&!papRenfoProgressionMaintien(r,q.seanceId)&&!papRenfoProgressionSemainesSeance(r,q.seanceId).ok).map(q=>q.seanceId):[];
}
function papRenfoProgressionEnregistrerHorizonSeance(r,id,h){
  return papProgressionEnregistrerHorizonLocal(r,id,h,{estCanonique:papRenfoEstCanonique,exclue:r.etat==='desactive',lireSource:papRenfoProgressionLireSource,spec:c=>({...PAP_RENFO_PROGRESSION_REGISTRE[c.reference.parametre],choix:papRenfoProgressionChoix(c.reference.parametre,r,c.reference)})});
}
// Même horizon local et même transaction pour les composantes utilisant le plan par séance.
function papProgressionEnregistrerHorizonLocal(r,id,h,{estCanonique,exclue,lireSource,spec}){
  if(exclue||!r.seances.some(s=>s.id===id))throw Error('Séance indisponible.');
  const fin=h===null?null:papProgressionSemaines(h);
  if(fin&&!fin.ok)throw Error('Durée de progression invalide ou hors limite technique.');
  const p=papProgressionCopie(r,estCanonique),ancien=papProgressionHorizonLocal(r,id,estCanonique),avant=papProgressionSemaines(ancien);
  if(p.horizonsParSeanceRenfo&&JSON.stringify(ancien)===JSON.stringify(h))return false;
  // Figement de l'horizon hérité, sur copie, sans modifier les autres signatures.
  if(!p.horizonsParSeanceRenfo&&p.horizon){for(const s of r.seances)papProgressionSeance(p,s.id,true).horizonRenfo=structuredClone(p.horizon);}
  p.horizonsParSeanceRenfo=true;
  const q=papProgressionSeance(p,id,true);
  if(fin){
    for(const c of q.cibles){
      if(c.fenetre&&avant.ok&&c.fenetre.fin===avant.semaines)c.fenetre.fin=fin.semaines;
      if(c.fenetre&&(c.fenetre.debut>c.fenetre.fin||c.fenetre.fin>fin.semaines)||c.semaineChangement>fin.semaines)throw Error('Une cible débute ou se termine après cette échéance : modifier sa date d’abord.');
      const src=lireSource(r,c.reference);
      if(src.etat==='renseigne'&&!papProgressionCalculLigne({semaines:fin.semaines,depart:src.valeur,choix:c,spec:spec(c)}).ok)throw Error('Une cible est incompatible avec cette échéance.');
    }
    q.horizonRenfo={valeur:h.valeur,unite:h.unite};
  }else delete q.horizonRenfo;
  if(JSON.stringify(ancien)!==JSON.stringify(h)){
    if(q.cibles.length||q.calendrier||q.retenueObjectifs||q.retenueCalendrier||q.maintienRenfo)papProgressionInvalider(q);
    for(const t of q.calendrier?.retouches??[])if(!fin||t.semaine>fin.semaines)t.suspendueHorizon=true;
  }
  papRenfoProgressionActualiserHorizonCommun(r,p);r.progression=p;return true;
}
// Les cibles numériques respectent les limites techniques du registre, non des doses cliniques.
// R4c : maintien explicite, distinct de l’absence de cible. Lecture pure.
function papRenfoProgressionEvolue(r,id){
  const q=papProgressionPlan(r)?.seances.find(x=>x.seanceId===id);
  return !!q?.cibles.some(c=>{const src=papRenfoProgressionLireSource(r,c.reference);return src.etat!=='renseigne'||c.methode!=='cible'||c.cible!==src.valeur;});
}
function papRenfoProgressionSignatureMaintien(r,id,q){
  const s=r.seances.find(x=>x.id===id);
  return JSON.stringify([s,papRenfoProgressionHorizonSeance(r,id)??papProgressionPlan(r)?.horizon,q.cibles,q.exercicesExclus??[],q.consignes??'',papProgressionSourceDuree(r,id).mode]);
}
function papRenfoProgressionMaintien(r,id){
  const q=papProgressionPlan(r)?.seances.find(x=>x.seanceId===id),s=r.seances.find(x=>x.id===id);
  return !!q?.maintienRenfo&&r.etat!=='desactive'&&!!s&&!papRenfoProgressionEvolue(r,id)&&papRenfoVerifierSeance(r,id).manquants.length===0&&!!papProgressionModeDuree(r,id)&&papRenfoSeancePrescriptible(r,s)&&q.maintienRenfo===papRenfoProgressionSignatureMaintien(r,id,q);
}
function papRenfoProgressionRetenirMaintien(r,id){
  if(r.etat==='desactive'||!r.seances.some(s=>s.id===id)||!papProgressionSemaines(papProgressionPlan(r)?.horizon).ok||papRenfoCalendrierInitiales(r).length||papRenfoProgressionEvolue(r,id))throw Error('Séance initiale, durée du plan ou objectifs à vérifier.');
  if(papRenfoProgressionMaintien(r,id))return false;
  const p=papProgressionCopie(r),q=papProgressionSeance(p,id,true);
  papProgressionInvalider(q);q.aReexaminer=false;
  // Retouches historiques conservées, jamais appliquées au maintien ni réactivées par une nouvelle cible.
  for(const t of q.calendrier?.retouches??[])t.suspendueMaintien=true;
  q.maintienRenfo=papRenfoProgressionSignatureMaintien(r,id,q);r.progression=p;return true;
}
function papProgressionValeurCible(parametre,v,r,reference) {
  const p=PAP_RENFO_PROGRESSION_REGISTRE[parametre];
  if (p.type==='choix') {
    if (!papRenfoProgressionChoix(parametre,r,reference).includes(v)) throw new Error('Choix invalide');
  } else if (p.type==='texte') {
    if(typeof v!=='string'||!v.trim()) throw new Error('Texte de cible invalide');
  } else if (typeof v!=='number'||!Number.isFinite(v)||v<p.min||(p.max!==null&&v>p.max)||Math.abs(v)>Number.MAX_SAFE_INTEGER||(p.type==='entier'&&!Number.isSafeInteger(v))) throw new Error('Cible numérique invalide');
  return v;
}
function papProgressionNormaliserCible(r,reference,choix) {
  const ref=papRenfoProgressionReference(reference), p=PAP_RENFO_PROGRESSION_REGISTRE[ref.parametre];
  const source=papRenfoProgressionLireSource(r,ref);
  if (r.etat==='desactive'||!papProgressionParametreAutorise(r,ref)||p.portee==='commun'||(ref.occurrenceId&&!papProgressionExerciceInclus(r,ref.seanceId,ref.occurrenceId))||!['renseigne','non_renseigne'].includes(source.etat)) throw new Error('Source indisponible pour une cible individuelle');
  if (!choix || !p.methodes.includes(choix.methode)) throw new Error('Méthode invalide');
  const cles=['methode','cible','increment','palier','fenetre','semaineChangement','limiteCible'];
  if (Object.keys(choix).some(k=>!cles.includes(k))) throw new Error('Propriété de cible inconnue (aucun départ éditable)');
  const c={reference:ref,methode:choix.methode};
  if (choix.methode==='cible') {
    if (Object.hasOwn(choix,'increment')||Object.hasOwn(choix,'palier')) throw new Error('Incrément hors méthode');
    c.cible=papProgressionValeurCible(ref.parametre,choix.cible,r,ref);
  } else {
    if (typeof choix.increment!=='number'||!Number.isFinite(choix.increment)||Math.abs(choix.increment)>Number.MAX_SAFE_INTEGER||(p.type==='entier'&&!Number.isSafeInteger(choix.increment))||!Number.isSafeInteger(choix.palier)||choix.palier<1) throw new Error('Incrément ou palier invalide');
    c.increment=choix.increment; c.palier=choix.palier;
    if (Object.hasOwn(choix,'cible')) c.cible=papProgressionValeurCible(ref.parametre,choix.cible,r,ref);
  }
  if(Object.hasOwn(choix,'limiteCible')){
    if(choix.methode!=='increment'||choix.limiteCible!==true||!Object.hasOwn(c,'cible'))throw new Error('Limite de cible invalide');
    c.limiteCible=true;
  }
  if (choix.fenetre!=null) {
    const {debut,fin}=choix.fenetre;
    if (!Number.isSafeInteger(debut)||!Number.isSafeInteger(fin)||debut<2||fin<debut) throw new Error('Fenêtre invalide');
    c.fenetre={debut,fin}; // Compatibilité avec l'horizon en 7.3, sans correction implicite.
  }
  if(Object.hasOwn(choix,'semaineChangement')){
    if(!['choix','texte'].includes(p.type)||!Number.isSafeInteger(choix.semaineChangement)||choix.semaineChangement<2||c.fenetre)throw new Error('Semaine de changement invalide');
    c.semaineChangement=choix.semaineChangement;
  }
  return c;
}
function papProgressionCapture(r,s) {
  const refs=s.cibles.map(c=>c.reference).filter(ref=>['renseigne','non_renseigne'].includes(papRenfoProgressionLireSource(r,ref).etat));
  return refs.length&&r.etat!=='desactive'?papRenfoProgressionCapturerSources(r,refs):null;
}
// Transaction collective : valider toutes les demandes avant de publier le plan.
// Le raccourci collectif protège les cibles existantes, n'écrit pas dans les dosages.
function papProgressionModifierCibles(r,demandes,{videsSeulement=false}={}) {
  if (!Array.isArray(demandes)||!demandes.length) throw new Error('Demandes de cibles invalides');
  const p=papProgressionCopie(r), vus=new Set(), touches=new Set();
  for (const d of demandes) {
    const ref=papRenfoProgressionReference(d.reference), cle=papProgressionCle(ref);
    if (vus.has(cle)) throw new Error('Cible dupliquée dans la demande');
    vus.add(cle);
    const s=papProgressionSeance(p,ref.seanceId,true), i=s.cibles.findIndex(c=>papProgressionCle(c.reference)===cle);
    if (i>=0&&videsSeulement) continue;
    const c=papProgressionNormaliserCible(r,ref,d.choix);
    if (i>=0&&JSON.stringify(s.cibles[i])===JSON.stringify(c)) continue;
    if (s.retenueObjectifs||s.maintienRenfo) papProgressionInvalider(s); else papProgressionCalendrierCaduc(s);
    if (i<0) s.cibles.push(c); else s.cibles[i]=c;
    if(s.ciblesSuspendues){s.ciblesSuspendues=s.ciblesSuspendues.filter(x=>papProgressionCle(x.reference)!==cle);if(!s.ciblesSuspendues.length)delete s.ciblesSuspendues;}
    const mode=papProgressionModeDuree(r,ref.seanceId);if(mode&&!s.modeDuree)s.modeDuree=mode;
    touches.add(s);
  }
  if (!touches.size) return false;
  for (const s of touches) {
    if (s.sources&&papRenfoProgressionComparerSources(r,s.sources).aReexaminer) papProgressionInvalider(s);
    s.sources=papProgressionCapture(r,s);
  }
  r.progression=p; return true;
}
// Préparation en lecture seule, sans effacement de l'historique des exercices retirés.
function papRenfoProgressionRetraits(r){
 return (papProgressionPlan(r)?.seances??[]).flatMap(q=>q.cibles.filter(c=>papProgressionExerciceRetire(r,c.reference)));
}
function papRenfoProgressionActualiserApresRetrait(r){
 if(papRenfoCalendrierInitiales(r).length)throw Error('Corriger et retenir les séances initiales avant actualisation.');
 const copie=structuredClone(r),p=papProgressionPlan(copie),ids=new Set(papRenfoProgressionRetraits(copie).map(c=>c.reference.seanceId));
 if(!ids.size)return false;
 for(const id of ids){const q=papProgressionSeance(p,id),retirees=q.cibles.filter(c=>papProgressionExerciceRetire(copie,c.reference));
   for(const c of q.cibles.filter(c=>!retirees.includes(c))){const src=papRenfoProgressionLireSource(copie,c.reference),ancien=q.sources?.parametres.find(x=>papProgressionCle(x.reference)===papProgressionCle(c.reference));
     if(src.etat!=='renseigne'||!ancien||ancien.signature!==src.signature)throw Error('Réexaminer le départ de '+PAP_RENFO_PROGRESSION_REGISTRE[c.reference.parametre].libelle+' avant actualisation.');
   }
   q.cibles=q.cibles.filter(c=>!retirees.includes(c));(q.ciblesSuspendues??=[]).push(...retirees.map(c=>({...c,exerciceRetire:true})));
   for(const t of q.calendrier?.retouches??[])if(papProgressionExerciceRetire(copie,t.reference))t.sourceDureeSuspendue=true;
   papProgressionInvalider(q);q.sources=papProgressionCapture(copie,q);
 }
 for(const id of ids){const q=papProgressionSeance(papProgressionPlan(copie),id);if(!q.cibles.length)continue;
   // Recalcul sans conversion implicite d'un nouvel horizon en mois.
   const h=papRenfoProgressionHorizonSeance(copie,id);
   if(h?.unite==='mois'&&JSON.stringify(q.calendrier?.contexte?.horizon)!==JSON.stringify(h))throw Error('Confirmer la conversion de la durée du plan avant actualisation.');
   papProgressionRetenirObjectifs(copie,id);
   const g=papRenfoProgressionGenererCalendrier(copie,id,null,'conserver');if(!g.ok)throw Error('Calendrier non calculable : vérifier les objectifs et les départs.');
 }
 r.progression=copie.progression;return true;
}
function papProgressionSupprimerCible(r,ref) {
  const p=papProgressionCopie(r), cle=papProgressionCle(ref), s=papProgressionSeance(p,ref.seanceId);
  if (!s||!s.cibles.some(c=>papProgressionCle(c.reference)===cle)) return false;
  if (s.sources&&papRenfoProgressionComparerSources(r,s.sources).aReexaminer) papProgressionInvalider(s);
  if (s.retenueObjectifs||s.maintienRenfo) papProgressionInvalider(s); else papProgressionCalendrierCaduc(s);
  s.cibles=s.cibles.filter(c=>papProgressionCle(c.reference)!==cle);
  if (!s.cibles.length&&!s.calendrier&&!s.consignes&&!s.exercicesExclus?.length&&!s.ciblesSuspendues?.length&&!s.horizonRenfo) p.seances=p.seances.filter(x=>x!==s); else s.sources=papProgressionCapture(r,s);
  r.progression=p; return true;
}
// À appeler depuis les mutations réelles, pas depuis le rendu. L'invalidation
// est persistante dans la consultation : retour à une ancienne valeur != retenue.
function papProgressionObserverSources(r) {
  const p=papProgressionPlan(r); if (!p) return false;
  let change=papRenfoProgressionActualiserHorizonCommun(r,p);
  for (const s of p.seances) {
    const diff=c=>c&&papRenfoProgressionComparerSources(r,c).aReexaminer;
    if(s.maintienRenfo&&!papRenfoProgressionMaintien(r,s.seanceId)){delete s.maintienRenfo;change=true;}
    const source=papProgressionSourceDuree(r,s.seanceId);
    if(s.modeDuree&&source.mode!==s.modeDuree&&(s.retenueObjectifs||s.retenueCalendrier||!s.aReexaminer)){papProgressionInvalider(s);change=true;}
    if (r.etat==='desactive'||!r.seances.some(x=>x.id===s.seanceId)||diff(s.sources)) {
      if (!s.aReexaminer||s.retenueObjectifs||s.retenueCalendrier) { papProgressionInvalider(s); change=true; }
    }
    if(s.calendrier&&!s.calendrier.aReexaminer&&diff(s.calendrier.sources)) {papProgressionCalendrierCaduc(s);change=true;}
    if(s.calendrier&&!s.calendrier.bilanAReexaminer&&r.seances.some(x=>x.id===s.seanceId)&&s.calendrier.dureeInitiale!==papProgressionSignatureDuree(r,s.seanceId)) {s.calendrier.bilanAReexaminer=true;if(s.retenueCalendrier){s.retenueCalendrier=null;s.aReexaminer=true;}change=true;}

  }
  return change;
}
// Lecture seule, aucune revalidation automatique ; état documentaire séparé.
function papProgressionEtatSeance(r,id) {
  const p=papProgressionPlan(r), s=p&&papProgressionSeance(p,id), initiale=r.seances.find(x=>x.id===id);
  if (!s) return null;
  const cibles=s.cibles.map(c=>({ ...structuredClone(c), source:papRenfoProgressionLireSource(r,c.reference)}));
  const aReexaminer=s.aReexaminer||!!(s.modeDuree&&s.modeDuree!==papProgressionModeDuree(r,id))||r.etat==='desactive'||!initiale||!!(s.sources&&papRenfoProgressionComparerSources(r,s.sources).aReexaminer);
  return {consignes:s.consignes??'',statut:aReexaminer?'a_reexaminer':s.retenueObjectifs?'retenu':'en_preparation',cibles,
    calendrier:papProgressionLireCalendrier(r,id),
    retenueObjectifs:structuredClone(s.retenueObjectifs),
    initialePrescriptible:!!initiale&&papRenfoSeancePrescriptible(r,initiale)};
}
// Retenue volontaire des objectifs, sans publication de calendrier.
function papProgressionRetenirObjectifs(r,id,references=null) {
  const p=papProgressionCopie(r), s=papProgressionSeance(p,id);
  const horizon=papRenfoProgressionHorizonSeance(r,id);
  if (!s||!horizon||!s.cibles.length||r.etat==='desactive'||papRenfoProgressionMaintien(r,id)) throw new Error('Objectifs non disponibles');
  const selection=references===null?s.cibles:papProgressionSelection(s,references);
  for (const c of selection) {
    const {reference,...choix}=c; papProgressionNormaliserCible(r,reference,choix);
    const v=papProgressionVerifierObjectif(r,horizon,c);if(!v.ok)throw new Error(v.code);
  }
  if(!papRenfoProgressionVariantesCompatibles(r,id,selection.map(c=>({reference:c.reference,valeur:c.cible}))))throw new Error('Collision de variantes');
  s.sources=papProgressionCapture(r,s); s.aReexaminer=false;
  s.retenueObjectifs={sources:papRenfoProgressionCapturerSources(r,selection.map(c=>c.reference)),references:selection.map(c=>c.reference)};
  s.retenueCalendrier=null;
  r.progression=p; return true;
}
function papProgressionEffacer(r) {
  if (!papProgressionPlan(r)) return false;
  delete r.progression; return true;
}
function papProgressionTravailPresent(r) { const p=papProgressionPlan(r); return !!p&&(p.horizon!==null||p.seances.some(s=>s.cibles.length||s.calendrier||s.consignes||s.exercicesExclus?.length||s.ciblesSuspendues?.length)); }

// Calendrier : stockage de référence et surcharges manuelles. Le moteur 7.3
// produira les valeurs ; aucune interpolation, retenue de calendrier ou durée
// projetée n'est décidée dans ce lot. S1 n'est jamais stockée en cellule.
function papProgressionSelection(s,references){
  if(!Array.isArray(references)||!references.length) throw new Error('Sélection de cibles requise');
  const keys=references.map(papProgressionCle);
  if(new Set(keys).size!==keys.length)throw new Error('Sélection dupliquée');
  const selection=keys.map(k=>s.cibles.find(c=>papProgressionCle(c.reference)===k));
  if(selection.some(c=>!c))throw new Error('Cible absente');
  return selection;
}
function papProgressionSignatureDuree(r,id){return JSON.stringify(papRenfoDureePourProjection(r,id));}
// Jeton de contexte technique à transmettre au futur moteur. Aucun départ copié
// comme donnée éditable. Les semaines issues de mois seront validées en 7.3.
function papProgressionContexteCalcul(r,id,references=null){
  const p=papProgressionPlan(r),s=p&&papProgressionSeance(p,id);
  const horizon=papRenfoProgressionHorizonSeance(r,id);
  if(!s||!horizon||r.etat==='desactive')throw new Error('Calcul indisponible');
  const source=papProgressionSourceDuree(r,id);
  if(!source.mode&&source.motif!=='duree_initiale_absente')throw Error('Source de durée à préciser en Détaillée.');
  const selection=references===null?s.cibles:papProgressionSelection(s,references);
  if(!selection.length)throw new Error('Aucune cible');
  for(const c of selection){
    if(!papProgressionParametreAutorise(r,c.reference))throw Error('Source de durée incompatible');
    const source=papRenfoProgressionLireSource(r,c.reference);
    if(source.etat!=='renseigne')throw new Error('Départ indisponible');
  }
  const mode=papProgressionModeDuree(r,id);
  return {horizon:structuredClone(horizon),...(mode?{modeDuree:mode}:{}),cibles:structuredClone(selection),sources:papRenfoProgressionCapturerSources(r,selection.map(c=>c.reference))};
}
// Publication transactionnelle de valeurs déjà calculées, après contrôle
// structurel. Ne prouve pas leur exactitude arithmétique (contrat 7.3).
function papProgressionPublierCalendrier(r,id,contexte,semaines,lignes,mode){
  if(mode==='annuler')return false;
  const p=papProgressionCopie(r),s=papProgressionSeance(p,id);
  if(!s||papRenfoProgressionMaintien(r,id)||!contexte||!Array.isArray(contexte.cibles)||!contexte.cibles.length)throw new Error('Contexte invalide');
  const courant=papProgressionContexteCalcul(r,id,contexte.cibles.map(c=>c.reference));
  if(JSON.stringify(courant)!==JSON.stringify(contexte))throw new Error('Contexte de calcul caduc');
  if(!Number.isSafeInteger(semaines)||semaines<1||(courant.horizon.unite==='semaines'&&semaines!==courant.horizon.valeur))throw new Error('Nombre de semaines invalide');
  if(!Array.isArray(lignes)||lignes.length!==courant.cibles.length)throw new Error('Lignes incomplètes');
  const vues=new Set(),base=lignes.map(l=>{
    const reference=papRenfoProgressionReference(l.reference),cle=papProgressionCle(reference);
    if(vues.has(cle)||!courant.cibles.some(c=>papProgressionCle(c.reference)===cle)||!Array.isArray(l.valeurs)||l.valeurs.length!==semaines-1)throw new Error('Ligne invalide');
    vues.add(cle);
    // Array.from vérifie aussi les trous de tableau ; index 0 = S2.
    return {reference,valeurs:Array.from(l.valeurs,v=>papProgressionValeurCible(reference.parametre,v,r,reference))};
  });
  if(base.some(l=>l.reference.parametre==='exercice.variante'))for(let w=2;w<=semaines;w++)if(!papRenfoProgressionVariantesCompatibles(r,id,base.map(l=>({reference:l.reference,valeur:l.valeurs[w-2]}))))throw new Error('Collision de variantes');
  const anciennes=s.calendrier?.retouches||[];
  if(anciennes.length&&!['conserver','remplacer'].includes(mode))throw new Error('Choix de conservation des retouches requis');
  if(mode!==undefined&&!['conserver','remplacer'].includes(mode))throw new Error('Mode de recalcul invalide');
  if(s.retenueCalendrier)papProgressionInvalider(s);
  s.calendrier={semaines,base,retouches:structuredClone(mode==='conserver'?anciennes:anciennes.filter(t=>t.suspendueMaintien||t.sourceDureeSuspendue||t.suspendueHorizon||s.exercicesExclus?.includes(t.reference.occurrenceId)||!papProgressionModeAutorise(papProgressionModeDuree(r,id),t.reference.parametre))),sources:courant.sources,
    contexte:courant,aReexaminer:false,dureeInitiale:papProgressionSignatureDuree(r,id),bilanAReexaminer:false};
  s.retenueCalendrier=null;
  r.progression=p;return true;
}
function papProgressionRetoucheCompatible(cal,t,r=null,id=null){
  if(t.suspendueMaintien||t.sourceDureeSuspendue||t.suspendueHorizon||t.semaine<2||t.semaine>cal.semaines)return false;
  const base=cal.base.some(l=>papProgressionCle(l.reference)===papProgressionCle(t.reference));
  if(r&&(!papProgressionModeDuree(r,id)||!papProgressionParametreAutorise(r,t.reference)||(t.reference.occurrenceId&&!papProgressionExerciceInclus(r,id,t.reference.occurrenceId))))return false;
  if(!t.ponctuelle)return base;
  if(!r)return base;
  const src=papRenfoProgressionLireSource(r,t.reference);
  return t.reference.seanceId===id&&['renseigne','non_renseigne'].includes(src.etat)&&src.signature===t.signatureSource;
}
function papProgressionRetouchePonctuellePossible(r,id,ref,w,lecture=null){
  const p=papProgressionPlan(r),s=p&&papProgressionSeance(p,id),cal=lecture||s?.calendrier,src=papRenfoProgressionLireSource(r,ref);
  return !!cal&&!papRenfoProgressionMaintien(r,id)&&r.etat!=='desactive'&&ref.seanceId===id&&Number.isSafeInteger(w)&&w>=2&&w<=cal.semaines&&w<=(papRenfoProgressionSemainesSeance(r,id).semaines??0)&&!cal.aReexaminer&&(lecture||!papRenfoProgressionComparerSources(r,cal.sources).aReexaminer)&&papProgressionParametreAutorise(r,ref)&&(!ref.occurrenceId||papProgressionExerciceInclus(r,id,ref.occurrenceId))&&PAP_RENFO_PROGRESSION_REGISTRE[ref.parametre].portee!=='commun'&&['renseigne','non_renseigne'].includes(src.etat)&&!s.cibles.some(c=>papProgressionCle(c.reference)===papProgressionCle(ref));
}
function papProgressionLireCalendrier(r,id){
  const p=papProgressionPlan(r),s=p&&papProgressionSeance(p,id),cal=s?.calendrier;
  if(!cal)return null;
  const c=structuredClone(cal);
  c.aReexaminer=c.aReexaminer||!!(p.horizonsParSeanceRenfo&&JSON.stringify(c.contexte.horizon)!==JSON.stringify(papRenfoProgressionHorizonSeance(r,id)))||r.etat==='desactive'||(c.contexte.modeDuree??null)!==papProgressionModeDuree(r,id)||papRenfoProgressionComparerSources(r,c.sources).aReexaminer;
  c.bilanAReexaminer=c.bilanAReexaminer||!r.seances.some(x=>x.id===id)||c.dureeInitiale!==papProgressionSignatureDuree(r,id);
  c.lignes=c.base.map(l=>({reference:l.reference,depart:papRenfoProgressionLireSource(r,l.reference),valeurs:l.valeurs.map((v,i)=>{
    const t=c.retouches.find(t=>t.semaine===i+2&&papProgressionCle(t.reference)===papProgressionCle(l.reference)&&papProgressionRetoucheCompatible(c,t,r,id));
    return {semaine:i+2,valeur:t?t.valeur:v,personnalisee:!!t};
  })}));
  c.retouchesHorsCalendrier=c.retouches.filter(t=>!papProgressionRetoucheCompatible(c,t,r,id));
  c.retouchesSansCibleDisponible=c.retouches.filter(t=>(!t.ponctuelle&&!s.cibles.some(x=>papProgressionCle(x.reference)===papProgressionCle(t.reference)))||!['renseigne','non_renseigne'].includes(papRenfoProgressionLireSource(r,t.reference).etat));
  // Une retouche hors fenêtre peut être volontaire ; signaler sans l'effacer.
  c.retouchesHorsFenetre=c.retouches.filter(t=>{
    const cible=s.cibles.find(x=>papProgressionCle(x.reference)===papProgressionCle(t.reference));
    return !!cible?.fenetre&&(t.semaine<cible.fenetre.debut||t.semaine>cible.fenetre.fin);
  });
  return c;
}
function papProgressionModifierRetouche(r,id,reference,semaine,valeur){
  const p=papProgressionCopie(r),s=papProgressionSeance(p,id),cal=s?.calendrier;
  const ref=papRenfoProgressionReference(reference),cle=papProgressionCle(ref);
  const targeted=!!cal?.base.some(l=>papProgressionCle(l.reference)===cle)&&!!s?.cibles.some(c=>papProgressionCle(c.reference)===cle);
  const ponctuelle=!targeted&&papProgressionRetouchePonctuellePossible(r,id,ref,semaine);
  if(!cal||papRenfoProgressionMaintien(r,id)||!papProgressionModeDuree(r,id)||r.etat==='desactive'||ref.seanceId!==id||!Number.isSafeInteger(semaine)||semaine<2||semaine>cal.semaines||semaine>(papRenfoProgressionSemainesSeance(r,id).semaines??0)||!papProgressionParametreAutorise(r,ref)||(ref.occurrenceId&&!papProgressionExerciceInclus(r,id,ref.occurrenceId))||(!targeted&&!ponctuelle)||!['renseigne','non_renseigne'].includes(papRenfoProgressionLireSource(r,ref).etat))throw new Error('Cellule non modifiable');
  papProgressionValeurCible(ref.parametre,valeur,r,ref);
  const i=cal.retouches.findIndex(t=>t.semaine===semaine&&papProgressionCle(t.reference)===cle);
  if(i>=0&&cal.retouches[i].valeur===valeur&&!cal.retouches[i].sourceDureeSuspendue&&!cal.retouches[i].suspendueHorizon&&!cal.retouches[i].suspendueMaintien)return false;
  const t={reference:ref,semaine,valeur,...(ponctuelle?{ponctuelle:true,signatureSource:papRenfoProgressionLireSource(r,ref).signature}:{})};
  if(i<0)cal.retouches.push(t);else cal.retouches[i]=t;
  if(ref.parametre==='exercice.variante'&&!papRenfoProgressionVariantesCompatibles(r,id,papProgressionVariantesSemaine(cal,semaine,r,id)))throw new Error('Collision de variantes');
  if(s.retenueCalendrier){s.retenueCalendrier=null;s.aReexaminer=true;}
  r.progression=p;return true;
}
function papProgressionSupprimerRetouche(r,id,reference,semaine){
  const p=papProgressionCopie(r),s=papProgressionSeance(p,id),cal=s?.calendrier,cle=papProgressionCle(reference);
  if(!cal)return false;
  const reste=cal.retouches.filter(t=>!(t.semaine===semaine&&papProgressionCle(t.reference)===cle));
  if(reste.length===cal.retouches.length)return false;
  cal.retouches=reste;if(s.retenueCalendrier){s.retenueCalendrier=null;s.aReexaminer=true;}
  r.progression=p;return true;
}
// Suppression explicite du calendrier, indépendamment des cibles.
function papProgressionEffacerCalendrier(r,id){
  const p=papProgressionCopie(r),s=papProgressionSeance(p,id);
  if(!s?.calendrier)return false;
  if(s.retenueCalendrier)s.aReexaminer=true;
  delete s.calendrier;s.retenueCalendrier=null;
  if(!s.cibles.length&&!s.consignes&&!s.exercicesExclus?.length&&!s.ciblesSuspendues?.length&&!s.horizonRenfo&&!s.maintienRenfo)p.seances=p.seances.filter(x=>x!==s);
  r.progression=p;return true;
}

// V3a : contrôle combiné des identifiants effectifs d'une séance, sans
// fusionner des occurrences ni proposer une alternative automatiquement.
function papRenfoProgressionVariantesCompatibles(r,id,valeurs){
  const changements=valeurs.filter(v=>v.reference.parametre==='exercice.variante');
  if(!changements.length)return true;
  const s=r.seances.find(s=>s.id===id);if(!s)return false;
  const map=new Map();
  for(const {reference,valeur} of changements){
    if(reference.seanceId!==id||map.has(reference.occurrenceId)||!papRenfoProgressionChoix(reference.parametre,r,reference).includes(valeur))return false;
    map.set(reference.occurrenceId,valeur);
  }
  const ids=s.exercices.map(e=>map.get(e.occurrenceId)??e.id);
  return changements.every(v=>ids.filter(id=>id===v.valeur).length===1);
}
function papProgressionVariantesSemaine(cal,w,r=null,id=null){
  const vals=cal.base.filter(l=>l.reference.parametre==='exercice.variante').map(l=>({reference:l.reference,valeur:cal.retouches.find(t=>t.semaine===w&&papProgressionCle(t.reference)===papProgressionCle(l.reference)&&(!r||papProgressionRetoucheCompatible(cal,t,r,id)))?.valeur??l.valeurs[w-2]}));
  if(r)for(const t of cal.retouches.filter(t=>t.ponctuelle&&t.semaine===w&&t.reference.parametre==='exercice.variante'&&papProgressionRetoucheCompatible(cal,t,r,id)))if(!vals.some(v=>papProgressionCle(v.reference)===papProgressionCle(t.reference)))vals.push({reference:t.reference,valeur:t.valeur});
  return vals;
}

// 7.10b-3a — Progressif Endurance : cibles du Continu, aucune projection documentaire.
// Même enveloppe plan/horizon/retentions ; référence par identité de séance.
const PAP_ENDURANCE_PROGRESSION_PAS='endurance-pas';
function papEnduranceEstCanonique(e){return e?.versionSchema===1&&Array.isArray(e.seances)&&e.seances.length>0&&e.seances.every(s=>Array.isArray(s.blocs));}
function papEnduranceProgressionPlan(e){return papProgressionPlan(e,papEnduranceEstCanonique);}
// 3b : références stables, séparées des paramètres globaux. Les temps locaux sont en secondes.
function papEnduranceProgressionReference(ref){return {seanceId:ref.seanceId,parametre:ref.parametre,...(ref.blocId?{blocId:ref.blocId}:{}),...(ref.avant&&ref.apres?{avant:ref.avant,apres:ref.apres}:{})};}
function papEnduranceProgressionCle(ref){return JSON.stringify(papEnduranceProgressionReference(ref));}
function papEnduranceProgressionSource(e,ref){
  const s=papEnduranceSeance(e,ref.seanceId),k=ref.parametre,absent={etat:'indisponible'};
  const pas=ref.seanceId===PAP_ENDURANCE_PROGRESSION_PAS&&k==='objectifPas'&&!ref.blocId&&!ref.avant&&!ref.apres;
  const distribution=!!s&&papEnduranceRepartitionActive(s),detail=!!s&&papEnduranceDetailPresent(s);
  const choix={type:'choix',choix:Object.keys(PAP_ENDURANCE_INTENSITES)},temps=zero=>({type:'entier',min:zero?0:1,max:18059,unite:'secondes'});
  const specs={frequence:{type:'entier',min:1,max:distribution?7:9},duree:{type:'decimal',min:0,max:300},intensite:choix,echauffement:{type:'entier',min:0,max:300},rac:{type:'entier',min:0,max:300},foisJour:{type:'entier',min:1,max:99},objectifPas:{type:'entier',min:1,max:50000}};
  if(e.exclu||!pas&&(!s||e.seances[0].suspendue))return absent;
  let spec,brut,contexte=[];
  if(pas){spec=specs.objectifPas;brut=e.objectifPas;}
  else if(ref.avant||ref.apres){
    if(ref.blocId||k!=='transition'||!detail)return absent;
    const relation=papEnduranceTransitionsActives(s).find(x=>x.avant===ref.avant&&x.apres===ref.apres);if(!relation)return absent;
    spec=temps(true);brut=relation.temps;contexte=[ref.avant,ref.apres];
  }else if(ref.blocId){
    if(!detail)return absent;
    const b=papEnduranceBlocsActifs(s).find(b=>b.id===ref.blocId);if(!b||b.format==='')return absent;
    const f=b.format==='fractionne',repos=papEnduranceReposSaisissables(b);
    const local={intensiteBloc:choix,...(f?{series:{type:'entier',min:1,max:99},repetitions:{type:'entier',min:1,max:999},effort:temps(false),...(b.organisation==='circuit'?{tours:{type:'entier',min:1,max:99}}:{}),...(repos.efforts?{recuperation:temps(true),intensiteRecup:choix}:{}),...(repos.series?{reposSeries:temps(true)}:{}),...(repos.tours?{reposTours:temps(true)}:{})}:{continu:temps(false)})};
    spec=local[k];brut=b[k];contexte=[b.id,b.format,b.organisation];
  }else{
    if(k==='objectifPas'||k==='foisJour'&&!distribution||k==='duree'&&detail)return absent;
    spec=specs[k];brut=s[k];
  }
  if(!spec)return absent;
  let valeur=null;
  if(spec.type==='choix'){if(spec.choix.includes(brut))valeur=brut;}
  else if(spec.unite==='secondes')valeur=papEnduranceTempsPaire(brut,spec.min===0);
  else if(k==='duree')valeur=papEnduranceNombre(brut,300);
  else valeur=papEnduranceEntier(brut,spec.max,spec.min===0);
  return {etat:valeur===null?'non_renseigne':'renseigne',valeur,spec,signature:JSON.stringify(pas?[k,brut]:[k,brut,distribution,papEnduranceModeEffort(s),s.id,...contexte])};
}
function papEnduranceProgressionCible(e,ref){return papEnduranceProgressionPlan(e)?.seances.find(s=>s.seanceId===ref.seanceId)?.cibles.find(c=>papEnduranceProgressionCle(c.reference)===papEnduranceProgressionCle(ref));}
function papEnduranceCalendrierCaduc(e){const c=e.progression?.calendrierEndurance;if(c){c.caduc=true;c.retenue=null;}}
function papEnduranceProgressionHorizon(e,h){if(e.exclu)throw Error('Endurance exclue');const semaines=papProgressionSemaines(h);if(semaines.ok&&papEnduranceProgressionPlan(e)?.seances.some(q=>papEnduranceSeance(e,q.seanceId)&&q.horizonSeance>semaines.semaines))throw Error('Une durée de séance dépasse la durée globale : réduire sa durée d’abord.');const changed=papProgressionHorizon(e,h,papEnduranceEstCanonique);if(changed){for(const q of e.progression.seances)delete q.maintienEndurance;papEnduranceCalendrierCaduc(e);}return changed;}
function papEnduranceProgressionEffacerHorizon(e){if(e.exclu)throw Error('Endurance exclue');const changed=papProgressionEffacerHorizon(e,papEnduranceEstCanonique);if(changed){for(const q of e.progression.seances)delete q.maintienEndurance;papEnduranceCalendrierCaduc(e);}return changed;}
// Horizon local optionnel ; le calendrier commun et les pas gardent l'horizon global.
function papEnduranceProgressionHorizonSeance(e,id){
  const p=papEnduranceProgressionPlan(e),q=p?.seances.find(x=>x.seanceId===id);
  return q?.horizonSeance==null?p?.horizon:{valeur:q.horizonSeance,unite:'semaines'};
}
function papEnduranceProgressionSemainesSeance(e,id){return papProgressionSemaines(papEnduranceProgressionHorizonSeance(e,id));}
function papEnduranceProgressionModifierHorizonSeance(e,id,semaines){
  const global=papProgressionSemaines(papEnduranceProgressionPlan(e)?.horizon),ancien=papEnduranceProgressionSemainesSeance(e,id);
  if(e.exclu||e.seances[0].suspendue||!papEnduranceSeance(e,id)||!global.ok||semaines!==null&&(!Number.isSafeInteger(semaines)||semaines<2||semaines>global.semaines))throw Error('Durée de progression de la séance invalide.');
  const p=papProgressionCopie(e,papEnduranceEstCanonique),q=papProgressionSeance(p,id,true),fin=semaines??global.semaines;
  if((q.horizonSeance??null)===semaines)return false;
  for(const c of q.cibles){
    // Les fenêtres se terminant à l'ancienne échéance suivent la nouvelle échéance.
    if(c.fenetre&&c.fenetre.fin===ancien.semaines)c.fenetre.fin=fin;
    if(c.fenetre&&(c.fenetre.debut>c.fenetre.fin||c.fenetre.fin>fin)||c.semaineChangement>fin)throw Error('Une cible débute ou se termine après cette échéance : modifier sa date d’abord.');
    const src=papEnduranceProgressionSource(e,c.reference);
    if(src.spec&&src.valeur!==null&&!papProgressionCalculLigne({semaines:fin,depart:src.valeur,choix:c,spec:src.spec}).ok)throw Error('Une cible est incompatible avec cette échéance.');
  }
  if(semaines===null)delete q.horizonSeance;else q.horizonSeance=semaines;
  delete q.maintienEndurance;papProgressionInvalider(q);
  // Retouches au-delà de la nouvelle échéance conservées, jamais réactivées par un allongement.
  for(const t of p.calendrierEndurance?.retouches||[])if(t.reference.seanceId===id&&t.semaine>fin)t.suspendueHorizon=true;
  e.progression=p;papEnduranceCalendrierCaduc(e);return true;
}
// 3o — La commande principale en multi-séances est une mutation locale atomique.
// Le calendrier commun couvre les échéances enregistrées ; aucune saisie ne modifie les autres.
function papEnduranceProgressionHorizonSaisie(e,id){
  const p=papEnduranceProgressionPlan(e),q=p?.seances.find(x=>x.seanceId===id);
  if(q?.horizonSeance!=null)return {valeur:q.horizonSeance,unite:'semaines'};
  return p?.horizonsParSeanceEndurance?null:p?.horizon??null;
}
function papEnduranceProgressionHorizonsManquants(e,ids){
  const p=papEnduranceProgressionPlan(e);
  return p?.horizonsParSeanceEndurance?ids.filter(id=>id!==PAP_ENDURANCE_PROGRESSION_PAS&&papEnduranceSeance(e,id)&&papEnduranceProgressionEvolue(e,id)&&!papEnduranceProgressionHorizonSaisie(e,id)):[];
}
function papEnduranceProgressionEnregistrerHorizonSeance(e,id,h){
  if(e.exclu||e.seances[0].suspendue||!papEnduranceSeance(e,id))throw Error('Séance indisponible.');
  const fin=h===null?null:papProgressionSemaines(h);
  if(fin!==null&&(!fin.ok||fin.semaines<2))throw Error('Préciser une durée de progression de 2 semaines ou plus.');
  const ancien=papEnduranceProgressionPlan(e),ancienGlobal=papProgressionSemaines(ancien?.horizon),ancienLocal=papEnduranceProgressionHorizonSaisie(e,id);
  if(ancien?.horizonsParSeanceEndurance&&((ancienLocal?.valeur??null)===(fin?.semaines??null)))return false;
  const travail=structuredClone(e);travail.progression=papProgressionCopie(e,papEnduranceEstCanonique);
  const p=travail.progression;
  // Sur un ancien plan à durée commune, conserver les échéances effectivement utilisées.
  if(!p.horizonsParSeanceEndurance&&ancienGlobal.ok){
    for(const s of e.seances){const q=papProgressionSeance(p,s.id,true);if(q.horizonSeance==null)q.horizonSeance=ancienGlobal.semaines;}
  }
  p.horizonsParSeanceEndurance=true;
  const ciblePas=papEnduranceProgressionObjectifs(e,PAP_ENDURANCE_PROGRESSION_PAS).cibles.length>0;
  const autres=p.seances.filter(q=>q.seanceId!==id&&papEnduranceSeance(e,q.seanceId)).map(q=>q.horizonSeance||0);
  const commun=Math.max(0,...autres,fin?.semaines??0,ciblePas&&ancienGlobal.ok?ancienGlobal.semaines:0);
  // Élargir provisoirement le calendrier pour réutiliser le validateur local existant.
  // L'original est intact si une cible ou une fenêtre est incompatible.
  if(fin!==null){
    const q=papProgressionSeance(p,id,true);
    if(q.horizonSeance==null&&ancienGlobal.ok)q.horizonSeance=ancienGlobal.semaines;
    if(!ancienGlobal.ok||fin.semaines>ancienGlobal.semaines){p.horizon={valeur:Math.max(fin.semaines,commun),unite:'semaines'};}
    papEnduranceProgressionModifierHorizonSeance(travail,id,fin.semaines);
  }else{
    const q=papProgressionSeance(p,id);if(q){delete q.horizonSeance;delete q.maintienEndurance;papProgressionInvalider(q);}
    for(const t of p.calendrierEndurance?.retouches||[])if(t.reference.seanceId===id)t.suspendueHorizon=true;
  }
  const out=travail.progression;
  out.horizon=commun?{valeur:commun,unite:'semaines'}:null;
  for(const t of out.calendrierEndurance?.retouches||[])if(t.semaine>commun)t.suspendueHorizon=true;
  // Les anciennes signatures ne sont pas déclarées retenues après un changement de contexte.
  for(const q of out.seances){
    if(q.retenueObjectifs&&q.retenueObjectifs!==papEnduranceProgressionSignature(travail,q))papProgressionInvalider(q);
    if(q.maintienEndurance&&q.maintienEndurance!==papEnduranceProgressionSignature(travail,q))delete q.maintienEndurance;
  }
  e.progression=out;papEnduranceCalendrierCaduc(e);return true;
}
function papEnduranceProgressionModifierCible(e,ref,valeur,debut=2){
  const source=papEnduranceProgressionSource(e,ref),spec=source.spec;
  if(!spec)throw Error('Paramètre indisponible');
  if(spec.type==='choix'?!spec.choix.includes(valeur):typeof valeur!=='number'||!Number.isFinite(valeur)||valeur<spec.min||valeur>spec.max||spec.type==='entier'&&!Number.isSafeInteger(valeur)||ref.parametre==='duree'&&valeur===0)throw Error('Cible non valide.');
  const old=papEnduranceProgressionCible(e,ref),p=papProgressionCopie(e,papEnduranceEstCanonique),h=papEnduranceProgressionSemainesSeance(e,ref.seanceId);
  if(!Number.isSafeInteger(debut)||debut<2||debut>2&&(!h.ok||debut>h.semaines))throw Error('Début incompatible avec la durée du plan');
  const c={reference:papEnduranceProgressionReference(ref),methode:'cible',cible:valeur};
  if(spec.type==='choix'){if(valeur!==source.valeur||old?.semaineChangement)c.semaineChangement=debut;}
  else if(old?.fenetre&&debut===old.fenetre.debut)c.fenetre=structuredClone(old.fenetre);
  else if(debut>2)c.fenetre={debut,fin:h.semaines};
  if(h.ok&&source.valeur!==null&&!papProgressionCalculLigne({semaines:h.semaines,depart:source.valeur,choix:c,spec}).ok)throw Error('Cible incompatible avec la durée du plan');
  if(JSON.stringify(old)===JSON.stringify(c))return false;
  const q=papProgressionSeance(p,ref.seanceId,true);q.cibles=q.cibles.filter(x=>papEnduranceProgressionCle(x.reference)!==papEnduranceProgressionCle(ref));q.cibles.push(c);delete q.maintienEndurance;papProgressionInvalider(q);e.progression=p;papEnduranceCalendrierCaduc(e);return true;
}
function papEnduranceProgressionEffacerCible(e,ref){
  if(!papEnduranceProgressionSource(e,ref).spec||!papEnduranceProgressionCible(e,ref))return false;
  const p=papProgressionCopie(e,papEnduranceEstCanonique),q=papProgressionSeance(p,ref.seanceId);q.cibles=q.cibles.filter(x=>papEnduranceProgressionCle(x.reference)!==papEnduranceProgressionCle(ref));delete q.maintienEndurance;papProgressionInvalider(q);e.progression=p;papEnduranceCalendrierCaduc(e);return true;
}
function papEnduranceProgressionSignature(e,q){
  const s=papEnduranceSeance(e,q.seanceId);
  return JSON.stringify([papEnduranceProgressionPlan(e)?.horizon,e.exclu,s?papEnduranceSignatureSeance(s):e.objectifPas,q.cibles.map(c=>[c,papEnduranceProgressionSource(e,c.reference).signature]),...(q.horizonSeance==null?[]:[q.horizonSeance])]);
}
function papEnduranceProgressionObjectifs(e,id){
  const p=papEnduranceProgressionPlan(e),q=p?.seances.find(s=>s.seanceId===id);
  const cibles=q?.cibles.filter(c=>papEnduranceProgressionSource(e,c.reference).spec)||[];
  return {cibles,retenus:!!q&&cibles.length>0&&q.retenueObjectifs===papEnduranceProgressionSignature(e,q)};
}
// Maintien volontaire de la séance initiale, distinct des cibles et du calendrier.
function papEnduranceProgressionEvolue(e,id){return papEnduranceProgressionObjectifs(e,id).cibles.some(c=>papEnduranceProgressionSource(e,c.reference).valeur!==c.cible);}
function papEnduranceProgressionMaintien(e,id){
  const q=papEnduranceProgressionPlan(e)?.seances.find(s=>s.seanceId===id),s=papEnduranceSeance(e,id);
  return !!s&&!e.exclu&&!e.seances[0].suspendue&&!!q?.maintienEndurance&&!papEnduranceProgressionEvolue(e,id)&&q.maintienEndurance===papEnduranceProgressionSignature(e,q);
}
function papEnduranceProgressionRetenirMaintien(e,id){
  const s=papEnduranceSeance(e,id),h=papProgressionSemaines(papEnduranceProgressionPlan(e)?.horizon);
  if(!s||!h.ok||e.exclu||e.seances[0].suspendue||papEnduranceProgressionEvolue(e,id))throw Error('Séance initiale ou durée du plan à préciser.');
  const c=papEnduranceCalculSeance(s);if(!c.complete||c.arbitrageRequis||c.hebdo===null)throw Error('Vérifier la durée initiale en Détaillée.');
  const p=papProgressionCopie(e,papEnduranceEstCanonique),q=papProgressionSeance(p,id,true);
  q.maintienEndurance=papEnduranceProgressionSignature(e,q);e.progression=p;papEnduranceCalendrierCaduc(e);return true;
}
function papEnduranceProgressionRetenir(e,ids){
  const p=papEnduranceProgressionPlan(e),h=papProgressionSemaines(p?.horizon);
  if(!h.ok||e.exclu)throw Error('Durée du plan à préciser.');
  if(papEnduranceProgressionHorizonsManquants(e,ids).length)throw Error('Durée de progression de la séance à préciser.');
  const rows=(p?.seances||[]).filter(q=>ids.includes(q.seanceId)&&q.cibles.some(c=>papEnduranceProgressionSource(e,c.reference).spec));
  if(!rows.length)throw Error('Renseigner au moins une cible.');
  for(const q of rows)for(const c of q.cibles){const src=papEnduranceProgressionSource(e,c.reference),local=papEnduranceProgressionSemainesSeance(e,q.seanceId);if(!src.spec)continue;
    if(!local.ok||local.semaines>h.semaines||(c.fenetre&&c.fenetre.fin>local.semaines)||(c.semaineChangement&&c.semaineChangement>local.semaines)||local.semaines===1&&src.valeur!==null&&src.valeur!==c.cible)throw Error('Cible ou début incompatible avec la durée du plan.');}
  for(const q of rows){q.retenueObjectifs=papEnduranceProgressionSignature(e,q);q.aReexaminer=false;papProgressionCalendrierCaduc(q);}if(p.calendrierEndurance)p.calendrierEndurance.retenue=null;return true;
}
function papEnduranceProgressionObserver(e){
  for(const q of papEnduranceProgressionPlan(e)?.seances||[]){if(q.retenueObjectifs&&q.retenueObjectifs!==papEnduranceProgressionSignature(e,q))papProgressionInvalider(q);if(q.maintienEndurance&&!papEnduranceProgressionMaintien(e,q.seanceId))delete q.maintienEndurance;}
  const c=e.progression?.calendrierEndurance;if(c&&c.contexte!==papEnduranceCalendrierContexte(e))papEnduranceCalendrierCaduc(e);
}

// 7.10c-4a : contrat de progression Souplesse sur le plan commun. Les références
// désignent la séance et l'occurrence canoniques, jamais un champ dupliqué.
// Aucun calendrier retenu, aucune publication documentaire à ce jalon.
const PAP_SM_PROGRESSION_SPEC=Object.freeze({...Object.fromEntries([
 ['seance.frequence','Séances/semaine','entier',1,10,''],['seance.duree','Durée souhaitée','decimal',Number.MIN_VALUE,600,'min'],
 ['organisation.series','Séries / tour','entier',1,null,''],['organisation.restSeries','Repos entre séries','entier',0,null,'s'],['organisation.rounds','Tours','entier',1,null,''],['organisation.cycles','Cycles du programme','entier',1,10,''],['organisation.restCycles','Récup. entre cycles','entier',0,null,'s'],['organisation.restRounds','Repos entre tours','entier',0,null,'s'],['organisation.restEx','Transition entre exercices','entier',0,null,'s'],['organisation.warmup','Échauffement','entier',0,null,'min'],['organisation.cooldown','Retour au calme','entier',0,null,'min'],
 ['exercice.series','Séries','entier',1,null,''],['exercice.reps','Répétitions','entier',1,null,''],['exercice.timedDuration','Durée','entier',1,null,'s'],['exercice.repDuration','Durée/rép.','entier',1,null,'s'],['exercice.rest','Repos entre séries','entier',0,null,'s'],['exercice.restReps','Repos entre répétitions','entier',0,null,'s'],['exercice.rightReps','Répétitions D','entier',1,null,''],['exercice.leftReps','Répétitions G','entier',1,null,''],['exercice.rightDuration','Durée D','entier',1,null,'s'],['exercice.leftDuration','Durée G','entier',1,null,'s']
].map(([id,label,type,min,max,unite])=>[id,Object.freeze({id,label,type,min,max,unite})])),
 'exercice.variant':Object.freeze({id:'exercice.variant',label:'Variante / appui',type:'texte',unite:''}),
 'seance.tolerance':Object.freeze({id:'seance.tolerance',label:'Tolérance / amplitude',type:'choix',unite:'',choix:Object.freeze(['Amplitude confortable, sans douleur recherchée','Légère tension musculaire, sans douleur recherchée','À préciser dans les consignes'])})
});
// 7.10d-4 : même contrat temporel pour Souplesse et Équilibre. Les identifiants
// de séance sont canoniques ; aucune inférence clinique. En Équilibre, cibles uniquement numériques.
const PAP_EQ_PROGRESSION_SPEC=Object.freeze(Object.fromEntries(Object.entries(PAP_SM_PROGRESSION_SPEC).filter(([id,spec])=>!['texte','choix'].includes(spec.type)&&!['organisation.cycles','organisation.restCycles','organisation.series','organisation.restSeries','exercice.repDuration'].includes(id))));
function papProgressionEstEquilibre(r){return !!r?.seances?.length&&r.seances.every(s=>typeof s.id==='string'&&s.id.startsWith('equilibre-seance-'));}
function papSouplesseProgressionSpec(r){return papProgressionEstEquilibre(r)?PAP_EQ_PROGRESSION_SPEC:PAP_SM_PROGRESSION_SPEC;}
function papSouplesseProgressionRetenueInitiale(r,s){return papProgressionEstEquilibre(r)?papEquilibreRetenueValide(r,s):papSouplesseRetenueValide(r,s);}
function papSouplesseProgressionTempsHebdo(r,id){return papProgressionEstEquilibre(r)?papEquilibreTempsHebdo(r,id):papSouplesseTempsHebdo(r,id);}
function papSouplesseEstCanonique(r){return r?.versionSchema===1&&typeof r.exclu==='boolean'&&Array.isArray(r.seances)&&r.seances.length>0&&r.seances.every(s=>s.dosage&&Array.isArray(s.exercices)&&typeof s.frequence?.valeur==='string');}
function papSouplesseProgressionPlan(r){return papProgressionPlan(r,papSouplesseEstCanonique);}
function papSouplesseProgressionHorizon(r,id){return papProgressionHorizonLocal(r,id,papSouplesseEstCanonique);}
function papSouplesseProgressionEnregistrerHorizon(r,id,h){return papProgressionEnregistrerHorizonLocal(r,id,h,{estCanonique:papSouplesseEstCanonique,exclue:r.exclu,lireSource:papSouplesseProgressionSource,spec:c=>papSouplesseProgressionSpec(r)[c.reference.parametre]});}
function papSouplesseProgressionReference(ref){
 const p=ref?.parametre;if(!Object.hasOwn(PAP_SM_PROGRESSION_SPEC,p)||typeof ref.seanceId!=='string'||!ref.seanceId)throw Error('Référence de progression invalide.');
 const ex=p.startsWith('exercice.');if(ex?(typeof ref.occurrenceId!=='string'||!ref.occurrenceId):Object.hasOwn(ref,'occurrenceId'))throw Error('Occurrence invalide.');
 return {seanceId:ref.seanceId,parametre:p,...(ex?{occurrenceId:ref.occurrenceId}:{})};
}
function papSouplesseProgressionCle(ref){return JSON.stringify(papSouplesseProgressionReference(ref));}
function papSouplesseProgressionMode(r,id){
 const s=papSouplesseSeance(r,id);if(!s||r.exclu||!papSouplesseProgressionRetenueInitiale(r,s))return null;
 if(papSouplesseDureeRetenue(r,id)!==null)return 'calculee';
 return s.sourceDureeInitiale==='souhaitee'&&papSouplesseDureePourProjection(r,id).valeur!==''?'souhaitee':null;
}
function papSouplesseProgressionValeurValide(spec,v){
 if(spec.type==='choix')return spec.choix.includes(v);
 if(spec.type==='texte')return typeof v==='string'&&!!v.trim();
 return typeof v==='number'&&Number.isFinite(v)&&Math.abs(v)<=Number.MAX_SAFE_INTEGER&&v>=spec.min&&(spec.max==null||v<=spec.max)&&(spec.type!=='entier'||Number.isSafeInteger(v));
}
function papSouplesseProgressionSource(r,reference){
 const ref=papSouplesseProgressionReference(reference),spec=PAP_SM_PROGRESSION_SPEC[ref.parametre],s=papSouplesseSeance(r,ref.seanceId),p=ref.parametre,k=p.split('.')[1];
 const non=(etat)=>({reference:ref,spec,etat,valeur:null,signature:null,label:spec.label});
 if(!s||r.exclu)return non('seance_indisponible');
 if(!Object.hasOwn(papSouplesseProgressionSpec(r),p))return non('non_eligible');
 const mode=papSouplesseProgressionMode(r,s.id),e=ref.occurrenceId?papSouplesseExercice(s,ref.occurrenceId):null,d=e?.dosage;
 // Même distinction de source que Renfo : une durée dérivée ne reçoit pas
 // de seconde cible de durée ; une durée souhaitée n'est pas calculée à partir des pauses.
 if(p==='seance.duree'&&mode!=='souhaitee')return non('source_duree_incompatible');
 if((PAP_PROGRESSION_TEMPS.has(p)||['exercice.rightDuration','exercice.leftDuration'].includes(p))&&mode!=='calculee')return non('source_duree_incompatible');
 if(p.startsWith('exercice.')&&(!e||(d.side==='separate'?['reps','timedDuration'].includes(k):/^(right|left)/.test(k))))return non('non_eligible');
 if(['organisation.series','organisation.restSeries'].includes(p)&&!papSMCircuitEnchaine(s.dosage)||papSMCircuitEnchaine(s.dosage)&&['exercice.series','exercice.rest'].includes(p))return non('non_eligible');
 if(['organisation.rounds','organisation.restRounds'].includes(p)&&s.dosage.Format!=='circuit'||p==='organisation.restEx'&&s.exercices.length<2)return non('non_eligible');
 if(['organisation.cycles','organisation.restCycles'].includes(p)&&(s.dosage.Format!=='successive'||!Object.hasOwn(s.dosage,'Cycles')||p==='organisation.restCycles'&&Number(s.dosage.Cycles)<=1))return non('non_eligible');
 if(e&&papSMDynamique(e)&&Object.hasOwn(d,'dynamicBasis')){
   const m=papSMModeExercice(d);
   if(!m||m==='reps'&&['timedDuration','rightDuration','leftDuration'].includes(k)||m==='duration'&&['reps','rightReps','leftReps','restReps','repDuration'].includes(k)||m==='duration_reps'&&['restReps','repDuration'].includes(k))return non('non_eligible');
 }else if(p==='exercice.repDuration')return non('non_eligible');
 
 const pair=key=>{const a=s.dosage[key+'Min']??'',b=s.dosage[key+'Sec']??'';return a===''&&b===''?'':String(Number(a)*60+Number(b));};
 const brut=e?d[k]:p==='seance.tolerance'?s.tolerance:p.startsWith('seance.')?s[k].valeur:({series:s.dosage.CircuitSeries??'',restSeries:pair('CircuitRestSeries'),rounds:s.dosage.Tours,cycles:s.dosage.Cycles,restCycles:pair('RestCycles'),restRounds:pair('RestTours'),restEx:pair('Transition'),warmup:s.dosage.Warmup,cooldown:s.dosage.Cooldown})[k];
 const v=brut===''?null:['texte','choix'].includes(spec.type)?brut:Number(brut),valide=v!==null&&papSouplesseProgressionValeurValide(spec,v);
 if(v!==null&&!valide)return non('depart_invalide');
 const label=spec.label+(e&&['timedDuration','rightDuration','leftDuration'].includes(k)?(e.kind==='static'&&Object.hasOwn(d,'dynamicBasis')?' / maintien':d.durationBasis==='per_rep'?' / répétition':' / série'):'');
 return {reference:ref,spec,etat:valide?'renseigne':'non_renseigne',valeur:valide?v:null,label,signature:JSON.stringify([ref,s.revisionInitiale??0,r.revisionExclusion??0,mode,v,e?[e.id,d.durationBasis,d.side,d.timeSides,...(Object.hasOwn(d,'dynamicBasis')?[d.dynamicBasis]:[])]:null])};
}
function papSouplesseProgressionCible(r,ref){return papSouplesseProgressionPlan(r)?.seances.find(s=>s.seanceId===ref.seanceId)?.cibles.find(c=>papSouplesseProgressionCle(c.reference)===papSouplesseProgressionCle(ref))??null;}
function papSouplesseProgressionCibleActuelle(r,c){const src=papSouplesseProgressionSource(r,c.reference);return src.signature!==null&&src.signature===c.sourceSignature;}
function papSouplesseProgressionModifierCible(r,ref,valeur,debut=2){
 ref=papSouplesseProgressionReference(ref);const src=papSouplesseProgressionSource(r,ref),spec=src.spec;
 if(!['renseigne','non_renseigne'].includes(src.etat))throw Error('Départ indisponible : vérifier la séance initiale en Détaillée.');
 if(!papSouplesseProgressionValeurValide(spec,valeur))throw Error('Cible invalide.');
 const h=papProgressionSemaines(papSouplesseProgressionHorizon(r,ref.seanceId));
 if(!Number.isSafeInteger(debut)||debut<2||debut>2&&(!h.ok||debut>h.semaines))throw Error('Début incompatible avec la durée du plan.');
 const qualitatif=['texte','choix'].includes(spec.type);
 const c={reference:ref,methode:'cible',cible:valeur,sourceSignature:src.signature,...(qualitatif?(src.valeur!==valeur?{semaineChangement:debut}:{}):debut>2?{fenetre:{debut,fin:h.semaines}}:{})};
 if(h.ok&&src.etat==='renseigne'&&!papProgressionCalculLigne({semaines:h.semaines,depart:src.valeur,choix:c,spec}).ok)throw Error('Cible incompatible avec la durée du plan.');
 const p=papProgressionCopie(r,papSouplesseEstCanonique),q=papProgressionSeance(p,ref.seanceId,true),i=q.cibles.findIndex(x=>papSouplesseProgressionCle(x.reference)===papSouplesseProgressionCle(ref));
 if(i>=0&&JSON.stringify(q.cibles[i])===JSON.stringify(c))return false;
 if(i<0)q.cibles.push(c);else q.cibles[i]=c;papProgressionInvalider(q);r.progression=p;return true;
}
function papSouplesseProgressionEffacerCible(r,ref){
 if(r.exclu)return false;const p=papProgressionCopie(r,papSouplesseEstCanonique),q=papProgressionSeance(p,ref.seanceId);if(!q)return false;
 const n=q.cibles.length;q.cibles=q.cibles.filter(c=>papSouplesseProgressionCle(c.reference)!==papSouplesseProgressionCle(ref));if(n===q.cibles.length)return false;papProgressionInvalider(q);r.progression=p;return true;
}
// Calcul candidat en lecture pure : le moteur arithmétique commun reste unique.
function papSouplesseProgressionInitiales(r){if(r.exclu)return [{id:null,manquants:['Prescription exclue.']}];return r.seances.map(s=>{const manquants=[],c=papSouplesseCalculDuree(r,s.id),a=papSouplesseArbitrageDuree(r,s.id);if(!papSouplesseProgressionRetenueInitiale(r,s))manquants.push('Retenir la séance initiale en Détaillée.');if(!papSouplesseProgressionMode(r,s.id)){if(a.requis)manquants.push('Arbitrer les deux durées discordantes.');else if(c.complete&&!c.estimated)manquants.push('Retenir la durée calculée en retenant la séance.');else if(!s.duree.valeur)manquants.push(s.exercices.length?(c.complete?'Durée seulement estimée : compléter le dosage ou préciser une durée souhaitée.':'Calcul incomplet : compléter le dosage ou préciser une durée souhaitée.'):'Durée de séance à préciser.');else manquants.push('Retenir la durée souhaitée en retenant la séance.');}if(!s.frequence.valeur)manquants.push('Fréquence à préciser.');if(papSouplesseProgressionTempsHebdo(r,s.id)===null&&!manquants.length)manquants.push('Fréquence ou durée utilisable à préciser.');return {id:s.id,manquants};}).filter(x=>x.manquants.length);}
function papSouplesseProgressionCalculerLignes(r,id,locale=false){
 const q=papSouplesseProgressionPlan(r)?.seances.find(s=>s.seanceId===id),h=papProgressionSemaines(papSouplesseProgressionHorizon(r,id)),problemes=papSouplesseProgressionInitiales(r).filter(x=>!locale||x.id===id||x.id===null);
 if(problemes.length)return {ok:false,problemes};
 if(!q?.cibles.length||!h.ok)return {ok:false,problemes:[{id,manquants:['Cibles ou durée du plan à préciser.']}]};
 const lignes=[];for(const c of q.cibles){const src=papSouplesseProgressionSource(r,c.reference);
 if(!papSouplesseProgressionCibleActuelle(r,c)||src.etat!=='renseigne')return {ok:false,problemes:[{id,manquants:['Départ modifié ou absent : réexaminer '+src.label+'.']}]};
 const g=papProgressionCalculLigne({semaines:h.semaines,depart:src.valeur,choix:c,spec:src.spec});if(!g.ok)return {ok:false,problemes:[{id,manquants:['Cible ou échéance incompatible : '+src.label+'.']}]};lignes.push({reference:c.reference,valeurs:g.valeurs,depart:src.valeur});}
 return {ok:true,semaines:h.semaines,lignes};
}

// Projection d'un candidat local, sans réécriture du départ ni retenue implicite.
function papSouplesseProgressionApercu(r,id){
 const g=papSouplesseProgressionCalculerLignes(r,id);if(!g.ok)return g;
 return papSouplesseProgressionProjeterLignes(r,id,g);
}
function papSouplesseProgressionProjeterLignes(r,id,g,retouches=[]){
 const source=papSouplesseProgressionMode(r,id),initiale=papSouplesseSeance(r,id),semaine=[];
 for(let w=1;w<=g.semaines;w++){
   const s=structuredClone(initiale),valeurs=[];
   if(w>1){
     for(const l of g.lignes)valeurs.push({reference:l.reference,valeur:l.valeurs[w-2]});
     for(const t of retouches.filter(t=>t.semaine===w)){const i=valeurs.findIndex(v=>papSouplesseProgressionCle(v.reference)===papSouplesseProgressionCle(t.reference));const v={reference:t.reference,valeur:t.valeur,personnalisee:true};if(i<0)valeurs.push(v);else valeurs[i]=v;}
   }
   for(const l of valeurs){const p=l.reference.parametre,k=p.split('.')[1],v=l.valeur;
     if(p==='seance.tolerance')s.tolerance=String(v);
     else if(p.startsWith('seance.'))s[k].valeur=String(v);
     else if(p.startsWith('exercice.'))papSouplesseExercice(s,l.reference.occurrenceId).dosage[k]=String(v);
     else if(k==='restRounds'||k==='restEx'||k==='restCycles'||k==='restSeries'){const f=k==='restSeries'?'CircuitRestSeries':k==='restRounds'?'RestTours':k==='restCycles'?'RestCycles':'Transition';s.dosage[f+'Min']=String(Math.floor(v/60));s.dosage[f+'Sec']=String(v%60);}
     else s.dosage[{series:'CircuitSeries',rounds:'Tours',cycles:'Cycles',warmup:'Warmup',cooldown:'Cooldown'}[k]]=String(v);
   }
   const c=papSouplesseCalculDuree({...r,seances:[s]},id),f=Number(s.frequence.valeur);
   const sec=w===1?papSouplesseDureeRetenue(r,id)??Number(initiale.duree.valeur)*60:source==='calculee'?(c.complete?c.total:null):Number(s.duree.valeur)*60;
   const hebdo=Number.isSafeInteger(f)&&f>=1&&f<=10&&papRenfoTempsValide(sec)&&papRenfoTempsValide(f*sec)?f*sec:null;
   if(hebdo===null||papRenfoCoherenceJours(String(f),s.jours).depassement)return {ok:false,problemes:[{id,manquants:[`S${w} : durée non déterminable ou jours indicatifs à vérifier.`]}]};
   semaine.push({semaine:w,frequence:f,secondes:sec,hebdo,valeurs,calculDuree:c,dureeSouhaitee:Number(s.duree.valeur)*60,...(source==='calculee'&&c.estimated?{estimee:true}:{})});
 }
 return {...g,source,semaine};
}

// 7.10c-4b : transactions de progression Souplesse dans le même plan commun.
// Aucun dosage clinique ni départ ne sont modifiés par une cible ou une retenue.
function papSouplesseProgressionRefs(r,id,group){
 const s=papSouplesseSeance(r,id);if(!s)return [];
 const keys={series:['series'],reps:['reps','rightReps','leftReps'],per_set:['timedDuration','rightDuration','leftDuration'],per_rep:['timedDuration','rightDuration','leftDuration','repDuration'],rest:['rest'],restReps:['restReps']}[group];
 if(!keys)return [];
 return s.exercices.flatMap(e=>{
   if(['per_set','per_rep'].includes(group)){const dynamic=papSMDynamique(e)&&Object.hasOwn(e.dosage,'dynamicBasis');if(dynamic?(papSMModeExercice(e.dosage)==='reps'?'per_rep':'per_set')!==group:e.kind==='static'&&Object.hasOwn(e.dosage,'dynamicBasis')?group!=='per_rep':e.dosage.durationBasis!==group)return [];}
   return keys.map(k=>({seanceId:id,occurrenceId:e.occurrenceId,parametre:'exercice.'+k})).filter(ref=>['renseigne','non_renseigne'].includes(papSouplesseProgressionSource(r,ref).etat));
 });
}
function papSouplesseProgressionCollectif(r,id,group,valeur,debut=2,{remplacer=false,references=null}={}){
 const possibles=papSouplesseProgressionRefs(r,id,group),keys=new Set(possibles.map(papSouplesseProgressionCle));
 const refs=references??possibles;if(!Array.isArray(refs)||refs.some(ref=>!keys.has(papSouplesseProgressionCle(ref))))throw Error('Paramètres collectifs incompatibles.');
 const copie={...r,progression:papProgressionCopie(r,papSouplesseEstCanonique)};let n=0;
 for(const ref of refs){if(!remplacer&&papSouplesseProgressionCible(r,ref))continue;if(papSouplesseProgressionModifierCible(copie,ref,valeur,debut))n++;}
 if(n)r.progression=copie.progression;return n;
}
function papSouplesseProgressionQ(r,id){return papSouplesseProgressionPlan(r)?.seances.find(q=>q.seanceId===id);}
function papSouplesseProgressionSignature(r,id,q=papSouplesseProgressionQ(r,id)){
 const s=papSouplesseSeance(r,id);if(!s||!q)return null;
 return JSON.stringify([id,s.revisionInitiale??0,r.revisionExclusion??0,r.exclu,s.statut,papSouplesseProgressionMode(r,id),papSouplesseProgressionHorizon(r,id),q.cibles]);
}
function papSouplesseProgressionObjectifsActuels(r,id){const q=papSouplesseProgressionQ(r,id);return !!q?.retenueObjectifs&&!q.aReexaminer&&!r.exclu&&q.retenueObjectifs===papSouplesseProgressionSignature(r,id,q);}
function papSouplesseProgressionVerifierObjectifs(r,id){
 const q=papSouplesseProgressionQ(r,id),h=papProgressionSemaines(papSouplesseProgressionHorizon(r,id));
 if(r.exclu||!q?.cibles.length||!h.ok)throw Error('Cibles ou durée du plan à préciser.');
 for(const c of q.cibles){const src=papSouplesseProgressionSource(r,c.reference);
   if(!papSouplesseProgressionCibleActuelle(r,c)||!papSouplesseProgressionValeurValide(src.spec,c.cible))throw Error('Cible à réexaminer : '+src.label);
   if(src.etat==='renseigne'&&!papProgressionCalculLigne({semaines:h.semaines,depart:src.valeur,choix:c,spec:src.spec}).ok||c.fenetre&&c.fenetre.fin>h.semaines||c.semaineChangement>h.semaines)throw Error('Cible incompatible avec l’échéance : '+src.label);
 }
 return true;
}
function papSouplesseProgressionRetenirObjectifs(r,ids){
 if(!Array.isArray(ids)||!ids.length)throw Error('Renseigner au moins une cible.');
 for(const id of ids)papSouplesseProgressionVerifierObjectifs(r,id);
 const p=papProgressionCopie(r,papSouplesseEstCanonique);
 for(const id of ids){const q=papProgressionSeance(p,id);if(papSouplesseProgressionObjectifsActuels(r,id))continue;papProgressionInvalider(q);q.aReexaminer=false;q.retenueObjectifs=papSouplesseProgressionSignature(r,id,q);}
 r.progression=p;return true;
}
function papSouplesseProgressionEvolue(r,id){return !!papSouplesseProgressionQ(r,id)?.cibles.some(c=>!papSouplesseProgressionCibleActuelle(r,c)||papSouplesseProgressionSource(r,c.reference).valeur!==c.cible);}
function papSouplesseProgressionSignatureMaintien(r,id,q){return JSON.stringify([papSouplesseProgressionSignature(r,id,q),papSouplesseProgressionHorizon(r,id)??papSouplesseProgressionPlan(r)?.horizon]);}
function papSouplesseProgressionMaintien(r,id){const q=papSouplesseProgressionQ(r,id);return !!q?.maintienRenfo&&!papSouplesseProgressionEvolue(r,id)&&!papSouplesseProgressionInitiales(r).some(x=>x.id===id||x.id===null)&&q.maintienRenfo===papSouplesseProgressionSignatureMaintien(r,id,q);}
function papSouplesseProgressionRetenirMaintien(r,id){
 if(papSouplesseProgressionInitiales(r).length||!papSouplesseSeance(r,id)||!papProgressionSemaines(papSouplesseProgressionHorizon(r,id)??papSouplesseProgressionPlan(r)?.horizon).ok||papSouplesseProgressionEvolue(r,id))throw Error('Séance initiale, durée du plan ou objectifs à vérifier.');
 if(papSouplesseProgressionMaintien(r,id))return false;
 const p=papProgressionCopie(r,papSouplesseEstCanonique),q=papProgressionSeance(p,id,true);
 papProgressionInvalider(q);q.aReexaminer=false;for(const t of q.calendrier?.retouches??[])t.suspendueMaintien=true;
 q.maintienRenfo=papSouplesseProgressionSignatureMaintien({...r,progression:p},id,q);r.progression=p;return true;
}
function papSouplesseProgressionRetoucheCompatible(r,id,cal,t){
 if(t.suspendueMaintien||t.suspendueHorizon||t.sourceDureeSuspendue||t.suspendueSource||t.semaine<2||t.semaine>cal.semaines||t.reference.seanceId!==id)return false;
 const src=papSouplesseProgressionSource(r,t.reference);
 return src.etat==='renseigne'&&src.signature===t.signatureSource&&papSouplesseProgressionValeurValide(src.spec,t.valeur);
}
function papSouplesseProgressionLireCalendrier(r,id){
 const q=papSouplesseProgressionQ(r,id),cal=q?.calendrier;
 if(!cal||papSouplesseProgressionMaintien(r,id))return null;
 if(cal.aReexaminer||!papSouplesseProgressionObjectifsActuels(r,id)||cal.contexte!==papSouplesseProgressionSignature(r,id,q))return {ok:false,problemes:[{id,manquants:['Calendrier à recalculer après modification du contexte.']}],caduc:true};
 const g=papSouplesseProgressionCalculerLignes(r,id,true);
 if(!g.ok)return g;
 if(g.semaines!==cal.semaines||JSON.stringify(g.lignes)!==JSON.stringify(cal.base))return {ok:false,caduc:true,problemes:[{id,manquants:['Base de calcul à recalculer.']}]};
 const compatibles=cal.retouches.filter(t=>papSouplesseProgressionRetoucheCompatible(r,id,cal,t)),retouchesSuspendues=cal.retouches.filter(t=>!compatibles.includes(t));
 const a=papSouplesseProgressionProjeterLignes(r,id,g,compatibles);
 return {...a,retouchesSuspendues,retenu:a.ok&&q.retenueCalendrier===JSON.stringify([cal.contexte,cal.base,cal.retouches])};
}
// 4d : actualisation volontaire, jamais lors du rendu ou de la saisie initiale.
// La révision globale invalide les retenues, mais pas la compatibilité d'un départ
// inchangé. La signature d'exclusion et le contexte de dosage restent opposables.
function papSouplesseProgressionSignatureCompatible(ancienne,actuelle){
 if(typeof ancienne!=='string'||typeof actuelle!=='string')return false;
 try{const a=JSON.parse(ancienne),b=JSON.parse(actuelle);if(!Array.isArray(a)||!Array.isArray(b)||a.length!==6||b.length!==6)return false;return JSON.stringify(a.filter((_,i)=>i!==1))===JSON.stringify(b.filter((_,i)=>i!==1));}catch(_){return false;}
}
// 7.10d-5d : réexamen explicite des cibles numériques, sans modifier le départ,
// la cible, la fenêtre, les retouches ni la prescription documentaire.
function papSouplesseProgressionReexamen(r,c){
 const src=papSouplesseProgressionSource(r,c.reference);
 const res={ancien:null,ancienConnu:false,actuel:src.valeur,raison:'Contexte indisponible',conservable:false};
 let a,b;try{a=JSON.parse(c.sourceSignature);b=JSON.parse(src.signature);}catch(_){}
 if(Array.isArray(a)&&a.length===6){res.ancien=a[4];res.ancienConnu=true;}
 if(src.etat!=='renseigne'){res.raison=src.etat==='non_renseigne'?'Départ non renseigné':src.etat==='depart_invalide'?'Départ invalide':'Paramètre ou source indisponible';return res;}
 if(!Array.isArray(a)||a.length!==6||!Array.isArray(b)||b.length!==6){res.raison='Ancien contexte non vérifiable';return res;}
 if(c.sourceSignature===src.signature){res.raison='Cible actuelle';return res;}
 if(papSouplesseProgressionSignatureCompatible(c.sourceSignature,src.signature)){res.raison='Départ et contexte inchangés';return res;}
 // Révision du départ (1) et valeur (4) peuvent varier ; identité, exclusion,
 // source de durée et convention/côtés doivent rester strictement identiques.
 if(JSON.stringify(a.filter((_,i)=>i!==1&&i!==4))!==JSON.stringify(b.filter((_,i)=>i!==1&&i!==4))){res.raison='Contexte modifié (source, convention, côtés ou exclusion)';return res;}
 res.raison='Départ modifié';
 if(c.methode!=='cible'||!['entier','decimal'].includes(src.spec.type)){res.raison+=' — examen individuel nécessaire';return res;}
 const h=papProgressionSemaines(papSouplesseProgressionHorizon(r,c.reference.seanceId));
 if(!h.ok||!papProgressionCalculLigne({semaines:h.semaines,depart:src.valeur,choix:c,spec:src.spec}).ok){res.raison+=' — cible ou échéance à adapter';return res;}
 if(papSouplesseProgressionInitiales(r).some(x=>x.id===null||x.id===c.reference.seanceId)){res.raison+=' — retenir d’abord la séance initiale';return res;}
 res.conservable=true;return res;
}
function papSouplesseProgressionConserverCiblesReexaminees(r,id,references){
 if(!Array.isArray(references)||!references.length)throw Error('Sélectionner les cibles à conserver.');
 const keys=references.map(papSouplesseProgressionCle);
 if(new Set(keys).size!==keys.length||references.some(ref=>ref.seanceId!==id))throw Error('Sélection incompatible.');
 const p=papProgressionCopie(r,papSouplesseEstCanonique),q=papProgressionSeance(p,id);
 if(!q)throw Error('Séance indisponible.');
 const selected=keys.map(k=>q.cibles.find(c=>papSouplesseProgressionCle(c.reference)===k));
 // Transaction : aucune publication partielle si une des cibles est incompatible.
 if(selected.some(c=>!c||!papSouplesseProgressionReexamen(r,c).conservable))throw Error('Cible ou contexte modifié : réexaminer les paramètres concernés.');
 for(const c of selected)c.sourceSignature=papSouplesseProgressionSource(r,c.reference).signature;
 papProgressionInvalider(q);r.progression=p;return selected.length;
}
function papProgressionExerciceRetire(r,ref){return !!ref.occurrenceId&&!!r.seances.find(s=>s.id===ref.seanceId)&&!r.seances.find(s=>s.id===ref.seanceId).exercices.some(e=>e.occurrenceId===ref.occurrenceId);}
function papSouplesseProgressionActualisation(r){
 const copie={...r,progression:papProgressionCopie(r,papSouplesseEstCanonique)},retirees=[],compatibles=[];
 for(const q of copie.progression.seances){
   if(!r.seances.some(s=>s.id===q.seanceId))continue;
   let modifie=false;const actives=[];
   for(const c of q.cibles){const src=papSouplesseProgressionSource(r,c.reference);
     if(papProgressionExerciceRetire(r,c.reference)){retirees.push(c);(q.ciblesSuspendues??=[]).push({...c,exerciceRetire:true});modifie=true;continue;}
     if(src.etat==='renseigne'&&c.sourceSignature!==src.signature&&papSouplesseProgressionSignatureCompatible(c.sourceSignature,src.signature)){compatibles.push(c.reference);c.sourceSignature=src.signature;modifie=true;}
     actives.push(c);
   }
   q.cibles=actives;
   for(const t of q.calendrier?.retouches??[]){const src=papSouplesseProgressionSource(r,t.reference);
     if(papProgressionExerciceRetire(r,t.reference)){t.suspendueSource=true;continue;}
     if(!t.suspendueSource&&!t.suspendueHorizon&&!t.suspendueMaintien&&!t.sourceDureeSuspendue&&src.etat==='renseigne'&&papSouplesseProgressionSignatureCompatible(t.signatureSource,src.signature))t.signatureSource=src.signature;
   }
   if(modifie)papProgressionInvalider(q);
 }
 return {copie,retirees,compatibles};
}
function papSouplesseProgressionCalculerPlan(r){
 const issues=papSouplesseProgressionInitiales(r);if(issues.length)return {ok:false,problemes:issues};
 const a=papSouplesseProgressionActualisation(r),result=papSouplesseProgressionCalculerPlanInterne(a.copie);
 if(result.ok)r.progression=a.copie.progression;
 return result;
}
function papSouplesseProgressionCalculerPlanInterne(r){
 const issues=papSouplesseProgressionInitiales(r);if(issues.length)return {ok:false,problemes:issues};
 const ids=r.seances.filter(s=>papSouplesseProgressionQ(r,s.id)?.cibles.length&&!papSouplesseProgressionMaintien(r,s.id)).map(s=>s.id);
 const g=ids.map(id=>({id,a:papSouplesseProgressionApercu(r,id)}));const bad=g.flatMap(x=>x.a.ok?[]:x.a.problemes);if(bad.length)return {ok:false,problemes:bad};
 if(!ids.length&&!r.seances.some(s=>papSouplesseProgressionMaintien(r,s.id)))return {ok:false,problemes:[{id:null,manquants:['Renseigner une cible ou retenir volontairement le maintien.']} ]};
 const copie={...r,progression:papProgressionCopie(r,papSouplesseEstCanonique)};
 if(ids.length)papSouplesseProgressionRetenirObjectifs(copie,ids);
 for(const {id,a} of g){
   const q=papSouplesseProgressionQ(copie,id),ancien=q.calendrier,contexte=papSouplesseProgressionSignature(copie,id,q);
   if(ancien&&!ancien.aReexaminer&&ancien.contexte===contexte&&JSON.stringify(ancien.base)===JSON.stringify(a.lignes))continue;
   const cal={semaines:a.semaines,base:structuredClone(a.lignes),contexte,aReexaminer:false,retouches:structuredClone(ancien?.retouches??[])};
   for(const t of cal.retouches){if(t.semaine>cal.semaines)t.suspendueHorizon=true;else if(!papSouplesseProgressionRetoucheCompatible(copie,id,cal,t))t.suspendueSource=true;}
   q.calendrier=cal;q.retenueCalendrier=null;
   const proj=papSouplesseProgressionLireCalendrier(copie,id);if(!proj?.ok)return proj??{ok:false,problemes:[{id,manquants:['Calendrier indisponible.']} ]};
 }
 for(const id of ids){
   if(papSouplesseProgressionMode(copie,id)!=='souhaitee')continue;
   const cal=papSouplesseProgressionLireCalendrier(copie,id),initial=cal?.semaine?.[0];
   const bad=cal?.semaine?.find(d=>papDureeProjectionDiscordante(d.calculDuree,d.dureeSouhaitee,initial.calculDuree,initial.dureeSouhaitee));
   if(bad)return {ok:false,problemes:[{id,code:'duree_projection_discordante',manquants:[`S${bad.semaine} : durée souhaitée ${Math.round(bad.dureeSouhaitee)} s ; ${bad.calculDuree.estimated?'estimée':'calculée'} ${Math.round(bad.calculDuree.total)} s. Adapter les cibles ou retenir la durée issue des exercices en Détaillée.`]}]};
 }
 r.progression=copie.progression;return {ok:true};
}
function papSouplesseProgressionModifierRetouche(r,id,ref,w,valeur){
 ref=papSouplesseProgressionReference(ref);const lecture=papSouplesseProgressionLireCalendrier(r,id),src=papSouplesseProgressionSource(r,ref);
 if(!lecture?.ok||ref.seanceId!==id||!Number.isSafeInteger(w)||w<2||w>lecture.semaines||src.etat!=='renseigne'||(valeur!==null&&!papSouplesseProgressionValeurValide(src.spec,valeur)))throw Error('Cellule non modifiable.');
 const p=papProgressionCopie(r,papSouplesseEstCanonique),q=papProgressionSeance(p,id),cal=q.calendrier,k=papSouplesseProgressionCle(ref);
 const rest=cal.retouches.filter(t=>t.semaine!==w||papSouplesseProgressionCle(t.reference)!==k);
 if(valeur!==null)rest.push({reference:ref,semaine:w,valeur,signatureSource:src.signature});
 if(JSON.stringify(rest)===JSON.stringify(cal.retouches))return false;
 cal.retouches=rest;q.retenueCalendrier=null;
 const a=papSouplesseProgressionLireCalendrier({...r,progression:p},id);if(!a?.ok)throw Error(a?.problemes.flatMap(x=>x.manquants).join(' ')||'Calendrier indisponible.');
 r.progression=p;return true;
}
function papSouplesseProgressionRetenirCalendrier(r,id){
 const a=papSouplesseProgressionLireCalendrier(r,id);if(!a?.ok||papSouplesseProgressionInitiales(r).some(x=>x.id===id||x.id===null))throw Error('Calendrier ou initiales à vérifier.');
 if(a.source==='souhaitee'){const initial=a.semaine[0],bad=a.semaine.find(d=>papDureeProjectionDiscordante(d.calculDuree,d.dureeSouhaitee,initial.calculDuree,initial.dureeSouhaitee));if(bad)throw Error('S'+bad.semaine+' : durée souhaitée insuffisante ; corriger les cibles ou la retouche.');}
 const p=papProgressionCopie(r,papSouplesseEstCanonique),q=papProgressionSeance(p,id),cal=q.calendrier;
 q.retenueCalendrier=JSON.stringify([cal.contexte,cal.base,cal.retouches]);r.progression=p;return true;
}
function papSouplesseProgressionEffacerCalendrier(r,id){
 const p=papProgressionCopie(r,papSouplesseEstCanonique),q=papProgressionSeance(p,id);if(!q?.calendrier)return false;delete q.calendrier;q.retenueCalendrier=null;r.progression=p;return true;
}
function papSouplesseProgressionGlobal(r){
 const h=papProgressionSemaines(papSouplesseProgressionPlan(r)?.horizon);if(!h.ok||r.exclu)return {semaines:0,lignes:[],seances:[]};
 const seances=r.seances.map(s=>({id:s.id,maintien:papSouplesseProgressionMaintien(r,s.id),cal:papSouplesseProgressionLireCalendrier(r,s.id)}));
 const lignes=Array.from({length:h.semaines},(_,i)=>{
   const detail=seances.map(s=>{if(s.maintien){const x=papSouplesseSeance(r,s.id),hebdo=papSouplesseProgressionTempsHebdo(r,s.id),f=Number(x.frequence.valeur);return {id:s.id,maintien:true,retenu:true,frequence:f,secondes:hebdo/f,hebdo,valeurs:[],...(papSouplesseDureePourProjection(r,s.id).estimee?{estimee:true}:{})};}
   if(!s.cal?.ok)return {id:s.id,hebdo:null,retenu:false};const w=s.cal.semaine[Math.min(i,s.cal.semaines-1)];return {...w,id:s.id,retenu:s.cal.retenu,apresEcheance:i>=s.cal.semaines};});
   const total=detail.every(x=>x.hebdo!==null)?detail.reduce((n,x)=>n+x.hebdo,0):null;
   return {semaine:i+1,detail,total,retenu:detail.every(x=>x.retenu)?total:null};
 });return {semaines:h.semaines,seances,lignes};
}
