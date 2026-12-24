"use strict";

// PAP P21-R2c — calcul pur des questionnaires d'AP.
// Les coefficients et seuils historiques PAP sont conservés.
// Aucun DOM, stockage, mutation d'entrée ou décision clinique.

const PAPActivityQuestionnaires = (() => {
  function calculateMarshall(q1, q2) {
    if (![0, 2, 4].includes(q1) || ![0, 1, 2, 4].includes(q2)) return null;
    const score = q1 + q2;
    return {
      marshall_score: score,
      niveau: score >= 4 ? "suffisamment_actif" : "insuffisamment_actif"
    };
  }

  const absent = value => value == null ||
    (typeof value === "string" && value.trim() === "");
  function integerBetween(value, min, max) {
    if (absent(value) || !["number", "string"].includes(typeof value)) return false;
    const n = Number(value);
    return Number.isInteger(n) && n >= min && n <= max;
  }

  // Une unité omise complète par zéro l'autre unité explicitement saisie.
  // Deux unités omises = non renseigné, distinct du zéro explicite.
  function durationMinutes(h, m) {
    if (absent(h) && absent(m)) return null;
    if ((!absent(h) && !integerBetween(h, 0, 23)) ||
        (!absent(m) && !integerBetween(m, 0, 59))) return null;
    return Number(absent(h) ? 0 : h) * 60 + Number(absent(m) ? 0 : m);
  }

  // Questionnaire GPAQ historique : Oui = 1 à 7 jours et >=10 min/jour.
  // Guide OMS GPAQ, questions P1-P15 ; pas de changement des seuils MET.
  function validGpaqDuration(d, h, m) {
    const duration = durationMinutes(h, m);
    return integerBetween(d, 1, 7) && duration !== null && duration >= 10;
  }

  function calculateGpaq(gpaq) {
    if (!gpaq || typeof gpaq !== "object") return null;
    const weekly = {};
    for (const key of ["wi", "wm", "tr", "li", "lm"]) {
      if (gpaq[key] !== 0 && gpaq[key] !== 1) return null;
      if (gpaq[key] === 0) {
        weekly[key] = 0; // Non explicite : aucune durée résiduelle ne compte.
        continue;
      }
      const d = gpaq[key + "_d"], h = gpaq[key + "_h"], m = gpaq[key + "_m"];
      if (!validGpaqDuration(d, h, m)) return null;
      weekly[key] = Number(d) * durationMinutes(h, m);
    }

    const MET = weekly.wi * 8 + weekly.li * 8 + (weekly.wm + weekly.tr + weekly.lm) * 4;
    return {
      met: MET,
      niveau: MET >= 3000 ? "très_actif" :
        MET >= 600 ? "moyennement_actif" : "insuffisamment_actif"
    };
  }

  return Object.freeze({ calculateMarshall, calculateGpaq, durationMinutes, validGpaqDuration });
})();
