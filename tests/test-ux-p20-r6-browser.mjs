import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)('playwright');
const url=process.env.PAP_TEST_URL||'http://127.0.0.1:8790/medecin/generateur-crc/';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined,args:['--no-sandbox']});
try {
 for(const width of [1280,768,390]){
  const page=await browser.newPage({viewport:{width,height:900},serviceWorkers:'block'});
  const errors=[];page.on('pageerror',e=>errors.push(String(e)));
  await page.route('**/*',r=>r.request().url().startsWith(new URL(url).origin)?r.continue():r.abort());
  await page.goto(url,{waitUntil:'load'});
  const L=s=>page.locator(s),card=L('#papOrientationRetainedCard'),detail=L('#orientation_ap_subgroup'),button=L('#orientationApaToggleButton'),prof=L('#papP20OrientationProfessions'),back=L('#papP20OrientationReturn');
  const level=v=>L('input[name=orientation_framework][value='+v+']'),pro=v=>prof.locator('input[value='+v+']');
  const selected=()=>page.evaluate(()=>Array.from(document.querySelectorAll('input[name="orientation_framework"]:checked,input[name="orientation_ap"]:checked,input[name="orientation_autonomy_u"]:checked,input[name="orientation_apa_benefit_assessment"]:checked'),e=>e.name+':'+e.value));
  assert.ok(await prof.isVisible());assert.ok(await card.locator('.pap-p20-orientation-short-label').first().isHidden());assert.ok(await back.isHidden());
  await L('#papQuickModeBtn').click();assert.ok(await detail.isHidden());assert.ok(await prof.isHidden());
  assert.equal(await card.evaluate(e=>getComputedStyle(e).borderTopWidth),'0px');
  assert.match(await button.innerText(),/Aide au choix \/ Détailler/);
  const names=await card.locator('label > .pap-p20-orientation-short-label').evaluateAll(nodes=>nodes.map(e=>getComputedStyle(e,'::after').content.replace(/^"|"$/g,'')));
  assert.deepEqual(names,['Rééducation','APA','Sport-santé','Autonomie']);
  if(width>=768){
   const ys=await card.locator('input[name=orientation_framework]').evaluateAll(nodes=>nodes.map(e=>e.getBoundingClientRect().top));assert.ok(Math.max(...ys)-Math.min(...ys)<2,JSON.stringify(ys));
  }
  await level('rehabilitation').check();assert.ok(await prof.isVisible());await pro('kine').check();
  await level('apa').check();await level('supervisedOrdinaryAP').check();assert.ok(await L('input[name=orientation_ap][value=apa]').isChecked());assert.ok(await L('input[name=orientation_ap][value=educateur]').isChecked());
  const before=await selected();
  await button.click();assert.ok(await detail.isVisible());assert.ok(await back.isVisible());assert.ok(await prof.isVisible());assert.ok(await card.locator('.pap-p20-orientation-short-label').first().isHidden());assert.equal(await card.evaluate(e=>getComputedStyle(e).borderTopWidth),'1px');
  assert.deepEqual(await selected(),before);
  await back.click();assert.ok(await detail.isHidden());assert.ok(await prof.isVisible());assert.deepEqual(await selected(),before);assert.ok(await button.evaluate(e=>e===document.activeElement));
  await L('#papFullModeBtn').click();assert.ok(await prof.isVisible());assert.ok(await card.locator('.pap-p20-orientation-short-label').first().isHidden());assert.deepEqual(await selected(),before);
  await L('#papQuickModeBtn').click();assert.ok(await prof.isVisible());assert.deepEqual(await selected(),before);
  // Valeurs déjà présentes, même si le niveau 1 est absent : ne pas cacher la profession.
  await level('rehabilitation').evaluate(e=>{e.checked=false;});assert.ok(await pro('kine').isChecked());assert.ok(await prof.isVisible());
  await pro('kine').uncheck();assert.ok(await prof.isHidden());
  await button.click();assert.ok(await prof.isVisible());assert.ok(await back.isVisible());
  await L('#resetConsultationBtnTop').click();await L('#confirmResetBtn').click();
  assert.ok(await detail.isHidden());assert.ok(await prof.isVisible());assert.deepEqual(await selected(),[]);
  await L('#papQuickModeBtn').click();assert.ok(await prof.isHidden());assert.ok(await detail.isHidden());
  assert.deepEqual(errors,[]);
  console.log('P20 R6 : '+width+'px OK');
  await page.close();
 }
} finally {await browser.close();}
