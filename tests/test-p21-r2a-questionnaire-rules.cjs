"use strict";
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const assert = require("node:assert/strict");
const { test } = require("node:test");
const root = path.resolve(__dirname, "..");
const read = file => fs.readFileSync(path.join(root, file), "utf8").replace(/\r\n/g, "\n");
const source = read("core/activity-assessment/questionnaire-rules.js");
const plain = x => JSON.parse(JSON.stringify(x));
const context = vm.createContext({});
vm.runInContext(source, context);
const api = vm.runInContext("PAPActivityQuestionnaires", context);
// Immutable extract of the real b566b67 handlers (not a reimplementation).
// Kept independent of index.html so the reference remains valid after R2b.
const legacySource = String.raw`function finishMarshall(q2){
  state.marshall.q2=q2;
  const score=state.marshall.q1+q2;
  state.result.niveau = score>=4 ? "suffisamment_actif" : "insuffisamment_actif";
  state.result.marshall_score=score;
  stepsQuestion();
}
function minutes(h,m){ return (Number(h||0)*60)+Number(m||0); }

function finishGPAQ(){
  advanceProgress(1); // sédentarité = 1 point

  const wi = (state.gpaq.wi_d||0)*minutes(state.gpaq.wi_h,state.gpaq.wi_m);
  const wm = (state.gpaq.wm_d||0)*minutes(state.gpaq.wm_h,state.gpaq.wm_m);
  const tr = (state.gpaq.tr_d||0)*minutes(state.gpaq.tr_h,state.gpaq.tr_m);
  const li = (state.gpaq.li_d||0)*minutes(state.gpaq.li_h,state.gpaq.li_m);
  const lm = (state.gpaq.lm_d||0)*minutes(state.gpaq.lm_h,state.gpaq.lm_m);

  const MET = wi*8 + li*8 + (wm+tr+lm)*4;
  state.result.met = MET;

  if(MET>=3000) state.result.niveau="très_actif";
  else if(MET>=600) state.result.niveau="moyennement_actif";
  else state.result.niveau="insuffisamment_actif";

  stepsQuestion();
}`;
const legacy = vm.createContext({ advanceProgress() {}, stepsQuestion() {} });
vm.runInContext(legacySource, legacy);
function oldMarshall(q1, q2) {
  legacy.state = { marshall: { q1 }, result: {} };
  legacy.finishMarshall(q2);
  return plain(legacy.state.result);
}
function oldGpaq(gpaq) {
  legacy.state = { gpaq, result: {} };
  legacy.finishGPAQ();
  return plain(legacy.state.result);
}
const keys = ["wi", "wm", "tr", "li", "lm"];
const empty = () => Object.fromEntries(keys.map(k => [k, 0]));
function input(parts) {
  const result = empty();
  for (const [k,d,h,m] of parts) {
    Object.assign(result, { [k]: 1, [k+"_d"]: d, [k+"_h"]: h, [k+"_m"]: m });
  }
  return result;
}
for (const q1 of [0,2,4]) for (const q2 of [0,1,2,4]) {
  test("Marshall parité historique " + q1 + "/" + q2, () => {
    const actual = plain(api.calculateMarshall(q1,q2));
    assert.deepEqual(actual, oldMarshall(q1,q2));
    assert.equal(actual.marshall_score, q1+q2);
    assert.equal(actual.niveau, q1+q2 >= 4 ? "suffisamment_actif" : "insuffisamment_actif");
  });
}
const sample = [
  ["wi","2","0","30"], ["wm","3","0","20"], ["tr","5","0","30"],
  ["li","2","0","20"], ["lm","2","0","15"]
];
for (let mask=0; mask<32; mask++) {
  test("GPAQ parité des branches " + mask.toString(2).padStart(5,"0"), () => {
    const selected = sample.filter((_,i) => mask & (1<<i));
    const gpaq = Object.freeze(input(selected));
    const actual = plain(api.calculateGpaq(gpaq));
    assert.deepEqual(actual, oldGpaq(gpaq));
    const expected = selected.reduce((sum,[k,d,h,m]) =>
      sum + Number(d)*(60*Number(h)+Number(m))*(k==="wi"||k==="li"?8:4), 0);
    assert.equal(actual.met, expected);
  });
}
for (const [expected, level, parts] of [
  [596,"insuffisamment_actif",[["lm",1,2,29]]],
  [600,"moyennement_actif",[["lm",5,0,30]]],
  [2996,"moyennement_actif",[["wm",7,1,47]]],
  [3000,"très_actif",[["li",5,1,15]]],
  [3004,"très_actif",[["li",5,1,14],["lm",1,0,11]]]
]) {
  test("GPAQ seuil arithmétique "+expected, () => {
    const gpaq = input(parts);
    const actual = plain(api.calculateGpaq(gpaq));
    assert.deepEqual(actual, oldGpaq(gpaq));
    assert.deepEqual(actual, { met:expected, niveau:level });
  });
}
test("GPAQ heures seules, minutes seules, formats numériques historiques", () => {
  for (const gpaq of [
    input([["wi","2","1",undefined]]),
    input([["wm","5","","30"]]),
    input([["tr",7,undefined,10]]),
    input([["li",2,1,15],["lm","4","0","35"]])
  ]) assert.deepEqual(plain(api.calculateGpaq(gpaq)), oldGpaq(gpaq));
});
test("GPAQ la sédentarité et les pas ne participent pas aux MET", () => {
  const gpaq = input(sample);
  const a = plain(api.calculateGpaq(gpaq));
  assert.deepEqual(plain(api.calculateGpaq({...gpaq,sed_h:"7",sed_m:"30",pas_mois:9000})), a);
  assert.equal(a.met,1760);
});
test("Calcul pur : aucune mutation des entrées, résultats indépendants", () => {
  const gpaq = Object.freeze(input(sample));
  const before = plain(gpaq);
  const a = api.calculateGpaq(gpaq);
  const b = api.calculateGpaq(gpaq);
  assert.notEqual(a,b);
  a.met = -1;
  assert.equal(b.met,1760);
  assert.deepEqual(plain(gpaq), before);
  assert.notEqual(api.calculateMarshall(2,2),api.calculateMarshall(2,2));
});
test("Marshall : zéro explicite distinct d'une réponse absente", () => {
  assert.deepEqual(plain(api.calculateMarshall(0,0)),{marshall_score:0,niveau:"insuffisamment_actif"});
  for(const [a,b] of [[undefined,0],[0,null],["0",0],[1,0],[0,3]]) assert.equal(api.calculateMarshall(a,b),null);
});
test("GPAQ : toutes réponses Non distinctes d'une réponse non renseignée", () => {
  assert.deepEqual(plain(api.calculateGpaq(empty())),{met:0,niveau:"insuffisamment_actif"});
  for(const gpaq of [undefined,{}, {...empty(),wi:null}, {...empty(),tr:1}, {...empty(),tr:1,tr_d:"2"}, {...empty(),tr:1,tr_m:"30"}, {...empty(),tr:1,tr_d:"x",tr_m:"30"}])
    assert.equal(api.calculateGpaq(gpaq),null);
});
test("Module autonome sans dépendance de navigateur", () => {
  assert.equal(typeof context.document,"undefined");
  assert.equal(typeof context.window,"undefined");
  assert.equal(typeof context.sessionStorage,"undefined");
});

