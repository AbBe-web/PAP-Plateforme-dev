'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{test}=require('node:test');
const html=fs.readFileSync(path.resolve(__dirname,'../medecin/generateur-crc/index.html'),'utf8');
const css=html.slice(html.indexOf('/* Cadre de pratique retenu : marges seules'),html.indexOf('</style>',html.indexOf('/* Cadre de pratique retenu : marges seules')));
test('Orientation et objectifs : uniquement des marges ciblées, sans masquage ni dimensions des contrôles',()=>{
 assert.match(css,/#papOrientationRetainedCard\s*\{row-gap:5px\}/);
 assert.match(css,/#papOrientationRetainedCard > div:first-child\s*\{margin-bottom:4px!important\}/);
 assert.match(css,/input\[name="orientation_framework"\]\) > label\s*\{\s*margin-block:2px/);
 assert.match(css,/input\[name="orientation_ap"\]\)\s*\{margin-block:1px\}/);
 assert.match(css,/#papOrientationRetainedCard > div:last-child\s*\{margin-top:4px!important\}/);
 assert.match(css,/input\[name="objectif_ap"\]\)\s*\{margin-block:2px!important\}/);
 assert.doesNotMatch(css,/\b(?:display|visibility|font-size|width|height|padding|column-gap)\s*:/);
});
test('Cadres et professionnels inchangés, indépendants du panneau d’aide, quatre objectifs présents',()=>{
 const a=html.indexOf('id="papOrientationRetainedCard"'), b=html.indexOf('id="orientation_coordination_details"',a);
 assert.ok(a>=0&&b>a);
 const card=html.slice(a,b);
 const values=(s,n)=>[...s.matchAll(new RegExp('name="'+n+'"\\s+value="([^"]+)"','g'))].map(m=>m[1]);
 assert.deepEqual(values(card,'orientation_framework'),['rehabilitation','apa','supervisedOrdinaryAP','autonomousOrdinaryAP']);
 assert.deepEqual(values(card,'orientation_ap'),['kine','ergo','psychomot']);
 assert.deepEqual(values(html,'objectif_ap'),['augmenter_ap','maintenir_ap','reduire_sedentarite','progresser_recommandations']);
 assert.match(html,/id="orientationApaToggleButton"[\s\S]*?aria-expanded="false"/);
 assert.doesNotMatch(card.replace(/aria-hidden="true"/g,""),/\bhidden\b|display:none/);
});
