// 7.2b — candidat de modèle du Progressif. Aucun DOM, calcul de calendrier
// ou décision clinique. Le seul état métier est r.progression.
// Les sources restent dans le canonique. Les captures 4e.4 sont des preuves techniques.
const PAP_PROGRESSION_VERSION = 1;
function papProgressionPlan(r) {
  if (!papRenfoEstCanonique(r)) throw new Error('État canonique requis');
  const p = r.progression;
  if (p === undefined) return null;
  if (!p || p.version !== PAP_PROGRESSION_VERSION || !Array.isArray(p.seances)) throw new Error('Version ou structure du Progressif inconnue');
  return p;
}
function papProgressionCopie(r) {
  return structuredClone(papProgressionPlan(r) || {version:PAP_PROGRESSION_VERSION,horizon:null,seances:[]});
}
function papProgressionCle(ref) { return JSON.stringify(papRenfoProgressionReference(ref)); }
function papProgressionSeance(p,id,creer=false) {
  let s=p.seances.find(x=>x.seanceId===id);
  if (!s && creer) { s={seanceId:id,cibles:[],sources:null,aReexaminer:false,retenueObjectifs:null,retenueCalendrier:null}; p.seances.push(s); }
  return s;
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
  if(s.retenueObjectifs||s.retenueCalendrier){s.aReexaminer=true;s.retenueObjectifs=null;s.retenueCalendrier=null;}
  if(valeur)s.consignes=valeur;else delete s.consignes;
  if(!s.cibles.length&&!s.calendrier&&!s.consignes)p.seances=p.seances.filter(x=>x!==s);
  r.progression=p;return true;
}
function papProgressionCalendrierCaduc(s) {
  if(s.calendrier) s.calendrier.aReexaminer=true;
  s.retenueCalendrier=null;
}
function papProgressionInvalider(s) { s.aReexaminer=true; s.retenueObjectifs=null; papProgressionCalendrierCaduc(s); }
function papProgressionHorizon(r,horizon) {
  if (!horizon || !Number.isSafeInteger(horizon.valeur) || horizon.valeur<1 || !['semaines','mois'].includes(horizon.unite)) throw new Error('Horizon invalide');
  const p=papProgressionCopie(r), h={valeur:horizon.valeur,unite:horizon.unite};
  if (JSON.stringify(p.horizon)===JSON.stringify(h)) return false;
  if (p.horizon!==null) for (const s of p.seances) papProgressionInvalider(s);
  p.horizon=h; r.progression=p; return true;
}
// Effacement volontaire de la durée seule : mêmes invalidations qu'un changement.
function papProgressionEffacerHorizon(r) {
  const p=papProgressionCopie(r);
  if(p.horizon===null)return false;
  for(const s of p.seances)papProgressionInvalider(s);
  p.horizon=null;r.progression=p;return true;
}
// Les cibles numériques respectent les limites techniques du registre, non des doses cliniques.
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
  if (r.etat==='desactive'||p.portee==='commun'||!['renseigne','non_renseigne'].includes(source.etat)) throw new Error('Source indisponible pour une cible individuelle');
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
    if (s.retenueObjectifs) papProgressionInvalider(s); else papProgressionCalendrierCaduc(s);
    if (i<0) s.cibles.push(c); else s.cibles[i]=c;
    touches.add(s);
  }
  if (!touches.size) return false;
  for (const s of touches) {
    if (s.sources&&papRenfoProgressionComparerSources(r,s.sources).aReexaminer) papProgressionInvalider(s);
    s.sources=papProgressionCapture(r,s);
  }
  r.progression=p; return true;
}
function papProgressionSupprimerCible(r,ref) {
  const p=papProgressionCopie(r), cle=papProgressionCle(ref), s=papProgressionSeance(p,ref.seanceId);
  if (!s||!s.cibles.some(c=>papProgressionCle(c.reference)===cle)) return false;
  if (s.sources&&papRenfoProgressionComparerSources(r,s.sources).aReexaminer) papProgressionInvalider(s);
  if (s.retenueObjectifs) papProgressionInvalider(s); else papProgressionCalendrierCaduc(s);
  s.cibles=s.cibles.filter(c=>papProgressionCle(c.reference)!==cle);
  if (!s.cibles.length&&!s.calendrier&&!s.consignes) p.seances=p.seances.filter(x=>x!==s); else s.sources=papProgressionCapture(r,s);
  r.progression=p; return true;
}
// À appeler depuis les mutations réelles, pas depuis le rendu. L'invalidation
// est persistante dans la consultation : retour à une ancienne valeur != retenue.
function papProgressionObserverSources(r) {
  const p=papProgressionPlan(r); if (!p) return false;
  let change=false;
  for (const s of p.seances) {
    const diff=c=>c&&papRenfoProgressionComparerSources(r,c).aReexaminer;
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
  const aReexaminer=s.aReexaminer||r.etat==='desactive'||!initiale||!!(s.sources&&papRenfoProgressionComparerSources(r,s.sources).aReexaminer);
  return {consignes:s.consignes??'',statut:aReexaminer?'a_reexaminer':s.retenueObjectifs?'retenu':'en_preparation',cibles,
    calendrier:papProgressionLireCalendrier(r,id),
    retenueObjectifs:structuredClone(s.retenueObjectifs),
    initialePrescriptible:!!initiale&&papRenfoSeancePrescriptible(r,initiale)};
}
// Retenue volontaire des objectifs, sans publication de calendrier.
function papProgressionRetenirObjectifs(r,id,references=null) {
  const p=papProgressionCopie(r), s=papProgressionSeance(p,id);
  if (!s||!p.horizon||!s.cibles.length||r.etat==='desactive') throw new Error('Objectifs non disponibles');
  const selection=references===null?s.cibles:papProgressionSelection(s,references);
  for (const c of selection) {
    const {reference,...choix}=c; papProgressionNormaliserCible(r,reference,choix);
    const v=papProgressionVerifierObjectif(r,p.horizon,c);if(!v.ok)throw new Error(v.code);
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
function papProgressionTravailPresent(r) { const p=papProgressionPlan(r); return !!p&&(p.horizon!==null||p.seances.some(s=>s.cibles.length||s.calendrier||s.consignes)); }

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
  if(!s||!p.horizon||r.etat==='desactive')throw new Error('Calcul indisponible');
  const selection=references===null?s.cibles:papProgressionSelection(s,references);
  if(!selection.length)throw new Error('Aucune cible');
  for(const c of selection){
    const source=papRenfoProgressionLireSource(r,c.reference);
    if(source.etat!=='renseigne')throw new Error('Départ indisponible');
  }
  return {horizon:structuredClone(p.horizon),cibles:structuredClone(selection),sources:papRenfoProgressionCapturerSources(r,selection.map(c=>c.reference))};
}
// Publication transactionnelle de valeurs déjà calculées, après contrôle
// structurel. Ne prouve pas leur exactitude arithmétique (contrat 7.3).
function papProgressionPublierCalendrier(r,id,contexte,semaines,lignes,mode){
  if(mode==='annuler')return false;
  const p=papProgressionCopie(r),s=papProgressionSeance(p,id);
  if(!s||!contexte||!Array.isArray(contexte.cibles)||!contexte.cibles.length)throw new Error('Contexte invalide');
  const courant=papProgressionContexteCalcul(r,id,contexte.cibles.map(c=>c.reference));
  if(JSON.stringify(courant)!==JSON.stringify(contexte))throw new Error('Contexte de calcul caduc');
  if(!Number.isSafeInteger(semaines)||semaines<1||(p.horizon.unite==='semaines'&&semaines!==p.horizon.valeur))throw new Error('Nombre de semaines invalide');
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
  s.calendrier={semaines,base,retouches:mode==='conserver'?structuredClone(anciennes):[],sources:courant.sources,
    contexte:courant,aReexaminer:false,dureeInitiale:papProgressionSignatureDuree(r,id),bilanAReexaminer:false};
  s.retenueCalendrier=null;
  r.progression=p;return true;
}
function papProgressionRetoucheCompatible(cal,t){return t.semaine>=2&&t.semaine<=cal.semaines&&cal.base.some(l=>papProgressionCle(l.reference)===papProgressionCle(t.reference));}
function papProgressionLireCalendrier(r,id){
  const p=papProgressionPlan(r),s=p&&papProgressionSeance(p,id),cal=s?.calendrier;
  if(!cal)return null;
  const c=structuredClone(cal);
  c.aReexaminer=c.aReexaminer||r.etat==='desactive'||papRenfoProgressionComparerSources(r,c.sources).aReexaminer;
  c.bilanAReexaminer=c.bilanAReexaminer||!r.seances.some(x=>x.id===id)||c.dureeInitiale!==papProgressionSignatureDuree(r,id);
  c.lignes=c.base.map(l=>({reference:l.reference,depart:papRenfoProgressionLireSource(r,l.reference),valeurs:l.valeurs.map((v,i)=>{
    const t=c.retouches.find(t=>t.semaine===i+2&&papProgressionCle(t.reference)===papProgressionCle(l.reference));
    return {semaine:i+2,valeur:t?t.valeur:v,personnalisee:!!t};
  })}));
  c.retouchesHorsCalendrier=c.retouches.filter(t=>!papProgressionRetoucheCompatible(c,t));
  c.retouchesSansCibleDisponible=c.retouches.filter(t=>!s.cibles.some(x=>papProgressionCle(x.reference)===papProgressionCle(t.reference))||!['renseigne','non_renseigne'].includes(papRenfoProgressionLireSource(r,t.reference).etat));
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
  if(!cal||r.etat==='desactive'||!Number.isSafeInteger(semaine)||semaine<2||semaine>cal.semaines||!cal.base.some(l=>papProgressionCle(l.reference)===cle)||!s.cibles.some(c=>papProgressionCle(c.reference)===cle)||!['renseigne','non_renseigne'].includes(papRenfoProgressionLireSource(r,ref).etat))throw new Error('Cellule non modifiable');
  if(ref.seanceId!==id)throw new Error('Cellule hors séance');
  papProgressionValeurCible(ref.parametre,valeur,r,ref);
  const i=cal.retouches.findIndex(t=>t.semaine===semaine&&papProgressionCle(t.reference)===cle);
  if(i>=0&&cal.retouches[i].valeur===valeur)return false;
  const t={reference:ref,semaine,valeur};
  if(i<0)cal.retouches.push(t);else cal.retouches[i]=t;
  if(ref.parametre==='exercice.variante'&&!papRenfoProgressionVariantesCompatibles(r,id,papProgressionVariantesSemaine(cal,semaine)))throw new Error('Collision de variantes');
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
  if(!s.cibles.length&&!s.consignes)p.seances=p.seances.filter(x=>x!==s);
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
function papProgressionVariantesSemaine(cal,w){
  return cal.base.filter(l=>l.reference.parametre==='exercice.variante').map(l=>({reference:l.reference,valeur:cal.retouches.find(t=>t.semaine===w&&papProgressionCle(t.reference)===papProgressionCle(l.reference))?.valeur??l.valeurs[w-2]}));
}
