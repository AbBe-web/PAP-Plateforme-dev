// 7.3b-1 : aperçus descriptifs, sans décision clinique, sans mutation du canonique.
// Ce module réutilise les calculs existants. Les retenues sont explicites ;
// aucun producteur documentaire n’est raccordé ici.
// R3 : toutes les séances physiques actives, même sans cible, sont vérifiées.
// Ne pas confondre aperçu arithmétique (lecture pure) et calendrier enregistré.
function papRenfoCalendrierInitiales(r){
  if(!papRenfoEstCanonique(r)||r.etat==='desactive')return [];
  return r.seances.map(s=>{
    const v=papRenfoVerifierSeance(r,s.id),source=papProgressionSourceDuree(r,s.id);
    const manquants=[...v.manquants];
    if(!source.mode&&!manquants.includes(source.motif))manquants.push(source.motif);
    if(!manquants.length&&!papRenfoSeancePrescriptible(r,s))manquants.push('retenue_initiale_requise');
    return {id:s.id,manquants};
  }).filter(x=>x.manquants.length);
}
function papRenfoProgressionGenererCalendrier(r,id,references=null,mode) {
  if(mode==='annuler')return {ok:false,annule:true};
  if(papRenfoProgressionMaintien(r,id))return {ok:false,problemes:[{code:'seance_maintenue'}]};
  const initiales=papRenfoCalendrierInitiales(r);
  if(initiales.length)return {ok:false,problemes:initiales.map(x=>({code:x.manquants[0],seanceId:x.id}))};
  if(papRenfoProgressionHorizonsManquants(r).length)return {ok:false,problemes:[{code:'horizon_invalide'}]};
  const g=papRenfoProgressionCalculerCalendrier(r,id,references);
  if(!g.ok)return g;
  // L'appelant ne fournit pas de valeurs arbitraires au stockage de référence.
  const travail=structuredClone(r);
  papProgressionPublierCalendrier(travail,id,g.contexte,g.semaines,g.lignes,mode);
  if(papProgressionModeDuree(travail,id)==='souhaitee'){
    const initial=papRenfoProgressionProjeterSemaine(travail,id,1);
    for(let w=2;w<=g.semaines;w++){
      const x=papRenfoProgressionProjeterSemaine(travail,id,w,{references:g.lignes.map(l=>l.reference)});
      if(x.ok&&papDureeProjectionDiscordante(x.calcul,Number(x.dureeSouhaitee)*60,initial.calcul,Number(initial.dureeSouhaitee)*60))return {ok:false,problemes:[{code:'duree_projection_discordante',seanceId:id,semaine:w,desired:Number(x.dureeSouhaitee)*60,total:x.calcul.total,estimated:x.calcul.estimated}]};
    }
  }
  r.progression=travail.progression;return g;
}
function papRenfoProgressionAppliquerValeur(s,ref,valeur,r) {
  const p=PAP_RENFO_PROGRESSION_REGISTRE[ref.parametre];
  papProgressionValeurCible(ref.parametre,valeur,r,ref);
  if(p.portee==='seance') {
    if(p.champ==='intensite')s.intensite=valeur;
    else s[p.champ].valeur=String(valeur);
  } else if(p.portee==='organisation') s.organisation[p.champ]=String(valeur);
  else if(p.portee==='exercice') {
    const e=s.exercices.find(e=>e.occurrenceId===ref.occurrenceId);
    if(!e)throw new Error('Occurrence indisponible');
    if(p.id==='exercice.variante'){
      if(e.id!==valeur){e.id=valeur;delete e.varianteAutorisee;}
    }else e.dosage[p.champ]=String(valeur);
  } else throw new Error('Portée non projetable');
}
function papRenfoProgressionProjeterSemaine(r,id,semaine,options={}) {
  const non=(code)=>({ok:false,code,seanceId:id,semaine});
  if(!papRenfoEstCanonique(r)||r.etat==='desactive')return non('composante_indisponible');
  const p=papProgressionPlan(r), initiale=r.seances.find(s=>s.id===id);
  if(!initiale)return non('seance_absente');
  if(!Number.isSafeInteger(semaine)||semaine<1)return non('semaine_invalide');
  if(semaine>1){const h=papProgressionSemaines(p?.horizon);if(!h.ok||semaine>h.semaines)return non('semaine_hors_horizon');}
  const plan=p&&papProgressionSeance(p,id);
  const cal=plan?.calendrier;
  const demandee=semaine,locale=papRenfoProgressionSemainesSeance(r,id);
  if(p?.horizonsParSeanceRenfo&&semaine>1&&!options.initialeSeule&&!papRenfoProgressionMaintien(r,id)&&plan?.cibles.length&&!locale.ok)return non('horizon_invalide');
  if(p?.horizonsParSeanceRenfo&&locale.ok)semaine=Math.min(semaine,locale.semaines);
  const stable=semaine===1||options.initialeSeule===true||papRenfoProgressionMaintien(r,id)||(!plan?.cibles.length&&(!cal||!!plan?.exercicesExclus?.length&&cal.base.every(l=>plan.exercicesExclus.includes(l.reference.occurrenceId))));
  const source=papProgressionSourceDuree(r,id);
  if(!stable&&!source.mode&&source.motif!=='duree_initiale_absente')return non(source.motif);
  const s=structuredClone(initiale);
  // Vue isolée : jamais de fausse signature de durée retenue ni de mutation.
  const vue={...r,seances:[s]};delete vue.progression;
  let bilanAReexaminer=false,retouchesHorsCalendrier=[],valeursProjetees=[];
  if(!stable){
    if(!cal)return non('calendrier_absent');
    if(cal.aReexaminer||papRenfoProgressionComparerSources(r,cal.sources).aReexaminer)return non('calendrier_a_reexaminer');
    // Une modification de la durée retenue initiale n'impose pas un nouveau
    // calcul des paliers : l'aperçu temporel est dérivé à nouveau et signalé.
    bilanAReexaminer=cal.bilanAReexaminer||cal.dureeInitiale!==papProgressionSignatureDuree(r,id);
    if(semaine>cal.semaines)return non('semaine_hors_calendrier');
    // Une sélection partielle ne vaut pas projection de toutes les cibles.
    const selection=options.references==null?plan.cibles:papProgressionSelection(plan,options.references);
    const actives=selection.filter(c=>['renseigne','non_renseigne'].includes(papRenfoProgressionLireSource(r,c.reference).etat));
    if(!selection.length||actives.length!==selection.length||(!options.references&&actives.length!==cal.base.length)||actives.some(c=>!cal.base.some(l=>papProgressionCle(l.reference)===papProgressionCle(c.reference))))return non('calendrier_partiel');
    if(JSON.stringify(papRenfoProgressionHorizonSeance(r,id))!==JSON.stringify(cal.contexte.horizon)||(papProgressionModeDuree(r,id)??null)!==(cal.contexte.modeDuree??null)||selection.some(c=>!papProgressionParametreAutorise(r,c.reference)))return non('calendrier_a_reexaminer');
    // Ne pas reconstruire toutes les semaines pour lire une seule cellule.
    const retouches=new Map(cal.retouches.filter(t=>t.semaine===semaine&&papProgressionRetoucheCompatible(cal,t,r,id)).map(t=>[papProgressionCle(t.reference),t.valeur]));
    const cles=new Set(actives.map(c=>papProgressionCle(c.reference)));
    for(const l of cal.base.filter(l=>cles.has(papProgressionCle(l.reference)))){
      if(papRenfoProgressionLireSource(r,l.reference).etat!=='renseigne')return non('depart_indisponible');
      const cle=papProgressionCle(l.reference);
      const valeur=retouches.has(cle)?retouches.get(cle):l.valeurs[semaine-2];
      if(l.reference.parametre==='exercice.variante'&&!papRenfoProgressionChoix(l.reference.parametre,r,l.reference).includes(valeur))return non('variante_indisponible');
      papRenfoProgressionAppliquerValeur(s,l.reference,valeur,r);
      valeursProjetees.push({reference:structuredClone(l.reference),valeur,personnalisee:retouches.has(cle)});
    }
    for(const t of cal.retouches.filter(t=>t.ponctuelle&&t.semaine===semaine&&papProgressionRetoucheCompatible(cal,t,r,id))){
      if(cles.has(papProgressionCle(t.reference)))continue;
      if(plan.cibles.some(c=>papProgressionCle(c.reference)===papProgressionCle(t.reference)))continue; // une cible non sélectionnée ne devient pas active par une retouche
      papRenfoProgressionAppliquerValeur(s,t.reference,t.valeur,r);valeursProjetees.push({reference:structuredClone(t.reference),valeur:t.valeur,personnalisee:true,ponctuelle:true});
    }
    if(!papRenfoProgressionVariantesCompatibles(r,id,valeursProjetees))return non('collision_variantes');
    retouchesHorsCalendrier=structuredClone(cal.retouches.filter(t=>!papProgressionRetoucheCompatible(cal,t,r,id)));
    s.dureeCalculeeRetenue=null;s.statut='brouillon';
  }
  return papRenfoProgressionBilanProjection(r,initiale,vue,s,demandee,{stable,bilanAReexaminer,retouchesHorsCalendrier,valeursProjetees,dureeCalculee:options.dureeCalculee===true});
}
// Calcul partagé de l'aperçu hebdomadaire et de l'objectif final.
function papRenfoProgressionBilanProjection(r,initiale,vue,s,semaine,{stable,bilanAReexaminer=false,retouchesHorsCalendrier=[],valeursProjetees=[],dureeCalculee=false}){
  const id=s.id;
  // Vue dérivée uniquement : une autorisation devenue incompatible ne doit
  // jamais être restituée comme applicable à la semaine projetée.
  const variantes=valeursProjetees.filter(v=>v.reference.parametre==='exercice.variante');
  if(variantes.length)for(const e of s.exercices)if(e.varianteAutorisee!==undefined&&papRenfoAutorisationVariante(s,e).etat!=='renseignee')delete e.varianteAutorisee;
  const calcul=papRenfoCalculDuree(vue,id);
  const dureeSouhaitee=papRenfoValeurSeance(vue,id,'duree').valeur;
  const source=papProgressionSourceDuree(r,id),mode=source.mode,derivee=!stable&&mode==='calculee';
  if(!stable&&!mode&&source.motif!=='duree_initiale_absente')return {ok:false,code:source.motif,seanceId:id,semaine};
  if(!stable&&dureeCalculee&&!derivee)return {ok:false,code:'source_duree_incompatible',seanceId:id,semaine};
  const exacte=calcul.complete&&papRenfoTempsValide(calcul.total);
  const ligne=papRenfoBilanLigne(vue,s,stable?papRenfoDureePourProjection(r,id):derivee?(exacte?{valeur:String(calcul.total/60),secondes:calcul.total,...(calcul.estimated?{estimee:true}:{})}:{valeur:''}):{valeur:dureeSouhaitee});
  if(derivee&&exacte)ligne.sourceDuree='calculee_projetee';
  const {retenue,...bilan}=ligne;
  const ecart=calcul.complete&&papRenfoTempsValide(Number(dureeSouhaitee)*60)?calcul.total-Number(dureeSouhaitee)*60:null;
  return {ok:true,seanceId:id,semaine,stable,bilan,dureeSouhaitee,calcul,ecartSecondes:ecart,
    jours:[...s.jours],coherenceJours:papRenfoCoherenceJours(papRenfoValeurSeance(vue,id,'frequence').valeur,s.jours),
    initialePrescriptible:papRenfoSeancePrescriptible(r,initiale),
    bilanAReexaminer,retouchesHorsCalendrier,valeursProjetees,...(variantes.length?{variantesProjetees:variantes.map(v=>{const e=s.exercices.find(e=>e.occurrenceId===v.reference.occurrenceId);return {occurrenceId:e.occurrenceId,id:e.id,dosage:structuredClone(e.dosage),...(e.varianteAutorisee!==undefined?{varianteAutorisee:structuredClone(e.varianteAutorisee)}:{})};})}: {})};
}

