import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)('playwright');
const url=process.env.PAP_TEST_URL||'http://127.0.0.1:8787/medecin/generateur-crc/';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined,args:['--no-sandbox']});
try {
 for(const width of [1280,768,390]){
  const page=await browser.newPage({viewport:{width,height:900},serviceWorkers:'block'});
  const errors=[];page.on('pageerror',e=>errors.push(String(e)));
  await page.route('**/*',r=>r.request().url().startsWith(new URL(url).origin)?r.continue():r.abort());
  await page.goto(url,{waitUntil:'load'});
  const L=s=>page.locator(s);
  async function dimensions(s){const r=await L(s).boundingBox();assert.ok(r,s);assert.ok(Math.abs(r.width-80)<1&&Math.abs(r.height-26)<1,JSON.stringify({s,r}));}
  for(const s of ['#age_input','#taille_input','#poids_input'])await dimensions(s);
  await L('#papQuickModeBtn').click();
  for(const s of ['#age_input','#taille_input','#poids_input'])await dimensions(s);
  if(width>=768){
   const positions=await page.evaluate(()=>['rcv','sedentaire','niveau_actuel','niveau_vise','consultation_ap','epreuve_effort'].map(n=>[...document.querySelectorAll('input[name='+n+']')].filter(e=>e.getClientRects().length).map(e=>e.getBoundingClientRect().left)));
   for(const g of positions)assert.equal(g.length,3,JSON.stringify(positions));
   for(let c=0;c<3;c++)assert.ok(Math.max(...positions.map(g=>g[c]))-Math.min(...positions.map(g=>g[c]))<2,JSON.stringify(positions));
  }
  await L('#papQuickMotivationToggle').click();
  for(const n of ['importance_ap','confiance_ap'])assert.equal(await L('[data-pap-p22-eva='+n+'] button[data-pap-p22-eva-value]:visible').count(),11);
  await L('[data-pap-p22-eva=importance_ap] [data-pap-p22-eva-value="6"]').click();await L('[data-pap-p22-eva=confiance_ap] [data-pap-p22-eva-value="7"]').click();await L('textarea[name=leviers]').fill('Marcher avec des amis');
  await L('#papQuickMotivationToggle').click();
  assert.ok(await L('#papQuickMotivationSummary').isVisible());
  await L('#papQuickMotivationToggle').click();
  assert.equal(await L('input[name=importance_ap]').inputValue(),'6');assert.equal(await L('input[name=confiance_ap]').inputValue(),'7');assert.equal(await L('textarea[name=leviers]').inputValue(),'Marcher avec des amis');
  await L('#papFullModeBtn').click();
  assert.equal(await L('input[name=importance_ap]').inputValue(),'6');
  for(const n of ['importance_ap','confiance_ap'])assert.equal(await L('[data-pap-p22-eva='+n+'] button[data-pap-p22-eva-value]:visible').count(),11);
  assert.deepEqual(errors,[]);
  console.log('P20 R3 : '+width+'px OK');
  await page.close();
 }
} finally {await browser.close();}
