// 7.3a : arithmétique pure. Aucun DOM, aucune prescription ou mutation.
// Les contraintes numériques viennent du registre de la composante appelante.
// Limite de ressources du calendrier uniquement, pas une limite de prescription.
const PAP_PROGRESSION_MAX_SEMAINES = 520;
function papProgressionSemaines(horizon) {
  if(!horizon || !Number.isSafeInteger(horizon.valeur)||horizon.valeur<1||!['semaines','mois'].includes(horizon.unite))
    return {ok:false,code:'horizon_invalide'};
  // Moyenne grégorienne : 365,2425 jours/an / 12 / 7. Convention approximative.
  const semaines=horizon.unite==='mois'?Math.round(horizon.valeur*365.2425/84):horizon.valeur;
  if(!Number.isSafeInteger(semaines)||semaines<1||semaines>PAP_PROGRESSION_MAX_SEMAINES)
    return {ok:false,code:'limite_technique_calendrier'};
  return {ok:true,semaines,approximatif:horizon.unite==='mois'};
}
// Décomposition exacte de la représentation décimale JS, sans arrondis cumulatifs.
function papProgressionDecimal(n){
  const [mant,exp='0']=String(n).toLowerCase().split('e');
  const [a,b='']=mant.split('.'); const places=b.length-Number(exp);
  return {n:BigInt(a+b)*10n**BigInt(Math.max(0,-places)),places:Math.max(0,places)};
}
function papProgressionEchelle(ns){
  const ds=ns.map(papProgressionDecimal),places=Math.max(...ds.map(d=>d.places));
  return {places,unite:10n**BigInt(places),ns:ds.map(d=>d.n*10n**BigInt(places-d.places))};
}
function papProgressionDepuisDecimal(n,places){return Number(`${n}e-${places}`);}
function papProgressionCalculLigne({semaines,depart,choix,spec}){
  const erreur=(code,detail={})=>({ok:false,problemes:[{code,...detail}],valeurs:null,finale:null});
  if(!Number.isSafeInteger(semaines)||semaines<1||semaines>PAP_PROGRESSION_MAX_SEMAINES)return erreur('horizon_invalide');
  if(!spec||!['entier','decimal','choix','texte'].includes(spec.type)||!choix||!['cible','increment'].includes(choix.methode))return erreur('contrat_invalide');
  const qualitatif=['choix','texte'].includes(spec.type);
  const valide=v=>spec.type==='choix'?Array.isArray(spec.choix)&&spec.choix.includes(v):spec.type==='texte'?typeof v==='string'&&!!v.trim():typeof v==='number'&&Number.isFinite(v)&&Math.abs(v)<=Number.MAX_SAFE_INTEGER&&v>=(spec.min??-Number.MAX_SAFE_INTEGER)&&(spec.max==null||v<=spec.max)&&(spec.type!=='entier'||Number.isSafeInteger(v));
  if(depart===null||depart===undefined)return erreur('depart_absent');
  if(!valide(depart))return erreur('depart_invalide');
  const ciblePresente=Object.hasOwn(choix,'cible');
  if((choix.methode==='cible'&&!ciblePresente)||(ciblePresente&&!valide(choix.cible)))return erreur('cible_invalide');
  const f=choix.fenetre;
  if(f!=null&&(!Number.isSafeInteger(f.debut)||!Number.isSafeInteger(f.fin)||f.debut<2||f.fin<f.debut||f.fin>semaines))return erreur('fenetre_incompatible');
  const debut=f?.debut??2,fin=f?.fin??semaines;
  const increment=choix.methode==='increment';
  if(increment&&(qualitatif||typeof choix.increment!=='number'||!Number.isFinite(choix.increment)||Math.abs(choix.increment)>Number.MAX_SAFE_INTEGER||(spec.type==='entier'&&!Number.isSafeInteger(choix.increment))||!Number.isSafeInteger(choix.palier)||choix.palier<1))return erreur('increment_invalide');
  if(!increment&&(Object.hasOwn(choix,'increment')||Object.hasOwn(choix,'palier')))return erreur('methode_incompatible');
  const limite=choix.limiteCible===true;
  if(Object.hasOwn(choix,'limiteCible')&&(!limite||!increment||!ciblePresente))return erreur('limite_cible_invalide');
  if(limite&&((choix.increment>0&&choix.cible<depart)||(choix.increment<0&&choix.cible>depart)||(choix.increment===0&&choix.cible!==depart)))return erreur('limite_cible_incompatible');
  if(!qualitatif&&Object.hasOwn(choix,'semaineChangement'))return erreur('semaine_changement_incompatible');
  if(semaines===1){
    if(Object.hasOwn(choix,'semaineChangement')||(increment?(choix.increment!==0||(ciblePresente&&choix.cible!==depart)):choix.cible!==depart))return erreur('horizon_sans_transition');
    return {ok:true,problemes:[],valeurs:[],finale:depart};
  }
  if(qualitatif){
    if(increment)return erreur('methode_incompatible');
    const w=choix.semaineChangement??(f&&f.debut===f.fin?f.debut:null);
    if(w!==null&&(!Number.isSafeInteger(w)||w<debut||w>fin))return erreur('semaine_changement_incompatible');
    if(w===null&&choix.cible!==depart)return erreur('semaine_changement_requise');
    return {ok:true,problemes:[],valeurs:Array.from({length:semaines-1},(_,i)=>w!==null&&i+2>=w?choix.cible:depart),finale:choix.cible};
  }
  // Pas d'arrondi intermédiaire : échelle = précision des valeurs saisies,
  // unité entière pour les compteurs/secondes. Arrondi à mi-chemin vers +inf.
  const {places,unite,ns:[d,t,cap]}=papProgressionEchelle([depart,increment?choix.increment:choix.cible,...(limite?[choix.cible]:[])]);
  const borne=papProgressionDecimal(Math.max(spec.min??-Number.MAX_SAFE_INTEGER,-Number.MAX_SAFE_INTEGER));
  const haute=papProgressionDecimal(Math.min(spec.max??Number.MAX_SAFE_INTEGER,Number.MAX_SAFE_INTEGER));
  const inferieur=(n,den,b)=>n*10n**BigInt(b.places)<b.n*den*unite;
  const superieur=(n,den,b)=>n*10n**BigInt(b.places)>b.n*den*unite;
  const valeurs=[]; const largeur=fin-debut+1;
  for(let w=2;w<=semaines;w++){
    if(w<debut){valeurs.push(depart);continue;}
    const k=Math.min(w,fin)-debut+1;
    const den=increment?1n:BigInt(largeur);
    let n=increment?d+t*BigInt(Math.floor(k/choix.palier)):d*den+(t-d)*BigInt(k);
    // Limite choisie explicitement, pas un clamp de sécurité ni un saut final.
    if(limite&&((t>0n&&n>cap)||(t<0n&&n<cap)))n=cap;
    // Contrôler la valeur exacte AVANT arrondi ; aucun clamp des valeurs invalides.
    if(inferieur(n,den,borne)||superieur(n,den,haute))return erreur('valeur_hors_limites',{semaine:w});
    // Division euclidienne (également valable pour les futurs paramètres signés).
    let q=n/den,rem=n%den;if(rem<0n){q--;rem+=den;}if(2n*rem>=den)q++;
    const v=papProgressionDepuisDecimal(q,places);
    if(!valide(v))return erreur('arrondi_non_representable',{semaine:w});
    const retour=papProgressionDecimal(v);
    if(retour.n*unite!==q*10n**BigInt(retour.places))return erreur('arrondi_non_representable',{semaine:w});
    valeurs.push(v);
  }
  const finale=valeurs.at(-1),problemes=[];
  if(increment&&ciblePresente&&finale!==choix.cible)problemes.push({code:'cible_non_atteinte_par_increment',cible:choix.cible,finale});
  return {ok:true,problemes,valeurs,finale};
}

