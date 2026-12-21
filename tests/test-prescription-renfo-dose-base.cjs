'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const c=vm.createContext({structuredClone});
for(const f of ['prescriptionModel.js','prescriptionProgressionModel.js','prescriptionProgressionEngine.js','prescriptionProgressionProjection.js'])vm.runInContext(fs.readFileSync(path.join(__dirname,'../core',f),'utf8'),c);
const call=(n,...a)=>c[n](...a),plain=x=>JSON.parse(JSON.stringify(x)),val=v=>({source:'seance',valeur:String(v)});
const edit=(r,s,p)=>call('papRenfoModifierSeance',r,s.id,p);
function setup(exercices,organisation={format:'circuit_enchaine',rounds:'1',series:'8',restSeries:'20'}){
  const r=call('papRenfoCreerEtatCanonique'),s=r.seances[0];
  if(organisation.format==='classique'){
    organisation={cycles:'1',...organisation};
    exercices=exercices.map(e=>({...e,dosage:{series:'1',...(e.dosage||{})}}));
  }
  edit(r,s,{organisation,exercices,frequence:val(2),duree:val(5)});
  return {r,s};
}
let pass=0,fail=0;function test(n,f){try{f();pass++;console.log('OK '+n);}catch(e){fail++;console.error('FAIL '+n+'\n'+e.stack);}}

test('Même durée de dose de base pour le dynamique et le statique',()=>{
  for(const [mode,id] of [['dyn_duree','RM-17'],['iso','RM-32']]){
    const {r,s}=setup([{id,dosage:{mode,baseDuration:'20'}}]);
    const x=call('papRenfoCalculDuree',r,s.id);
    assert.equal(x.complete,true,JSON.stringify(x.missing));
    assert.equal(x.estimated,false,JSON.stringify(x.assumptions));
    assert.deepEqual(plain(x.parts),{warmup:0,work:160,repetitions:0,series:140,exercises:0,rounds:0,cooldown:0});
    assert.equal(x.total,300);
  }
});

test('Dynamique durée et répétitions : mouvements et pauses inclus dans la durée totale',()=>{
  const {r,s}=setup([{id:'RM-17',dosage:{mode:'dyn_duree_reps',baseDuration:'80',reps:'15',restReps:'10'}}],{format:'classique'});
  const x=call('papRenfoCalculDuree',r,s.id);
  assert.equal(x.complete,true,JSON.stringify(x.missing));
  assert.equal(x.parts.work,80);
  assert.equal(x.parts.repetitions,0);
  assert.equal(x.total,80);
});

test('Le dosage commun applique la durée aux deux exécutions mais les répétitions au dynamique seulement',()=>{
  const {r,s}=setup([
    {id:'RM-17',dosage:{mode:'dyn_duree_reps'}},
    {id:'RM-32',dosage:{mode:'iso'}}
  ],{format:'classique'});
  edit(r,s,{dosageCommun:{series:'1',baseDuration:'20',reps:'8',dynamicBasis:'duration_reps',restReps:'5',rest:'0'}});
  const before=plain(s),p=call('papRenfoPreparerApplicationDosageCommun',s);
  assert.deepEqual(plain(s),before);
  assert.equal(p.change,true);
  edit(r,s,{exercices:p.exercices});
  const [dynamique,statique]=s.exercices;
  assert.equal(dynamique.dosage.baseDuration,'20');
  assert.equal(dynamique.dosage.reps,'8');
  assert.equal(dynamique.dosage.restReps,undefined);
  assert.equal(s.dosageCommun.restReps,'5');
  assert.equal(statique.dosage.baseDuration,'20');
  assert.equal(statique.dosage.reps,undefined);
  assert.equal(statique.dosage.restReps,undefined);
  assert.equal(statique.dosage.mode,'iso');
});

