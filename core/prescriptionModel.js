// Libellés explicites des actions facultatives, indépendants des séances d'AP.
// Les identifiants sont stables pour les futures sorties documentaires.
const PAP_SEDENTARITE_ACTION_LABELS = Object.freeze({
  pause_debout: "Se lever et marcher lors de pauses dans les périodes assises",
  appel_marche: "Marcher pendant les appels téléphoniques lorsque cela est possible",
  deplacement_collegue: "Se déplacer pour échanger avec un collègue plutôt que rester assis",
  pause_ecran: "Faire une pause debout entre deux périodes passées devant un écran"
});

const PAP_RENFO_SCHEMA_VERSION = 3;

const DEFAULT_PRESCRIPTION_MODEL = {
  ordonnanceType: "simple",

  objectifs: [],

  activites: [],

  // Une séance vierge canonique, clonée à chaque consultation.
  renforcement: papRenfoCreerEtatCanonique(),

  endurance: papEnduranceCreerEtatCanonique(),

  sedentarite: {
    actions: [],
    texteLibre: ""
  },

  messagesPatient: [],

  recommandations: [],

  limitations: [],

orientationAPA: {

  necessaire: false,

  criteres: [],

  orientations: [],

  commentaire: ""

},

  texteLibreFinal: "",

  metadata: {
    version: "1",
    dateCreation: "",
    modeSaisie: "",
    source: ""
  }
};

function createPrescriptionModel() {
  return structuredClone(DEFAULT_PRESCRIPTION_MODEL);
}

// 7.10b-1 — Synthétique Endurance. Une séance physique, un bloc de modalités,
// un objectif de pas indépendant. Ni progression ni groupes créés à ce stade.
const PAP_ENDURANCE_INTENSITES = Object.freeze({
  faible: "faible", moderee: "modérée", elevee: "élevée", tres_elevee: "très élevée",
  echelle_2_4: "2–4/10 (légère)", echelle_5_6: "5–6/10 (modérée)",
  echelle_7_8: "7–8/10 (élevée)", echelle_9_10: "9–10/10 (très élevée)"
});
// Déclaration de fonction : utilisable lors de la construction du modèle par défaut.
function papEnduranceCreerEtatCanonique() {
  return {versionSchema:1, exclu:false, prochainIdActivite:2, objectifPas:"", adaptations:"",
    seances:[{id:"endurance-seance-1", suspendue:false, frequence:"", duree:"", intensite:"",
      blocs:[{id:"endurance-bloc-1", composante:"endurance", relation:"", activites:[{id:"endurance-activite-1", nom:""}]}]}]};
}
function papEnduranceActivites(e) {
  return e.seances[0].blocs[0].activites.filter(a=>a.nom.trim()).map(a=>a.nom.trim());
}
// Mutation unique de la tranche synthétique ; pas de reconstruction depuis le DOM.
function papEnduranceModifierSynthese(e, action, valeur) {
  const s=e.seances[0], b=s.blocs[0];
  if(!["exclu","suspendue","objectifPas","adaptations"].includes(action)&&(e.seances.length>1||papEnduranceDetailPresent(s)||papEnduranceRepartitionActive(s)))return false;
  let cible, cle;
  if(action==="exclu" || action==="suspendue") {
    if(typeof valeur!=="boolean" || (action==="suspendue"&&e.exclu)) return false;
    cible=action==="exclu"?e:s; cle=action;
  } else {
    if(e.exclu) return false;
    if(action==="objectifPas" || action==="adaptations") {cible=e;cle=action;}
    else {
      if(s.suspendue) return false;
      if(action==="ajouter") {
        b.activites.push({id:`endurance-activite-${e.prochainIdActivite++}`,nom:""});return true;
      }
      if(action==="retirer") {
        if(b.activites.length<=1 || !b.activites.some(a=>a.id===valeur)) return false;
        b.activites=b.activites.filter(a=>a.id!==valeur);return true;
      }
      if(action==="activite") {
        cible=b.activites.find(a=>a.id===valeur?.id);cle="nom";valeur=valeur?.nom;
      } else if(action==="relation") {cible=b;cle=action;if(!["","et","ou","interchangeables"].includes(valeur))return false;}
      else if(["frequence","duree","intensite"].includes(action)) {
        cible=s;cle=action;
        if(action==="intensite" && valeur!=="" && !Object.prototype.hasOwnProperty.call(PAP_ENDURANCE_INTENSITES,valeur))return false;
      } else return false;
    }
    if(typeof valeur!=="string") return false;
  }
  if(!cible || cible[cle]===valeur) return false;
  cible[cle]=valeur;return true;
}
function papEnduranceNombre(valeur, max, entier=false) {
  if(typeof valeur!=="string" || !valeur.trim())return null;
  const n=Number(valeur);
  return Number.isFinite(n)&&n>0&&n<=max&&(!entier||Number.isInteger(n))?n:null;
}
function papEnduranceTempsHebdo(e) {
  const s=e.seances[0], b=s.blocs[0];
  if(e.exclu||s.suspendue)return null;
  const rows=e.seances.filter(x=>papEnduranceSeancePrescriptible(e,x));
  if(!rows.length)return null;
  const totals=rows.map(x=>papEnduranceCalculSeance(x).hebdo);
  return totals.some(n=>n===null)?null:totals.reduce((a,b)=>a+b,0)/60;
}
// Frontière commune des sorties historiques et du modèle clinique. Le nombre de
// séances/durée est global, jamais multiplié par le nombre de modalités.
function papEnduranceProjeterPrescription(e) {
  const result={activites:[],frequenceClinique:null,intensiteClinique:null};
  if(!e||e.exclu)return result;
  const pas=papEnduranceNombre(e.objectifPas,50000,true), notes=e.adaptations.trim();
  for(const s of e.seances){
    if(!papEnduranceSeancePrescriptible(e,s))continue;
    const c=papEnduranceCalculSeance(s),f=c.frequence;
    if(c.arbitrageRequis)continue;
    const type=papEnduranceBlocsActifs(s).map(papEnduranceTypeBloc).filter(Boolean).join(' ; ');
    const plafond=Object.hasOwn(PAP_ENDURANCE_INTENSITES,s.intensite)?s.intensite:"";
    const local=papEnduranceBlocsActifs(s)[0].intensiteBloc||"";
    const intensite=papEnduranceComplexe(s)||local&&plafond&&local!==plafond?"":local||plafond;
    const frequence=c.distribution?c.fois===null?null:f*c.fois:f;
    if(frequence===null)continue;
    const duree=c.distribution?(c.complete?{valeur:String(c.periode/60),secondes:c.periode}:{valeur:''}):c.source==='blocs'?(c.complete?{valeur:String(c.total/60),secondes:c.total}:{valeur:''}):{valeur:c.complete?s.duree:''};
    const adaptations=[s.notes,plafond&&plafond!==intensite?'Intensité maximale souhaitée : '+PAP_ENDURANCE_INTENSITES[plafond]:null,
      result.activites.length?null:notes].filter(Boolean).join(' ; ');
    result.activites.push({categorie:"endurance",mode:"fitt",type:[s.nom,type].filter(Boolean).join(' — '),intensite,
      frequence:{valeur:String(frequence)},duree,...(c.distribution?{repartition:{jours:f,fois:c.fois,dureeJourSecondes:c.complete?c.total:null}}:{}),...(adaptations?{adaptations}:{})});
    if(result.frequenceClinique===null){result.frequenceClinique=String(frequence);result.intensiteClinique=intensite||null;}
    else {result.frequenceClinique=String(Number(result.frequenceClinique)+frequence);if(result.intensiteClinique!==intensite)result.intensiteClinique=null;}
  }
  if(pas!==null)result.activites.push({categorie:"endurance",mode:"pas",objectif_pas:String(pas),
    consignes_pas:result.activites.length?"":notes});
  return result;
}

