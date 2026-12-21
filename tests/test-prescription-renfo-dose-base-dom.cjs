'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.join(__dirname,'..');
const html=fs.readFileSync(path.join(root,'medecin/generateur-crc/index.html'),'utf8');
const model=fs.readFileSync(path.join(root,'core/prescriptionModel.js'),'utf8');
let pass=0,fail=0;
function test(name,fn){try{fn();pass++;console.log('OK '+name);}catch(error){fail++;console.error('FAIL '+name+'\n'+error.stack);}}
const count=value=>(html.match(new RegExp(value,'g'))||[]).length;

test('Un seul champ commun porte la durée de la dose de base',()=>{
  assert.equal(count('id="papRenfoCommonBaseDuration"'),1);
  assert.equal(count('id="papRenfoCommonHold"'),0);
  assert.equal(count('id="papRenfoCommonTimed"'),0);
  assert.ok(html.indexOf('id="papRenfoCommonBaseDuration"')<html.indexOf('id="papRenfoCommonReps"'));
  assert.equal(count('id="papRenfoCommonDynamicBasis"'),1);
  assert.equal(count('id="papRenfoCommonRepDuration"'),1);
});

test('Les libellés communs réservent les répétitions au dynamique',()=>{
  assert.match(html,/for="papRenfoCommonReps">Répétitions <button[^>]+papRenfoHelpCommonReps/);
  assert.match(html,/id="papRenfoHelpCommonReps">Nombre de mouvements prévu pour les exercices dynamiques\./);
  assert.match(html,/id="papRenfoHelpCommonDynamicBasis">Détermine si un exercice dynamique utilise la durée seule/);
  assert.match(html,/id="papRenfoHelpCommonRestReps">Temps facultatif à l’intérieur d’une série, entre deux répétitions dynamiques/);
  assert.match(html,/La durée de base s’applique aux exercices statiques et aux exercices dynamiques chronométrés\./);
  assert.match(html,/En « Durée \+ répétitions », les mouvements et leurs pauses éventuelles sont compris dans la durée totale\./);
  assert.equal(count('id="papRenfoHelpCommonDose"'),1);
  assert.match(html,/data-pv-help="papRenfoHelpCommonDose"/);
  assert.doesNotMatch(html,/pv-dose-common-contract/);
});