test("R2c GPAQ : un Non ignore toute ancienne durée, une réponse absente reste inconnue",()=>{
  const gpaq=Object.freeze({...empty(),wi_d:3,wi_h:1,wi_m:0});
  assert.deepEqual(plain(api.calculateGpaq(gpaq)),{met:0,niveau:"insuffisamment_actif"});
  assert.equal(api.calculateGpaq({...gpaq,wi:undefined}),null);
});
test("R2c GPAQ : contrôles de durée et de fréquence sur Oui",()=>{
  for (const [d,h,m] of [[0,0,10],[8,0,10],[1.5,0,10],[1,0,9],[1,-1,59],[1,24,0],[1,0,60],[1,0,10.5],[1,null,null],[1,0,""]]){
    assert.equal(api.validGpaqDuration(d,h,m),false, JSON.stringify([d,h,m]));
    assert.equal(api.calculateGpaq(input([["wi",d,h,m]])),null);
  }
  for(const [d,h,m] of [[1,0,10],[7,undefined,10],["1","1",undefined],[7,23,59]]){
    assert.equal(api.validGpaqDuration(d,h,m),true,JSON.stringify([d,h,m]));
  }
  assert.equal(api.durationMinutes(null,null),null);
  assert.equal(api.durationMinutes("",0),0);
  assert.equal(api.durationMinutes("","30"),30);
});
