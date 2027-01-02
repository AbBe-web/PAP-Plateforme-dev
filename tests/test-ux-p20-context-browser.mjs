import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)('playwright');
const url=process.env.PAP_TEST_URL||'http://127.0.0.1:8777/medecin/generateur-crc/';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined,args:['--no-sandbox']});
try {
 for(const width of [1280,768,390]){
  const page=await browser.newPage({viewport:{width,height:900},serviceWorkers:'block'});
  const errors=[];page.on('pageerror',e=>errors.push(String(e)));
  await page.route('**/*',r=>r.request().url().startsWith(new URL(url).origin)?r.continue():r.abort());
  await page.goto(url,{waitUntil:'load'});
  const L=s=>page.locator(s),specific=L('#papP20Rowspecific'),chronic=L('#papP20Rowchronic'),treatment=L('#papP20Rowtreatment'),bio=L('input[name=bio_ok]');
  assert.equal(await specific.count(),1);assert.equal(await specific.locator(".pap-p20-toggle").getAttribute("aria-expanded"),"true");
  assert.ok(await L('#papMedicationClassesPanel').isVisible());assert.ok(await bio.isVisible());
  assert.equal(await L('#papBiologySection').evaluate(e=>e.previousElementSibling.previousElementSibling.id),'papMedicationClassesPanel');
  await L('#papQuickModeBtn').click();
  assert.ok(await specific.isVisible());assert.ok(await chronic.isVisible());assert.ok(await treatment.isVisible());assert.ok(await bio.isVisible());
  assert.ok(await L('#precautionSearchBlock').isHidden());assert.ok(await L('.pathologies-grid').isHidden());
  assert.ok(await L('#papMedicationClassesPanel').isHidden());assert.ok(await L('#traitementsActuels').isHidden());
  assert.equal(await L('#papQuickTreatmentsToggle').isVisible(),false);
  if(width>=768){
   const positions=await page.evaluate(()=>[...document.querySelectorAll('.pap-p20-row')].map(e=>[...e.children].slice(0,4).map(n=>n.getBoundingClientRect().left)));
   for(let c=0;c<4;c++)assert.ok(Math.max(...positions.map(a=>a[c]))-Math.min(...positions.map(a=>a[c]))<2,JSON.stringify(positions));
   const b=await L('#papBiologySection').evaluate(e=>[e.firstElementChild.getBoundingClientRect().left,e.querySelector('label').getBoundingClientRect().left]);
   assert.ok(Math.abs(b[0]-positions[0][0])<2);
   const ibi=await L('#papBiologySection .info-icon').evaluate(e=>({i:e.getBoundingClientRect().top, end:e.parentElement.getBoundingClientRect().top}));assert.ok(Math.abs(ibi.i-ibi.end)<8);
  }
  const dimensions=await L('.pap-p20-none').evaluateAll(nodes=>nodes.map(n=>[n.getBoundingClientRect().width,n.getBoundingClientRect().height]));
  assert.equal(dimensions.length,3);assert.ok(dimensions.every(d=>d[0]===dimensions[0][0]&&d[1]===dimensions[0][1]),JSON.stringify(dimensions));
  assert.equal(await specific.evaluate(e=>getComputedStyle(e).borderBottomWidth),'0px');
  const checkBoxes=await page.evaluate(()=>[...document.querySelectorAll('.pap-p20-none-mark,input[name=bio_ok]')].map(e=>{const r=e.getBoundingClientRect();return {x:r.x,w:r.width,h:r.height}}));
  assert.equal(checkBoxes.length,4);assert.ok(checkBoxes.every(r=>Math.abs(r.w-12)<.5&&Math.abs(r.h-12)<.5),JSON.stringify(checkBoxes));
  if(width>=768)assert.ok(Math.max(...checkBoxes.map(r=>r.x))-Math.min(...checkBoxes.map(r=>r.x))<2,JSON.stringify(checkBoxes));
  assert.equal(await treatment.locator('.pap-p20-summary').innerText(),'Non renseignés');

  const help=chronic.locator('.pap-p20-chronic-info');
  assert.ok(await help.isVisible());await help.click();
  assert.ok(await L('#infoModal').isVisible());
  assert.match(await L('#infoModalBody').innerText(),/grossesse et le post-partum/);
  assert.ok(await L('#infoPopup').isHidden());
  assert.equal(await L('#infoModalBody').evaluate(e=>getComputedStyle(e).fontSize),await chronic.locator('.pap-p20-label').evaluate(e=>getComputedStyle(e).fontSize));
  await L('#infoModalBody').evaluate(e=>{const r=document.createRange();r.selectNodeContents(e);const s=getSelection();s.removeAllRanges();s.addRange(r);e.dispatchEvent(new MouseEvent('click',{bubbles:true}));});
  assert.ok(await L('#infoModal').isVisible());await page.evaluate(()=>getSelection().removeAllRanges());
  await L('#infoModalBody').click();assert.ok(await L('#infoModal').isHidden());
  await help.click();assert.ok(await L('#infoModal').isVisible());
  await L('#infoModal button[onclick="closeInfoModal()"]').last().click();
  assert.ok(await L('#infoModal').isHidden());
  await specific.locator('[role=checkbox]').click();
  const confirm=specific.locator('[data-p20-action=confirm]');
  assert.ok(await confirm.isEnabled());
  if(width>=768){
   const ys=await specific.locator('.pap-p20-actions').evaluate(e=>[...e.children].map(c=>c.getBoundingClientRect().top));
   assert.ok(Math.max(...ys)-Math.min(...ys)<2);
  }
  await specific.locator('[data-p20-action=verify]').click();
  await L('#label_symptomes .info-icon').click();
  assert.ok(await L('#infoModal.pap-compact-consultation-info').isVisible());
  assert.ok(await L('#infoModalLink').isVisible());assert.ok(!(await L('#symptomes_checkbox').isChecked()));
  await L('#infoModalBody').click();assert.ok(await L('#infoModal').isHidden());
  assert.ok(await L('#precautionSearchBlock').isVisible());assert.equal(await L('.pap-p20-guide').count(),0);
  const specificBottom=L('#papMedicalContextSection .pap-p20-return');
  await specific.locator('.pap-p20-toggle').click();assert.ok(await confirm.isVisible());
  await specific.locator('[data-p20-action=verify]').click();
  assert.match(await specificBottom.locator('[data-p20-action=validate]').innerText(),/Absence de situations spécifiques/);
  await specificBottom.locator('[data-p20-action=validate]').click();assert.ok(await confirm.isHidden());
  assert.equal(await specific.locator('[role=checkbox]').getAttribute('aria-checked'),'true');
  await specific.locator('[role=checkbox]').click();await specific.locator('[role=checkbox]').click();
  await specific.locator('[data-p20-action=verify]').click();await L('#symptomes_checkbox').check();
  assert.equal(await specificBottom.locator('[data-p20-action=validate]').innerText(),'Valider');
  await specific.locator('.pap-p20-toggle').click();assert.ok(await confirm.isHidden());
  assert.ok(await L('#symptomes_alert').isVisible());assert.ok(await L('#symptomes_checkbox').isChecked());
  await chronic.locator('.pap-p20-toggle').click();
  assert.equal(await L('.pathologies-grid').evaluate(e=>getComputedStyle(e).paddingInlineStart),'9px');
  await L('.patho[value=hta]').check();
  await chronic.locator('.pap-p20-toggle').click();assert.match(await chronic.locator('.pap-p20-summary').innerText(),/HTA/);
  await treatment.locator('.pap-p20-toggle').click();
  assert.ok(await L('#traitementsActuels').isVisible());assert.ok(await L('#papMedicationClassesPanel').isVisible());
  await L('#traitementsActuels').fill('Ramipril');await treatment.locator('.pap-p20-toggle').click();
  assert.ok(await L('#papMedicationClassesPanel').isHidden());assert.match(await treatment.locator('.pap-p20-summary').innerText(),/Ramipril/);
  await bio.check();
  const contextBefore=await page.evaluate(()=>({symptom:document.querySelector('#symptomes_checkbox').checked,hta:document.querySelector('.patho[value=hta]').checked,bio:document.querySelector('[name=bio_ok]').checked,treatment:document.querySelector('#traitementsActuels').value}));
  await L('#papFullModeBtn').click();assert.equal(await specific.count(),1);assert.equal(await specific.locator(".pap-p20-toggle").getAttribute("aria-expanded"),"true");assert.ok(await L('#precautionSearchBlock').isVisible());assert.ok(await L('.pathologies-grid').isVisible());assert.ok(await L('#papMedicationClassesPanel').isVisible());
  await L('#papQuickModeBtn').click();assert.ok(await chronic.isVisible());
  assert.deepEqual(await page.evaluate(()=>({symptom:document.querySelector('#symptomes_checkbox').checked,hta:document.querySelector('.patho[value=hta]').checked,bio:document.querySelector('[name=bio_ok]').checked,treatment:document.querySelector('#traitementsActuels').value})),contextBefore);
  assert.equal(await specific.count(),1);assert.equal(await chronic.count(),1);assert.equal(await treatment.count(),1);
  assert.equal(await L('body').evaluate(e=>e.scrollWidth<=innerWidth+2),true);
  assert.deepEqual(errors,[]);
  console.log('P20 contexte R1D : '+width+'px OK');
  await page.close();
 }
} finally {await browser.close();}
