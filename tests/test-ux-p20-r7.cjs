'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{test}=require('node:test');
const html=fs.readFileSync(path.resolve(__dirname,'../medecin/generateur-crc/index.html'),'utf8');
const css=html.match(/<style id="papP20ConsultationFinishStyles">([\s\S]*?)<\/style>/)[1];
test('R7 : typographie locale, cinq libellés généraux harmonisés et retrait de la grille',()=>{
 assert.match(css,/#consultationForm h2 \{font-size:1rem;font-weight:600;line-height:1.35;color:#0056b3\}/);
 assert.match(css,/#consultationForm \.general-data-grid \{padding-inline-start:10px;box-sizing:border-box\}/);
 assert.match(css,/\.general-data-label,[\s\S]*?\.pap-objectives-subtitle \{font-size:\.875rem;line-height:1.3;font-weight:600;color:#0056b3\}/);
 assert.match(css,/\.pap-objectives-level-title,[\s\S]*?papOrientationRetainedCard > div:first-child \{\s*font-size:\.875rem;font-weight:600!important;line-height:1.3;color:#1f2937/);
 assert.match(css,/body\.pap-quick-mode \.pap-orientation-section:has\(#orientation_ap_toggle:not\(:checked\)\) #papOrientationRetainedCard \{padding-inline-start:18px!important\}/);
});
test('R7 : deux radios historiques uniques et aide compacte indépendante des ressources sélectionnées',()=>{
 const form=html.slice(html.indexOf('<form id="consultationForm">'),html.indexOf('</form>',html.indexOf('<form id="consultationForm">')));
 const row=form.slice(form.indexOf('id="papP20ResourcesHeading"'),form.indexOf('id="clinicalCognitivePatientV2"'));
 assert.match(row,/Ressources complémentaires remises au patient\.e/);
 assert.match(row,/type="button" id="papP20ResourcesInfo"[^>]*data-pv-help="papP20ResourcesHelp"/);
 assert.match(row,/<div id="papP20ResourcesHelp" data-pap-simple-help>.*en dehors des ordonnances et des fiches d’exercices\.<\/div>/);
 assert.deepEqual([...row.matchAll(/name="fiches_promotion" value="([^"]+)"/g)].map(m=>m[1]),['oui','non']);
 assert.equal([...form.matchAll(/name="fiches_promotion"/g)].length,2);
 for(const id of ['clinicalCognitivePatientV2','selectedPatientMessagesPreviewV2','resourceSelectionBlock','resourceSelectionContainer','mentionPatientResourcesInCRC','clinicalCognitiveReferenceV2'])assert.equal([...form.matchAll(new RegExp('id="'+id+'"','g'))].length,1);
 assert.doesNotMatch(form,/Informations et ressources pour le patient|>\s*Ressources complémentaires remises\s*<|Autres fiches d’information sur l’activité physique remises au patient/);
 assert.match(html,/fiches_promotion: document\.querySelector\('input\[name="fiches_promotion"\]:checked'\)\?\.value \|\| null/);
 assert.match(css,/#papP20ResourcesHeading \{display:flex;align-items:center;gap:4px 16px;flex-wrap:wrap/);
});
test('R7 : destinataire compact sans modifier radios ni masquage ordonnance directe',()=>{
 const row=html.slice(html.indexOf('id="papCourrierDestinataireSection"'),html.indexOf('id="papDateDocumentSectionNumber"'));
 assert.match(row,/<h2>12\/ Destinataire du courrier :<\/h2>/);
 assert.deepEqual([...row.matchAll(/name="destinataire" value="([^"]+)"/g)].map(m=>m[1]),['consoeur','confrere']);
 assert.match(css,/#papCourrierDestinataireSection:not\(\.hidden\) \{\s*display:grid/);
 assert.match(css,/@media\(max-width:700px\)[\s\S]*?#papCourrierDestinataireSection > h2 \{grid-column:1\/-1\}/);
 assert.match(html,/courrierDestinataireSection\.classList\.toggle\(\s*"hidden",\s*isDirectMode\s*\)/);
 assert.match(html,/dateSectionNumber\.textContent = isDirectMode \? "12\/" : "13\/"/);
});
test('R7B : sous-titres 1, 2, 4, 8 et 10 gris foncé semi-gras uniforme et repère général discret',()=>{
 const finish=css.slice(css.indexOf('/* P20-R7B'),css.indexOf('/* Les champs existants'));
 const [selectors,rule]=finish.split('{');
 for(const selector of ['.general-data-label','.pap-p20-label','#papBiologyHeading','.pap-ap-sedentarite-block > h3','.pap-ap-current-subtitle','.pap-ap-target-block > h3','h3.pap-objectives-level-title','.pap-objectives-subtitle','#papOrientationRetainedCard > div:first-child'])assert.ok(selectors.includes(selector),selector);
 assert.match(rule,/font-size:\.875rem;font-weight:650!important;color:#3b4149;line-height:1.3/);
 assert.match(finish,/#papObjectiveGeneralReferenceDetails > summary > \.pap-cognitive-ux-section-title \{\s*font-size:\.8rem;font-weight:500;color:#475569;line-height:1.3/);
 assert.doesNotMatch(finish,/display:|visibility:|padding:|margin:/);
});

test('R7C : suppression de la note redondante, champ projet historique conservé',()=>{
 assert.doesNotMatch(html,/Projet initial pouvant être repris, précisé ou reformulé lors de la discussion\./);
 assert.match(html,/<textarea\s+id="engagement_patient_goal"\s+class="pap-objectives-textarea"\s+rows="1"\s+placeholder="Ex\. reprendre le vélo avec des amis ; refaire ses courses seul\(e\) ; continuer les randonnées\.\.\."\s*>\s*<\/textarea>/);
});
