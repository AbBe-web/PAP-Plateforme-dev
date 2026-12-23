// Recette navigateur P19-R2 (Node + Playwright, serveur local PAP).
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const {chromium}=createRequire(import.meta.url)('playwright');
const url=process.env.PAP_TEST_URL||'http://127.0.0.1:8777/medecin/generateur-crc/';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined,args:['--no-sandbox']});
try {
 for(const width of [1100,686,390]){
  const page=await browser.newPage({viewport:{width,height:1000},serviceWorkers:'block'});
  const errors=[];page.on('pageerror',e=>errors.push(String(e)));
  await page.route('**/*',r=>r.request().url().startsWith(new URL(url).origin)?r.continue():r.abort());
  await page.goto(url,{waitUntil:'load'});
  const L=s=>page.locator(s);
  await L('#physicalTestsToggleButton').click();
  await L('details.physical-test-domain').filter({hasText:'Renforcement musculaire'}).locator('summary').first().click();
  await L('input[name="physical_chair_variant"][value="30_sec"]').check();
  await L('#physical_chair_result').fill('12');
  await L('#orientationApaToggleButton').click();
  await L('input[name="orientation_support_preference"][value="professionalSupervision"]').check();
  const selectors=['.physical-test-chair','#orientationOrdinaryPanelT44d'];
  const metrics=()=>page.evaluate(s=>Object.fromEntries(s.map(x=>[x,document.querySelector(x).getBoundingClientRect().height])),selectors);
  const after=await metrics();
  await page.evaluate(()=>document.querySelector('#papConsultationP19R2UxStyles').sheet.disabled=true);
  const before=await metrics();
  await page.evaluate(()=>document.querySelector('#papConsultationP19R2UxStyles').sheet.disabled=false);
  for(const s of selectors)assert.ok(after[s]<before[s],JSON.stringify({width,s,before,after}));
  await L('input[name="orientation_apa_benefit_assessment"][value="yes"]').check();
  const f=L('[data-pap-orientation-t6-target="functional"]'), a=L('[data-pap-orientation-t6-target="autonomy"]');
  const rf=L('[data-pap-orientation-t6-return="functional"]'),ra=L('[data-pap-orientation-t6-return="autonomy"]');
  await f.click();await rf.waitFor({state:'visible'});
  await L('input[name="functional_profile"][value="moderate"]').check();
  assert.ok(await rf.isVisible());
  await rf.click();assert.ok(await rf.isHidden());assert.ok(await f.isHidden());
  await a.click();await ra.waitFor({state:'visible'});
  await L('input[name="orientation_autonomy_u"][value="partial"]').check();
  assert.ok(await ra.isVisible());
  await ra.click();assert.ok(await ra.isHidden());assert.ok(await a.isHidden());
  assert.equal(await L('input[name="functional_profile"][value="moderate"]').isChecked(),true);
  assert.equal(await L('input[name="orientation_autonomy_u"][value="partial"]').isChecked(),true);
  assert.equal(await L('input[name="orientation_apa_benefit_assessment"][value="yes"]').isChecked(),true);
  assert.equal(await L('#physical_chair_result').inputValue(),'12');
  for(const s of ['#orientationOrdinaryPanelT44d','#orientationLocalApaT44a']){
   if(await L(s).isVisible())assert.ok(await L(s).evaluate(e=>e.scrollWidth<=e.clientWidth+2),s);
  }
  assert.deepEqual(errors,[]);
  console.log('OK navigateur',width,before,after);await page.close();
 }
}finally{await browser.close()}