// 7.10b-2a — extension de la séance physique existante. Les vues ne sont pas
// des états cliniques. Champs facultatifs ajoutés seulement lors d'une mutation.
const PAP_ENDURANCE_JOURS=['lun','mar','mer','jeu','ven','sam','dim'];
function papEnduranceSeance(e,id) {return e.seances.find(s=>s.id===id);}
function papEnduranceBloc(s,id) {return s.blocs.find(b=>b.id===id);}
function papEnduranceBlocNeuf(e) {
  e.prochainIdBloc=(e.prochainIdBloc||1)+1;
  return {id:`endurance-bloc-${e.prochainIdBloc}`,composante:'endurance',relation:'',activites:[{id:`endurance-activite-${e.prochainIdActivite++}`,nom:''}]};
}
function papEnduranceSeanceNeuve(e) {
  e.prochainIdSeance=(e.prochainIdSeance||1)+1;
  return {id:`endurance-seance-${e.prochainIdSeance}`,suspendue:false,frequence:'',duree:'',intensite:'',blocs:[papEnduranceBlocNeuf(e)]};
}
function papEnduranceSignatureSeance(s) {const {retenue,...dose}=s;return JSON.stringify(dose);}
function papEnduranceEstRetenue(s) {return !!s.retenue&&s.retenue===papEnduranceSignatureSeance(s);}
// 7.10b-2c : choix d'effort au niveau de la séance. La structure détaillée
// est conservée à l'identique en continu, mais hors calcul et projection.
function papEnduranceStructurePresente(s) {return s.blocs.length!==1||s.blocs.some(b=>b.format==='fractionne'||papEnduranceTempsSaisi(b.continu)||!!b.intensiteBloc)||!!s.transitions?.length;}
function papEnduranceModeEffort(s) {return s.modeEffort||(papEnduranceStructurePresente(s)?'fractionne':papEnduranceNombre(s.duree,300)!==null?'continu':'');}
function papEnduranceActiviteFractionnee(b) {
  return Object.hasOwn(b,'activiteFractionnee')?b.activiteFractionnee:(b.activites.find(a=>a.nom.trim())?.nom||'');
}
function papEnduranceBlocsActifs(s) {
  if(s.modeEffort!=='continu')return papEnduranceModeEffort(s)==='fractionne'?s.blocs.map(b=>({...b,activites:[{id:b.activites[0].id,nom:papEnduranceActiviteFractionnee(b)}]})):s.blocs;
  const {id,composante,relation,activites}=s.blocs[0];
  return [{id,composante,relation,activites}];
}
function papEnduranceComplexe(s) {return s.modeEffort==='fractionne'||(s.modeEffort!=='continu'&&(s.blocs.length!==1||s.blocs.some(b=>b.format==='fractionne')));}
function papEnduranceDetailPresent(s) {return papEnduranceComplexe(s)||papEnduranceBlocsActifs(s).some(b=>papEnduranceTempsSaisi(b.continu));}
function papEnduranceRepartitionActive(s){return !!s.repartition&&!papEnduranceComplexe(s);}
function papEnduranceEntier(v,max,zero=false) {
  if(typeof v!=='string'||!v.trim())return null;
  const n=Number(v);return Number.isSafeInteger(n)&&n>=(zero?0:1)&&n<=max?n:null;
}
function papEnduranceTempsPaire(v,zero=false) {
  if(!v||typeof v!=='object')return null;
  const m=v.min===''?0:papEnduranceEntier(v.min,300,true),sec=v.sec===''?0:papEnduranceEntier(v.sec,59,true);
  if((v.min===''&&v.sec==='')||m===null||sec===null)return null;
  const n=m*60+sec;return n>0||zero?n:null;
}
function papEnduranceTempsSaisi(v){return !!v&&(v.min!==''||v.sec!=='');}
// A blank count does not make a field inapplicable. Explicit single occurrence does.
// Default organisation is a reading convention, not a mutation of the dose.
function papEnduranceOrganisationEffective(b){
  if(b.organisation)return b.organisation;
  return String(b.tours??'').trim()||papEnduranceTempsSaisi(b.reposTours)?'':'successifs';
}
function papEnduranceReposSaisissables(b){
  const r=papEnduranceEntier(b.repetitions,999), s=papEnduranceEntier(b.series,99), t=papEnduranceEntier(b.tours,99);
  return {efforts:r!==1||!!b.terminale,series:s!==1,tours:b.organisation==='circuit'&&t!==1};
}
function papEnduranceCalculBloc(b) {
  const missing=[],parts={effort:0,recuperation:0,series:0,tours:0};
  const required=(v,label)=>{if(v===null)missing.push(label);return v;};
  if(b.format===''){
    missing.push('Type de bloc');
  }else if(b.format!=='fractionne'){
    const n=required(papEnduranceTempsPaire(b.continu),'Durée du bloc continu');if(n!==null)parts.effort=n;
  }else{
    const T=b.organisation==='circuit'?required(papEnduranceEntier(b.tours,99),'Tours'):papEnduranceOrganisationEffective(b)==='successifs'?1:required(null,'Organisation');
    const S=required(papEnduranceEntier(b.series,99),'Séries');const R=required(papEnduranceEntier(b.repetitions,999),'Répétitions');
    const effort=required(papEnduranceTempsPaire(b.effort),'Temps d’effort');
    const occurrences=R===null?null:R-(b.terminale?0:1);
    const rest=occurrences>0?required(papEnduranceTempsPaire(b.recuperation,true),'Récupération entre efforts'):0;
    const series=S>1?required(papEnduranceTempsPaire(b.reposSeries,true),'Repos entre séries'):0;
    const tours=T>1?required(papEnduranceTempsPaire(b.reposTours,true),'Repos entre tours'):0;
    if(T!==null&&S!==null&&R!==null){if(effort!==null)parts.effort=T*S*R*effort;if(rest!==null)parts.recuperation=T*S*occurrences*rest;}
    if(T!==null&&S!==null&&series!==null)parts.series=T*(S-1)*series;
    if(T!==null&&tours!==null)parts.tours=(T-1)*tours;
  }
  return {parts,missing,total:Object.values(parts).reduce((a,b)=>a+b,0),complete:missing.length===0};
}
function papEnduranceTransitionsActives(s){
  return papEnduranceBlocsActifs(s).slice(1).map((b,i)=>({avant:s.blocs[i].id,apres:b.id,temps:s.transitions?.find(x=>x.avant===s.blocs[i].id&&x.apres===b.id)?.temps}));
}
function papEnduranceTransitionsSuspendues(s){if(s.modeEffort==='continu')return [];const actives=papEnduranceTransitionsActives(s);return (s.transitions||[]).filter(x=>!actives.some(a=>a.avant===x.avant&&a.apres===x.apres));}
function papEnduranceCalculSeance(s){
  const missing=[],parts={effort:0,recuperation:0,series:0,tours:0,transitions:0,preparation:0},detail=papEnduranceDetailPresent(s);
  const desired=papEnduranceNombre(s.duree,300);let source=detail?'blocs':'souhaitee';
  for(const key of ['echauffement','rac'])if(s[key]){const n=papEnduranceEntier(s[key],300,true);if(n===null)missing.push(key);else parts.preparation+=n*60;}
  if(detail){
    for(const [i,b] of papEnduranceBlocsActifs(s).entries()){const c=papEnduranceCalculBloc(b);for(const key of Object.keys(c.parts))parts[key]+=c.parts[key];missing.push(...c.missing.map(m=>`Bloc ${i+1} : ${m}`));}
    for(const [i,relation] of papEnduranceTransitionsActives(s).entries()){
      const n=papEnduranceTempsPaire(relation.temps,true);if(n===null)missing.push(`Transition bloc ${i+1} → ${i+2}`);else parts.transitions+=n;
    }

  }else if(desired===null)missing.push('Durée souhaitée');
  if(papEnduranceTransitionsSuspendues(s).length)missing.push('Transitions suspendues à réexaminer');
  // 7.10b-2e : en répartition, la durée globale saisie est le TOTAL quotidien.
  // Un ancien dosage explicite de bloc par période reste un dosage de période :
  // son total quotidien est dérivé, puis comparé à la durée saisie quotidienne.
  const distribution=papEnduranceRepartitionActive(s);
  const fois=distribution?papEnduranceEntier(s.foisJour,99):1;
  if(fois===null)missing.push('Nombre de fois par jour');
  const blocTotal=detail?Object.values(parts).reduce((a,b)=>a+b,0):null;
  const total=detail?blocTotal*(fois??1):desired===null?null:desired*60;
  const periode=detail?blocTotal:total===null||fois===null?null:total/fois;
  if(!detail&&periode!==null&&parts.preparation>periode)missing.push(distribution?'Préparation par période supérieure au temps moyen disponible':'Préparation supérieure à la durée souhaitée');
  const f=papEnduranceNombre(s.frequence,distribution?7:9,true),complete=missing.length===0&&total!==null&&total>0;
  const ecart=detail&&complete&&desired!==null&&Math.abs(total-desired*60)>1e-7;
  const arbitrageRequis=ecart&&s.arbitrageDuree!==papEnduranceSignatureDuree(s);
  return {source,desired:desired===null?null:desired*60,parts,missing,total,periode,complete,distribution,fois,frequence:f,ecart,arbitrageRequis,hebdo:complete&&!arbitrageRequis&&f!==null&&fois!==null?total*f:null};
}
// Comparaison informative uniquement dans une même échelle explicitement choisie.
function papEnduranceIntensiteDepasse(plafond,locale){
  for(const gamme of [['faible','moderee','elevee','tres_elevee'],['echelle_2_4','echelle_5_6','echelle_7_8','echelle_9_10']]){
    const p=gamme.indexOf(plafond),l=gamme.indexOf(locale);if(p>=0&&l>=0)return l>p;
  }return false;
}
// L'arbitrage est une acceptation explicite du dosage, non une nouvelle dose.
function papEnduranceSignatureDuree(s){
  return JSON.stringify([...(papEnduranceRepartitionActive(s)?['duree-quotidienne-v1',s.foisJour]:[]),s.modeEffort,s.duree,s.echauffement,s.rac,s.blocs.map(b=>[b.id,b.format,b.organisation,b.tours,b.series,b.repetitions,b.continu,b.effort,b.recuperation,b.reposSeries,b.reposTours,b.terminale]),s.transitions]);
}
function papEnduranceTypeBloc(b){
  const noms=b.activites.filter(a=>a.nom.trim()).map(a=>a.nom.trim());
  return noms.join(' ou ');
}
function papEnduranceSeancePrescriptible(e,s){
  return !e.exclu&&!e.seances[0].suspendue&&papEnduranceNombre(s.frequence,papEnduranceRepartitionActive(s)?7:9,true)!==null&&(e.seances.length===1||papEnduranceEstRetenue(s));
}
function papEnduranceRetenirSeance(e,id){
  const s=papEnduranceSeance(e,id);if(!s||e.exclu||e.seances[0].suspendue||papEnduranceNombre(s.frequence,papEnduranceRepartitionActive(s)?7:9,true)===null)return false;
  const c=papEnduranceCalculSeance(s);
  if(c.arbitrageRequis||(c.source==='blocs'&&!c.complete)||(e.seances.length>1&&!c.complete)||(c.missing.some(m=>m!=='Durée souhaitée'))||(c.distribution&&c.fois===null))return false;
  s.retenue=papEnduranceSignatureSeance(s);return true;
}
// Retenue globale explicite, atomique : aucune retenue partielle en cas de défaut.
function papEnduranceRetenirToutesSeances(e){
  if(e.exclu||e.seances[0].suspendue)return {ok:false};
  const copie=structuredClone(e);
  for(const s of copie.seances){if(!papEnduranceRetenirSeance(copie,s.id))return {ok:false,seanceId:s.id};}
  for(const s of e.seances)s.retenue=papEnduranceSeance(copie,s.id).retenue;
  return {ok:true};
}
// Mutation unique des champs détaillés : aucune publication par navigation.
function papEnduranceModifierDetail(e,id,action,valeur,blocId){
  if(e.exclu||e.seances[0].suspendue)return false;
  const s=papEnduranceSeance(e,id);if(!s)return false;
  if(action==='ajouterSeance'||action==='copierSeance'){
    // 3h : construction libre ; les brouillons restent non projetés en multi-séances.
    const source=action==='copierSeance'?papEnduranceSeance(e,valeur):null;
    if(action==='copierSeance'&&!source)return false;
    const n=papEnduranceSeanceNeuve(e);
    if(source){
      // Préremplissage des paramètres, non duplication d'une prescription retenue.
      for(const key of ['duree','intensite','echauffement','rac','notes'])if(Object.hasOwn(source,key))n[key]=source[key];
      const b=n.blocs[0],from=source.blocs[0];b.relation=from.relation;b.activites=from.activites.map(a=>({id:`endurance-activite-${e.prochainIdActivite++}`,nom:a.nom}));
    }
    e.seances.push(n);return n.id;
  }
  if(action==='retirerSeance'){
    if(e.seances.length<=1)return false;
    e.seances=e.seances.filter(x=>x!==s);return true;
  }
  if(action==='retenir')return papEnduranceRetenirSeance(e,id);
  if(action==='arbitrerDuree'){
    const c=papEnduranceCalculSeance(s);if(!c.arbitrageRequis)return false;
    s.arbitrageDuree=papEnduranceSignatureDuree(s);delete s.retenue;return true;
  }
  if(action==='modeEffort'){
    if(!['continu','fractionne'].includes(valeur)||papEnduranceModeEffort(s)===valeur)return false;
    if(valeur==='fractionne'&&!papEnduranceStructurePresente(s)&&!s.blocs[0].format)s.blocs[0].format='fractionne';
    if(valeur==='fractionne'&&s.id==='endurance-seance-1'&&!s.blocs[0].intensiteBloc&&!s.intensiteBlocInitialisee){
      if(s.intensite)s.blocs[0].intensiteBloc=s.intensite;
      s.intensiteBlocInitialisee=true;
    }
    s.modeEffort=valeur;delete s.arbitrageDuree;delete s.retenue;return true;
  }
  if(action==='transition'){
    const {avant,apres,temps}=valeur||{};
    if(!papEnduranceTransitionsActives(s).some(x=>x.avant===avant&&x.apres===apres)||!temps||typeof temps.min!=='string'||typeof temps.sec!=='string')return false;
    const list=s.transitions||[],index=list.findIndex(x=>x.avant===avant&&x.apres===apres);
    if(index>=0&&JSON.stringify(list[index].temps)===JSON.stringify(temps))return false;
    if(index<0)list.push({avant,apres,temps});else list[index].temps=temps;s.transitions=list;delete s.arbitrageDuree;delete s.retenue;return true;
  }
  if(action==='effacerTransitionsSuspendues'){
    const suspended=papEnduranceTransitionsSuspendues(s);if(!suspended.length)return false;
    s.transitions=s.transitions.filter(x=>!suspended.includes(x));delete s.arbitrageDuree;delete s.retenue;return true;
  }
  const b=papEnduranceBloc(s,blocId);let cible=s,cle=action;
  if(action==='ajouterBloc'){if(s.modeEffort==='continu'||papEnduranceRepartitionActive(s))return false;s.blocs.push({...papEnduranceBlocNeuf(e),format:''});delete s.arbitrageDuree;delete s.retenue;return true;}
  if(action==='retirerBloc'){if(s.modeEffort==='continu'||!b||s.blocs.length<=1)return false;s.blocs=s.blocs.filter(x=>x!==b);delete s.arbitrageDuree;delete s.retenue;return true;}
  if(action==='jour'){
    if(!PAP_ENDURANCE_JOURS.includes(valeur))return false;
    cle='jours';const set=new Set(s.jours||[]);if(set.has(valeur))set.delete(valeur);else set.add(valeur);valeur=PAP_ENDURANCE_JOURS.filter(j=>set.has(j));
  }else if(action==='repartition'){
    if(typeof valeur!=='boolean'||papEnduranceComplexe(s))return false;
  }else if(['nom','objectif','objectifAutre','frequence','duree','intensite','echauffement','rac','foisJour','notes'].includes(action)){
    if(typeof valeur!=='string')return false;
    if(action==='intensite'&&valeur&&!Object.hasOwn(PAP_ENDURANCE_INTENSITES,valeur))return false;
    if(action==='foisJour'&&!papEnduranceRepartitionActive(s))return false;
  }else{
    if(!b||s.modeEffort==='continu'&&(b!==s.blocs[0]||!['activite','ajouterActivite','retirerActivite','relation'].includes(action)))return false;cible=b;
    if(action==='activiteFractionnee'){if(papEnduranceModeEffort(s)!=='fractionne'||typeof valeur!=='string')return false;}
    else if(action==='activite'){if(papEnduranceModeEffort(s)==='fractionne')return false;cible=b.activites.find(a=>a.id===valeur?.id);cle='nom';valeur=valeur?.nom;if(!cible||typeof valeur!=='string')return false;}
    else if(action==='ajouterActivite'){if(papEnduranceModeEffort(s)==='fractionne')return false;b.activites.push({id:`endurance-activite-${e.prochainIdActivite++}`,nom:''});delete s.retenue;return true;}
    else if(action==='retirerActivite'){if(papEnduranceModeEffort(s)==='fractionne'||b.activites.length<=1||!b.activites.some(a=>a.id===valeur))return false;b.activites=b.activites.filter(a=>a.id!==valeur);delete s.retenue;return true;}
    else if(['continu','effort','recuperation','reposSeries','reposTours'].includes(action)){
      if(!valeur||typeof valeur.min!=='string'||typeof valeur.sec!=='string')return false;
      if(b.format===''||action==='continu'&&b.format==='fractionne'||action!=='continu'&&b.format!=='fractionne')return false;
      const applicable=papEnduranceReposSaisissables(b);if(action==='reposSeries'&&!applicable.series||action==='reposTours'&&!applicable.tours)return false;
    }else if(action==='terminale'){if(b.format!=='fractionne'||typeof valeur!=='boolean')return false;}
    else if(['format','organisation','relation','intensiteBloc','tours','series','repetitions','intensiteRecup','modaliteRecup','precisionRecup','modaliteSeries','precisionSeries','modaliteTours','precisionTours'].includes(action)){
      if(typeof valeur!=='string')return false;
      if(action==='format'&&valeur==='fractionne'&&papEnduranceRepartitionActive(s)||action==='format'&&!['continu','fractionne'].includes(valeur)||action==='organisation'&&!['','successifs','circuit'].includes(valeur)||action==='relation'&&!['','et','ou','interchangeables'].includes(valeur)||action==='intensiteBloc'&&valeur&&!Object.hasOwn(PAP_ENDURANCE_INTENSITES,valeur))return false;
      if(!['format','relation','intensiteBloc'].includes(action)&&b.format!=='fractionne')return false;
      if(action==='tours'&&b.organisation!=='circuit'||action==='modaliteSeries'&&!(Number(b.series)>1)||action==='modaliteTours'&&!(b.organisation==='circuit'&&Number(b.tours)>1))return false;
      if(action.startsWith('modalite')&&!['','active','passive'].includes(valeur))return false;
      if(action.startsWith('precision')&&action!=='precisionRecup'&&b[action.replace('precision','modalite')]!=='active')return false;
      if(action==='intensiteRecup'&&valeur&&!Object.hasOwn(PAP_ENDURANCE_INTENSITES,valeur))return false;
      if(['intensiteRecup','precisionRecup'].includes(action)&&!papEnduranceReposSaisissables(b).efforts)return false;
    }else return false;
  }
  if(JSON.stringify(cible[cle])===JSON.stringify(valeur))return false;
  cible[cle]=valeur;if(['duree','echauffement','rac','format','organisation','tours','series','repetitions','continu','effort','recuperation','reposSeries','reposTours','terminale'].includes(action))delete s.arbitrageDuree;if(action==='objectif'){delete s.objectifAutre;s.objectifLibre=true;}delete s.retenue;return true;
}

