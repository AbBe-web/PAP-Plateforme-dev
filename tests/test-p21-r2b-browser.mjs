// Exécuter sur un serveur DEV local : PAP_TEST_URL=http://127.0.0.1:8787/
// Playwright + Chromium/Edge headless. Aucune donnée réelle, aucune écriture du dépôt.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)('playwright');
const root=new URL(process.env.PAP_TEST_URL||'http://127.0.0.1:8787/');
const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined,args:['--no-sandbox']});
const btn=(page,name)=>page.getByRole('button',{name,exact:true});
async function click(page,name){await btn(page,name).click();}
async function finishPatient(page){
 await page.locator('input[placeholder="Ex. : 6500"]').fill('6500');
 // Activités et préférences facultatives, aucune donnée personnelle.
 await click(page,'Continuer');
 await click(page,'Continuer');
 await click(page,'Continuer');
 await click(page,'Oui'); // actif depuis plus de six mois
 await page.locator('#eva_importance_range').fill('7');
 await click(page,'Continuer');
 await click(page,'Continuer');
 await page.locator('#eva_confiance_range').fill('6');
 await click(page,'Continuer');
 await click(page,'Continuer');
 await click(page,'Terminer');
 await Promise.all([page.waitForURL(u=>u.pathname.endsWith('/print.html')),click(page,'Voir mon résumé')]);
}
try{
 for(const [tool,sitting] of [['Marshall',null],['Marshall','0:0'],['Marshall','7:0'],['GPAQ','7:30']]){
  const ctx=await browser.newContext({serviceWorkers:'block',acceptDownloads:true});
  const page=await ctx.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(String(e)));
  const loaded=page.waitForResponse(r=>r.url().endsWith('/core/activity-assessment/questionnaire-rules.js'));
  await page.goto(new URL('patient/auto-evaluation/',root).href);
  assert.equal((await loaded).ok(),true);
  assert.equal(await page.evaluate(()=>typeof PAPActivityQuestionnaires.calculateGpaq),'function');
  if(tool==='Marshall'){
   await click(page,'Questionnaire court (Marshall)');
   await click(page,'≥ 3 fois / semaine');
   await click(page,'Jamais');
   assert.equal(await page.evaluate(()=>state.result.marshall_score),4);
   // Retour et autre réponse : 4 + 1 = 5, sans changement de statut.
   await click(page,'Retour');
   await click(page,'1–2 fois / semaine');
   assert.equal(await page.evaluate(()=>state.result.marshall_score),5);
   if(sitting!==null){const [h,m]=sitting.split(':');await page.locator('#hSed').fill(h);await page.locator('#mSed').fill(m);}
  }else{
   await click(page,'Questionnaire détaillé (GPAQ)');
   await click(page,'Commencer le questionnaire');
   await click(page,'Oui'); // travail intense, réponse ensuite révoquée
   await page.locator('#d1').click();await page.locator('#papGpaqNumericMenu button[data-value="3"]').click();
   await page.locator('#h1').click();await page.locator('#papGpaqNumericMenu button[data-value="1"]').click();
   await click(page,'Continuer');
   await click(page,'Retour');
   await click(page,'Retour');
   await click(page,'Non');
   assert.equal(await page.evaluate(()=>state.gpaq.wi_d),undefined);
   await click(page,'Oui'); // travail modéré
   assert.equal(await page.locator('#d2 option[value="8"]').count(),0);
   await page.locator('#m2').click();await page.locator('#papGpaqNumericMenu button[data-value="5"]').click();
   assert.equal(await page.locator('#c2').isDisabled(),true);
   await page.locator('#d2').click();await page.locator('#papGpaqNumericMenu button[data-value="5"]').click();
   assert.equal(await page.locator('#papGpaqNumericMenu button[data-value="9"]').count(),0);
   assert.equal(await page.locator('#c2').isDisabled(),true);
   assert.equal(await page.locator('#h2').inputValue(),'0');
   await page.locator('#m2').click();await page.locator('#papGpaqNumericMenu button[data-value="30"]').click();
   assert.equal(await page.evaluate(()=>state.navStack.at(-1)),'GPAQ-INTRO-TRANSPORT');
   await click(page,'Continuer'); // intro déplacements
   await click(page,'Non');
   await click(page,'Non');
   await click(page,'Non');
   await click(page,'Continuer'); // intro sédentarité
   await page.locator('#h6').click();await page.locator('#papGpaqNumericMenu button[data-value="7"]').click();
   await page.locator('#m6').click();await page.locator('#papGpaqNumericMenu button[data-value="30"]').click();
   assert.equal(await page.evaluate(()=>state.navStack.at(-1)),'GPAQ-STEPS');
   assert.equal(await page.evaluate(()=>state.result.met),600);
  }
  await finishPatient(page);
  await page.locator('.qr-wrapper canvas').waitFor({state:'visible',timeout:15000});
  const summary=await page.locator('#content').innerText();
  assert.match(summary, tool==='Marshall'?/suffisamment actif/:/600 MET-min\s*\/\s*semaine/);
  const print=page;
  print.on('pageerror',e=>errors.push(String(e)));
  await print.waitForLoadState('load');
  await print.locator('.qr-wrapper canvas').waitFor({state:'visible',timeout:15000});
 assert.equal(await print.evaluate(()=>document.querySelector('#content').lastElementChild.className==='qr-wrapper' && !!(document.querySelector('.actions-buttons').compareDocumentPosition(document.querySelector('.qr-wrapper')) & Node.DOCUMENT_POSITION_FOLLOWING)),true);
  const qr=await print.evaluate(()=>({encoded:qrData,decoded:JSON.parse(LZString.decompressFromBase64(qrData))}));
  assert.equal(qr.decoded.q,tool);
  assert.equal(qr.decoded.sd,sitting);
  if(tool==='GPAQ')assert.equal(qr.decoded.m,600);
  const downloadP=print.waitForEvent('download');
  await click(print,'💾 Télécharger');
  const download=await downloadP;
  const file=await download.path();
  const data=JSON.parse(await fs.readFile(file,'utf8'));
  assert.equal(data.meta.questionnaire,tool);
  assert.equal(Number(data.resultats.pas_moyens_jour_1_mois),6500);
  assert.equal(Number(data.motivation.importance_eva_0_10),7);
  assert.equal(Number(data.motivation.confiance_eva_0_10),6);
  if(tool==='GPAQ')assert.equal(data.resultats.met_minutes_semaine,600);
  else assert.equal(data.questionnaires.marshall.q1+data.questionnaires.marshall.q2,5);
  const pdf=await print.pdf({format:'A4'});
  assert.equal(pdf.subarray(0,4).toString(),'%PDF');
  for(const [mode,kind] of [['full','JSON'],['quick','QR']]){
   const doc=await ctx.newPage();
   doc.on('pageerror',e=>errors.push(String(e)));
   doc.on('dialog',d=>d.accept());
   await doc.goto(new URL('medecin/generateur-crc/',root).href,{waitUntil:'load'});
   if(mode==='quick')await doc.locator('#papQuickModeBtn').click();
   if(kind==='JSON')await doc.locator('#importJSONFile').setInputFiles(file);
   else await doc.evaluate(encoded=>importPatientJSON(encoded),qr.encoded);
   const id=tool==='Marshall'?'#niveau_actif':'#niveau_moyen';
   await doc.waitForFunction(s=>document.querySelector(s)?.checked && !isImporting && !isProgrammaticUpdate,id);
   assert.equal(await doc.locator('input[name=questionnaire][value="'+tool+'"]').isChecked(),true);
   assert.equal(await doc.locator('input[name=heures_assises]').inputValue(),sitting===null?'':sitting==='0:0'?'0':sitting==='7:0'?'7':'7.5');
   if(sitting===null){
    assert.equal(await doc.locator('input[name=sedentaire]:checked').count(),0);
   }else{
    assert.equal(await doc.locator('input[name=sedentaire][value="'+(sitting==='0:0'?'non_sedentaire':'sedentaire')+'"]').isChecked(),true);
   }
   if(sitting==='7:0'){
    if(mode==='quick' && !(await doc.locator('#papSedHeures').isVisible()))
      await doc.locator('#papQuickApDetailsToggle').click();
    await doc.locator('#papSedHeures').selectOption('6');
    await doc.locator('#papSedMinutes').selectOption('45');
    assert.equal(await doc.locator('input[name=sedentaire][value="non_sedentaire"]').isChecked(),true);
    await doc.locator('#papSedHeures').selectOption('7');
    await doc.locator('#papSedMinutes').selectOption('0');
    assert.equal(await doc.locator('input[name=sedentaire][value="sedentaire"]').isChecked(),true);
    await doc.locator('input[name=sedentaire][value="non_sedentaire"]').check();
    assert.equal(await doc.locator('input[name=sedentaire][value="non_sedentaire"]').isChecked(),true);
   }
   await doc.close();
  }
  assert.deepEqual(errors,[]);
  console.log(tool+' / durée assise '+String(sitting)+': calcul, bilan, PDF, JSON, QR réel (hors caméra), imports médecin OK');
  await ctx.close();
 }
}finally{await browser.close();}
