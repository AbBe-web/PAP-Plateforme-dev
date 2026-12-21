"""7.7 Simple : Tous éligibles et navigation basse. Chromium isolé, fictif."""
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
        val("""(()=>{const r=papRenfoState(),a=r.seances[0],v=x=>({source:'seance',valeur:String(x)});papRenfoModifierSeance(r,a.id,{nom:'A',frequence:v(2),duree:v(20),exercices:[{id:'RM-18',dosage:{mode:'dyn',series:'2',reps:'8',repDuration:'3',rest:'30'}},{id:'RM-19',dosage:{mode:'dyn',series:'2',reps:'10',repDuration:'3',rest:'30'}},{id:'RM-32',dosage:{mode:'iso',series:'2',hold:'20',rest:'30'}},{id:'RM-35',dosage:{mode:'iso',series:'2',hold:'5',rest:'30'}}],dosageCommun:{series:'2',reps:'10',hold:'5'}});papRenfoRetenirSeance(r,a.id);papProgressionHorizon(r,{valeur:6,unite:'semaines'});window.aId=a.id;window.ids=a.exercices.map(e=>e.occurrenceId);papProgressionModifierCibles(r,[{reference:{seanceId:a.id,occurrenceId:ids[0],parametre:'exercice.series'},choix:{methode:'cible',cible:3,fenetre:{debut:2,fin:5}}}]);})()""")
        click('#papRenfoDetailToggle');snap=pure();d=docs();click('#papRenfoBottomProgression')
        def top():return val("(()=>{const e=document.querySelector('#papStrengthV19 .pv-head'),r=e.getBoundingClientRect();return r.top>=-2&&r.bottom<=window.innerHeight+2&&document.activeElement.id==='papRenfoProgressionToggle'})()")
        check(top() and pure()==snap and docs()==d,'navigation basse vers haut Progressif, pure')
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
        start=source();slot=editor('papRenfoCommonSeries');a=allbox(slot);opts=eligible(slot);b=slot.locator('[data-pap-progression-action="save"]');before=pure();d=docs()
        check(opts.count()==3 and slot.locator('.pv-progression-collectif input:disabled').count()==1,'séries : trois libres et une protégée')
        check(states(slot)==[False,False,False] and chosen(slot).count()==0,'aucune présélection')
        fill(slot.locator('.pv-progression-target-row input'),'4');a.check();check(states(slot)==[True,False,False] and chosen(slot).count()==3 and b.is_enabled() and pure()==before and docs()==d,'Tous sélectionne les libres sans mutation')
        opts.first.uncheck();check(states(slot)==[False,True,False] and chosen(slot).count()==2,'état mixte après choix individuel')
        a.click();check(chosen(slot).count()==3 and states(slot)==[True,False,False],'Tous depuis état mixte')
        a.uncheck();check(chosen(slot).count()==0 and b.is_disabled() and states(slot)==[False,False,False],'Tous désélectionne')
        a.check();click('#papRenfoBottomDetail');click('#papRenfoBottomProgression');check(top() and states(slot)==[True,False,False] and chosen(slot).count()==3 and pure()==before,'brouillon collectif et navigation conservés')
        b.click();check(count('exercice.series')==4 and val('papProgressionPlan(papRenfoState()).seances[0].cibles.find(c=>c.reference.occurrenceId===ids[0]).cible')==3 and source()==start and docs()==d,'OK applique les trois cibles et préserve cible individuelle')
        slot=editor('papRenfoCommonSeries');check(states(slot)==[True,False,False] and eligible(slot).count()==3 and slot.locator('.pv-progression-collectif input:disabled').count()==1,'Tous permet réédition des trois cibles simples, cible avancée protégée');slot.locator('[data-pap-progression-action="cancel"]').click()
        for id,param,v in [('papRenfoCommonReps','exercice.reps','12'),('papRenfoCommonHold','exercice.hold','25')]:
            slot=editor(id);before=pure();n0=eligible(slot).count();check(n0>0 and n0<4,'filtrage de '+param);fill(slot.locator('.pv-progression-target-row input'),v);allbox(slot).check();check(chosen(slot).count()==n0 and pure()==before,'Tous sans mutation '+param);slot.locator('[data-pap-progression-action="save"]').click();check(count(param)==n0 and source()==start and docs()==d,'application explicite '+param)
        check(val('papProgressionPlan(papRenfoState()).seances[0].cibles.every(c=>ids.includes(c.reference.occurrenceId))'),'aucune référence Tous dans le modèle')
        snap=pure();click('#papRenfoBottomProgression');check(top() and pure()==snap,'clic bas même mode revient au haut')
        check(not errs,'aucune erreur JS');check(val('document.documentElement.scrollWidth<=window.innerWidth+2'),'pas de débordement horizontal');page.close()
    browser.close();print(f'{n} contrôles OK',flush=True)