// 4b — Frontière documentaire du Renforcement, indépendante du DOM.
// Compatibilité de lecture des anciens modèles ; les versions 2 et 3 utilisent les séances.
// La projection est dérivée à chaque appel ; ne jamais la réinjecter dans la source.
function papRenfoProjeterPrescription(renforcement) {
  if (papRenfoEstCanonique(renforcement) || renforcement?.versionSchema === 2) return papRenfoProjeterSeances(renforcement);
  const general = renforcement?.general;
  const frequence = general?.frequence ?? "";
  const n = typeof frequence === "string" ? Number(frequence) : NaN;
  if (renforcement?.etat === "desactive" || String(frequence).trim() === "" ||
      !Number.isInteger(n) || n < 1 || n > 10) {
    return { activites: [], frequenceClinique: null };
  }
  return {
    activites: [{
      categorie: "renforcement",
      type: typeof general.type === "string" ? general.type : "",
      frequence: { valeur: frequence },
      duree: { valeur: typeof general.duree === "string" ? general.duree : "" }
    }],
    frequenceClinique: frequence
  };
}

// 4d : projection minimale des séances, sans exercices ni progression dans les sorties historiques.
// Séance unique : le parcours synthétique reste possible sans validation intermédiaire.
// Plusieurs séances : seules les séances explicitement retenues sont projetées.
function papRenfoProjeterSeances(r) {
  const empty = {activites:[],frequenceClinique:null};
  if(r.etat === "desactive") return empty;
  const activites=[];
  for(const s of r.seances) {
    if(!papRenfoSeancePrescriptible(r,s)) continue;
    const frequence=papRenfoValeurSeance(r,s.id,"frequence").valeur;
    const duree=papRenfoDureePourProjection(r,s.id);
    activites.push({categorie:"renforcement",type:s.type||"",frequence:{valeur:frequence},duree});
  }
  return {activites,frequenceClinique:activites.length===0?null:activites.length===1?activites[0].frequence.valeur:String(activites.reduce((total,a)=>total+Number(a.frequence.valeur),0))};
}

// A5 — calcul descriptif, dérivé uniquement du canonique ; pas de décision clinique.
function papRenfoSeanceRetenueValide(r,s) {
  return s.statut==="retenue" && papRenfoVerifierSeance(r,s.id).ok;
}
// 5-UX1 : même frontière d'inclusion pour les sorties et la synthèse.
function papRenfoSeancePrescriptible(r,s) {
  if(r.etat==="desactive" || (r.seances.length>1 && !papRenfoSeanceRetenueValide(r,s))) return false;
  if(papRenfoEstCanonique(r)){const a=papRenfoArbitrageDuree(r,s.id);if((a.ecart||s.sourceDureeInitiale==='calculee')&&papRenfoDureeRetenue(r,s.id)===null&&!papRenfoDureeSouhaiteeArbitreeRetenue(r,s.id,a))return false;}
  const f=papRenfoValeurSeance(r,s.id,"frequence").valeur,n=Number(f);
  return !!f.trim() && Number.isInteger(n) && n>=1 && n<=10;
}
function papRenfoDureePourProjection(r,id) {
  const secondes=papRenfoDureeRetenue(r,id);
  if(secondes===null&&papRenfoEstCanonique(r)){
    const s=papRenfoTrouverSeance(r,id),a=papRenfoArbitrageDuree(r,id);
    if((a.ecart||s.sourceDureeInitiale==='calculee')&&!papRenfoDureeSouhaiteeArbitreeRetenue(r,id,a))return {valeur:''};
  }
  return secondes===null?{valeur:papRenfoValeurSeance(r,id,"duree").valeur}:{valeur:String(secondes/60),secondes};
}
// Helpers partagés par le bilan initial et les aperçus du Progressif.
function papRenfoTempsValide(n) { return Number.isFinite(n)&&n>0&&n<=Number.MAX_SAFE_INTEGER; }
function papRenfoBilanLigne(r,s,duree=papRenfoDureePourProjection(r,s.id)) {
  const brut=papRenfoValeurSeance(r,s.id,"frequence").valeur;
  const n=Number(brut);
  const frequence=brut.trim()&&Number.isInteger(n)&&n>=1&&n<=10?n:null;
  const secondes=duree.secondes??Number(duree.valeur)*60;
  const dureeSecondes=papRenfoTempsValide(secondes)?secondes:null;
  const hebdo=frequence!==null&&dureeSecondes!==null?frequence*dureeSecondes:null;
  return {seanceId:s.id,frequence,dureeSecondes,
    sourceDuree:dureeSecondes===null?null:Object.hasOwn(duree,"secondes")?"calculee_retenue":"souhaitee",
    volumeSecondes:papRenfoTempsValide(hebdo)?hebdo:null,retenue:papRenfoSeanceRetenueValide(r,s)};
}
function papRenfoBilanTotal(rows) {
  const nombreTypes=rows.length;
  const frequence=nombreTypes&&rows.every(s=>s.frequence!==null)?rows.reduce((n,s)=>n+s.frequence,0):null;
  const volume=nombreTypes&&rows.every(s=>s.volumeSecondes!==null)?rows.reduce((n,s)=>n+s.volumeSecondes,0):null;
  return {nombreTypes,frequence,volumeSecondes:papRenfoTempsValide(volume)?volume:null};
}
function papRenfoBilanHebdomadaire(r) {
  if(!papRenfoEstCanonique(r)) throw new Error("État canonique requis");
  const exclu=r.etat==="desactive";
  const seances=exclu?[]:r.seances.map(s=>papRenfoBilanLigne(r,s));
  return {exclu,seances,travail:papRenfoBilanTotal(seances),retenues:papRenfoBilanTotal(seances.filter(s=>s.retenue))};
}

// 5-RENFO-02b : contrat minimal de données Détaillée.
// Ces fonctions ne sélectionnent/prescrivent aucun exercice et ne modifient pas le DOM.
// Les sorties restent synthétiques ; 4d active le modèle canonique.
// La frontière historique est temporaire et ne constitue pas une seconde source dans un état canonique.
function papRenfoEstCanonique(r) { return r?.versionSchema === PAP_RENFO_SCHEMA_VERSION; }
function papRenfoCreerEtatCanonique() {
  const r = {versionSchema:PAP_RENFO_SCHEMA_VERSION, etat:"non_renseigne", general:{}, seances:[], prochainIdSeance:1};
  papRenfoCreerSeance(r);
  return r;
}
// Données de composante uniquement ; les champs de séance ne passent pas par cette frontière.
function papRenfoEtatRenseigne(r) {
  const texte=v=>typeof v==="string" && v.trim()!=="";
  const g=r.general||{};
  return texte(g.objectif)||texte(g.objectifComplementaire)||r.seances.some(s=>
    [s.nom,s.type,s.frequence?.valeur,s.duree?.valeur,s.intensite,s.materiel,s.notes].some(texte)||
    s.zones.length>0||s.jours.length>0||s.exercices.length>0||s.programmeType?.exclusions?.length>0||
    [s.organisation,s.dosageCommun,s.modelesDosage].some(o=>Object.values(o||{}).some(texte)));
}
function papRenfoActualiserEtat(r) {
  if(r.etat!=="desactive") r.etat=papRenfoEtatRenseigne(r)?"actif":"non_renseigne";
  return r;
}
function papRenfoRetirerSeance(r,id) {
  if(!papRenfoEstCanonique(r)) throw new Error("État canonique requis");
  papRenfoTrouverSeance(r,id);
  r.seances=r.seances.filter(s=>s.id!==id);
  if(!r.seances.length) papRenfoCreerSeance(r);
  if(r.progression!==undefined) papProgressionObserverSources(r);
  return papRenfoActualiserEtat(r);
}
function papRenfoModifierGeneralCanonique(r, changements) {
  if (!papRenfoEstCanonique(r)) throw new Error("État canonique requis");
  const entrees=Object.entries(changements || {});
  for(const [cle,valeur] of entrees) if(!["objectif","objectifComplementaire"].includes(cle) || typeof valeur!=="string") throw new Error("Champ général invalide : "+cle);
  let change=false;
  for(const [cle,valeur] of entrees) if((r.general[cle]??"")!==valeur){r.general[cle]=valeur;change=true;}
  papRenfoActualiserEtat(r);
  return change;
}
function papRenfoCreerSeance(renforcement) {
  if (!renforcement || !Array.isArray(renforcement.seances)) throw new Error("État Renforcement non initialisé");
  const canonique = papRenfoEstCanonique(renforcement);
  const numero = renforcement.prochainIdSeance++;
  const premiere = renforcement.seances.length === 0;
  const source = !canonique && premiere ? "generale" : "seance";
  const seance = {
    id: `renfo-seance-${numero}`, nom: "",
    frequence: { source, valeur: "" }, duree: { source, valeur: "" },
    intensite: "", intensiteSource: source, zones: [], zonesSource: source,
    materiel: "", organisation: {}, exercices: [], dosageCommun: {}, modelesDosage: {},
    programmeType: { ids: [], exclusions: [] }, dureeCalculeeRetenue: null, statut: "brouillon"
  };
  if (canonique) Object.assign(seance,{type:"",jours:[],notes:"",prochainIdExercice:1});
  // Transition 1 -> plusieurs types : conserver exactement les valeurs déjà
  // affichées dans la première séance. Elles deviennent ses valeurs propres,
  // sans répartition automatique et sans préremplissage du nouveau type.
  if (!canonique && !premiere) {
    for (const autre of renforcement.seances) {
      let provenanceChangee = false;
      for (const champ of ["frequence", "duree"]) {
        if (autre[champ].source === "generale") {
          autre[champ] = { source: "seance", valeur: String(renforcement.general?.[champ] ?? "") };
          provenanceChangee = true;
        }
      }
      if (provenanceChangee) autre.statut = "brouillon";
    }
  }
  renforcement.seances.push(seance);
  return seance;
}

// 4e.2 — Préremplissage ponctuel demandé par le médecin (A6-r).
// Liste positive de champs : ne pas copier une séance entière, ni un état de progression.
// Le modèle de dosage actif est organisation.niveau ; aucun clic de modèle simulé.
function papRenfoPreparerParametresSeance(r, id) {
  if (!papRenfoEstCanonique(r)) throw new Error("État canonique requis");
  const source=papRenfoTrouverSeance(r,id);
  const texte=v=>{if(typeof v!=="string")throw new Error("Paramètre source invalide");return v;};
  const champs=(obj,cles)=>{
    if(!obj||typeof obj!=="object"||Array.isArray(obj))throw new Error("Paramètres source invalides");
    return Object.fromEntries(cles.filter(k=>Object.hasOwn(obj,k)).map(k=>[k,texte(obj[k])]));
  };
  if(source.duree?.source!=="seance"||source.intensiteSource!=="seance"||source.zonesSource!=="seance")throw new Error("Provenance source invalide");
  if(!Array.isArray(source.zones)||new Set(source.zones).size!==source.zones.length)throw new Error("Zones source invalides");
  return {
    type:texte(source.type),duree:{source:"seance",valeur:texte(source.duree.valeur)},
    intensite:texte(source.intensite),zones:[...source.zones],materiel:texte(source.materiel),
    organisation:champs(source.organisation,["format","rounds","niveau","restRounds","restEx","warmup","cooldown","series","restSeries"]),
    dosageCommun:champs(source.dosageCommun,["series","reps","hold","rest","restReps","timedDuration"]),notes:texte(source.notes)
  };
}
function papRenfoCreerSeancePreremplie(r,idSource) {
  const parametres=papRenfoPreparerParametresSeance(r,idSource);
  // Préparer hors de l'état réel : aucun numéro consommé ni mutation en cas de refus.
  if(!Number.isSafeInteger(r.prochainIdSeance)||r.prochainIdSeance<1||r.seances.some(s=>s.id===`renfo-seance-${r.prochainIdSeance}`))throw new Error("Compteur de séances invalide");
  const preparation={versionSchema:PAP_RENFO_SCHEMA_VERSION,etat:r.etat,general:{},seances:[],prochainIdSeance:r.prochainIdSeance};
  const seance=papRenfoCreerSeance(preparation);
  papRenfoModifierSeance(preparation,seance.id,parametres);
  r.seances.push(seance);r.prochainIdSeance=preparation.prochainIdSeance;
  papRenfoActualiserEtat(r);
  return seance;
}

