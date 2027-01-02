import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)('playwright');
const url=process.env.PAP_TEST_URL||'http://127.0.0.1:8789/medecin/generateur-crc/';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined,args:['--no-sandbox']});
try {
 for(const width of [1280,768,390]){
  const page=await browser.newPage({viewport:{width,height:900},serviceWorkers:'block'});
  const errors=[];page.on('pageerror',e=>errors.push(String(e)));
  await page.route('**/*',r=>r.request().url().startsWith(new URL(url).origin)?r.continue():r.abort());
  await page.goto(url,{waitUntil:'load'});
  const L=s=>page.locator(s),toggle=L('#papP20GeneralObjectivesToggle'),summary=L('#papP20GeneralObjectivesSummary'),detail=L('#papP20GeneralObjectivesDetail'),project=L('#engagement_patient_goal'),analysis=L('#objectif_functional_analysis'),level=L('#papObjectiveFunctionalLevel'),goals=L('textarea[name=objectifs_ap]'),general=L('#papObjectiveGeneralReferenceDetails');
  assert.ok(await toggle.isVisible());assert.equal(await toggle.getAttribute("aria-expanded"),"true");assert.ok(await detail.isVisible());assert.ok(await level.isHidden());
  const check=value=>L('input[name=objectif_ap][value='+value+']');
  await check('maintenir_ap').check();
  await L('#papQuickModeBtn').click();
  assert.ok(await toggle.isVisible());assert.ok(await detail.isHidden());assert.ok(await general.isVisible());assert.match(await summary.innerText(),/Maintenir l’AP/);
  const refOpen=await general.evaluate(e=>e.open);
  await toggle.click();assert.ok(await detail.isVisible());assert.ok(await summary.isHidden());assert.ok(await check('maintenir_ap').isChecked());
  await check('reduire_sedentarite').check();await check('maintenir_ap').uncheck();
  await toggle.click();assert.match(await summary.innerText(),/Réduire la sédentarité/);assert.doesNotMatch(await summary.innerText(),/Maintenir/);
  assert.equal(await general.evaluate(e=>e.open),refOpen);
  await project.fill('Randonnée');assert.ok(await analysis.isVisible());assert.equal(await L('#papQuickObjectiveFunctionalToggle').count(),0);
  await analysis.fill('Dénivelé\nEscaliers');await goals.fill('Marcher avec des amis');
  await project.fill('');assert.ok(await analysis.isVisible());
  await L('#papFullModeBtn').click();assert.ok(await detail.isVisible());assert.ok(await toggle.isVisible());assert.equal(await toggle.getAttribute("aria-expanded"),"true");assert.ok(await check('reduire_sedentarite').isChecked());
  await L('#papQuickModeBtn').click();assert.ok(await detail.isHidden());assert.match(await summary.innerText(),/Réduire la sédentarité/);
  assert.equal(await analysis.inputValue(),'Dénivelé\nEscaliers');assert.equal(await goals.inputValue(),'Marcher avec des amis');
  await analysis.fill('');assert.ok(await level.isHidden());
  await page.evaluate(()=>displayHASRecommendations({cmap:['Essai A'],pneumo:[],cardio:[],effort:['Essai B'],bio:[]}));
  assert.match(await L('#hasContent').innerText(),/Essai A[\s\S]*Essai B[\s\S]*À interpréter/);
  assert.ok(await L('#refreshHAS').isVisible());
  if(width>=768){
   const heading=await L('#hasBlock > strong').boundingBox(),button=await L('#refreshHAS').boundingBox();
   assert.ok(Math.abs((heading.y+heading.height/2)-(button.y+button.height/2))<3,JSON.stringify({heading,button}));
   for(const [row,btn] of [['#apaLimitationsCompact','#toggleApaLimitationsPanel'],['.pap-orientation-heading','#papP22OrientationToggle'],['#papP20GeneralObjectivesHeading','#papP20GeneralObjectivesToggle']]){
    const a=await L(row).boundingBox(),b=await L(btn).boundingBox();assert.ok(Math.abs(a.x+a.width-b.x-b.width)<3,JSON.stringify({row,a,b}));
   }
  }
  await L('#resetConsultationBtnTop').click();await L('#confirmResetBtn').click();
  assert.ok(await level.isHidden());assert.ok(await detail.isVisible());assert.ok(!(await check('reduire_sedentarite').isChecked()));
  await L('#papQuickModeBtn').click();assert.equal(await summary.innerText(),'Non renseignés');assert.ok(await detail.isHidden());
  assert.deepEqual(errors,[]);
  console.log('P20 R5 : '+width+'px OK');
  await page.close();
 }
} finally {await browser.close();}
