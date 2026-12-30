// Recette navigateur R6, à exécuter sur un serveur DEV local, sans données réelles.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)('playwright');
const root=new URL(process.env.PAP_TEST_URL||'http://127.0.0.1:8787/');
const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined,args:['--no-sandbox']});
async function dragHours(page,field){
 await field.click();
 const rail=page.locator('.pap-gpaq-scrollbar'),thumb=page.locator('.pap-gpaq-scroll-thumb');
 assert.equal(await rail.isVisible(),true);const r=await rail.boundingBox(),t=await thumb.boundingBox();
 assert.ok(r.height>t.height);await page.mouse.move(t.x+t.width/2,t.y+t.height/2);
 await page.mouse.down();await page.mouse.move(r.x+r.width/2,r.y+r.height-2,{steps:10});await page.mouse.up();
 const option=page.locator('#papGpaqNumericMenu button[data-value="23"]');
 const ob=await option.boundingBox(),rb=await page.locator('.pap-gpaq-numeric-list').boundingBox();
 assert.ok(ob.y>=rb.y-1&&ob.y+ob.height<=rb.y+rb.height+1,'23 visible après glisser');
 await option.click();assert.equal(await field.inputValue(),'23');
}
try{
 for(const width of [1054,390]){
  const context=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block'});
  const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(String(e)));
  const click=id=>page.locator('#'+id).click();
  const g=id=>click('papP21Gpaq'+id),m=id=>click('papP21Motivation'+id);
  await page.goto(new URL('medecin/generateur-crc/',root).href);
  await click('papFullModeBtn');await click('papP21Open');await click('papP21ChooseGpaq');await g('Next');
  for(let i=0;i<5;i++)await g('No');
  await dragHours(page,page.locator('#papP21GpaqSedHours'));
  await page.locator('#papP21GpaqSedHours').fill('13');
  await page.locator('#papP21GpaqSedMinutes').fill('17');await page.locator('#papP21GpaqSedMinutes').press('Enter');
  if(await page.locator('#papP21GpaqNext').isVisible())await g('Next');await m('Continue');
  await m('No');await m('No');await m('Yes');await m('Back');
  assert.equal(await page.locator('#papP21MotivationYes').getAttribute('aria-pressed'),'true');
  await m('Yes');await click('papP21Apply');assert.equal(await page.evaluate(()=>getStadeMotivation()),'intention');
  assert.equal(await page.locator('#papP21StageFields').isVisible(),true);
  await click('papP21Open');assert.equal(await page.locator('#papP21MotivationContinue').isVisible(),false);await click('papP21Cancel');
  await page.goto(new URL('patient/auto-evaluation/',root).href);
  await page.evaluate(()=>{start('gpaq');gpaqQ16();});
  await dragHours(page,page.locator('#h6'));
  for(const [fn,key,active] of [['motivation','actif_depuis',true],['motivation','augmentation_deja_engagee',false],['motivation30Days','ap_envisagee',false],['motivation2','ap_6_mois',false]]){
   await page.evaluate(({fn,key,active})=>{state.result.niveau=active?'moyennement_actif':'insuffisamment_actif';state.result[key]='non';({motivation,motivation30Days,motivation2})[fn]();},{fn,key,active});
   const yes=page.locator('.pap-gpaq-yesno[aria-pressed="false"]'),no=page.locator('.pap-gpaq-yesno[aria-pressed="true"]');
   assert.equal(await no.innerText(),'Non');assert.equal(await yes.innerText(),'Oui');
   const [a,b]=await Promise.all([yes.boundingBox(),no.boundingBox()]);assert.ok(Math.abs(a.x+a.width/2-b.x-b.width/2)<1);
   assert.equal(await page.getByRole('button',{name:'Retour',exact:true}).isVisible(),true);
  }
  assert.deepEqual(errors,[]);await context.close();console.log('R6 médecin et patient : '+width+' px OK');
 }
} finally {await browser.close();}
