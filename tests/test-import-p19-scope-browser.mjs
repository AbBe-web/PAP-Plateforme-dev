import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)('playwright');
const url=process.env.PAP_TEST_URL||'http://127.0.0.1:8785/medecin/generateur-crc/';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined,args:['--no-sandbox']});
const fixture={meta:{questionnaire:'GPAQ'},questionnaires:{gpaq:{sedentarite:{heures_par_jour:8}}},resultats:{niveau_activite:'moyennement_actif',pas_moyens_jour_1_mois:6500},motivation:{importance_eva_0_10:7,importance_commentaire:'test',confiance_eva_0_10:6,confiance_commentaire:'test'},engagement:{activities_past:[{label:'Natation'}],activities_current:[{label:'Marche'}],preferences:{activities:[{label:'vélo'}]}}};
try{
 for(const mode of ['full','quick']){
  const page=await browser.newPage({serviceWorkers:'block'}),dialogs=[],errors=[];
  page.on('dialog',async d=>{dialogs.push(d.message());await d.accept();});
  page.on('pageerror',e=>errors.push(String(e)));
  await page.goto(url,{waitUntil:'load'});
  assert.equal(await page.evaluate(()=>typeof papOrientationT6ClearReturn),'function');
  assert.equal(await page.evaluate(()=>typeof LZString),'object','Dépendance historique LZString indisponible');
  if(mode==='quick')await page.locator('#papQuickModeBtn').click();
  await page.locator('#importJSONFile').setInputFiles({name:'patient-fictif.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
  await page.waitForFunction(()=>document.querySelector('#activities_current').value==='Marche');
  await page.waitForFunction(()=>!isImporting&&!isProgrammaticUpdate);
  assert.match(dialogs.at(-1),/^Données patient importées/);
  assert.equal(await page.locator('#niveau_moyen').isChecked(),true);
  assert.equal(await page.locator('input[name=heures_assises]').inputValue(),'8');
  assert.equal(await page.locator('#activities_past').inputValue(),'Natation');
  assert.deepEqual(errors,[]);
  console.log(mode+' : import JSON OK');
  await page.close();
 }
}finally{await browser.close();}
