import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)('playwright');
const root=new URL(process.env.PAP_TEST_URL||'http://127.0.0.1:8787/');
const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined,args:['--no-sandbox']});
try {
 for(const width of [1054,390]){
  const context=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block'});
  const page=await context.newPage();const L=s=>page.locator(s),click=id=>L('#'+id).click();
  const select=(name,value)=>L('input[name="'+name+'"][value="'+value+'"]').check();
  await page.goto(new URL('medecin/generateur-crc/',root).href);
  await click('papFullModeBtn');
  const fields=L('#papP21StageFields'),quick=L('#papP21StageQuickSummary');
  assert.equal(await fields.isVisible(),false);
  await select('niveau_actuel','inactif');
  assert.equal(await fields.isVisible(),true);assert.equal(await quick.innerText(),'Stade : Non déterminé');
  await select('augmentation_deja_engagee','non');await select('ap_envisagee','non');await select('ap_6_mois','oui');
  assert.equal(await quick.innerText(),'Stade : Intention');
  const heading=quick.locator('xpath=../h2');
  assert.notEqual(await quick.evaluate(e=>getComputedStyle(e).color),await heading.evaluate(e=>getComputedStyle(e).color));
  assert.equal(await quick.evaluate(e=>getComputedStyle(e).fontWeight),'400');
  if(width===1054){const a=await heading.boundingBox(),b=await quick.boundingBox();assert.ok(b.x>a.x+a.width&&b.y<a.y+a.height&&b.y+b.height>a.y,'Titre et stade sur une ligne');}
  assert.equal(await fields.locator('xpath=..').getAttribute('id'),'papQuickMotivationDetail');
  const questions=fields.locator('.pap-motivation-question-row > span:visible'),labels=fields.locator('.pap-motivation-question-row > label:visible');
  assert.equal(await questions.count(),3);assert.equal(await labels.count(),6);
  const x=await questions.evaluateAll(e=>e.map(n=>n.getBoundingClientRect().x));
  assert.ok(x.every(v=>Math.abs(v-x[0])<1),'Questions alignées');
  const lx=await labels.evaluateAll(e=>e.map(n=>n.getBoundingClientRect().x));
  assert.ok(lx.every((v,i)=>Math.abs(v-lx[i%2])<1),'Oui/Non alignés');
  const overflow=await fields.evaluate(e=>e.scrollWidth-e.clientWidth);assert.ok(overflow<=1,'Pas de débordement');
  assert.equal(await questions.first().evaluate(e=>getComputedStyle(e).fontWeight),'400');
  await click('papQuickModeBtn');
  assert.equal(await fields.isVisible(),false);assert.equal(await quick.isVisible(),true);assert.equal(await quick.innerText(),'Stade : Intention');
  await click('papQuickApDetailsToggle');assert.equal(await fields.isVisible(),false);
  await click('papQuickMotivationToggle');assert.equal(await fields.isVisible(),true);assert.equal(await quick.isVisible(),true);
  const detail=L('#papQuickMotivationDetail');
  assert.equal(await detail.evaluate(e=>getComputedStyle(e).marginTop),'4px');
  const toggleRect=await L('#papQuickMotivationToggle').boundingBox(),detailRect=await detail.boundingBox();
  assert.ok(detailRect.y-toggleRect.y-toggleRect.height>=4,'Espace visible sous Masquer');
  assert.equal(await L('input[name="ap_6_mois"][value="oui"]').isChecked(),true);
  await click('papQuickApDetailsToggle');assert.equal(await fields.isVisible(),true);
  await click('papQuickMotivationToggle');assert.equal(await quick.isVisible(),true);
  await click('papFullModeBtn');assert.equal(await fields.isVisible(),true);assert.equal(await quick.isVisible(),true);
  await select('niveau_actuel','actif');assert.equal(await questions.count(),1);
  await select('actif_depuis','moins_6_mois');assert.equal(await quick.innerText(),'Stade : Action');
  assert.equal(await L('#papP21Open').innerText(),'Évaluer par questionnaire');
  await click('papP21Open');
  await L('[data-pap-p21-question="q1"][data-pap-p21-value="4"]').click();
  await L('[data-pap-p21-question="q2"][data-pap-p21-value="0"]').click();
  await click('papP21Apply');
  assert.equal(await L('#papP21Open').innerText(),'Revoir le questionnaire');
  await page.evaluate(()=>document.getElementById('consultationForm').reset());
  assert.equal(await L('#papP21Open').innerText(),'Évaluer par questionnaire');
  assert.equal(await fields.isVisible(),false);
  assert.equal(await quick.isVisible(),false);
  await context.close();console.log('R7 médecin : '+width+'px, rapide/complet, alignements et état OK');
 }
} finally {await browser.close();}