function papRenfoTrouverSeance(renforcement, id) {
  const seance = renforcement?.seances?.find(s => s.id === id);
  if (!seance) throw new Error("Séance de renforcement inconnue");
  return seance;
}

function papRenfoValeurSeance(renforcement, id, champ) {
  if (champ !== "frequence" && champ !== "duree") throw new Error("Paramètre inconnu");
  const seance = papRenfoTrouverSeance(renforcement, id);
  const parametre = seance[champ];
  if (parametre.source === "seance") return { valeur: String(parametre.valeur ?? ""), source: "seance" };
  if (parametre.source !== "generale") throw new Error("Provenance inconnue");
  if (renforcement.seances.length !== 1) {
    return { valeur: "", source: "a_preciser" }; // pas d'héritage multi-types
  }
  return { valeur: String(renforcement.general?.[champ] ?? ""), source: "generale" };
}

// Résolution des valeurs de séance sans copier les données générales.
// Contrairement à la fréquence/durée, la zone et l'intensité de A peuvent
// rester liées au général même lorsqu'un second type de séance est ajouté.
function papRenfoIntensiteSeance(renforcement, id) {
  const seance = papRenfoTrouverSeance(renforcement, id);
  if (seance.intensiteSource === "generale") {
    return { valeur: String(renforcement.general?.intensite ?? ""), source: "generale" };
  }
  return { valeur: String(seance.intensite ?? ""), source: "seance" };
}
function papRenfoZonesSeance(renforcement, id) {
  const seance = papRenfoTrouverSeance(renforcement, id);
  const generale = seance.zonesSource === "generale";
  const zones = generale ? renforcement.general?.zones : seance.zones;
  return { valeurs: [...(Array.isArray(zones) ? zones : [])], source: generale ? "generale" : "seance" };
}

// 4e.3 — A7 : jours indicatifs, sans déduction de fréquence ni effacement automatique.
const PAP_RENFO_JOURS = Object.freeze(["lun","mar","mer","jeu","ven","sam","dim"]);
function papRenfoCoherenceJours(frequence, jours) {
  const texte = typeof frequence === "string" ? frequence.trim() : "";
  const n = Number(texte);
  const maximum = texte && Number.isInteger(n) && n >= 1 && n <= 10 ? Math.min(n,7) : 7;
  const nombre = jours.length;
  return {maximum,nombre,depassement:Math.max(0,nombre-maximum)};
}

// Mise à jour EXPLICITE des champs d'une seule séance. Identité et statut
// ne sont pas modifiables par cette voie ; une vraie modification invalide la retenue.
function papRenfoModifierSeance(renforcement, id, changements) {
  const seance = papRenfoTrouverSeance(renforcement, id);
  const canonique = papRenfoEstCanonique(renforcement);
  const modifiables = new Set([
    "nom", "frequence", "duree", "intensite", "intensiteSource", "zones", "zonesSource", "materiel",
    "organisation", "exercices", "dosageCommun", "modelesDosage", "programmeType"
  ]);
  if (canonique) for (const champ of ["type","jours","notes"]) modifiables.add(champ);
  const entrees = Object.entries(changements || {});
  for (const [cle, valeur] of entrees) {
    if (!modifiables.has(cle)) throw new Error(`Champ de séance interdit : ${cle}`);
    if ((cle === "frequence" || cle === "duree") &&
        (!valeur || !["generale", "seance"].includes(valeur.source) ||
         typeof valeur.valeur !== "string")) throw new Error("Provenance de séance invalide");
    if ((cle === "zonesSource" || cle === "intensiteSource") &&
        !["generale", "seance"].includes(valeur)) throw new Error("Provenance de séance invalide");
    if (cle === "zones" && (!Array.isArray(valeur) ||
        valeur.some(zone => !["MS", "Tronc", "MI"].includes(zone)))) throw new Error("Zones invalides");
    if (cle === "intensite" && typeof valeur !== "string") throw new Error("Intensité invalide");
    if (canonique) {
      if ((cle === "frequence" || cle === "duree") && valeur.source !== "seance") throw new Error("Héritage interdit dans le modèle canonique");
      if ((cle === "zonesSource" || cle === "intensiteSource") && valeur !== "seance") throw new Error("Héritage interdit dans le modèle canonique");
      if (["type","notes"].includes(cle) && typeof valeur !== "string") throw new Error("Texte de séance invalide");
      if (cle === "jours" && (!Array.isArray(valeur) || new Set(valeur).size !== valeur.length || valeur.some(j => !PAP_RENFO_JOURS.includes(j)))) throw new Error("Jours invalides");
    }
  }
  // La baisse de fréquence est autorisée sans effacement. Si la liste est
  // déjà trop longue, seuls les retraits (ou une liste redevenue cohérente)
  // sont autorisés ; aucun ajout tant que le maximum serait dépassé.
  if (canonique && Object.hasOwn(changements || {},"jours")) {
    const jours = changements.jours;
    const frequence = Object.hasOwn(changements,"frequence") ? changements.frequence.valeur : seance.frequence.valeur;
    if (papRenfoCoherenceJours(frequence,jours).depassement && jours.some(j => !seance.jours.includes(j))) {
      throw new Error("Nombre de jours supérieur à la fréquence");
    }
  }
  // Préparer les identités sans modifier la source : un refus ne consomme pas de numéro.
  let preparation = null;
  if (canonique && Object.hasOwn(changements || {},"exercices")) preparation = papRenfoPreparerOccurrences(seance,changements.exercices);
  let change = false;
  for (const [cle, valeurBrute] of entrees) {
    const valeur = cle === "exercices" && preparation ? preparation.exercices : valeurBrute;
    if (JSON.stringify(seance[cle]) !== JSON.stringify(valeur)) {
      seance[cle] = structuredClone(valeur);
      change = true;
    }
  }
  if (preparation) seance.prochainIdExercice = preparation.prochainIdExercice;
  // Tout choix explicite dans une séance rend le champ propre, même si
  // la valeur est identique au général. L'annulation de ce choix est explicite.
  if (entrees.some(([cle]) => cle === "zones") && !Object.hasOwn(changements, "zonesSource")) {
    if (seance.zonesSource !== "seance") { seance.zonesSource = "seance"; change = true; }
  }
  if (entrees.some(([cle]) => cle === "intensite") && !Object.hasOwn(changements, "intensiteSource")) {
    if (seance.intensiteSource !== "seance") { seance.intensiteSource = "seance"; change = true; }
  }
  return papRenfoFinaliserModificationSeance(renforcement,seance,change);
}

// Cycle de vie commun des mutations initiales, y compris changement volontaire de variante.
function papRenfoFinaliserModificationSeance(renforcement,seance,change) {
  if (change) {
    // Une ancienne acceptation de durée ne doit pas redevenir active par un retour de saisie.
    if(papRenfoEstCanonique(renforcement)){
      const a=papRenfoArbitrageDuree(renforcement,seance.id);
      if(seance.arbitrageDuree && seance.arbitrageDuree!==a.signature)delete seance.arbitrageDuree;
      if(seance.arbitrageDureeSouhaitee && (!a.ecart||seance.arbitrageDureeSouhaitee!==a.signature))delete seance.arbitrageDureeSouhaitee;
      // Une preuve historique encore valide sur le même dosage peut être conservée.
      if(a.choix==='calculee'&&a.ecart)seance.arbitrageDuree=a.signature;
    }
    if(papRenfoEstCanonique(renforcement)&&seance.dureeCalculeeRetenue)seance.sourceDureeInitiale="calculee";
    seance.statut = "brouillon";
    if(papRenfoEstCanonique(renforcement)) for(const e of seance.exercices) {
      if(e.varianteAutorisee && typeof e.varianteAutorisee==='object' && papRenfoAutorisationVariante(seance,e).etat==='a_reexaminer') e.varianteAutorisee.aReexaminer=true;
    }
    if (seance.dureeCalculeeRetenue && papRenfoDureeRetenue(renforcement,seance.id)===null) seance.dureeCalculeeRetenue=null;
  }
  const canonique=papRenfoEstCanonique(renforcement);
  if(canonique) papRenfoActualiserEtat(renforcement);
  if(change && canonique && renforcement.progression!==undefined) papProgressionObserverSources(renforcement);
  return seance;
}

// V2a : relations de famille, pas de classement de difficulté ni d'équivalence de dose.
const PAP_RENFO_FAMILLES_VARIANTES = Object.freeze({pompes:Object.freeze(['RM-17','RM-18','RM-19'])});
function papRenfoVariantesInitiales(e) {
  if (!e || e.libre || !['dyn','dyn_duree'].includes(e.dosage?.mode||'dyn') || papRenfoSideEnabled(e)) return [];
  return [...(Object.values(PAP_RENFO_FAMILLES_VARIANTES).find(ids=>ids.includes(e.id))||[])];
}
// La garde de la mutation générique reste intacte. Seule cette action explicite
// préserve l'occurrence en changeant son identifiant catalogue effectif.
function papRenfoChangerVarianteInitiale(r,seanceId,occurrenceId,idDepart,idCible) {
  if(!papRenfoEstCanonique(r)||r.etat==='desactive') throw new Error('Prescription initiale active requise');
  const s=papRenfoTrouverSeance(r,seanceId),e=s.exercices.find(x=>x.occurrenceId===occurrenceId);
  if(!e||e.id!==idDepart) throw new Error('Exercice modifié : rouvrir Adapter');
  const variantes=papRenfoVariantesInitiales(e);
  if(!variantes.includes(idCible)) throw new Error('Variante hors du périmètre pilote');
  if(idCible===idDepart)return false;
  if(s.exercices.some(x=>x.id===idCible)) throw new Error('Cette variante est déjà sélectionnée dans cette séance');
  const exercices=s.exercices.map(x=>x===e?{...structuredClone(x),id:idCible}:structuredClone(x));
  // Même politique de provenance qu'un remplacement manuel : ancienne entrée
  // du programme exclue, nouvelle entrée manuelle, exclusions restantes préservées.
  const p=s.programmeType||{},avant=new Set(s.exercices.map(x=>x.id)),apres=new Set(exercices.map(x=>x.id));
  const ids=[...new Set(Array.isArray(p.ids)?p.ids:[])].filter(id=>avant.has(id));
  const exclusions=[...new Set(Array.isArray(p.exclusions)?p.exclusions:[])].filter(id=>!avant.has(id));
  const programmeType={ids:ids.filter(id=>apres.has(id)),exclusions:[...new Set([...exclusions,...ids.filter(id=>!apres.has(id))])].filter(id=>!apres.has(id))};
  s.exercices=exercices;s.programmeType=programmeType;
  papRenfoFinaliserModificationSeance(r,s,true);
  return true;
}

// V2b : autorisation conditionnelle distincte de la variante effective.
// Lecture pure ; aucune évaluation logicielle des conditions, ni substitution.
function papRenfoAutorisationVariante(s,e) {
  const a=e?.varianteAutorisee;
  if(a===undefined)return {etat:'absente',autorisation:null};
  const valide=!!a && typeof a==='object' && !a.aReexaminer && a.idDepart===e.id && a.idCible!==e.id &&
    papRenfoVariantesInitiales(e).includes(a.idCible) && !s.exercices.some(x=>x!==e&&x.id===a.idCible) &&
    typeof a.conditions==='string' && !!a.conditions.trim() && typeof a.dosage==='string' && !!a.dosage.trim();
  return {etat:valide?'renseignee':'a_reexaminer',autorisation:structuredClone(a)};
}
function papRenfoModifierAutorisationVariante(r,seanceId,occurrenceId,idDepart,choix) {
  if(!papRenfoEstCanonique(r)||r.etat==='desactive')throw new Error('Prescription initiale active requise');
  const s=papRenfoTrouverSeance(r,seanceId),e=s.exercices.find(x=>x.occurrenceId===occurrenceId);
  if(!e||e.id!==idDepart)throw new Error('Exercice modifié : rouvrir Adapter');
  let a;
  if(choix!==null){
    if(!choix||choix.idCible===e.id||!papRenfoVariantesInitiales(e).includes(choix.idCible)||s.exercices.some(x=>x!==e&&x.id===choix.idCible))throw new Error('Variante alternative indisponible');
    if(typeof choix.conditions!=='string'||!choix.conditions.trim()||typeof choix.dosage!=='string'||!choix.dosage.trim())throw new Error('Préciser les conditions et les consignes de dosage');
    a={idDepart:e.id,idCible:choix.idCible,conditions:choix.conditions.trim(),dosage:choix.dosage.trim()};
  }
  if(JSON.stringify(e.varianteAutorisee)===JSON.stringify(a))return false;
  if(a===undefined)delete e.varianteAutorisee;else e.varianteAutorisee=a;
  papRenfoFinaliserModificationSeance(r,s,true);
  return true;
}

