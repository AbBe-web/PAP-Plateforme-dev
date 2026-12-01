"""7.7d-1d : test ciblé Chromium isolé du récapitulatif et accès calendrier, HTML et init réels Renforcement, styles internes,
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
        source=val('JSON.stringify(papRenfoState().seances)');doc=val('[dirty,report]')
        click('#papRenfoProgressionToggle');fill('#papRenfoProgressionHorizon','6');click('#papRenfoProgressionSetHorizon')
        common=field('#papRenfoCommonReps');open_field(common);edit(common,'12');slot(common).locator('.pv-progression-collectif input[type=checkbox]:not(:disabled)').check();action(common,'save')
        freq=field('#papRenfoFrequency');open_field(freq);edit(freq,'3');action(freq,'save')
        review=page.locator('#papRenfoProgressionReview');reviewBody=review.locator('#papRenfoProgressionReviewBody');table=reviewBody.locator('.pv-objectifs-review-table')
        check(table.count()==0 and page.locator('#papRenfoValidateSimple').is_enabled(),'Simple sans récapitulatif redondant, retenue disponible');mode('Detaille')
        before=val('JSON.stringify(papRenfoState())');click('#papRenfoProgressionExamine')
        check(reviewBody.is_visible() and reviewBody.get_attribute('data-examen')=='detail','examen visible et état accessible')
        check(table.locator('thead th').all_text_contents()==['Paramètre','Départ','Cible'],'en-têtes explicites')
        rows=table.locator('tbody tr').all()
        check(len(rows)==2,'deux objectifs, sans autres paramètres')
        check(any('Pompes classiques' in r.locator('th').inner_text() and r.locator('td').all_text_contents()==['8','12'] for r in rows),'répétitions départ 8, cible 12')
        check(any('éance' in r.locator('th').inner_text() and r.locator('td').all_text_contents()[0].startswith('2') and r.locator('td').all_text_contents()[1].startswith('3') for r in rows),'fréquence départ 2, cible 3')
        check('40 min/sem.' in reviewBody.inner_text() and '60 min/sem.' in reviewBody.inner_text(),'bilan de départ et final exacts')
        check(val('JSON.stringify(papRenfoState())')==before and val('[dirty,report]')==doc,'examen sans mutation ni invalidation documentaire')
        check(review.locator('#papRenfoProgressionValidate').is_enabled(),'retenue objectifs disponible')
        check(val('document.documentElement.scrollWidth<=window.innerWidth+2'),'pas de débordement horizontal du tableau')
        review.screenshot(path=str(CAPTURES/f'Guide_PAP_7_7d_1d_objectifs_{width}.png'))
        click('#papRenfoProgressionCloseReview');check(reviewBody.is_visible() and 'Récapitulatif des objectifs' in reviewBody.inner_text() and reviewBody.get_attribute('data-examen')=='compact','retour réversible au récapitulatif compact')
        click('#papRenfoProgressionModeDetaille')
        calendar=page.locator('#papRenfoAdvancedCalendar');check(calendar.locator('summary').is_visible() and 'Calculer' in calendar.locator('summary').inner_text(),'accès calendrier identifiable')
        calendar.locator('summary').click()
        check(calendar.locator('[data-calendar-choice]:checked').count()==0,'aucun choix implicite')
        click('#papRenfoCalendarGenerate');check(not val('papProgressionLireCalendrier(papRenfoState(),papRenfoState().seances[0].id)'),'aucun calcul sans choix')
        calendar.get_by_role('button',name='Sélectionner toutes les cibles calculables').click();click('#papRenfoCalendarGenerate')
        cal=val('papProgressionLireCalendrier(papRenfoState(),papRenfoState().seances[0].id)')
        check(cal and cal['semaines']==6 and len(cal['lignes'])==2,'calendrier six semaines calculé sur choix explicite')
        examine=calendar.get_by_role('button',name='Examiner le calendrier',exact=True)
        tableCal=calendar.locator('.pv-calendar-table');check(examine.bounding_box()['y']<tableCal.bounding_box()['y'],'examen accessible avant le tableau')
        before=val('JSON.stringify(papRenfoState())');examine.click()
        revCal=calendar.locator('#papRenfoCalendarReview');check(revCal.is_visible() and revCal.bounding_box()['y']<tableCal.bounding_box()['y'],'examen calendrier au-dessus du tableau')
        check(val('JSON.stringify(papRenfoState())')==before,'examen calendrier sans mutation')
        save=revCal.get_by_role('button',name='Retenir ce calendrier');check(save.is_enabled(),'retenue volontaire possible')
        revCal.screenshot(path=str(CAPTURES/f'Guide_PAP_7_7d_1d_calendrier_examen_{width}.png'))
        save.click();check(val('papRenfoProgressionLireRetenue(papRenfoState(),papRenfoState().seances[0].id).calendrierValide'),'calendrier retenu explicitement')
        check(val('JSON.stringify(papRenfoState().seances)')==source and val('[dirty,report]')==doc,'départs et documents inchangés')
        click('#papRenfoProgressionExamine');check('annule la retenue du calendrier' in reviewBody.inner_text(),'avertissement objectifs seuls distincts du calendrier')
        check(val('papRenfoProgressionLireRetenue(papRenfoState(),papRenfoState().seances[0].id).calendrierValide'),'ouvrir examen objectifs ne révoque pas le calendrier')
        click('#papRenfoProgressionCloseReview')
        click('#papRenfoShowSummary');check(page.locator('#papRenfoSummary').is_visible(),'synthèse initiale accessible en Détaillé');click('#papRenfoHideSummary')
        check(not errs,'aucune exception JS')
        page.close()
    print(f'{n} contrôles navigateur OK')
    browser.close()
