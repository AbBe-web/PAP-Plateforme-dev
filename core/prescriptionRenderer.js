// Répartition quotidienne : les champs numériques historiques gardent la fréquence
// physique et la durée moyenne ; le texte restitue le TOTAL quotidien choisi,
// sans imposer des périodes de même durée.
function papPrescriptionLibelleDureeActivite(a){
  if(a.categorie==='endurance'&&a.repartition){
    const n=a.repartition.dureeJourSecondes;
    if(!Number.isFinite(n)||n<=0)return '';
    return formatDuree(String(n/60),n).replace(/\/séance$/,'/jour');
  }
  if(a.categorie==='equilibre'&&parsePrescriptionPositiveNumber(a.duree.valeur)!==null){
    return (a.duree.estimee?'Environ ':'')+papSyntheseTemps(a.duree.secondes??Number(a.duree.valeur)*60)+'/séance';
  }
  return (a.duree.estimee?'Environ ':'')+formatDuree(a.duree.valeur,a.duree.secondes);
}
function papPrescriptionLibelleFrequenceActivite(a){
  if(a.categorie==='endurance'&&a.repartition){const {jours,fois}=a.repartition;return `${jours} jour${jours>1?'s':''}/semaine, ${fois} fois/jour`;}
  return formatFrequence(a.frequence.valeur);
}
// Le modèle peut être ancien (propriété absente) : ne pas imposer de migration.
function getSedentaritePrescriptionItems(model) {
  const sed = model?.sedentarite;
  if (!sed || typeof sed !== "object") return [];

  const ids = Array.isArray(sed.actions) ? sed.actions : [];
  const items = [...new Set(ids)]
    .filter(id =>
      typeof id === "string" &&
      Object.prototype.hasOwnProperty.call(PAP_SEDENTARITE_ACTION_LABELS, id)
    )
    .map(id => PAP_SEDENTARITE_ACTION_LABELS[id]);

  const libre = typeof sed.texteLibre === "string"
    ? sed.texteLibre.trim()
    : "";
  if (libre) items.push(libre);
  return items;
}

