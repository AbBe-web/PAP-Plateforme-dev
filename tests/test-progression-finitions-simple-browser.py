"""Finitions Simple : feedback, scroll, synthèse compacte. Chromium isolé, fictif."""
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
        button=page.locator('#papRenfoRetain');status=page.locator('#papRenfoFooterStatus');synth=page.locator('#papRenfoProgressionSummary');total=synth.locator('.pv-progression-summary-total')
        before=pure();d=docs();button.click();check(status.is_visible() and 'Fréquence' in status.inner_text() and 'prise en compte' not in button.inner_text() and pure()==before and docs()==d,'échec explicite, pas de feedback vert fictif')
        val("""(()=>{const r=papRenfoState(),a=r.seances[0];const v=x=>({source:'seance',valeur:String(x)});papRenfoModifierSeance(r,a.id,{nom:'A',frequence:v(2),duree:v(20),intensite:'Modérée',exercices:[{id:'RM-18',dosage:{mode:'dyn',series:'2',reps:'8',repDuration:'3',rest:'30'}}]});papRenfoRetenirSeance(r,a.id);window.aId=a.id;window.qa={seanceId:a.id,parametre:'seance.frequence'};window.da={seanceId:a.id,parametre:'seance.duree'};window.e=a.exercices[0].occurrenceId;})()""")
        click('#papRenfoDetailToggle');before=pure();d=val('dirty');button.click();check('✓ Prescription prise en compte'==button.inner_text() and 'pv-retained' in button.get_attribute('class') and pure()==before and val('dirty')==d+1,'feedback de la commande réelle initiale sans nouveau modèle')
        click('#papRenfoProgressionToggle');check('initiale prise en compte' in button.inner_text(),'feedback initial explicite en Simple')
        before=pure();d=docs();button.click();check(page.locator('#papRenfoDetailToggle').get_attribute('aria-pressed')=='true' and pure()==before and docs()==d,'clic depuis Simple : navigation pure vers Détaillée')
        name=page.locator('#papRenfoSessionName');name.fill('A modifiée');check('pv-retained' not in button.get_attribute('class'),'modification initiale révoque feedback')
        name.fill('A');check('pv-retained' not in button.get_attribute('class'),'retour ancien texte ne rétablit pas feedback')
        click('#papRenfoRetainSession');button.click();click('#papRenfoProgressionToggle');check('initiale prise en compte' in button.inner_text(),'nouvelle prise en compte explicite')
        val("""(()=>{const r=papRenfoState();papProgressionHorizon(r,{valeur:6,unite:'semaines'});papProgressionModifierCibles(r,[[qa,4],[da,30],[{seanceId:aId,occurrenceId:e,parametre:'exercice.reps'},12],[{seanceId:aId,occurrenceId:e,parametre:'exercice.series'},3]].map(([reference,cible])=>({reference,choix:{methode:'cible',cible}})));})()""")
        click('#papRenfoProgressionModeDetaille');click('#papRenfoProgressionModeRapide');save=page.locator('#papRenfoValidateSimple');before=source();d=docs();save.click()
        def in_view(sel):return val(f"(()=>{{const r=document.querySelector('{sel}').getBoundingClientRect();return r.top>=-1&&r.bottom<=window.innerHeight+1;}})()")
        check(in_view('#papRenfoShowSummary') and in_view('#papRenfoBottomViews'),'scroll vers commandes finales, synthèse fermée')
        check(source()==before and docs()==d and val('papRenfoProgressionLireRetenue(papRenfoState(),aId).objectifsValides'),'retenue explicite du plan seule')
        click('#papRenfoShowSummary');check(synth.is_visible() and synth.locator('table').count()==0 and total.locator('p').count()==1,'synthèse compacte sans tableau ni bilan dupliqué')
        check('40 min/sem.' in total.inner_text() and '120 min/sem.' in total.inner_text() and 'travail et retenue' in total.inner_text(),'bilan unique exact')
        check(synth.locator('.pv-progression-summary-exercise').count()==1 and '12' in synth.locator('.pv-progression-summary-exercise').inner_text() and '3' in synth.locator('.pv-progression-summary-exercise').inner_text(),'cibles exercice groupées')
        check('Calendrier non calculé' in synth.inner_text() and '6 semaines' in synth.inner_text(),'horizon et nature des objectifs explicites')
        # Revalidation après modification de cible, synthèse déjà ouverte.
        trig=page.locator('#papRenfoFrequency').locator('xpath=preceding-sibling::button[contains(@class,"pv-progression-trigger")][1]');trig.click();slot=page.locator('#'+trig.get_attribute('aria-controls'));target=slot.locator('.pv-progression-target-row input')
        if target.evaluate('e=>e.readOnly'):
            target.click();page.locator('#papRenfoSuggestionPortal [data-pap-manual]').click()
        target.fill('3');target.press('Enter');save.click()
        check(in_view('#papRenfoShowSummary') and in_view('#papRenfoBottomViews') and synth.is_visible(),'scroll vers commandes finales, synthèse ouverte')
        check('90 min/sem.' in total.inner_text() and '120 min/sem.' not in total.inner_text(),'synthèse actualisée après retenue')
        check('initiale prise en compte' in button.inner_text() and source()==before,'progression ne modifie pas feedback initial ni départ')
        if width in [1180,320]:synth.screenshot(path=f'/tmp/papfinish/compact-{width}.png')
        page.on('dialog',lambda d:d.accept());click('#papRenfoResetTop');check('pv-retained' not in button.get_attribute('class') and synth.is_hidden(),'reset sans feedback résiduel')
        check(not errs,'aucune erreur JS');page.close()
    browser.close();print(f'{n} contrôles OK',flush=True)
