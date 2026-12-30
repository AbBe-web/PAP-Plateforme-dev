// P21-R3 — navigateur réel, données entièrement fictives, aucune écriture du dépôt.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)('playwright');
import {mkdir} from 'node:fs/promises';
const screenshotDir=process.env.PAP_SCREENSHOTS;
if(screenshotDir)await mkdir(screenshotDir,{recursive:true});
const root=new URL(process.env.PAP_TEST_URL||'http://127.0.0.1:8787/');
const url=new URL('medecin/generateur-crc/',root).href;
const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined,args:['--no-sandbox']});
const fixture={meta:{questionnaire:'GPAQ',format_version:'1.0'},q:'GPAQ',
 questionnaires:{gpaq:{sedentarite:{heures_par_jour:7,minutes_par_jour:30}}},
 resultats:{niveau_activite:'moyennement_actif',pas_moyens_jour_1_mois:6500,met_minutes_semaine:960},
 motivation:{actif_depuis:'oui',importance_eva_0_10:7,confiance_eva_0_10:6,importance_commentaire:'Raison test',confiance_commentaire:'Confiance test'},
 engagement:{activities_past:[{label:'tennis',competition:'oui'}],activities_current:[{label:'marche'}],
 activity_experience_comment:'Vécu test',current_activity_experience_comment:'Pratique test',
 patient_difficulties:'Difficulté test',patient_helpers:'Aide test',
 preferences:{activities:[{label:'vélo'}],intensity:'moderee',settings:['exterieur'],social_modes:['seul']}}};
