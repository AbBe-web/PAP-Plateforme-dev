'use strict';

const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const assert=require('node:assert/strict');
const {test}=require('node:test');

const ctx=vm.createContext({structuredClone});
for(const file of ['prescriptionModel.js','prescriptionProgressionModel.js','prescriptionProgressionEngine.js','prescriptionProgressionProjection.js']){
  vm.runInContext(fs.readFileSync(path.join(__dirname,'../core',file),'utf8'),ctx);
}

const val=value=>({source:'seance',valeur:String(value)});
const clone=value=>JSON.parse(JSON.stringify(value));

function make(organisation){
  const r=ctx.papRenfoCreerEtatCanonique(),s=r.seances[0];
  ctx.papRenfoModifierSeance(r,s.id,{
    organisation,
    exercices:[
      {id:'RM-01',dosage:{mode:'dyn_duree',baseDuration:'20',series:'8',rest:'20'}},
      {id:'RM-32',dosage:{mode:'iso',baseDuration:'20',series:'8',rest:'20'}}
    ],
    frequence:val(1),
    duree:val(15)
  });
  return {r,s};
}

test('aucune organisation : aucune organisation successive n’est déduite',()=>{
  const {r,s}=make({}),before=clone(r),result=ctx.papRenfoCalculDuree(r,s.id);
  assert.equal(result.complete,false);
  assert.equal(result.total,0);
  assert.ok(result.missing.includes('Organisation de la séance'));
  assert.deepEqual(clone(r),before);
});

test('compatibilité : un ancien successif sans champ cycles signifie un cycle',()=>{
  const {r,s}=make({format:'classique',restEx:'20'}),result=ctx.papRenfoCalculDuree(r,s.id);
  assert.equal(result.complete,true,JSON.stringify(result.missing));
  assert.equal(result.total,620);
});

test('circuit : 1 tour de 8 séries donne exactement 15 minutes',()=>{
  const {r,s}=make({format:'circuit_enchaine',rounds:'1',series:'8',restSeries:'60',restEx:'20'});
  const result=ctx.papRenfoCalculDuree(r,s.id);
  assert.equal(result.complete,true,JSON.stringify(result.missing));
  assert.equal(result.estimated,false);
  assert.deepEqual(clone(result.parts),{warmup:0,work:320,repetitions:0,series:420,exercises:160,rounds:0,cooldown:0});
  assert.equal(result.total,900);
});

test('successif : 1 cycle de 8 passages par exercice donne 10 min 20 s',()=>{
  const {r,s}=make({format:'classique',cycles:'1',restEx:'20'});
  const result=ctx.papRenfoCalculDuree(r,s.id);
  assert.equal(result.complete,true,JSON.stringify(result.missing));
  assert.equal(result.estimated,false);
  assert.deepEqual(clone(result.parts),{warmup:0,work:320,repetitions:0,series:280,exercises:20,rounds:0,cooldown:0});
  assert.equal(result.total,620);
});

test('successif : deux cycles ajoutent une seule récupération intercalaire',()=>{
  const {r,s}=make({format:'classique',cycles:'2',restCycles:'120',restEx:'20'});
  const result=ctx.papRenfoCalculDuree(r,s.id);
  assert.equal(result.complete,true,JSON.stringify(result.missing));
  assert.deepEqual(clone(result.parts),{warmup:0,work:640,repetitions:0,series:560,exercises:40,rounds:120,cooldown:0});
  assert.equal(result.total,1360);
});

test('les paramètres circuit et successif restent distincts lors d’un changement explicite',()=>{
  const organisation={
    format:'circuit_enchaine',rounds:'1',series:'8',restSeries:'60',
    cycles:'1',restCycles:'120',restEx:'20'
  };
  const {r,s}=make(organisation);
  assert.equal(ctx.papRenfoCalculDuree(r,s.id).total,900);
  ctx.papRenfoModifierSeance(r,s.id,{organisation:{...s.organisation,format:'classique'}});
  assert.equal(ctx.papRenfoCalculDuree(r,s.id).total,620);
  assert.equal(s.organisation.rounds,'1');
  assert.equal(s.organisation.series,'8');
  assert.equal(s.organisation.restSeries,'60');
  ctx.papRenfoModifierSeance(r,s.id,{organisation:{...s.organisation,format:'circuit_enchaine'}});
  assert.equal(ctx.papRenfoCalculDuree(r,s.id).total,900);
});

