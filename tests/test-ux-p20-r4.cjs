'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{test}=require('node:test');
const html=fs.readFileSync(path.resolve(__dirname,'../medecin/generateur-crc/index.html'),'utf8');
const css=html.match(/<style id="papP20ObjectivesCompactStyles">([\s\S]*?)<\/style>/)[1];
test('R4 : seuls espacements des décisions 6 et 7 et de la section 8',()=>{
 assert.match(css,/\.form-group:has\(> label > input:is\(\[name="consultation_ap"\],\[name="epreuve_effort"\]\)\) \{margin-bottom:5px\}/);
 assert.match(css,/\.form-group:has\(> \.pap-objectives-level\) > h2 \{margin-top:7px\}/);
 assert.doesNotMatch(css,/input\[type="radio"\]|grid-template-columns/);
});
test('R4 : les trois textareas uniques, une ligne initiale, auto-hauteur native et repli avec défilement',()=>{
 for(const control of ['id="engagement_patient_goal"','id="objectif_functional_analysis"','name="objectifs_ap"']){
  const re=new RegExp('<textarea\\s+'+control+'\\s+class="pap-objectives-textarea"\\s+rows="1"');
  assert.match(html,re);
  assert.equal((html.match(new RegExp('<textarea\\s+'+control,'g'))||[]).length,1);
 }
 assert.match(css,/min-height:30px;[^}]*overflow-y:auto/);
 assert.match(css,/@supports \(field-sizing:content\)[\s\S]*field-sizing:content;height:auto!important/);
 assert.match(html,/function initPapObjectiveTextareaAutosize\(\)/);
 assert.match(html,/textarea\.style\.height = "auto"/);
 assert.match(html,/textarea\.scrollHeight/);
 assert.match(html,/Un objectif par ligne\. Objectifs intermédiaires possibles si utiles\./);
});
test('R4/R5 : analyse fonctionnelle sans cadre externe, aide et condition historique préservées',()=>{
 const r5=html.match(/<style id="papP20FinalConsultationStyles">([\s\S]*?)<\/style>/)[1];
 assert.match(r5,/#papQuickObjectiveFunctionalDetail \{margin:0;padding:0;border:0\}/);
 assert.match(css,/\+ div \{\s*font-size:\.8rem!important/);
 assert.match(html,/id="papObjectiveFunctionalLevel" class="sub-group pap-objectives-level" hidden/);
 assert.match(html,/<div id="papQuickObjectiveFunctionalDetail">/);
 assert.match(html,/Facultatif — préciser les exigences concrètes du projet si utile\./);
 assert.doesNotMatch(html,/id="papQuickObjectiveFunctionalToggle"/);
});