// Adaptateur Renforcement : lecture canonique seule, pas de second moteur.
// Retourne un candidat de calcul, jamais une retenue ou une publication automatique.
function papRenfoProgressionCalculerCalendrier(r,id,references=null){
  const p=papProgressionPlan(r),s=p&&papProgressionSeance(p,id);
  if(!s||!p.horizon||r.etat==='desactive')return {ok:false,problemes:[{code:'plan_indisponible'}]};
  const source=papProgressionSourceDuree(r,id);
  if(!source.mode&&source.motif!=='duree_initiale_absente')return {ok:false,problemes:[{code:source.motif}]};
  const h=papRenfoProgressionSemainesSeance(r,id);
  if(!h.ok)return {ok:false,problemes:[{code:h.code}]};
  const selection=references===null?s.cibles:papProgressionSelection(s,references);
  if(!selection.length)return {ok:false,problemes:[{code:'aucune_cible'}]};
  const problemes=[],lignes=[];let ok=true;
  for(const c of selection){
    if(!papProgressionParametreAutorise(r,c.reference)){ok=false;problemes.push({code:'source_duree_incompatible',reference:structuredClone(c.reference)});continue;}
    const src=papRenfoProgressionLireSource(r,c.reference),reg=PAP_RENFO_PROGRESSION_REGISTRE[c.reference.parametre];
    if(!['renseigne','non_renseigne'].includes(src.etat)){ok=false;problemes.push({code:src.etat,reference:structuredClone(c.reference)});continue;}
    const result=papProgressionCalculLigne({semaines:h.semaines,depart:src.valeur,choix:c,spec:{...reg,choix:papRenfoProgressionChoix(reg.id,r,c.reference)}});
    for(const d of result.problemes)problemes.push({...d,reference:structuredClone(c.reference)});
    if(!result.ok){ok=false;continue;}
    lignes.push({reference:structuredClone(c.reference),valeurs:result.valeurs});
  }
  if(lignes.some(l=>l.reference.parametre==='exercice.variante'))for(let w=2;w<=h.semaines;w++){
    if(!papRenfoProgressionVariantesCompatibles(r,id,lignes.map(l=>({reference:l.reference,valeur:l.valeurs[w-2]})))){ok=false;problemes.push({code:'collision_variantes',semaine:w});}
  }
  if(!ok)return {ok:false,problemes,semaines:h.semaines,approximatif:h.approximatif};
  return {ok:true,problemes,semaines:h.semaines,approximatif:h.approximatif,lignes,contexte:papProgressionContexteCalcul(r,id,selection.map(c=>c.reference))};
}

