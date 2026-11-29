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
    for width in [1180,700,540,390,320]:
        page=browser.new_page(viewport={'width':width,'height':850},has_touch=width<500,is_mobile=width<500)
        page.set_default_timeout(4000)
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
        val("""(()=>{const r=papRenfoState(),s=r.seances[0];papRenfoModifierSeance(r,s.id,{dosageCommun:{series:'2',reps:'8'},exercices:s.exercices.map(e=>({...e,dosage:{...e.dosage,series:'2',reps:'8',rest:'60'}}))})})()""")
        # Inspect true initial grid before progression.
        boxes=[page.locator('#papRenfoCommon'+name).bounding_box() for name in ['Series','Reps','Hold']]
        if width>=540:check(max(b['y'] for b in boxes)-min(b['y'] for b in boxes)<1,'trois dosages initiaux alignés')
        else:check(all(b['width']>80 for b in boxes),'champs initiaux utilisables sur écran étroit')
        if width==700:page.locator('.pv-dose-grid-common').screenshot(path=str(CAPTURES/'Guide_PAP_7_7d_1c_initial_700.png'))
        click('#papRenfoProgressionToggle');click('#papRenfoProgressionModeDetaille')
        cell=page.locator('[data-advanced-ref="exercice.reps"]');series=page.locator('[data-advanced-ref="exercice.series"]')
        target=cell.locator('.pv-table-input');actions=cell.locator('[data-direct-actions]')
        def enter(loc,v):
            if loc.evaluate('e=>e.readOnly'):
                loc.click();page.locator('#papRenfoSuggestionPortal [data-pap-manual]').click()
            loc.fill(v)
        check(actions.is_hidden(),'commandes discrètes avant sélection')
        before=val('JSON.stringify(papRenfoState())');target.click()
        check(actions.is_visible(),'commandes immédiatement visibles au clic')
        check(val('JSON.stringify(papRenfoState())')==before,'ouverture sans mutation')
        enter(target,'12')
        check(target.input_value()=='12' and actions.is_visible(),'menu et commandes de proximité')
        check(val('JSON.stringify(papRenfoState())')==before,'saisie sans validation implicite')
        enter(series.locator('input'),'3')
        cell.locator('[data-direct-save]').click(timeout=3000)
        check(val('papRenfoState().progression.seances[0].cibles.length===1&&papRenfoState().progression.seances[0].cibles[0].cible===12'),'OK individuel ne valide pas autres brouillons')
        check(series.locator('input').input_value()=='3','autre brouillon conservé')
        series.locator('[data-direct-cancel]').click()
        check(series.locator('input').input_value()=='2','fermer annule seulement la saisie')
        target.click();enter(target,'14')
        cell.locator('[data-direct-save]').click()
        check(val('papRenfoState().progression.seances[0].cibles[0].cible===14'),'cible existante modifiable')
        target.click();enter(target,'12')
        page.locator('#papRenfoAdvancedTargets').screenshot(path=str(CAPTURES/f'Guide_PAP_7_7d_1c_detaille_{width}.png'))
        check(val('document.documentElement.scrollWidth<=window.innerWidth+2'),'absence de débordement horizontal')
        cell.locator('[data-direct-clear]').click()
        check(not val('papProgressionPlan(papRenfoState())?.seances[0]?.cibles.length??0'),'effacement explicite de la cible')
        check(val('papRenfoState().seances[0].exercices[0].dosage.reps')=='8','départ conservé')
        cell.locator('.pv-table-method').click()
        check(page.locator('.pv-advanced-editor').is_visible() and page.locator('.pv-advanced-edit-name').inner_text()=='Répétitions','options avancées distinctes et libellé simplifié')
        check(not errs,'aucune exception JS')
        page.close()
    print(f'{n} contrôles navigateur OK')
    browser.close()
