import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)('playwright');
const url=process.env.PAP_TEST_URL||'http://127.0.0.1:8791/medecin/generateur-crc/';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined,args:['--no-sandbox']});
try {
 for(const width of [1280,768,390]){
  const page=await browser.newPage({viewport:{width,height:900},serviceWorkers:'block'});
  const errors=[];page.on('pageerror',e=>errors.push(String(e)));
  await page.route('**/*',r=>r.request().url().startsWith(new URL(url).origin)?r.continue():r.abort());
  await page.goto(url,{waitUntil:'load'});
  const L=s=>page.locator(s),resources=L('#papP20ResourcesHeading'),recipient=L('#papCourrierDestinataireSection'),info=L('#papP20ResourcesInfo'),bubble=L('#papP20ResourcesHelp');
  const box=async e=>{const b=await e.boundingBox();assert.ok(b);return b;};
  await L('#papQuickModeBtn').click();
  const data=L('.general-data-label').first(),context=L('.pap-p20-label').first(),project=L('.pap-objectives-level-title').first(),orientation=L('#papOrientationRetainedCard > div:first-child');
  const style=e=>e.evaluate(el=>{const s=getComputedStyle(el);return [s.color,s.fontSize,s.fontWeight];});
  assert.deepEqual(await style(data),await style(context));
  assert.deepEqual(await style(project),await style(orientation));
  const expected=['rgb(59, 65, 73)','14px','650'];
  for(const heading of [data,context,project,orientation,L('#papBiologyHeading'),L('.pap-ap-sedentarite-block > h3'),L('.pap-ap-current-subtitle'),L('.pap-ap-target-block > h3'),L('#papP20GeneralObjectivesHeading'),L('.pap-objectives-subtitle').last()]){
   const actual=await style(heading);
   assert.equal(actual[0],expected[0]);assert.equal(actual[2],expected[2]);assert.equal(actual[1],(await style(data))[1]);
  }
  assert.equal(await page.getByText("Projet initial pouvant être repris, précisé ou reformulé lors de la discussion.",{exact:true}).count(),0);
  const reference=await style(L('#papObjectiveGeneralReferenceDetails .pap-cognitive-ux-section-title'));
  assert.equal(reference[0],'rgb(71, 85, 105)');assert.equal(reference[2],'500');assert.ok(parseFloat(reference[1])<parseFloat((await style(data))[1]));

  assert.ok(Math.abs((await box(data)).x-((await box(context)).x+10))<2);
  assert.ok(Math.abs((await box(project)).x-(await box(orientation)).x)<2);
  if(width===1280){
   const sameLine=async(a,b)=>Math.abs((await box(a)).y+(await box(a)).height/2-(await box(b)).y-(await box(b)).height/2)<3;
   assert.ok(await sameLine(resources.locator('.pap-prescription-subtitle'),resources.locator('#papP20ResourcesChoices')));
   assert.ok(await sameLine(recipient.locator('h2'),recipient.locator('label').first()));
  }
  for(const el of [resources,recipient,orientation]){const b=await box(el);assert.ok(b.x>=0&&b.x+b.width<=width+1);}
  await info.click();assert.ok(await bubble.isVisible());assert.match(await bubble.innerText(),/en dehors des ordonnances et des fiches d’exercices/);
  await bubble.click();assert.ok(await bubble.isHidden());
  await resources.locator('input[value=oui]').check();await recipient.locator('input[value=confrere]').check();
  await L('#papFullModeBtn').click();assert.ok(await recipient.isVisible());assert.ok(await resources.locator('input[value=oui]').isChecked());assert.ok(await recipient.locator('input[value=confrere]').isChecked());
  await L('#papDirectModeBtn').click();assert.ok(await recipient.isHidden());assert.equal(await L('#papDateDocumentSectionNumber').innerText(),'12/');
  await L('#papQuickModeBtn').click();assert.ok(await recipient.isVisible());assert.equal(await L('#papDateDocumentSectionNumber').innerText(),'13/');assert.ok(await recipient.locator('input[value=confrere]').isChecked());
  await resources.locator('input[value=non]').check();assert.ok(await resources.locator('input[value=non]').isChecked());assert.ok(!(await resources.locator('input[value=oui]').isChecked()));
  assert.deepEqual(errors,[]);
  console.log('P20 R7 : '+width+'px OK');
  await page.close();
 }
} finally {await browser.close();}