// R2a — Lecture pure. La retenue historique exacte et encore valide reste
// une preuve de l'ancien acte explicite ; aucun arbitrage n'est créé au rendu.
function papRenfoArbitrageDuree(r,id,c=papRenfoCalculDuree(r,id)){
  const s=papRenfoTrouverSeance(r,id);
  const n=Number(c.desired), saisie=String(c.desired??'').trim()!==''&&papRenfoTempsValide(n*60)?n*60:null;
  const exacte=c.complete&&!c.estimated&&papRenfoTempsValide(c.total);
  const ecart=exacte&&saisie!==null&&Math.abs(c.total-saisie)>1e-7;
  const historique=exacte&&s.statut==='retenue'&&s.dureeCalculeeRetenue?.signature===c.signature&&s.dureeCalculeeRetenue?.secondes===c.total;
  const souhaitee=ecart&&s.arbitrageDureeSouhaitee===c.signature;
  const calculee=exacte&&(s.arbitrageDuree===c.signature||historique);
  // Deux preuves concurrentes ne constituent pas un arbitrage valide.
  const choix=souhaitee===calculee?null:souhaitee?'souhaitee':'calculee';
  return {saisie,exacte,ecart,requis:!!(ecart&&!choix),accepte:!!choix,choix,signature:c.signature};
}
function papRenfoDureeSouhaiteeArbitreeRetenue(r,id,a=papRenfoArbitrageDuree(r,id)){
  const s=papRenfoTrouverSeance(r,id);
  return a.choix==='souhaitee'&&s.statut==='retenue'&&s.sourceDureeInitiale==='souhaitee'&&!s.dureeCalculeeRetenue;
}
function papRenfoArbitrerDuree(r,id,choix){
  if(!papRenfoEstCanonique(r)||r.etat==='desactive'||!['calculee','souhaitee'].includes(choix))return false;
  const s=papRenfoTrouverSeance(r,id), a=papRenfoArbitrageDuree(r,id);
  if(!a.ecart||a.choix===choix)return false;
  delete s.arbitrageDuree;delete s.arbitrageDureeSouhaitee;
  s[choix==='calculee'?'arbitrageDuree':'arbitrageDureeSouhaitee']=a.signature;
  // L'acceptation n'est pas la retenue de séance.
  s.statut='brouillon';s.dureeCalculeeRetenue=null;
  if(r.progression!==undefined)papProgressionObserverSources(r);
  return true;
}
function papRenfoAccepterDureeCalculee(r,id){return papRenfoArbitrerDuree(r,id,'calculee');}
function papRenfoAccepterDureeSouhaitee(r,id){return papRenfoArbitrerDuree(r,id,'souhaitee');}
function papRenfoVerifierSeance(renforcement, id) {
  const frequence = papRenfoValeurSeance(renforcement, id, "frequence");
  const texte = frequence.valeur.trim();
  const nombre = Number(texte);
  const manquants = [];
  if (!texte || !Number.isInteger(nombre) || nombre <= 0 || nombre > 10) manquants.push("frequence");
  const duree = papRenfoValeurSeance(renforcement, id, "duree");
  const calcul = papRenfoCalculDuree(renforcement,id);
  if ((!calcul.complete || calcul.estimated) && (!duree.valeur.trim() || !Number.isFinite(Number(duree.valeur)) || Number(duree.valeur) <= 0)) {
    manquants.push("duree");
  }
  if(papRenfoEstCanonique(renforcement)&&papRenfoArbitrageDuree(renforcement,id,calcul).requis)manquants.push("arbitrage_duree");
  // Autorisation conditionnelle caduque : conserver le texte mais ne pas le retenir.
  if(papRenfoEstCanonique(renforcement)&&papRenfoTrouverSeance(renforcement,id).exercices.some(e=>papRenfoAutorisationVariante(papRenfoTrouverSeance(renforcement,id),e).etat==='a_reexaminer'))manquants.push('variante_autorisee');
  // Validation structurelle, pas de validation clinique des exercices/dosages.
  return { ok: manquants.length === 0, manquants, frequence };
}

// À appeler uniquement depuis une action explicite du médecin, une fois
// l'interface raccordée. Aucun document Détaillé n'est généré ici.
function papRenfoRetenirSeance(renforcement, id) {
  const controle = papRenfoVerifierSeance(renforcement, id);
  if (!controle.ok) return { ...controle, retenue: false };
  const seance = papRenfoTrouverSeance(renforcement, id);
  const calcul = papRenfoCalculDuree(renforcement, id);
  const choix=papRenfoEstCanonique(renforcement)?papRenfoArbitrageDuree(renforcement,id,calcul).choix:null;
  if(choix==='calculee')seance.arbitrageDuree=calcul.signature;
  seance.dureeCalculeeRetenue = choix!=='souhaitee' && calcul.complete && !calcul.estimated ? {signature:calcul.signature,secondes:calcul.total} : null;
  seance.statut = "retenue";
  if(papRenfoEstCanonique(renforcement)){
    seance.sourceDureeInitiale=seance.dureeCalculeeRetenue?'calculee':'souhaitee';
    if(renforcement.progression!==undefined){
      papProgressionSynchroniserDureeRetenue(renforcement,id);
      papProgressionObserverSources(renforcement);
    }
  }
  return { ...controle, retenue: true };
}

// R3 : acte explicite global, atomique. Aucune modification si une séance échoue.
function papRenfoRetenirToutesSeances(r){
  if(!papRenfoEstCanonique(r)||r.etat==='desactive'||!r.seances.length)return {ok:false};
  const copie=structuredClone(r);
  for(const s of copie.seances){
    const resultat=papRenfoRetenirSeance(copie,s.id);
    if(!resultat.ok)return {ok:false,seanceId:s.id,manquants:resultat.manquants};
  }
  for(const s of r.seances){const x=papRenfoTrouverSeance(copie,s.id);for(const k of ['statut','dureeCalculeeRetenue','sourceDureeInitiale','arbitrageDuree'])if(Object.hasOwn(x,k))s[k]=x[k];}
  if(Object.hasOwn(copie,'progression'))r.progression=copie.progression;
  return {ok:true};
}

// Lorsqu'un champ général change, le futur contrôleur doit appeler cette fonction
// pour invalider les séances qui en dépendent ; le DOM actuel n'en crée aucune.
function papRenfoGeneralModifie(renforcement, champs) {
  for (const seance of renforcement.seances) {
    if (champs.some(champ =>
      (["frequence", "duree"].includes(champ) && seance[champ].source === "generale") ||
      (champ === "intensite" && seance.intensiteSource === "generale") ||
      (champ === "zones" && seance.zonesSource === "generale")
    )) seance.statut = "brouillon";
    if (seance.dureeCalculeeRetenue && papRenfoDureeRetenue(renforcement,seance.id)===null) seance.dureeCalculeeRetenue=null;
  }
}

function papRenfoReinitialiserSeances(renforcement) {
  if(papRenfoEstCanonique(renforcement) && renforcement.progression!==undefined) papProgressionEffacer(renforcement);
  renforcement.seances = [];
  if (papRenfoEstCanonique(renforcement)) {
    // Pas de réutilisation d'identité au sein de la consultation.
    papRenfoCreerSeance(renforcement);
    papRenfoActualiserEtat(renforcement);
  } else renforcement.prochainIdSeance = 1;
  // Conserve les valeurs générales et les programmes candidats Synthétique.
}

// L'identifiant catalogue (id) reste celui des règles de durée et de provenance.
// occurrenceId désigne une sélection particulière ; retirer puis réajouter crée une autre identité.
function papRenfoPreparerOccurrences(seance, liste) {
  if (!Array.isArray(liste)) throw new Error("Liste d'exercices invalide");
  const anciens = new Map((seance.exercices || []).map(e=>[e.id,e]));
  const vus = new Set();
  let prochainIdExercice = seance.prochainIdExercice;
  if (!Number.isSafeInteger(prochainIdExercice) || prochainIdExercice < 1) throw new Error("Compteur d'exercices invalide");
  const exercices = liste.map(e=>{
    if (!e || typeof e.id !== "string" || !e.id || vus.has(e.id)) throw new Error("Identité d'exercice invalide ou dupliquée");
    vus.add(e.id);
    const ancienne = anciens.get(e.id)?.occurrenceId;
    if (Object.hasOwn(e,"occurrenceId") && (!ancienne || e.occurrenceId !== ancienne)) throw new Error("Identité d'occurrence non modifiable");
    const occurrenceId = ancienne || `${seance.id}:ex-${prochainIdExercice++}`;
    const resultat={...structuredClone(e),occurrenceId};
    // Ne jamais déduire un rattachement d'une simple égalité. Une provenance
    // devenue discordante est retirée, y compris pour une mutation par API.
    if(resultat.dosageCommunApplique!==undefined){
      const provenance=resultat.dosageCommunApplique;
      const champs=['series','rest','reps','hold','rightReps','leftReps','rightHold','leftHold','restReps','timedDuration'];
      const propre=Object.fromEntries(champs.filter(k=>provenance&&typeof provenance==='object'&&Object.hasOwn(provenance,k)&&typeof provenance[k]==='string'&&provenance[k].trim()!==''&&String(resultat.dosage?.[k]??'')===provenance[k]).map(k=>[k,provenance[k]]));
      if(Object.keys(propre).length)resultat.dosageCommunApplique=propre;else delete resultat.dosageCommunApplique;
    }
    const autorisation=anciens.get(e.id)?.varianteAutorisee;
    // Seule la commande dédiée peut écrire ou effacer cette donnée prescriptible.
    if(Object.hasOwn(e,'varianteAutorisee')&&JSON.stringify(e.varianteAutorisee)!==JSON.stringify(autorisation))throw new Error('Autorisation de variante : commande dédiée requise');
    if(autorisation!==undefined)resultat.varianteAutorisee=structuredClone(autorisation);
    return resultat;
  });
  return {exercices,prochainIdExercice};
}