function papRenfoProgressionBilanSemaine(r,semaine) {
  if(!papRenfoEstCanonique(r))throw new Error('État canonique requis');
  if(r.etat==='desactive')return {ok:false,exclu:true,semaine,seances:[],travail:papRenfoBilanTotal([]),retenues:papRenfoBilanTotal([]),seancesRetenues:[]};
  const seances=r.seances.map(s=>papRenfoProgressionProjeterSemaine(r,s.id,semaine));
  // Une ligne indisponible interdit un faux total ; les autres restent lisibles.
  const lignes=seances.map(s=>s.ok?s.bilan:{frequence:null,volumeSecondes:null});
  const retenues=r.seances.filter(s=>papRenfoSeancePrescriptible(r,s)).map(s=>{
    const ret=papRenfoProgressionLireRetenue(r,s.id);
    if(semaine===1||!ret.objectifsValides)return papRenfoProgressionProjeterSemaine(r,s.id,semaine,{initialeSeule:true});
    if(!ret.calendrierValide)return {ok:false,code:'objectifs_sans_calendrier_retenu',seanceId:s.id};
    return papRenfoProgressionProjeterSemaine(r,s.id,semaine,{references:ret.calendrier.references,dureeCalculee:ret.calendrier.dureeCalculee});
  });
  return {ok:seances.every(s=>s.ok),exclu:false,semaine,seances,travail:papRenfoBilanTotal(lignes),
    retenues:papRenfoBilanTotal(retenues.map(s=>s.ok?s.bilan:{frequence:null,volumeSecondes:null})),seancesRetenues:retenues};
}

