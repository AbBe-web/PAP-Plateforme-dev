"""P2c-1 : protection du départ dans les deux modes Progressif, Chromium isolé. Données fictives, sources préparées via API métier."""
from pathlib import Path
from bs4 import BeautifulSoup
from playwright.sync_api import sync_playwright
import os
ROOT=Path(__file__).resolve().parents[1]
html=(ROOT/'medecin/generateur-crc/index.html').read_text()
soup=BeautifulSoup(html,'html.parser')
host=soup.select_one('#papStrengthV19')
js=html[html.index('const PAP_RENFO_V19_EXERCISES'):html.index('            function toggleSubgroup',html.index('function initPapRenfoSynthesis()'))]
mods=['prescriptionModel.js','prescriptionProgressionModel.js','prescriptionProgressionEngine.js','prescriptionProgressionProjection.js','prescriptionProgressionRapideUI.js']
# Les états documentaires sont simulés ; les événements généraux sont ceux de l'index.
form=html[html.index('const consultationForm ='):html.index('/* =====================================\n3. INITIALISATION UI',html.index('const consultationForm ='))]
base='<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1">'+''.join(str(s) for s in soup.find_all('style'))+'<div style="height:950px"></div><form id="consultationForm">'+str(host)+'</form><div style="height:1100px"></div>'
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox'])
    n=0
    for width in [1180,900,390,320]:
        page=browser.new_page(viewport={'width':width,'height':850},has_touch=width<500,is_mobile=width<500)
        errs=[]; page.on('pageerror',lambda e:errs.append(str(e)));page.on('console',lambda m:errs.append(m.text) if m.type=='error' else None)
        page.set_content(base)
        for m in mods: page.add_script_tag(content=(ROOT/'core'/m).read_text())
        page.add_script_tag(content='let prescriptionModel=createPrescriptionModel();let dirty=0,report=0,orientation=0;function markPrescriptionDirty(){dirty++}function handleFormModification(){report++}function updateOrientationHelp(){orientation++}')
        page.add_script_tag(content=js+'\n'+form+'\ninitPapRenfoSynthesis();')
        def check(cond,name):
            global n
            assert cond, f'{width}px : {name} — JS {errs}'
            n+=1;print(f'OK {width}px {name}',flush=True)
        def val(expr): return page.evaluate(expr)
        def click(sel): page.locator(sel).click(timeout=3000)
        def pure():return val('JSON.stringify(papRenfoState())')
        def source():return val('JSON.stringify({etat:papRenfoState().etat,general:papRenfoState().general,seances:papRenfoState().seances})')
        def docs():return val('JSON.stringify([dirty,report,orientation])')
        val("""(()=>{const r=papRenfoState(),a=r.seances[0];const v=x=>({source:'seance',valeur:String(x)});papRenfoModifierSeance(r,a.id,{nom:'A',frequence:v(2),duree:v(20),exercices:[{id:'RM-18',dosage:{mode:'dyn',series:'2',reps:'8',repDuration:'3',rest:'30'}},{id:'RM-01',dosage:{mode:'dyn',series:'2',reps:'8',side:'Les deux',perSide:true,rightReps:'8',leftReps:'9'}}],dosageCommun:{series:'3',reps:'10'},organisation:{format:'circuit',rounds:'2'}});papRenfoRetenirSeance(r,a.id);window.aId=a.id;})()""")
        click('#papRenfoDetailToggle');click('#papRenfoAddSession');click('#papRenfoCreateBlank')
        val("""(()=>{const r=papRenfoState(),b=r.seances[1];const v=x=>({source:'seance',valeur:String(x)});papRenfoModifierSeance(r,b.id,{nom:'B',frequence:v(1),duree:v(15)});papRenfoRetenirSeance(r,b.id);window.bId=b.id;})()""")
        click(f'[data-pap-session-id="{val("aId")}"]');click('#papRenfoProgressionToggle')
        if page.locator('#papRenfoToggleSelected').get_attribute('aria-expanded')=='false':click('#papRenfoToggleSelected')
        row=page.locator('[data-pap-exercise-row="0"]')
        if row.locator('[data-pap-dose-toggle]').get_attribute('aria-expanded')=='false':row.locator('[data-pap-dose-toggle]').click()
        other=page.locator('[data-pap-exercise-row="1"] [data-pap-dose-toggle]')
        if other.get_attribute('aria-expanded')=='false':other.click()
        field=row.locator('.pv-dose-editor [data-pap-dose-field="mode"]')
        check(field.is_visible() and field.is_disabled() and field.input_value()=='dyn','Exécution visible mais non éditable (défaut P2a)')
        before=source();d=docs()
        # Événements forcés : le navigateur interdit déjà l'édition native.
        def attack(sel):
            return page.locator(sel).evaluate_all('''els=>{for(const e of els){if(e.tagName==='SELECT'){const next=[...e.options].find(o=>o.value!==e.value);if(next)e.value=next.value;}else if(e.matches('input[type=checkbox],input[type=radio]'))e.checked=!e.checked;else if(e.matches('input,textarea'))e.value=e.type==='number'?'5':'essai adverse';for(const t of ['input','change'])e.dispatchEvent(new Event(t,{bubbles:true,cancelable:true}));if(e.tagName==='BUTTON')e.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true}));}return els.length;}''')
        accept_dialog=False
        page.on('dialog',lambda d:d.accept() if accept_dialog else d.dismiss())
        for sel,name in [('.pv-dose-editor [data-pap-dose-field="mode"]','mode'),('.pv-dose-editor [data-pap-dose-field]:not([data-pap-dose-field="mode"])','dosage, côtés, charge, notes'),('.pv-dose-editor [data-pap-time-part]','repos individuels'),('#papRenfoDosePanel [data-pap-common],#papRenfoDosePanel [data-pap-organisation],#papRenfoDosePanel [data-pap-time-part]','dosage commun, organisation et temps'),('#papRenfoGoal,#papRenfoExtraGoal,#papRenfoFrequency,#papRenfoDuration,#papRenfoEffort,#papRenfoPractice,#papRenfoNotes,#papRenfoSessionName,#papRenfoSessionEquipment,#papRenfoZones input','champs initiaux'),('[data-pap-use-common],[data-pap-overwrite-common],#papRenfoApplyCommon,#papRenfoApplyCommonNear,#papRenfoResetDose,#papRenfoClearExerciseDoses,[data-pap-dose-level]','commandes de dosage'),('[data-pap-exercise-action],#papRenfoRemoveSession,#papRenfoRetainSession,#papRenfoCreateBlank,[data-pap-prefill-from],#papRenfoPreset,#papRenfoResetExercises,[data-pap-exercise-id]','structure et retenue'),('.pv-variant-initial :is(input,select,button),.pv-variant-authorisation :is(input,select,textarea,button)','variantes initiales')]:
            count=attack(sel);check(count>0 and source()==before and docs()==d,'événements forcés bloqués : '+name+f' ({count} contrôles)')
        check(field.input_value()=='dyn','valeur affichée restaurée après événement forcé')
        check(page.locator('#papRenfoFrequency').is_disabled(),'source fréquence verrouillée')
        check(page.locator('#papRenfoAddSession').is_enabled() and page.locator('#papRenfoToggleSelected').is_enabled(),'navigation et accès lecture préservés')
        h=page.locator('#papRenfoProgressionHorizon');h.fill('6');click('#papRenfoProgressionSetHorizon')
        trigger=page.locator('#papRenfoFrequency').locator('xpath=preceding-sibling::button[contains(@class,"pv-progression-trigger")][1]');trigger.click();slot=page.locator('#'+trigger.get_attribute('aria-controls'));target=slot.locator('.pv-progression-target-row input')
        check(target.is_enabled() and val('JSON.parse(document.querySelector(".pv-progression-target-row input").dataset.papProgressionSuggestions).includes("4")'),'cible et suggestions conservées malgré source désactivée')
        if target.evaluate('e=>e.readOnly'):
            target.click();page.locator('#papRenfoSuggestionPortal [data-pap-manual]').click()
        target.fill('4');slot.locator('[data-pap-progression-action="save"]').click()
        check(val('papProgressionPlan(papRenfoState()).seances[0].cibles[0].cible')==4 and source()==before and docs()==d,'cible enregistrée sans modifier départ ni documents')
        click('#papRenfoProgressionModeDetaille')
        check(page.locator('#papRenfoFrequency').is_disabled() and attack('#papRenfoFrequency,#papRenfoCreateBlank')>0 and source()==before and docs()==d,'garde aussi en Détaillé progressif')
        click(f'[data-pap-session-id="{val("bId")}"]');check(page.locator('#papRenfoFrequency').is_disabled() and source()==before,'séance B source protégée')
        click(f'[data-pap-session-id="{val("aId")}"]');click('#papRenfoProgressionModeRapide');check(source()==before,'retour Rapide préserve A et B')
        click('#papRenfoAddSession');check(page.locator('#papRenfoDetailToggle').get_attribute('aria-pressed')=='true' and page.locator('#papRenfoCreateBlank').is_visible() and source()==before,'ajouter un type ouvre Détaillée sans mutation')
        click('#papRenfoCreateBlank');check(val('papRenfoState().seances.length')==3,'création explicite dans Détaillée disponible')
        click(f'[data-pap-session-id="{val("aId")}"]');field=row.locator('.pv-dose-editor [data-pap-dose-field="mode"]')
        check(field.is_enabled(),'Exécution à nouveau éditable en Détaillée')
        accept_dialog=True
        field.select_option('iso_repete');check(val('papRenfoState().seances[0].exercices[0].dosage.mode')=='iso_repete','modification explicite du départ fonctionne en Détaillée')
        check(val('papProgressionPlan(papRenfoState()).seances[0].cibles[0].cible')==4,'cible conservée après retour initial')
        click('#papRenfoProgressionToggle');check(page.locator('#papRenfoFrequency').is_disabled(),'retour Progressif reverrouille')
        click('#papRenfoBottomNormal');check(page.locator('#papRenfoFrequency').is_enabled(),'retour Synthétique déverrouille')
        check(not errs,'aucune exception JS')
        page.close()
    browser.close();print(f'{n} contrôles OK',flush=True)
