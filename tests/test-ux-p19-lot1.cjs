'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{test}=require('node:test');
const html=fs.readFileSync(path.resolve(__dirname,'../medecin/generateur-crc/index.html'),'utf8');
const css=html.match(/<style id="papConsultationP19Lot1UxStyles">([\s\S]*?)<\/style>/)[1];
test('R1: traitement unique, deux lignes, croissance CSS et redimensionnement manuel',()=>{
  assert.equal((html.match(/id="traitementsActuels"/g)||[]).length,1);
  assert.match(html,/id="traitementsActuels"\s+rows="2"\s+style="width:100%; resize:vertical;"/);
  assert.match(css,/#traitementsActuels\s*\{[^}]*field-sizing:content/);
});
test('R2/R3: CSS local sans changement de visibilité, de masquage ni de contenu',()=>{
  assert.doesNotMatch(css,/\b(?:display|visibility|content|opacity|pointer-events)\s*:/);
  assert.match(css,/#papOrientationRetainedCard\s*\{[^}]*padding:6px 9px/);
  assert.match(css,/#physical_tests_panel\s+\.physical-test-comment\s*\{[^}]*padding:5px 8px/);
  assert.match(css,/#physical_tests_panel\s+\.physical-flexibility-grid\s*\{[^}]*min\(100%,240px\)/);
  assert.equal((html.match(/<details class="physical-test-domain" open>/g)||[]).length,1);
  assert.equal((html.match(/<details class="physical-test-domain">/g)||[]).length,4);
  for(const id of ['physical_tm6_cardioresp_details','physical_tm6_reference','physical_tests_enabled','physicalTestsToggleButton','physical_tests_panel','orientationApaToggleButton','orientation_coordination_details','orientation_plan_details']){
    assert.equal((html.match(new RegExp('id="'+id+'"','g'))||[]).length,1,id);
  }
  assert.match(html,/id="physical_tests_panel"\s+class="hidden physical-tests-panel"/);
});