test('Durée commune seule : le dynamique incomplet bascule en durée et le circuit atteint 15 minutes',()=>{
  const {r,s}=setup([
    {id:'RM-17',dosage:{mode:'dyn',repDuration:'20'}},
    {id:'RM-32',dosage:{mode:'iso'}}
  ],{format:'circuit_enchaine',rounds:'1',series:'8',restSeries:'60',restEx:'20'});
  edit(r,s,{dosageCommun:{baseDuration:'20',reps:''}});
  const p=call('papRenfoPreparerApplicationDosageCommun',s);
  edit(r,s,{exercices:p.exercices});
  const [dynamique,statique]=s.exercices;
  assert.equal(dynamique.dosage.mode,'dyn_duree');
  assert.equal(dynamique.dosage.baseDuration,'20');
  assert.equal(dynamique.dosage.repDuration,'20');
  assert.equal(dynamique.dosageCommunApplique.mode,'dyn_duree');
  assert.equal(statique.dosage.baseDuration,'20');
  const x=call('papRenfoCalculDuree',r,s.id);
  assert.equal(x.complete,true,JSON.stringify(x.missing));
  assert.equal(x.estimated,false,JSON.stringify(x.assumptions));
  assert.deepEqual(plain(x.parts),{warmup:0,work:320,repetitions:0,series:420,exercises:160,rounds:0,cooldown:0});
  assert.equal(x.total,900);
});

test('Le dosage commun choisit les répétitions seules ou respecte l’arbitrage durée et répétitions',()=>{
  for(const [commun,depart,attendu] of [
    [{reps:'8'},{mode:'dyn_duree'},'dyn'],
    [{baseDuration:'20',reps:'8',dynamicBasis:'duration_reps'},{mode:'dyn'},'dyn_duree_reps']
  ]){
    const {r,s}=setup([{id:'RM-17',dosage:depart},{id:'RM-32',dosage:{mode:'iso'}}],{format:'classique'});
    edit(r,s,{dosageCommun:{series:'1',rest:'0',...commun}});
    const p=call('papRenfoPreparerApplicationDosageCommun',s);edit(r,s,{exercices:p.exercices});
    assert.equal(s.exercices[0].dosage.mode,attendu);
    assert.equal(s.exercices[1].dosage.mode,'iso');
  }
});

test('Durée et répétitions communes sans arbitrage ne créent aucune dose dynamique',()=>{
  const {r,s}=setup([{id:'RM-17',dosage:{mode:'dyn'}},{id:'RM-32',dosage:{mode:'iso'}}],{format:'classique'});
  edit(r,s,{dosageCommun:{series:'1',baseDuration:'20',reps:'8',rest:'0'}});
  const etat=call('papRenfoEtatDosageDynamiqueCommun',s.dosageCommun);
  assert.equal(etat.ambigu,true);
  assert.equal(etat.mode,null);
  const p=call('papRenfoPreparerApplicationDosageCommun',s);edit(r,s,{exercices:p.exercices});
  assert.equal(s.exercices[0].dosage.mode,'dyn');
  assert.equal(s.exercices[0].dosage.baseDuration,undefined);
  assert.equal(s.exercices[0].dosage.reps,undefined);
  assert.equal(s.exercices[1].dosage.baseDuration,'20');
});

test('Arbitrage répétitions seules : la durée commune reste réservée au statique',()=>{
  const {r,s}=setup([{id:'RM-17',dosage:{mode:'dyn_duree'}},{id:'RM-32',dosage:{mode:'iso'}}],{format:'classique'});
  edit(r,s,{dosageCommun:{series:'1',baseDuration:'20',reps:'8',dynamicBasis:'reps',rest:'0'}});
  const p=call('papRenfoPreparerApplicationDosageCommun',s);edit(r,s,{exercices:p.exercices});
  assert.equal(s.exercices[0].dosage.mode,'dyn');
  assert.equal(s.exercices[0].dosage.reps,'8');
  assert.equal(s.exercices[0].dosage.baseDuration,undefined);
  assert.equal(s.exercices[1].dosage.baseDuration,'20');
});

