import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)('playwright');
const url=process.env.PAP_TEST_URL||'http://127.0.0.1:8788/medecin/generateur-crc/';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined,args:['--no-sandbox']});
try {
 for(const width of [1280,768,390]){
  const page=await browser.newPage({viewport:{width,height:900},serviceWorkers:'block'});
  const errors=[];page.on('pageerror',e=>errors.push(String(e)));
  await page.route('**/*',r=>r.request().url().startsWith(new URL(url).origin)?r.continue():r.abort());
  await page.goto(url,{waitUntil:'load'});
  const L=s=>page.locator(s),project=L('#engagement_patient_goal'),analysis=L('#objectif_functional_analysis'),goals=L('textarea[name=objectifs_ap]'),level=L('#papObjectiveFunctionalLevel'),title=L('#papObjectiveRetainedTitle'),detail=L('#papQuickObjectiveFunctionalDetail');
  assert.ok(await level.isHidden());
  const h=async el=>(await el.boundingBox()).height;
  const multi='Reprendre la marche\nAller au marché\nMonter les escaliers\nMarcher avec des amis';
  async function checkSizing(el){
   await el.fill('Court');const one=await h(el);assert.ok(one<=36,JSON.stringify({width,one}));
   await el.fill(multi);assert.ok(await h(el)>one+30);assert.equal(await el.inputValue(),multi);
   await el.evaluate((e,value)=>{e.value=value;},multi+'\nEncore une ligne');
   assert.ok(await h(el)>one+45);
   await el.fill('Court');assert.ok(Math.abs((await h(el))-one)<2);
  }
  await checkSizing(project);assert.ok(await level.isVisible());assert.match(await title.innerText(),/^3/);
  await checkSizing(analysis);await checkSizing(goals);
  await L('#papQuickModeBtn').click();
  assert.ok(await analysis.isVisible());
  assert.equal(await detail.evaluate(e=>getComputedStyle(e).borderTopWidth),'0px');
  await analysis.fill(multi);await L('#papFullModeBtn').click();await L('#papQuickModeBtn').click();assert.ok(await analysis.isVisible());
  assert.equal(await analysis.inputValue(),multi);assert.ok(await h(analysis)>55);
  const gap=await page.evaluate(()=>{const a=document.querySelector('input[name=consultation_ap]').closest('.form-group'),b=document.querySelector('input[name=epreuve_effort]').closest('.form-group');return b.querySelector('h2').getBoundingClientRect().top-a.getBoundingClientRect().bottom;});
  assert.ok(gap>=0&&gap<=15,JSON.stringify({width,gap}));
  await L('#papFullModeBtn').click();assert.equal(await analysis.inputValue(),multi);
  await project.fill('');assert.ok(await level.isVisible());await analysis.fill('');assert.ok(await level.isHidden());assert.match(await title.innerText(),/^2/);
  assert.deepEqual(errors,[]);
  console.log('P20 R4 : '+width+'px OK');
  await page.close();
 }
} finally {await browser.close();}
