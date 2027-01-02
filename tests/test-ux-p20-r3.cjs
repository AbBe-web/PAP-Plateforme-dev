'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{test}=require('node:test');
const html=fs.readFileSync(path.resolve(__dirname,'../medecin/generateur-crc/index.html'),'utf8');
const css=html.match(/<style id="papP20GeneralMotivationDecisionsStyles">([\s\S]*?)<\/style>/)[1];
test('R3 : taille commune aux champs numériques historiques et aux EVA',()=>{
 assert.match(css,/\.general-data-field input\[type="number"\],\s*\.crc-page #papQuickMotivationDetail input\[type="number"\]:is\(\[name="importance_ap"\],\[name="confiance_ap"\]\)\s*\{\s*width:80px;max-width:100%;height:26px;min-height:26px/);
 for(const id of ['age_input','taille_input','poids_input'])assert.equal((html.match(new RegExp('id="'+id+'"','g'))||[]).length,1);
 for(const n of ['importance_ap','confiance_ap'])assert.match(html,new RegExp('<input type="number" name="'+n+'" min="0" max="10" placeholder="—" data-pap-p22-eva-field aria-label="[^"]+">'));
});
test('R3 : compacité motivation et bouton en mode rapide sans suppression de données',()=>{
 assert.match(css,/#papQuickMotivationDetail\.pap-quick-optional-open \{padding-block:6px;margin-top:4px\}/);
 assert.match(css,/body:is\(\.pap-quick-mode,\.pap-p22-full-mode\) #papQuickMotivationToggle \{[^}]*margin:0 0 0 auto/);
 assert.match(css,/textarea\[name="leviers"\],textarea\[name="freins"\]/);
 assert.match(html,/id="importance_patient_comment"/);
 assert.match(html,/id="confiance_patient_comment"/);
 assert.doesNotMatch(css,/display:\s*none|visibility:\s*hidden/);
});
test('R3 : décisions médicales historiques, grille limitée au mode rapide et colonnes RCV',()=>{
 assert.match(css,/body\.pap-quick-mode \.crc-page \.form-group:has\(> label > input:is\(\[name="consultation_ap"\],\[name="epreuve_effort"\]\)\) \{\s*display:grid/);
 assert.match(css,/grid-template-columns:calc\(27% \+ 8px\) repeat\(3,minmax\(0,min\(162px,calc\(\(73% - 32px\)\/3\)\)\)\)/);
 assert.match(css,/> h2 \{grid-column:1\/-1/);
 for(const name of ['consultation_ap','epreuve_effort'])for(const [i,v] of ['oui','non','peut_etre'].entries()){
  assert.equal((html.match(new RegExp('<input type="radio" name="'+name+'" value="'+v+'">','g'))||[]).length,1);
  assert.match(css,new RegExp('\\[value="'+v+'"\\]\\) \\{grid-column:'+(i+2)+'\\}'));
 }
});