function escapePrescriptionHtmlText(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// Compatibilité historique des intensités ; les nouveaux choix sont restitués tels quels.
function papEnduranceLibelleIntensite(activite) {
  if(activite.categorie!=="endurance"||activite.mode==="pas")return "";
  return Object.prototype.hasOwnProperty.call(PAP_ENDURANCE_INTENSITES,activite.intensite)?PAP_ENDURANCE_INTENSITES[activite.intensite]:"";
}

function generatePrescriptionCRC(model) {

  if (!validatePrescriptionModel(model)) {
    return "";
  }

  const sedentariteItems = getSedentaritePrescriptionItems(model);
  if (model.activites.length === 0 && sedentariteItems.length === 0) {
    return "";
  }

  const activitesTextes = [];

  const endurance=papEnduranceSyntheseDocument(model);let enduranceEcrit=false;
  model.activites.forEach((activite) => {
    if(activite.categorie==='endurance'&&endurance){if(!enduranceEcrit){activitesTextes.push(papSyntheseTexte(endurance).replace(/\n/g,' ').trim().replace(/\.$/,''));enduranceEcrit=true;}return;}


    let texte = "";

    switch (activite.categorie) {

 case "endurance": {

  if (activite.mode === "pas") {

  const objectifPas =
    String(activite.objectif_pas || "").trim();

  const consignesPas =
    String(activite.consignes_pas || "").trim();

  texte += "activité d’endurance avec un objectif de ";

  texte += `${objectifPas} pas/jour`;

  if (consignesPas) {
    texte += ` (${consignesPas})`;
  }

  break;
}

  texte += "activité d’endurance";

  if (activite.type) {
   texte += ` (${activite.type.charAt(0).toLowerCase() + activite.type.slice(1)})`;
  }

  const params = [];

  const intensite = papEnduranceLibelleIntensite(activite);
  if (intensite) params.push("d'intensité " + intensite);

  if (activite.duree?.valeur) {
    params.push(papPrescriptionLibelleDureeActivite(activite));
  }

  if (activite.frequence?.valeur) {
    params.push(papPrescriptionLibelleFrequenceActivite(activite));
  }

  if (params.length > 0) {
    texte += `, ${params.join(", ")}`;
  }
  if(activite.adaptations) texte += ` (${activite.adaptations})`;

  break;
}

    case "renforcement": {

  texte += "renforcement musculaire";

  if (activite.type) {
   texte += ` (${activite.type.charAt(0).toLowerCase() + activite.type.slice(1)})`;
  }

  const params = [];

  if (activite.duree?.valeur) {
    params.push(papPrescriptionLibelleDureeActivite(activite));
  }

  if (activite.frequence?.valeur) {
    params.push(papPrescriptionLibelleFrequenceActivite(activite));
  }

  if (params.length > 0) {
    texte += `, ${params.join(", ")}`;
  }

  break;
}

     case "souplesse": {

  texte += "travail de souplesse et mobilité";

  if (activite.type) {
texte += ` (${activite.type.charAt(0).toLowerCase() + activite.type.slice(1)})`;
  }

  const params = [];

  if (activite.duree?.valeur) {
    params.push(papPrescriptionLibelleDureeActivite(activite));
  }

  if (activite.frequence?.valeur) {
    params.push(papPrescriptionLibelleFrequenceActivite(activite));
  }

  if (params.length > 0) {
    texte += `, ${params.join(", ")}`;
  }

  break;
}

case "equilibre": {

  texte += "travail de l’équilibre et de la coordination";

  if (activite.type) {
    texte += ` (${activite.type.charAt(0).toLowerCase() + activite.type.slice(1)})`;
  }

  const params = [];

  if (activite.duree?.valeur) {
    params.push(papPrescriptionLibelleDureeActivite(activite));
  }

  if (activite.frequence?.valeur) {
    params.push(papPrescriptionLibelleFrequenceActivite(activite));
  }

  if (params.length > 0) {
    texte += `, ${params.join(", ")}`;
  }

  break;
}

      default:

        texte += activite.type || "activité physique";
    }

    if (texte.trim()) {
      activitesTextes.push(texte.trim());
    }

  });

  if (activitesTextes.length === 0 && sedentariteItems.length === 0) {
    return "";
  }

  let liste = "";

  if (activitesTextes.length === 1) {

    liste = activitesTextes[0];

  } else if (activitesTextes.length === 2) {

    liste = activitesTextes.join(" et ");

 } else {

  liste =
    activitesTextes.slice(0, -1).join(" ; ")
    + " et "
    + activitesTextes[activitesTextes.length - 1];
}

let encadrement = "";

const orientation =
  prescriptionModel.orientationAPA;

if (
  orientation &&
  orientation.active &&
  Array.isArray(orientation.orientations) &&
  orientation.orientations.length > 0
) {

  const mapping = {

    autonome:
      "en autonomie",

    educateur:
      "avec encadrement par un éducateur sportif",

    apa:
      "dans le cadre d’un programme d’activité physique adaptée",

    kine:
      "avec supervision par un kinésithérapeute",

    ergo:
      "avec accompagnement ergothérapeutique",

    psychomot:
      "avec accompagnement psychomoteur"
  };

  const orientations =
    orientation.orientations
      .map(o => mapping[o] || o);

  if (orientations.length === 1) {

    encadrement =
      orientations[0];

  } else if (orientations.length === 2) {

    encadrement =
      orientations.join(" ou ");

  } else {

    encadrement =
      orientations.slice(0, -1).join(", ")
      + " ou "
      + orientations[orientations.length - 1];
  }
}

  let textePrescription = activitesTextes.length
    ? (encadrement
        ? `Une activité physique régulière est prescrite ${encadrement} : ${liste}.`
        : `Une activité physique régulière est prescrite : ${liste}.`)
    : "";

if (
  activitesTextes.length > 0 &&
  orientation &&
  orientation.bilanSouhaite
) {

  textePrescription +=
    " Un bilan de condition et de capacités physiques est souhaité.";
}

if (
  activitesTextes.length > 0 &&
  orientation &&
  orientation.consentementPartage
) {

  textePrescription +=
    " Le patient a été informé du partage des informations nécessaires avec le professionnel encadrant et son accord oral a été recueilli.";
}

if (
  activitesTextes.length > 0 &&
  orientation &&
  orientation.commentaire &&
  orientation.commentaire.trim()
) {

  textePrescription +=
    ` ${orientation.commentaire.trim()}`;
}

if (sedentariteItems.length > 0) {
  const actions = sedentariteItems.join(" ; ");
  textePrescription += `${textePrescription ? " " : ""}Lutte contre la sédentarité : ${actions}.`;
}

return textePrescription;
}

function generatePrescriptionText(model) {
  return generatePrescriptionCRC(model);
}

function generatePrescriptionPatient(model) {

  if (!validatePrescriptionModel(model)) {
    return "";
  }

  const sedentariteItems = getSedentaritePrescriptionItems(model);
  if (model.activites.length === 0 && sedentariteItems.length === 0) {
    return "";
  }

  let html = `
    <div class="prescription-patient">
  `;

  const endurance=papEnduranceSyntheseDocument(model);let enduranceEcrit=false;
  model.activites.forEach((activite) => {
    if(activite.categorie==='endurance'&&endurance){if(!enduranceEcrit){html+='<div style="margin-bottom:12px;">'+papSyntheseHTML(endurance)+'</div>';enduranceEcrit=true;}return;}


    html += `<div style="margin-bottom:12px;">`;

    switch (activite.categorie) {

      case "endurance":
        html += `<strong>• ACTIVITÉ D’ENDURANCE</strong>`;
        break;

      case "renforcement":
        html += `<strong>• RENFORCEMENT MUSCULAIRE</strong>`;
        break;

      case "souplesse":
        html += `<strong>• TRAVAIL DE SOUPLESSE ET MOBILITÉ</strong>`;
        break;

      case "equilibre":
        html += `<strong>• ÉQUILIBRE ET COORDINATION</strong>`;
        break;

      default:
        html += `<strong>• ACTIVITÉ PHYSIQUE</strong>`;
    }

    if (activite.type) {
   const type = activite.type.charAt(0).toLowerCase() + activite.type.slice(1);
   html += ` (${["endurance","souplesse","equilibre"].includes(activite.categorie) ? escapePrescriptionHtmlText(type) : type})`;
    }

    html += `<div style="
  margin-left:18px;
  margin-top:4px;
  line-height:1.45;
">`;

if (
  activite.categorie === "endurance" &&
  activite.mode === "pas"
) {

  html += `<div>Objectif : ${activite.objectif_pas} pas/jour</div>`;

  if (activite.consignes_pas) {
    html += `<div>${escapePrescriptionHtmlText(activite.consignes_pas)}</div>`;
  }

  html += `</div>`;
  html += `</div>`;

  return;
}

    if (activite.categorie === "endurance") {
      const intensite = papEnduranceLibelleIntensite(activite);
      if(intensite) html += `<div>Intensité ${intensite}</div>`;
      if(activite.adaptations) html += `<div>${escapePrescriptionHtmlText(activite.adaptations)}</div>`;
    } else {
      if (activite.intensite === "moderee") html += `<div>Intensité modérée</div>`;
      if (activite.intensite === "elevee") html += `<div>Intensité élevée</div>`;
    }

    if (activite.duree?.valeur) {
      html += `<div>${papPrescriptionLibelleDureeActivite(activite)}</div>`;
    }

    if (activite.frequence?.valeur) {
      html += `<div>${papPrescriptionLibelleFrequenceActivite(activite)}</div>`;
    }

    html += `</div>`;
    html += `</div>`;
  });

  if (sedentariteItems.length > 0) {
    html += `<div class="pap-prescription-sedentarite" style="margin:12px 0;">`;
    html += `<strong>• LUTTE CONTRE LA SÉDENTARITÉ</strong>`;
    html += `<div style="margin-left:18px; margin-top:4px; line-height:1.45;">`;
    sedentariteItems.forEach(item => {
      html += `<div>${escapePrescriptionHtmlText(item)}</div>`;
    });
    html += `</div></div>`;
  }

  html += `</div>`;

  return html;
}

function buildPathoPlainText() {

  const selectedPathos =
    Array.from(
      document.querySelectorAll(
        ".patho:checked"
      )
    );

  const selectedPatientMessagesV2 =
    window.PAP_SELECTED_PATIENT_MESSAGES_V2 &&
    typeof window.PAP_SELECTED_PATIENT_MESSAGES_V2 ===
      "object"
      ? window.PAP_SELECTED_PATIENT_MESSAGES_V2
      : {
          groups: [],
          selectedItemIds: [],
          availablePathologyIds: []
        };

  const v2AvailablePathologyIds =
    new Set(
      Array.isArray(
        selectedPatientMessagesV2
          .availablePathologyIds
      )
        ? selectedPatientMessagesV2
            .availablePathologyIds
            .map(pathologyId =>
              String(
                pathologyId || ""
              ).trim()
            )
            .filter(Boolean)
        : []
    );

  const v2Groups =
    Array.isArray(
      selectedPatientMessagesV2.groups
    )
      ? selectedPatientMessagesV2.groups
      : [];

  const blocks = [];

  selectedPathos.forEach(pathologyInput => {

    const pathologyId =
      String(
        pathologyInput?.value || ""
      ).trim();

    if (!pathologyId) {
      return;
    }

    let items = [];

    /*
     * Source prioritaire :
     * sélection documentaire V2.
     *
     * Une pathologie couverte par V2 avec une
     * sélection vide ne doit jamais retomber
     * vers les données legacy.
     */
    if (
      v2AvailablePathologyIds.has(
        pathologyId
      )
    ) {

      const v2Group =
        v2Groups.find(group =>
          String(
            group?.pathologyId || ""
          ).trim() === pathologyId
        );

      items =
        Array.isArray(v2Group?.items)
          ? v2Group.items
              .map(item =>
                String(
                  item?.message || ""
                ).trim()
              )
              .filter(Boolean)
          : [];

    } else {

      /*
       * Fallback transitoire de données :
       * uniquement pour les pathologies
       * qui ne sont pas encore couvertes par V2.
       *
       * crc_default est prioritaire.
       * crc reste le dernier fallback disponible.
       */
      const legacyPathologyData =
        PATHO_DATA[pathologyId];

      if (!legacyPathologyData) {
        return;
      }

      const defaultItems =
        Array.isArray(
          legacyPathologyData.crc_default
        )
          ? legacyPathologyData.crc_default
              .map(item =>
                String(item || "").trim()
              )
              .filter(Boolean)
          : [];

      const allItems =
        Array.isArray(
          legacyPathologyData.crc
        )
          ? legacyPathologyData.crc
              .map(item =>
                String(item || "").trim()
              )
              .filter(Boolean)
          : [];

      items =
        defaultItems.length > 0
          ? defaultItems
          : allItems;
    }

    if (items.length === 0) {
      return;
    }

    const short =
      pathologyId.toUpperCase();

    blocks.push(
      `${short} : ${items.join(", ")}`
    );

  });

  if (blocks.length === 0) {
    return "";
  }

  return (
    "CONSEILS ASSOCIÉS à vos problèmes de santé : "
    + blocks.join(" | ")
  );
}

function generatePrescriptionPlainText(model) {

  if (!validatePrescriptionModel(model)) {
    return "";
  }

  let lines = [];

  const dureePrescription =
    document.querySelector('input[name="duree_prescription"]')?.value || "";

  const endurance=papEnduranceSyntheseDocument(model);let enduranceEcrit=false;
  model.activites.forEach((activite) => {
    if(activite.categorie==='endurance'&&endurance){if(!enduranceEcrit){lines.push(papSyntheseTexte(endurance),'');enduranceEcrit=true;}return;}


    const isPasEndurance =
      activite.categorie === "endurance" &&
      activite.mode === "pas";

    switch (activite.categorie) {

      case "endurance": {

        lines.push(
          `• ACTIVITÉ D’ENDURANCE${!isPasEndurance && activite.type ? ` (${activite.type})` : ""}`
        );

        if (isPasEndurance) {

          const objectifPas =
            String(activite.objectif_pas || "").trim();

          const consignesPas =
            String(activite.consignes_pas || "").trim();

          if (objectifPas) {
            lines.push(`  Objectif : ${objectifPas} pas/jour`);
          }

          if (consignesPas) {
            lines.push(`  ${consignesPas}`);
          }
        }

        break;
      }

      case "renforcement":
      lines.push(`• RENFORCEMENT MUSCULAIRE${activite.type ? ` (${activite.type})` : ""}`);
        break;

      case "souplesse":
        lines.push(`• SOUPLESSE ET MOBILITÉ${activite.type ? ` (${activite.type})` : ""}`);
        break;

      case "equilibre":
        lines.push(`• ÉQUILIBRE ET COORDINATION${activite.type ? ` (${activite.type})` : ""}`);
        break;

      default:
        lines.push("• ACTIVITÉ PHYSIQUE");
    }

    if (!isPasEndurance) {

      if (activite.categorie === "endurance") {
        const intensite = papEnduranceLibelleIntensite(activite);
        if(intensite) lines.push("  Intensité " + intensite);
        if(activite.adaptations) lines.push("  " + activite.adaptations);
      } else {
        if (activite.intensite === "moderee") lines.push("  Intensité modérée");
        if (activite.intensite === "elevee") lines.push("  Intensité élevée");
      }

      if (activite.duree?.valeur) {
        lines.push(`  ${papPrescriptionLibelleDureeActivite(activite)}`);
      }

      if (activite.frequence?.valeur) {
        lines.push(`  ${papPrescriptionLibelleFrequenceActivite(activite)}`);
      }
    }

    lines.push("");
  });

  const sedentariteItems = getSedentaritePrescriptionItems(model);
  if (sedentariteItems.length > 0) {
    lines.push("LUTTE CONTRE LA SÉDENTARITÉ");
    sedentariteItems.forEach(item => lines.push(`  ${item}`));
    lines.push("");
  }

  if (dureePrescription) {
  lines.push(`DURÉE : ${dureePrescription}`);
  lines.push("");
}

const conseilsPatho =
  buildPathoPlainText();

if (conseilsPatho) {

  const cleanConseils =
    conseilsPatho
      .replace(/<[^>]*>/g, "")
      .replace(/\s+/g, " ")
      .trim();

  lines.push(cleanConseils);
  lines.push("");
}

  return lines.join("\n");
}

function generatePrescriptionDPI(model) {

  if (!validatePrescriptionModel(model)) {
    return "";
  }

  let lines = [];

  const endurance=papEnduranceSyntheseDocument(model);let enduranceEcrit=false;
  model.activites.forEach((activite) => {
    if(activite.categorie==='endurance'&&endurance){if(!enduranceEcrit){lines.push(papSyntheseTexte(endurance),'');enduranceEcrit=true;}return;}


    switch (activite.categorie) {

case "endurance":

  if (activite.mode === "pas") {

    lines.push("ACTIVITÉ D’ENDURANCE");

    lines.push(
      `Objectif : ${activite.objectif_pas} pas/jour`
    );

    if (activite.consignes_pas) {
      lines.push(activite.consignes_pas);
    }

  } else {

    lines.push(
`ACTIVITÉ D’ENDURANCE${
  papEnduranceLibelleIntensite(activite)
    ? " (intensité " + papEnduranceLibelleIntensite(activite) + ")"
    : ""
}${activite.type ? ` : ${activite.type}` : ""}`
    );
    if(activite.adaptations) lines.push(activite.adaptations);

  }

  break;

      case "renforcement":

        lines.push(
         `RENFORCEMENT MUSCULAIRE${activite.type ? ` : ${activite.type}` : ""}`
        );

        break;

      case "souplesse":

  lines.push(
`SOUPLESSE ET MOBILITÉ${activite.type ? ` : ${activite.type}` : ""}`
  );

  break;

case "equilibre":

  lines.push(
`ÉQUILIBRE ET COORDINATION${activite.type ? ` : ${activite.type}` : ""}`
  );

  break;
}

    let details = [];

    if (activite.frequence?.valeur) {
      const frequence = parsePrescriptionPositiveNumber(activite.frequence.valeur);
      details.push(activite.categorie==='endurance'&&activite.repartition?papPrescriptionLibelleFrequenceActivite(activite):frequence === null ? "Fréquence non valide" : `${frequence}x/sem`);
    }

    if (activite.duree?.valeur) {
      details.push(papPrescriptionLibelleDureeActivite(activite));
    }

    if (details.length > 0) {
      lines.push(details.join(" - "));
    }

    lines.push("");
  });

  const sedentariteItems = getSedentaritePrescriptionItems(model);
  if (sedentariteItems.length > 0) {
    lines.push("LUTTE CONTRE LA SÉDENTARITÉ");
    sedentariteItems.forEach(item => lines.push(`  ${item}`));
    lines.push("");
  }

  const dureePrescription =
  document.querySelector(
    'input[name="duree_prescription"]'
  )?.value || "";

if (dureePrescription) {
  lines.push(`DURÉE : ${dureePrescription}`);
  lines.push("");
}

const conseilsPatho =
  buildPathoPlainText();

if (conseilsPatho) {

  const cleanConseils =
    conseilsPatho
      .replace(/<[^>]*>/g, "")
      .replace(/\s+/g, " ")
      .trim();

  lines.push(cleanConseils);
  lines.push("");
}
if (!(model.activites.length === 0 && sedentariteItems.length > 0)) {
  lines.push("");
  lines.push(
    "Précautions à prendre lors de vos séances d’activité physique (10 règles d’or) :"
  );
  lines.push(
    "https://www.frequenceglobale.com/Client/CCS/les-regles-dor-cardiologie-sport.pdf"
  );
}

  return lines.join("\n");
}
// 7.10b-3k — primitives de restitution compactes, sans DOM ni calcul métier.
// Les paragraphes sont composés de fragments textuels : même contenu en HTML,
// copie et texte, sans interpréter les textes libres du médecin comme du HTML.
function papSyntheseFragment(texte,style=''){return {texte:String(texte??''),style};}
function papSyntheseJoindre(parties,separateur=' · '){
  const out=[];for(const partie of parties){const f=(Array.isArray(partie)?partie:[papSyntheseFragment(partie)]).filter(x=>x.texte);if(!f.length)continue;if(out.length)out.push(papSyntheseFragment(separateur==='. '&&/[.!?]$/.test(out.at(-1).texte)?' ':separateur));out.push(...f);}return out;
}
function papSyntheseTexte(lignes){return lignes.map(l=>l.map(f=>f.texte).join('')).filter(Boolean).join('\n');}
function papSyntheseHTML(lignes){return lignes.map(l=>'<div>'+l.map(f=>{const t=escapePrescriptionHtmlText(f.texte);return f.style==='titre'?'<strong>'+t+'</strong>':f.style==='cible'?'<strong class="pap-summary-target">'+t+'</strong>':f.style==='alerte'?'<span class="pap-summary-warning">'+t+'</span>':t;}).join('')+'</div>').join('');}
function papSyntheseTemps(secondes){
  if(secondes==null||!Number.isFinite(secondes)||secondes<0)return 'à préciser';
  const n=Math.round(secondes),h=Math.floor(n/3600),m=Math.floor(n%3600/60),s=n%60;
  return (Math.abs(n-secondes)>1e-7?'≈ ':'')+([h?h+' h':'',m?m+' min':'',s?s+' s':''].filter(Boolean).join(' ')||'0 s');
}
function papSyntheseTempsHebdo(secondes){
  if(secondes==null||!Number.isFinite(secondes)||secondes<0)return 'à préciser';
  const n=Math.round(secondes),m=Math.floor(n/60),sec=n%60;
  return (Math.abs(n-secondes)>1e-7?'≈ ':'')+(m?m+' min':sec?'':'0 s')+(sec?(m?' ':'')+sec+' s':'');
}
function papEnduranceSyntheseValeur(k,v){
  if(v==null)return 'non renseigné';
  if(['intensite','intensiteBloc','intensiteRecup'].includes(k))return PAP_ENDURANCE_INTENSITES[v]||'non renseignée';
  if(['effort','recuperation','reposSeries','reposTours','continu','transition'].includes(k))return papSyntheseTemps(v);
  if(['duree','echauffement','rac'].includes(k))return v===0?'0 min':papSyntheseTemps(v*60);
  return String(v);
}
function papEnduranceSyntheseBilan(rows,final=false){
  if(!rows.length)return null;
  const cs=rows.map(r=>final?r.final:r.calcul),
    n=cs.every(c=>c?.frequence!=null&&c.fois!=null)?cs.reduce((a,c)=>a+c.frequence*c.fois,0):null,
    temps=cs.every(c=>c?.hebdo!=null)?cs.reduce((a,c)=>a+c.hebdo,0):null,
    effort=cs.every(c=>c?.hebdo!=null&&c.source==='blocs')?cs.reduce((a,c)=>a+c.parts.effort*c.fois*c.frequence,0):null;
  return {n,temps,effort};
}
function papEnduranceSyntheseBilanTexte(b){return b?(b.n==null?'Fréquence à préciser':b.n+' séance'+(b.n===1?'':'s'))+' · '+papSyntheseTempsHebdo(b.temps):'';}
function papEnduranceSyntheseNom(r){return 'Séance '+r.numero+(r.seance.nom?.trim()?' — '+r.seance.nom.trim():'');}
function papEnduranceSyntheseObjectif(s){return s.objectifLibre?s.objectif:({sante:'Santé générale / entretien',endurance:'Amélioration de l’endurance',quotidien:'Tolérance des activités quotidiennes',specifique:'Préparation à une activité spécifique',autre:s.objectifAutre||''}[s.objectif]??s.objectif);}
// Restituer les doses locales uniquement dans leur contexte applicable.
function papEnduranceSyntheseDose(r,progressif=false,{detail=true}={}){
  const s=r.seance,c=r.calcul,parts=[],used=new Set();
  const cle=(parametre,extra={})=>papEnduranceProgressionCle({seanceId:s.id,parametre,...extra});
  const find=(k,extra)=>progressif?r.cibles.find(x=>papEnduranceProgressionCle(x.reference)===cle(k,extra)):null;
  function v(k,base,extra={},unite='',libelle=''){
    const cible=find(k,extra),p=[];
    if(!cible&&base==null)return [];
    if(libelle)p.push(papSyntheseFragment(libelle));
    if(cible){used.add(papEnduranceProgressionCle(cible.reference));
      p.push(papSyntheseFragment(papEnduranceSyntheseValeur(k,cible.depart)+' → '),papSyntheseFragment(papEnduranceSyntheseValeur(k,cible.cible),'cible'));
      if(unite)p.push(papSyntheseFragment(unite));
      const date=cible.qualitatif?'S'+cible.debut:cible.debut>2?'début S'+cible.debut:'';
      const fin=cible.fin!==cible.semaines&&!cible.qualitatif?'fin S'+cible.fin:'';
      if(date||fin)p.push(papSyntheseFragment(' ('+[date,fin].filter(Boolean).join(', ')+')'));
      if(cible.calendrierRetenu&&cible.finale==null)p.push(papSyntheseFragment(' (non applicable à l’échéance)'));
      if(cible.finale!=null&&cible.finale!==cible.cible)p.push(papSyntheseFragment(' ; valeur finale retenue : '),papSyntheseFragment(papEnduranceSyntheseValeur(k,cible.finale)+unite,'cible'));
    }else p.push(papSyntheseFragment(papEnduranceSyntheseValeur(k,base)+unite));
    return p;
  }
  const t=(k,base,extra={},label='')=>v(k,base,extra,'',label);
  const f=v('frequence',c.frequence,{},c.distribution?' jours/semaine':' séances/sem.');
  const d=c.complete?c.total:null,detailed=papEnduranceDetailPresent(s);
  const doses=[f];
  if(detailed){
    const end=progressif?r.final?.total:null;
    doses.push([papSyntheseFragment(papSyntheseTemps(d)),...(end!=null&&end!==d?[papSyntheseFragment(' → '),papSyntheseFragment(papSyntheseTemps(end),'cible')]:[]),papSyntheseFragment(c.distribution?'/jour':'/séance')]);
  }else if(d!=null||find('duree',{}))doses.push(v('duree',d==null?null:d/60,{},c.distribution?'/jour':'/séance'));
  else doses.push('Durée à préciser');
  if(c.distribution){const freq=doses.shift();doses.unshift(papSyntheseJoindre([freq,v('foisJour',c.fois,{},' fois/jour')],', '));}
  parts.push(papSyntheseJoindre(doses));
  parts.push(t('intensite',PAP_ENDURANCE_INTENSITES[s.intensite]?s.intensite:null,{},detailed?'Intensité max. : ':'Intensité '));
  const objective=papEnduranceSyntheseObjectif(s);if(objective)parts.push('Objectif : '+objective);
  if(s.jours?.length)parts.push('Jours indicatifs : '+PAP_ENDURANCE_JOURS.filter(j=>s.jours.includes(j)).map(j=>({lun:'lundi',mar:'mardi',mer:'mercredi',jeu:'jeudi',ven:'vendredi',sam:'samedi',dim:'dimanche'}[j])).join(', '));
  for(const [k,l] of [['echauffement','Échauffement : '],['rac','Retour au calme : ']])parts.push(t(k,papEnduranceEntier(s[k],300,true),{},l));
  if(c.distribution&&(s.echauffement||s.rac||find('echauffement',{})||find('rac',{})))parts.push('Préparation par période');
  const bs=papEnduranceBlocsActifs(s);
  if(detail&&detailed)for(const [i,b] of bs.entries()){
    if(i){const rel=papEnduranceTransitionsActives(s)[i-1];parts.push(t('transition',papEnduranceTempsPaire(rel.temps,true),{avant:rel.avant,apres:rel.apres},'Transition '+i+' → '+(i+1)+' : '));}
    const x={blocId:b.id},type=b.format==='fractionne'?(papEnduranceOrganisationEffective(b)==='circuit'?'Circuit':papEnduranceOrganisationEffective(b)==='successifs'?'Successif':'Organisation à préciser'):b.format===''?'Type de bloc à préciser':'Continu';
    const name=papEnduranceTypeBloc(b),labels=[bs.length>1?'Bloc '+(i+1):'',bs.length>1?name:'',type].filter(Boolean);
    const block=[];
    if(b.format==='fractionne'){
      if(b.organisation==='circuit')block.push(v('tours',papEnduranceEntier(b.tours,99),x,' tours'));
      block.push(v('series',papEnduranceEntier(b.series,99),x,b.organisation==='circuit'?' séries/tour':' séries'),v('repetitions',papEnduranceEntier(b.repetitions,999),x,' répétitions/série'));
      block.push(t('effort',papEnduranceTempsPaire(b.effort),x,'Effort : '));
      const repos=papEnduranceReposSaisissables(b);
      if(repos.efforts){block.push(t('recuperation',papEnduranceTempsPaire(b.recuperation,true),x,'Récup. : '));if(b.precisionRecup)block.push('Type de récupération : '+b.precisionRecup);block.push(t('intensiteRecup',PAP_ENDURANCE_INTENSITES[b.intensiteRecup]?b.intensiteRecup:null,x,'Intensité récup. : '));}
      if(repos.series)block.push(t('reposSeries',papEnduranceTempsPaire(b.reposSeries,true),x,'Repos entre séries : '));
      if(repos.tours)block.push(t('reposTours',papEnduranceTempsPaire(b.reposTours,true),x,'Repos entre tours : '));
      if(b.terminale)block.push('Récupération après le dernier effort de chaque série incluse');
      else if(repos.efforts)block.push('Sans récupération après le dernier effort de chaque série');
    }else if(b.format!=='')block.push(t('continu',papEnduranceTempsPaire(b.continu),x,'Durée : '));
    block.push(t('intensiteBloc',PAP_ENDURANCE_INTENSITES[b.intensiteBloc]?b.intensiteBloc:null,x,'Intensité effort : '));
    const dose=papSyntheseJoindre(block);parts.push([papSyntheseFragment(labels.join(' — ')+(dose.length?' : ':''),'titre'),...dose]);
  }
  // En documents synthétiques, les paramètres évolutifs de blocs restent
  // lisibles même si le dosage constant détaillé n'est pas demandé.
  const noms={frequence:'Fréquence',duree:'Durée',intensite:'Intensité',echauffement:'Échauffement',rac:'Retour au calme',foisJour:'Fois/jour',tours:'Tours',series:'Séries',repetitions:'Répét.',effort:'Effort/rép.',intensiteBloc:'Intensité effort',recuperation:'Récup.',intensiteRecup:'Intensité récup.',reposSeries:'Repos entre séries',reposTours:'Repos entre tours',continu:'Durée du bloc',transition:'Transition'};
  const labelRef=ref=>{const i=bs.findIndex(b=>b.id===ref.blocId);return (ref.blocId&&bs.length>1?'Bloc '+(i+1)+' — ':ref.avant?'Transition '+(bs.findIndex(b=>b.id===ref.avant)+1)+' → '+(bs.findIndex(b=>b.id===ref.apres)+1)+' — ':'')+(noms[ref.parametre]||ref.parametre);};
  if(progressif){
    for(const x of r.cibles)if(!used.has(papEnduranceProgressionCle(x.reference))){const {seanceId,parametre,...extra}=x.reference;parts.push(v(parametre,x.depart,extra,'',labelRef(x.reference)+' : '));}
    for(const x of r.retouches)parts.push('S'+x.semaine+' · '+labelRef(x.reference)+' : '+papEnduranceSyntheseValeur(x.reference.parametre,x.valeur)+' (retouche retenue)');
  }
  if(detail&&detailed&&c.complete&&c.source==='blocs'&&c.parts.effort>0){const a=c.parts.effort*(c.fois??1),f=r.final?.source==='blocs'?r.final.parts.effort*(r.final.fois??1):null;parts.push('Effort principal : '+papSyntheseTemps(a)+(progressif&&f!=null&&f!==a?' → '+papSyntheseTemps(f):'')+(c.distribution?'/jour':'/séance'));}
  if(s.notes?.trim())parts.push('Adaptations : '+s.notes.trim());
  if(c.hebdo===null)parts.push('Volume hebdomadaire à préciser');
  if(progressif&&r.cibles.length&&r.final?.hebdo==null)parts.push('Volume cible non déterminable');
  if(progressif&&(r.maintien||r.exclue))parts.push(r.maintien?'Maintien sans progression retenu':'Maintien des valeurs initiales (non incluse dans la progression)');
  return papSyntheseJoindre(parts,'. ');
}
function papEnduranceSyntheseLignes(p,{progressif=false,detail=true,document=false,alertes=!document}={}){
  const f=papSyntheseFragment,rows=p.seances,progress=progressif&&p.progression;
  const horizon=progress&&p.horizon?' sur '+(p.horizon.approximatif?p.horizon.valeur+' mois'+(p.statut==='etapes'?' (≈ '+p.horizon.semaines+' semaines)':''):p.horizon.semaines+' semaines'):'';
  const titre=document?'Activité d’endurance'+(progress?' — progression'+horizon:''):progress?'Endurance — synthèse progressive'+horizon:detail?'Endurance — synthèse initiale':'Endurance — synthèse de consultation';
  const a=papEnduranceSyntheseBilan(rows),b=progress?papEnduranceSyntheseBilan(rows,true):null;
  const bilan=a?('Bilan hebdomadaire : '+papEnduranceSyntheseBilanTexte(a)+(progress&&b?' → '+papEnduranceSyntheseBilanTexte(b):''))+'.'+(detail&&a.effort!==null?' Effort principal : '+papSyntheseTempsHebdo(a.effort)+(progress&&b?.effort!=null&&b.effort!==a.effort?' → '+papSyntheseTempsHebdo(b.effort):'')+'/sem.':''):'';
  const pas=p.pas&&(p.pas.depart!==null||progress)?[f(p.pas.depart===null?'Objectif visé (départ non renseigné) : ':'Objectif : '+p.pas.depart),...(progress&&p.pas.cible!==null?[...(p.pas.depart!==null?[f(' → ')]:[]),f(String(p.pas.cible),'cible')]:[]),f(' pas/jour.'),...(progress&&p.pas.debut>2?[f(' Début S'+p.pas.debut+'.')]:[]),...(progress&&p.pas.fin!=null&&p.horizon&&p.pas.fin!==p.horizon.semaines?[f(' Échéance S'+p.pas.fin+'.')]:[]),...(progress&&p.pas.final!=null&&p.pas.final!==(p.pas.cible??p.pas.depart)?[f(' Valeur finale retenue : '+p.pas.final+' pas/jour.')]:[]),...(progress?p.pas.retouches.map(t=>f(' S'+t.semaine+' : '+t.valeur+' pas/jour (retouche retenue).')):[])]:[];
  const lignes=[],initialSimple=!progress&&!detail&&rows.length===1&&!papEnduranceDetailPresent(rows[0].seance);
  if(initialSimple){const r=rows[0],name=papEnduranceBlocsActifs(r.seance).map(papEnduranceTypeBloc).filter(Boolean).join(' ; ');lignes.push([f(titre+' : ','titre'),...(name?[f(name+' · ')]:[]),...papEnduranceSyntheseDose(r,false,{detail:false}),f('. '),...(a?.temps!=null?[f('Volume hebdomadaire : '+papSyntheseTempsHebdo(a.temps)+'. ','titre')]:[]),...(p.adaptations?[f('Adaptations : '+p.adaptations+'. ')]:[]),...pas]);}
  else{
    const head=[f(titre+'. ','titre'),...(bilan?[f(bilan+' ','titre')]:[]),...pas.map(x=>({...x,style:x.style||'titre'})),...(p.adaptations?[f((pas.length?' ':'')+'Adaptations : '+p.adaptations+'. ')]:[])];
    const status=progress?(p.statut==='etapes'?'Calendrier validé.':(rows.some(r=>r.cibles.length)||p.pas?.cible!=null?'Objectifs retenus':'Maintien retenu')+(document?' — sans calendrier validé.':'.')):'';
    if(status)head.push(f(' '+status));
    lignes.push(head);
    for(const r of rows){const s=r.seance,bs=papEnduranceBlocsActifs(s),name=bs.length===1?papEnduranceTypeBloc(bs[0]):'',mode=papEnduranceModeEffort(s),label=[papEnduranceSyntheseNom(r),name,mode==='continu'?'Continu':mode==='fractionne'?'Fractionné':''].filter(Boolean).join(' — ');
      const local=progress&&r.cibles.length&&r.semaines?' ('+(r.horizonLocal?.unite==='mois'?r.horizonLocal.valeur+' mois':r.semaines+' semaines')+(p.horizon&&r.semaines<p.horizon.semaines?', maintien ensuite':'')+')':'';
      const vol=r.calcul.hebdo!=null&&(progress||r.calcul.distribution)?' Volume hebdomadaire : '+papSyntheseTempsHebdo(r.calcul.hebdo)+(progress&&r.final?.hebdo!=null&&r.final.hebdo!==r.calcul.hebdo?' → '+papSyntheseTempsHebdo(r.final.hebdo):'')+'/sem.':'';
      const line=[f(label+local+' : ','titre'),...papEnduranceSyntheseDose(r,progress,{detail:detail||document&&papEnduranceDetailPresent(s)}),f('.'+vol)];
      if(rows.length===1)head.push(f(' '),...line);else lignes.push(line);
    }
  }
  if(!rows.length&&!p.pas)lignes.push([f('Aucune prescription d’endurance à ce stade.')]);
  if(alertes)for(const t of p.alertes)lignes.push([f(t,'alerte')]);
  return lignes;
}
function papEnduranceSyntheseEtapes(p){
  const f=papSyntheseFragment;if(p.statut!=='etapes')return [];
  const titre=[f('Endurance — étapes retenues ('+p.etapes.length+' semaines).','titre'),...(p.adaptations?[f(' Adaptations : '+p.adaptations+'.')]:[])];
  return [titre,...p.etapes.flatMap(w=>{
    const head=[f('S'+w.semaine+' — ','titre'),f((w.hebdo!=null?'Volume hebdomadaire : '+papSyntheseTempsHebdo(w.hebdo)+'. ':'')+(w.pas!=null?'Objectif : '+w.pas+' pas/jour.':''))];
    return [head,...w.seances.map(x=>{const r=p.seances.find(y=>y.id===x.id),bs=papEnduranceBlocsActifs(x.seance);return [f([papEnduranceSyntheseNom(r),bs.length===1?papEnduranceTypeBloc(bs[0]):''].filter(Boolean).join(' — ')+' : ','titre'),...papEnduranceSyntheseDose({...r,seance:x.seance,calcul:x.calcul},false),f('.')];})];
  })];
}
// Adaptateur transitoire : anciennes activités sans canonique restent lues
// par les renderers historiques. Le canonique Endurance n'est jamais réécrit.
function papEnduranceSyntheseDocument(model){
  if(typeof papEnduranceProjeterSynthese!=='function'||!model?.endurance||!model.activites?.some(a=>a.categorie==='endurance'))return null;
  const p=papEnduranceProjeterSynthese(model.endurance);
  if(!p.seances.length&&!p.pas)return null;
  return papEnduranceSyntheseLignes(p,{progressif:true,detail:false,document:true});
}

function papEnduranceSignatureSortie(e){
  const p=papEnduranceProjeterSynthese(e);
  return papSyntheseTexte(papEnduranceSyntheseLignes(p,{progressif:true,detail:false,document:true}));
}