test('Répétitions seules : durée/rép. et repos/rép. communs sont appliqués et calculés exactement',()=>{
  const {r,s}=setup([{id:'RM-17',dosage:{mode:'dyn_duree'}},{id:'RM-32',dosage:{mode:'iso'}}],{format:'classique'});
  edit(r,s,{dosageCommun:{series:'1',baseDuration:'20',reps:'8',dynamicBasis:'reps',repDuration:'4',restReps:'2',rest:'0'}});
  const p=call('papRenfoPreparerApplicationDosageCommun',s);edit(r,s,{exercices:p.exercices});
  const [dynamique,statique]=s.exercices;
  assert.equal(dynamique.dosage.mode,'dyn');
  assert.equal(dynamique.dosage.reps,'8');
  assert.equal(dynamique.dosage.repDuration,'4');
  assert.equal(dynamique.dosage.restReps,'2');
  assert.equal(statique.dosage.baseDuration,'20');
  const x=call('papRenfoCalculDuree',r,s.id);
  assert.equal(x.parts.work,52);
  assert.equal(x.parts.repetitions,14);
  assert.equal(x.total,66);
  assert.equal(x.estimated,false);
});

test('Durée + répétitions : anciennes durée/rép. et récupération restent stockées mais inactives',()=>{
  const {r,s}=setup([{id:'RM-17',dosage:{mode:'dyn_duree_reps',baseDuration:'20',reps:'8',repDuration:'4',restReps:'2'}}],{format:'classique'});
  const x=call('papRenfoCalculDuree',r,s.id),e=s.exercices[0];
  assert.equal(x.total,20);
  assert.equal(x.parts.repetitions,0);
  assert.equal(e.dosage.repDuration,'4');
  assert.equal(e.dosage.restReps,'2');
  assert.equal(call('papRenfoProgressionLireSource',r,{seanceId:s.id,occurrenceId:e.occurrenceId,parametre:'exercice.restReps'}).etat,'non_eligible');
});

test('L’arbitrage commun est prérempli explicitement sans copier les exercices',()=>{
  const {r,s}=setup([{id:'RM-17',dosage:{mode:'dyn'}}],{format:'classique'});
  edit(r,s,{dosageCommun:{series:'2',baseDuration:'20',reps:'8',dynamicBasis:'duration_reps'}});
  const t=call('papRenfoCreerSeancePreremplie',r,s.id);
  assert.equal(t.dosageCommun.dynamicBasis,'duration_reps');
  assert.equal(t.dosageCommun.baseDuration,'20');
  assert.equal(t.dosageCommun.reps,'8');
  assert.equal(t.exercices.length,0);
});

test('Un changement d’arbitrage commun invalide la signature de progression',()=>{
  const {r,s}=setup([{id:'RM-17',dosage:{mode:'dyn'}}],{format:'classique'});
  edit(r,s,{dosageCommun:{baseDuration:'20',reps:'8',dynamicBasis:'reps'}});
  const avant=call('papRenfoProgressionSignatureSeance',s);
  edit(r,s,{dosageCommun:{...s.dosageCommun,dynamicBasis:'duration_reps'}});
  assert.notEqual(call('papRenfoProgressionSignatureSeance',s),avant);
});

test('Une dose dynamique personnelle active protège son mode lors de l’application commune',()=>{
  const {r,s}=setup([{id:'RM-17',dosage:{mode:'dyn',reps:'12'}}],{format:'classique'});
  edit(r,s,{dosageCommun:{series:'1',rest:'0',baseDuration:'20'}});
  const p=call('papRenfoPreparerApplicationDosageCommun',s);edit(r,s,{exercices:p.exercices});
  assert.equal(s.exercices[0].dosage.mode,'dyn');
  assert.equal(s.exercices[0].dosage.reps,'12');
  assert.equal(s.exercices[0].dosage.baseDuration,undefined);
});

