"""7.7d-1b : test ciblé Chromium isolé de l’ergonomie Rapide, HTML et init réels Renforcement, styles internes,
modules réels. Pas de CSS externe, ni consultation complète, ni Safari/PWA.
Dépendances locales Python : bs4, playwright, Chromium.
"""
from pathlib import Path
from bs4 import BeautifulSoup
from playwright.sync_api import sync_playwright
import os
ROOT=Path(__file__).resolve().parents[1]
CAPTURES=Path(os.environ.get('PAP_CAPTURE_DIR','/tmp'))
CAPTURES.mkdir(parents=True,exist_ok=True)
html=(ROOT/'medecin/generateur-crc/index.html').read_text()
soup=BeautifulSoup(html,'html.parser')
host=soup.select_one('#papStrengthV19')
js=html[html.index('const PAP_RENFO_V19_EXERCISES'):html.index('            function toggleSubgroup',html.index('function initPapRenfoSynthesis()'))]
mods=['prescriptionModel.js','prescriptionProgressionModel.js','prescriptionProgressionEngine.js','prescriptionProgressionProjection.js','prescriptionProgressionRapideUI.js']
# Les états documentaires sont simulés ; les événements généraux sont ceux de l'index.
form=html[html.index('const consultationForm ='):html.index('/* =====================================\n3. INITIALISATION UI',html.index('const consultationForm ='))]
base='<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1">'+''.join(str(s) for s in soup.find_all('style'))+'<form id="consultationForm">'+str(host)+'</form>'
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox'])
    n=0
    for width in [1180,390,320]:
        page=browser.new_page(viewport={'width':width,'height':850},has_touch=width<500,is_mobile=width<500)
        errs=[]; page.on('pageerror',lambda e:errs.append(str(e)))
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
        def fill(sel,v):
            # Utiliser les événements réels de saisie ; pour les inputs numériques
            # tactiles readonly, sélectionner Autre valeur via le menu.
            el=page.locator(sel)
            if el.evaluate('(e)=>e.readOnly'):
                el.click();page.locator('#papRenfoSuggestionPortal [data-pap-manual]').click()
            el.fill(v)
        def mode(which):
            if not page.locator('#papRenfoProgressionMode'+which).is_visible():click('#papRenfoProgressionToggle')
            click('#papRenfoProgressionMode'+which)
        def field(source):return page.locator(source).locator('xpath=preceding-sibling::button[contains(@class,"pv-progression-trigger")][1]')
        def slot(trigger):return page.locator('#'+trigger.get_attribute('aria-controls'))
        def target(trigger):return slot(trigger).locator('.pv-progression-target-row :is(input,select)')
        def edit(trigger,v):
            el=target(trigger)
            if el.evaluate('(e)=>e.tagName')=='SELECT':el.select_option(v)
            else:fill('#'+el.get_attribute('id'),v)
        def action(trigger,which):slot(trigger).locator('[data-pap-progression-action="'+which+'"]').click(timeout=3000)
        def open_field(trigger):trigger.click(timeout=3000)
        def plan():return val('papProgressionPlan(papRenfoState())')
        page.on('dialog',lambda d:d.accept())
        fill('#papRenfoFrequency','2');page.locator('#papRenfoFrequency').blur()
        fill('#papRenfoDuration','20');page.locator('#papRenfoDuration').blur()
        click('#papRenfoDetailToggle')
        page.locator('[data-pap-exercise-id="RM-19"]').check(timeout=3000)
        # Le départ individuel 8 est distinct du dosage commun 10.
        val("""(()=>{const r=papRenfoState(),s=r.seances[0];papRenfoModifierSeance(r,s.id,{dosageCommun:{series:'3',reps:'10'},exercices:s.exercices.map(e=>({...e,dosage:{...e.dosage,series:'2',reps:'8',rest:'60'}}))})})()""")
        before=val('JSON.stringify(papRenfoState())');doc=val('[dirty,report]')
        click('#papRenfoProgressionToggle')
        check(page.locator('#papRenfoProgressionModeRapide').get_attribute('aria-pressed')=='true','entrée directe Rapide')
        check(all(page.locator('#papRenfoProgressionMode'+m).is_visible() for m in ['Rapide','Detaille','Normal']),'navigation permanente')
        check(all(not page.locator(x).is_visible() for x in ['#papRenfoGoalsRow','#papRenfoDays','#papRenfoZones','#papRenfoSessionEquipment','#papRenfoDoseFormat','#papRenfoExercisePanel','#papRenfoNotes','#papRenfoReset','#papRenfoRetain']),'champs initiaux masqués')
        check(val('JSON.stringify(papRenfoState())')==before,'présentation sans mutation')
        common=field('#papRenfoCommonReps');open_field(common)
        check(slot(common).locator('.pv-progression-collectif').count()==0 and target(common).input_value()=='8','une seule référence, sans sélection collective')
        check(slot(common).locator('[data-pap-progression-action="save"]').is_enabled(),'OK accessible')
        edit(common,'12');action(common,'save')
        check('12' in common.inner_text() and val('papRenfoState().seances[0].exercices[0].dosage.reps')=='8','cible 12 et départ 8')
        open_field(common);check(target(common).input_value()=='12','cible existante directement modifiable');edit(common,'14');action(common,'save')
        check(val('papRenfoState().progression.seances[0].cibles.length===1&&papRenfoState().progression.seances[0].cibles[0].cible===14'),'modification de la même référence')
        check(page.locator('[data-pap-exercise-row="0"] .pv-dose-quick').is_hidden(),'pas de doublon du dosage individuel')
        open_field(common);edit(common,'15');action(common,'cancel');open_field(common);check(target(common).input_value()=='14','annulation ne change pas cible');action(common,'cancel')
        fill('#papRenfoProgressionHorizon','6');click('#papRenfoProgressionSetHorizon')
        page.locator('#papStrengthV19').screenshot(path=str(CAPTURES/f'Guide_PAP_7_7d_1b_rapide_{width}.png'))
        open_field(common);edit(common,'12');action(common,'save')
        click('#papRenfoProgressionExamine');check(page.locator('#papRenfoProgressionReviewBody').is_visible() and '8' in page.locator('#papRenfoProgressionReviewBody').inner_text() and '12' in page.locator('#papRenfoProgressionReviewBody').inner_text(),'examen des objectifs visible après saisie réelle')
        check(page.locator('#papRenfoProgressionValidate').is_enabled(),'objectifs retenables après saisie réelle')
        click('#papRenfoProgressionCloseReview')
        click('#papRenfoProgressionModeDetaille');check(page.locator('#papRenfoProgressionModeRapide').is_visible() and page.locator('#papRenfoProgressionModeNormal').is_visible(),'navigation Détaillé')
        check(page.locator('[data-advanced-ref="exercice.reps"] input').input_value()=='12','cible commune aux deux modes')
        calendar=page.locator('#papRenfoAdvancedCalendar');calendar.locator('summary').click()
        calendar.locator('[data-calendar-choice="exercice.reps"]').check(timeout=3000)
        click('#papRenfoCalendarGenerate')
        cal=val('papProgressionLireCalendrier(papRenfoState(),papRenfoState().seances[0].id)')
        check(cal is not None and cal['semaines']==6 and cal['lignes'][0]['valeurs'][-1]['valeur']==12,'calendrier 6 semaines depuis la saisie rapide')
        calendar.get_by_role('button',name='Examiner le calendrier',exact=True).click(timeout=3000)
        save=calendar.get_by_role('button',name='Retenir ce calendrier',exact=True)
        check(save.is_enabled(),'examen calendrier permet retenue volontaire')
        save.click(timeout=3000)
        check(val('papRenfoProgressionLireRetenue(papRenfoState(),papRenfoState().seances[0].id).calendrierValide') and val('papRenfoState().seances[0].exercices[0].dosage.reps')=='8','calendrier retenu et départ intact')
        click('#papRenfoShowSummary');check(page.locator('#papRenfoSummary').is_visible(),'synthèse initiale visible en Détaillé');click('#papRenfoHideSummary')
        click('#papRenfoDetailToggle');check(page.locator('#papRenfoGoalsRow').is_visible() and page.locator('#papRenfoDoseFormat').is_visible() and page.locator('#papRenfoExercisePanel').is_visible(),'retour départ complet')
        check(val('[dirty,report]')==doc,'aucune invalidation documentaire préparatoire')
        # Plusieurs exercices : seules les cibles absentes sont accessibles collectivement.
        click("#papRenfoToggleCatalog")
        page.locator('[data-pap-exercise-id="RM-18"]').check(timeout=3000)
        mode('Rapide');open_field(common);edit(common,'16')
        group=slot(common).locator('.pv-progression-collectif');check(group.locator('input').count()==2 and group.locator('input:disabled').count()==1,'collectif protège cible existante')
        check(slot(common).locator('[data-pap-progression-action="save"]').is_disabled(),'sélection volontaire en collectif')
        group.locator('input:not(:disabled)').check();action(common,'save')
        check(val('papRenfoState().progression.seances[0].cibles.map(c=>c.cible).sort((a,b)=>a-b).join(",")')=='12,16','collectif ne remplace pas cible individuelle')
        check(not common.is_visible(),'collectif sans cible disponible masqué')
        check(val('document.documentElement.scrollWidth<=window.innerWidth+2'),'pas de débordement horizontal')
        click('#papRenfoResetTop');check(plan() is None and page.locator('#papRenfoProgressionToggle').is_visible(),'reset navigation et modèle')
        check(not errs,'aucune exception JS')
        page.close()
    print(f'{n} contrôles navigateur OK')
    browser.close()
