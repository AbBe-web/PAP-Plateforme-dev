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

  souplesse: papSouplesseCreerEtatCanonique(),

  equilibre: papEquilibreCreerEtatCanonique(),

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
  if(papRenfoEstCanonique(r)){const a=papRenfoArbitrageDuree(r,s.id);if((a.requis||a.ecart||s.sourceDureeInitiale==='calculee')&&papRenfoDureeRetenue(r,s.id)===null&&!papRenfoDureeSouhaiteeArbitreeRetenue(r,s.id,a))return false;}
  const f=papRenfoValeurSeance(r,s.id,"frequence").valeur,n=Number(f);
  return !!f.trim() && Number.isInteger(n) && n>=1 && n<=10;
}
function papRenfoDureePourProjection(r,id) {
  const secondes=papRenfoDureeRetenue(r,id);
  if(secondes===null&&papRenfoEstCanonique(r)){
    const s=papRenfoTrouverSeance(r,id),a=papRenfoArbitrageDuree(r,id);
    if((a.requis||a.ecart||s.sourceDureeInitiale==='calculee')&&!papRenfoDureeSouhaiteeArbitreeRetenue(r,id,a))return {valeur:''};
  }
  return secondes===null?{valeur:papRenfoValeurSeance(r,id,"duree").valeur}:{valeur:String(secondes/60),secondes,...(papRenfoCalculDuree(r,id).estimated?{estimee:true}:{})};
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
    ...(duree.estimee?{estimee:true}:{}),volumeSecondes:papRenfoTempsValide(hebdo)?hebdo:null,retenue:papRenfoSeanceRetenueValide(r,s)};
}
function papRenfoBilanTotal(rows) {
  const nombreTypes=rows.length;
  const frequence=nombreTypes&&rows.every(s=>s.frequence!==null)?rows.reduce((n,s)=>n+s.frequence,0):null;
  const volume=nombreTypes&&rows.every(s=>s.volumeSecondes!==null)?rows.reduce((n,s)=>n+s.volumeSecondes,0):null;
  return {nombreTypes,frequence,volumeSecondes:papRenfoTempsValide(volume)?volume:null,...(rows.some(x=>x.estimee)?{estimee:true}:{})};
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
    organisation:champs(source.organisation,["format","rounds","cycles","niveau","restRounds","restCycles","restEx","warmup","cooldown","series","restSeries"]),
    dosageCommun:champs(source.dosageCommun,["series","baseDuration","reps","dynamicBasis","repDuration","hold","rest","restReps","timedDuration"]),notes:texte(source.notes)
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
  if (!e || e.libre || !['dyn','dyn_duree','dyn_duree_reps'].includes(e.dosage?.mode||'dyn') || papRenfoSideEnabled(e)) return [];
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
  return papArbitrageDureeSeance(papRenfoTrouverSeance(r,id),c);
}
// 5f — temps comptabilisés hors exécution et repos/rép. Le résultat reste
// une borne de travail issue du dosage (pas une recommandation clinique).
function papDureeMinimumRenseigne(c){
  const keys=['warmup','cooldown','series','exercises','rounds','preparation','recuperation','tours','transitions'];
  return keys.reduce((a,k)=>a+(Number.isFinite(c.parts?.[k])?c.parts[k]:0),0)*(c.distribution?(c.fois??0):1);
}
function papArbitrageDureeSeance(s,c){
  const n=Number(c.desired), saisie=String(c.desired??'').trim()!==''&&papRenfoTempsValide(n*60)?n*60:null;
  const complete=!!c.complete&&papRenfoTempsValide(c.total),exacte=complete&&!c.estimated;
  const minimum=papDureeMinimumRenseigne(c),souhaiteePossible=saisie===null||minimum<=saisie+1e-7;
  const ecart=complete&&saisie!==null&&Math.abs(c.total-saisie)>1e-7;
  const historique=complete&&s.statut==='retenue'&&s.dureeCalculeeRetenue?.signature===c.signature&&s.dureeCalculeeRetenue?.secondes===c.total&&(!c.estimated||s.dureeCalculeeRetenue.estimee===true);
  const souhaitee=ecart&&souhaiteePossible&&s.arbitrageDureeSouhaitee===c.signature;
  const calculee=complete&&(s.arbitrageDuree===c.signature||historique);
  // Deux preuves concurrentes ne constituent pas un arbitrage valide.
  const choix=souhaitee===calculee?null:souhaitee?'souhaitee':'calculee';
  return {saisie,exacte,complete,ecart,minimum,souhaiteePossible,requis:!!((ecart&&!choix)||(!souhaiteePossible&&choix!=='calculee')),accepte:!!choix,choix,signature:c.signature};
}
function papRenfoDureeSouhaiteeArbitreeRetenue(r,id,a=papRenfoArbitrageDuree(r,id)){
  const s=papRenfoTrouverSeance(r,id);
  return a.choix==='souhaitee'&&s.statut==='retenue'&&s.sourceDureeInitiale==='souhaitee'&&!s.dureeCalculeeRetenue;
}
function papRenfoArbitrerDuree(r,id,choix){
  if(!papRenfoEstCanonique(r)||r.etat==='desactive'||!['calculee','souhaitee'].includes(choix))return false;
  const s=papRenfoTrouverSeance(r,id), a=papRenfoArbitrageDuree(r,id);
  if((!a.ecart&&!(a.complete&&!a.exacte&&a.saisie===null&&choix==='calculee'))||a.choix===choix||choix==='souhaitee'&&!a.souhaiteePossible)return false;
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
  if ((!calcul.complete || calcul.estimated&&papRenfoArbitrageDuree(renforcement,id,calcul).choix!=='calculee') && (!duree.valeur.trim() || !Number.isFinite(Number(duree.valeur)) || Number(duree.valeur) <= 0)) {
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
  seance.dureeCalculeeRetenue = choix!=='souhaitee' && calcul.complete && (!calcul.estimated||choix==='calculee') ? {signature:calcul.signature,secondes:calcul.total,...(calcul.estimated?{estimee:true}:{})} : null;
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
      const champs=['mode','series','rest','baseDuration','reps','repDuration','hold','rightReps','leftReps','rightHold','leftHold','restReps','timedDuration'];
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
  // Aucune organisation n'est déduite de l'absence de choix. Les valeurs
  // conservées d'une autre organisation restent inactives jusqu'à un choix
  // explicite du médecin.
  return o.format||'';
}
function papRenfoEstCircuit(format){return format==='circuit'||format===PAP_RENFO_CIRCUIT_ENCHAINE;}
function papRenfoMaintienRepete(mode){return mode==='iso_repete'||mode==='dyn_maintien';}
function papRenfoModeDose(e){return e.dosage?.mode||(PAP_RENFO_STATIC_IDS.has(e.id)?'iso':'dyn');}
// Contrat RENFO-CLARIFICATION : la durée de la dose de base est une donnée
// unique pour les exécutions dynamiques chronométrées et statiques simples.
// hold/timedDuration restent des alias de lecture des états antérieurs ; dès
// que baseDuration existe, eux seuls deviennent inactifs pour le calcul.
function papRenfoModeDureeBase(mode){return mode==='dyn_duree'||mode==='dyn_duree_reps'||mode==='iso';}
function papRenfoModeRepetitionsDynamiques(mode){return mode==='dyn'||mode==='dyn_duree_reps'||mode==='dyn_maintien';}
// La coexistence d'une durée et de répétitions dans le gabarit commun ne
// permet pas de déduire leur relation. Le choix n'est enregistré que dans ce
// cas ambigu : la durée seule et les répétitions seules restent déterministes.
function papRenfoEtatDosageDynamiqueCommun(c={}){
  const positif=v=>['string','number'].includes(typeof v)&&String(v).trim()!==''&&Number.isSafeInteger(Number(v))&&Number(v)>=1;
  const duree=positif(c.baseDuration),repetitions=positif(c.reps);
  if(duree&&repetitions){
    const choix=['reps','duration_reps'].includes(c.dynamicBasis)?c.dynamicBasis:'';
    return {duree,repetitions,ambigu:!choix,choix,mode:choix==='reps'?'dyn':choix==='duration_reps'?'dyn_duree_reps':null};
  }
  if(duree)return {duree,repetitions,ambigu:false,choix:'duration',mode:'dyn_duree'};
  if(repetitions)return {duree,repetitions,ambigu:false,choix:'reps',mode:'dyn'};
  return {duree,repetitions,ambigu:false,choix:'',mode:null};
}
function papRenfoLireDureeBase(d={},mode=''){
  if(Object.hasOwn(d,'baseDuration'))return d.baseDuration;
  if(mode==='dyn_duree'||mode==='dyn_duree_reps')return d.timedDuration;
  if(mode==='iso')return d.hold;
  return undefined;
}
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
  const v=session.organisation?.format==='classique'?{series:c.series,rest:c.rest}:{};
  const dynamique=['dyn','dyn_duree','dyn_duree_reps'].includes(mode),etat=papRenfoEtatDosageDynamiqueCommun(c);
  // En cas d'arbitrage commun manquant, séries et repos de séries restent
  // applicables, mais aucune dose dynamique n'est inventée. Le statique garde
  // la durée commune, dont le sens est univoque pour lui.
  if(dynamique&&etat.ambigu)return v;
  const split=papRenfoSideEnabled(item)&&d.perSide===true&&(d.side||'Les deux')==='Les deux';
  const legacy=mode==='dyn'&&!Object.hasOwn(d,'repDuration')&&String(d.workDuration??'').trim()!=='';
  // Le nouveau gabarit commun n'applique que des champs visibles et canoniques.
  // Les anciens hold/timedDuration restent conservés dans l'état et lisibles par
  // le calcul des prescriptions historiques, mais ne sont jamais réinjectés à
  // l'insu de l'utilisateur dans une dose de base.
  if(papRenfoModeDureeBase(mode))v.baseDuration=c.baseDuration;
  const keys=papRenfoModeRepetitionsDynamiques(mode)&&!legacy?['reps']:[];
  for(const key of keys){if(split){const suffix=key==='reps'?'Reps':'Hold';v['right'+suffix]=c[key];v['left'+suffix]=c[key];}else v[key]=c[key];}
  // Durée/rép. et repos/rép. décrivent uniquement une prescription fondée
  // sur des répétitions seules. En « durée + répétitions », les mouvements et
  // les pauses éventuelles sont contenus dans la durée totale prescrite.
  if(mode==='dyn'&&!legacy){v.repDuration=c.repDuration;v.restReps=c.restReps;}
  return v;
}
function papRenfoModeDynamiqueCommun(session,item,remplacer=false){
  const c=session.dosageCommun||{},d=item.dosage||{},p=item.dosageCommunApplique||{},mode=papRenfoModeDose(item);
  if(!['dyn','dyn_duree','dyn_duree_reps'].includes(mode))return item;
  const etat=papRenfoEtatDosageDynamiqueCommun(c),cible=etat.mode;
  if(!cible||etat.ambigu)return item;
  if(cible===mode)return item;
  const herite=k=>Object.hasOwn(p,k)&&String(p[k])===String(d[k]??'');
  const personnel=k=>String(d[k]??'').trim()!==''&&!herite(k);
  const actifs=mode==='dyn'?['reps']:mode==='dyn_duree'?['baseDuration','timedDuration']:['baseDuration','timedDuration','reps'];
  if(!remplacer&&actifs.some(personnel))return item;
  return {...item,dosage:{...d,mode:cible},dosageCommunApplique:{...p,mode:cible}};
}
// Noyau commun : protection de la provenance par champ ; aucune dose implicite.
function papAppliquerChampsDosageCommun(item,values,valid,remplacer=false){
  let filled=0,updated=0,protectedCount=0,attached=0;
  const dosage={...(item.dosage||{})},provenance={...(item.dosageCommunApplique||{})};
    for(const [key,value] of Object.entries(values)){
      if(!valid(key,value))continue;
      const cible=String(value),current=String(dosage[key]??'');
      const vide=current.trim()==='',herite=Object.hasOwn(provenance,key)&&String(provenance[key])===current;
      if(!vide&&!herite&&!remplacer){protectedCount++;continue;}
      if(current!==cible){dosage[key]=cible;if(vide)filled++;else updated++;}
      if(!herite){provenance[key]=cible;attached++;}else provenance[key]=cible;
    }
  return {dosage,provenance,filled,updated,protectedCount,attached};
}
function papRenfoPreparerApplicationDosageCommun(session,{occurrenceId=null,remplacer=false}={}){
  let filled=0,updated=0,protectedCount=0,attached=0;
  const valid=(key,value)=>['string','number'].includes(typeof value)&&String(value).trim()!==''&&Number.isSafeInteger(Number(value))&&Number(value)>= (['rest','restReps'].includes(key)?0:1);
  const exercices=(session.exercices||[]).map(original=>{
    if(occurrenceId!==null&&original.occurrenceId!==occurrenceId)return original;
    let item=papRenfoModeDynamiqueCommun(session,original,remplacer);
    if(item!==original){updated++;attached++;}
    // Les répétitions communes ne changent jamais l'échelle d'un statique :
    // répéter une dose statique relève des séries, pas d'une activation cachée.
    const q=papAppliquerChampsDosageCommun(item,papRenfoValeursDosageCommun(session,item),valid,remplacer);
    const {dosage,provenance}=q;filled+=q.filled;updated+=q.updated;protectedCount+=q.protectedCount;attached+=q.attached;
    if(item===original&&JSON.stringify(dosage)===JSON.stringify(item.dosage||{})&&JSON.stringify(provenance)===JSON.stringify(item.dosageCommunApplique||{}))return original;
    return {...item,dosage,...(Object.keys(provenance).length?{dosageCommunApplique:provenance}:{})};
  });
  return {exercices,filled,updated,protectedCount,attached,change:exercices.some((e,i)=>e!==session.exercices[i])};
}
// Travail et intervalles d'une seule série, pour un exercice avec maintien répété.
// D/G successif : deux séquences sans pause supplémentaire de changement de côté.
// D/G simultané : cycles synchronisés ; si dosages asymétriques, cette hypothèse
// doit rester visible comme estimation (la chronologie exacte n'est pas prescrite).
function papRenfoCalculMaintiensRepetees(d,mode,{both,split,timeSides,label,requireValue,assumptions,estime=(message)=>assumptions.push(message)}){
  let mouvement=0;
  if(mode==='dyn_maintien'){
    const specifie=String(d.repDuration??'').trim()!=='';
    mouvement=specifie?requireValue(d.repDuration,`${label} : durée d’exécution hors maintien`,1,true,'repDuration'):PAP_RENFO_ESTIMATED_REP_SECONDS;
    if(!specifie)estime(`${label} : ${PAP_RENFO_ESTIMATED_REP_SECONDS} s d’exécution hors maintien par répétition estimées`,'repDuration');
  }
  const lire=(rep,hold,suffixe='')=>({n:requireValue(rep,`${label} : répétitions${suffixe}`,1,true,suffixe===' droite'?'rightReps':suffixe===' gauche'?'leftReps':'reps'),h:requireValue(hold,`${label} : tenue${suffixe}`,1,true,suffixe===' droite'?'rightHold':suffixe===' gauche'?'leftHold':'hold')});
  const a=split?lire(d.rightReps,d.rightHold,' droite'):lire(d.reps,d.hold),b=split?lire(d.leftReps,d.leftHold,' gauche'):a;
  if(mouvement===null||a.n===null||a.h===null||b.n===null||b.h===null)return {work:null,intervalles:null};
  const pa=mouvement+a.h,pb=mouvement+b.h;
  if(!both)return {work:a.n*pa,intervalles:a.n-1};
  if(timeSides==='each')return {work:a.n*pa+b.n*pb,intervalles:a.n-1+b.n-1};
  if(timeSides!=='total')estime(`${label} : maintiens simultanés ou successifs à préciser, cycles simultanés supposés`,'timeSides');
  if(a.n!==b.n||a.h!==b.h)estime(`${label} : maintiens simultanés asymétriques, cycles synchronisés supposés`,'timeSides','rightReps','leftReps','rightHold','leftHold');
  const commun=Math.min(a.n,b.n);
  return {work:commun*Math.max(pa,pb)+(a.n-commun)*pa+(b.n-commun)*pb,intervalles:Math.max(a.n,b.n)-1};
}
function papRenfoCalculDuree(r,id,detailsManquants=null,detailsEstimes=null) {
  const s=papRenfoTrouverSeance(r,id), o=s.organisation||{}, ex=s.exercices||[];
  const desired=papRenfoValeurSeance(r,id,'duree').valeur;
  const organisationR3=Object.hasOwn(o,'cycles')||Object.hasOwn(o,'restCycles')?[['organisation_r3',o.cycles??'',o.restCycles??'']]:[];
  // Sans donnée R3, conserver exactement la signature antérieure : une séance
  // successif déjà retenue ne devient pas caduque au seul chargement du code.
  const sig=[desired,o.format,o.rounds,o.restRounds,o.restEx,o.warmup,o.cooldown,...organisationR3,ex.map(e=>[e.id,!!e.libre,...['mode','series','reps','hold','workDuration','repDuration','rest','restAfter','side','perSide','rightReps','leftReps','rightHold','leftHold','timeSides'].map(k=>e.dosage?.[k]),...(String(e.dosage?.restReps??'').trim()!==''?[['restReps',e.dosage.restReps]]:[]),...(Object.hasOwn(e.dosage||{},'baseDuration')?[['baseDuration',e.dosage.baseDuration]]:[]),...(['dyn_duree','dyn_duree_reps'].includes(e.dosage?.mode)&&!Object.hasOwn(e.dosage||{},'baseDuration')?[['timedDuration',e.dosage.timedDuration]]:[])])];
  // Conserver exactement les signatures historiques tant que le nouveau circuit
  // n'est pas actif ; les modes d'exercice figurent déjà dans la signature.
  const enchaine=o.format===PAP_RENFO_CIRCUIT_ENCHAINE;
  if(enchaine)sig.push(['circuit_enchaine',o.series,o.restSeries]);
  const signature=JSON.stringify(sig);
  return papCalculDureeOrganisee(s,desired,signature,detailsManquants,null,detailsEstimes);
}
// Noyau arithmétique commun : une seule comptabilisation des séries, tours et transitions.
function papCalculDureeOrganisee(s,desired,signature,detailsManquants=null,lireSerie=null,detailsEstimes=null){
  const id=s.id,o=s.organisation||{},ex=s.exercices||[],enchaine=o.format===PAP_RENFO_CIRCUIT_ENCHAINE,successif=o.format==='classique',circuitHistorique=o.format==='circuit';
  const parts={warmup:0,work:0,repetitions:0,series:0,exercises:0,rounds:0,cooldown:0}, missing=[], assumptions=[], nonInclus=[];
  const read=(v,min=0,integer=true)=>{
    if(!['number','string'].includes(typeof v)||String(v).trim()==='')return null;
    const n=Number(v);return Number.isFinite(n)&&n>=min&&(!integer||Number.isSafeInteger(n))?n:null;
  };
  const manque=(label,parametre=null,occurrenceId=null,champ=null)=>{missing.push(label);detailsManquants?.push({label,reference:parametre?{seanceId:id,parametre,...(occurrenceId?{occurrenceId}:{})}:null,champ});};
  const requireValue=(v,label,min=0,integer=true,parametre=null,occurrenceId=null)=>{const n=read(v,min,integer);if(n===null)manque(label,parametre,occurrenceId);return n;};
  const add=(key,value)=>{if(Number.isFinite(value)&&value>=0&&Number.isSafeInteger(parts[key]+value))parts[key]+=value;else manque('Durée hors limites calculables');};
  for(const k of ['warmup','cooldown'])if(String(o[k]??'').trim()!==''){
    const n=requireValue(o[k],k==='warmup'?'Échauffement':'Retour au calme',0,false,'organisation.'+k);if(n!==null)add(k,Math.round(n*60));
  }
  let tours=null;
  // Compatibilité des prescriptions successives antérieures à R3 : l'absence
  // du nouveau champ signifie un cycle. Une valeur explicitement vidée reste
  // incomplète ; aucune organisation n'est déduite si format est absent.
  if(successif)tours=requireValue(Object.hasOwn(o,'cycles')?o.cycles:1,'Nombre de cycles du programme',1,true,'organisation.cycles');
  else if(papRenfoEstCircuit(o.format))tours=requireValue(o.rounds,'Nombre de tours',1,true,'organisation.rounds');
  else if(ex.length)manque('Organisation de la séance',null,null,'papRenfoDoseFormat');
  if(!ex.length)manque('Exercices sélectionnés',null,null,'papRenfoExerciseSearch');
  const seriesTour=enchaine?requireValue(o.series,'Nombre de séries par tour',1,true,'organisation.series'):null;
  ex.forEach((e,i)=>{
    const d=e.dosage||{}, label=`Exercice ${i+1}`, mode=d.mode||(PAP_RENFO_STATIC_IDS.has(e.id)?'iso':'dyn');
    const req=(v,libelle,min=0,integer=true,champ=null)=>requireValue(v,libelle,min,integer,champ?'exercice.'+champ:null,e.occurrenceId);
    const estime=(message,...champs)=>{assumptions.push(message);for(const champ of champs)detailsEstimes?.push({label:message,occurrenceId:e.occurrenceId,champ});};
    const series=enchaine?seriesTour:(successif||circuitHistorique?req(d.series,`${label} : nombre de séries`,1,true,'series'):null);
    const both=papRenfoSideEnabled(e)&&(d.side||'Les deux')==='Les deux';
    const timeSides=papRenfoTimeSides(e);
    const split=both&&d.perSide===true;
    let work=null, repetitions=null, intervallesMaintien=null;
    if(lireSerie){
      const resultat=lireSerie(d,req,assumptions,label);work=resultat.work;intervallesMaintien=resultat.intervalles;
    }else if(papRenfoMaintienRepete(mode)){
      const c=papRenfoCalculMaintiensRepetees(d,mode,{both,split,timeSides,label,requireValue:req,assumptions,estime});
      work=c.work;intervallesMaintien=c.intervalles;
    }else if(mode==='dyn_duree'||mode==='dyn_duree_reps'){
      // La durée est le temps total de la dose de base. Dans le mode combiné,
      // le nombre de mouvements décrit cette même dose : les mouvements et
      // les pauses éventuelles sont compris dans la durée, jamais ajoutés.
      work=req(papRenfoLireDureeBase(d,mode),`${label} : durée de la dose de base`,1,true,'baseDuration');
      if(mode==='dyn_duree_reps')repetitions=req(d.reps,`${label} : répétitions`,1,true,'reps');
    }else if(mode==='dyn'){
      // Ancienne donnée par série : ne jamais l'interpréter comme une durée unitaire.
      const legacy=!Object.hasOwn(d,'repDuration')&&String(d.workDuration??'').trim()!=='';
      if(legacy){
        const n=requireValue(d.workDuration,`${label} : ancienne durée d’une série`,1);
        if(n!==null){
          if(!both||d.timeSides==='total')work=n;
          else if(d.timeSides==='each'&&!split)work=2*n;
          else {work=n;estime(`${label} : durée ancienne comptée une fois, latéralité à préciser`,'timeSides');}
        }
      }else{
        const specified=String(d.repDuration??'').trim()!=='';
        const seconds=specified?req(d.repDuration,`${label} : durée par répétition`,1,true,'repDuration'):PAP_RENFO_ESTIMATED_REP_SECONDS;
        if(split){
          const a=req(d.rightReps,`${label} : répétitions droite`,1,true,'rightReps'),b=req(d.leftReps,`${label} : répétitions gauche`,1,true,'leftReps');
          if(a!==null&&b!==null){
            if(timeSides==='each')repetitions=a+b;
            else if(timeSides==='total')repetitions=Math.max(a,b);
            else {repetitions=Math.max(a,b);estime(`${label} : côtés différenciés, simultanéité ou succession non précisée`,'timeSides');}
          }
        }else{
          repetitions=req(d.reps,`${label} : répétitions`,1,true,'reps');
          if(repetitions!==null&&both){
            if(timeSides==='each')repetitions*=2;
            else if(timeSides!=='total')estime(`${label} : répétitions comptées une fois, latéralité à préciser`,'timeSides');
          }
        }
        if(seconds!==null&&repetitions!==null){
          work=seconds*repetitions;
          if(!specified)estime(`${label} : ${PAP_RENFO_ESTIMATED_REP_SECONDS} s par répétition estimées`,'repDuration');
        }
      }
    }else if(mode==='iso'){
      if(split){
        const base=papRenfoLireDureeBase(d,mode);
        const a=req(Object.hasOwn(d,'baseDuration')?base:d.rightHold,`${label} : durée droite`,1,true,Object.hasOwn(d,'baseDuration')?'baseDuration':'rightHold'),b=req(Object.hasOwn(d,'baseDuration')?base:d.leftHold,`${label} : durée gauche`,1,true,Object.hasOwn(d,'baseDuration')?'baseDuration':'leftHold');
        if(a!==null&&b!==null){if(timeSides==='each')work=a+b;else if(timeSides==='total')work=Math.max(a,b);else {work=Math.max(a,b);estime(`${label} : tenues simultanées ou successives à préciser`,'timeSides');}}
      }else{
        const n=req(papRenfoLireDureeBase(d,mode),`${label} : durée de la dose de base`,1,true,'baseDuration');
        if(n!==null){if(!both||timeSides==='total')work=n;else if(timeSides==='each')work=2*n;else {work=n;estime(`${label} : tenue comptée une fois, latéralité à préciser`,'timeSides');}}
      }
    }else manque(`${label} : mode d’exécution`);
    if(!['dyn_duree','dyn_duree_reps'].includes(mode)&&both&&timeSides==='each'&&!['each','total'].includes(d.timeSides)&&work!==null)estime(`${label} : réalisation successive, dosage par côté supposés pour l’estimation`,'timeSides');
    if(tours!==null&&series!==null&&work!==null)add('work',tours*series*work);
    // Repos facultatif : jamais une dose 0 inventée. Sans valeur, le calcul
    // historique porte sur les seuls éléments renseignés ; la portée est signalée.
    // Un intervalle sépare deux répétitions successives dans une série. En D/G
    // successif, la convention est une séquence de chaque côté : pas de repos
    // inter-répétition ajouté au changement de côté (transition non modélisée).
    if(lireSerie){
      const pause=String(d.restReps??'').trim()===''?null:req(d.restReps,`${label} : repos entre répétitions`,0,true,'restReps');
      if(intervallesMaintien===null&&pause>0){const champs=d.side==='separate'?['rightReps','leftReps']:['reps'];const absents=champs.filter(k=>read(d[k],1)===null);if(absents.length)for(const k of absents)manque(`${label} : nombre de répétitions nécessaire pour calculer les repos`,'exercice.'+k,e.occurrenceId);else manque(`${label} : nombre de répétitions nécessaire pour calculer les repos`);}
      else if(intervallesMaintien>0&&pause===null){manque(`${label} : repos entre répétitions non renseigné (0 si aucun)`,'exercice.restReps',e.occurrenceId);nonInclus.push(`${label} : repos entre répétitions non inclus`);}
      else if(pause!==null&&intervallesMaintien!==null&&series!==null&&tours!==null)add('repetitions',tours*series*intervallesMaintien*pause);
    }else if(mode==='dyn'||papRenfoMaintienRepete(mode)){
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
    if((successif||circuitHistorique)&&series!==null&&series>1){const rest=req(d.rest,`${label} : ${successif?'récupération post-exercice':'repos entre séries'}`,0,true,'rest');if(rest!==null&&tours!==null)add('series',tours*(series-1)*rest);}
    if((successif||papRenfoEstCircuit(o.format))&&i<ex.length-1){
      const rest=requireValue(String(d.restAfter??'').trim()!==''?d.restAfter:o.restEx,`${label} : transition vers l’exercice suivant`,0,true,String(d.restAfter??'').trim()!==''?'exercice.restAfter':'organisation.restEx',String(d.restAfter??'').trim()!==''?e.occurrenceId:null);
      if(rest!==null&&tours!==null&&(!enchaine||series!==null))add('exercises',tours*(enchaine?series:1)*rest);
    }
  });
  // R3 au niveau de l'enchaînement, R4 au niveau du tour ; aucune transition
  // additionnelle aux frontières (ni repos après la dernière série/le dernier tour).
  if(enchaine&&seriesTour!==null&&seriesTour>1){
    const rest=requireValue(o.restSeries,'Repos entre séries du circuit',0,true,'organisation.restSeries');
    if(rest!==null&&tours!==null)add('series',tours*(seriesTour-1)*rest);
  }
  if(tours!==null&&tours>1){
    const n=successif
      ?requireValue(o.restCycles,'Récupération entre cycles',0,true,'organisation.restCycles')
      :requireValue(o.restRounds,'Repos entre tours',0,true,'organisation.restRounds');
    if(n!==null)add('rounds',(tours-1)*n);
  }
  const total=Object.values(parts).reduce((a,b)=>a+b,0);
  if(!Number.isSafeInteger(total))manque('Durée hors limites calculables');
  return {parts,missing:[...new Set(missing)],assumptions:[...new Set(assumptions)],estimated:assumptions.length>0,nonInclus,total,complete:missing.length===0&&total>0,signature,desired};
}
function papRenfoDureeRetenue(r,id){
  const s=papRenfoTrouverSeance(r,id), c=papRenfoCalculDuree(r,id);
  return s.statut==='retenue'&&c.complete&&(!c.estimated||s.dureeCalculeeRetenue?.estimee===true)&&s.dureeCalculeeRetenue?.signature===c.signature&&s.dureeCalculeeRetenue?.secondes===c.total?c.total:null;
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
  add('organisation.restRounds','organisation','restRounds','Repos entre tours','s','entier',0,null,'circuit_plusieurs_tours');
  add('organisation.cycles','organisation','cycles','Cycles du programme','cycle','entier',1,null,'successif');
  add('organisation.restCycles','organisation','restCycles','Récupération entre cycles','s','entier',0,null,'successif_plusieurs_cycles');
  add('organisation.restEx','organisation','restEx','Transition entre exercices','s','entier',0,null,'organisation_choisie');
  add('organisation.series','organisation','series','Séries / tour','serie','entier',1,null,'circuit_enchaine');
  add('organisation.restSeries','organisation','restSeries','Repos entre séries du circuit','s','entier',0,null,'circuit_enchaine');
  add('organisation.warmup','organisation','warmup','Échauffement','min','decimal',0);
  add('organisation.cooldown','organisation','cooldown','Retour au calme','min','decimal',0);
  for(const [champ,libelle,unite,min,condition] of [['series','Séries','serie',1],['baseDuration','Durée de la dose de base','s',1],['reps','Répétitions','rep',1],['repDuration','Durée par répétition','s',1,'commun_repetitions_seules'],['hold','Tenue historique','s',1],['rest','Récupération post-exercice','s',0],['restReps','Repos entre répétitions','s',0,'commun_repetitions_seules'],['timedDuration','Durée chronométrée historique','s',1]])
    add('commun.'+champ,'commun',champ,libelle+' (dosage commun)',unite,'entier',min,null,condition);
  for(const [champ,libelle,unite,min,condition] of [
    ['series','Séries','serie',1,'series_exercice'],['baseDuration','Durée de la dose de base','s',1,'duree_base'],['reps','Répétitions','rep',1,'dyn_simple'],['hold','Tenue historique','s',1,'legacy_hold'],
    ['timedDuration','Durée chronométrée historique','s',1,'legacy_timed'],['repDuration','Durée par répétition (hors maintien si associé)','s',1,'dyn'],['restReps','Repos entre répétitions','s',0,'pause_repetitions'],['rest','Récupération post-exercice','s',0,'series_exercice'],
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
  const maintien=papRenfoMaintienRepete(mode),dyn=mode==='dyn',iso=mode==='iso',dureeBase=papRenfoModeDureeBase(mode);
  const conditions={circuit:papRenfoEstCircuit(o.format),circuit_enchaine:o.format===PAP_RENFO_CIRCUIT_ENCHAINE,successif:o.format==='classique',organisation_choisie:['classique','circuit',PAP_RENFO_CIRCUIT_ENCHAINE].includes(o.format),
    circuit_plusieurs_tours:papRenfoEstCircuit(o.format)&&Number.isSafeInteger(Number(o.rounds))&&Number(o.rounds)>1,
    successif_plusieurs_cycles:o.format==='classique'&&Number.isSafeInteger(Number(o.cycles??1))&&Number(o.cycles??1)>1,
    series_exercice:o.format==='classique'||o.format==='circuit',commun_repetitions_seules:papRenfoEtatDosageDynamiqueCommun(s.dosageCommun||{}).mode==='dyn',
    dyn:(dyn&&!legacy)||mode==='dyn_maintien',duree_base:dureeBase,legacy_hold:(maintien||iso)&&!Object.hasOwn(d,'baseDuration'),legacy_timed:['dyn_duree','dyn_duree_reps'].includes(mode)&&!Object.hasOwn(d,'baseDuration'),pause_repetitions:(dyn&&!legacy)||maintien,
    dyn_simple:(dyn||maintien||mode==='dyn_duree_reps')&&!split,iso_simple:(iso||maintien)&&!split,
    dyn_split:(dyn||maintien)&&split,iso_split:(iso||maintien)&&split,
    transition:!!e&&s.exercices.indexOf(e)<s.exercices.length-1,variante:papRenfoProgressionChoix(p.id,r,ref).length>0};
  if(p.condition&&!conditions[p.condition])return result('non_eligible');
  const brut=p.id==='exercice.variante'?e.id:p.portee==='exercice'&&p.champ==='baseDuration'?papRenfoLireDureeBase(d,mode):p.portee==='exercice'?d[p.champ]:p.portee==='commun'&&p.champ==='baseDuration'?(Object.hasOwn(s.dosageCommun||{},'baseDuration')?s.dosageCommun.baseDuration:undefined):p.portee==='commun'?s.dosageCommun?.[p.champ]:p.portee==='organisation'?o[p.champ]:p.champ==='intensite'?s.intensite:s[p.champ]?.valeur;
  if(p.portee==='seance'&&p.champ!=='intensite'&&s[p.champ]?.source!=='seance')return result('source_invalide');
  if(p.champ==='intensite'&&s.intensiteSource!=='seance')return result('source_invalide');
  const contexte=e?[e.id,!!e.libre,mode,side,split,d.timeSides??'',d.load??'',d.loadDetail??'',d.effort??'']:['circuit_plusieurs_tours','successif_plusieurs_cycles'].includes(p.condition)?[o.format,o.rounds??'',o.cycles??'']:['circuit','circuit_enchaine','successif','organisation_choisie'].includes(p.condition)?[o.format]:[];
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
  const organisationR3=Object.hasOwn(s.organisation||{},'cycles')||Object.hasOwn(s.organisation||{},'restCycles')?[['organisation_r3',s.organisation?.cycles??'',s.organisation?.restCycles??'']]:[];
  return JSON.stringify([s.id,s.type,s.frequence?.valeur,s.duree?.valeur,s.intensite,s.materiel,
    [...s.zones].sort(),[...s.jours].sort(),s.notes,
    values(s.organisation,['format','rounds','restRounds','restEx','warmup','cooldown']),
    ...organisationR3,
    values(s.dosageCommun,['series','reps','hold','rest']),
    ...(Object.hasOwn(s.dosageCommun||{},'baseDuration')?[['baseDuration',s.dosageCommun.baseDuration]]:[]),
    ...(Object.hasOwn(s.dosageCommun||{},'dynamicBasis')?[['dynamicBasis',s.dosageCommun.dynamicBasis]]:[]),
    ...(String(s.dosageCommun?.repDuration??'').trim()!==''||String(s.dosageCommun?.restReps??'').trim()!==''||String(s.dosageCommun?.timedDuration??'').trim()!==''?[['nouveau_gabarit',s.dosageCommun?.repDuration??'',s.dosageCommun?.restReps??'',s.dosageCommun?.timedDuration??'']]:[]),
    s.exercices.map(e=>[e.occurrenceId,e.id,!!e.libre,e.nom??e.name??'',e.region??'',Object.hasOwn(e.dosage||{},'repDuration'),values(e.dosage,
      ['mode','series','reps','hold','workDuration','repDuration','rest','restAfter','load','loadDetail','effort','side','perSide','rightReps','leftReps','rightHold','leftHold','timeSides','note']),...(String(e.dosage?.restReps??'').trim()!==''?[['restReps',e.dosage.restReps]]:[]),...(Object.hasOwn(e.dosage||{},'baseDuration')?[['baseDuration',e.dosage.baseDuration]]:[]),...(['dyn_duree','dyn_duree_reps'].includes(e.dosage?.mode)&&!Object.hasOwn(e.dosage||{},'baseDuration')?[['timedDuration',e.dosage.timedDuration??'']]:[]),...(e.varianteAutorisee!==undefined?[['varianteAutorisee',e.varianteAutorisee?.idDepart,e.varianteAutorisee?.idCible,e.varianteAutorisee?.conditions,e.varianteAutorisee?.dosage,!!e.varianteAutorisee?.aReexaminer]]:[])]),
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

// 7.10c-2 : une seule séance canonique à ce jalon ; pas de moteur parallèle.
const PAP_SOUPLESSE_OBJECTIFS=Object.freeze(['Souplesse / étirements','Mobilité active','Mobilité fonctionnelle']);
const PAP_SOUPLESSE_ZONES=Object.freeze({MI:'Membres inférieurs',MS:'Membres supérieurs',Tronc:'Tronc'});
// 7.10c-3a : séances indépendantes, mêmes contrats de retenue/préremplissage
// que le Renforcement ; paramètres cliniques facultatifs propres à la Souplesse.
function papSouplesseNouvelleSeance(numero){
  return {id:`souplesse-seance-${numero}`,nom:'',statut:'brouillon',frequence:{source:'seance',valeur:''},duree:{source:'seance',valeur:''},zones:[],jours:[],type:'',localisation:'',habitudes:'',tolerance:'',notes:'',materiel:'',dosage:papSouplesseDosageVierge(true),exercices:[],prochainIdExercice:1,exclusionsProgramme:[]};
}
function papSouplesseCreerEtatCanonique(){
  return {versionSchema:1,exclu:false,general:{objectifs:[]},prochainIdSeance:2,seances:[papSouplesseNouvelleSeance(1)]};
}
function papSouplesseSeance(r,id=r.seances[0]?.id){return r.seances.find(s=>s.id===id);}
function papSouplesseSeanceRenseignee(s){return (s.exercices||[]).length>0||s.zones.length>0||s.jours.length>0||[s.frequence.valeur,s.duree.valeur,s.type,s.localisation,s.habitudes,s.tolerance,s.notes].some(v=>v.trim()!=='');}
function papSouplesseRenseignee(r){return r.seances.length>1||r.general.objectifs.length>0||r.seances.some(s=>papSouplesseSeanceRenseignee(s)||s.nom.trim()||s.materiel.trim()||papSouplesseDosageRenseigne(s.dosage));}
function papSouplesseCreerSeance(r,sourceId=null){
  if(r.exclu||!Number.isSafeInteger(r.prochainIdSeance)||r.prochainIdSeance<1||r.seances.some(s=>s.id===`souplesse-seance-${r.prochainIdSeance}`))return null;
  const source=sourceId===null?null:papSouplesseSeance(r,sourceId);
  if(sourceId!==null&&!source)return null;
  const s=papSouplesseNouvelleSeance(r.prochainIdSeance);
  // Liste positive : comme Renfo, fréquence, jours, nom et retenue ne sont pas copiés.
  if(source)for(const k of ['duree','zones','type','localisation','habitudes','tolerance','notes','materiel','dosage'])s[k]=structuredClone(source[k]);
  s.dosage.prepare=false;r.seances.push(s);r.prochainIdSeance++;return s;
}
function papSouplesseRetirerSeance(r,id){
  if(r.exclu||r.seances.length<=1||!papSouplesseSeance(r,id))return false;
  r.seances=r.seances.filter(s=>s.id!==id);if(r.progression?.horizonsParSeanceRenfo&&typeof papRenfoProgressionActualiserHorizonCommun==='function')papRenfoProgressionActualiserHorizonCommun(r);return true;
}
function papSouplesseModifier(r,cle,valeur,id){
  if(cle==='exclu'){if(typeof valeur!=='boolean'||r.exclu===valeur)return false;r.exclu=valeur;if(r.progression)r.revisionExclusion=(r.revisionExclusion??0)+1;return true;}
  if(r.exclu)return false;
  const s=papSouplesseSeance(r,id);if(!s)return false;
  const objet=cle==='objectifs'?r.general:s;
  if(cle==='objectifs'||cle==='zones'||cle==='jours'){
    const ordre=cle==='objectifs'?PAP_SOUPLESSE_OBJECTIFS:cle==='zones'?Object.keys(PAP_SOUPLESSE_ZONES):PAP_RENFO_JOURS;
    if(!Array.isArray(valeur)||valeur.some(v=>!ordre.includes(v)))return false;
    valeur=ordre.filter(v=>valeur.includes(v));
    if(cle==='jours'&&papRenfoCoherenceJours(s.frequence.valeur,valeur).depassement&&valeur.some(j=>!s.jours.includes(j)))return false;
  }else if(['frequence','duree'].includes(cle)){
    if(typeof valeur!=='string')return false;valeur={source:'seance',valeur};
  }else if(!['nom','type','localisation','habitudes','tolerance','notes','materiel'].includes(cle)||typeof valeur!=='string')return false;
  if(JSON.stringify(objet[cle])===JSON.stringify(valeur))return false;
  objet[cle]=structuredClone(valeur);
  if(cle==='objectifs')r.seances.forEach(papSouplesseInvaliderRetenue);else papSouplesseInvaliderRetenue(s);return true;
}
function papSouplesseVerifier(r,id){
  const s=papSouplesseSeance(r,id),manquants=[];
  if(!s)return {ok:false,manquants:['Séance inconnue.']};
  const f=s.frequence.valeur,d=s.duree.valeur;
  if(!papSouplesseSeanceRenseignee(s)&&!((r.seances.length===1||s.statut==='retenue')&&r.general.objectifs.length))manquants.push('Renseigner au moins un élément de prescription.');
  if(f.trim()&&(!Number.isInteger(Number(f))||Number(f)<1||Number(f)>10))manquants.push('Fréquence : 1 à 10 séances/semaine.');
  if(d.trim()&&(!Number.isFinite(Number(d))||Number(d)<=0||Number(d)>600))manquants.push('Durée : valeur positive, au maximum 600 min.');
  if(papRenfoCoherenceJours(f,s.jours).depassement)manquants.push('Vérifier le nombre de jours indicatifs.');
  manquants.push(...papSouplesseVerifierDosage(s.dosage));
  for(const e of s.exercices||[])manquants.push(...papSouplesseVerifierExercice(e,papSMCircuitEnchaine(s.dosage)));
  if(papSouplesseArbitrageDuree(r,id).requis)manquants.push('Arbitrer la durée souhaitée ou calculée avant de retenir cette séance.');
  return {ok:!r.exclu&&!manquants.length,manquants};
}
function papSouplesseRetenir(r,id){
  const s=papSouplesseSeance(r,id),v=papSouplesseVerifier(r,id);if(!v.ok)return v;
  const c=papSouplesseCalculDuree(r,id),a=papSouplesseArbitrageDuree(r,id,c);
  s.dureeCalculeeRetenue=a.complete&&(a.exacte||a.choix==='calculee')&&a.choix!=='souhaitee'?{signature:c.signature,secondes:c.total,...(c.estimated?{estimee:true}:{})}:null;
  s.sourceDureeInitiale=s.dureeCalculeeRetenue?'calculee':a.saisie!==null?'souhaitee':null;
  s.statut='retenue';return v;
}
function papSouplesseRetenirToutesSeances(r){
  if(r.exclu)return {ok:false,manquants:['Prescription exclue.']};
  for(const s of r.seances){const v=papSouplesseVerifier(r,s.id);if(!v.ok)return {...v,seanceId:s.id};}
  r.seances.forEach(s=>papSouplesseRetenir(r,s.id));return {ok:true,manquants:[]};
}
function papSouplesseRetenueValide(r,s){return s.statut==='retenue'&&papSouplesseVerifier(r,s.id).ok&&(s.sourceDureeInitiale!=='calculee'||papSouplesseDureeRetenue(r,s.id)!==null);}
function papSouplesseTempsHebdo(r,id){const s=papSouplesseSeance(r,id);if(!s||r.exclu)return null;const f=Number(s.frequence.valeur),d=papSouplesseDureePourProjection(r,id),sec=d.secondes??Number(d.valeur)*60;return Number.isInteger(f)&&f>=1&&f<=10&&papRenfoTempsValide(sec)&&papRenfoTempsValide(f*sec)?f*sec:null;}
function papSouplesseTempsHebdoGlobal(r){
  if(r.exclu||!r.seances.length)return null;
  const temps=r.seances.map(s=>papSouplesseRetenueValide(r,s)?papSouplesseTempsHebdo(r,s.id):null);
  const total=temps.some(t=>t===null)?null:temps.reduce((a,b)=>a+b,0);return papRenfoTempsValide(total)?total:null;
}
function papSouplesseDescription(r,id){
  const s=papSouplesseSeance(r,id),g=r.general;if(!s)return '';
  const a=papSouplesseArbitrageDuree(r,id),mention=s.statut==='retenue'&&s.sourceDureeInitiale==='souhaitee'&&a.choix==='souhaitee'?'Durée souhaitée retenue (calcul des exercices indicatif)':'';
  return [s.nom.trim(),s.type.trim(),g.objectifs.join(', '),mention,s.zones.length===3?'Ensemble du corps':s.zones.map(z=>PAP_SOUPLESSE_ZONES[z]).join(', '),s.jours.length?'Jours indicatifs : '+s.jours.map(j=>({lun:'lundi',mar:'mardi',mer:'mercredi',jeu:'jeudi',ven:'vendredi',sam:'samedi',dim:'dimanche'}[j])).join(', '):'',...[[s.localisation,'Localisation'],[s.habitudes,'Vie quotidienne'],[s.tolerance,'Tolérance'],[s.notes,'Adaptations'],[s.materiel,'Matériel disponible'],[papSouplesseDescriptionDosage(s.exercices?.length?{...s.dosage,DynamicBasis:'',RepDuration:'',Series:'',Reps:'',Time:'',RestSeriesMin:'',RestSeriesSec:'',RestRepsMin:'',RestRepsSec:''}:s.dosage),s.exercices?.length?'Organisation et temps communs':'Paramètres communs prévus']].filter(([v])=>v.trim()).map(([v,l])=>l+' : '+v.trim()),...(s.exercices||[]).map(e=>papSouplesseDescriptionExercice(e,papSMCircuitEnchaine(s.dosage)))].filter(Boolean).join(' · ');
}
function papSouplesseProjeterPrescription(r){
  const vide={activites:[],frequenceClinique:null};if(!r||r.exclu)return vide;
  const activites=r.seances.filter(s=>papSouplesseRetenueValide(r,s)).map(s=>({categorie:'souplesse',type:papSouplesseDescription(r,s.id),frequence:{valeur:s.frequence.valeur},duree:papSouplesseDureePourProjection(r,s.id)}));
  // Fréquence globale inconnue si une séance n'est pas retenue ou n'a pas de fréquence.
  const frequenceClinique=activites.length===r.seances.length&&activites.length&&activites.every(a=>a.frequence.valeur.trim())?String(activites.reduce((n,a)=>n+Number(a.frequence.valeur),0)):null;
  return {activites,frequenceClinique};
}

// 7.10c-3b-1 : dosage de séance Souplesse. Préparation distincte de l’application aux exercices.
function papSMCircuitEnchaine(d){return d.Format==='circuit'&&(Object.hasOwn(d,'CircuitSeries')||Object.hasOwn(d,'DynamicBasis'));}
function papSouplesseDosageVierge(sm=false){return {...(sm?{Cycles:'',RestCyclesMin:'',RestCyclesSec:'',DynamicBasis:'',RepDuration:'',CircuitSeries:'',CircuitRestSeriesMin:'',CircuitRestSeriesSec:''}:{}),Format:'',Tours:'',Series:'',Reps:'',Time:'',Basis:'per_set',RestToursMin:'',RestToursSec:'',RestSeriesMin:'',RestSeriesSec:'',TransitionMin:'',TransitionSec:'',RestRepsMin:'',RestRepsSec:'',Warmup:'',Cooldown:'',prepare:false};}
function papSouplesseDosageRenseigne(d){return Object.entries(d).some(([k,v])=>!['Basis','prepare'].includes(k)&&v!=='');}
function papSouplesseVerifierDosage(d){
 const errors=[];for(const [k,v] of Object.entries(d)){
  if((k.startsWith('Circuit')&&!papSMCircuitEnchaine(d))||(papSMCircuitEnchaine(d)&&['Series','RestSeriesMin','RestSeriesSec'].includes(k))||['Format','Basis','prepare','DynamicBasis'].includes(k)||v===''||(d.Format!=='circuit'&&(k==='Tours'||k.startsWith('RestTours')))||(d.Format!=='successive'&&(k==='Cycles'||k.startsWith('RestCycles')))||(Object.hasOwn(d,'Cycles')&&(k.startsWith('RestCycles')&&Number(d.Cycles)<=1||k.startsWith('RestTours')&&Number(d.Tours)<=1))||(Object.hasOwn(d,'DynamicBasis')&&papSMModeCommun(d)!=='reps'&&['RepDuration','RestRepsMin','RestRepsSec'].includes(k)))continue;
  const n=Number(v),minimum=['Series','CircuitSeries','Reps','Time','Tours','Cycles','RepDuration'].includes(k)?1:0;
  if(!Number.isSafeInteger(n)||n<minimum||(k.endsWith('Sec')&&n>59))errors.push('Vérifier les valeurs du dosage et les secondes (0–59).');
 }return [...new Set(errors)];
}
// Même arbitrage que Renforcement : une seule donnée détermine le mode ;
 // deux données nécessitent un choix explicite. Les valeurs inactives restent stockées.
function papSMModeCommun(d){return d.Reps&&d.Time?(['reps','duration_reps'].includes(d.DynamicBasis)?d.DynamicBasis:''):d.Reps?'reps':d.Time?'duration':'';}
function papSMModeExercice(d){const split=d.side==='separate',r=split?(d.rightReps||d.leftReps):d.reps,t=split?(d.rightDuration||d.leftDuration):d.timedDuration;return d.dynamicBasis||(r&&t?'':r?'reps':t?'duration':'');}
function papSMDynamique(e){return ['dynamic','functional'].includes(e.kind);}
function papSouplesseDosageApplicable(d){return !papSouplesseVerifierDosage(d).length&&(!Object.hasOwn(d,'DynamicBasis')||!d.Reps||!d.Time||!!papSMModeCommun(d))&&[...(papSMCircuitEnchaine(d)?[]:['Series','RestSeriesMin','RestSeriesSec']),'Reps','Time','RestRepsMin','RestRepsSec'].some(k=>d[k]!=='');}
function papSouplesseModifierDosage(r,id,k,v){
 const s=papSouplesseSeance(r,id);if(!s||r.exclu||typeof v!=='string'||k==='prepare'||(!Object.hasOwn(s.dosage,k)&&!(s.id.startsWith('souplesse-')&&['Cycles','RestCyclesMin','RestCyclesSec','DynamicBasis','RepDuration','CircuitSeries','CircuitRestSeriesMin','CircuitRestSeriesSec'].includes(k)))||s.dosage[k]===v)return false;
 if(k==='Format'&&!['','successive','circuit'].includes(v)||k==='Basis'&&!['per_set','per_rep'].includes(v)||k==='DynamicBasis'&&!['','duration','reps','duration_reps'].includes(v))return false;
 if(s.dosage.Format!=='circuit'&&(k==='Tours'||k.startsWith('RestTours'))||s.dosage.Format!=='successive'&&(k==='Cycles'||k.startsWith('RestCycles')))return false;
 if(k.startsWith('Circuit')&&!papSMCircuitEnchaine(s.dosage))return false;
 if(k==='Cycles'&&v!==''&&(!Number.isInteger(Number(v))||Number(v)<1||Number(v)>10))return false;
 if(s.id.startsWith('souplesse-')&&['Cycles','RestCyclesMin','RestCyclesSec','DynamicBasis','RepDuration'].includes(k)){const fresh=papSouplesseDosageVierge(true);for(const key of (k==='DynamicBasis'||k==='RepDuration'?['DynamicBasis','RepDuration']:['Cycles','RestCyclesMin','RestCyclesSec']))if(!Object.hasOwn(s.dosage,key))s.dosage[key]=fresh[key];}
 s.dosage[k]=v;if(k==='Format'&&v==='circuit'&&papSMCircuitEnchaine(s.dosage)&&s.dosage.Tours==='')s.dosage.Tours='1';if(k==='Format'&&v==='successive'&&s.dosage.Cycles==='')s.dosage.Cycles='1';s.dosage.prepare=false;papSouplesseInvaliderRetenue(s);return true;
}
function papSouplesseResetDosage(r,id){const s=papSouplesseSeance(r,id);if(!s||r.exclu||JSON.stringify(s.dosage)===JSON.stringify(papSouplesseDosageVierge(s.id.startsWith('souplesse-')||s.id.startsWith('equilibre-')&&Object.hasOwn(s.dosage,'DynamicBasis'))))return false;s.dosage=papSouplesseDosageVierge(s.id.startsWith('souplesse-')||s.id.startsWith('equilibre-')&&Object.hasOwn(s.dosage,'DynamicBasis'));papSouplesseInvaliderRetenue(s);return true;}
function papSouplessePreparerDosage(r,id){const s=papSouplesseSeance(r,id);if(!s||r.exclu||!papSouplesseDosageApplicable(s.dosage))return false;s.dosage.prepare=!s.dosage.prepare;return true;}
function papSouplesseDescriptionDosage(d){
 const a=[],c=d.Format==='circuit';if(d.Format)a.push(c?'Circuit':'Exercices successifs');if(c&&d.Tours)a.push(d.Tours+' tour(s)');if(!c&&d.Format==='successive'&&d.Cycles)a.push(d.Cycles+' cycle(s)');const series=papSMCircuitEnchaine(d)?d.CircuitSeries:d.Series;if(series)a.push(series+(c?' série(s)/tour':' série(s)/exercice'));if(d.Reps)a.push(d.Reps+' répétition(s)');if(d.Time)a.push(d.Time+' s/'+(Object.hasOwn(d,'DynamicBasis')?'dose de base':d.Basis==='per_rep'?'répétition':'série'));if(Object.hasOwn(d,'DynamicBasis')&&papSMModeCommun(d))a.push('mode dynamique : '+({'duration':'durée seule','reps':'répétitions seules','duration_reps':'durée + répétitions'}[papSMModeCommun(d)]));if(papSMModeCommun(d)==='reps'&&d.RepDuration)a.push(d.RepDuration+' s/rép.');
 for(const [k,l] of [['RestTours','repos entre tours'],['RestCycles','récupération entre cycles'],[papSMCircuitEnchaine(d)?'CircuitRestSeries':'RestSeries','repos entre séries'],['Transition','transition entre exercices'],['RestReps','repos entre répétitions']]){if(k==='RestTours'&&(!c||Object.hasOwn(d,'Cycles')&&Number(d.Tours)<=1)||k==='RestCycles'&&(d.Format!=='successive'||Number(d.Cycles)<=1)||k==='RestReps'&&Object.hasOwn(d,'DynamicBasis')&&papSMModeCommun(d)!=='reps')continue;const min=d[k+'Min']??'',sec=d[k+'Sec']??'';if(min!==''||sec!=='')a.push(l+' : '+[min!==''?min+' min':'',sec!==''?sec+' s':''].filter(Boolean).join(' '));}
 if(d.Warmup!=='')a.push('échauffement : '+d.Warmup+' min');if(d.Cooldown!=='')a.push('retour au calme : '+d.Cooldown+' min');return a.join(', ');
}

// C2 : registre unique des candidats documentaires (maquette v12), non fiches patient validées.
const PAP_SOUPLESSE_CATALOGUE=Object.freeze([
  {
    "id": "SM-01",
    "name": "Dorsiflexion cheville genou-vers-avant",
    "region": "MI",
    "kind": "dynamic",
    "category": "Mobilité active",
    "featured": false,
    "status": "complémentaire",
    "note": "Mouvement en charge ; distinguer exercice et test",
    "equip": "À vérifier selon variante"
  },
  {
    "id": "SM-02",
    "name": "Étirement du mollet contre un mur",
    "region": "MI",
    "kind": "static",
    "category": "Étirement statique",
    "featured": true,
    "status": "prioritaire",
    "note": "Variantes genou tendu / fléchi à vérifier",
    "equip": "À vérifier selon variante"
  },
  {
    "id": "SM-03",
    "name": "Ouverture dynamique de hanche debout",
    "region": "MI",
    "kind": "dynamic",
    "category": "Mobilité active",
    "featured": false,
    "status": "à préciser",
    "note": "Geste et plan de mouvement à définir",
    "equip": "À vérifier selon variante"
  },
  {
    "id": "SM-04",
    "name": "Étirement des fléchisseurs de hanche en fente",
    "region": "MI",
    "kind": "static",
    "category": "Étirement statique",
    "featured": true,
    "status": "prioritaire",
    "note": "Variante debout / à genou",
    "equip": "À vérifier selon variante"
  },
  {
    "id": "SM-05",
    "name": "Rotation active de hanche assise",
    "region": "MI",
    "kind": "dynamic",
    "category": "Mobilité active",
    "featured": false,
    "status": "à préciser",
    "note": "Technique de rotation active à définir",
    "equip": "À vérifier selon variante"
  },
  {
    "id": "SM-06",
    "name": "Étirement des ischio-jambiers",
    "region": "MI",
    "kind": "static",
    "category": "Étirement statique",
    "featured": true,
    "status": "prioritaire",
    "note": "Position assise ou debout selon choix",
    "equip": "À vérifier selon variante"
  },
  {
    "id": "SM-07",
    "name": "Balancement contrôlé de jambe",
    "region": "MI",
    "kind": "dynamic",
    "category": "Mobilité active",
    "featured": false,
    "status": "complémentaire",
    "note": "Appui stable et mouvement contrôlé",
    "equip": "À vérifier selon variante"
  },
  {
    "id": "SM-08",
    "name": "Étirement du quadriceps debout",
    "region": "MI",
    "kind": "static",
    "category": "Étirement statique",
    "featured": true,
    "status": "prioritaire",
    "note": "Alternative à la station sur une jambe",
    "equip": "À vérifier selon variante"
  },
  {
    "id": "SM-09",
    "name": "Chat-vache",
    "region": "Tronc",
    "kind": "dynamic",
    "category": "Mobilité active",
    "featured": true,
    "status": "prioritaire",
    "note": "Appui genoux/poignets à considérer",
    "equip": "À vérifier selon variante"
  },
  {
    "id": "SM-10",
    "name": "Rotation thoracique couchée sur le côté",
    "region": "Tronc",
    "kind": "dynamic",
    "category": "Mobilité active",
    "featured": false,
    "status": "complémentaire",
    "note": "Variante latérale à documenter",
    "equip": "À vérifier selon variante"
  },
  {
    "id": "SM-11",
    "name": "Extension thoracique assise",
    "region": "Tronc",
    "kind": "dynamic",
    "category": "Mobilité active",
    "featured": false,
    "status": "à préciser",
    "note": "Geste précis à documenter",
    "equip": "À vérifier selon variante"
  },
  {
    "id": "SM-12",
    "name": "Étirement des pectoraux",
    "region": "MS",
    "kind": "static",
    "category": "Étirement statique",
    "featured": true,
    "status": "prioritaire",
    "note": "Variante encadrement de porte",
    "equip": "À vérifier selon variante"
  },
  {
    "id": "SM-13",
    "name": "Élévation active des bras",
    "region": "MS",
    "kind": "dynamic",
    "category": "Mobilité active",
    "featured": false,
    "status": "complémentaire",
    "note": "Bien distinguer mouvement et tenue statique",
    "equip": "À vérifier selon variante"
  },
  {
    "id": "SM-14",
    "name": "Mouvements scapulaires I-Y-T-W",
    "region": "MS",
    "kind": "dynamic",
    "category": "Mobilité active",
    "featured": false,
    "status": "complémentaire",
    "note": "Classement contrôle moteur / renforcement à vérifier",
    "equip": "À vérifier selon variante"
  },
  {
    "id": "SM-15",
    "name": "Fente avec rotation du tronc",
    "region": "Tronc",
    "kind": "functional",
    "category": "Mobilité fonctionnelle",
    "featured": false,
    "status": "complémentaire",
    "note": "Équilibre et combinaison des mouvements",
    "equip": "À vérifier selon variante"
  },
  {
    "id": "SM-16",
    "name": "Accroupissement adapté avec appui",
    "region": "MI",
    "kind": "functional",
    "category": "Mobilité fonctionnelle",
    "featured": false,
    "status": "complémentaire",
    "note": "Doublon fonctionnel possible avec le renforcement",
    "equip": "À vérifier selon variante"
  }
].map(Object.freeze));
const PAP_SM_KIND=Object.freeze({static:'Étirement statique',dynamic:'Mobilité active / dynamique',functional:'Mobilité fonctionnelle'});
const PAP_SM_SIDE=Object.freeze({both:'Droit et gauche',right:'Droit',left:'Gauche',alternating:'Alterné',separate:'Dosages distincts D/G'});
const PAP_SM_NUM=['series','reps','timedDuration','rest','restReps','rightReps','leftReps','rightDuration','leftDuration'];
function papSouplesseDoseExVierge(sm=false){return Object.fromEntries([...PAP_SM_NUM,'side','timeSides','variant','effort','note'].map(k=>[k,'']).concat([['durationBasis','per_set']],sm?[['dynamicBasis',''],['repDuration','']]:[]));}
function papSouplesseExercice(s,occ){return (s.exercices||[]).find(e=>e.occurrenceId===occ);}
function papSouplesseVerifierExercice(e,circuit=false){const errors=[];const d=e.dosage;if(papSMDynamique(e)&&Object.hasOwn(d,'dynamicBasis')&&!papSMModeExercice(d)&&(d.side==='separate'?(d.rightReps||d.leftReps)&&(d.rightDuration||d.leftDuration):d.reps&&d.timedDuration))errors.push(e.name+' : préciser le mode dynamique.');for(const k of [...PAP_SM_NUM,...(Object.hasOwn(d,'repDuration')&&papSMDynamique(e)&&papSMModeExercice(d)==='reps'?['repDuration']:[])]){if((circuit&&['series','rest'].includes(k))||d[k]===''||(papSMDynamique(e)&&Object.hasOwn(d,'dynamicBasis')&&(papSMModeExercice(d)==='reps'&&['timedDuration','rightDuration','leftDuration'].includes(k)||papSMModeExercice(d)==='duration'&&['reps','rightReps','leftReps','restReps'].includes(k)||papSMModeExercice(d)==='duration_reps'&&k==='restReps'))||(d.side==='separate'?['reps','timedDuration'].includes(k):/^(right|left)/.test(k)))continue;const n=Number(d[k]);if(!Number.isSafeInteger(n)||n<(['rest','restReps'].includes(k)?0:1))errors.push(e.name+' : vérifier le dosage.');}return [...new Set(errors)];}
function papSouplesseValeursCommunes(s,e,remplacer=false){
  const d=s.dosage,iv=e.dosage,rest=k=>d[k+'Min']===''&&d[k+'Sec']===''?'':String(Number(d[k+'Min'])*60+Number(d[k+'Sec']));
  const v={series:d.Series,rest:rest('RestSeries'),restReps:rest('RestReps')};
  if(papSMCircuitEnchaine(d)){delete v.series;delete v.rest;}
  if(Object.hasOwn(d,'DynamicBasis')&&papSMDynamique(e)){
    const mode=papSMModeCommun(d),current=iv.dynamicBasis||'',protectedMode=current&&current!==mode&&e.dosageCommunApplique?.dynamicBasis!==current&&!remplacer;
    delete v.restReps;
    if(!mode||protectedMode)return v;
    // Ne pas effacer de répétitions ni de durée personnalisées lors d'un changement.
    const doseKeys=['reps','rightReps','leftReps','timedDuration','rightDuration','leftDuration','repDuration','restReps'];
    if(current!==mode&&!remplacer&&doseKeys.some(k=>iv[k]&&e.dosageCommunApplique?.[k]!==iv[k]))return v;
    v.dynamicBasis=mode;
    const split=iv.side==='separate';
    if(mode!=='duration'){if(split){v.rightReps=d.Reps;v.leftReps=d.Reps;}else v.reps=d.Reps;}
    if(mode!=='reps'){if(split){v.rightDuration=d.Time;v.leftDuration=d.Time;}else v.timedDuration=d.Time;}
    if(mode==='reps'){v.repDuration=d.RepDuration;v.restReps=rest('RestReps');}
    return v;
  }
  if(Object.hasOwn(d,'DynamicBasis')&&e.kind==='static'){
    delete v.restReps;
    if(iv.side==='separate'){v.rightDuration=d.Time;v.leftDuration=d.Time;}else v.timedDuration=d.Time;
    return v;
  }
  if(iv.side==='separate'){v.rightReps=d.Reps;v.leftReps=d.Reps;v.rightDuration=d.Time;v.leftDuration=d.Time;}else{v.reps=d.Reps;v.timedDuration=d.Time;}
  // La convention est indissociable de la durée. Ne jamais changer celle d'une durée personnalisée.
  const keys=['timedDuration','rightDuration','leftDuration'];
  const personal=keys.some(k=>iv[k]!==''&&String(e.dosageCommunApplique?.[k]??'')!==iv[k]);
  const oldBasis=iv.durationBasis,canBasis=remplacer||!personal&&(e.dosageCommunApplique?.durationBasis===oldBasis||keys.every(k=>iv[k]==='')&&oldBasis==='per_set');
  if(d.Time!==''&&oldBasis!==d.Basis&&!canBasis){for(const k of keys)delete v[k];}
  else if(d.Time!==''&&canBasis)v.durationBasis=d.Basis;
  return v;
}
function papSouplesseAppliquerCommun(r,id,occ=null,remplacer=false){
  const s=papSouplesseSeance(r,id);const result={filled:0,updated:0,protectedCount:0,attached:0,change:false,applicable:false};
  if(!s||r.exclu||!papSouplesseDosageApplicable(s.dosage))return result;
  const valid=(k,v)=>k==='dynamicBasis'?['duration','reps','duration_reps'].includes(v):k==='durationBasis'?['per_set','per_rep'].includes(v):typeof v==='string'&&v!==''&&Number.isSafeInteger(Number(v))&&Number(v)>=(['rest','restReps'].includes(k)?0:1);
  s.exercices=s.exercices.map(e=>{if(occ!==null&&e.occurrenceId!==occ)return e;
    const values=papSouplesseValeursCommunes(s,e,remplacer),input={...e,dosage:{...e.dosage}};
    // La convention par défaut n'est pas une adaptation personnelle tant qu'aucune durée n'est définie.
    if(values.durationBasis&&e.dosage.durationBasis==='per_set'&&['timedDuration','rightDuration','leftDuration'].every(k=>!e.dosage[k]))input.dosage.durationBasis='';
    const q=papAppliquerChampsDosageCommun(input,values,valid,remplacer);
    for(const k of ['filled','updated','protectedCount','attached'])result[k]+=q[k];
    result.applicable ||= Object.entries(values).some(([k,v])=>k!=='durationBasis'&&valid(k,v));
    if(JSON.stringify(q.dosage)===JSON.stringify(e.dosage)&&JSON.stringify(q.provenance)===JSON.stringify(e.dosageCommunApplique))return e;
    result.change=true;return {...e,dosage:q.dosage,dosageCommunApplique:q.provenance};
  });
  if(result.change)papSouplesseInvaliderRetenue(s);return result;
}
function papSouplesseAjouterExercice(r,id,ref,libre=null){
  const s=papSouplesseSeance(r,id);if(!s||r.exclu)return null;
  const cat=PAP_SOUPLESSE_CATALOGUE.find(e=>e.id===ref);if(!cat&&!libre||cat&&s.exercices.some(e=>e.id===ref))return null;
  if(libre&&(!libre.name?.trim()||libre.name.length>150||!['','MI','MS','Tronc'].includes(libre.region)))return null;
  const occurrenceId=s.id+'-ex-'+s.prochainIdExercice++;
  const e={id:cat?cat.id:'libre-'+occurrenceId,occurrenceId,name:cat?cat.name:libre.name.trim(),region:cat?cat.region:libre.region,kind:cat?cat.kind:'',libre:!cat,dosage:papSouplesseDoseExVierge(Object.hasOwn(s.dosage,'DynamicBasis')),dosageCommunApplique:{}};
  s.exercices.push(e);s.exclusionsProgramme=s.exclusionsProgramme.filter(x=>x!==e.id);papSouplesseInvaliderRetenue(s);if(s.dosage.prepare)papSouplesseAppliquerCommun(r,id,occurrenceId);return papSouplesseExercice(s,occurrenceId);
}
function papSouplesseRetirerExercice(r,id,occ){const s=papSouplesseSeance(r,id),e=s&&papSouplesseExercice(s,occ);if(!e||r.exclu)return false;s.exercices=s.exercices.filter(x=>x!==e);if(!e.libre&&!s.exclusionsProgramme.includes(e.id))s.exclusionsProgramme.push(e.id);papSouplesseInvaliderRetenue(s);return true;}
function papSouplesseModifierExercice(r,id,occ,k,v){
 const s=papSouplesseSeance(r,id),e=s&&papSouplesseExercice(s,occ);if(!e||r.exclu||typeof v!=='string')return false;
 if(k==='kind'){if(v&&!Object.hasOwn(PAP_SM_KIND,v)||e.kind===v)return false;e.kind=v;}else{
 if((!Object.hasOwn(e.dosage,k)&&!(s.id.startsWith('souplesse-')&&['dynamicBasis','repDuration'].includes(k)))||e.dosage[k]===v)return false;
 if(k==='dynamicBasis'&&!['','duration','reps','duration_reps'].includes(v)||k==='side'&&v&&!Object.hasOwn(PAP_SM_SIDE,v)||k==='timeSides'&&!['','each','total'].includes(v)||k==='durationBasis'&&!['per_set','per_rep'].includes(v))return false;
 if(s.id.startsWith('souplesse-')&&['dynamicBasis','repDuration'].includes(k)){if(!Object.hasOwn(e.dosage,'dynamicBasis'))e.dosage.dynamicBasis='';if(!Object.hasOwn(e.dosage,'repDuration'))e.dosage.repDuration='';}
 e.dosage[k]=v;delete e.dosageCommunApplique[k];
 if(k==='durationBasis'||k==='side'){for(const x of ['durationBasis','reps','timedDuration','rightReps','leftReps','rightDuration','leftDuration'])delete e.dosageCommunApplique[x];}
 }papSouplesseInvaliderRetenue(s);return true;
}
function papSouplesseDescriptionExercice(e,circuit=false){let d=circuit===true?{...e.dosage,series:'',rest:''}:e.dosage;
 if(e.kind==='static'&&Object.hasOwn(d,'dynamicBasis')&&(d.side==='separate'?d.rightReps||d.leftReps:d.reps))d={...d,durationBasis:'per_rep'};
 if(papSMDynamique(e)&&Object.hasOwn(d,'dynamicBasis')&&papSMModeExercice(d)){
   const mode=papSMModeExercice(d);
   if(mode==='reps')d={...d,durationBasis:'per_rep',timedDuration:d.repDuration,rightDuration:d.repDuration,leftDuration:d.repDuration};
   else d={...d,durationBasis:'per_set',restReps:'',...(mode==='duration'?{reps:'',rightReps:'',leftReps:''}:{})};
 }
 if(papSMDynamique(e)&&Object.hasOwn(d,'dynamicBasis')&&!papSMModeExercice(d)){d={...d,reps:'',rightReps:'',leftReps:'',timedDuration:'',rightDuration:'',leftDuration:'',restReps:''};}
 const a=[e.name];if(e.kind)a.push(e.occurrenceId?.startsWith('equilibre-')?({static:'Maintien statique',dynamic:'Exercice dynamique',functional:'Exercice fonctionnel'}[e.kind]||PAP_SM_KIND[e.kind]):PAP_SM_KIND[e.kind]);if(d.side)a.push(PAP_SM_SIDE[d.side]);if(d.timeSides&&['both','separate'].includes(d.side))a.push(d.timeSides==='each'?'côtés successifs':'côtés simultanés');if(d.series)a.push(d.series+' série(s)');const dose=(r,t)=>[r?r+' répétition(s)':'',t?t+' s/'+(d.durationBasis==='per_rep'?'répétition':'série'):''].filter(Boolean).join(', ');if(d.side==='separate'){for(const [label,r,t] of [['D',d.rightReps,d.rightDuration],['G',d.leftReps,d.leftDuration]]){const v=dose(r,t);if(v)a.push(label+' : '+v);}}else{const v=dose(d.reps,d.timedDuration);if(v)a.push(v);}for(const [k,l] of [['rest','repos séries'],['restReps','repos répétitions']])if(d[k]!=='')a.push(l+' : '+d[k]+' s');for(const [k,l] of [['variant','variante'],['effort','tolérance'],['note','adaptations']])if(d[k])a.push(l+' : '+d[k]);return a.join(', ');}

// 7.10c-3b-3 : adaptateur Souplesse vers le noyau temporel commun Renfo.
// La durée par série représente l'exécution de la série, hors pauses saisies séparément.
// Le gabarit commun non appliqué n'entre jamais dans le calcul individuel.
function papSouplesseSignatureDuree(s){
 const d=s.dosage,c=d.Format==='circuit';
 return JSON.stringify([s.duree.valeur,d.Format,c?[d.Tours,d.RestToursMin,d.RestToursSec,...(papSMCircuitEnchaine(d)?[d.CircuitSeries,d.CircuitRestSeriesMin,d.CircuitRestSeriesSec]:[])]:null,d.TransitionMin,d.TransitionSec,d.Warmup,d.Cooldown,...(d.Format==='successive'&&Object.hasOwn(d,'Cycles')&&d.Cycles!=='1'?[['cycles',d.Cycles,d.RestCyclesMin,d.RestCyclesSec]]:[]),
 s.exercices.map(e=>{const x=e.dosage;return [e.occurrenceId,e.id,x.series,x.durationBasis,x.side,['both','separate'].includes(x.side)?x.timeSides:null,x.rest,x.restReps,...(Object.hasOwn(x,'dynamicBasis')?[e.kind,x.dynamicBasis,x.repDuration]:[]),...(x.side==='separate'?[x.rightReps,x.rightDuration,x.leftReps,x.leftDuration]:[x.reps,x.timedDuration])];})]);
}
function papSouplesseInvaliderRetenue(s){
 s.statut='brouillon';s.dureeCalculeeRetenue=null;delete s.sourceDureeInitiale;
 // Révision technique du départ : un retour à une ancienne saisie ne réactive pas une cible.
 s.revisionInitiale=(s.revisionInitiale??0)+1;
 const sig=papSouplesseSignatureDuree(s);
 for(const k of ['arbitrageDuree','arbitrageDureeSouhaitee'])if(s[k]!==sig)delete s[k];
}
function papSouplesseCalculSerie(d,req,assumptions,label){
 const split=d.side==='separate',both=split||d.side==='both',successifs=d.timeSides==='each';
 const unitaire=d.durationBasis==='per_rep';
 if(d.smRepDurationMissing){req('',label+' : durée par répétition',1,true,'repDuration');return {work:null,intervalles:0};}
 if(d.smModeUnspecified){req('',label+' : mode dynamique',1,true,'dynamicBasis');return {work:null,intervalles:0};}
 if(d.smEstimatedRep)assumptions.push(label+' : '+PAP_RENFO_ESTIMATED_REP_SECONDS+' s par répétition estimées');
 if(d.smTimedMode==='duration_reps'){
   if(split){req(d.rightReps,label+' : répétitions droite',1,true,'rightReps');req(d.leftReps,label+' : répétitions gauche',1,true,'leftReps');}
   else req(d.reps,label+' : répétitions',1,true,'reps');
 }
 const lire=(r,t,cote='')=>{
   const n=r===''&&!unitaire?null:req(r,`${label} : répétitions${cote}`,1,true,cote===' droite'?'rightReps':cote===' gauche'?'leftReps':'reps');
   const temps=req(t,`${label} : durée ${unitaire?'par répétition':'par série'}${cote}`,1,true,cote===' droite'?'rightDuration':cote===' gauche'?'leftDuration':'timedDuration');
   return {n,t:temps,work:temps===null||unitaire&&n===null?null:temps*(unitaire?n:1)};
 };
 const a=split?lire(d.rightReps,d.rightDuration,' droite'):lire(d.reps,d.timedDuration),b=split?lire(d.leftReps,d.leftDuration,' gauche'):a;
 if(!unitaire&&both&&!['each','total'].includes(d.timeSides))assumptions.push(`${label} : côtés simultanés supposés pour l’estimation`);
 if(unitaire){
   // Réemploi de la chronologie des maintiens répétés, sans estimation du tempo.
   if(a.work===null||b.work===null)return {work:null,intervalles:null};
   return papRenfoCalculMaintiensRepetees({...d,hold:d.timedDuration,rightHold:d.rightDuration,leftHold:d.leftDuration},'iso_repete',{both,split,timeSides:d.timeSides,label,requireValue:req,assumptions});
 }
 const intervals=n=>n===null?null:n-1;
 if(!both)return {work:a.work,intervalles:intervals(a.n)};
 if(a.work===null||b.work===null)return {work:null,intervalles:null};
 if(!successifs&&split&&(a.work!==b.work||a.n!==b.n))assumptions.push(`${label} : côtés simultanés asymétriques, durée la plus longue supposée`);
 return {work:successifs?a.work+b.work:Math.max(a.work,b.work),intervalles:a.n===null||b.n===null?null:successifs?a.n+b.n-2:Math.max(a.n,b.n)-1};
}
function papSouplesseCalculDuree(r,id,detailsManquants=null){
 const s=papSouplesseSeance(r,id);if(!s)return {complete:false,estimated:false,total:0,missing:['Séance inconnue'],assumptions:[],nonInclus:[],parts:{},signature:'',desired:''};
 const d=s.dosage,c=d.Format==='circuit';
 const temps=k=>{const m=d[k+'Min']??'',sec=d[k+'Sec']??'';if(m===''&&sec==='')return '';if(!Number.isSafeInteger(Number(m))||Number(m)<0||!Number.isSafeInteger(Number(sec))||Number(sec)<0||Number(sec)>59)return 'invalide';return String(Number(m)*60+Number(sec));};
 // Hors circuit, tours et pauses de tours conservés mais inactifs.
 const organisation={format:papSMCircuitEnchaine(d)?PAP_RENFO_CIRCUIT_ENCHAINE:c?'circuit':'classique',series:d.CircuitSeries??'',restSeries:temps('CircuitRestSeries'),rounds:c?d.Tours:'',restRounds:c?temps('RestTours'):'',restEx:temps('Transition'),warmup:d.Warmup,cooldown:d.Cooldown,...(!c&&d.Format==='successive'&&Object.hasOwn(d,'Cycles')?{cycles:d.Cycles,restCycles:temps('RestCycles')}: {})};
 const exercices=s.exercices.map(e=>{
   const x=e.dosage;if(e.kind==='static'&&Object.hasOwn(x,'dynamicBasis')&&(x.side==='separate'?x.rightReps||x.leftReps:x.reps))return {...e,dosage:{...x,durationBasis:'per_rep'}};
   if(!papSMDynamique(e)||!Object.hasOwn(x,'dynamicBasis'))return e;
   const mode=papSMModeExercice(x);if(!mode)return {...e,dosage:{...x,smModeUnspecified:true}};
   if(mode==='reps'){const eq=s.id.startsWith('equilibre-'),t=x.repDuration||(eq?'':String(PAP_RENFO_ESTIMATED_REP_SECONDS));return {...e,dosage:{...x,durationBasis:'per_rep',timedDuration:t,rightDuration:t,leftDuration:t,restReps:x.restReps||'0',smEstimatedRep:!eq&&!x.repDuration,smRepDurationMissing:eq&&!x.repDuration}};}
   return {...e,dosage:{...x,durationBasis:'per_set',restReps:'0',smTimedMode:mode,...(mode==='duration'?{reps:'',rightReps:'',leftReps:''}:{})}};
 });
 const calc=papCalculDureeOrganisee({...s,organisation,exercices},s.duree.valeur,papSouplesseSignatureDuree(s),detailsManquants,papSouplesseCalculSerie);
 s.exercices.forEach((e,i)=>{if(papSMDynamique(e)&&Object.hasOwn(e.dosage,'dynamicBasis')&&papSMModeExercice(e.dosage)==='reps'&&e.dosage.restReps==='')calc.nonInclus.push('Exercice '+(i+1)+' : repos entre répétitions non renseigné, non inclus');});
 if(papSouplesseVerifierDosage(d).length||s.exercices.some(e=>papSouplesseVerifierExercice(e,papSMCircuitEnchaine(d)).length)){calc.complete=false;calc.missing.push('Vérifier les valeurs du dosage.');}
 if(!Number.isSafeInteger(calc.total)){calc.complete=false;calc.total=0;}
 return calc;
}
function papSouplesseArbitrageDuree(r,id,c=papSouplesseCalculDuree(r,id)){
 const s=papSouplesseSeance(r,id);if(!s)return {requis:false,exacte:false,saisie:null,choix:null};
 return papArbitrageDureeSeance(s,c);
}
function papSouplesseArbitrerDuree(r,id,choix){
 const s=papSouplesseSeance(r,id);if(!s||r.exclu||!['calculee','souhaitee'].includes(choix))return false;
 const a=papSouplesseArbitrageDuree(r,id);if((!a.ecart&&!(a.complete&&!a.exacte&&a.saisie===null&&choix==='calculee'))||a.choix===choix||choix==='souhaitee'&&!a.souhaiteePossible)return false;
 delete s.arbitrageDuree;delete s.arbitrageDureeSouhaitee;
 s[choix==='calculee'?'arbitrageDuree':'arbitrageDureeSouhaitee']=a.signature;
 papSouplesseInvaliderRetenue(s);return true;
}
function papSouplesseDureeRetenue(r,id){
 const s=papSouplesseSeance(r,id),c=papSouplesseCalculDuree(r,id);
 return !r.exclu&&s?.statut==='retenue'&&c.complete&&(!c.estimated||s.dureeCalculeeRetenue?.estimee===true)&&s.dureeCalculeeRetenue?.signature===c.signature&&s.dureeCalculeeRetenue?.secondes===c.total?c.total:null;
}
function papSouplesseDureePourProjection(r,id){
 const s=papSouplesseSeance(r,id);if(!s)return {valeur:''};
 const sec=papSouplesseDureeRetenue(r,id);if(sec!==null)return {valeur:String(sec/60),secondes:sec,...(papSouplesseCalculDuree(r,id).estimated?{estimee:true}:{})};
 const a=papSouplesseArbitrageDuree(r,id);
 if(a.requis||a.ecart&&!(a.choix==='souhaitee'&&s.statut==='retenue'&&s.sourceDureeInitiale==='souhaitee')||s.sourceDureeInitiale==='calculee')return {valeur:''};
 return {valeur:a.saisie!==null&&Number(s.duree.valeur)<=600?s.duree.valeur:''};
}


// 7.10d-2 — Équilibre et coordination : état canonique indépendant.
// Aucun objectif ni dosage imposé ; la retenue est une action explicite.
const PAP_EQUILIBRE_OBJECTIFS=Object.freeze(['Équilibre / stabilité','Équilibre fonctionnel / marche','Coordination / agilité','Prévention des chutes']);
// 7.10d-3 : le même contrat temporel et de provenance que Souplesse,
// sans dupliquer son noyau de calcul ni les règles de dosage.
const PAP_EQUILIBRE_FAMILLES=Object.freeze(['Stabilité statique','Contrôle dynamique','Ajustements anticipatoires','Réponses réactives (classification à vérifier)','Agilité / adaptation de la marche','Coordination / tâches combinées']);
const PAP_EQUILIBRE_CATALOGUE=Object.freeze([
  ['Pieds rapprochés','Semi-tandem / tandem','Appui unipodal'],
  ['Transferts de poids latéraux','Transferts avant-arrière','Atteindre une cible debout'],
  ['Lever alternativement les pieds','Pas multidirectionnels vers des repères','Franchissement contrôlé d’un obstacle bas'],
  ['Pas de rattrapage sur consigne','Réponse à une perturbation encadrée'],
  ['Marche talon-pointe','Changements de direction','Variations de vitesse','Parcours d’obstacles'],
  ['Motif de pas','Marche et mouvements de bras','Marche et tâche cognitive']
].flatMap((g,i)=>g.map((name,j)=>Object.freeze({id:`EQ-${i+1}-${j+1}`,name,region:String(i),category:PAP_EQUILIBRE_FAMILLES[i],featured:j===0&&i!==3,equip:'À vérifier selon la variante',status:'candidat documentaire'}))));
// 7.10d-3b — liens fonctionnels indicatifs, non niveaux de preuve ni critères de sécurité.
// Cartographie éditoriale par exercice ; prévention des chutes = objectif transversal.
const PAP_EQUILIBRE_LIENS_OBJECTIFS=Object.freeze({
  'EQ-1-1':[0,3], 'EQ-1-2':[0,1,3], 'EQ-1-3':[0,3],
  'EQ-2-1':[0,1,3], 'EQ-2-2':[0,1,3], 'EQ-2-3':[0,1,3],
  'EQ-3-1':[0,1,2,3], 'EQ-3-2':[0,1,2,3], 'EQ-3-3':[0,1,2,3],
  'EQ-4-1':[0,1,3], 'EQ-4-2':[0,3],
  'EQ-5-1':[0,1,2,3], 'EQ-5-2':[0,1,2,3], 'EQ-5-3':[1,2,3], 'EQ-5-4':[0,1,2,3],
  'EQ-6-1':[0,1,2,3], 'EQ-6-2':[1,2,3], 'EQ-6-3':[1,2,3]
});
function papEquilibreExerciceLieObjectifs(id,objectifs){
  return !objectifs.length||(PAP_EQUILIBRE_LIENS_OBJECTIFS[id]||[]).some(i=>objectifs.includes(PAP_EQUILIBRE_OBJECTIFS[i]));
}
const PAP_EQUILIBRE_CONDITIONS=Object.freeze(['Seul','En présence d’une autre personne','Avec assistance humaine','Sous supervision d’un professionnel','Variable selon les exercices']);
function papEquilibreNouvelleSeance(numero){
  return {id:`equilibre-seance-${numero}`,nom:'',statut:'brouillon',frequence:{source:'seance',valeur:''},duree:{source:'seance',valeur:''},jours:[],type:'',appuis:'',assistance:'',environnement:'',securite:'',notes:'',dosage:papSouplesseDosageVierge(true),exercices:[],prochainIdExercice:1,exclusionsProgramme:[]};
}
function papEquilibreCreerEtatCanonique(){return {versionSchema:1,exclu:false,general:{objectifs:[],materiel:''},prochainIdSeance:2,seances:[papEquilibreNouvelleSeance(1)]};}
function papEquilibreSeance(r,id=r.seances[0]?.id){return r.seances.find(s=>s.id===id);}
const PAP_EQ_TEXT=['nom','type','appuis','assistance','environnement','securite','notes'];
function papEquilibreDetailRenseigne(s){return s.jours.length>0||s.exercices.length>0||PAP_EQ_TEXT.some(k=>s[k].trim())||papSouplesseDosageRenseigne(s.dosage);}
function papEquilibreSeanceRenseignee(s){return !!(s.exercices.length||s.jours.length||[s.frequence.valeur,s.duree.valeur,s.type,s.appuis,s.assistance,s.environnement,s.securite,s.notes].some(v=>v.trim()));}
function papEquilibreRenseignee(r){return r.seances.length>1||r.general.objectifs.length>0||!!r.general.materiel.trim()||r.seances.some(s=>papEquilibreSeanceRenseignee(s)||papEquilibreDetailRenseigne(s));}
function papEquilibreCreerSeance(r,sourceId=null){
  if(r.exclu||!Number.isSafeInteger(r.prochainIdSeance)||r.prochainIdSeance<1||r.seances.some(s=>s.id===`equilibre-seance-${r.prochainIdSeance}`))return null;
  const source=sourceId===null?null:papEquilibreSeance(r,sourceId);if(sourceId!==null&&!source)return null;
  const s=papEquilibreNouvelleSeance(r.prochainIdSeance);
  if(source)for(const k of ['duree','type','appuis','assistance','environnement','securite','notes','dosage'])s[k]=structuredClone(source[k]);
  s.dosage.prepare=false;r.seances.push(s);r.prochainIdSeance++;return s;
}
function papEquilibreRetirerSeance(r,id){return papSouplesseRetirerSeance(r,id);}
function papEquilibreModifier(r,cle,valeur,id){
  if(cle==='exclu'){if(typeof valeur!=='boolean'||r.exclu===valeur)return false;r.exclu=valeur;if(r.progression)r.revisionExclusion=(r.revisionExclusion??0)+1;return true;}
  if(r.exclu)return false;
  const s=papEquilibreSeance(r,id);if(!s)return false;
  const general=['objectifs','materiel'].includes(cle),objet=general?r.general:s;
  if(cle==='objectifs'||cle==='jours'){
    const ordre=cle==='objectifs'?PAP_EQUILIBRE_OBJECTIFS:PAP_RENFO_JOURS;
    if(!Array.isArray(valeur)||valeur.some(v=>!ordre.includes(v)))return false;
    valeur=ordre.filter(v=>valeur.includes(v));
    if(cle==='jours'&&papRenfoCoherenceJours(s.frequence.valeur,valeur).depassement&&valeur.some(j=>!s.jours.includes(j)))return false;
  }else if(['frequence','duree'].includes(cle)&&typeof valeur==='string')valeur={source:'seance',valeur};
  else if(![...PAP_EQ_TEXT,'materiel'].includes(cle)||typeof valeur!=='string')return false;
  if(JSON.stringify(objet[cle])===JSON.stringify(valeur))return false;
  objet[cle]=structuredClone(valeur);
  if(general)r.seances.forEach(papSouplesseInvaliderRetenue);else papSouplesseInvaliderRetenue(s);return true;
}
function papEquilibreVerifier(r,id){
  const s=papEquilibreSeance(r,id),manquants=[];if(!s)return {ok:false,manquants:['Séance inconnue.']};
  const f=s.frequence.valeur,d=s.duree.valeur;
  if(!papEquilibreSeanceRenseignee(s)&&!((r.seances.length===1||s.statut==='retenue')&&r.general.objectifs.length))manquants.push('Renseigner au moins un élément de prescription.');
  if(f.trim()&&papEnduranceNombre(f,10,true)===null)manquants.push('Fréquence : 1 à 10 séances/semaine.');
  if(d.trim()&&papEnduranceNombre(d,600)===null)manquants.push('Durée : valeur positive, au maximum 600 min.');
  if(papRenfoCoherenceJours(f,s.jours).depassement)manquants.push('Vérifier le nombre de jours indicatifs.');
  manquants.push(...papSouplesseVerifierDosage(s.dosage));
  for(const e of s.exercices)manquants.push(...papSouplesseVerifierExercice(e,papSMCircuitEnchaine(s.dosage)));
  if(papSouplesseArbitrageDuree(r,s.id).requis)manquants.push('Arbitrer la durée souhaitée ou calculée avant de retenir cette séance.');
  return {ok:!r.exclu&&!manquants.length,manquants};
}
function papEquilibreRetenir(r,id){
  const v=papEquilibreVerifier(r,id);if(!v.ok)return v;
  const s=papEquilibreSeance(r,id),c=papSouplesseCalculDuree(r,s.id),a=papSouplesseArbitrageDuree(r,s.id,c);
  s.dureeCalculeeRetenue=a.complete&&(a.exacte||a.choix==='calculee')&&a.choix!=='souhaitee'?{signature:c.signature,secondes:c.total,...(c.estimated?{estimee:true}:{})}:null;
  s.sourceDureeInitiale=s.dureeCalculeeRetenue?'calculee':a.saisie!==null?'souhaitee':null;s.statut='retenue';return v;
}
function papEquilibreRetenirToutesSeances(r){if(r.exclu)return {ok:false,manquants:['Prescription exclue.']};for(const s of r.seances){const v=papEquilibreVerifier(r,s.id);if(!v.ok)return {...v,seanceId:s.id};}r.seances.forEach(s=>papEquilibreRetenir(r,s.id));return {ok:true,manquants:[]};}
function papEquilibreRetenueValide(r,s){return s.statut==='retenue'&&papEquilibreVerifier(r,s.id).ok&&(s.sourceDureeInitiale!=='calculee'||papSouplesseDureeRetenue(r,s.id)!==null);}
function papEquilibreTempsHebdo(r,id){const s=papEquilibreSeance(r,id);if(!s||r.exclu)return null;const f=papEnduranceNombre(s.frequence.valeur,10,true),d=papSouplesseDureePourProjection(r,s.id),sec=d.secondes??Number(d.valeur)*60;return f!==null&&papRenfoTempsValide(sec)&&papRenfoTempsValide(f*sec)?f*sec:null;}
function papEquilibreTempsHebdoGlobal(r){if(r.exclu||!r.seances.length)return null;const a=r.seances.map(s=>papEquilibreRetenueValide(r,s)?papEquilibreTempsHebdo(r,s.id):null);const total=a.some(x=>x===null)?null:a.reduce((x,y)=>x+y,0);return papRenfoTempsValide(total)?total:null;}
function papEquilibreAjouterExercice(r,id,ref,libre=null){
 const s=papEquilibreSeance(r,id);if(!s||r.exclu)return null;
 const cat=PAP_EQUILIBRE_CATALOGUE.find(e=>e.id===ref);if(!cat&&!libre||cat&&s.exercices.some(e=>e.id===ref))return null;
 if(libre&&(!libre.name?.trim()||libre.name.length>150))return null;
 const occurrenceId=s.id+'-ex-'+s.prochainIdExercice++;
 const e={id:cat?cat.id:'libre-'+occurrenceId,occurrenceId,name:cat?cat.name:libre.name.trim(),region:cat?cat.region:'',kind:Object.hasOwn(s.dosage,'DynamicBasis')&&cat?(cat.region==='0'?'static':'dynamic'):'',libre:!cat,dosage:{...papSouplesseDoseExVierge(Object.hasOwn(s.dosage,'DynamicBasis')),appuis:'',assistance:'',environnement:''},dosageCommunApplique:{}};
 s.exercices.push(e);s.exclusionsProgramme=s.exclusionsProgramme.filter(x=>x!==e.id);papSouplesseInvaliderRetenue(s);if(s.dosage.prepare)papSouplesseAppliquerCommun(r,id,occurrenceId);return papSouplesseExercice(s,occurrenceId);
}
function papEquilibreDescription(r,id,options={}){
 const s=papEquilibreSeance(r,id);if(!s)return '';
 const a=papSouplesseArbitrageDuree(r,id),mention=options.mentionArbitrage!==false&&s.statut==='retenue'&&s.sourceDureeInitiale==='souhaitee'&&a.choix==='souhaitee'?'Durée souhaitée retenue (calcul des exercices indicatif)':'';
 return [s.nom.trim(),s.type.trim(),r.general.objectifs.join(', '),mention,s.jours.length?'Jours indicatifs : '+s.jours.map(j=>({lun:'lundi',mar:'mardi',mer:'mercredi',jeu:'jeudi',ven:'vendredi',sam:'samedi',dim:'dimanche'}[j])).join(', '):'',...[[r.general.materiel,'Matériel disponible'],[s.appuis,'Appuis'],[s.assistance,'Conditions de réalisation'],[s.environnement,'Environnement'],[s.securite,'Sécurité'],[s.notes,'Adaptations'],[papSouplesseDescriptionDosage(s.exercices.length?{...s.dosage,Series:'',Reps:'',Time:'',RestSeriesMin:'',RestSeriesSec:'',RestRepsMin:'',RestRepsSec:''}:s.dosage),s.exercices.length?'Organisation et temps communs':'Paramètres communs prévus']].filter(([v])=>v.trim()).map(([v,l])=>l+' : '+v.trim()),...s.exercices.map(e=>[papSouplesseDescriptionExercice(e,papSMCircuitEnchaine(s.dosage)),...['appuis','assistance','environnement'].filter(k=>e.dosage[k]?.trim()).map(k=>k+' : '+e.dosage[k])].join(', ').replace(/, $/,''))].filter(Boolean).join(' · ');
}
function papEquilibreProjeterPrescription(r){
 const vide={activites:[],frequenceClinique:null};if(!r||r.exclu)return vide;
 const activites=r.seances.filter(s=>papEquilibreRetenueValide(r,s)).map(s=>({categorie:'equilibre',type:papEquilibreDescription(r,s.id),frequence:{valeur:s.frequence.valeur},duree:papSouplesseDureePourProjection(r,s.id)}));
 const frequenceClinique=activites.length===r.seances.length&&activites.length&&activites.every(a=>a.frequence.valeur.trim())?String(activites.reduce((n,a)=>n+Number(a.frequence.valeur),0)):null;return {activites,frequenceClinique};
}

// 5f — contrôle de cohérence d'une projection avant publication.
// Une durée souhaitée explicitement arbitrée en S1 reste un budget.
// Une discordance aggravée par les cibles/retouches exige une correction.
function papDureeProjectionDiscordante(c,desired,initial,initialDesired){
  if(!Number.isFinite(desired)||desired<=0)return false;
  if(papDureeMinimumRenseigne(c)>desired+1e-7)return true;
  if(!c.complete||!Number.isFinite(c.total)||c.total<=desired+1e-7)return false;
  const base=initial?.complete&&Number.isFinite(initialDesired)?Math.max(0,initial.total-initialDesired):0;
  return c.total-desired>base+1e-7;
}
