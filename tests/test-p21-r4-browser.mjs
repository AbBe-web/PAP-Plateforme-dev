// Recette navigateur réelle R4 (données fictives, serveur local sans cache).
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir} from 'node:fs/promises';
const {chromium}=createRequire(import.meta.url)('playwright');
const root=new URL(process.env.PAP_TEST_URL||'http://127.0.0.1:8787/');
const url=new URL('medecin/generateur-crc/',root).href;
const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined,args:['--no-sandbox']});
const screenshots=process.env.PAP_SCREENSHOTS;
if(screenshots)await mkdir(screenshots,{recursive:true});
try {
 for(const [width,mode] of [[1054,'full'],[1054,'quick'],[390,'full'],[390,'quick']]){
  const context=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block'});
  const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(String(e)));
  const g=id=>page.locator('#papP21Gpaq'+id),open=page.locator('#papP21Open'),apply=page.locator('#papP21Apply'),cancel=page.locator('#papP21Cancel'),dialog=page.locator('#papP21QuestionnaireDialog');
  const snapshot=()=>page.evaluate(()=>{
   const selected=n=>document.querySelector('input[name="'+n+'"]:checked')?.value??null;
   return {source:selected('questionnaire'),level:selected('niveau_actuel'),sed:selected('sedentaire'),hours:document.querySelector('input[name="heures_assises"]').value,
   steps:document.getElementById('nombre_pas').value,importance:document.querySelector('input[name="importance_ap"]').value,confidence:document.querySelector('input[name="confiance_ap"]').value,
   stage:getStadeMotivation(),score:papP21CurrentResultLabel(),dirty:consultationState.reportDirty};
  });
  const click=async id=>g(id).click(),fill=async(id,v)=>{await g(id).click();await page.locator('#papGpaqNumericMenu button[data-value="'+v+'"]').click();},next=()=>click('Next');
  const choose=async yes=>click(yes?'Yes':'No');
  const geom=async()=>{const r=await dialog.evaluate(e=>{const b=e.getBoundingClientRect();return {x:b.x,y:b.y,w:b.width,h:b.height,sw:e.scrollWidth,cw:e.clientWidth}});assert.ok(r.x>=0&&r.x+r.w<=width+1&&r.y>=0&&r.y+r.h<=901&&r.sw<=r.cw+2,JSON.stringify(r));};
  await page.goto(url,{waitUntil:'load'});
  await page.locator(mode==='quick'?'#papQuickModeBtn':'#papFullModeBtn').click();
  const first=await snapshot();
  await open.click();await page.locator('#papP21ChooseGpaq').click();
  await geom();assert.equal(await g('Presentation').isVisible(),true);assert.equal(await g('Domain').isVisible(),false);await next();assert.equal(await g('Next').isDisabled(),true);
  await choose(true);assert.equal(await g('Hours').inputValue(),'0');await geom();await fill('Days',3);await fill('Hours',1);await fill('Minutes',0);assert.match(await g('StepTitle').innerText(),/intensité modérée/);
  await choose(true);await fill('Days',5);assert.equal(await page.locator('#papGpaqNumericMenu button[data-value="9"]').count(),0);await fill('Minutes',5);assert.equal(await g('Next').isDisabled(),true);
  await fill('Minutes',30);assert.match(await g('StepTitle').innerText(),/Déplacements/);await click('Back');await click('Back');assert.equal(await g('Days').inputValue(),'3');assert.equal(await g('Hours').inputValue(),'1');
  await next();assert.equal(await g('Minutes').inputValue(),'30');await next();
  for(let i=2;i<5;i++){await choose(false);assert.equal(await g('Duration').isVisible(),false);}
  await fill('SedHours',7);await fill('SedMinutes',30);assert.equal(await g('Review').isVisible(),true);
  await geom();assert.match(await g('Preview').innerText(),/2040 MET/);assert.deepEqual(await snapshot(),first);
  await click('Edit0');await choose(false);assert.match(await g('Preview').innerText(),/600 MET/);
  if(screenshots)await page.screenshot({path:screenshots+'/'+mode+'-'+width+'-bilan.png'});
  await apply.click();const applied=await snapshot();
  assert.equal(applied.source,'GPAQ');assert.equal(applied.level,'moyennement_actif');assert.equal(applied.hours,'7.5');assert.equal(applied.sed,'sedentaire');assert.equal(applied.score,'600 MET-min/sem.');
  await open.click();assert.equal(await g('Review').isVisible(),true);await click('Edit1');assert.equal(await g('Days').inputValue(),'5');await fill('Days',6);assert.equal(await g('Review').isVisible(),false);
  if(screenshots)await page.screenshot({path:screenshots+'/'+mode+'-'+width+'-correction.png'});
  await page.keyboard.press('Escape');assert.equal(await dialog.isVisible(),false);assert.deepEqual(await snapshot(),applied);
  await open.click();assert.match(await g('Preview').innerText(),/600 MET/);
  const restart=page.locator('#papP21Restart');page.once('dialog',d=>d.dismiss());await restart.click();assert.equal(await g('Review').isVisible(),true);
  page.once('dialog',d=>d.accept());await restart.click();assert.equal(await g('Presentation').isVisible(),true);await next();await choose(true);
  await fill('Days',3);await g('Minutes').fill('17');await g('Minutes').blur();assert.match(await g('StepTitle').innerText(),/intensité élevée/);
  await g('Minutes').press('Enter');assert.match(await g('StepTitle').innerText(),/intensité modérée/);await click('Back');
  assert.equal(await g('Yes').getAttribute('aria-pressed'),'true');assert.equal(await g('Minutes').inputValue(),'17');
  await cancel.click();assert.deepEqual(await snapshot(),applied);
  await page.locator('#resetConsultationBtnTop').click();await page.locator('#confirmResetBtn').click();
  await open.click();await page.locator('#papP21ChooseGpaq').click();assert.equal(await g('Presentation').isVisible(),true);await next();assert.equal(await g('Next').isDisabled(),true);await cancel.click();
  assert.deepEqual(errors,[]);await context.close();
  console.log('GPAQ médecin '+mode+' '+width+' px : navigation, restauration, validation, annulation et reset OK');
 }
}finally{await browser.close();}