// Migration pure et non destructive. Aucun arbitrage implicite en cas de divergence.
// Une liste de candidats autonome ou une ancienne synthèse retenue nécessite
// une décision de reprise dans le contrôleur ; ne jamais les transformer en séance retenue.
// 4e.1 : supprimer la portée générale des adaptations sans perdre les textes.
// Une ancienne note générale concernait toutes les séances déjà présentes.
// La conversion n'invente aucune nouvelle consigne : texte identique ou champ vide
// seulement. Deux textes distincts nécessitent un arbitrage humain, sans concaténation.
function papRenfoMigrerNotes(r, noteGenerale) {
  const conflits=[];
  if(typeof noteGenerale!=="string") return [{code:"adaptations_generales_invalides"}];
  for(const s of r.seances) {
    if(typeof s.notes!=="string") conflits.push({code:"adaptations_seance_invalides",seance:s.id});
    else if(noteGenerale.trim() && s.notes.trim() && noteGenerale!==s.notes)
      conflits.push({code:"adaptations_a_reexaminer",seance:s.id,champ:"notes"});
  }
  if(conflits.length) return conflits;
  for(const s of r.seances) if(noteGenerale.trim() && !s.notes.trim()) s.notes=noteGenerale;
  delete r.general.notes;
  return conflits;
}
function papRenfoPreparerMigration(ancien) {
  if (papRenfoEstCanonique(ancien)) return {ok:true,etat:structuredClone(ancien),conflits:[]};
  if (!ancien || typeof ancien !== "object" || !Array.isArray(ancien.seances) || !ancien.general || typeof ancien.general !== "object") {
    return {ok:false,etat:null,conflits:[{code:"structure_invalide"}]};
  }
  const g = ancien.general, conflits = [];
  if (ancien.versionSchema === 2) {
    if (!ancien.seances.length || ancien.seances.some(s=>!s || typeof s.id!=="string"))
      return {ok:false,etat:null,conflits:[{code:"structure_invalide"}]};
    const r=structuredClone(ancien);
    const notes=Object.hasOwn(g,"notes")?g.notes:"";
    const c=papRenfoMigrerNotes(r,notes);
    if(c.length) return {ok:false,etat:null,conflits:c};
    r.versionSchema=PAP_RENFO_SCHEMA_VERSION;
    return {ok:true,etat:r,conflits:[]};
  }
  if (Object.hasOwn(ancien,"versionSchema")) return {ok:false,etat:null,conflits:[{code:"version_inconnue"}]};
  for(const [cle,v] of Object.entries(g)) {
    if(cle==="zones" ? (!Array.isArray(v)||v.some(z=>!["MI","MS","Tronc"].includes(z))) : typeof v!=="string") conflits.push({code:"valeur_generale_invalide",champ:cle});
  }
  if(conflits.length) return {ok:false,etat:null,conflits};
  if (ancien.programmeCandidat?.length) conflits.push({code:"candidats_a_reexaminer",nombre:ancien.programmeCandidat.length});
  if (ancien.syntheseRetenue) conflits.push({code:"validation_synthetique_a_reexaminer"});
  const connus = new Set(["objectif","objectifComplementaire","notes","type","frequence","duree","intensite","zones"]);
  for(const cle of Object.keys(g)) if(!connus.has(cle)) conflits.push({code:"champ_general_inconnu",champ:cle});
  const ses = ancien.seances;
  const ids = new Set();
  for(const s of ses) {
    if (!s || typeof s.id !== "string" || !/^renfo-seance-[1-9]\d*$/.test(s.id) || ids.has(s.id)) {conflits.push({code:"identite_seance_invalide"});continue;}
    ids.add(s.id);
    for(const champ of ["frequence","duree"]) if(!s[champ] || !["generale","seance"].includes(s[champ].source) || typeof s[champ].valeur!=="string") conflits.push({code:"parametre_invalide",seance:s.id,champ});
    for(const champ of ["intensite","zones"]) if(!["generale","seance"].includes(s[champ+"Source"])) conflits.push({code:"provenance_invalide",seance:s.id,champ});
    if(typeof s.intensite!=="string" || !Array.isArray(s.zones) || s.zones.some(z=>!["MI","MS","Tronc"].includes(z))) conflits.push({code:"parametre_invalide",seance:s.id,champ:"intensite_zones"});
    if (!Array.isArray(s.exercices) || new Set((s.exercices||[]).map(e=>e?.id)).size !== (s.exercices||[]).length || (s.exercices||[]).some(e=>!e || typeof e.id!=="string" || !e.id)) conflits.push({code:"exercices_invalides",seance:s.id});
  }
  if (conflits.some(c=>["identite_seance_invalide","parametre_invalide","provenance_invalide","exercices_invalides"].includes(c.code))) return {ok:false,etat:null,conflits};
  const normaliser = (champ,v) => champ === "zones" ? (Array.isArray(v) ? [...v] : []) : String(v??"");
  const nonVide = (champ,v) => champ === "zones" ? v.length>0 : v.trim()!=="";
  const egaux = (champ,a,b) => champ === "zones" ? JSON.stringify([...a].sort())===JSON.stringify([...b].sort()) : a===b;
  const champs = ["frequence","duree","intensite","zones"];
  const resoudre = (s,champ) => {
    const numerique=["frequence","duree"].includes(champ);
    const source=numerique?s[champ].source:s[champ+"Source"];
    const v=normaliser(champ,numerique?s[champ].valeur:s[champ]);
    const gv=normaliser(champ,g[champ]);
    if (source === "generale") {
      if(numerique && ses.length!==1) conflits.push({code:"heritage_multiseance_ambigu",seance:s.id,champ});
      return gv;
    }
    if(s===ses[0] && nonVide(champ,gv) && !egaux(champ,v,gv)) conflits.push({code:"divergence_general_seance",seance:s.id,champ});
    return v;
  };
  const r = {versionSchema:PAP_RENFO_SCHEMA_VERSION,etat:ancien.etat||"non_renseigne",general:{},seances:[],prochainIdSeance:Math.max(1,Number.isSafeInteger(ancien.prochainIdSeance)?ancien.prochainIdSeance:1,...[...ids].map(id=>Number(id.slice(13))+1))};
  for(const champ of ["objectif","objectifComplementaire"]) if(Object.hasOwn(g,champ)) r.general[champ]=structuredClone(g[champ]);
  if (!ses.length) {
    const s = papRenfoCreerSeance(r);
    for(const champ of champs) {
      const v=normaliser(champ,g[champ]);
      s[champ]=["frequence","duree"].includes(champ)?{source:"seance",valeur:v}:v;
    }
    s.type=normaliser("type",g.type);
  } else {
    r.seances=ses.map((s,i)=>{
      const copie=structuredClone(s);
      for(const champ of champs) {
        const v=resoudre(s,champ);
        if(["frequence","duree"].includes(champ)) copie[champ]={source:"seance",valeur:v};
        else {copie[champ]=v;copie[champ+"Source"]="seance";}
      }
      copie.type=i===0?normaliser("type",g.type):"";copie.jours=[];copie.notes=Object.hasOwn(s,"notes")?s.notes:"";
      copie.exercices=[];copie.prochainIdExercice=1;
      const preparation=papRenfoPreparerOccurrences(copie,s.exercices);
      Object.assign(copie,preparation);
      return copie;
    });
  }
  conflits.push(...papRenfoMigrerNotes(r,Object.hasOwn(g,"notes")?g.notes:""));
  return conflits.length?{ok:false,etat:null,conflits}:{ok:true,etat:r,conflits:[]};
}

