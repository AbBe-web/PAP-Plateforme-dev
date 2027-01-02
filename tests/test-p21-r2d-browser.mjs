// Recette navigateur P21-R2d : données fictives, vrais clics/saisies, aucune écriture du dépôt.
// Réutilise Playwright et Edge de R2c. Le banc R2b/R2c reste à rejouer séparément.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)('playwright');
const root=new URL(process.env.PAP_TEST_URL||'http://127.0.0.1:8787/');
const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined,args:['--no-sandbox']});
const btn=(page,name)=>page.getByRole('button',{name,exact:true});
const click=(page,name)=>btn(page,name).click();
const fill=async(page,selector,value)=>{
 if(/^#[dhm][1-6]$/.test(selector)&&value!==''){
  await page.locator(selector).click();
  await page.locator('#papGpaqNumericMenu button[data-value="'+value+'"]').click();
 }else await page.locator(selector).fill(String(value));
};
const val=async(page,selector,value)=>assert.equal(await page.locator(selector).inputValue(),String(value),selector);
const prior=async(page,answer)=>assert.equal(await page.getByText('Réponse précédente : '+answer,{exact:true}).isVisible(),true);
const at=async(page,suffix)=>assert.match(await page.evaluate(()=>state.navStack.at(-1)),new RegExp(suffix+'$'));
async function geometry(page,ids){
 return page.evaluate(ids=>ids.map(id=>{
  const e=document.querySelector(id), r=e.getBoundingClientRect();
  return {x:r.x,w:r.width,h:r.height,visible:r.width>0&&r.height>0};
 }),ids);
}
async function sameGeometry(page,ids,first){
 const after=await geometry(page,ids);
 for(let i=0;i<ids.length;i++){
  assert.ok(after[i].visible,ids[i]);
  for(const key of ['x','w','h']) assert.ok(Math.abs(after[i][key]-first[i][key])<2,ids[i]+' '+key);
 }
}
async function gpaq(page,mask=31){
 await click(page,'Questionnaire détaillé (GPAQ)');
 await click(page,'Commencer le questionnaire');
 for(let n=1;n<=5;n++){
  if(n===3)await click(page,'Continuer'); // introduction déplacements
  if(!(mask&(1<<(n-1)))){
   await click(page,'Non');await click(page,'Retour');await prior(page,'Non');await click(page,'Non');continue;
  }
  await click(page,'Oui');
  const ids=['#d'+n,'#h'+n,'#m'+n,'#c'+n];
  const geom=await geometry(page,ids);
  assert.equal(await btn(page,'Continuer').isDisabled(),true);
  await fill(page,ids[0],2);await val(page,ids[1],0);await fill(page,ids[2],30);
  await click(page,'Retour');
  await sameGeometry(page,ids,geom);
  await val(page,ids[0],2);await val(page,ids[1],0);await val(page,ids[2],30);
  assert.equal(await btn(page,'Continuer').isEnabled(),true);
  // Retour jusqu'au Oui/Non puis reprise de la réponse déjà renseignée.
  await click(page,'Retour');await prior(page,'Oui');await click(page,'Oui');
  await val(page,ids[0],2);await val(page,ids[1],0);await val(page,ids[2],30);
  if(n===1){
   await fill(page,ids[2],'');assert.equal(await btn(page,'Continuer').isDisabled(),true);
   await fill(page,ids[2],45);
  }
  await click(page,'Continuer');
 }
 await click(page,'Continuer'); // introduction sédentarité
 const ids=['#h6','#m6','#c6'],geom=await geometry(page,ids);
 await fill(page,'#h6',0);await fill(page,'#m6',0);await at(page,'STEPS');
 await click(page,'Retour');await sameGeometry(page,ids,geom);
 await val(page,'#h6',0);await val(page,'#m6',0);
 assert.equal(await btn(page,'Terminer').isEnabled(),true);
 // Navigation arrière possible même si l'on a volontairement effacé un champ.
 await fill(page,'#h6','');await fill(page,'#m6','');await click(page,'Retour');await click(page,'Continuer');
 await val(page,'#h6','');await val(page,'#m6','');assert.equal(await btn(page,'Terminer').isDisabled(),true);
 await fill(page,'#h6',19);assert.equal(await page.locator('#g6').isVisible(),true);
 await click(page,'Retour');await click(page,'Continuer');
 assert.equal(await page.locator('#g6').isVisible(),true);
 await fill(page,'#h6',7);await fill(page,'#m6',15);assert.equal(await page.locator('#g6').isVisible(),false);
 await click(page,'Terminer');await at(page,'STEPS');
 assert.equal(await page.evaluate(()=>state.result.met),mask===31?1920:720);
}
async function marshall(page){
 await click(page,'Questionnaire court (Marshall)');await click(page,'Jamais');await click(page,'Jamais');
 await click(page,'Retour');await prior(page,'Jamais');await click(page,'Retour');await prior(page,'Jamais');
 await click(page,'Jamais');await prior(page,'Jamais');await click(page,'1–2 fois / semaine');
 await fill(page,'#hSed',7);await fill(page,'#mSed',15);
 await click(page,'Retour');await prior(page,'1–2 fois / semaine');await click(page,'1–2 fois / semaine');
 await val(page,'#hSed',7);await val(page,'#mSed',15);
 assert.equal(await page.evaluate(()=>state.result.marshall_score),1);
}
async function engagement(page,tool,mask=31){
 const steps='input[placeholder="Ex. : 6500"]';
 await fill(page,steps,6500);await click(page,'Continuer');
 const past='#patient_activities_past',current='#patient_activities_current',history='#patient_activity_experience_comment',experience='#patient_current_activity_experience_comment';
 await fill(page,past,'tennis');await page.locator('input[name="patient_engagement_competition_past_tennis"][value="oui"]').check();
 await fill(page,current,'Danse "douce"');
 await fill(page,history,'Bon souvenir');await fill(page,experience,'À mon rythme');
 await click(page,'Retour');await val(page,steps,6500);await fill(page,steps,7000);await click(page,'Continuer');
 await val(page,past,'tennis');await val(page,current,'Danse "douce"');
 assert.equal(await page.locator('input[name="patient_engagement_competition_past_tennis"][value="oui"]').isChecked(),true);
 await val(page,history,'Bon souvenir');await val(page,experience,'À mon rythme');await click(page,'Continuer');
 const preferred='#patient_preferred_activities';
 await fill(page,preferred,'Danse "douce"');
 const intensity='input[name="patient_preferred_intensity"][value="moderee"]';
 const setting='input[name="patient_preferred_setting"][value="exterieur"]';
 const social='input[name="patient_preferred_social_mode"][value="seul"]';
 for(const id of [intensity,setting,social])await page.locator(id).check();
 await click(page,'Retour');await val(page,history,'Bon souvenir');await click(page,'Continuer');
 await val(page,preferred,'Danse "douce"');
 for(const id of [intensity,setting,social])assert.equal(await page.locator(id).isChecked(),true);
 await click(page,'Continuer');
 if(tool==='Marshall'){await click(page,'Non');await click(page,'Non');await click(page,'Oui');}
 else await click(page,'Oui');
 await fill(page,'#eva_importance_range',0);
 await click(page,'Retour');await prior(page,'Oui');await click(page,'Oui');
 await val(page,'#eva_importance_range',0);assert.equal(await page.locator('#eva_importance_value').innerText(),'0');
 await click(page,'Continuer');await fill(page,'#eva_importance_comment','Raison initiale\nDeuxième ligne');
 await click(page,'Retour');await fill(page,'#eva_importance_range',3);await click(page,'Continuer');
 await val(page,'#eva_importance_comment','Raison initiale\nDeuxième ligne');
 await fill(page,'#eva_importance_comment','Raison corrigée\nDeuxième ligne');await click(page,'Continuer');
 await fill(page,'#eva_confiance_range',2);await click(page,'Retour');await click(page,'Continuer');
 await val(page,'#eva_confiance_range',2);assert.equal(await page.locator('#eva_confiance_value').innerText(),'2');
 await click(page,'Continuer');await fill(page,'#eva_confiance_comment','Texte destiné à être effacé');
 await click(page,'Retour');await click(page,'Continuer');await val(page,'#eva_confiance_comment','Texte destiné à être effacé');
 await fill(page,'#eva_confiance_comment','');await click(page,'Continuer');
 await fill(page,'#patient_engagement_difficulties','Difficulté test');
 await fill(page,'#patient_engagement_helpers','Aide test');await click(page,'Retour');await val(page,'#eva_confiance_comment','');await click(page,'Continuer');
 await val(page,'#patient_engagement_difficulties','Difficulté test');await val(page,'#patient_engagement_helpers','Aide test');
 await click(page,'Terminer');await Promise.all([page.waitForURL(u=>u.pathname.endsWith('/print.html')),click(page,'Voir mon résumé')]);
 // Retour depuis le bilan déjà produit et modification, puis nouveau bilan/export.
 await Promise.all([page.waitForURL(u=>u.hash==='#retour'),click(page,'← Retour au questionnaire')]);
 await page.waitForFunction(()=>typeof state!=='undefined' && state.navStack.at(-1)?.endsWith('-ENGAGEMENT-CONTEXT'));
 await click(page,'Retour');await click(page,'Retour');
 await val(page,'#eva_confiance_range',2);await fill(page,'#eva_confiance_range',1);await click(page,'Continuer');
 await val(page,'#eva_confiance_comment','');await click(page,'Continuer');
 await val(page,'#patient_engagement_difficulties','Difficulté test');await click(page,'Terminer');await Promise.all([page.waitForURL(u=>u.pathname.endsWith('/print.html')),click(page,'Voir mon résumé')]);
 await page.locator('.qr-wrapper canvas').waitFor({state:'visible',timeout:15000});
  const summary=await page.locator('#content').innerText();
 assert.match(summary,/3\/10/);assert.match(summary,/1\/10/);assert.match(summary,/7000 pas/);assert.match(summary,/7 h 15 min/);
 const j=await page.evaluate(()=>JSON.parse(sessionStorage.getItem('preconsultation_final')));
 assert.equal(j.motivation.importance_eva_0_10,'3');assert.equal(j.motivation.confiance_eva_0_10,'1');
 assert.equal(j.motivation.importance_commentaire,'Raison corrigée\nDeuxième ligne');assert.equal(j.motivation.confiance_commentaire,'');
 assert.equal(j.engagement.activity_experience_comment,'Bon souvenir');assert.equal(j.engagement.current_activity_experience_comment,'À mon rythme');
 assert.equal(j.engagement.patient_difficulties,'Difficulté test');assert.equal(j.engagement.patient_helpers,'Aide test');
 const print=page;await print.waitForLoadState('load');await print.locator('.qr-wrapper canvas').waitFor({state:'visible',timeout:15000});
 assert.equal(await print.evaluate(()=>document.querySelector('#content').lastElementChild.className==='qr-wrapper' && !!(document.querySelector('.actions-buttons').compareDocumentPosition(document.querySelector('.qr-wrapper')) & Node.DOCUMENT_POSITION_FOLLOWING)),true);
 const q=await print.evaluate(()=>JSON.parse(LZString.decompressFromBase64(qrData)));
 assert.equal(q.i,'3');assert.equal(q.c,'1');assert.equal(q.ci,'Raison corrigée\nDeuxième ligne');assert.equal(q.cc,undefined);
 assert.equal(q.sd,'7:15');assert.equal(q.p,'7000');assert.equal(q.pd,'Difficulté test');assert.equal(q.ph,'Aide test');
 if(tool==='GPAQ')assert.equal(q.m,mask===31?1920:720);
 const body=await print.locator('body').innerText();
 assert.match(body,/Raison corrigée/);assert.match(body,/Difficulté test/);assert.doesNotMatch(body,/Texte destiné à être effacé/);
 const download=print.waitForEvent('download');await click(print,'💾 Télécharger');
 const file=await (await download).path(), exported=JSON.parse(await fs.readFile(file,'utf8'));
 delete exported.meta.date;delete j.meta.date; // l'ouverture recrée l'horodatage, pas le contenu
 assert.deepEqual(exported,j);
 const pdf=await print.pdf({format:'A4'});assert.equal(pdf.subarray(0,4).toString(),'%PDF');

 // P22 R4 : un lien du bilan ouvre directement la question et revient au bilan dans le même onglet.
 const reviewed=tool==='Marshall'?'MAR-Q1':'GPAQ-Q16';
 const beforeReview=await print.evaluate(()=>sessionStorage.getItem('preconsultation_final'));
 const pageCount=print.context().pages().length;
 await Promise.all([
  print.waitForURL(u=>u.hash==='#revoir='+reviewed),
  print.locator('a[href$="#revoir='+reviewed+'"]:visible').first().click()
 ]);
 await print.waitForFunction(id=>typeof state!=="undefined" && state.navStack.at(-1)===id,reviewed);
 await at(print,reviewed);
 if(tool==='Marshall')assert.equal(await print.locator('.pap-gpaq-yesno[aria-pressed=true]').innerText(),'Jamais');
 else await val(print,'#h6',7);
 await Promise.all([print.waitForURL(u=>u.pathname.endsWith('/print.html')),click(print,'Retour au bilan')]);
 await print.locator('.qr-wrapper canvas').waitFor({state:'visible',timeout:15000});
 assert.equal(print.context().pages().length,pageCount);
 assert.equal(await print.evaluate(()=>sessionStorage.getItem('preconsultation_final')),beforeReview);

 // R2d-bis : il faut réellement cliquer le lien du bilan complet.
 // Ce lien recharge index.html dans l'onglet du bilan, sans conserver l'ancien state JS.
 const frozen=await print.evaluate(()=>JSON.parse(sessionStorage.getItem('preconsultation_final')));
 await Promise.all([
  print.waitForURL(url=>url.pathname.endsWith('/patient/auto-evaluation/index.html')),
  print.getByRole('button',{name:'← Retour au questionnaire',exact:true}).click()
 ]);
 await print.waitForFunction(()=>typeof state!=='undefined' && state.navStack.at(-1)?.endsWith('-ENGAGEMENT-CONTEXT'));
 assert.deepEqual(await print.evaluate(()=>JSON.parse(sessionStorage.getItem('preconsultation_final'))),frozen);
 assert.equal(await print.evaluate(()=>state.progress.total),tool==='Marshall'?8:12);

 // Revenir jusqu'à la première question, sans accès direct aux fonctions de navigation.
 const first=tool==='Marshall'?'MAR-Q1':'GPAQ-Q1';
 for(let i=0;i<32 && (await print.evaluate(()=>state.navStack.at(-1)))!==first;i++)await click(print,'Retour');
 await at(print,first);

 // Refaire l'intégralité du parcours avec les anciennes réponses, sans ressaisie.
 if(tool==='Marshall'){
  await prior(print,'Jamais');await click(print,'Jamais');
  await prior(print,'1–2 fois / semaine');await click(print,'1–2 fois / semaine');
  await val(print,'#hSed',7);await val(print,'#mSed',15);
 }else{
  for(let n=1;n<=5;n++){
   if(n===3)await click(print,'Continuer');
   const yes=Boolean(mask&(1<<(n-1)));
   await prior(print,yes?'Oui':'Non');await click(print,yes?'Oui':'Non');
   if(yes){
    await val(print,'#d'+n,2);await val(print,'#h'+n,0);await val(print,'#m'+n,n===1?45:30);
    assert.equal(await btn(print,'Continuer').isEnabled(),true);await click(print,'Continuer');
   }
  }
  await click(print,'Continuer');
  await val(print,'#h6',7);await val(print,'#m6',15);
  assert.equal(await btn(print,'Terminer').isEnabled(),true);await click(print,'Terminer');
 }
 await val(print,steps,7000);await click(print,'Continuer');
 await val(print,past,'tennis');await val(print,current,'Danse "douce"');
 assert.equal(await print.locator('input[name="patient_engagement_competition_past_tennis"][value="oui"]').isChecked(),true);
 await val(print,history,'Bon souvenir');await val(print,experience,'À mon rythme');await click(print,'Continuer');
 await val(print,preferred,'Danse "douce"');
 for(const id of [intensity,setting,social])assert.equal(await print.locator(id).isChecked(),true);
 await click(print,'Continuer');
 if(tool==='Marshall'){
  await prior(print,'Non');await click(print,'Non');await prior(print,'Non');await click(print,'Non');
 }
 await prior(print,'Oui');await click(print,'Oui');
 await val(print,'#eva_importance_range',3);await click(print,'Continuer');
 await val(print,'#eva_importance_comment','Raison corrigée\nDeuxième ligne');await click(print,'Continuer');
 await val(print,'#eva_confiance_range',1);await click(print,'Continuer');
 await val(print,'#eva_confiance_comment','');await click(print,'Continuer');
 await val(print,'#patient_engagement_difficulties','Difficulté test');await val(print,'#patient_engagement_helpers','Aide test');
 await click(print,'Terminer');await Promise.all([print.waitForURL(u=>u.pathname.endsWith('/print.html')),click(print,'Voir mon résumé')]);
 const roundTrip=await print.evaluate(()=>JSON.parse(sessionStorage.getItem('preconsultation_final')));
 delete roundTrip.meta.date;delete frozen.meta.date;
 assert.deepEqual(roundTrip,frozen,'reparcourir sans modification ne perd aucune réponse');
 // Une modification après réouverture ne doit changer que la réponse choisie.
 await Promise.all([print.waitForURL(u=>u.hash==='#retour'),click(print,'← Retour au questionnaire')]);
 await print.waitForFunction(()=>typeof state!=='undefined' && state.navStack.at(-1)?.endsWith('-ENGAGEMENT-CONTEXT'));
 for(let i=0;i<2;i++)await click(print,'Retour');
 await val(print,'#eva_confiance_range',1);await fill(print,'#eva_confiance_range',4);await click(print,'Continuer');
 await val(print,'#eva_confiance_comment','');await click(print,'Continuer');
 await click(print,'Terminer');await Promise.all([print.waitForURL(u=>u.pathname.endsWith('/print.html')),click(print,'Voir mon résumé')]);
 const edited=await print.evaluate(()=>JSON.parse(sessionStorage.getItem('preconsultation_final')));
 delete edited.meta.date;frozen.motivation.confiance_eva_0_10='4';assert.deepEqual(edited,frozen);
 print.once('dialog',d=>d.accept());await click(print,'Recommencer');
 await print.getByRole('button',{name:'Questionnaire court (Marshall)',exact:true}).waitFor();
 assert.equal(await print.evaluate(()=>sessionStorage.getItem('preconsultation_final')),null);
}
try{
 for(const [width,tool,mask] of [[1054,'Marshall',31],[1054,'GPAQ',31],[390,'Marshall',31],[390,'GPAQ',31],[390,'GPAQ',10]]){
  const ctx=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block',acceptDownloads:true});
  const errors=[];ctx.on('page',page=>page.on('pageerror',e=>errors.push(String(e))));
  const page=await ctx.newPage();await page.goto(new URL('patient/auto-evaluation/',root).href);
  assert.equal(await page.evaluate(()=>typeof restoreGpaqDuration),'function','Version R2d chargée');
  await (tool==='Marshall'?marshall(page):gpaq(page,mask));
  await engagement(page,tool,mask);
  assert.deepEqual(errors,[]);await ctx.close();
  console.log(tool+' / '+width+' px'+(tool==='GPAQ'&&mask!==31?' / Oui-Non mixtes':'')+' : bilan → Retour au questionnaire réel, parcours complet sans ressaisie, modification, JSON, QR, PDF, reset OK');
 }
}finally{await browser.close();}