// Contrôle des objectifs seuls : ne fabrique ni calendrier ni valeur finale.
// Une cible sans départ est admissible. Une méthode incrémentale sans départ
// reste un objectif formulé en relatif ; sa trajectoire est indéterminée.
function papProgressionVerifierObjectif(r,horizon,c){
  if(!papProgressionParametreAutorise(r,c.reference))return {ok:false,code:'source_duree_incompatible'};
  const source=papRenfoProgressionLireSource(r,c.reference);
  if(!['renseigne','non_renseigne'].includes(source.etat))return {ok:false,code:'source_indisponible'};
  if(c.reference.parametre==='exercice.variante'&&!papRenfoProgressionChoix(c.reference.parametre,r,c.reference).includes(c.cible))return {ok:false,code:'variante_indisponible'};
  const w=horizon.unite==='semaines'?horizon.valeur:null;
  if(w!==null&&((c.fenetre&&c.fenetre.fin>w)||(c.semaineChangement&&c.semaineChangement>w)))return {ok:false,code:'fenetre_incompatible'};
  if(source.etat==='renseigne'&&c.limiteCible&&((c.increment>0&&c.cible<source.valeur)||(c.increment<0&&c.cible>source.valeur)||(c.increment===0&&c.cible!==source.valeur)))return {ok:false,code:'limite_cible_incompatible'};
  if(w===1&&source.etat==='renseigne'&&(c.methode==='increment'?(c.increment!==0||(Object.hasOwn(c,'cible')&&c.cible!==source.valeur)):c.cible!==source.valeur))return {ok:false,code:'horizon_sans_transition'};
  // Pour des objectifs seuls en mois, conserver l'unité et ne pas fixer
  // artificiellement une semaine finale. Les fenêtres en semaines sont
  // contrôlées à la demande de projection calendaire.
  return {ok:true,departDisponible:source.etat==='renseigne'};
}
