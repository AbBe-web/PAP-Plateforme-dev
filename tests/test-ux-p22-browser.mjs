import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)('playwright');
const url=process.env.PAP_TEST_URL||'http://127.0.0.1:8787/medecin/generateur-crc/';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined,args:['--no-sandbox']});
try {
 for(const width of [1280,768,390]){
  const page=await browser.newPage({viewport:{width,height:900},serviceWorkers:'block'}),errors=[];
  page.on('pageerror',e=>errors.push(String(e)));
  await page.route('**/*',r=>r.request().url().startsWith(new URL(url).origin)?r.continue():r.abort());
  await page.goto(url,{waitUntil:'load'});
  const L=s=>page.locator(s);
  const fullLink=L('#papP22PatientFullLink'),shortLink=L('#papP22PatientShortLink');
  const actions=['#resetConsultationBtnTop','#scanQRBtn','#importJSONBtn'];
  assert.equal(await fullLink.getAttribute('href'),'../../patient/auto-evaluation/');
  assert.equal(await shortLink.getAttribute('href'),'../../patient/auto-evaluation/?parcours=simplifie');
  if(width>=768){
   for(const selectors of [['#papP22PatientFullLink','#papP22PatientShortLink','#papP22PatientPaperLink'],actions]){
    const rects=await Promise.all(selectors.map(s=>L(s).boundingBox()));
    assert.ok(Math.max(...rects.map(r=>r.y))-Math.min(...rects.map(r=>r.y))<=2,JSON.stringify(rects));
   }
  }
  assert.equal(await L('#papP22TopPanel #papP22HelpResources').count(),0);
  const help=L('#papP22HelpResources'),summary=help.locator('summary'),helpLinks=help.locator('.pap-p22-help-links'),show=help.locator('.pap-p22-help-show'),hide=help.locator('.pap-p22-help-hide');
  assert.ok(await helpLinks.isVisible());assert.ok(await show.isHidden());assert.ok(await hide.isVisible());assert.equal(await help.locator('a:visible').count(),3);
  const titleStyle=el=>el.evaluate(e=>{const c=getComputedStyle(e),r=e.getBoundingClientRect();return [c.fontSize,c.fontWeight,c.color,r.x];});
  assert.deepEqual(await titleStyle(help.locator('h2')),await titleStyle(L('#papP22TopPanel h2')));
  assert.deepEqual(await titleStyle(help.locator('h2')),await titleStyle(L('#papP22ConsultationHeading')));
  await summary.focus();await summary.press('Enter');assert.ok(await helpLinks.isHidden());assert.ok(await show.isVisible());assert.ok(await hide.isHidden());
  await summary.press('Enter');assert.equal(await help.locator('a:visible').count(),3);
  assert.ok(await show.isHidden());assert.ok(await hide.isVisible());
  const rects=await help.locator('a').evaluateAll(es=>es.map(e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width}}));
  const grid=await helpLinks.boundingBox();assert.ok(Math.abs(rects[0].x-grid.x)<2);
  if(width>=768){
   assert.ok(Math.max(...rects.map(r=>r.y))-Math.min(...rects.map(r=>r.y))<=2);
   assert.ok(Math.max(...rects.map(r=>r.w))-Math.min(...rects.map(r=>r.w))<=2);
   assert.ok(Math.abs(rects[2].x+rects[2].w-grid.x-grid.width)<2);
  }else{
   assert.ok(rects.every(r=>Math.abs(r.w-grid.width)<2));assert.ok(rects[0].y<rects[1].y&&rects[1].y<rects[2].y);
  }
  await summary.click();assert.ok(await helpLinks.isHidden());assert.ok(await show.isVisible());assert.ok(await hide.isHidden());
  for(const kind of ['Full','Short','Paper']){
   const trigger=L('[data-pap-p22-qr="papP22Patient'+kind+'Link"]');
   await trigger.click();
   assert.ok(await L('#papP22PatientQrDialog').isVisible());
   assert.ok(await L('#papP22PatientQrImage svg').isVisible());
   assert.equal(await L('#papP22PatientQrOpen').evaluate(e=>e.href),await L('#papP22Patient'+kind+'Link').evaluate(e=>e.href));
   assert.equal(await L('#papP22PatientQrLocal').isVisible(),kind!=='Paper'&&new URL(url).hostname==='127.0.0.1');
   await L('#papP22PatientQrClose').click();assert.ok(await L('#papP22PatientQrDialog').isHidden());
  }
  const items=[
   ['#papP20Rowspecific .pap-p20-toggle','#precautionSearchBlock'],
   ['#papP20Rowchronic .pap-p20-toggle','.pathologies-grid'],
   ['#papP20Rowtreatment .pap-p20-toggle','#traitementsActuels'],
   ['#papQuickApDetailsToggle','#activities_current'],
   ['#papQuickMotivationToggle','#papQuickMotivationDetail'],
   ['#papP20GeneralObjectivesToggle','#papP20GeneralObjectivesDetail']
  ];
  const check=async(open,caption)=>{for(const [btn,detail] of items){assert.equal(await L(btn).getAttribute('aria-expanded'),String(open),btn);assert.equal(await L(detail).isVisible(),open,detail);assert.match(await L(btn).innerText(),caption,btn);}};
  assert.equal(await L('body').getAttribute('data-pap-consultation-mode'),'full');
  await check(true,/Masquer/);
  const checkContext=async(open)=>{
   for(const key of ['specific','chronic','treatment']){
    const row=L('#papP20Row'+key);
    assert.ok(await row.locator('.pap-p20-none').isVisible());
    assert.equal(await row.locator('.pap-p20-summary').isVisible(),!open);
   }
   assert.equal(await L('.pap-p20-duplicate-heading:visible').count(),0);
   assert.equal(await L('.pap-p20-return [data-p20-action=return]').count(),0);
  };
  await checkContext(true);
  assert.ok(await L('#papQuickPastPracticeDetail').isVisible());
  await L('#symptomes_checkbox').check();await L('.patho[value=hta]').check();await L('#traitementsActuels').fill('Ramipril');
  await L('#activities_current').fill('Marche');await L('#activities_past').fill('Natation');
  await L('#niveau_inactif').check();await L('input[name=augmentation_deja_engagee][value=non]').check();
  await L('input[name=ap_envisagee][value=non]').check();await L('input[name=ap_6_mois][value=oui]').check();
  await L('textarea[name=leviers]').fill('Marche avec des amis');await L('input[name=objectif_ap][value=reduire_sedentarite]').check();
  const snapshot=()=>page.evaluate(()=>Array.from(document.querySelectorAll('#consultationForm input,#consultationForm textarea,#consultationForm select')).map(e=>[e.id,e.name,e.type,e.value,e.checked,e.disabled]));
  const before=await snapshot(),stage=await L('#papP21StageQuickSummary').innerText();
  for(const [btn,detail] of items){
   await L(btn).click();assert.ok(await L(detail).isHidden(),detail);assert.match(await L(btn).innerText(),/Afficher/);
   await L(btn).click();assert.ok(await L(detail).isVisible(),detail);
  }
  await L('#papQuickPastPracticeToggle').click();assert.ok(await L('#papQuickPastPracticeDetail').isHidden());assert.ok(await L('#papQuickPastPracticeSummary').isVisible());
  await L('#papQuickPastPracticeToggle').click();assert.ok(await L('#papQuickPastPracticeDetail').isVisible());
  for(const [btn] of items)await L(btn).click();await check(false,/Afficher/);await checkContext(false);assert.equal(await L('body').getAttribute('data-pap-consultation-mode'),'full');
  assert.equal(await L('#papP21StageQuickSummary').innerText(),stage);
  for(const id of ['#papP21Open','#symptomes_alert','#papBiologySection','#papP20RcvRow'])assert.ok(await L(id).isVisible(),id);
  assert.match(await L('#papP20Rowtreatment .pap-p20-summary').innerText(),/Ramipril/);
  assert.match(await L('#papP20ApSummary').innerText(),/Marche/);
  assert.match(await L('#papP20GeneralObjectivesSummary').innerText(),/Réduire la sédentarité/);
  assert.deepEqual(await snapshot(),before);
  await L('#papP21Open').click();assert.ok(await L('#papP21QuestionnaireDialog').isVisible());await L('#papP21Cancel').click();assert.deepEqual(await snapshot(),before);
  if(width>=768){const x=await page.evaluate(()=>[document.querySelector('.pap-p20-none-mark'),...['rcv','sedentaire','niveau_actuel','niveau_vise'].map(n=>document.querySelector('input[name='+n+']'))].map(e=>e.getBoundingClientRect().left));assert.ok(Math.max(...x)-Math.min(...x)<2,JSON.stringify(x));}
  for(const [btn] of items)await L(btn).click();await check(true,/Masquer/);assert.deepEqual(await snapshot(),before);
  await L('#papP22ContextToggle').click();for(const [btn,detail] of items.slice(0,3))assert.ok(await L(detail).isHidden());
  await L('#papP22ContextToggle').click();await check(true,/Masquer/);
  for(const [btn,detail] of [['#papP22ObjectivesToggle','#engagement_patient_goal'],['#papP22OrientationToggle','#papP20OrientationChoices'],['#papP22PrescriptionToggle','#duree_prescription']]){
   await L(btn).click();assert.ok(await L(detail).isHidden(),detail);assert.match(await L(btn).innerText(),/Afficher/);
   await L(btn).click();assert.ok(await L(detail).isVisible(),detail);
  }
  for(const name of ['importance_ap','confiance_ap']){
   const field=L('input[name='+name+']'),group=L('[data-pap-p22-eva='+name+']'),options=group.locator('[data-pap-p22-eva-value]'),chosen=group.locator('[aria-pressed=true]'),clear=group.locator('[data-pap-p22-eva-clear]');
   assert.ok(await field.isHidden());assert.equal(await field.inputValue(),'');assert.equal(await chosen.count(),0);assert.ok(await clear.isDisabled());
   assert.deepEqual(await options.evaluateAll(es=>es.map(e=>e.dataset.papP22EvaValue)),Array.from({length:11},(_,i)=>String(i)));
   if(width>=768){const ys=await options.evaluateAll(es=>es.map(e=>e.getBoundingClientRect().top));assert.ok(Math.max(...ys)-Math.min(...ys)<2);}
   await options.nth(0).click();assert.equal(await field.inputValue(),'0');assert.equal(await chosen.innerText(),'0');assert.equal(await chosen.evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(234, 243, 255)');
   await options.nth(10).click();assert.equal(await field.inputValue(),'10');assert.equal(await chosen.innerText(),'10');
   await options.nth(7).focus();await options.nth(7).press('Enter');assert.equal(await field.inputValue(),'7');assert.equal(await chosen.innerText(),'7');
   await clear.click();assert.equal(await field.inputValue(),'');assert.equal(await chosen.count(),0);
  }
  await page.evaluate(()=>{document.querySelector('input[name=importance_ap]').value='0';document.querySelector('input[name=confiance_ap]').value='8';window.papP22SyncEva();});
  assert.equal(await L('[data-pap-p22-eva=importance_ap] [aria-pressed=true]').innerText(),'0');
  assert.equal(await L('[data-pap-p22-eva=confiance_ap] [aria-pressed=true]').innerText(),'8');
  await L('#papQuickModeBtn').click();await L('#papQuickMotivationToggle').click();
  assert.equal(await L('[data-pap-p22-eva=importance_ap] [aria-pressed=true]').innerText(),'0');
  await L('#papFullModeBtn').click();
  for(const name of ['importance_ap','confiance_ap'])await L('[data-pap-p22-eva='+name+'] [data-pap-p22-eva-clear]').click();
  assert.deepEqual(await snapshot(),before);
  await L('#papQuickModeBtn').click();await check(false,/Compléter|Modifier/);await checkContext(false);assert.ok((await L('#papP22AllControls').count())===0);
  await L('#papFullModeBtn').click();await check(true,/Masquer/);assert.deepEqual(await snapshot(),before);
  await L('#papDirectModeBtn').click();assert.ok((await L('#papP22AllControls').count())===0);assert.equal(await L('.pap-p20-row').count(),0);
  await L('#papFullModeBtn').click();await check(true,/Masquer/);assert.equal(await L('.pap-p20-row').count(),3);
  assert.deepEqual(await snapshot(),before);assert.ok(await page.evaluate(()=>document.body.scrollWidth<=innerWidth+2));assert.deepEqual(errors,[]);
  page.on('dialog',d=>d.accept());
  const file={name:'recette-eva.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({meta:{questionnaire:'Marshall'},resultats:{niveau_activite:'actif'},motivation:{importance_eva_0_10:0,confiance_eva_0_10:10}}))};
  await L('#importJSONFile').setInputFiles(file);
  await page.waitForFunction(()=>document.querySelector('input[name=confiance_ap]').value==='10'&&!isImporting);
  assert.equal(await L('[data-pap-p22-eva=importance_ap] [aria-pressed=true]').innerText(),'0');
  assert.equal(await L('[data-pap-p22-eva=confiance_ap] [aria-pressed=true]').innerText(),'10');
  await page.evaluate(()=>importPatientJSON(LZString.compressToBase64(JSON.stringify({q:'Marshall',n:'actif',i:8,c:0}))));
  await page.waitForFunction(()=>document.querySelector('input[name=importance_ap]').value==='8'&&!isImporting);
  assert.equal(await L('[data-pap-p22-eva=importance_ap] [aria-pressed=true]').innerText(),'8');
  assert.equal(await L('[data-pap-p22-eva=confiance_ap] [aria-pressed=true]').innerText(),'0');
  await L('#resetConsultationBtnTop').click();await L('#cancelResetBtn').click();
  assert.equal(await L('input[name=importance_ap]').inputValue(),'8');
  await L('#resetConsultationBtnTop').click();await L('#confirmResetBtn').click();
  await page.waitForFunction(()=>document.querySelector('input[name=importance_ap]').value==='');
  for(const name of ['importance_ap','confiance_ap']){assert.equal(await L('input[name='+name+']').inputValue(),'');assert.equal(await L('[data-pap-p22-eva='+name+'] [aria-pressed=true]').count(),0);}
  assert.deepEqual(errors,[]);
  console.log('P22 '+width+'px : replis, données, modes, accès questionnaires, EVA, import et reset OK');await page.close();
 }
} finally {await browser.close();}