test('Un champ commun inapplicable ne disparaît que dans le mode Progressif',()=>{
  assert.doesNotMatch(html,/#papStrengthV19 \.pv-field\[data-pap-inapplicable\]\{display:none!important\}/);
  assert.match(html,/#papStrengthV19:is\(\.pv-progression-active,\.pv-progression-detailed\) \.pv-field\[data-pap-inapplicable\]\{display:none!important\}/);
});

test('Les champs communs étroits peuvent se réduire et leurs libellés revenir à la ligne',()=>{
  assert.match(html,/:is\(\.pv-dose-grid-common,\.pv-dose-grid-rest\)>\.pv-field\{min-width:0\}/);
  assert.match(html,/>\.pv-field>label\{min-width:0;max-width:100%;white-space:normal;overflow-wrap:anywhere\}/);
  assert.match(html,/Durée de base \(s\)/);
  assert.match(html,/Mode dynamique/);
});

test('L’estimation de trois secondes reste un repère non enregistré',()=>{
  assert.match(html,/const repetitionsRenseignees=/);
  assert.match(html,/const estimationActive=mode!=='iso'&&!legacy&&repetitionsRenseignees/);
  assert.match(html,/estimation de calcul : '.+PAP_RENFO_ESTIMATED_REP_SECONDS.+non prescrite/);
  assert.match(html,/papRenfoRepDurationOptions\(papRenfoDoseValue\(item,key\)\)/);
  assert.match(html,/PAP_RENFO_REP_DURATION_OPTIONS=\['1','2','3','5','10','15','20','25','30','45','60'\]/);
  assert.doesNotMatch(html,/placeholder="3"/);
});

test('Le dynamique propose un arbitrage compact commun et individuel',()=>{
  assert.match(html,/Aide : mode de dosage dynamique/);
  assert.match(html,/option\('duration','Durée seule'/);
  assert.match(html,/option\('reps','Répétitions seules'/);
  assert.match(html,/option\('duration_reps','Durée \+ répétitions'/);
  assert.match(html,/papRenfoArbitrageDynamiqueCommunRequis/);
  assert.match(model,/function papRenfoEtatDosageDynamiqueCommun/);
  assert.match(model,/\['reps','duration_reps'\]\.includes\(c\.dynamicBasis\)/);
  assert.equal(count('id="papRenfoCommonDynamicBasisHint"'),0);
  assert.doesNotMatch(html,/hint\.textContent=requis/);
  assert.match(html,/const repetitionsSeules=etat\.mode==='dyn'/);
  assert.match(html,/papRenfoCommonRepDurationWrap'\)\.hidden=!repetitionsSeules/);
  assert.match(html,/papRenfoCommonRestRepsWrap'\)\.hidden=!repetitionsSeules/);
});

test('Les champs durée et répétitions restent visibles dans le détail dynamique',()=>{
  assert.match(html,/dynamiqueSimple\?papRenfoDoseField\(item,index,'baseDuration'/);
  assert.match(html,/dynamiqueSimple\?papRenfoDoseField\(item,index,'reps'/);
  assert.match(html,/disabled aria-disabled="true"/);
  assert.match(html,/Les répétitions sont à réaliser pendant la durée indiquée\./);
});

test('Le détail dynamique reste compact sans ancien champ Effort tempo',()=>{
  assert.doesNotMatch(html,/papRenfoDoseField\(item,index,'effort','Effort \/ tempo'/);
  const editor=html.slice(html.indexOf('function renderPapRenfoDoseEditor'),html.indexOf('function papRenfoSecondsToParts'));
  assert.ok(editor.indexOf("'loadDetail'")<editor.indexOf("'reps','Répétitions'"));
  assert.match(html,/id="papRenfoHelpRepDuration" class="pv-help">Durée estimée d’un mouvement dynamique\./);
  assert.match(html,/id="papRenfoHelpDetailRestReps" class="pv-help">Temps facultatif à l’intérieur d’une série, entre deux répétitions ou maintiens répétés/);
  assert.match(html,/data-pv-help="papRenfoHelpRepDuration"/);
  assert.match(html,/data-pv-help="papRenfoHelpDetailRestReps"/);
  assert.match(html,/Récup\. entre rép\. \(s\)/);
  assert.doesNotMatch(html,/3 s estimées si vide/);
  assert.match(html,/Préciser \(charge, matériel…\)/);
  assert.match(html,/>Dosage dynamique<\/label>/);
  assert.match(html,/Durée dose base \(s\)/);
  assert.doesNotMatch(html,/Mode de dosage dynamique<\/label>/);
  assert.match(html,/#papStrengthV19 \.pv-dose-editor>\.pv-field>label \.pv-assist[^}]+display:inline-flex/);
});

test('Le statique simple affiche la durée sans répétitions internes',()=>{
  assert.match(html,/Durée du maintien réalisé lors d’un passage\./);
  assert.match(html,/papRenfoDoseReps\(mode\).*'Répétitions'/);
  assert.match(html,/mode==='iso_repete'\?'Nombre de maintiens \(ancien dosage\)'/);
  assert.match(html,/Statique — ancien maintien répété/);
});

test('Un ancien maintien répété peut être remplacé explicitement par le statique simple',()=>{
  assert.match(html,/mode==='iso_repete'\?'<option value="iso_repete" selected>/);
  assert.doesNotMatch(html,/next==='iso'&&\['iso','iso_repete'\]\.includes\(old\)/);
});

test('Les anciennes durées communes restent visibles mais ne sont pas réappliquées',()=>{
  assert.equal(count('id="papRenfoLegacyCommonDose"'),1);
  assert.match(html,/Ancien dosage commun conservé/);
  assert.match(model,/if\(papRenfoModeDureeBase\(mode\)\)v\.baseDuration=c\.baseDuration;/);
  assert.match(model,/if\(mode==='dyn'&&!legacy\)\{v\.repDuration=c\.repDuration;v\.restReps=c\.restReps;\}/);
  assert.doesNotMatch(model,/mode==='iso'\?c\.hold:c\.timedDuration/);
  assert.doesNotMatch(model,/mode==='iso_repete'\)v\.restReps=c\.restReps/);
});


test('Le surlignage du mode dynamique dépend du dosage commun, même avant le choix des exercices',()=>{
  const vm=require('node:vm');
  const debut=html.indexOf('  function papRenfoSyncCommonDynamicBasis('),fin=html.indexOf('  function papRenfoConfigurerOrganisationUX(',debut);
  const modelDebut=model.indexOf('function papRenfoEtatDosageDynamiqueCommun('),modelFin=model.indexOf('function papRenfoLireDureeBase(',modelDebut);
  const attrs=new Map(),select={querySelector:()=>({}),toggleAttribute:(k,v)=>v?attrs.set(k,''):attrs.delete(k),setAttribute:(k,v)=>attrs.set(k,v)};
  const nodes={papRenfoCommonDynamicBasis:select,papRenfoCommonRepDurationWrap:{},papRenfoCommonRestRepsWrap:{}};
  const ctx=vm.createContext({$:id=>nodes[id]});
  vm.runInContext(model.slice(modelDebut,modelFin)+html.slice(debut,fin),ctx);
  const show=dosageCommun=>ctx.papRenfoSyncCommonDynamicBasis({dosageCommun,exercices:[]});
  show({baseDuration:'20'});assert.equal(attrs.has('data-pap-correction-manquante'),false);assert.equal(select.disabled,true);
  show({baseDuration:'20',reps:'8'});assert.equal(attrs.has('data-pap-correction-manquante'),true);assert.equal(attrs.get('aria-invalid'),'true');assert.equal(select.disabled,false);
  for(const dynamicBasis of ['reps','duration_reps']){show({baseDuration:'20',reps:'8',dynamicBasis});assert.equal(attrs.has('data-pap-correction-manquante'),false);assert.equal(attrs.get('aria-invalid'),'false');}
  show({reps:'8'});assert.equal(attrs.has('data-pap-correction-manquante'),false);assert.equal(select.value,'reps');
});

console.log(`\n${pass} contrôles DOM/source réussis, ${fail} échec(s)`);
if(fail)process.exit(1);