// Jeton technique de retenue : aucune copie éditable de la prescription.
function papProgressionSignatureCalendrier(cal){
  return JSON.stringify([cal.semaines,cal.base,cal.retouches,cal.contexte,cal.dureeInitiale,cal.origine??'calcule']);
}
// Retenir le calendrier existant, éventuellement réexaminé manuellement.
// Transaction : un échec ne publie ni retenue ni calendrier modifié.
function papRenfoProgressionRetenirCalendrier(r,id,{reexaminer=false,dureeCalculee=false}={}){
  const p=papProgressionCopie(r),s=papProgressionSeance(p,id),cal=s?.calendrier;
  if(!cal||papRenfoProgressionMaintien(r,id)||r.etat==='desactive'||typeof reexaminer!=='boolean'||typeof dureeCalculee!=='boolean')throw new Error('Calendrier indisponible');
  if(papRenfoCalendrierInitiales(r).some(x=>x.id===id))throw Error('Séance initiale à compléter ou retenir en Détaillée.');
  const mode=papProgressionModeDuree(r,id);if(!mode)throw Error('Source de durée à préciser en Détaillée.');if(dureeCalculee&&mode!=='calculee')throw Error('Source de durée incompatible');dureeCalculee=mode==='calculee';
  if((mode??null)!==(cal.contexte.modeDuree??null))throw Error('Source de durée modifiée : recalculer le calendrier.');
  const horizon=papRenfoProgressionHorizonSeance(r,id),h=papProgressionSemaines(horizon);
  if(!h.ok||h.semaines!==cal.semaines)throw new Error('Horizon incompatible avec les cellules du calendrier');
  const refs=cal.base.map(l=>l.reference),selection=papProgressionSelection(s,refs);
  const courant=papProgressionContexteCalcul(r,id,refs);
  for(const c of selection){const v=papProgressionVerifierObjectif(r,horizon,c);if(!v.ok)throw new Error(v.code);if((c.fenetre&&c.fenetre.fin>h.semaines)||(c.semaineChangement&&c.semaineChangement>h.semaines))throw new Error('fenetre_incompatible');}
  const caduc=cal.aReexaminer||cal.bilanAReexaminer||cal.dureeInitiale!==papProgressionSignatureDuree(r,id)||JSON.stringify(courant)!==JSON.stringify(cal.contexte);
  if(caduc&&!reexaminer)throw new Error('Réexamen explicite requis');
  // Une base issue du stockage brut n'est pas une preuve de calcul.
  // Un calendrier réexaminé est une personnalisation volontaire, pas un calcul certifié.
  if(!reexaminer&&cal.origine!=='reexamine'){
    const g=papRenfoProgressionCalculerCalendrier(r,id,refs);
    if(!g.ok||JSON.stringify(g.lignes)!==JSON.stringify(cal.base))throw new Error('Base de calcul non confirmée : réexamen explicite requis');
  }
  for(const l of cal.base){
    if(l.valeurs.length!==h.semaines-1)throw new Error('Calendrier incomplet');
    for(const v of l.valeurs)papProgressionValeurCible(l.reference.parametre,v,r,l.reference);
  }
  for(const t of cal.retouches.filter(t=>papProgressionRetoucheCompatible(cal,t,r,id)))papProgressionValeurCible(t.reference.parametre,t.valeur,r,t.reference);
  if(reexaminer){cal.origine='reexamine';cal.contexte=courant;cal.sources=courant.sources;}
  cal.aReexaminer=false;cal.bilanAReexaminer=false;cal.dureeInitiale=papProgressionSignatureDuree(r,id);
  const vue={...r,progression:p};
  const problemes=cal.retouches.filter(t=>!papProgressionRetoucheCompatible(cal,t,r,id)).map(t=>({code:'retouche_hors_calendrier_conservee',reference:structuredClone(t.reference),semaine:t.semaine}));
  for(const t of cal.retouches.filter(t=>papProgressionRetoucheCompatible(cal,t,r,id))){
    const c=selection.find(c=>papProgressionCle(c.reference)===papProgressionCle(t.reference));
    if(c?.fenetre&&(t.semaine<c.fenetre.debut||t.semaine>c.fenetre.fin))problemes.push({code:'retouche_hors_fenetre',reference:structuredClone(t.reference),semaine:t.semaine});
  }
  const variantesPrecedentes=new Map(r.seances.find(s=>s.id===id).exercices.map(e=>[e.occurrenceId,e.id]));
  for(let w=2;w<=cal.semaines;w++){
    const projection=papRenfoProgressionProjeterSemaine(vue,id,w,{references:refs,dureeCalculee});
    if(!projection.ok)throw new Error(projection.code);
    if(dureeCalculee&&projection.bilan.dureeSecondes===null)throw new Error('duree_exacte_indisponible');
    if(!dureeCalculee){const ini=papRenfoProgressionProjeterSemaine(vue,id,1);if(papDureeProjectionDiscordante(projection.calcul,Number(projection.dureeSouhaitee)*60,ini.calcul,Number(ini.dureeSouhaitee)*60))throw Error('S'+w+' : durée souhaitée insuffisante ; corriger les cibles ou la retouche, ou choisir la durée issue des exercices en Détaillée.');}
    for(const v of projection.variantesProjetees??[]){
      const depart=variantesPrecedentes.get(v.occurrenceId);
      if(depart!==v.id)problemes.push({code:'changement_variante_a_examiner',reference:{seanceId:id,parametre:'exercice.variante',occurrenceId:v.occurrenceId},semaine:w,depart,valeur:v.id});
      variantesPrecedentes.set(v.occurrenceId,v.id);
    }
    if(projection.coherenceJours.depassement)problemes.push({code:'jours_indicatifs_incoherents',semaine:w});
    if(w===cal.semaines)for(const v of projection.valeursProjetees){
      const c=selection.find(c=>papProgressionCle(c.reference)===papProgressionCle(v.reference));
      if(c&&Object.hasOwn(c,'cible')&&v.valeur!==c.cible)problemes.push({code:'cible_finale_differente',reference:v.reference,valeur:v.valeur,cible:c.cible});
    }
  }
  // Conservation de toutes les cibles, seules les lignes explicitement choisies
  // pour le calendrier entrent dans sa retenue. Les orphelins restent du travail.
  s.sources=papProgressionCapture(r,s);s.aReexaminer=false;
  s.retenueObjectifs={references:structuredClone(refs),sources:courant.sources};
  s.retenueCalendrier={references:structuredClone(refs),signature:papProgressionSignatureCalendrier(cal),dureeCalculee};
  r.progression=p;return {ok:true,problemes,partiel:refs.length!==s.cibles.length};
}
// Examen avant clic de retenue : mêmes gardes et avertissements, sans
// publication. Ne jamais appeler la mutation de retenue depuis le rendu.
function papRenfoProgressionExaminerCalendrier(r,id,options={}){
  return papRenfoProgressionRetenirCalendrier(structuredClone(r),id,options);
}
// Lecture de retenue sans mutation. Les gardes de la séance initiale restent
// distinctes de la retenue du plan et ne déclenchent aucun recalcul.
function papRenfoProgressionLireRetenue(r,id){
  const p=papProgressionPlan(r),s=p&&papProgressionSeance(p,id),initiale=r.seances.find(x=>x.id===id);
  const disponible=!!initiale&&papRenfoSeancePrescriptible(r,initiale);
  const obj=s?.retenueObjectifs,cal=s?.calendrier,ret=s?.retenueCalendrier;
  const mode=papProgressionModeDuree(r,id);
  const objectifsValides=!!obj&&r.etat!=='desactive'&&(!s.modeDuree||s.modeDuree===mode)&&obj.references.every(ref=>papProgressionParametreAutorise(r,ref))&&!papRenfoProgressionComparerSources(r,obj.sources).aReexaminer;
  const calendrierValide=objectifsValides&&!papRenfoCalendrierInitiales(r).some(x=>x.id===id)&&!!mode&&!s.aReexaminer&&!!ret&&!!cal&&mode===(cal.contexte.modeDuree??null)&&ret.dureeCalculee===(mode==='calculee')&&!cal.aReexaminer&&!cal.bilanAReexaminer&&cal.dureeInitiale===papProgressionSignatureDuree(r,id)&&ret.signature===papProgressionSignatureCalendrier(cal)&&JSON.stringify(papRenfoProgressionHorizonSeance(r,id))===JSON.stringify(cal.contexte.horizon)&&!papRenfoProgressionComparerSources(r,cal.sources).aReexaminer;
  return {initialePrescriptible:disponible,objectifsValides,calendrierValide:!!calendrierValide,
    objectifs:objectifsValides?structuredClone(obj.references):[],calendrier:calendrierValide?structuredClone(ret):null};
}
// Aperçu sur demande : calcul transitoire dans une copie, aucun calendrier
// publié, aucune retouche existante écrasée. Sans source fiable, pas de faux total.
function papRenfoProgressionApercuFinal(r,{convertirMois=false}={}){
  const p=papProgressionPlan(r);
  if(!p?.horizon||r.etat==='desactive'||papRenfoProgressionHorizonsManquants(r).length)return {ok:false,code:'plan_indisponible'};
  // Les cibles simples décrivent un état final, sans semaine de changement
  // inventée et sans conversion mois/semaines. Pas de calendrier, même caché.
  const actifs=p.seances.filter(s=>r.seances.some(x=>x.id===s.seanceId));
  const direct=actifs.every(s=>!s.calendrier&&s.cibles.every(c=>c.methode==='cible'&&!c.fenetre&&!c.semaineChangement));
  if(direct){
    const seances=r.seances.map(initiale=>{
      const id=initiale.id,plan=papProgressionSeance(p,id),s=structuredClone(initiale),vue={...r,seances:[s]};delete vue.progression;
      const valeursProjetees=[];
      for(const c of (papRenfoProgressionMaintien(r,id)?[]:plan?.cibles??[])){
        const src=papRenfoProgressionLireSource(r,c.reference),controle=papProgressionVerifierObjectif(r,papRenfoProgressionHorizonSeance(r,id),c);
        if(!controle.ok||src.etat!=='renseigne')return {ok:false,code:controle.ok?'depart_indisponible':controle.code,seanceId:id,semaine:null};
        papRenfoProgressionAppliquerValeur(s,c.reference,c.cible,r);
        valeursProjetees.push({reference:structuredClone(c.reference),valeur:c.cible,personnalisee:false});
      }
      if(!papRenfoProgressionVariantesCompatibles(r,id,valeursProjetees))return {ok:false,code:'collision_variantes',seanceId:id,semaine:null};
      const stable=!valeursProjetees.length;
      if(!stable){s.dureeCalculeeRetenue=null;s.statut='brouillon';}
      return papRenfoProgressionBilanProjection(r,initiale,vue,s,null,{stable,valeursProjetees});
    });
    const final={ok:seances.every(s=>s.ok),seances,travail:papRenfoBilanTotal(seances.map(s=>s.ok?s.bilan:{frequence:null,volumeSecondes:null}))};
    return {ok:final.ok,nature:'objectifs',horizon:structuredClone(p.horizon),semaines:p.horizon.unite==='semaines'?p.horizon.valeur:null,approximatif:false,problemes:[],initial:papRenfoProgressionBilanSemaine(r,1),final};
  }
  // Si le calcul a besoin de semaines et l'horizon est en mois, la conversion
  // doit être explicitement demandée (ou déjà matérialisée par un calendrier).
  if(!convertirMois&&actifs.some(s=>s.cibles.length&&!s.calendrier&&papRenfoProgressionHorizonSeance(r,s.seanceId)?.unite==='mois'))return {ok:false,code:'conversion_semaines_a_confirmer'};
  const h=papProgressionSemaines(p.horizon);
  if(!h.ok)return {ok:false,code:h.code};
  const vue=structuredClone(r),problemes=[];let echecCalcul=false;
  for(const s of vue.seances){
    const plan=papProgressionSeance(vue.progression,s.id);
    if(!plan?.cibles.length||plan.calendrier||papRenfoProgressionMaintien(vue,s.id))continue;
    const g=papRenfoProgressionCalculerCalendrier(vue,s.id);
    if(g.ok)papProgressionPublierCalendrier(vue,s.id,g.contexte,g.semaines,g.lignes);
    else echecCalcul=true;
    for(const d of g.problemes??[])problemes.push({...d,seanceId:s.id});
  }
  const final=papRenfoProgressionBilanSemaine(vue,h.semaines);
  // S1 peut être calculable même si l'objectif à une semaine est incompatible.
  return {ok:final.ok&&!echecCalcul,nature:'calendrier',horizon:structuredClone(p.horizon),semaines:h.semaines,approximatif:h.approximatif,problemes,initial:papRenfoProgressionBilanSemaine(r,1),final};
}

