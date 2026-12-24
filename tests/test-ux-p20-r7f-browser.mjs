import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)('playwright');
const url=process.env.PAP_TEST_URL||'http://127.0.0.1:8795/medecin/generateur-crc/';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined,args:['--no-sandbox']});
const ids=['papEnduranceHelpDeactivate','papRenfoHelpDeactivate','papSouplesseHelpExclude','papEquilibreHelpExclude','papRenfoHelpEffort','papRenfoHelpZones','papSouplesseHelpZones','papEquilibreHelpObjectives','papSedentariteHelp','papP20ResourcesHelp'];
try{
 for(const width of [1280,768,390]){
  const page=await browser.newPage({viewport:{width,height:900},serviceWorkers:'block'});
  const errors=[];page.on('pageerror',e=>errors.push(String(e)));
  await page.route('**/*',r=>r.request().url().startsWith(new URL(url).origin)?r.continue():r.abort());
  await page.goto(url,{waitUntil:'load'});
  const L=s=>page.locator(s);
  await L('#papQuickModeBtn').click();
  const data=await page.evaluate(()=>JSON.stringify(prescriptionModel));
  for(const [i,id] of ids.entries()){
   const b=L('[data-pv-help="'+id+'"]:visible').first(),bubble=L('#'+id);
   await b.scrollIntoViewIfNeeded();
   await b.click();
   assert.ok(await bubble.isVisible(),id);assert.equal(await b.getAttribute('aria-expanded'),'true');
   assert.equal(await L('body > .pv-renfo-help-portal[data-pap-simple-help]').count(),1);
   const css=await bubble.evaluate(e=>{const s=getComputedStyle(e);return [s.backgroundColor,s.fontSize,s.color]});
   assert.deepEqual(css,['rgb(239, 246, 255)','12px','rgb(30, 58, 138)']);
   assert.equal(await bubble.locator('a').count(),0);
   const x=bubble.getByRole('button',{name:'Fermer l’aide'}),bounds=await bubble.boundingBox(),cross=await x.boundingBox();
   assert.ok(bounds.x>=0&&bounds.x+bounds.width<=width+1&&bounds.y>=0&&bounds.y+bounds.height<=901,id);
   assert.ok(cross.x>bounds.x+bounds.width/2&&cross.x+cross.width<=bounds.x+bounds.width+1,id);
   if(i%3===0)await bubble.click({position:{x:12,y:12}});
   else if(i%3===1)await x.click();
   else await page.mouse.click(2,2);
   assert.ok(await bubble.isHidden(),id);assert.equal(await b.getAttribute('aria-expanded'),'false');
   await b.click();await page.keyboard.press('Escape');
   assert.ok(await bubble.isHidden(),id);assert.equal(await b.getAttribute('aria-expanded'),'false');
  }
  assert.equal(await page.evaluate(()=>JSON.stringify(prescriptionModel)),data);
  // Deux déclencheurs réutilisent la même source en vue détaillée.
  for(const [toggle,id] of [['papRenfoDetailToggle','papRenfoHelpZones'],['papSouplesseDetailToggle','papSouplesseHelpZones']]){
   await L('#'+toggle).click();
   const b=L('.pv-zones-head [data-pv-help="'+id+'"]:visible').first();
   await b.click();assert.ok(await L('#'+id).isVisible());await L('#'+id).getByRole('button',{name:'Fermer l’aide'}).click();assert.ok(await L('#'+id).isHidden());
  }
  assert.deepEqual(errors,[]);
  console.log('R7F '+width+' px : 10 bulles, contraste, croix, clics et Escape OK');
  await page.close();
 }
}finally{await browser.close();}