// 02c5 : calcul descriptif, en secondes, à partir des doses effectivement saisies.
// Référence du catalogue : les variantes unilatérales des mouvements bilatéraux sont reportées.
const PAP_RENFO_SIDE_IDS = new Set(['RM-03','RM-04','RM-07','RM-10','RM-11','RM-12','RM-13','RM-14','RM-16','RM-22','RM-23','RM-25','RM-30','RM-31','RM-33','RM-34','RM-35','RM-36','RM-37','RM-38']);
// Hypothèse temporelle modifiable, non prescription du nombre de répétitions par côté.
const PAP_RENFO_SUCCESSIVE_IDS = new Set(['RM-07','RM-10','RM-12','RM-13','RM-14','RM-16','RM-23','RM-35','RM-36','RM-37']);
function papRenfoSideEnabled(e) {
  const d=e.dosage||{};
  return !!(PAP_RENFO_SIDE_IDS.has(e.id)||e.libre||d.perSide===true||['Droit','Gauche','Alterné'].includes(d.side)||['each','total'].includes(d.timeSides));
}
function papRenfoTimeSides(e) {
  const d=e.dosage||{};
  if(['each','total'].includes(d.timeSides))return d.timeSides;
  const mode=d.mode||(PAP_RENFO_STATIC_IDS.has(e.id)?'iso':'dyn');
  // Une ancienne duree par serie n'est jamais doublee par simple hypothese.
  if(mode==='dyn'&&!Object.hasOwn(d,'repDuration')&&String(d.workDuration??'').trim()!=='')return '';
  return PAP_RENFO_SUCCESSIVE_IDS.has(e.id)?'each':'';
}
const PAP_RENFO_STATIC_IDS = new Set(['RM-32','RM-35','CAND-02']);
// Hypothèse de calcul uniquement ; aucune consigne de tempo ni dose enregistrée.
const PAP_RENFO_ESTIMATED_REP_SECONDS = 3;
// R2 : deux organisations distinctes, deux modes de maintien répété explicites.
// L'absence de nouveau format/mode ne modifie jamais le sens des anciennes données.
const PAP_RENFO_CIRCUIT_ENCHAINE = 'circuit_enchaine';
function papRenfoOrganisationEffective(o={}){
  if(o.format)return o.format;
  return ['rounds','restRounds','series','restSeries'].some(k=>String(o[k]??'').trim()!=='')?'':'classique';
}
function papRenfoEstCircuit(format){return format==='circuit'||format===PAP_RENFO_CIRCUIT_ENCHAINE;}
function papRenfoMaintienRepete(mode){return mode==='iso_repete'||mode==='dyn_maintien';}
function papRenfoModeDose(e){return e.dosage?.mode||(PAP_RENFO_STATIC_IDS.has(e.id)?'iso':'dyn');}
// Valeurs inactives historiques archivées uniquement lors d'une activation explicite.
function papRenfoActiverStatiqueRepete(item,repDefaut='1'){
  if(papRenfoModeDose(item)!=='iso')return structuredClone(item);
  const e=structuredClone(item),d={...(e.dosage||{})},archive={...(e.dosageIsoInactif||{})},p={...(e.dosageCommunApplique||{})};
  for(const k of ['reps','rightReps','leftReps','restReps']){if(Object.hasOwn(d,k))archive[k]=d[k];delete d[k];delete p[k];}
  d.mode='iso_repete';
  const split=papRenfoSideEnabled(e)&&d.perSide===true&&(d.side||'Les deux')==='Les deux';
  if(split){d.rightReps=repDefaut;d.leftReps=repDefaut;}else d.reps=repDefaut;
  e.dosage=d;if(Object.keys(archive).length)e.dosageIsoInactif=archive;
  if(Object.keys(p).length)e.dosageCommunApplique=p;else delete e.dosageCommunApplique;
  return e;
}
// Commande pure de reprise : la valeur effective reste dans dosage. Le marqueur
// mémorise uniquement la dernière valeur explicitement appliquée, par paramètre.
// Une donnée ancienne de provenance inconnue, même égale au gabarit, est protégée.
function papRenfoValeursDosageCommun(session,item){
  const c=session.dosageCommun||{},d=item.dosage||{},mode=papRenfoModeDose(item);
  const v=session.organisation?.format===PAP_RENFO_CIRCUIT_ENCHAINE?{}:{series:c.series,rest:c.rest};
  const split=papRenfoSideEnabled(item)&&d.perSide===true&&(d.side||'Les deux')==='Les deux';
  const legacy=mode==='dyn'&&!Object.hasOwn(d,'repDuration')&&String(d.workDuration??'').trim()!=='';
  if(mode==='dyn_duree'){v.timedDuration=c.timedDuration;v.restReps=c.restReps;return v;}
  const keys=[...((mode==='dyn'&&!legacy||papRenfoMaintienRepete(mode))?['reps']:[]),...((mode==='iso'||papRenfoMaintienRepete(mode))?['hold']:[])];
  for(const key of keys){if(split){const suffix=key==='reps'?'Reps':'Hold';v['right'+suffix]=c[key];v['left'+suffix]=c[key];}else v[key]=c[key];}
  if(mode==='dyn'&&!legacy||papRenfoMaintienRepete(mode))v.restReps=c.restReps;
  return v;
}
function papRenfoPreparerApplicationDosageCommun(session,{occurrenceId=null,remplacer=false}={}){
  let filled=0,updated=0,protectedCount=0,attached=0;
  const valid=(key,value)=>['string','number'].includes(typeof value)&&String(value).trim()!==''&&Number.isSafeInteger(Number(value))&&Number(value)>= (['rest','restReps'].includes(key)?0:1);
  const exercices=(session.exercices||[]).map(original=>{
    if(occurrenceId!==null&&original.occurrenceId!==occurrenceId)return original;
    const c=session.dosageCommun||{};let item=original;
    // Le clic collectif est une demande explicite de répétitions pour les statiques.
    // Aucun ancien nombre de répétitions jusque-là inactif ne devient prescrit.
    if(papRenfoModeDose(item)==='iso'&&(valid('reps',c.reps)||valid('restReps',c.restReps)))item=papRenfoActiverStatiqueRepete(item,valid('reps',c.reps)?'':'1');
    const dosage={...(item.dosage||{})},provenance={...(item.dosageCommunApplique||{})};
    for(const [key,value] of Object.entries(papRenfoValeursDosageCommun(session,item))){
      if(!valid(key,value))continue;
      const cible=String(value),current=String(dosage[key]??'');
      const vide=current.trim()==='',herite=Object.hasOwn(provenance,key)&&String(provenance[key])===current;
      if(!vide&&!herite&&!remplacer){protectedCount++;continue;}
      if(current!==cible){dosage[key]=cible;if(vide)filled++;else updated++;}
      if(!herite){provenance[key]=cible;attached++;}else provenance[key]=cible;
    }
    if(item===original&&JSON.stringify(dosage)===JSON.stringify(item.dosage||{})&&JSON.stringify(provenance)===JSON.stringify(item.dosageCommunApplique||{}))return original;
    return {...item,dosage,...(Object.keys(provenance).length?{dosageCommunApplique:provenance}:{})};
  });
  return {exercices,filled,updated,protectedCount,attached,change:exercices.some((e,i)=>e!==session.exercices[i])};
}
// Travail et intervalles d'une seule série, pour un exercice avec maintien répété.
// D/G successif : deux séquences sans pause supplémentaire de changement de côté.
// D/G simultané : cycles synchronisés ; si dosages asymétriques, cette hypothèse
// doit rester visible comme estimation (la chronologie exacte n'est pas prescrite).
function papRenfoCalculMaintiensRepetees(d,mode,{both,split,timeSides,label,requireValue,assumptions}){
  let mouvement=0;
  if(mode==='dyn_maintien'){
    const specifie=String(d.repDuration??'').trim()!=='';
    mouvement=specifie?requireValue(d.repDuration,`${label} : durée d’exécution hors maintien`,1,true,'repDuration'):PAP_RENFO_ESTIMATED_REP_SECONDS;
    if(!specifie)assumptions.push(`${label} : ${PAP_RENFO_ESTIMATED_REP_SECONDS} s d’exécution hors maintien par répétition estimées`);
  }
  const lire=(rep,hold,suffixe='')=>({n:requireValue(rep,`${label} : répétitions${suffixe}`,1,true,suffixe===' droite'?'rightReps':suffixe===' gauche'?'leftReps':'reps'),h:requireValue(hold,`${label} : tenue${suffixe}`,1,true,suffixe===' droite'?'rightHold':suffixe===' gauche'?'leftHold':'hold')});
  const a=split?lire(d.rightReps,d.rightHold,' droite'):lire(d.reps,d.hold),b=split?lire(d.leftReps,d.leftHold,' gauche'):a;
  if(mouvement===null||a.n===null||a.h===null||b.n===null||b.h===null)return {work:null,intervalles:null};
  const pa=mouvement+a.h,pb=mouvement+b.h;
  if(!both)return {work:a.n*pa,intervalles:a.n-1};
  if(timeSides==='each')return {work:a.n*pa+b.n*pb,intervalles:a.n-1+b.n-1};
  if(timeSides!=='total')assumptions.push(`${label} : maintiens simultanés ou successifs à préciser, cycles simultanés supposés`);
  if(a.n!==b.n||a.h!==b.h)assumptions.push(`${label} : maintiens simultanés asymétriques, cycles synchronisés supposés`);
  const commun=Math.min(a.n,b.n);
  return {work:commun*Math.max(pa,pb)+(a.n-commun)*pa+(b.n-commun)*pb,intervalles:Math.max(a.n,b.n)-1};
}
function papRenfoCalculDuree(r,id,detailsManquants=null) {
  const s=papRenfoTrouverSeance(r,id), o=s.organisation||{}, ex=s.exercices||[];
  const parts={warmup:0,work:0,repetitions:0,series:0,exercises:0,rounds:0,cooldown:0}, missing=[], assumptions=[], nonInclus=[];
  const read=(v,min=0,integer=true)=>{
    if(!['number','string'].includes(typeof v)||String(v).trim()==='')return null;
    const n=Number(v);return Number.isFinite(n)&&n>=min&&(!integer||Number.isSafeInteger(n))?n:null;
  };
  const desired=papRenfoValeurSeance(r,id,'duree').valeur;
  const sig=[desired,o.format,o.rounds,o.restRounds,o.restEx,o.warmup,o.cooldown,ex.map(e=>[e.id,!!e.libre,...['mode','series','reps','hold','workDuration','repDuration','rest','restAfter','side','perSide','rightReps','leftReps','rightHold','leftHold','timeSides'].map(k=>e.dosage?.[k]),...(String(e.dosage?.restReps??'').trim()!==''?[['restReps',e.dosage.restReps]]:[]),...(e.dosage?.mode==='dyn_duree'?[['timedDuration',e.dosage.timedDuration]]:[])])];
  // Conserver exactement les signatures historiques tant que le nouveau circuit
  // n'est pas actif ; les modes d'exercice figurent déjà dans la signature.
  const enchaine=o.format===PAP_RENFO_CIRCUIT_ENCHAINE;
  if(enchaine)sig.push(['circuit_enchaine',o.series,o.restSeries]);
  const signature=JSON.stringify(sig);
  const manque=(label,parametre=null,occurrenceId=null,champ=null)=>{missing.push(label);detailsManquants?.push({label,reference:parametre?{seanceId:id,parametre,...(occurrenceId?{occurrenceId}:{})}:null,champ});};
  const requireValue=(v,label,min=0,integer=true,parametre=null,occurrenceId=null)=>{const n=read(v,min,integer);if(n===null)manque(label,parametre,occurrenceId);return n;};
  const add=(key,value)=>{if(Number.isFinite(value)&&value>=0&&Number.isSafeInteger(parts[key]+value))parts[key]+=value;else manque('Durée hors limites calculables');};
  for(const k of ['warmup','cooldown'])if(String(o[k]??'').trim()!==''){
    const n=requireValue(o[k],k==='warmup'?'Échauffement':'Retour au calme',0,false,'organisation.'+k);if(n!==null)add(k,Math.round(n*60));
  }
  let tours=null;
  if(papRenfoOrganisationEffective(o)==='classique')tours=1;
  else if(papRenfoEstCircuit(o.format))tours=requireValue(o.rounds,'Nombre de tours',1,true,'organisation.rounds');
  else if(ex.length)manque('Organisation de la séance',null,null,'papRenfoDoseFormat');
  if(!ex.length)manque('Exercices sélectionnés',null,null,'papRenfoExerciseSearch');
  const seriesTour=enchaine?requireValue(o.series,'Nombre de séries par tour',1,true,'organisation.series'):null;
  ex.forEach((e,i)=>{
    const d=e.dosage||{}, label=`Exercice ${i+1}`, mode=d.mode||(PAP_RENFO_STATIC_IDS.has(e.id)?'iso':'dyn');
    const req=(v,libelle,min=0,integer=true,champ=null)=>requireValue(v,libelle,min,integer,champ?'exercice.'+champ:null,e.occurrenceId);
    const series=enchaine?seriesTour:req(d.series,`${label} : nombre de séries`,1,true,'series');
    const both=papRenfoSideEnabled(e)&&(d.side||'Les deux')==='Les deux';
    const timeSides=papRenfoTimeSides(e);
    const split=both&&d.perSide===true;
    let work=null, repetitions=null, intervallesMaintien=null;
    if(papRenfoMaintienRepete(mode)){
      const c=papRenfoCalculMaintiensRepetees(d,mode,{both,split,timeSides,label,requireValue:req,assumptions});
      work=c.work;intervallesMaintien=c.intervalles;
    }else if(mode==='dyn_duree'){
      // Durée chronométrée totale par série, tous côtés et pauses internes compris.
      work=req(d.timedDuration,`${label} : durée chronométrée par série`,1,true,'timedDuration');
      if(String(d.restReps??'').trim()!=='')req(d.restReps,`${label} : repos entre répétitions (compris dans la durée)`,0,true,'restReps');
    }else if(mode==='dyn'){
      // Ancienne donnée par série : ne jamais l'interpréter comme une durée unitaire.
      const legacy=!Object.hasOwn(d,'repDuration')&&String(d.workDuration??'').trim()!=='';
      if(legacy){
        const n=requireValue(d.workDuration,`${label} : ancienne durée d’une série`,1);
        if(n!==null){
          if(!both||d.timeSides==='total')work=n;
          else if(d.timeSides==='each'&&!split)work=2*n;
          else {work=n;assumptions.push(`${label} : durée ancienne comptée une fois, latéralité à préciser`);}
        }
      }else{
        const specified=String(d.repDuration??'').trim()!=='';
        const seconds=specified?req(d.repDuration,`${label} : durée par répétition`,1,true,'repDuration'):PAP_RENFO_ESTIMATED_REP_SECONDS;
        if(split){
          const a=req(d.rightReps,`${label} : répétitions droite`,1,true,'rightReps'),b=req(d.leftReps,`${label} : répétitions gauche`,1,true,'leftReps');
          if(a!==null&&b!==null){
            if(timeSides==='each')repetitions=a+b;
            else if(timeSides==='total')repetitions=Math.max(a,b);
            else {repetitions=Math.max(a,b);assumptions.push(`${label} : côtés différenciés, simultanéité ou succession non précisée`);}
          }
        }else{
          repetitions=req(d.reps,`${label} : répétitions`,1,true,'reps');
          if(repetitions!==null&&both){
            if(timeSides==='each')repetitions*=2;
            else if(timeSides!=='total')assumptions.push(`${label} : répétitions comptées une fois, latéralité à préciser`);
          }
        }
        if(seconds!==null&&repetitions!==null){
          work=seconds*repetitions;
          if(!specified)assumptions.push(`${label} : ${PAP_RENFO_ESTIMATED_REP_SECONDS} s par répétition estimées`);
        }
      }
    }else if(mode==='iso'){
      if(split){
        const a=req(d.rightHold,`${label} : tenue droite`,1,true,'rightHold'),b=req(d.leftHold,`${label} : tenue gauche`,1,true,'leftHold');
        if(a!==null&&b!==null){if(timeSides==='each')work=a+b;else if(timeSides==='total')work=Math.max(a,b);else {work=Math.max(a,b);assumptions.push(`${label} : tenues simultanées ou successives à préciser`);}}
      }else{
        const n=req(d.hold,`${label} : tenue`,1,true,'hold');
        if(n!==null){if(!both||timeSides==='total')work=n;else if(timeSides==='each')work=2*n;else {work=n;assumptions.push(`${label} : tenue comptée une fois, latéralité à préciser`);}}
      }
    }else manque(`${label} : mode d’exécution`);
    if(mode!=='dyn_duree'&&both&&timeSides==='each'&&!['each','total'].includes(d.timeSides)&&work!==null)assumptions.push(`${label} : réalisation successive, dosage par côté supposés pour l’estimation`);
    if(tours!==null&&series!==null&&work!==null)add('work',tours*series*work);
    // Repos facultatif : jamais une dose 0 inventée. Sans valeur, le calcul
    // historique porte sur les seuls éléments renseignés ; la portée est signalée.
    // Un intervalle sépare deux répétitions successives dans une série. En D/G
    // successif, la convention est une séquence de chaque côté : pas de repos
    // inter-répétition ajouté au changement de côté (transition non modélisée).
    if(mode==='dyn'||papRenfoMaintienRepete(mode)){
      const renseigne=d.restReps!==null&&d.restReps!==undefined&&String(d.restReps).trim()!=='';
      const legacy=mode==='dyn'&&!Object.hasOwn(d,'repDuration')&&String(d.workDuration??'').trim()!=='';
      const intervalles=papRenfoMaintienRepete(mode)?intervallesMaintien:repetitions===null?null:Math.max(0,repetitions-(both&&timeSides==='each'?2:1));
      if(!renseigne){if(!legacy&&(intervalles===null||intervalles>0))nonInclus.push(`${label} : repos entre répétitions non renseigné, non inclus`);}
      else if(legacy){manque(`${label} : préciser la durée par répétition avant de comptabiliser le repos entre répétitions (ancienne durée par série)`);}
      else {
        const pause=req(['number','string'].includes(typeof d.restReps)?d.restReps:null,`${label} : repos entre répétitions`,0,true,'restReps');
        if(pause!==null&&intervalles!==null&&series!==null&&tours!==null){
          add('repetitions',tours*series*intervalles*pause);
        }
      }
    }
    if(!enchaine&&series!==null&&series>1){const rest=req(d.rest,`${label} : repos entre séries`,0,true,'rest');if(rest!==null&&tours!==null)add('series',tours*(series-1)*rest);}
    if(i<ex.length-1){
      const rest=requireValue(String(d.restAfter??'').trim()!==''?d.restAfter:o.restEx,`${label} : ${enchaine?'transition vers l’exercice suivant':'repos avant l’exercice suivant'}`,0,true,String(d.restAfter??'').trim()!==''?'exercice.restAfter':'organisation.restEx',String(d.restAfter??'').trim()!==''?e.occurrenceId:null);
      if(rest!==null&&tours!==null&&(!enchaine||series!==null))add('exercises',tours*(enchaine?series:1)*rest);
    }
  });
  // R3 au niveau de l'enchaînement, R4 au niveau du tour ; aucune transition
  // additionnelle aux frontières (ni repos après la dernière série/le dernier tour).
  if(enchaine&&seriesTour!==null&&seriesTour>1){
    const rest=requireValue(o.restSeries,'Repos entre séries du circuit',0,true,'organisation.restSeries');
    if(rest!==null&&tours!==null)add('series',tours*(seriesTour-1)*rest);
  }
  if(tours!==null&&tours>1){const n=requireValue(o.restRounds,'Repos entre tours',0,true,'organisation.restRounds');if(n!==null)add('rounds',(tours-1)*n);}
  const total=Object.values(parts).reduce((a,b)=>a+b,0);
  if(!Number.isSafeInteger(total))manque('Durée hors limites calculables');
  return {parts,missing:[...new Set(missing)],assumptions:[...new Set(assumptions)],estimated:assumptions.length>0,nonInclus,total,complete:missing.length===0&&total>0,signature,desired};
}
function papRenfoDureeRetenue(r,id){
  const s=papRenfoTrouverSeance(r,id), c=papRenfoCalculDuree(r,id);
  return s.statut==='retenue'&&c.complete&&!c.estimated&&s.dureeCalculeeRetenue?.signature===c.signature&&s.dureeCalculeeRetenue?.secondes===c.total?c.total:null;
}