// 7.10b-3c — calendrier Endurance unique. Lignes calculées par le moteur commun,
// dosage hebdomadaire dérivé sur une copie de S1 par le calculateur Endurance.
// Aucune projection documentaire ou modification de S1 par ce module.
function papEnduranceCalendrierIds(e){return [...(e.exclu||e.seances[0].suspendue?[]:e.seances.filter(s=>s.frequence||s.duree||s.intensite||s.nom||s.notes||s.echauffement||s.rac||papEnduranceDetailPresent(s)||papEnduranceTypeBloc(s.blocs[0])||papEnduranceProgressionObjectifs(e,s.id).cibles.length).map(s=>s.id)),...(!e.exclu&&(papEnduranceNombre(e.objectifPas,50000,true)!==null||papEnduranceProgressionObjectifs(e,PAP_ENDURANCE_PROGRESSION_PAS).cibles.length)?[PAP_ENDURANCE_PROGRESSION_PAS]:[])];}
function papEnduranceCalendrierExclusions(e){return [...new Set([...(papEnduranceProgressionPlan(e)?.exclusionsEndurance||[]),...e.seances.filter(s=>papEnduranceProgressionMaintien(e,s.id)).map(s=>s.id)])];}
function papEnduranceCalendrierInclus(e,ref){const x=papEnduranceCalendrierExclusions(e);return !x.includes(ref.seanceId)&&!x.includes(ref.blocId);}
function papEnduranceCalendrierInclusion(e,id,inclus){
  if(e.exclu||typeof inclus!=='boolean'||!papEnduranceCalendrierIds(e).includes(id)&&!e.seances.some(s=>papEnduranceBlocsActifs(s).some(b=>b.id===id)))throw Error('Élément indisponible');
  const p=papProgressionCopie(e,papEnduranceEstCanonique),x=new Set(p.exclusionsEndurance||[]);if(inclus){x.delete(id);const q=papProgressionSeance(p,id);if(q)delete q.maintienEndurance;}else x.add(id);p.exclusionsEndurance=[...x];e.progression=p;papEnduranceCalendrierCaduc(e);
}
function papEnduranceCalendrierCibles(e){return papEnduranceCalendrierIds(e).flatMap(id=>papEnduranceProgressionObjectifs(e,id).cibles).filter(c=>papEnduranceCalendrierInclus(e,c.reference));}
function papEnduranceCalendrierContexte(e){
  const {progression,...initiale}=e;return JSON.stringify([initiale,progression?.horizon??null,papEnduranceCalendrierExclusions(e),papEnduranceCalendrierCibles(e),...(progression?.seances.some(q=>q.horizonSeance!=null)?[progression.seances.filter(q=>q.horizonSeance!=null).map(q=>[q.seanceId,q.horizonSeance])]:[])]);
}
function papEnduranceCalendrierLire(e){const c=papEnduranceProgressionPlan(e)?.calendrierEndurance;return c?{...c,aReexaminer:!!c.caduc||c.contexte!==papEnduranceCalendrierContexte(e)}:null;}
function papEnduranceCalendrierValeurValide(ref,spec,v){return !!spec&&(spec.type==='choix'?spec.choix.includes(v):typeof v==='number'&&Number.isFinite(v)&&v>=spec.min&&v<=spec.max&&(spec.type!=='entier'||Number.isSafeInteger(v))&&!(ref.parametre==='duree'&&v===0));}
function papEnduranceCalendrierAppliquer(e,ref,v){
  const k=ref.parametre;
  if(ref.seanceId===PAP_ENDURANCE_PROGRESSION_PAS){e.objectifPas=String(v);return;}
  const s=papEnduranceSeance(e,ref.seanceId);if(!s)throw Error('Séance indisponible');
  const paire={min:String(Math.floor(v/60)),sec:String(v%60)};
  if(ref.avant){s.transitions=s.transitions||[];let t=s.transitions.find(x=>x.avant===ref.avant&&x.apres===ref.apres);if(!t){t={avant:ref.avant,apres:ref.apres};s.transitions.push(t);}t.temps=paire;}
  else if(ref.blocId){const b=papEnduranceBloc(s,ref.blocId);if(!b)throw Error('Bloc indisponible');b[k]=['effort','recuperation','reposSeries','reposTours','continu'].includes(k)?paire:String(v);}
  else s[k]=String(v);
}
// Tous les champs pertinents sont dérivés de la structure effective de la semaine.
function papEnduranceCalendrierReferences(e,id){
  if(id===PAP_ENDURANCE_PROGRESSION_PAS)return [{seanceId:id,parametre:'objectifPas'}];
  const s=papEnduranceSeance(e,id);if(!s)return [];
  const refs=['frequence','duree','intensite','echauffement','rac','foisJour'].map(parametre=>({seanceId:id,parametre}));
  if(papEnduranceDetailPresent(s))for(const b of papEnduranceBlocsActifs(s)){
    const t=papEnduranceTransitionsActives(s).find(t=>t.apres===b.id);if(t)refs.push({seanceId:id,parametre:'transition',avant:t.avant,apres:t.apres});
    for(const parametre of b.format==='fractionne'?['tours','series','repetitions','effort','intensiteBloc','recuperation','intensiteRecup','reposSeries','reposTours']:['continu','intensiteBloc'])refs.push({seanceId:id,blocId:b.id,parametre});
  }
  return refs.filter(r=>papEnduranceProgressionSource(e,r).spec);
}
function papEnduranceCalendrierSemaine(e,w,cal=papEnduranceCalendrierLire(e)){
  if(!cal||cal.aReexaminer||!Number.isSafeInteger(w)||w<1||w>cal.semaines)return null;
  const {progression,...initiale}=e,vue=structuredClone(initiale),actives=papEnduranceCalendrierIds(e),retouchesActives=[],retouchesHors=[];
  if(w>1){
    // Les compteurs sont appliqués AVANT les repos devenus applicables ; les
    // cibles devenues inapplicables sont conservées dans les lignes, hors dose.
    const priority=r=>['tours','series','repetitions'].includes(r.parametre)?0:1;
    const corrections=cal.retouches.filter(t=>!t.suspendueHorizon&&t.semaine===Math.min(w,papEnduranceProgressionSemainesSeance(e,t.reference.seanceId).semaines));
    const valeurs=cal.base.map(l=>({reference:l.reference,valeur:l.valeurs[w-2]}));
    const refs=new Map(valeurs.map(v=>[papEnduranceProgressionCle(v.reference),v.reference]));
    for(const t of corrections)refs.set(papEnduranceProgressionCle(t.reference),t.reference);
    for(const ref of [...refs.values()].sort((a,b)=>priority(a)-priority(b))){
      const k=papEnduranceProgressionCle(ref),src=papEnduranceProgressionSource(vue,ref),base=valeurs.find(v=>papEnduranceProgressionCle(v.reference)===k),t=corrections.find(x=>papEnduranceProgressionCle(x.reference)===k);
      if(!src.spec||!papEnduranceCalendrierInclus(e,ref)){if(t)retouchesHors.push(t);continue;}
      if(base&&papEnduranceCalendrierValeurValide(ref,src.spec,base.valeur))papEnduranceCalendrierAppliquer(vue,ref,base.valeur);
      if(t){const initial=papEnduranceProgressionSource(e,ref);if(t.signatureSource!==(initial.signature??null)||!papEnduranceCalendrierValeurValide(ref,src.spec,t.valeur)){retouchesHors.push(t);continue;}papEnduranceCalendrierAppliquer(vue,ref,t.valeur);retouchesActives.push(t);}
    }
  }
  const seances=vue.seances.filter(s=>actives.includes(s.id)).map(s=>{
    const depart=papEnduranceSeance(e,s.id),c0=papEnduranceCalculSeance(depart),prescriptible=papEnduranceSeancePrescriptible(e,depart);
    // Si le dosage initial a été arbitré, la durée de travail reste dérivée
    // des blocs. La durée saisie initiale n'est ni écrasée ni réutilisée comme cible.
    const calc=papEnduranceCalculSeance(s);let c=calc;
    if(w>1&&papEnduranceDetailPresent(s)&&c0.complete&&!c0.arbitrageRequis){const derivee={...s,duree:''};c=papEnduranceCalculSeance(derivee);}
    return {s,calcul:c,prescriptible,arbitrageInitial:c0.arbitrageRequis,initialeComplete:c0.complete};
  });
  const hebdo=seances.length&&seances.every(x=>x.calcul.hebdo!==null&&!x.arbitrageInitial)?seances.reduce((a,x)=>a+x.calcul.hebdo,0):null;
  const pas=actives.includes(PAP_ENDURANCE_PROGRESSION_PAS)?papEnduranceNombre(vue.objectifPas,50000,true):null;
  return {semaine:w,vue,seances,hebdo,pas,retouchesActives,retouchesHors};
}
// Un conflit initial est un arbitrage du médecin, pas une semaine de travail à générer.
function papEnduranceCalendrierArbitrages(e){return papEnduranceCalendrierIds(e).filter(id=>id!==PAP_ENDURANCE_PROGRESSION_PAS&&papEnduranceCalculSeance(papEnduranceSeance(e,id)).arbitrageRequis);}
// Initiale : contrôle indépendant des cibles et de l'inclusion dans la progression.
function papEnduranceCalendrierInitiales(e){
  return papEnduranceCalendrierIds(e).filter(id=>id!==PAP_ENDURANCE_PROGRESSION_PAS).map(id=>{
    const s=papEnduranceSeance(e,id),c=papEnduranceCalculSeance(s);
    return {id,arbitrage:c.arbitrageRequis,incomplete:!c.complete||c.hebdo===null,nonRetenue:!papEnduranceSeancePrescriptible(e,s),refs:papEnduranceCalendrierManques(e,s,c)};
  }).filter(x=>x.arbitrage||x.incomplete||x.nonRetenue);
}
function papEnduranceCalendrierCalculer(e,mode){
  if(papEnduranceCalendrierArbitrages(e).length)throw Error('Durée initiale à arbitrer en Détaillée avant calcul.');
  if(papEnduranceCalendrierInitiales(e).length)throw Error('Séance initiale à compléter ou retenir en Détaillée avant calcul.');
  const h=papProgressionSemaines(papEnduranceProgressionPlan(e)?.horizon);if(!h.ok||e.exclu)throw Error('Durée du plan à préciser.');
  const cibles=papEnduranceCalendrierCibles(e);if(!cibles.length&&!e.seances.some(s=>papEnduranceProgressionMaintien(e,s.id)))throw Error('Renseigner au moins une cible incluse.');
  if(papEnduranceProgressionHorizonsManquants(e,[...new Set(cibles.map(c=>c.reference.seanceId))]).length)throw Error('Durée de progression de la séance à préciser avant calcul.');
  const base=[];for(const c of cibles){const src=papEnduranceProgressionSource(e,c.reference),local=papEnduranceProgressionSemainesSeance(e,c.reference.seanceId);
    if(!local.ok||local.semaines>h.semaines)throw Error('Durée de progression de séance incompatible avec le plan.');
    const r=papProgressionCalculLigne({semaines:local.semaines,depart:src.valeur,choix:c,spec:src.spec});if(!r.ok)throw Error('Départ ou cible à préciser : '+c.reference.parametre+' ('+r.problemes[0].code+').');
    base.push({reference:structuredClone(c.reference),valeurs:[...r.valeurs,...Array(h.semaines-local.semaines).fill(r.finale)]});}
  const old=papEnduranceCalendrierLire(e);if(old?.retouches.length&&!['conserver','remplacer'].includes(mode))throw Error('Choisir le devenir des retouches.');
  const retouches=structuredClone(mode==='remplacer'?(old?.retouches||[]).filter(t=>{const r=t.reference,s=papEnduranceSeance(e,r.seanceId);return t.suspendueHorizon||!papEnduranceCalendrierInclus(e,r)||!papEnduranceCalendrierIds(e).includes(r.seanceId)||!!r.blocId&&!s?.blocs.some(b=>b.id===r.blocId)||!!r.avant&&!papEnduranceTransitionsActives(s).some(x=>x.avant===r.avant&&x.apres===r.apres);}):old?.retouches||[]);
  const travail=structuredClone(e);
  const ids=[...new Set(cibles.map(c=>c.reference.seanceId))],entiers=ids.filter(id=>papEnduranceProgressionObjectifs(travail,id).cibles.every(c=>papEnduranceCalendrierInclus(travail,c.reference)));
  if(entiers.length)papEnduranceProgressionRetenir(travail,entiers);
  // Retenue du sous-ensemble de cibles calculées : pas de fausse retenue globale
  // d'objectifs exclus. Le contexte de calcul identifie précisément la sélection.
  for(const id of ids.filter(id=>!entiers.includes(id))){const q=papProgressionSeance(travail.progression,id);q.retenueObjectifs=null;papProgressionCalendrierCaduc(q);}
  travail.progression.calendrierEndurance={semaines:h.semaines,approximatif:h.approximatif,contexte:papEnduranceCalendrierContexte(e),base,retouches,retenue:null};for(let w=2;w<=h.semaines;w++){const q=papEnduranceCalendrierSemaine(travail,w);for(const x of q.seances)if(x.calcul.source==='souhaitee'&&x.calcul.periode!==null&&x.calcul.parts.preparation>x.calcul.periode)throw Object.assign(Error('S'+w+' : préparation supérieure au temps disponible. Revoir la cible de durée.'),{code:'duree_projection_discordante',seanceId:x.s.id});}e.progression=travail.progression;return true;
}
function papEnduranceCalendrierRetouche(e,ref,w,valeur,effacer=false){
  const cal=papEnduranceCalendrierLire(e);if(!cal||cal.aReexaminer||!Number.isSafeInteger(w)||w<2||w>cal.semaines||w>papEnduranceProgressionSemainesSeance(e,ref.seanceId).semaines||!papEnduranceCalendrierInclus(e,ref))throw Error('Cellule non modifiable.');
  const semaine=papEnduranceCalendrierSemaine(e,w,cal),src=papEnduranceProgressionSource(semaine.vue,ref);
  if(!effacer&&!papEnduranceCalendrierValeurValide(ref,src.spec,valeur))throw Error('Valeur non valide.');
  const p=papProgressionCopie(e,papEnduranceEstCanonique),c=p.calendrierEndurance,k=papEnduranceProgressionCle(ref);c.retouches=c.retouches.filter(t=>t.semaine!==w||papEnduranceProgressionCle(t.reference)!==k);
  if(!effacer)c.retouches.push({reference:papEnduranceProgressionReference(ref),semaine:w,valeur,signatureSource:papEnduranceProgressionSource(e,ref).signature??null});c.retenue=null;e.progression=p;return true;
}
function papEnduranceCalendrierExaminer(e,cal=papEnduranceCalendrierLire(e)){
  if(!cal||cal.aReexaminer)return {ok:false,problemes:['Calendrier à calculer ou à réexaminer.']};
  const problemes=[],avertissements=[],semaines=[];
  for(let w=1;w<=cal.semaines;w++){
    const q=papEnduranceCalendrierSemaine(e,w,cal);semaines.push(q);
    for(const [i,x] of q.seances.entries()){
      const texte=`S${w} — ${x.s.nom||'Séance '+(i+1)}`;
      if(!x.prescriptible)problemes.push(texte+' : séance initiale à retenir en Détaillée.');
      if(x.arbitrageInitial)problemes.push(texte+' : durée initiale à arbitrer en Détaillée.');
      if(x.calcul.hebdo===null)problemes.push(texte+' : '+[...x.calcul.missing,...(x.calcul.frequence===null?['Fréquence']:[])].join(' ; '));
    }
    if(q.retouchesHors.length)avertissements.push(`S${w} : retouches devenues inapplicables (conservées, non utilisées).`);
    for(const x of q.seances){const s=x.s,c=x.calcul;if(s.jours?.length&&c.frequence!==null&&s.jours.length!==c.frequence)avertissements.push(`S${w} — ${s.nom||'Séance '+(e.seances.findIndex(y=>y.id===s.id)+1)} : jours indicatifs à réexaminer.`);if(papEnduranceBlocsActifs(s).some(b=>papEnduranceIntensiteDepasse(s.intensite,b.intensiteBloc)))avertissements.push(`S${w} : intensité locale supérieure au maximum indiqué.`);}
  }
  if(cal.retouches.some(t=>t.suspendueHorizon||t.semaine>cal.semaines))avertissements.push('Retouches hors horizon conservées, non utilisées.');
  const fin=semaines.at(-1);for(const l of cal.base){const src=papEnduranceProgressionSource(fin.vue,l.reference),c=papEnduranceProgressionCible(e,l.reference);if(src.spec&&c&&src.valeur!==c.cible)avertissements.push(`Échéance — ${l.reference.parametre} : valeur finale différente de la cible, à vérifier.`);}
  return {ok:!problemes.length,problemes,avertissements,semaines};
}
function papEnduranceCalendrierSignature(cal){return JSON.stringify([cal.contexte,cal.semaines,cal.base,cal.retouches]);}
function papEnduranceCalendrierRetenu(e){const c=papEnduranceCalendrierLire(e);return !!c&&!c.aReexaminer&&!papEnduranceCalendrierInitiales(e).length&&c.retenue===papEnduranceCalendrierSignature(c);}
function papEnduranceCalendrierRetenir(e){const c=papEnduranceCalendrierLire(e),x=papEnduranceCalendrierExaminer(e,c);if(!x.ok)throw Error(x.problemes[0]);e.progression.calendrierEndurance.retenue=papEnduranceCalendrierSignature(c);return true;}