test('Progressif : cycles et récupération entre cycles ne sont éligibles qu’en successif',()=>{
  const {r,s}=make({format:'classique',cycles:'2',restCycles:'120',restEx:'20'});
  let source=ctx.papRenfoProgressionLireSource(r,{seanceId:s.id,parametre:'organisation.cycles'});
  assert.equal(source.etat,'renseigne');
  assert.equal(source.valeur,2);
  source=ctx.papRenfoProgressionLireSource(r,{seanceId:s.id,parametre:'organisation.restCycles'});
  assert.equal(source.etat,'renseigne');
  assert.equal(source.valeur,120);
  ctx.papRenfoModifierSeance(r,s.id,{organisation:{...s.organisation,cycles:'1'}});
  assert.equal(ctx.papRenfoProgressionLireSource(r,{seanceId:s.id,parametre:'organisation.restCycles'}).etat,'non_eligible');
  ctx.papRenfoModifierSeance(r,s.id,{organisation:{...s.organisation,format:'circuit_enchaine',rounds:'1',series:'8',restSeries:'60'}});
  assert.equal(ctx.papRenfoProgressionLireSource(r,{seanceId:s.id,parametre:'organisation.cycles'}).etat,'non_eligible');
  assert.equal(ctx.papRenfoProgressionLireSource(r,{seanceId:s.id,parametre:'organisation.restCycles'}).etat,'non_eligible');
});

test('contrat DOM : largeur complète, seuil stable et Détails raccordés',()=>{
  const html=fs.readFileSync(path.join(__dirname,'../medecin/generateur-crc/index.html'),'utf8');
  assert.match(html,/id="papRenfoDoseFormat"[^>]*><option value="">Non précisée<\/option><option value="classique">Exercices successifs<\/option><option value="circuit_enchaine">Circuit<\/option>/);
  assert.match(html,/id="papRenfoCyclesWrap"[^]*?<select data-pap-organisation="cycles" id="papRenfoDoseCycles"><option value="1">1<\/option>(?:<option value="\d+">\d+<\/option>){9}<\/select>/);
  const structure=html.slice(html.indexOf('id="papRenfoStructureRow"'),html.indexOf('id="papRenfoDoseValuesRow"'));
  assert.ok(structure.indexOf('id="papRenfoSessionEquipment"')<structure.indexOf('id="papRenfoDoseLevel"'));
  assert.ok(structure.indexOf('id="papRenfoDoseLevel"')<structure.indexOf('id="papRenfoDoseFormat"'));
  assert.match(html,/\.pv-renfo-fields-grid\{--pap-renfo-concept-gap:8px;--pap-renfo-unit-gap:5px;display:flex;flex-wrap:wrap/);
  assert.match(html,/\.pv-renfo-dose-row\{display:contents\}/);
  assert.match(html,/#papRenfoDoseCycles\{appearance:none;-webkit-appearance:none;-moz-appearance:none;background-image:none;padding-right:8px;cursor:pointer\}/);
  assert.match(html,/data-pap-time="restCycles"/);
  assert.match(html,/Transition entre exercices/);
  assert.match(html,/Récup\. entre répétitions/);
  assert.match(html,/#papStrengthV19 #papRenfoSessionCard \.pv-dose-temporal \.pv-renfo-fields-grid>\.pv-renfo-dose-row>\*\{flex:1 1 calc\(\(100% - 56px\)\/8\);width:auto;max-width:none;min-width:0\}/);
  assert.match(html,/@container\(max-width:980px\)\{#papStrengthV19 #papRenfoSessionCard \.pv-dose-temporal \.pv-renfo-fields-grid>\.pv-renfo-dose-row>\*\{flex-basis:calc\(\(100% - 32px\)\/5\)\}\}/);
  assert.match(html,/id="papRenfoCommonRepDuration"[^>]*><option value="">—<\/option><option value="1">1<\/option><option value="2">2<\/option><option value="3">3<\/option><option value="5">5<\/option><option value="10">10<\/option><option value="15">15<\/option><option value="20">20<\/option><option value="25">25<\/option><option value="30">30<\/option><option value="45">45<\/option><option value="60">60<\/option><\/select>/);
  assert.match(html,/restRoundsWrap\.hidden=!plusieursTours;restCyclesWrap\.hidden=!plusieursCycles/);
  assert.match(html,/roundsInput\.disabled=!enchainee;roundsInput\.title=enchainee\?'':'Choisir d’abord une organisation\.'/);
  assert.match(html,/if\(next===PAP_RENFO_CIRCUIT_ENCHAINE&&!Object\.hasOwn\(organisation,'rounds'\)\)organisation\.rounds='1'/);
  assert.match(html,/else\{structureRow\.append\(roundsWrap,commonSeriesWrap\);recoveryRow\.prepend\(restExWrap,restSeriesWrap\);\}/);
  assert.match(html,/id="papRenfoPreparationPair"/);
  assert.match(html,/\.pv-renfo-prep-pair\{display:grid;grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
  assert.match(html,/doseRow\.append\(\$\('papRenfoCommonRepDurationWrap'\),restRepsWrap\)/);
  assert.match(html,/papRenfoDoseSuccessif\(session\)\?papRenfoDoseField\(item,index,'series','Séries \/ exercice'\)/);
  assert.match(html,/papRenfoDoseSuccessif\(session\)\?renderPapRenfoExerciseTime\(item,index,'rest','Récup\. entre séries'/);
});