// 4e.4 — P10 : fondations techniques du Progressif Renforcement.
// Registre candidat des paramètres effectivement présents dans la source canonique.
// Ni cible par défaut, ni calcul de progression, ni stockage d'un second départ.
// L'éligibilité clinique finale et les conventions de calcul relèvent de l'étape 7.
const PAP_RENFO_PROGRESSION_REGISTRE = (() => {
  const entries = {};
  const add = (id,portee,champ,libelle,unite,type,min,max=null,condition=null) => {
    entries[id] = Object.freeze({id,portee,champ,libelle,unite,type,min,max,condition,
      methodes:Object.freeze(['choix','texte'].includes(type)?['cible']:['cible','increment'])});
  };
  add('seance.frequence','seance','frequence','Séances par semaine','seances/sem','entier',1,10);
  add('seance.duree','seance','duree','Durée souhaitée','min','decimal',Number.MIN_VALUE);
  add('seance.intensite','seance','intensite','Intensité (effort perçu)',null,'choix',null);
  add('organisation.rounds','organisation','rounds','Tours de circuit','tour','entier',1,null,'circuit');
  add('organisation.restRounds','organisation','restRounds','Repos entre tours','s','entier',0,null,'circuit');
  add('organisation.restEx','organisation','restEx','Transition entre exercices','s','entier',0);
  add('organisation.series','organisation','series','Séries / tour','serie','entier',1,null,'circuit_enchaine');
  add('organisation.restSeries','organisation','restSeries','Repos entre séries du circuit','s','entier',0,null,'circuit_enchaine');
  add('organisation.warmup','organisation','warmup','Échauffement','min','decimal',0);
  add('organisation.cooldown','organisation','cooldown','Retour au calme','min','decimal',0);
  for(const [champ,libelle,unite,min] of [['series','Séries','serie',1],['reps','Répétitions','rep',1],['hold','Tenue','s',1],['rest','Repos entre séries','s',0],['restReps','Repos entre répétitions','s',0],['timedDuration','Durée chronométrée / série','s',1]])
    add('commun.'+champ,'commun',champ,libelle+' (dosage commun)',unite,'entier',min);
  for(const [champ,libelle,unite,min,condition] of [
    ['series','Séries','serie',1,'series_exercice'],['reps','Répétitions','rep',1,'dyn_simple'],['hold','Tenue','s',1,'iso_simple'],
    ['timedDuration','Durée chronométrée / série','s',1,'dyn_duree'],['repDuration','Durée par répétition (hors maintien si associé)','s',1,'dyn'],['restReps','Repos entre répétitions','s',0,'pause_repetitions'],['rest','Repos entre séries','s',0,'series_exercice'],
    ['restAfter','Transition spécifique après cet exercice','s',0,'transition'],
    ['rightReps','Répétitions droite','rep',1,'dyn_split'],['leftReps','Répétitions gauche','rep',1,'dyn_split'],
    ['rightHold','Tenue droite','s',1,'iso_split'],['leftHold','Tenue gauche','s',1,'iso_split']])
    add('exercice.'+champ,'exercice',champ,libelle,unite,'entier',min,null,condition);
  add('exercice.variante','exercice','id','Variante technique',null,'choix',null,null,'variante');
  add('exercice.load','exercice','load','Résistance / assistance',null,'choix',null);
  add('exercice.loadDetail','exercice','loadDetail','Précision de résistance / assistance',null,'texte',null);
  return Object.freeze(entries);
})();
function papRenfoProgressionChoix(id,r,reference){
  if(id==='exercice.variante'){
    if(!reference||reference.parametre!==id||!papRenfoEstCanonique(r)||r.etat==='desactive')return [];
    const s=r.seances.find(s=>s.id===reference.seanceId),e=s?.exercices.find(e=>e.occurrenceId===reference.occurrenceId);
    return papRenfoVariantesInitiales(e).filter(id=>id===e.id||!s.exercices.some(x=>x!==e&&x.id===id));
  }
  if(id==='seance.intensite')return ['Légère','Modérée','Élevée','À adapter selon le contexte'];
  if(id==='exercice.load')return ['Poids du corps','Élastique','Charge / lest','Machine','Assistance','Autre'];
  return [];
}
function papRenfoProgressionRegistre(){return Object.values(PAP_RENFO_PROGRESSION_REGISTRE);}

// La référence n'est jamais un index DOM ni un identifiant catalogue.
// Elle ne vaut que dans la consultation et le modèle qui l'ont créée.
function papRenfoProgressionReference(ref){
  const p=ref&&typeof ref.parametre==='string'&&Object.hasOwn(PAP_RENFO_PROGRESSION_REGISTRE,ref.parametre)?PAP_RENFO_PROGRESSION_REGISTRE[ref.parametre]:null;
  if(!p||typeof ref.seanceId!=='string'||!ref.seanceId||
    (p.portee==='exercice'?(typeof ref.occurrenceId!=='string'||!ref.occurrenceId):Object.hasOwn(ref,'occurrenceId')))
    throw new Error('Référence de progression invalide');
  return p.portee==='exercice'?{seanceId:ref.seanceId,parametre:p.id,occurrenceId:ref.occurrenceId}:{seanceId:ref.seanceId,parametre:p.id};
}
function papRenfoProgressionLireSource(r,reference){
  const ref=papRenfoProgressionReference(reference), p=PAP_RENFO_PROGRESSION_REGISTRE[ref.parametre];
  if(!papRenfoEstCanonique(r))throw new Error('État canonique requis');
  const result=(etat,valeur=null,signature=null)=>({reference:ref,etat,valeur,unite:p.unite,type:p.type,calculable:etat==='renseigne'&&!['choix','texte'].includes(p.type),signature});
  const s=r.seances.find(s=>s.id===ref.seanceId);
  if(!s)return result('seance_absente');
  const e=p.portee==='exercice'?s.exercices.find(e=>e.occurrenceId===ref.occurrenceId):null;
  if(p.portee==='exercice'&&!e)return result('exercice_absent');
  const d=e?.dosage||{},o=s.organisation||{};
  const mode=e?(d.mode||(PAP_RENFO_STATIC_IDS.has(e.id)?'iso':'dyn')):null;
  const side=e&&papRenfoSideEnabled(e)?(d.side||'Les deux'):null;
  const split=side==='Les deux'&&d.perSide===true;
  const legacy=mode==='dyn'&&!Object.hasOwn(d,'repDuration')&&String(d.workDuration??'').trim()!=='';
  const maintien=papRenfoMaintienRepete(mode),dyn=mode==='dyn',iso=mode==='iso';
  const conditions={circuit:papRenfoEstCircuit(o.format),circuit_enchaine:o.format===PAP_RENFO_CIRCUIT_ENCHAINE,
    series_exercice:o.format!==PAP_RENFO_CIRCUIT_ENCHAINE,
    dyn:(dyn&&!legacy)||mode==='dyn_maintien',dyn_duree:mode==='dyn_duree',pause_repetitions:(dyn&&!legacy)||maintien||mode==='dyn_duree',
    dyn_simple:(dyn||maintien)&&!split,iso_simple:(iso||maintien)&&!split,
    dyn_split:(dyn||maintien)&&split,iso_split:(iso||maintien)&&split,
    transition:!!e&&s.exercices.indexOf(e)<s.exercices.length-1,variante:papRenfoProgressionChoix(p.id,r,ref).length>0};
  if(p.condition&&!conditions[p.condition])return result('non_eligible');
  const brut=p.id==='exercice.variante'?e.id:p.portee==='exercice'?d[p.champ]:p.portee==='commun'?s.dosageCommun?.[p.champ]:p.portee==='organisation'?o[p.champ]:p.champ==='intensite'?s.intensite:s[p.champ]?.valeur;
  if(p.portee==='seance'&&p.champ!=='intensite'&&s[p.champ]?.source!=='seance')return result('source_invalide');
  if(p.champ==='intensite'&&s.intensiteSource!=='seance')return result('source_invalide');
  const contexte=e?[e.id,!!e.libre,mode,side,split,d.timeSides??'',d.load??'',d.loadDetail??'',d.effort??'']:['circuit','circuit_enchaine'].includes(p.condition)?[o.format]:[];
  if(brut===undefined||brut===null||(typeof brut==='string'&&!brut.trim()))return result('non_renseigne',null,JSON.stringify([ref,contexte,null]));
  let valeur;
  if(p.type==='choix'){
    if(!papRenfoProgressionChoix(p.id,r,ref).includes(brut))return result('source_invalide');
    valeur=brut;
  }else if(p.type==='texte'){
    if(typeof brut!=='string')return result('source_invalide');
    valeur=brut;
  }else{
    if(typeof brut!=='string'&&typeof brut!=='number')return result('source_invalide');
    valeur=Number(brut);
    if(!Number.isFinite(valeur)||valeur<p.min||(p.max!==null&&valeur>p.max)||(p.type==='entier'&&!Number.isSafeInteger(valeur)))return result('source_invalide');
  }
  return result('renseigne',valeur,JSON.stringify([ref,contexte,valeur]));
}

// Signature de la séance : inclut aussi les paramètres non ciblés qui peuvent
// modifier un futur calendrier ou sa restitution. Ne dépend pas du DOM, du nom
// d'affichage, du statut retenu, ni de l'ordre des clés dans les objets.
// L'ordre des exercices est pertinent pour le plan, pas pour leur identité.
function papRenfoProgressionSignatureSeance(s){
  const values=(o,keys)=>keys.map(k=>o?.[k]??'');
  return JSON.stringify([s.id,s.type,s.frequence?.valeur,s.duree?.valeur,s.intensite,s.materiel,
    [...s.zones].sort(),[...s.jours].sort(),s.notes,
    values(s.organisation,['format','rounds','restRounds','restEx','warmup','cooldown']),
    values(s.dosageCommun,['series','reps','hold','rest']),
    ...(String(s.dosageCommun?.restReps??'').trim()!==''||String(s.dosageCommun?.timedDuration??'').trim()!==''?[['nouveau_gabarit',s.dosageCommun?.restReps??'',s.dosageCommun?.timedDuration??'']]:[]),
    s.exercices.map(e=>[e.occurrenceId,e.id,!!e.libre,e.nom??e.name??'',e.region??'',Object.hasOwn(e.dosage||{},'repDuration'),values(e.dosage,
      ['mode','series','reps','hold','workDuration','repDuration','rest','restAfter','load','loadDetail','effort','side','perSide','rightReps','leftReps','rightHold','leftHold','timeSides','note']),...(String(e.dosage?.restReps??'').trim()!==''?[['restReps',e.dosage.restReps]]:[]),...(e.dosage?.mode==='dyn_duree'?[['timedDuration',e.dosage.timedDuration??'']]:[]),...(e.varianteAutorisee!==undefined?[['varianteAutorisee',e.varianteAutorisee?.idDepart,e.varianteAutorisee?.idCible,e.varianteAutorisee?.conditions,e.varianteAutorisee?.dosage,!!e.varianteAutorisee?.aReexaminer]]:[])]),
    ...(s.organisation?.format===PAP_RENFO_CIRCUIT_ENCHAINE?[['circuit_enchaine',s.organisation.series??'',s.organisation.restSeries??'']]:[])]);
}
// Capture technique à la demande, non médicale : pas de valeur de départ éditable.
// Une cible avec départ non renseigné est possible, mais non calculable.
function papRenfoProgressionCapturerSources(r,references){
  if(!papRenfoEstCanonique(r)||!Array.isArray(references)||!references.length)throw new Error('Sources de progression invalides');
  if(r.etat==='desactive')throw new Error('Composante exclue');
  const vus=new Set(),seances=new Map();
  const parametres=references.map(reference=>{
    const source=papRenfoProgressionLireSource(r,reference),cle=JSON.stringify(source.reference);
    if(vus.has(cle)||!['renseigne','non_renseigne'].includes(source.etat))throw new Error('Source de progression indisponible ou dupliquée');
    vus.add(cle);
    const s=papRenfoTrouverSeance(r,source.reference.seanceId);
    seances.set(s.id,papRenfoProgressionSignatureSeance(s));
    return {reference:source.reference,signature:source.signature};
  });
  return {version:1,parametres,seances:[...seances].map(([seanceId,signature])=>({seanceId,signature}))};
}
// Comparaison pure : ne modifie ni les sources, ni les cibles, ni un calendrier.
// Étape 7 : raccorder cette comparaison aux mutations, marquer durablement la
// retenue caduque, ne remplacer la capture qu'après réexamen volontaire.
function papRenfoProgressionComparerSources(r,capture){
  if(!papRenfoEstCanonique(r)||capture?.version!==1||!Array.isArray(capture.parametres)||!capture.parametres.length||!Array.isArray(capture.seances))throw new Error('Capture de progression invalide');
  const refs=capture.parametres.map(p=>papRenfoProgressionReference(p?.reference));
  const ids=new Set(refs.map(ref=>ref.seanceId));
  if(new Set(refs.map(ref=>JSON.stringify(ref))).size!==refs.length||capture.parametres.some(p=>typeof p.signature!=='string')||
    capture.seances.length!==ids.size||new Set(capture.seances.map(p=>p?.seanceId)).size!==ids.size||capture.seances.some(p=>!ids.has(p?.seanceId)||typeof p.signature!=='string'))throw new Error('Capture de progression invalide');
  const parametres=capture.parametres.map(p=>{
    const source=papRenfoProgressionLireSource(r,p.reference);
    return {reference:source.reference,etat:source.etat,modifie:source.signature===null||source.signature!==p.signature};
  });
  const seances=capture.seances.map(p=>{
    const s=r.seances.find(s=>s.id===p.seanceId);
    return {seanceId:p.seanceId,absente:!s,modifie:!s||papRenfoProgressionSignatureSeance(s)!==p.signature};
  });
  const exclue=r.etat==='desactive';
  return {exclue,aReexaminer:exclue||parametres.some(p=>p.modifie)||seances.some(s=>s.modifie),parametres,seances};
}
