'use strict';
// Réception P17 : captures reproduites avec les véritables états et projecteurs
// de l'interface, le script chargé par index.html et la fonction CR de l'index.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),read=f=>fs.readFileSync(path.join(root,f),'utf8').replace(/\r\n/g,'\n');
const html=read('medecin/generateur-crc/index.html');
const c=vm.createContext({structuredClone,window:{},document:{querySelector(){return null},querySelectorAll(){return []}},buildPathoPlainText(){return ''},markPrescriptionDirty(){}});
const scripts=[...html.matchAll(/<script src="\.\.\/\.\.\/core\/(prescription[^"]+)"><\/script>/g)].map(x=>x[1]);
assert.ok(scripts.includes('prescriptionRenderer.js?v=p17-rsmeq-r4'));
for(const src of scripts)vm.runInContext(read('core/'+src.split('?')[0]),c,{filename:src});
const fragment=(start,end)=>{const a=html.indexOf(start),b=html.indexOf(end,a);assert.ok(a>=0&&b>a);return html.slice(a,b);};
vm.runInContext('let prescriptionModel=createPrescriptionModel();',c);
vm.runInContext(html.match(/const PAP_RENFO_V19_EXERCISES = Object.freeze\(\[.*\]\);/)[0],c);
vm.runInContext(fragment('function papRenfoState() {','// Contrôleur de choix multiples'),c);
for(const nom of ['papSouplesseState','papEquilibreState'])vm.runInContext(html.match(new RegExp('function '+nom+'\\(\\)\\{[^\\n]*\\}'))[0],c);
vm.runInContext(fragment('    function buildPrescription(model, clinicalContext = null, {structure=false}={}) {','// =====================================\n// OBJECTIFS'),c);
const m=vm.runInContext('prescriptionModel',c),r=c.papRenfoState(),s=r.seances[0],sm=c.papSouplesseState(),ss=sm.seances[0];
c.papRenfoModifierSeance(r,s.id,{frequence:{source:'seance',valeur:'2'},duree:{source:'seance',valeur:''},zones:['MI','MS','Tronc'],jours:['mar','jeu'],organisation:{format:'circuit_enchaine',rounds:'2',series:'4',restRounds:'120',restSeries:'30',restEx:'10',warmup:'5'},exercices:['RM-01','RM-15','RM-19','RM-32'].map(id=>({id,dosage:{mode:id==='RM-32'?'iso':'dyn_duree',baseDuration:'30',restReps:'0'}}))});
assert.ok(c.papRenfoRetenirSeance(r,s.id).retenue);
assert.equal(c.papRenfoDureePourProjection(r,s.id).secondes,1800);
c.papProgressionHorizon(r,{valeur:6,unite:'semaines'});
const ref={seanceId:s.id,parametre:'organisation.series'};
c.papProgressionModifierCibles(r,[{reference:ref,choix:{methode:'cible',cible:6}}]);
const g=c.papRenfoProgressionCalculerCalendrier(r,s.id);assert.ok(g.ok,JSON.stringify(g));
c.papProgressionPublierCalendrier(r,s.id,g.contexte,g.semaines,g.lignes);
c.papRenfoProgressionRetenirCalendrier(r,s.id,{dureeCalculee:true});
for(const [k,v] of [['frequence','3'],['type','yogo, mobilité douce'],['zones',['MI','MS','Tronc']],['jours',['lun','mer','ven']]])c.papSouplesseModifier(sm,k,v,ss.id);
for(const [k,v] of [['Format','successive'],['Cycles','1'],['TransitionSec','10'],['Warmup','5']])c.papSouplesseModifierDosage(sm,ss.id,k,v);
for(const id of ['SM-02','SM-04','SM-09','SM-12']){
  const e=c.papSouplesseAjouterExercice(sm,ss.id,id);
  for(const [k,v] of [['series','2'],['timedDuration','30'],['rest','30'],['dynamicBasis','duration']])c.papSouplesseModifierExercice(sm,ss.id,e.occurrenceId,k,v);
}
assert.ok(c.papSouplesseRetenir(sm,ss.id).ok);
assert.equal(c.papSouplesseDureePourProjection(sm,ss.id).secondes,690);
for(const [state,seance] of [[sm,ss]]){
 c.papProgressionHorizon(state,{valeur:6,unite:'semaines'},c.papSouplesseEstCanonique);
 c.papSouplesseProgressionModifierCible(state,{seanceId:seance.id,parametre:'seance.frequence'},5,2);
 for(const e of seance.exercices)c.papSouplesseProgressionModifierCible(state,{seanceId:seance.id,parametre:'exercice.series',occurrenceId:e.occurrenceId},4,2);
 assert.ok(c.papSouplesseProgressionCalculerPlan(state).ok);
 c.papSouplesseProgressionRetenirCalendrier(state,seance.id);
}
const end=m.endurance,es=end.seances[0];Object.assign(es,{frequence:'2',duree:'45',intensite:'moderee',modeEffort:'continu',jours:['sam','dim']});es.blocs[0].activites[0].nom='Marche';
const velo=c.papEnduranceSeanceNeuve(end);Object.assign(velo,{frequence:'5',duree:'30',intensite:'moderee',modeEffort:'continu',repartition:true,foisJour:'2',jours:['lun','mar','mer','jeu','ven']});velo.blocs[0].activites[0].nom='Vélo';end.seances.push(velo);for(const q of end.seances)assert.ok(c.papEnduranceRetenirSeance(end,q.id));
c.papEnduranceProgressionHorizon(end,{valeur:6,unite:'semaines'});c.papEnduranceProgressionRetenirMaintien(end,es.id);c.papEnduranceProgressionModifierCible(end,{seanceId:velo.id,parametre:'duree'},45);c.papEnduranceCalendrierCalculer(end,'conserver');c.papEnduranceCalendrierRetenir(end);
const eq=c.papEquilibreState(),qs=eq.seances[0];c.papEquilibreModifier(eq,'frequence','2',qs.id);c.papEquilibreModifier(eq,'duree','15',qs.id);assert.ok(c.papEquilibreRetenir(eq,qs.id).ok);
c.papProgressionHorizon(eq,{valeur:6,unite:'semaines'},c.papSouplesseEstCanonique);
c.papSouplesseProgressionModifierCible(eq,{seanceId:qs.id,parametre:'seance.frequence'},3,2);
assert.ok(c.papSouplesseProgressionCalculerPlan(eq).ok);
c.papSouplesseProgressionRetenirCalendrier(eq,qs.id);
// Bloc de projection extrait à l'identique du parcours clinique.
vm.runInContext('prescriptionModel.activites=[];const enduranceProjection=papEnduranceProjeterPrescription(prescriptionModel.endurance);'+fragment('if (enduranceProjection.activites.length > 0) {','const pathologies ='),c);
const snap=JSON.stringify(m);
const ordonnance=c.generatePrescriptionPatient(m),cr=c.buildPrescription({context:'medecin',prescription:{fiches_promotion:false}},null,{structure:true});
assert.equal((ordonnance.match(/class="pap-ordonnance-composante"/g)||[]).length,4);
assert.match(ordonnance,/data-pap-document-version="p17-rsmeq-r4"/);
assert.match(ordonnance,/Renforcement musculaire des membres supérieurs, inférieurs et du tronc : <\/strong>1 h par semaine<\/div><div style="margin-left:18px/);
assert.match(ordonnance,/circuit de 2 tours, 4 séries par tour, 4 exercices/);
assert.match(ordonnance,/volume hebdomadaire final retenu : 1 h 24/);
assert.doesNotMatch(ordonnance,/S[1-6] :/);assert.match(ordonnance,/durée de séance : 30 min → 42 min/);
assert.match(cr,/circuit de 2 tours, 4 séries par tour, 4 exercices/);
assert.match(cr,/volume hebdomadaire final retenu : 1 h 24/);
assert.match(cr,/durée de séance : 30 min → 42 min/);
assert.match(cr,/séries par tour : 4 → 6/);
for(const x of [cr,ordonnance]){
 assert.match(x,/35 min par semaine/);
 assert.match(x,/3 séances de 12 min par semaine/);
 assert.match(x,/étirement du mollet contre un mur/);
 assert.match(x,/chat-vache/);
 assert.doesNotMatch(x,/11 min 30 s|34 min 30 s|30 s\/série|repos séries|transition entre exercices : 10 s|échauffement : 5 min/);
}
assert.doesNotMatch(ordonnance,/par semaine, avec/);
assert.match(ordonnance,/Endurance d&#39;intensité modérée : <\/strong>4 h par semaine/);
for(const x of [cr,ordonnance]){assert.match(x,/volume hebdomadaire final retenu : 5 h 15/);assert.match(x,/durée quotidienne : 30 min → 45 min/);assert.match(x,/Pas de progression prévue pour les séances de marche/);}
for(const x of [cr,ordonnance,c.generatePrescriptionPlainText(m),c.generatePrescriptionDPI(m)]){
 assert.match(x,/séances\/semaine : 3 → 5/);
 assert.match(x,/séries : 2 → 4/);
 assert.doesNotMatch(x,/séries \(/);
 assert.match(x,/séances\/semaine : 2 → 3/);
 assert.doesNotMatch(x,/S[1-6] :/);
}
assert.equal(JSON.stringify(m),snap);
if(process.env.PAP_TEST_MODEL)fs.writeFileSync(process.env.PAP_TEST_MODEL,snap);
console.log('ORDONNANCE:',ordonnance);
console.log('CR:',cr);
console.log('OK : projection réelle index, 4 composantes, renfo 30→42 min, souplesse 690 s arrondie, version et présentation.');
