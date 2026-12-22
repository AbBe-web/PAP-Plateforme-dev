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

function generatePrescriptionCRC(model,{structure=false}={}) {

  if (!validatePrescriptionModel(model)) {
    return "";
  }

  const sedentariteItems = getSedentaritePrescriptionItems(model);
  if (model.activites.length === 0 && sedentariteItems.length === 0) {
    return "";
  }

  const activitesTextes = [];
  const rubriques = new Map();
  const ajouter=(categorie,texte)=>{activitesTextes.push(texte);if(!rubriques.has(categorie))rubriques.set(categorie,[]);rubriques.get(categorie).push(texte);};

  const endurance=papEnduranceSyntheseDocument(model);let enduranceEcrit=false;
  const musculo=new Map(),musculoEcrit=new Set();
  model.activites.forEach((activite) => {
    if(activite.categorie==='endurance'&&endurance){if(!enduranceEcrit){ajouter(activite.categorie,papSyntheseTexte(endurance).replace(/\n/g,' ').trim().replace(/\.$/,''));enduranceEcrit=true;}return;}
    if(['renforcement','souplesse','equilibre'].includes(activite.categorie)){
      const cat=activite.categorie;if(!musculo.has(cat))musculo.set(cat,papMusculoSyntheseDocument(model,cat,{ordonnance:false}));
      const doc=musculo.get(cat);if(doc){if(!musculoEcrit.has(cat)){ajouter(activite.categorie,papSyntheseTexte(doc).trim().replace(/\.$/,''));musculoEcrit.add(cat);}return;}
    }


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
      ajouter(activite.categorie,texte.trim());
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

if(structure)liste="\n"+Array.from(rubriques.values(),items=>"• "+items.map(t=>t.charAt(0).toUpperCase()+t.slice(1)).join(" ; ")).join("\n");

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

  const endurance=papEnduranceSyntheseDocument(model,{ordonnance:true,bloc:true});let enduranceEcrit=false;
  const musculo=new Map(),musculoEcrit=new Set();
  model.activites.forEach((activite) => {
    if(activite.categorie==='endurance'&&endurance){if(!enduranceEcrit){html+=papOrdonnanceComposanteHTML(endurance);enduranceEcrit=true;}return;}
    if(['renforcement','souplesse','equilibre'].includes(activite.categorie)){
      const cat=activite.categorie;if(!musculo.has(cat))musculo.set(cat,papMusculoSyntheseDocument(model,cat,{ordonnance:true,bloc:true}));
      const doc=musculo.get(cat);if(doc){if(!musculoEcrit.has(cat)){html+=papOrdonnanceComposanteHTML(doc);musculoEcrit.add(cat);}return;}
    }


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

  const endurance=papEnduranceSyntheseDocument(model,{ordonnance:true});let enduranceEcrit=false;
  const musculo=new Map(),musculoEcrit=new Set();
  model.activites.forEach((activite) => {
    if(activite.categorie==='endurance'&&endurance){if(!enduranceEcrit){lines.push(papSyntheseTexte(endurance),'');enduranceEcrit=true;}return;}
    if(['renforcement','souplesse','equilibre'].includes(activite.categorie)){
      const cat=activite.categorie;if(!musculo.has(cat))musculo.set(cat,papMusculoSyntheseDocument(model,cat,{ordonnance:true}));
      const doc=musculo.get(cat);if(doc){if(!musculoEcrit.has(cat)){lines.push(papSyntheseTexte(doc),'');musculoEcrit.add(cat);}return;}
    }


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

  const endurance=papEnduranceSyntheseDocument(model,{ordonnance:true});let enduranceEcrit=false;
  const musculo=new Map(),musculoEcrit=new Set();
  model.activites.forEach((activite) => {
    if(activite.categorie==='endurance'&&endurance){if(!enduranceEcrit){lines.push(papSyntheseTexte(endurance),'');enduranceEcrit=true;}return;}
    if(['renforcement','souplesse','equilibre'].includes(activite.categorie)){
      const cat=activite.categorie;if(!musculo.has(cat))musculo.set(cat,papMusculoSyntheseDocument(model,cat,{ordonnance:true}));
      const doc=musculo.get(cat);if(doc){if(!musculoEcrit.has(cat)){lines.push(papSyntheseTexte(doc),'');musculoEcrit.add(cat);}return;}
    }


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
// Présentation de l'ordonnance seulement ; mêmes données que les sorties texte.
function papOrdonnanceComposanteHTML(lignes){
  const [titre,...corps]=lignes;
  return '<div class="pap-ordonnance-composante" data-pap-document-version="p17-rsmeq-r4" style="margin-bottom:12px;">'+
    papSyntheseHTML([[{texte:'• ',style:'titre'},...titre]])+
    (corps.some(l=>l.some(f=>f.texte.trim()))?'<div style="margin-left:18px;margin-top:4px;line-height:1.45;">'+papSyntheseHTML(corps)+'</div>':'')+'</div>';
}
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
// Prescription 17 — formatage documentaire, indépendant des synthèses de consultation.
// Les durées de séance et les volumes sont arrondis seulement à la restitution.
// Ne jamais réduire une dose élémentaire à zéro minute.
function papPrescriptionTempsDocument(secondes){
  if(secondes==null||!Number.isFinite(secondes)||secondes<0)return '';
  const min=Math.round(secondes/60);
  if(min===0&&secondes>0)return 'moins de 1 min';
  const h=Math.floor(min/60),m=min%60;
  return h?h+' h'+(m?' '+String(m).padStart(2,'0'):''):m+' min';
}
function papEnduranceDocumentMinuscule(s){return s?s.charAt(0).toLocaleLowerCase('fr')+s.slice(1):'';}
function papEnduranceDocumentIntensite(v){return Object.hasOwn(PAP_ENDURANCE_INTENSITES,v)?PAP_ENDURANCE_INTENSITES[v]:'';}
function papEnduranceDocumentNom(s){
  const bs=papEnduranceBlocsActifs(s);
  return bs.map(papEnduranceTypeBloc).filter(Boolean).map(papEnduranceDocumentMinuscule).join(' puis ');
}
function papEnduranceDocumentDose(r,{ordonnance=false,intensiteCommune=false}={}){
  const s=r.seance,c=r.calcul,bs=papEnduranceBlocsActifs(s),detail=papEnduranceDetailPresent(s);
  const nom=papEnduranceDocumentNom(s),d=c.complete?papPrescriptionTempsDocument(c.total):'';
  const n=c.frequence,fractionne=s.modeEffort==='fractionne'||bs.some(b=>b.format==='fractionne');
  const nomMode=fractionne?(bs.length===1&&bs[0].format==='fractionne'?' en fractionné':' avec fractionné'):''; 
  const intensite=papEnduranceDocumentIntensite(s.intensite);
  const activite=nom?(nom+nomMode):fractionne?'d’endurance fractionnée':'d’endurance';
  const activiteTexte=nom?'de '+activite:activite;
  let texte;
  if(c.distribution){
    // periode est une moyenne calculée en mode simple, pas une prescription de périodes égales.
    texte=[d?d+'/jour':'',activiteTexte,c.fois!=null&&c.fois>1?(d?'réparties en ':'')+c.fois+' périodes'+(d?'':'/jour'):'',n!=null?n+' jour'+(n===1?'':'s')+'/semaine':''].filter(Boolean).join(' ');
    if(detail&&c.periode!=null&&c.fois>1)texte+=' ('+c.fois+' × '+papSyntheseTemps(c.periode)+')';
  }else{
    texte=[n!=null?n+' séance'+(n===1?'':'s'):'',d?'de '+d:'',activiteTexte,'par semaine'].filter(Boolean).join(' ');
  }
  if(intensite&&!intensiteCommune)texte+=' ('+(detail?'intensité maximale ':'intensité ')+intensite+')';
  const precisions=[];
  const objectif=papEnduranceSyntheseObjectif(s);if(objectif)precisions.push('Objectif : '+objectif);
  if(ordonnance&&s.jours?.length){const noms={lun:'lundi',mar:'mardi',mer:'mercredi',jeu:'jeudi',ven:'vendredi',sam:'samedi',dim:'dimanche'};precisions.push('Jours indicatifs : '+PAP_ENDURANCE_JOURS.filter(j=>s.jours.includes(j)).map(j=>noms[j]).join(', '));}
  for(const [k,l] of [['echauffement','Échauffement'],['rac','Retour au calme']]){
    const v=papEnduranceEntier(s[k],300,true);if(v!==null)precisions.push(l+' : '+v+' min'+(c.distribution?' par période':''));
  }
  if(detail)for(const [i,b] of bs.entries()){
    if(i){const rel=papEnduranceTransitionsActives(s)[i-1],v=papEnduranceTempsPaire(rel?.temps,true);if(v!==null)precisions.push('Transition entre blocs '+i+' et '+(i+1)+' : '+papSyntheseTemps(v));}
    const parties=[],name=papEnduranceTypeBloc(b);
    const temps=(v,l)=>{if(v!==null)parties.push(l+' : '+papSyntheseTemps(v));};
    if(b.format==='fractionne'){
      const circuit=papEnduranceOrganisationEffective(b)==='circuit',t=papEnduranceEntier(b.tours,99),ser=papEnduranceEntier(b.series,99),rep=papEnduranceEntier(b.repetitions,999),effort=papEnduranceTempsPaire(b.effort);
      if(circuit&&t!==null)parties.push('Circuit de '+t+' tour'+(t===1?'':'s'));
      if(ser!==null)parties.push(ser+' série'+(ser===1?'':'s')+(circuit?' par tour':'')+(rep!==null?' de '+rep+' effort'+(rep===1?'':'s')+(effort!==null?' de '+papSyntheseTemps(effort):''):''));
      else if(rep!==null)parties.push(rep+' effort'+(rep===1?'':'s')+(effort!==null?' de '+papSyntheseTemps(effort):'')+' par série');
      if(rep===null&&effort!==null)parties.push('Durée d’effort : '+papSyntheseTemps(effort));
      const repos=papEnduranceReposSaisissables(b);
      if(repos.efforts){temps(papEnduranceTempsPaire(b.recuperation,true),'Récupération entre les efforts');if(b.precisionRecup?.trim())parties.push('Récupération : '+b.precisionRecup.trim());const ir=papEnduranceDocumentIntensite(b.intensiteRecup);if(ir)parties.push('Intensité de récupération : '+ir);}
      if(repos.series)temps(papEnduranceTempsPaire(b.reposSeries,true),'Repos entre les séries');
      if(repos.tours)temps(papEnduranceTempsPaire(b.reposTours,true),'Repos entre les tours');
      if(b.terminale)parties.push('Récupération après le dernier effort de chaque série incluse');
      else if(repos.efforts&&ordonnance)parties.push('Pas de récupération après le dernier effort de chaque série');
    }else if(b.format!=='')temps(papEnduranceTempsPaire(b.continu),'Effort continu');
    const ib=papEnduranceDocumentIntensite(b.intensiteBloc);if(ib)parties.push('Intensité de l’effort : '+ib);
    if(parties.length)precisions.push((bs.length>1?'Bloc '+(i+1)+(name?' ('+name+')':'')+' : ':'')+parties.map(papEnduranceDocumentMinuscule).join(', '));
  }
  if(s.notes?.trim())precisions.push('Adaptations : '+s.notes.trim());
  return {texte,precisions};
}
function papEnduranceDocumentLabel(r,ref){
  const labels={frequence:r.calcul.distribution?'Jours/semaine':'séances/semaine',duree:'durée '+(r.calcul.distribution?'quotidienne':'de séance'),intensite:'intensité',echauffement:'échauffement',rac:'retour au calme',foisJour:'périodes/jour',tours:'tours',series:'séries',repetitions:'efforts/série',effort:'durée d’effort',intensiteBloc:'intensité de l’effort',recuperation:'récupération entre efforts',intensiteRecup:'intensité de récupération',reposSeries:'repos entre séries',reposTours:'repos entre tours',continu:'durée du bloc',transition:'transition'};
  const bs=papEnduranceBlocsActifs(r.seance),i=bs.findIndex(b=>b.id===ref.blocId);
  return (ref.blocId&&bs.length>1?'bloc '+(i+1)+' — ':ref.avant?'transition '+(bs.findIndex(b=>b.id===ref.avant)+1)+' → '+(bs.findIndex(b=>b.id===ref.apres)+1)+' — ':'')+(labels[ref.parametre]||ref.parametre);
}
function papEnduranceDocumentValeur(k,v){
  if(v==null)return 'non renseigné';
  return k==='duree'?papPrescriptionTempsDocument(v*60):papEnduranceSyntheseValeur(k,v);
}
function papEnduranceDocumentRepere(p,r){
  const nom=papEnduranceDocumentNom(r.seance);
  return nom&&p.seances.filter(x=>papEnduranceDocumentNom(x.seance)===nom).length===1?nom:'Séance '+r.numero+(nom?' ('+nom+')':'');
}
// Paliers du calendrier réellement retenu, par paramètre et dans l’ordre des semaines.
// Aucune extrapolation : y compris S1 et les éventuels plateaux, seules les valeurs
// présentes dans les instantanés du projecteur sont restituées.
function papEnduranceDocumentPaliers(p,lire,format){
  return p.etapes.map(w=>{const v=lire(w);return v==null?'':'S'+w.semaine+' : '+format(v);}).filter(Boolean).join(', ');
}
function papEnduranceDocumentPaliersRef(p,r,ref){
  return papEnduranceDocumentPaliers(p,w=>{
    const x=w.seances.find(x=>x.id===r.id);
    return x?papEnduranceProgressionSource({exclu:false,seances:[x.seance]},ref).valeur:null;
  },v=>papEnduranceDocumentValeur(ref.parametre,v));
}
function papEnduranceDocumentSujet(rep){
  const articles={vélo:'le vélo',marche:'la marche',natation:'la natation',course:'la course',rameur:'le rameur',cyclisme:'le cyclisme'};
  return Object.hasOwn(articles,rep)?articles[rep]:rep.startsWith('Séance ')?'la '+papEnduranceDocumentMinuscule(rep):'l’activité '+rep;
}
function papEnduranceDocumentProgression(p,{ordonnance=false,paliersDetailles=false}={}){
  if(!p.progression)return [];
  const h=p.horizon,lines=[],groupes=[],maintiens=[];
  const horizon=h?' sur '+(h.approximatif?h.valeur+' mois':h.semaines+' semaines'):'';
  const objectif=p.seances.some(r=>r.cibles.length)||p.pas?.cible!=null;
  const statut=p.statut==='etapes'?'Progression validée':objectif?'Objectifs retenus — sans calendrier validé':'Maintien retenu';
  const bilan=papEnduranceSyntheseBilan(p.seances,true);
  const annonce=statut+horizon+(bilan?.temps!=null&&p.seances.some(r=>r.cibles.length)?' (volume hebdomadaire '+(p.statut==='etapes'?'final retenu':'visé')+' : '+papPrescriptionTempsDocument(bilan.temps)+')':'');
  for(const r of p.seances){
    const repere=papEnduranceDocumentRepere(p,r),parts=[];
    for(const c of r.cibles){
      const k=c.reference.parametre,v=x=>papEnduranceDocumentValeur(k,x);
      const date=c.qualitatif?'S'+c.debut:[c.debut>2?'début S'+c.debut:'',c.fin!==c.semaines?'fin S'+c.fin:''].filter(Boolean).join(', ');
      let t=papEnduranceDocumentMinuscule(papEnduranceDocumentLabel(r,c.reference))+' : '+v(c.depart)+' → '+v(c.cible)+(date?' ('+date+')':'');
      if(c.calendrierRetenu&&c.finale==null)t+=' (non applicable à l’échéance)';
      else if(c.finale!=null&&c.finale!==c.cible)t+=' ; valeur finale retenue : '+v(c.finale);
      if(paliersDetailles&&c.calendrierRetenu){
        const paliers=papEnduranceDocumentPaliersRef(p,r,c.reference);
        if(paliers)t+=' ('+paliers+')';
      }
      parts.push(t);
    }
    const refs=new Set(r.cibles.map(c=>papEnduranceProgressionCle(c.reference)));
    const retouchesHorsCibles=new Map();
    for(const x of r.retouches){
      const cle=papEnduranceProgressionCle(x.reference);
      parts.push('S'+x.semaine+' : '+papEnduranceDocumentMinuscule(papEnduranceDocumentLabel(r,x.reference))+' '+papEnduranceDocumentValeur(x.reference.parametre,x.valeur)+' (retouche retenue)');
      if(!refs.has(cle))retouchesHorsCibles.set(cle,x.reference);
    }
    if(ordonnance){
      for(const ref of paliersDetailles?retouchesHorsCibles.values():[]){
        const paliers=papEnduranceDocumentPaliersRef(p,r,ref);
        if(paliers)parts.push(papEnduranceDocumentMinuscule(papEnduranceDocumentLabel(r,ref))+' ('+paliers+')');
      }
      // Si un autre paramètre fait évoluer la durée globale, garder sa restitution
      // dérivée existante, mais sous la forme d’une seule série de paliers.
      if(!r.cibles.some(c=>c.reference.parametre==='duree')&&p.etapes.length){
        const lire=w=>{const x=w.seances.find(x=>x.id===r.id);return x?.calcul.complete?x.calcul.total:null;};
        const valeurs=p.etapes.map(lire).filter(v=>v!=null);
        if(new Set(valeurs).size>1){
          const paliers=papEnduranceDocumentPaliers(p,lire,papPrescriptionTempsDocument);
          parts.push('durée '+(r.calcul.distribution?'quotidienne':'de séance')+(paliersDetailles?' ('+paliers+')':valeurs.length===p.etapes.length?' : '+papPrescriptionTempsDocument(valeurs[0])+' → '+papPrescriptionTempsDocument(valeurs.at(-1)):' : évolution de durée partiellement renseignée'));
        }
      }
    }
    if(parts.length)groupes.push((p.seances.length>1?'pour '+papEnduranceDocumentSujet(repere)+' : ':'')+parts.join(' ; ')+(r.cibles.length&&r.semaines&&h&&r.semaines<h.semaines?' (échéance à '+r.semaines+' semaines, maintien ensuite)':''));
    if(r.maintien||r.exclue){
      const sujet=repere.startsWith('Séance ')?'la '+papEnduranceDocumentMinuscule(repere):'les séances de '+repere;
      maintiens.push((r.maintien?'Pas de progression prévue pour ':'Prescription initiale maintenue hors progression pour ')+sujet+'.');
    }
  }
  if(groupes.length)lines.push(annonce+(p.seances.length>1?' ': ' : ')+groupes.join(' ; ')+'.');
  else if(objectif||maintiens.length)lines.push(annonce+'.');
  if(p.pas&&p.pas.cible!==null){
    const x=p.pas;
    let texte='Objectif de pas/jour : '+(x.depart==null?'départ non renseigné → ':x.depart+' → ')+x.cible+(x.debut>2?' (début S'+x.debut+')':'')+(h&&x.fin!=null&&x.fin!==h.semaines?' (échéance S'+x.fin+')':'')+(x.final!=null&&x.final!==x.cible?' ; valeur finale retenue : '+x.final:'');
    if(paliersDetailles&&p.etapes.length){const paliers=papEnduranceDocumentPaliers(p,w=>w.pas,v=>v+' pas/jour');if(paliers)texte+=' ('+paliers+')';}
    lines.push(texte+'.');
    for(const t of x.retouches)lines.push('S'+t.semaine+' : '+t.valeur+' pas/jour (retouche retenue).');
  }
  return [...lines,...maintiens];
}
// Cas rédactionnel simple : une séance type, seul objectif de durée, aucune
// retouche ni fenêtre particulière. Les cas complexes gardent leurs paramètres.
function papEnduranceDocumentProgressionSimple(p,dose,{ordonnance=false,bloc=false}={}){
  if(!p.progression||p.seances.length!==1||p.pas?.cible!=null||!p.horizon)return null;
  const r=p.seances[0],c=r.cibles[0],h=p.horizon;
  if(r.cibles.length!==1||c.reference.parametre!=='duree'||r.calcul.distribution||papEnduranceDetailPresent(r.seance)||r.retouches.length||r.maintien||r.exclue||c.depart==null||r.calcul.hebdo==null||r.final?.hebdo==null||c.debut>2||c.fin!==h.semaines||r.semaines!==h.semaines||c.calendrierRetenu&&c.finale!==c.cible)return null;
  const n=r.calcul.frequence,precisions=dose.precisions.length?' ('+dose.precisions.map(papEnduranceDocumentMinuscule).join(' ; ')+')':'';
  const horizon=h.approximatif?h.valeur+' mois':h.semaines+' semaines';
  let texte=(bloc?'Initialement ':'initialement ')+dose.texte+precisions+(bloc?'':' ('+papPrescriptionTempsDocument(r.calcul.hebdo)+'/sem.)')+', avec pour objectif d’atteindre '+n+' séance'+(n===1?'':'s')+' de '+papEnduranceDocumentValeur('duree',c.cible)+' ('+papPrescriptionTempsDocument(r.final.hebdo)+'/sem.) en '+horizon;
  if(c.calendrierRetenu){
    if(ordonnance){const paliers=papEnduranceDocumentPaliersRef(p,r,c.reference);if(paliers)texte+=' ('+paliers+')';}
    texte+=' selon le calendrier validé';
  }else texte+=' (sans calendrier validé)';
  return texte+'.';
}
function papEnduranceDocumentLignes(p,{ordonnance=false,bloc=false,paliersDetailles=false}={}){
  const f=papSyntheseFragment,rows=p.seances,bilan=papEnduranceSyntheseBilan(rows);
  const detail=rows.length&&papEnduranceDetailPresent(rows[0].seance);
  const commune=rows.length&&rows.every(r=>papEnduranceDetailPresent(r.seance)===detail&&r.seance.intensite===rows[0].seance.intensite)?papEnduranceDocumentIntensite(rows[0].seance.intensite):'';
  const titre='Endurance'+(commune?" d'intensité "+(detail?'maximale ':'')+commune:'');
  const volume=bilan?.temps!=null?papPrescriptionTempsDocument(bilan.temps)+' par semaine':'';
  const doses=rows.map(r=>papEnduranceDocumentDose(r,{ordonnance,intensiteCommune:!!commune}));
  const phrases=doses.map(d=>d.texte+(d.precisions.length?' ('+d.precisions.map(papEnduranceDocumentMinuscule).join(' ; ')+')':''));
  const joint=phrases.length>1?phrases.slice(0,-1).join(' ; ')+' et '+phrases.at(-1):phrases[0]||'';
  const simple=doses.length===1&&(!ordonnance||paliersDetailles)?papEnduranceDocumentProgressionSimple(p,doses[0],{ordonnance,bloc}):null;
  const head=[f(titre+' : ','titre'),f(simple??(volume+(volume&&joint?', avec ':'')+joint+(joint||volume?'.':'')))];
  if(bloc){head.splice(0,head.length,f(simple??(joint?joint+'.':'')));}
  if(p.pas?.depart!=null)head.push(f((joint||volume?' Objectif complémentaire : ':'objectif de ')+p.pas.depart+' pas/jour.'));
  if(p.adaptations)head.push(f(' Adaptations : '+p.adaptations+'.'));
  const suite=!simple?papEnduranceDocumentProgression(p,{ordonnance,paliersDetailles}):[];
  if(!bloc&&suite.length)head.push(f(' '+suite.join(' ')));
  return bloc?[[f(titre+(volume?' : ':''),'titre'),f(volume)],head,...(suite.length?[[f(suite.join(' '))]]:[])]:[head];
}
// Compatibilité : activités legacy sans canonique continuent à utiliser les renderers historiques.
function papEnduranceSyntheseDocument(model,{ordonnance=false,bloc=false,paliersDetailles=false}={}){
  if(typeof papEnduranceProjeterSynthese!=='function'||!model?.endurance||!model.activites?.some(a=>a.categorie==='endurance'))return null;
  const p=papEnduranceProjeterSynthese(model.endurance);
  if(!p.seances.length&&!p.pas)return null;
  return papEnduranceDocumentLignes(p,{ordonnance,bloc,paliersDetailles});
}
function papEnduranceSignatureSortie(e){
  const p=papEnduranceProjeterSynthese(e);
  return p.seances.length||p.pas?papSyntheseTexte(papEnduranceDocumentLignes(p,{ordonnance:true,paliersDetailles:true})):'';
}

// P17 — restitution documentaire commune, uniquement à partir des séances
// prescriptibles et des retenues canoniques. Aucun calcul de dose concurrent.
function papMusculoNomExercice(e,renfo){
  if(!renfo)return e.name;
  return (typeof PAP_RENFO_V19_EXERCISES!=='undefined'?PAP_RENFO_V19_EXERCISES.find(x=>x.id===e.id)?.name:null)||e.nom||e.id;
}
function papMusculoListe(a){return a.length>1?a.slice(0,-1).join(', ')+' et '+a.at(-1):a[0]||'';}
function papMusculoZones(z){return papMusculoListe([...(z.includes('MS')&&z.includes('MI')?['des membres supérieurs et inférieurs']:z.includes('MS')?['des membres supérieurs']:z.includes('MI')?['des membres inférieurs']:[]),...(z.includes('Tronc')?['du tronc']:[])]).replace('supérieurs et inférieurs et','supérieurs, inférieurs et');}
function papMusculoDocumentLignes(r,cat,{ordonnance=false,bloc=false,paliersDetailles=false}={}){
  const renfo=cat==='renforcement',eq=cat==='equilibre',f=papSyntheseFragment,bas=papEnduranceDocumentMinuscule;
  const valid=renfo?papRenfoSeancePrescriptible:eq?papEquilibreRetenueValide:papSouplesseRetenueValide;
  const rows=r.seances.filter(s=>valid(r,s)).map(s=>{
    const d=renfo?papRenfoDureePourProjection(r,s.id):papSouplesseDureePourProjection(r,s.id);
    const n=Number(renfo?papRenfoValeurSeance(r,s.id,'frequence').valeur:s.frequence.valeur);
    const sec=d.secondes??Number(d.valeur)*60;
    const frequence=Number.isInteger(n)&&n>0?n:null,dureeSecondes=papRenfoTempsValide(sec)?sec:null;
    return {s,frequence,dureeSecondes,volumeSecondes:frequence&&dureeSecondes?frequence*dureeSecondes:null,estimee:!!d.estimee,
      zones:renfo?papRenfoZonesSeance(r,s.id).valeurs:eq?[]:s.zones,
      intensite:renfo?papRenfoIntensiteSeance(r,s.id).valeur:'',detail:!renfo||papRenfoSeanceRetenueValide(r,s)};
  });
  if(!rows.length)return null;
  const zoneLabel=z=>!renfo&&z.includes('MS')&&z.includes('MI')&&z.includes('Tronc')?'de l’ensemble du corps':papMusculoZones(z);
  const commune=rows.every(x=>zoneLabel(x.zones)===zoneLabel(rows[0].zones))?zoneLabel(rows[0].zones):'';
  const intensite=rows.every(x=>x.intensite===rows[0].intensite)?rows[0].intensite:'';
  const titre=(renfo?'Renforcement musculaire':eq?'Équilibre et coordination':'Souplesse et mobilité')+(commune?' '+commune:'')+(intensite?' (intensité '+bas(intensite)+')':'');
  const temps=(v,e)=> (e?'environ ':'')+papPrescriptionTempsDocument(v);
  const total=papRenfoBilanTotal(rows);
  const volume=total.volumeSecondes!=null?temps(total.volumeSecondes,total.estimee)+' par semaine':'';
  const phrases=rows.map(({s,frequence,dureeSecondes,estimee,zones,intensite:i,detail})=>{
    const parts=[],prec=[];
    if(frequence)parts.push(frequence+' séance'+(frequence===1?'':'s')+(dureeSecondes?' de '+temps(dureeSecondes,estimee):'')+' par semaine');
    else if(dureeSecondes)parts.push('séances de '+temps(dureeSecondes,estimee));
    if(s.type){const t=bas(s.type);parts.push(renfo?({'poids du corps':'au poids du corps','élastiques':'avec élastiques','exercices sur machines':'sur machines','haltères / charges libres':'avec haltères / charges libres'}[t]||t):t);}
    if(!intensite&&i)parts.push('intensité '+bas(i));
    if(detail){
      const o=renfo?s.organisation:s.dosage,es=s.exercices||[],circuit=renfo?papRenfoEstCircuit(o.format):o.Format==='circuit',enchaine=renfo?o.format===PAP_RENFO_CIRCUIT_ENCHAINE:papSMCircuitEnchaine(o),successif=renfo?o.format==='classique':o.Format==='successive';
      const tours=renfo?o.rounds:o.Tours,cycles=renfo?o.cycles:o.Cycles,series=renfo?o.series:o.CircuitSeries;
      if(circuit||successif)parts.push(circuit?(enchaine?'circuit':'circuit (séries par exercice dans chaque tour)')+(tours?' de '+tours+' tour'+(Number(tours)>1?'s':''):''):'exercices successifs'+(Number(cycles)>1?' en '+cycles+' cycles':''));
      if(enchaine&&series)parts.push(series+' série'+(Number(series)>1?'s':'')+' par tour');
      const seriesEx=!enchaine&&es.length&&es.every(e=>e.dosage?.series&&e.dosage.series===es[0].dosage.series)?es[0].dosage.series:'';
      if(seriesEx)parts.push(seriesEx+' série'+(Number(seriesEx)>1?'s':'')+' par exercice');
      const names=es.map(e=>{
        const d=e.dosage||{},a=[];
        if(!enchaine&&!seriesEx&&d.series)a.push(d.series+' série(s)');
        if(renfo){
          if(papRenfoSideEnabled(e)&&d.side)a.push(d.side==='Les deux'?'deux côtés':bas(d.side));
          if(d.load)a.push('résistance / assistance : '+bas(d.load)+(d.loadDetail?' ('+d.loadDetail+')':''));
          if(d.effort)a.push('effort : '+d.effort);
          if(d.note)a.push('consignes : '+d.note);
          const v=papRenfoAutorisationVariante(s,e);
          if(v.etat==='renseignee')a.push('variante autorisée : '+papMusculoNomExercice({id:v.autorisation.idCible},true)+' ; conditions : '+v.autorisation.conditions+' ; dosage : '+v.autorisation.dosage);
        }else{
          if(d.side)a.push(PAP_SM_SIDE[d.side]||d.side);
          for(const [k,l] of [['variant','variante'],['effort','tolérance'],['note','adaptations'],['appuis','appuis'],['assistance','assistance'],['environnement','environnement']])if(d[k])a.push(l+' : '+d[k]);
        }
        return bas(papMusculoNomExercice(e,renfo))+(a.length?' ['+a.join(' ; ')+']':'');
      });
      // Les doses communes non appliquées et les temps pratiques restent dans la synthèse / fiche programme.
      if(!renfo&&!names.length&&!enchaine&&o.Series)parts.push(o.Series+' série'+(Number(o.Series)>1?'s':'')+' par exercice');
      if(names.length)parts.push(names.length+' exercice'+(names.length>1?'s':'')+' ('+names.join(', ')+')');
      const conditions=renfo?[[s.materiel,'matériel'],[s.notes,'adaptations']]:eq?[[r.general.materiel,'matériel'],[s.appuis,'appuis'],[s.assistance,'conditions de réalisation'],[s.environnement,'environnement'],[s.securite,'sécurité'],[s.notes,'adaptations']]:[[s.materiel,'matériel'],[s.localisation,'localisation'],[s.habitudes,'vie quotidienne'],[s.tolerance,'tolérance'],[s.notes,'adaptations']];
      for(const [v,l] of conditions)if(v&&String(v).trim())prec.push(l+' : '+v);
    }
    if(ordonnance&&s.jours?.length)prec.push('jours indicatifs : '+PAP_RENFO_JOURS.filter(j=>s.jours.includes(j)).map(j=>({lun:'lundi',mar:'mardi',mer:'mercredi',jeu:'jeudi',ven:'vendredi',sam:'samedi',dim:'dimanche'})[j]).join(', '));
    return (!commune&&zones.length?zoneLabel(zones).replace(/^des /,'').replace(/^du /,'').replace(/^de l’/,'l’')+' : ':'')+parts.join(', ')+(prec.length?' ('+prec.join(' ; ')+')':'');
  });
  let texte=[...(bloc?[]:[volume]),phrases.filter(Boolean).join(' ; ')].filter(Boolean).join(', avec ');if(texte)texte+='.';
  const objectifs=renfo?[r.general.objectif,r.general.objectifComplementaire].filter(Boolean):r.general.objectifs||[];
  if(objectifs.length)texte+=' Objectif'+(objectifs.length>1?'s':'')+' : '+objectifs.join(', ')+'.';
  const progression=papMusculoDocumentProgression(r,rows,renfo,{ordonnance,paliersDetailles,regrouperSeries:cat==='souplesse'&&!paliersDetailles});
  if(progression&&!bloc)texte+=' '+progression;
  return bloc?[[f(titre+(volume?' : ':''),'titre'),f(volume)],[f(texte)],...(progression?[[f(progression)]]:[])]:[[f(titre+' : ','titre'),f(texte)]];
}
function papMusculoDocumentProgression(r,rows,renfo,{ordonnance=false,paliersDetailles=false,regrouperSeries=false}={}){
  if(typeof papProgressionPlan!=='function')return '';
  const p=renfo?papProgressionPlan(r):papSouplesseProgressionPlan(r);
  if(!p?.horizon)return '';
  const cle=renfo?papProgressionCle:papSouplesseProgressionCle;
  const source=ref=>renfo?papRenfoProgressionLireSource(r,ref):papSouplesseProgressionSource(r,ref);
  const spec=ref=>renfo?PAP_RENFO_PROGRESSION_REGISTRE[ref.parametre]:source(ref).spec;
  const val=(ref,v)=>{
    if(v==null)return 'non renseigné';
    if(renfo&&ref.parametre==='exercice.variante')return papMusculoNomExercice({id:v},true);
    const u=spec(ref).unite;
    return u==='min'||u==='minutes'?papPrescriptionTempsDocument(Number(v)*60):u==='s'||u==='secondes'?String(v)+' s':String(v)+(u==='seances/sem'||u==='seances/semaine'?' séances/sem.':'');
  };
  const groupes=[],maintiens=[],finaux=[];
  let toutValide=true,calValide=false,objectifValide=false;
  rows.forEach((row,index)=>{
    const s=row.s,id=s.id,q=papProgressionSeance(p,id),repere=rows.length>1?'la séance '+(index+1):'la séance';
    const maintien=renfo?papRenfoProgressionMaintien(r,id):papSouplesseProgressionMaintien(r,id);
    if(maintien){maintiens.push('Pas de progression prévue pour '+repere+'.');finaux.push(row);return;}
    const ret=renfo?papRenfoProgressionLireRetenue(r,id):null;
    const obj=renfo?ret.objectifsValides:papSouplesseProgressionObjectifsActuels(r,id);
    if(!obj||!q){toutValide=false;return;}
    objectifValide=true;
    const cs=q.cibles.filter(c=>!renfo||ret.objectifs.some(ref=>cle(ref)===cle(c.reference)));
    const cal=renfo?(ret.calendrierValide?q.calendrier:null):papSouplesseProgressionLireCalendrier(r,id);
    const etapes=renfo?(cal?Array.from({length:cal.semaines},(_,i)=>papRenfoProgressionProjeterSemaine(r,id,i+1,{references:ret.calendrier.references,dureeCalculee:ret.calendrier.dureeCalculee})):[]):(cal?.ok&&cal.retenu?cal.semaine:[]);
    const valide=etapes.length>0&&etapes.every(e=>e.ok!==false);
    if(valide){calValide=true;const e=etapes.at(-1);finaux.push(renfo?e.bilan:{volumeSecondes:e.hebdo,frequence:e.frequence,estimee:e.estimee});}
    else toutValide=false;
    const values=e=>renfo?e.valeursProjetees:e.valeurs;
    const refs=new Map(cs.map(c=>[cle(c.reference),c.reference]));
    if(valide)for(const e of etapes)for(const x of values(e)||[])refs.set(cle(x.reference),x.reference);
    const parts=[],series=[];
    for(const [k,ref] of refs){
      const c=cs.find(c=>cle(c.reference)===k),src=source(ref),e=s.exercices?.find(e=>e.occurrenceId===ref.occurrenceId);
      const label=(ref.parametre==='seance.duree'?'durée de séance':ref.parametre==='organisation.series'?'séries par tour':papEnduranceDocumentMinuscule(src.label||spec(ref).libelle||spec(ref).label))+(e?' ('+papMusculoNomExercice(e,renfo)+')':'');
      const lire=(step,i)=>i===0?src.valeur:(values(step)||[]).find(x=>cle(x.reference)===k)?.valeur;
      const finale=valide?lire(etapes.at(-1),etapes.length-1):null;
      let t=label+' : ';
      if(c){
        t+=val(ref,src.valeur)+' → '+(c.methode==='increment'?'incrément '+(c.increment>0?'+':'')+(spec(ref).unite==='min'?String(c.increment)+' min':spec(ref).unite==='s'?String(c.increment)+' s':String(c.increment))+' toutes les '+c.palier+' sem.'+(c.cible!=null?' (cible : '+val(ref,c.cible)+')':''):val(ref,c.cible));
        if(ordonnance&&!paliersDetailles&&renfo&&ref.parametre==='seance.frequence'&&c.methode!=='increment'&&src.valeur!=null&&c.cible!=null)t=src.valeur+' → '+c.cible+' séances/sem';
        if(c.fenetre)t+=' (S'+c.fenetre.debut+'–S'+c.fenetre.fin+')';
        if(c.semaineChangement)t+=' (changement S'+c.semaineChangement+')';
        if(finale!=null&&c.cible!==finale)t+=' ; valeur finale retenue : '+val(ref,finale);
        if(valide&&renfo&&!ret.calendrier.references.some(ref=>cle(ref)===k))t+=' (objectif hors calendrier validé)';
      }else if(ordonnance&&!paliersDetailles&&finale!=null)t+=val(ref,src.valeur)+' → '+val(ref,finale)+' (retouche retenue)';
      else t+='retouche retenue';
      if(valide){
        const paliers=etapes.map((step,i)=>{const v=lire(step,i);return v==null?'':'S'+(i+1)+' : '+val(ref,v);}).filter(Boolean);
        if(paliersDetailles&&paliers.length)t+=' ('+paliers.join(', ')+')';
        else{const retouches=etapes.flatMap((step,i)=>(values(step)||[]).filter(x=>cle(x.reference)===k&&x.personnalisee).map(x=>'S'+(i+1)+' : '+val(ref,x.valeur)));if(retouches.length)t+=' ('+retouches.join(', ')+' ; retouches retenues)';}
      }
      // Regroupement documentaire seulement : mêmes cibles, départ et
      // trajectoire retenue, y compris les retouches, pour toutes les occurrences.
      if(regrouperSeries&&ref.parametre==='exercice.series'&&e&&c&&src.valeur!=null){
        const {reference,sourceSignature,...choix}=c;
        const suffixe=t.slice(label.length);
        const trajectoire=valide?etapes.map((step,i)=>[lire(step,i),(values(step)||[]).some(x=>cle(x.reference)===k&&x.personnalisee)]):[];
        series.push({index:parts.length,id:e.occurrenceId,texte:'séries'+suffixe,signature:JSON.stringify([src.valeur,choix,trajectoire,suffixe])});
      }
      parts.push(t);
    }
    if(series.length>1&&series.length===s.exercices.length&&s.exercices.every(e=>series.some(x=>x.id===e.occurrenceId))&&series.every(x=>x.signature===series[0].signature)){
      parts[series[0].index]=series[0].texte;
      for(const x of series.slice(1).reverse())parts.splice(x.index,1);
    }
    if(valide&&!cs.some(c=>c.reference.parametre==='seance.duree')){const durations=etapes.map(e=>renfo?e.bilan.dureeSecondes:e.secondes);if(durations.every(v=>v!=null)&&new Set(durations).size>1){const debut=durations[0],fin=durations.at(-1),d='durée de séance : '+papPrescriptionTempsDocument(debut)+' → '+papPrescriptionTempsDocument(fin);parts.push(d+(paliersDetailles?' ('+durations.map((v,i)=>'S'+(i+1)+' : '+papPrescriptionTempsDocument(v)).join(', ')+')':''));}}
    const local=renfo?papRenfoProgressionHorizonSeance(r,id):papSouplesseProgressionHorizon(r,id);
    const echeance=local&&(local.valeur!==p.horizon.valeur||local.unite!==p.horizon.unite)?' (échéance : '+local.valeur+' '+local.unite+(valide?', maintien ensuite':'')+')':'';
    if(parts.length)groupes.push((rows.length>1?'pour '+repere+' : ':'')+parts.join(' ; ')+(valide?(rows.length>1?' (calendrier validé)':''):' (sans calendrier validé)')+echeance);
  });
  if(!objectifValide&&!maintiens.length)return '';
  const horizon=p.horizon.valeur+' '+(p.horizon.unite==='mois'?'mois':p.horizon.valeur===1?'semaine':'semaines');
  const total=toutValide&&calValide?papRenfoBilanTotal(finaux):null;
  const annonce=(toutValide&&calValide?'Progression validée':objectifValide?'Objectifs de progression retenus':'Maintien retenu')+' sur '+horizon+(total?.volumeSecondes!=null?' (volume hebdomadaire final retenu : '+(total.estimee?'environ ':'')+papPrescriptionTempsDocument(total.volumeSecondes)+')':'');
  return (annonce+(groupes.length?(rows.length>1?' ': ' : ')+groupes.join(' ; '):'')+'. '+maintiens.join(' ')).trim();
}
function papMusculoSyntheseDocument(model,cat,options={}){
  const r=model?.[cat];
  if(!r||!model.activites?.some(a=>a.categorie===cat))return null;
  if(cat==='renforcement'){if(typeof papRenfoEstCanonique!=='function'||!papRenfoEstCanonique(r))return null;}
  else if(typeof papSouplesseEstCanonique!=='function'||!papSouplesseEstCanonique(r))return null;
  return papMusculoDocumentLignes(r,cat,options);
}
function papMusculoSignatureSortie(r,cat){const lignes=papMusculoDocumentLignes(r,cat,{ordonnance:true,paliersDetailles:true});return lignes?papSyntheseTexte(lignes):'';}