async function snapshot(page){
 return page.evaluate(()=>{
  const sel=n=>document.querySelector('input[name="'+n+'"]:checked')?.value??null;
  const val=s=>document.querySelector(s)?.value??null;
  const model=buildClinicalModel();
  return {source:sel('questionnaire'),level:sel('niveau_actuel'),stage:getStadeMotivation(),
   branches:['actif_depuis','augmentation_deja_engagee','ap_envisagee','ap_6_mois'].map(sel),
   nonTarget:{
    sed:sel('sedentaire'),hours:val('input[name="heures_assises"]'),steps:val('#nombre_pas'),rcv:sel('rcv'),
    past:val('#activities_past'),current:val('#activities_current'),freins:val('textarea[name="freins"]'),leviers:val('textarea[name="leviers"]'),
    importance:val('input[name="importance_ap"]'),confidence:val('input[name="confiance_ap"]'),
    importanceComment:val('#importance_patient_comment'),confidenceComment:val('#confiance_patient_comment'),
    preferences:model.engagement?.preferences,engagement:model.engagement
   },
   evaluation:model.evaluation,phrase:buildEvaluationAP(model),
   dirty:consultationState.reportDirty,expanded:document.getElementById('papQuickApDetailsToggle').getAttribute('aria-expanded')};
 });
}
const choice=(page,q,v)=>page.locator('[data-pap-p21-question="'+q+'"][data-pap-p21-value="'+v+'"]');
const clickChoice=(page,q,v)=>choice(page,q,v).click();
try{
 for(const [width,mode] of [[1054,'full'],[1054,'quick'],[390,'full'],[390,'quick']]){
  const ctx=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block'});
  const page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(String(e)));page.on('dialog',d=>d.accept());
  await page.goto(url,{waitUntil:'load'});
  await page.locator(mode==='quick'?'#papQuickModeBtn':'#papFullModeBtn').click();
  const open=page.locator('#papP21Open'),dialog=page.locator('#papP21QuestionnaireDialog'),apply=page.locator('#papP21Apply'),notice=page.locator('#papP21MotivationNotice');
  assert.equal(await open.isVisible(),true);assert.equal(await dialog.isVisible(),false);
  const empty=await snapshot(page);
  await open.click();assert.equal(await apply.isDisabled(),true);
  await clickChoice(page,'q1',0);await clickChoice(page,'q2',0);
  assert.match(await page.locator('#papP21Preview').innerText(),/0\/8/);
  assert.deepEqual(await snapshot(page),empty);
  await page.locator('#papP21Cancel').click();
  assert.deepEqual(await snapshot(page),empty);
  // Import existant réel et données hors cible à préserver.
  await page.locator('#importJSONFile').setInputFiles({name:'patient-fictif.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
  await page.waitForFunction(()=>!isImporting&&!isProgrammaticUpdate&&document.querySelector('input[name="questionnaire"][value="GPAQ"]')?.checked&&document.querySelector('input[name="niveau_actuel"][value="moyennement_actif"]')?.checked&&document.querySelector('input[name="actif_depuis"][value="plus_6_mois"]')?.checked);
  // Le CRC étant déjà produit est simulé uniquement pour observer la vraie gestion du dirty-state.
  await page.evaluate(()=>{
   document.querySelector('textarea[name="freins"]').value='Frein médecin';
   document.querySelector('textarea[name="leviers"]').value='Levier médecin';
   document.querySelector('input[name="rcv"][value="modere"]').checked=true;
   consultationState.reportGenerated=true;consultationState.reportDirty=false;
  });
  const first=await snapshot(page);
  assert.equal(first.stage,'consolidation');assert.equal(first.source,'GPAQ');assert.equal(first.level,'moyennement_actif');
  assert.equal(first.nonTarget.hours,'7.5');assert.equal(first.nonTarget.steps,'6500');
  await open.click();assert.equal(await dialog.isVisible(),true);assert.equal(await apply.isDisabled(),true);
  const geom=await dialog.evaluate(e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height,sw:e.scrollWidth,cw:e.clientWidth}});
  assert.ok(geom.x>=0&&geom.x+geom.w<=width+1&&geom.y>=0&&geom.y+geom.h<=901,JSON.stringify(geom));
  assert.ok(geom.sw<=geom.cw+2,JSON.stringify(geom));
  await clickChoice(page,'q1',0);assert.equal(await apply.isDisabled(),true);
  await clickChoice(page,'q2',0);assert.equal(await apply.isEnabled(),true);
  assert.equal(await choice(page,'q1',0).getAttribute('aria-pressed'),'true');
  assert.equal(await notice.isVisible(),true);
  assert.deepEqual(await snapshot(page),first);
  await page.locator('#papP21Cancel').click();assert.equal(await dialog.isVisible(),false);assert.deepEqual(await snapshot(page),first);
  await open.click();assert.equal(await apply.isDisabled(),true);await clickChoice(page,'q1',4);
  await page.keyboard.press('Escape');assert.equal(await dialog.isVisible(),false);assert.deepEqual(await snapshot(page),first);

  // GPAQ moyennement actif → Marshall actif : stade et réponses compatibles restent.
  await open.click();await clickChoice(page,'q1',4);await clickChoice(page,'q2',0);
  assert.match(await page.locator('#papP21Preview').innerText(),/4\/8 — Actif/);
  assert.equal(await notice.isVisible(),false);await apply.click();assert.equal(await dialog.isVisible(),false);
  const active=await snapshot(page);
  assert.equal(active.source,'Marshall');assert.equal(active.level,'actif');assert.equal(active.stage,first.stage);
  assert.deepEqual(active.branches,first.branches);assert.deepEqual(active.nonTarget,first.nonTarget);
  assert.equal(active.dirty,true);assert.equal(active.expanded,first.expanded);
  assert.equal(active.evaluation.questionnaire_source,'Marshall');assert.match(active.phrase,/questionnaire Marshall/);
  assert.match(active.phrase,/6500/);assert.match(active.phrase,/7\.5 heures/);
  if(mode==='quick'&&active.expanded==='false')assert.match(await page.locator('#papP20ApSummary').innerText(),/Questionnaire : Marshall/);
  await open.click();
  assert.equal(await choice(page,'q1',4).getAttribute('aria-pressed'),'true');
  assert.equal(await choice(page,'q2',0).getAttribute('aria-pressed'),'true');
  assert.equal(await apply.isEnabled(),true);
  if(screenshotDir)await page.screenshot({path:screenshotDir+'/'+mode+'-'+width+'-marshall.png'});
  await clickChoice(page,'q1',0);await page.locator('#papP21Cancel').click();
  assert.deepEqual(await snapshot(page),active);
  // Répéter : même résultat retenu, pas de nouveau dirty si les deux champs n'ont pas changé.
  await page.evaluate(()=>{consultationState.reportDirty=false;});
  await open.click();await clickChoice(page,'q1',4);await clickChoice(page,'q2',4);await apply.click();
  assert.equal((await snapshot(page)).dirty,false);
  // Actif → insuffisamment actif : avertissement avant retenue puis seules réponses de stade effacées.
  await open.click();await clickChoice(page,'q1',0);await clickChoice(page,'q2',0);
  assert.equal(await notice.isVisible(),true);assert.match(await notice.innerText(),/stade motivationnel/);
  assert.equal((await snapshot(page)).stage,first.stage);await apply.click();
  const inactive=await snapshot(page);
  assert.equal(inactive.source,'Marshall');assert.equal(inactive.level,'inactif');assert.equal(inactive.stage,null);
  assert.deepEqual(inactive.branches,[null,null,null,null]);assert.deepEqual(inactive.nonTarget,first.nonTarget);
  assert.match(inactive.phrase,/insuffisamment actif/);assert.equal(inactive.dirty,true);
  // Le reste du formulaire reste éditable et respecte son comportement historique.
  if(mode==='quick'&&inactive.expanded==='false')await page.locator('#papQuickApDetailsToggle').click();
  await page.locator('input[name="augmentation_deja_engagee"][value="non"]').check();
  await page.locator('input[name="ap_envisagee"][value="non"]').check();
  await page.locator('input[name="ap_6_mois"][value="oui"]').check();
  const stage=(await snapshot(page)).stage;assert.ok(stage);
  await open.click();await clickChoice(page,'q1',0);await clickChoice(page,'q2',1);await apply.click();
  assert.equal((await snapshot(page)).stage,stage);
  // Révision manuelle : score et source calculée cessent d'être appliqués, dernières réponses retrouvables.
  await page.locator('input[name="niveau_actuel"][value="actif"]').check();
  assert.equal((await snapshot(page)).source,null);
  assert.equal(await page.evaluate(()=>papP21CurrentScore()),null);
  await open.click();
  assert.match(await page.locator('#papP21Previous').innerText(),/résultat non appliqué/);
  assert.equal(await choice(page,'q2',1).getAttribute('aria-pressed'),'true');
  await page.locator('#papP21Cancel').click();
  // Reset clinique volontaire et réouverture de la fenêtre vierge.
  await open.click();await clickChoice(page,'q1',4);
  await page.evaluate(()=>resetFormulaireComplet());assert.equal(await dialog.isVisible(),false);
  await open.click();assert.equal(await apply.isDisabled(),true);await page.locator('#papP21Cancel').click();
  assert.equal((await snapshot(page)).source,null);assert.equal((await snapshot(page)).level,null);
  await open.click();await clickChoice(page,'q1',4);await clickChoice(page,'q2',0);await apply.click();
  await page.locator('#resetConsultationBtnTop').click();
  await page.locator('#confirmResetBtn').click();
  await open.click();assert.equal(await apply.isDisabled(),true);
  await page.locator('#papP21Cancel').click();assert.equal(await page.evaluate(()=>papP21CurrentScore()),null);
  // Réimport : efface les réponses du dernier patient, sans attribuer de score à un import.
  await open.click();await clickChoice(page,'q1',4);await clickChoice(page,'q2',0);await apply.click();
  await page.locator('#importJSONFile').setInputFiles({name:'autre-patient-fictif.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
  await page.waitForFunction(()=>!isImporting&&!isProgrammaticUpdate&&document.querySelector('input[name="questionnaire"][value="GPAQ"]')?.checked);
  assert.equal(await page.evaluate(()=>papP21CurrentScore()),null);
  await open.click();assert.equal(await apply.isDisabled(),true);
  await page.locator('#papP21Cancel').click();
  await page.locator('#papDirectModeBtn').click();assert.equal(await open.isVisible(),false);
  assert.deepEqual(errors,[]);await ctx.close();
  console.log('Marshall médecin / '+mode+' / '+width+' px : accès, annulation, résultat, motivation compatible, changement de catégorie, CR, reset OK');
 }
}finally{await browser.close();}
