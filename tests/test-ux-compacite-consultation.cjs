'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{test}=require('node:test');
const html=fs.readFileSync(path.resolve(__dirname,'../medecin/generateur-crc/index.html'),'utf8');
const css=html.match(/<style id="papConsultationCompactUxStyles">([\s\S]*?)<\/style>/)[1];
test('Compacité consultation : sept ajustements locaux, aucune règle de masquage ni modification des dimensions de cases',()=>{
 for(const r of [
 /\.pathologies-grid\s*\{row-gap:10px\}/,
 /\.pathologies-grid > div > strong\s*\{margin-bottom:3px!important\}/,
 /\.pathologies-grid > div > label\s*\{margin-block:2px\}/,
 /#papMedicalContextSection > label,[\s\S]*?margin-block:3px/,
 /#papBiologyHeading\s*\{margin:8px 0 2px!important\}/,
 /#traitementsActuels\s*\{margin-top:4px\}/,
 /#niveau-vise-container\s*\{margin-bottom:0\}/,
 /\.pap-physical-tests-heading\s*\{margin-top:8px\}/,
 /\[name="consultation_ap"\],\[name="epreuve_effort"\][\s\S]*?margin-bottom:4px/,
 /\.pap-objectives-level\s*\{margin-top:6px\}/
 ])assert.match(css,r);
 assert.doesNotMatch(css,/\b(?:display|visibility|font-size|width|height|grid-template-columns|column-gap)\s*:/);
 assert.match(html,/id="traitementsActuels"\s+rows="5"\s+style="width:100%; resize:vertical;"/);
});
test('Les champs cliniques et les identifiants de bascule restent présents et uniques',()=>{
 const pathologies=html.slice(html.indexOf('<div class="pathologies-grid">'),html.indexOf('id="clinicalCognitiveSafetyV2"'));
 const values=[...pathologies.matchAll(/class="patho" value="([^"]+)"/g)].map(m=>m[1]);
 assert.deepEqual(values,['hta','coronaropathie','icc','aomi','dt1','dt2','obesite','bpco','asthme','avc','parkinson','sep','lombalgie','arthrose','pr','spa','depression','schizophrenie','cancer','pa_maintien','pa_chute','grossesse','post_partum']);
 for(const id of ['papMedicalContextSection','papBiologyHeading','traitementsActuels','physicalTestsToggleButton','physicalTestsBlock'])assert.equal((html.match(new RegExp('id="'+id+'"','g'))||[]).length,1,id);
 for(const name of ['consultation_ap','epreuve_effort'])assert.deepEqual([...html.matchAll(new RegExp('<input type="radio" name="'+name+'" value="([^"]+)"','g'))].map(m=>m[1]),['oui','non','peut_etre']);
 assert.match(html,/id="papObjectiveFunctionalLevel" class="sub-group pap-objectives-level" hidden/);
});