// Manques du calculateur, mappés sans dupliquer sa formule.
function papEnduranceCalendrierManques(e,s,calcul){
  const refs=[];const add=(parametre,extra={})=>refs.push({seanceId:s.id,parametre,...extra});
  if(calcul.frequence===null)add('frequence');
  for(const m of calcul.missing){
    const b=m.match(/^Bloc (\d+) : (.+)$/),t=m.match(/^Transition bloc (\d+) → (\d+)$/);
    if(b){const bloc=s.blocs[Number(b[1])-1],k=({'Tours':'tours','Séries':'series','Répétitions':'repetitions','Temps d’effort':'effort','Récupération entre efforts':'recuperation','Repos entre séries':'reposSeries','Repos entre tours':'reposTours','Durée du bloc continu':'continu','Organisation':'organisation','Type de bloc':'format'})[b[2]];if(bloc&&k)add(k,{blocId:bloc.id});}
    else if(t){const a=s.blocs[Number(t[1])-1],b2=s.blocs[Number(t[2])-1];if(a&&b2)add('transition',{avant:a.id,apres:b2.id});}
    else{const k=({'Durée souhaitée':'duree','Nombre de fois par jour':'foisJour','echauffement':'echauffement','rac':'rac'})[m];if(k)add(k);}
  }return refs;
}
function papEnduranceCalendrierSupprimerRetouche(e,ref,w){
  const cal=papEnduranceCalendrierLire(e);if(!cal)throw Error('Calendrier indisponible.');const p=papProgressionCopie(e,papEnduranceEstCanonique),c=p.calendrierEndurance,k=papEnduranceProgressionCle(ref);c.retouches=c.retouches.filter(t=>t.semaine!==w||papEnduranceProgressionCle(t.reference)!==k);c.retenue=null;e.progression=p;
}

