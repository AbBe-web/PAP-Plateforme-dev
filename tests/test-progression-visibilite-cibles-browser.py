"""7.7 Simple : visibilité des cibles, repli général. Chromium isolé, fictif."""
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
        val("""(()=>{const r=papRenfoState(),a=r.seances[0],v=x=>({source:'seance',valeur:String(x)});papRenfoModifierSeance(r,a.id,{nom:'A',frequence:v(2),duree:v(20),exercices:[{id:'RM-18',dosage:{mode:'dyn',series:'2',reps:'8',repDuration:'3',rest:'30'}},{id:'RM-19',dosage:{mode:'dyn',series:'2',reps:'10',repDuration:'3',rest:'30'}},{id:'RM-32',dosage:{mode:'iso',series:'2',hold:'20',rest:'30'}},{id:'RM-35',dosage:{mode:'iso',series:'2',hold:'5',rest:'30'}}],dosageCommun:{series:'2',reps:'10',hold:'5'}});papRenfoRetenirSeance(r,a.id);papProgressionHorizon(r,{valeur:6,unite:'semaines'});window.aId=a.id;window.ids=a.exercices.map(e=>e.occurrenceId);papProgressionModifierCibles(r,[{reference:{seanceId:a.id,occurrenceId:ids[0],parametre:'exercice.series'},choix:{methode:'cible',cible:3}}]);})()""")
        click('#papRenfoDetailToggle');durationVisible=page.locator('#papRenfoDurationPanel').is_visible();snap=pure();d=docs();click('#papRenfoBottomProgression')
        def top():return val("(()=>{const e=document.querySelector('#papStrengthV19 .pv-head'),r=e.getBoundingClientRect();return r.top>=-2&&r.bottom<=window.innerHeight+2&&document.activeElement.id==='papRenfoProgressionToggle'})()")
        check(top() and pure()==snap and docs()==d,'navigation basse vers haut Progressif, pure')
        click('#papRenfoSimpleChevron')  # ouverture automatique désormais réservée au mode complet
        def editor(id):
            t=page.locator('#'+id).locator('xpath=preceding-sibling::button[contains(@class,"pv-progression-trigger")][1]');t.click();return page.locator('#'+t.get_attribute('aria-controls'))
        def fill(el,v):
            if el.evaluate('e=>e.readOnly'):
                el.click();page.locator('#papRenfoSuggestionPortal [data-pap-manual]').click()
            el.fill(v)
        def allbox(slot):return slot.locator('[data-pap-collective-all]')
        def eligible(slot):return slot.locator('.pv-progression-collectif input:not(:disabled)')
        def chosen(slot):return slot.locator('.pv-progression-collectif input:checked:not(:disabled)')
        def states(slot):return allbox(slot).evaluate('e=>[e.checked,e.indeterminate,e.disabled]')
        def count(param):return val(f'papProgressionPlan(papRenfoState()).seances[0].cibles.filter(c=>c.reference.parametre==="{param}").length')
        start=source();d=docs();before=pure()
        def trigger(id):return page.locator('#'+id).locator('xpath=preceding-sibling::button[contains(@class,"pv-progression-trigger")][1]')
        def summary(id):return trigger(id).locator('.pv-progression-value').inner_text()
        def label(id):return trigger(id).get_attribute('aria-label')
        def save_target(slot,v,all=True):
            if all:allbox(slot).check()
            fill(slot.locator('.pv-progression-target-row input'),v)
            slot.locator('[data-pap-progression-action="save"]').click()
        def rows():return page.locator('#papRenfoSelectedList [data-pap-occurrence-id]')
        check(summary('papRenfoCommonSeries')=='→ 3' and '1/4' in label('papRenfoCommonSeries'),'cible partielle affichée, périmètre réel')
        check(summary('papRenfoCommonReps')=='' and page.locator('#papRenfoSelectedList').is_hidden(),'pas de cible inventée ni ouverture automatique au rendu')
        slot=editor('papRenfoCommonReps');check(eligible(slot).count()==2,'deux dynamiques éligibles uniquement')
        slot.locator('[data-pap-progression-action="cancel"]').click();check(page.locator('#papRenfoSelectedList').is_hidden() and pure()==before,'annulation pure')
        slot=editor('papRenfoCommonReps');save_target(slot,'12');check(summary('papRenfoCommonReps')=='→ 12' and '2/2' in label('papRenfoCommonReps'),'cible commune des deux dynamiques')
        check('départs individuels peuvent différer' in label('papRenfoCommonReps'),'départ commun distingué des départs individuels')
        check(page.locator('#papRenfoSelectedList').is_visible() and rows().nth(0).locator('.pv-dose-quick .pv-progression-value').inner_text()=='→ 12' and rows().nth(1).locator('.pv-dose-quick .pv-progression-value').inner_text()=='→ 12','liste ouverte et cibles rapides visibles')
        check(rows().nth(0).locator('.pv-dose-editor').is_hidden(),'pas de dépliage Adapter inutile')
        click('#papRenfoToggleSelected');slot=editor('papRenfoCommonReps');slot.locator('[data-pap-progression-action="save"]').click();check(page.locator('#papRenfoSelectedList').is_hidden(),'OK sans changement ne déplie pas')
        slot=editor('papRenfoCommonHold');save_target(slot,'25');check(summary('papRenfoCommonHold')=='→ 25' and '2/2' in label('papRenfoCommonHold'),'cible statique commune visible')
        check(rows().nth(2).locator('.pv-dose-quick .pv-progression-trigger:not([hidden]) .pv-progression-value').inner_text()=='→ 25','cible statique visible dans liste')
        slot=editor('papRenfoCommonSeries');save_target(slot,'4');check(summary('papRenfoCommonSeries')=='→ 4' and all(rows().nth(i).locator('.pv-dose-editor').is_visible() for i in range(4)),'séries modifiées visibles dans Adapter')
        check(all(rows().nth(i).locator('[data-pap-dose-field="series"]').locator('xpath=preceding-sibling::button[contains(@class,"pv-progression-trigger")][1]').locator('.pv-progression-value').inner_text()=='→ 4' for i in range(4)),'quatre cibles séries visibles')
        snap=pure();click('#papRenfoSimpleChevron');check(page.locator('#papRenfoSelectedList').is_hidden() and page.locator('#papRenfoGoalsRow').is_hidden() and pure()==snap,'repli général compact sans mutation')
        click('#papRenfoToggleSelected');check(all(rows().nth(i).locator('.pv-dose-editor').is_hidden() for i in range(4)),'réouverture indépendante, Adapter repliés')
        slot=editor('papRenfoCommonReps');eligible(slot).nth(1).uncheck();save_target(slot,'14',False);check(summary('papRenfoCommonReps')=='→ Divers' and 'Cibles ou méthodes différentes' in label('papRenfoCommonReps'),'cibles divergentes signalées')
        check(rows().nth(0).locator('.pv-dose-quick .pv-progression-value').inner_text()=='→ 14' and rows().nth(1).locator('.pv-dose-quick .pv-progression-value').inner_text()=='→ 12','décoché conserve sa cible')
        # Une cible avancée n’est pas assimilée à une cible simple homogène.
        val("""papProgressionModifierCibles(papRenfoState(),[{reference:{seanceId:aId,occurrenceId:ids[0],parametre:'exercice.series'},choix:{methode:'cible',cible:5,fenetre:{debut:2,fin:5}}}])""");click('#papRenfoProgressionModeDetaille');click('#papRenfoProgressionModeRapide');check(summary('papRenfoCommonSeries')=='→ Divers' and 'Modalités avancées présentes' in label('papRenfoCommonSeries'),'modalités avancées signalées sans écrasement')
        check(source()==start and docs()==d and not errs and val('document.documentElement.scrollWidth<=window.innerWidth+2'),'départ, états documentaires et largeur préservés')
        page.close()
    browser.close();print(f'{n} contrôles OK',flush=True)
