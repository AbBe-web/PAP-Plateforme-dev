'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const c=vm.createContext({structuredClone});
for(const p of ['prescriptionModel.js','prescriptionProgressionModel.js','prescriptionProgressionEngine.js'])vm.runInContext(fs.readFileSync(path.join(__dirname,'..','core',p),'utf8'),c);
const e=c.createPrescriptionModel().endurance,s=e.seances[0],ref=parametre=>({seanceId:s.id,parametre}),pas={seanceId:'endurance-pas',parametre:'objectifPas'},mod=(k,v)=>c.papEnduranceModifierDetail(e,s.id,k,v),source=k=>c.papEnduranceProgressionSource(e,ref(k)),target=(k,v,b)=>c.papEnduranceProgressionModifierCible(e,ref(k),v,b);let n=0;
function test(name,fn){fn();n++;console.log('OK '+name);}
test('Lecture pure et départ absent',()=>{let before=JSON.stringify(e);assert.equal(source('duree').etat,'non_renseigne');assert.equal(JSON.stringify(e),before);});
test('Horizon explicite',()=>{c.papEnduranceProgressionHorizon(e,{valeur:6,unite:'semaines'});assert.equal(c.papEnduranceProgressionPlan(e).horizon.valeur,6);});
test('Cible différée et source absente préservée',()=>{target('frequence',4,3);assert.equal(source('frequence').valeur,null);assert.equal(c.papEnduranceProgressionCible(e,ref('frequence')).fenetre.debut,3);target('frequence',5,3);assert.equal(c.papEnduranceProgressionCible(e,ref('frequence')).fenetre.fin,6);});
test('Objectifs seuls sans publication',()=>{let p=JSON.stringify(c.papEnduranceProjeterPrescription(e));c.papEnduranceProgressionRetenir(e,[s.id]);assert.equal(c.papEnduranceProgressionObjectifs(e,s.id).retenus,true);assert.equal(JSON.stringify(c.papEnduranceProjeterPrescription(e)),p);});
test('Continu réparti : total quotidien non multiplié',()=>{mod('frequence','2');mod('duree','20');mod('repartition',true);mod('foisJour','2');assert.equal(c.papEnduranceCalculSeance(s).hebdo,2400);assert.equal(source('foisJour').valeur,2);assert.equal(source('frequence').spec.max,7);assert.equal(source('duree').valeur,20);});
test('Cibles indépendantes de la dose initiale et du nombre de périodes',()=>{target('foisJour',3);target('duree',30);assert.equal(s.foisJour,'2');assert.equal(s.duree,'20');assert.equal(c.papEnduranceCalculSeance(s).hebdo,2400);assert.throws(()=>target('frequence',8));});
test('Pas indépendants',()=>{c.papEnduranceProgressionModifierCible(e,pas,7000,4);assert.equal(c.papEnduranceProgressionSource(e,pas).valeur,null);assert.equal(c.papEnduranceProgressionCible(e,pas).fenetre.debut,4);});
test('Intensité qualitative explicitement datée',()=>{target('intensite','elevee',4);assert.equal(c.papEnduranceProgressionCible(e,ref('intensite')).semaineChangement,4);});
test('Suspension conserve les cibles et ne bloque pas les pas',()=>{c.papEnduranceModifierSynthese(e,'suspendue',true);assert.equal(source('duree').etat,'indisponible');assert.equal(c.papEnduranceProgressionCible(e,ref('duree')).cible,30);assert.ok(c.papEnduranceProgressionSource(e,pas).spec);c.papEnduranceModifierSynthese(e,'suspendue',false);assert.equal(source('duree').valeur,20);});
console.log(`${n} tests OK ; 0 échec. Progressif Continu.`);
