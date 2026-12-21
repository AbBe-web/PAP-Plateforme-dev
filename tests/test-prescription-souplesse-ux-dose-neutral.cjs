'use strict';

const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const {test}=require('node:test');

const html=fs.readFileSync(path.join(__dirname,'../medecin/generateur-crc/index.html'),'utf8');

test('dosage commun neutre : structure et calcul existants conservés',()=>{
  const section=html.slice(html.indexOf('id="papSouplesseDoseTitle"'),html.indexOf('id="papSouplesseNotesLabel"'));
  assert.match(section,/id="papSouplesseFieldsGrid"/);
  assert.match(section,/id="papSouplesseCommonGrid"/);
  assert.match(section,/id="papSouplesseRestGrid"/);
  assert.match(section,/id="papSouplessePreparationPair"/);
  assert.doesNotMatch(section,/Durée rapportée à/);
  assert.match(section,/Mode dynamique/);assert.match(section,/Durée de base/);
  assert.ok(section.indexOf('id="papSouplesseDoseWarmup"')<section.indexOf('id="papSouplesseDoseCooldown"'));
});

test('largeur complète et espacements constants par ligne',()=>{
  assert.match(html,/\.pv-sm-fields-grid\{--pap-sm-concept-gap:8px;--pap-sm-unit-gap:5px;display:grid;gap:8px/);
  assert.match(html,/\.pv-sm-dose-row\{display:flex;flex-wrap:wrap;gap:8px var\(--pap-sm-concept-gap\)/);
  assert.match(html,/\.pv-sm-dose-row>\*\{flex:1 1 calc\(\(100% - 40px\)\/6\);width:auto;max-width:none;min-width:0\}/);
  assert.match(html,/@container\(max-width:680px\)\{#papSouplesseV1 #papSouplesseSessionCard \.pv-dose-temporal \.pv-sm-dose-row>\*\{flex-basis:calc\(\(100% - 16px\)\/3\)\}\}/);
  assert.match(html,/@container\(max-width:500px\)\{#papSouplesseV1 #papSouplesseSessionCard \.pv-dose-temporal \.pv-sm-dose-row>\*\{flex-basis:calc\(\(100% - 8px\)\/2\)\}\}/);
  assert.match(html,/@container\(max-width:355px\)\{#papSouplesseV1 #papSouplesseSessionCard \.pv-dose-temporal \.pv-sm-dose-row>\*\{flex-basis:100%\}\}/);
});

test('repos entre tours conditionnel et valeurs masquées non effacées',()=>{
  assert.match(html,/\$\('RestToursWrap'\)\.hidden=!circuit\|\|Number\(dose\.Tours\)<=1/);
  assert.doesNotMatch(html,/papSouplesseModifierDosage\([^)]*RestTours[^)]*,\s*['"]['"]\s*\)/);
});

test('détails dynamiques : mode et champs conditionnels sans ancien sélecteur',()=>{
 const controller=html.slice(html.indexOf('function initPapSouplesseSynthese()'),html.indexOf('function initPapEquilibreSynthese()'));
 assert.match(controller,/papSMDynamique\(e\)/);
 assert.match(controller,/repOnly=dynamique&&mode==='reps'&&hasReps/);
 assert.match(controller,/smField\(e,'dynamicBasis','Mode dynamique'/);
 assert.match(controller,/repOnly\?smField\(e,'repDuration','Durée\/rép\. \(s\)'/);
 assert.doesNotMatch(controller,/Durée rapportée à/);
});