// 7.10b-3k — lecture commune synthèse / documents, sans dépendance au DOM.
// La projection historique reste inchangée. Aucun état de retenue n'est créé ici.
function papEnduranceProjeterSynthese(e){
  const out={seances:[],pas:null,adaptations:'',horizon:null,etapes:[],statut:'',alertes:[],progression:false};
  if(!papEnduranceEstCanonique(e)||e.exclu)return out;
  const plan=papEnduranceProgressionPlan(e),cal=papEnduranceCalendrierLire(e);
  const h=papProgressionSemaines(plan?.horizon);
  const exam=papEnduranceCalendrierRetenu(e)?papEnduranceCalendrierExaminer(e,cal):null;
  const etapes=exam?.ok?exam.semaines:[];
  const retenu=etapes.length>0,finale=etapes.at(-1);
  const inclus=ref=>papEnduranceCalendrierInclus(e,ref);
  const retenues=id=>{
    const o=papEnduranceProgressionObjectifs(e,id);
    // Un calendrier retenu peut porter sur un sous-ensemble explicitement inclus.
    return o.cibles.filter(c=>inclus(c.reference)&&(retenu?cal.base.some(l=>papEnduranceProgressionCle(l.reference)===papEnduranceProgressionCle(c.reference)):o.retenus));
  };
  const lireCibles=(id)=>retenues(id).map(c=>{
    const src=papEnduranceProgressionSource(e,c.reference),local=papEnduranceProgressionSemainesSeance(e,id);
    const f=finale?papEnduranceProgressionSource(finale.vue,c.reference).valeur:null;
    return {reference:structuredClone(c.reference),depart:src.valeur,cible:c.cible,finale:f,unite:src.spec?.unite||'',qualitatif:src.spec?.type==='choix',debut:c.semaineChangement??c.fenetre?.debut??2,fin:c.semaineChangement??c.fenetre?.fin??local.semaines,semaines:local.semaines,calendrierRetenu:retenu};
  });
  // Aperçu final des objectifs seuls : réutiliser l'application et le calculateur
  // existants sur une copie, sans générer un calendrier ni valider des étapes.
  const finObjectifs=(s,cibles,c0)=>{
    if(!cibles.length)return c0;
    if(cibles.some(c=>c.depart===null))return null;
    const vue=structuredClone(e);delete vue.progression;
    const prior=c=>['tours','series','repetitions'].includes(c.reference.parametre)?0:1;
    for(const c of [...cibles].sort((a,b)=>prior(a)-prior(b))){
      const src=papEnduranceProgressionSource(vue,c.reference);
      if(!src.spec||!papEnduranceCalendrierValeurValide(c.reference,src.spec,c.cible))return null;
      papEnduranceCalendrierAppliquer(vue,c.reference,c.cible);
    }
    const cible=papEnduranceSeance(vue,s.id);
    if(papEnduranceDetailPresent(s)&&c0.complete&&!c0.arbitrageRequis)cible.duree='';
    const c=papEnduranceCalculSeance(cible);return c.hebdo===null?null:c;
  };
  const ids=new Set(papEnduranceCalendrierIds(e));
  for(const [i,s] of e.seances.entries()){
    if(e.seances[0].suspendue)break;
    const c=papEnduranceCalculSeance(s);
    if(!papEnduranceSeancePrescriptible(e,s)||c.arbitrageRequis||c.distribution&&c.fois===null){
      if(ids.has(s.id))out.alertes.push((s.nom||'Séance '+(i+1))+' : '+(c.arbitrageRequis?'durée à arbitrer':'séance initiale non retenue ou incomplète')+' (non incluse).');
      continue;
    }
    const cibles=lireCibles(s.id),maintien=papEnduranceProgressionMaintien(e,s.id),exclue=papEnduranceCalendrierExclusions(e).includes(s.id);
    const f=finale?.seances.find(x=>x.s.id===s.id);
    const retouches=retenu?etapes.flatMap(w=>w.retouchesActives.filter(t=>t.reference.seanceId===s.id&&t.semaine===w.semaine).map(t=>({semaine:w.semaine,reference:structuredClone(t.reference),valeur:t.valeur}))):[];
    const semaines=papEnduranceProgressionSemainesSeance(e,s.id),horizonLocal=papEnduranceProgressionHorizonSeance(e,s.id);
    out.seances.push({id:s.id,numero:i+1,seance:structuredClone(s),calcul:c,cibles,maintien,exclue,semaines:semaines.ok?semaines.semaines:null,horizonLocal:semaines.ok?structuredClone(horizonLocal):null,
      final:retenu?f?.calcul??null:finObjectifs(s,cibles,c),retouches});
  }
  const pas=papEnduranceNombre(e.objectifPas,50000,true),c=lireCibles(PAP_ENDURANCE_PROGRESSION_PAS)[0];
  // Un objectif seul sans départ reste un objectif visé, pas une dose S1.
  // Ne pas créer de prescription fantôme sans aucune initiale publiable.
  if(pas!==null||c&&out.seances.length){
    const retouches=retenu?etapes.flatMap(w=>w.retouchesActives.filter(t=>t.reference.seanceId===PAP_ENDURANCE_PROGRESSION_PAS&&t.semaine===w.semaine).map(t=>({semaine:w.semaine,valeur:t.valeur}))):[];
    out.pas={depart:pas,cible:c?.cible??null,final:retenu?finale.pas:c?.cible??pas,debut:c?.debut??null,fin:c?.fin??null,retouches};
  }
  if(out.seances.length||out.pas)out.adaptations=e.adaptations.trim();
  out.progression=out.seances.some(x=>x.cibles.length||x.maintien||x.retouches.length)||!!out.pas&&(out.pas.cible!==null||out.pas.retouches.length>0)||retenu;
  out.horizon=out.progression&&h.ok?{semaines:h.semaines,approximatif:h.approximatif,valeur:plan.horizon.valeur,unite:plan.horizon.unite}:null;
  out.statut=retenu?'etapes':out.progression?'objectifs':'';
  if(cal?.aReexaminer)out.alertes.push('Calendrier à réexaminer : anciennes étapes hors prescription.');
  if(plan?.seances.some(q=>q.cibles.some(c=>!papEnduranceProgressionSource(e,c.reference).spec)))out.alertes.push('Cibles devenues inapplicables : conservées hors synthèse.');
  if(cal&&!retenu&&!cal.aReexaminer)out.alertes.push('Calendrier à valider.');
  const nonRetenus=papEnduranceCalendrierIds(e).some(id=>papEnduranceProgressionObjectifs(e,id).cibles.some(c=>inclus(c.reference)&&!retenues(id).some(x=>papEnduranceProgressionCle(x.reference)===papEnduranceProgressionCle(c.reference))));
  if(nonRetenus)out.alertes.push('Objectifs à retenir ou à réexaminer : hors prescription.');
  if(pas===null&&c&&!out.seances.length)out.alertes.push('Objectif de pas retenu sans départ : aucune prescription initiale à publier.');
  // Les étapes conservées sont les valeurs réellement retenues, pas les cibles
  // interpolées à nouveau. Une retouche ponctuelle reste ponctuelle.
  out.etapes=etapes.map(w=>({semaine:w.semaine,hebdo:w.hebdo,pas:w.pas,seances:w.seances.filter(x=>out.seances.some(y=>y.id===x.s.id)).map(x=>({id:x.s.id,seance:x.s,calcul:x.calcul}))}));
  return out;
}
