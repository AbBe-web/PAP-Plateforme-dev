'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),read=f=>fs.readFileSync(path.join(root,f),'utf8').replace(/\r\n/g,'\n');
const c=vm.createContext({structuredClone,window:{},document:{querySelector(){return null},querySelectorAll(){return []}},buildPathoPlainText(){return ''}});
for(const f of ['prescriptionModel.js','prescriptionUtils.js','prescriptionProgressionModel.js','prescriptionProgressionEngine.js','prescriptionProgressionProjection.js','prescriptionRenderer.js'])vm.runInContext(read('core/'+f),c);
const html=read('medecin/generateur-crc/index.html');
vm.runInContext(html.match(/const PAP_RENFO_V19_EXERCISES = Object.freeze\(\[.*\]\);/)[0],c);
const make=cat=>{const m=c.createPrescriptionModel();m[cat]=cat==='renforcement'?c.papRenfoCreerEtatCanonique():cat==='souplesse'?c.papSouplesseCreerEtatCanonique():c.papEquilibreCreerEtatCanonique();return m;};
const project=(m,cat)=>{c.prescriptionModel=m;return m.activites=c[cat==='renforcement'?'papRenfoProjeterPrescription':cat==='souplesse'?'papSouplesseProjeterPrescription':'papEquilibreProjeterPrescription'](m[cat]).activites;};
const doc=(m,cat,ordonnance=false)=>{project(m,cat);const d=c.papMusculoSyntheseDocument(m,cat,{ordonnance});return d?c.papSyntheseTexte(d):'';};
const tests=[];
function test(l,f){f();tests.push(l);console.log('OK '+l);}
function ready(cat){const m=make(cat),r=m[cat],s=r.seances[0];if(cat==='renforcement')c.papRenfoModifierSeance(r,s.id,{frequence:{source:'seance',valeur:'2'},duree:{source:'seance',valeur:'30'},zones:['MI','MS','Tronc'],intensite:'Modérée'});else{const edit=cat==='souplesse'?c.papSouplesseModifier:c.papEquilibreModifier;edit(r,'frequence','2',s.id);edit(r,'duree','30',s.id);assert.ok((cat==='souplesse'?c.papSouplesseRetenir:c.papEquilibreRetenir)(r,s.id).ok);}return {m,r,s};}
for(const cat of ['renforcement','souplesse','equilibre']){
 test(cat+' — projection initiale, sans titre facultatif, parité, pureté',()=>{const {m,r,s}=ready(cat);s.nom='Titre non prescriptif';const a=JSON.stringify(r),t=doc(m,cat);assert.match(t,/1 h par semaine, avec 2 séances de 30 min par semaine/);assert.doesNotMatch(t,/Titre non prescriptif/);assert.equal(JSON.stringify(r),a);assert.ok(c.generatePrescriptionCRC(m).includes(t.replace(/\.$/,'')));assert.ok(c.generatePrescriptionPlainText(m).includes(doc(m,cat,true)));assert.ok(c.generatePrescriptionDPI(m).includes(doc(m,cat,true)));assert.ok(c.generatePrescriptionPatient(m).includes('2 séances de 30 min par semaine'));});
 test(cat+' — progression : brouillon, retenue objectifs, calendrier validé et invalidation',()=>{const {m,r,s}=ready(cat),ref={seanceId:s.id,parametre:'seance.duree'},h={valeur:6,unite:'semaines'};
 if(cat==='renforcement'){c.papProgressionHorizon(r,h);c.papProgressionModifierCibles(r,[{reference:ref,choix:{methode:'cible',cible:45}}]);assert.doesNotMatch(doc(m,cat,true),/45 min/);c.papProgressionRetenirObjectifs(r,s.id);assert.match(doc(m,cat),/30 min → 45 min/);const g=c.papRenfoProgressionCalculerCalendrier(r,s.id);assert.ok(g.ok,JSON.stringify(g));c.papProgressionPublierCalendrier(r,s.id,g.contexte,g.semaines,g.lignes);assert.doesNotMatch(doc(m,cat,true),/S1 :/);c.papRenfoProgressionRetenirCalendrier(r,s.id);}
 else{c.papProgressionHorizon(r,h,c.papSouplesseEstCanonique);c.papSouplesseProgressionModifierCible(r,ref,45,2);assert.doesNotMatch(doc(m,cat,true),/45 min/);assert.ok(c.papSouplesseProgressionCalculerPlan(r).ok);assert.doesNotMatch(doc(m,cat,true),/S1 :/);c.papSouplesseProgressionRetenirCalendrier(r,s.id);}
 const t=doc(m,cat,true);assert.match(t,/Progression validée sur 6 semaines/);assert.match(t,/volume hebdomadaire final retenu : 1 h 30/);assert.doesNotMatch(t,/S[1-6] :/);assert.match(t,/durée de séance : 30 min → 45 min/);assert.doesNotMatch(doc(m,cat),/S1 :/);console.log(t);
 if(cat==='renforcement'){c.papProgressionModifierCibles(r,[{reference:ref,choix:{methode:'cible',cible:50}}]);}else c.papSouplesseProgressionModifierCible(r,ref,50,2);assert.doesNotMatch(doc(m,cat,true),/S1 :|Progression validée/);
 });
}
test('Renforcement détaillé : vrai catalogue, circuit, 4 exercices et durée retenue',()=>{const{m,r,s}=ready('renforcement');c.papRenfoModifierSeance(r,s.id,{organisation:{format:'circuit_enchaine',rounds:'2',series:'4',restRounds:'120',restSeries:'30',restEx:'10',warmup:'5'},exercices:['RM-01','RM-15','RM-19','RM-32'].map(id=>({id,dosage:{mode:id==='RM-32'?'iso':'dyn_duree',baseDuration:'30',restReps:'0'}}))});const a=c.papRenfoArbitrageDuree(r,s.id);if(a.requis||a.ecart)c.papRenfoAccepterDureeSouhaitee(r,s.id);const v=c.papRenfoRetenirSeance(r,s.id);assert.ok(v.retenue,JSON.stringify(v));const t=doc(m,'renforcement');console.log(t);assert.match(t,/circuit de 2 tours, 4 séries par tour, 4 exercices \(assis-debout sur chaise, élévation sur pointes de pieds, pompes classiques, planche avant\)/);});
test('Renforcement plusieurs séances, total des retenues et absence des brouillons',()=>{const{m,r,s}=ready('renforcement');c.papRenfoModifierSeance(r,s.id,{zones:['MI'],type:'Élastiques',intensite:''});assert.ok(c.papRenfoRetenirSeance(r,s.id).retenue);const b=c.papRenfoCreerSeance(r);c.papRenfoModifierSeance(r,b.id,{frequence:{source:'seance',valeur:'1'},duree:{source:'seance',valeur:'30'},zones:['MS','Tronc'],type:'Poids du corps'});assert.match(doc(m,'renforcement'),/1 h par semaine/);assert.doesNotMatch(doc(m,'renforcement'),/poids du corps/);assert.ok(c.papRenfoRetenirSeance(r,b.id).retenue);assert.match(doc(m,'renforcement'),/1 h 30 par semaine/);assert.match(doc(m,'renforcement'),/au poids du corps/);});
test('Souplesse et équilibre : objectif et précautions sans fréquence fictive',()=>{for(const cat of ['souplesse','equilibre']){const m=make(cat),r=m[cat],s=r.seances[0],edit=cat==='souplesse'?c.papSouplesseModifier:c.papEquilibreModifier;edit(r,'duree','15',s.id);edit(r,'notes','Adapter <test>',s.id);assert.ok((cat==='souplesse'?c.papSouplesseRetenir:c.papEquilibreRetenir)(r,s.id).ok);const t=doc(m,cat);assert.match(t,/séances de 15 min/);assert.doesNotMatch(t,/par semaine|0 séances/);assert.match(t,/Adapter <test>/);assert.match(c.generatePrescriptionPatient(m),/Adapter &lt;test&gt;/);}});
test('Quatre composantes dans un CR, une seule rubrique de chaque',()=>{const m=make('renforcement');for(const cat of ['renforcement','souplesse','equilibre']){const x=ready(cat);m[cat]=x.r;project(x.m,cat);m.activites.push(...x.m.activites);}const e=m.endurance.seances[0];Object.assign(e,{frequence:'2',duree:'20'});e.blocs[0].activites[0].nom='Marche';m.activites.unshift(...c.papEnduranceProjeterPrescription(m.endurance).activites);c.prescriptionModel=m;const t=c.generatePrescriptionCRC(m,{structure:true});for(const x of ['Endurance','Renforcement musculaire','Souplesse et mobilité','Équilibre et coordination'])assert.equal(t.split(x).length-1,1);});
test('Retouche de calendrier : non publiée avant validation, CR et ordonnance concordants après validation',()=>{for(const cat of ['renforcement','souplesse','equilibre']){const{m,r,s}=ready(cat),ref={seanceId:s.id,parametre:'seance.duree'},h={valeur:6,unite:'semaines'};if(cat==='renforcement'){c.papProgressionHorizon(r,h);c.papProgressionModifierCibles(r,[{reference:ref,choix:{methode:'cible',cible:45}}]);const g=c.papRenfoProgressionCalculerCalendrier(r,s.id);assert.ok(g.ok);c.papProgressionPublierCalendrier(r,s.id,g.contexte,g.semaines,g.lignes);c.papProgressionModifierRetouche(r,s.id,ref,3,35);assert.doesNotMatch(doc(m,cat,true),/S3 : 35 min/);c.papRenfoProgressionRetenirCalendrier(r,s.id);}else{c.papProgressionHorizon(r,h,c.papSouplesseEstCanonique);c.papSouplesseProgressionModifierCible(r,ref,45,2);assert.ok(c.papSouplesseProgressionCalculerPlan(r).ok);c.papSouplesseProgressionModifierRetouche(r,s.id,ref,3,35);assert.doesNotMatch(doc(m,cat,true),/S3 : 35 min/);c.papSouplesseProgressionRetenirCalendrier(r,s.id);}assert.match(doc(m,cat,true),/S3 : 35 min/);assert.doesNotMatch(doc(m,cat,true),/S1 :|S2 :|S4 :|S5 :|S6 :/);assert.match(doc(m,cat),/S3 : 35 min/);}});
test('Renforcement : fréquence compacte, calendrier complet préservé dans la signature',()=>{
 const {m,r,s}=ready('renforcement'),ref={seanceId:s.id,parametre:'seance.frequence'};
 c.papProgressionHorizon(r,{valeur:6,unite:'semaines'});
 c.papProgressionModifierCibles(r,[{reference:ref,choix:{methode:'cible',cible:3}}]);
 const g=c.papRenfoProgressionCalculerCalendrier(r,s.id);assert.ok(g.ok,JSON.stringify(g));
 c.papProgressionPublierCalendrier(r,s.id,g.contexte,g.semaines,g.lignes);
 c.papRenfoProgressionRetenirCalendrier(r,s.id);
 const t=doc(m,'renforcement',true);
 assert.match(t,/2 → 3 séances\/sem/);
 assert.match(t,/volume hebdomadaire final retenu : 1 h 30/);
 assert.doesNotMatch(t,/S[1-6] :/);
 assert.match(c.papMusculoSignatureSortie(r,'renforcement'),/S6 : 3 séances\/sem/);
});
// R4 : la dose commune n'est résumée qu'en cas d'identité réelle.
function setupSeriesSM({departs=[4,4,4],cibles=[8,8,8],debuts=[2,2,2],retouche=false,objectifsSeuls=false}={}){
 const m=make('souplesse'),r=m.souplesse,s=r.seances[0];
 c.papSouplesseModifier(r,'frequence','3',s.id);
 c.papSouplesseModifier(r,'zones',['MI','MS','Tronc'],s.id);
 for(const [k,v] of [['Format','successive'],['Cycles','1'],['TransitionSec','10']])c.papSouplesseModifierDosage(r,s.id,k,v);
 const refs=['SM-02','SM-09','SM-12'].map((id,i)=>{
  const e=c.papSouplesseAjouterExercice(r,s.id,id);
  for(const [k,v] of [['series',String(departs[i])],['timedDuration','30'],['rest','30'],['dynamicBasis','duration']])c.papSouplesseModifierExercice(r,s.id,e.occurrenceId,k,v);
  return {seanceId:s.id,occurrenceId:e.occurrenceId,parametre:'exercice.series'};
 });
 assert.ok(c.papSouplesseRetenir(r,s.id).ok);
 c.papProgressionHorizon(r,{valeur:6,unite:'semaines'},c.papSouplesseEstCanonique);
 c.papSouplesseProgressionModifierCible(r,{seanceId:s.id,parametre:'seance.frequence'},4,2);
 refs.forEach((ref,i)=>{if(cibles[i]!=null)c.papSouplesseProgressionModifierCible(r,ref,cibles[i],debuts[i]);});
 if(objectifsSeuls)c.papSouplesseProgressionRetenirObjectifs(r,[s.id]);
 else{
  const result=c.papSouplesseProgressionCalculerPlan(r);assert.ok(result.ok,JSON.stringify(result));
  if(retouche)c.papSouplesseProgressionModifierRetouche(r,s.id,refs[1],3,7);
  assert.ok(c.papSouplesseProgressionRetenirCalendrier(r,s.id));
 }
 project(m,'souplesse');
 return {m,r,s,refs};
}
function textesSM(m){return [c.generatePrescriptionCRC(m),c.generatePrescriptionPatient(m),c.generatePrescriptionPlainText(m),c.generatePrescriptionDPI(m)];}
test('R4 — cas utilisateur exact : trois exercices, 4 → 8, groupés dans les quatre sorties',()=>{
 const {m,r}=setupSeriesSM(),snap=JSON.stringify(m);
 const attendu='Progression validée sur 6 semaines (volume hebdomadaire final retenu : 1 h 31) : séances/semaine : 3 → 4 ; séries : 4 → 8 ; durée de séance : 11 min → 23 min.';
 for(const t of textesSM(m)){assert.ok(t.includes(attendu),t);assert.doesNotMatch(t,/séries \(/);}
 assert.equal(JSON.stringify(m),snap);
 assert.match(c.papMusculoSignatureSortie(r,'souplesse'),/séries \(Chat-vache\).*S6 : 8/);
});
for(const [label,opts,n] of [
 ['sous-ensemble', {cibles:[8,8,null]},2],
 ['cibles différentes', {cibles:[8,7,8]},3],
 ['départs différents', {departs:[4,3,4]},3],
 ['échéances différentes', {debuts:[2,3,2]},3],
 ['retouche individuelle', {retouche:true},3]
])test('R4 — ne groupe pas : '+label,()=>{
 const {m}=setupSeriesSM(opts);
 for(const t of textesSM(m)){assert.equal((t.match(/séries \(/g)||[]).length,n,t);assert.doesNotMatch(t,/; séries :/);if(opts.retouche)assert.match(t,/S3 : 7/);}
});
test('R4 — objectifs seuls groupés sans annoncer de calendrier validé',()=>{
 const {m}=setupSeriesSM({objectifsSeuls:true});
 for(const t of textesSM(m)){assert.match(t,/séries : 4 → 8/);assert.match(t,/sans calendrier validé/);assert.doesNotMatch(t,/Progression validée|séries \(/);}
});
console.log(tests.length+' contrôles documentaires R/SM/EQ P17 OK.');