test('Compatibilité : les anciennes durées restent lisibles sans primer sur la durée canonique',()=>{
  let a=setup([{id:'RM-17',dosage:{mode:'dyn_duree',timedDuration:'30'}}],{format:'classique'});
  assert.equal(call('papRenfoCalculDuree',a.r,a.s.id).total,30);
  a=setup([{id:'RM-32',dosage:{mode:'iso',hold:'25'}}],{format:'classique'});
  assert.equal(call('papRenfoCalculDuree',a.r,a.s.id).total,25);
  a=setup([{id:'RM-32',dosage:{mode:'iso',baseDuration:'20',hold:'999'}}],{format:'classique'});
  assert.equal(call('papRenfoCalculDuree',a.r,a.s.id).total,20);
});

test('Les anciens champs communs masqués ne sont jamais réappliqués silencieusement',()=>{
  const {r,s}=setup([
    {id:'RM-17',dosage:{mode:'dyn_duree'}},
    {id:'RM-32',dosage:{mode:'iso'}},
    {id:'RM-35',dosage:{mode:'iso_repete'}}
  ],{format:'classique'});
  edit(r,s,{dosageCommun:{series:'1',timedDuration:'30',hold:'20',reps:'8',restReps:'5',rest:'0'}});
  const p=call('papRenfoPreparerApplicationDosageCommun',s);
  edit(r,s,{exercices:p.exercices});
  const [dynamique,statique,statiqueHistorique]=s.exercices;
  assert.equal(dynamique.dosage.baseDuration,undefined);
  assert.equal(statique.dosage.baseDuration,undefined);
  assert.equal(statiqueHistorique.dosage.hold,undefined);
  assert.equal(statiqueHistorique.dosage.reps,undefined);
  assert.equal(statiqueHistorique.dosage.restReps,undefined);
});

test('Progressif : la durée de dose de base est une source unique éligible',()=>{
  for(const [mode,id] of [['dyn_duree','RM-17'],['dyn_duree_reps','RM-17'],['iso','RM-32']]){
    const {r,s}=setup([{id,dosage:{mode,baseDuration:'20',...(mode==='dyn_duree_reps'?{reps:'8'}:{})}}],{format:'classique'});
    const e=s.exercices[0],source=call('papRenfoProgressionLireSource',r,{seanceId:s.id,occurrenceId:e.occurrenceId,parametre:'exercice.baseDuration'});
    assert.equal(source.etat,'renseigne');
    assert.equal(source.valeur,20);
  }
});

test('Progressif projette durée et répétitions sur le même moteur de calcul',()=>{
  const {r,s}=setup([{id:'RM-17',dosage:{mode:'dyn_duree_reps',baseDuration:'80',reps:'15',restReps:'10'}}],{format:'classique'});
  assert.ok(call('papRenfoAccepterDureeCalculee',r,s.id));
  assert.ok(call('papRenfoRetenirSeance',r,s.id).retenue);
  call('papProgressionHorizon',r,{valeur:6,unite:'semaines'});
  const e=s.exercices[0];
  call('papProgressionModifierCibles',r,[
    {reference:{seanceId:s.id,occurrenceId:e.occurrenceId,parametre:'exercice.baseDuration'},choix:{methode:'cible',cible:100}},
    {reference:{seanceId:s.id,occurrenceId:e.occurrenceId,parametre:'exercice.reps'},choix:{methode:'cible',cible:20}}
  ]);
  assert.ok(call('papRenfoProgressionGenererCalendrier',r,s.id).ok);
  const final=call('papRenfoProgressionProjeterSemaine',r,s.id,6);
  assert.equal(final.ok,true);
  assert.equal(final.calcul.parts.work,100);
  assert.equal(final.calcul.parts.repetitions,0);
  assert.equal(final.calcul.total,100);
});

console.log(`\n${pass} réussis, ${fail} échecs`);if(fail)process.exit(1);
