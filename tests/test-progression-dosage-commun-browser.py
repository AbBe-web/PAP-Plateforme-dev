"""7.7 dosage commun, durée chronométrée, statique unifié et R1. Chromium isolé, fictif."""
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
        page.on('dialog',lambda d:d.accept())
        click('#papRenfoDetailToggle')
        def aide(label,kind):
            sel=f'label[for="{label}"] [data-pv-help="papRenfoHelpDose{kind}"]'
            button=page.locator(sel);content=page.locator('#papRenfoHelpDose'+kind)
            before=pure();d=docs()
            button.click(timeout=3000)
            check(content.is_visible() and button.get_attribute('aria-expanded')=='true' and content.count()==1 and ('dynamiques avec maintien' if kind=='Hold' else 'Pauses internes comprises') in content.inner_text(),'aide '+label+' ouverte, texte exact et ID unique')
            check(content.evaluate('e=>{const r=e.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth+1&&r.top>=0&&r.bottom<=innerHeight+1}'),'aide dans la fenêtre')
            page.keyboard.press('Escape')
            check(not content.is_visible() and button.get_attribute('aria-expanded')=='false' and pure()==before and docs()==d,'fermeture Échap, aide sans mutation '+label)
        aide('papRenfoCommonHold','Hold');aide('papRenfoCommonTimed','Timed')
        def feedback(applied):
            expected='✓ Dosage appliqué' if applied else 'Appliquer le dosage commun'
            return all(page.locator('#'+id).inner_text()==expected and page.locator('#'+id).evaluate('e=>e.classList.contains("pv-dosage-applied")')==applied for id in ['papRenfoApplyCommon','papRenfoApplyCommonNear'])
        click('#papRenfoApplyCommon');check(feedback(False),'aucun faux succès sans exercice')
        check(page.locator('.pv-dose-grid-rest > .pv-field').evaluate_all('els=>els.map(e=>e.querySelector("[data-pap-time]").dataset.papTime)')==['restRounds','rest','restEx','restReps'],'ordre des repos du plus grand au plus petit')
        page.locator('#papRenfoDoseFormat').select_option('classique')
        click('[data-pap-dose-level="decouverte"]')
        def fill(el,v):
            if el.evaluate('e=>e.readOnly'):
                el.click();page.locator('#papRenfoSuggestionPortal [data-pap-manual]').click()
            el.fill(v);el.press('Tab')
        def field(sel,v):fill(page.locator(sel),v)
        def session():return val('papRenfoState().seances[0]')
        def ex(i):return session()['exercices'][i]
        def dose(i):return ex(i)['dosage']
        def calc():return val('papRenfoCalculDuree(papRenfoState(),papRenfoState().seances[0].id)')
        check(page.locator('#papRenfoCommonReps').input_value()=='' and page.locator('#papRenfoCommonTimed').input_value()=='','Découverte n’impose ni répétitions ni durée chronométrée')
        for id in ['RM-17','RM-32','RM-01']:
            page.locator('#papRenfoExerciseSearch').fill(id)
            page.locator('[data-pap-exercise-id="'+id+'"]').check(timeout=4000)
        check([dose(i)['mode'] for i in range(3)]==['dyn_duree','iso_repete','dyn_duree'],'Découverte dynamique en durée, statique combinable')
        check(feedback(False),'ajout de nouveaux exercices sans application')
        if page.locator('#papRenfoToggleSelected').get_attribute('aria-expanded')=='false':click('#papRenfoToggleSelected')
        rows=page.locator('#papRenfoSelectedList [data-pap-occurrence-id]')
        def adapt(i):
            t=rows.nth(i).locator('[data-pap-dose-toggle]')
            if t.get_attribute('aria-expanded')=='false':t.click()
        adapt(2);rows.nth(2).locator('[data-pap-dose-field="basis"]').select_option('reps')
        check(dose(2)['mode']=='dyn' and page.locator('#papRenfoDose-2-reps').is_visible() and page.locator('#papRenfoDose-2-timedDuration').count()==0,'choix répétitions explicite')
        check(page.locator('#papRenfoDose-2-repDuration').get_attribute('placeholder')=='3','estimation 3 s non écrite comme dose')
        field('#papRenfoCommonSeries','1');field('#papRenfoCommonReps','10');field('#papRenfoCommonHold','10');field('#papRenfoCommonTimed','30')
        field('[data-pap-time="restReps"] [data-pap-time-part="sec"]','5')
        field('[data-pap-time="restEx"] [data-pap-time-part="sec"]','0')
        check(page.locator('#papRenfoApplyCommon').inner_text()=='Appliquer le dosage commun','libellé commun unique')
        check('timedDuration' not in dose(0) and 'reps' not in dose(1),'aucune application par simple saisie')
        click('#papRenfoApplyCommon')
        check(dose(0)['timedDuration']=='30' and 'reps' not in dose(0) and dose(1)['reps']=='10' and dose(1)['hold']=='10' and dose(2)['reps']=='10','application selon dosage actif')
        check(all(dose(i)['restReps']=='5' for i in range(3)),'R1 commun appliqué aux trois types de dosage')
        check(feedback(True) and page.locator('#papRenfoApplyCommon').evaluate('e=>["rgb(233, 245, 235)","rgb(220, 238, 224)"].includes(getComputedStyle(e).backgroundColor)'),'les deux boutons verts après application')
        snap=pure();click('#papRenfoApplyCommon');check(feedback(True) and pure()==snap,'réapplication identique sans mutation')
        c=calc();check(c['total']==250 and c['parts']['repetitions']==90 and c['estimated'] and c['complete'],'chronomètre sans double comptage et répétitions estimées')
        adapt(0);aide('papRenfoDose-0-timedDuration','Timed')
        adapt(1);aide('papRenfoDose-1-hold','Hold')
        adapt(1);check(rows.nth(1).locator('[data-pap-dose-field="mode"] option').all_text_contents()==['Dynamique','Statique','Dynamique avec maintien'],'un seul mode statique')
        check(page.locator('#papRenfoDose-1-reps').is_visible() and page.locator('#papRenfoDose-1-hold').is_visible() and page.locator('#papRenfoDose-1-restReps').is_visible(),'planche : trois champs immédiatement accessibles')
        adapt(2);field('#papRenfoDose-2-reps','7');check('reps' not in ex(2).get('dosageCommunApplique',{}),'personnalisation individuelle détachée seule')
        check(feedback(True),'personnalisation individuelle conserve feedback')
        field('#papRenfoCommonReps','11');check(feedback(False),'modification commune invalide immédiatement feedback')
        field('#papRenfoCommonReps','10');check(feedback(False),'retour ancienne valeur ne restaure pas feedback')
        field('#papRenfoCommonReps','12');field('#papRenfoCommonHold','12');field('#papRenfoCommonTimed','40');field('[data-pap-time="restReps"] [data-pap-time-part="sec"]','2')
        click('#papRenfoApplyCommonNear')
        check(feedback(True),'application par bouton bas synchronise les deux boutons')
        check(dose(0)['timedDuration']=='40' and dose(1)['reps']=='12' and dose(1)['hold']=='12' and dose(2)['reps']=='7','réapplication collective préserve répétitions personnalisées')
        check(all(dose(i)['restReps']=='2' for i in range(3)),'autres champs de la même occurrence restent rattachés')
        adapt(2);field('#papRenfoDose-2-reps','12');field('#papRenfoCommonReps','15');click('#papRenfoApplyCommon')
        check(dose(1)['reps']=='15' and dose(2)['reps']=='12','égalité au gabarit ne recrée pas provenance')
        adapt(2);rows.nth(2).locator('[data-pap-overwrite-common]').check();rows.nth(2).locator('[data-pap-use-common]').click()
        check(dose(2)['reps']=='15' and ex(2)['dosageCommunApplique']['reps']=='15','remplacement individuel confirmé rétablit le rattachement')
        field('#papRenfoCommonReps','16');click('#papRenfoApplyCommon');check(dose(2)['reps']=='16','réapplication après rattachement volontaire')
        page.locator('#papRenfoExerciseSearch').fill('RM-04');page.locator('[data-pap-exercise-id="RM-04"]').check(timeout=4000)
        check(feedback(False),'ajout exercice invalide le feedback')
        page.locator('[data-pap-exercise-id="RM-04"]').uncheck(timeout=4000)
        check(feedback(False),'retrait ne restaure pas le feedback')
        click('#papRenfoApplyCommon');check(feedback(True),'réapplication après changement sélection')
        click('#papRenfoProgressionToggle');start=source();d=docs()
        check(page.locator('#papRenfoApplyCommon').inner_text()=='Appliquer aux cibles vides' and not page.locator('#papRenfoApplyCommon').evaluate('e=>e.classList.contains("pv-dosage-applied")'),'Simple ne reprend pas feedback de la prescription initiale')
        check(page.locator('#papRenfoCommonRestRepsWrap').is_visible() and page.locator('[data-pap-time="restReps"] [data-pap-time-part="sec"]').is_disabled(),'R1 commun visible et départ protégé même compact')
        aide('papRenfoCommonHold','Hold');aide('papRenfoCommonTimed','Timed')
        h=page.locator('#papRenfoProgressionHorizon');h.fill('6');click('#papRenfoProgressionSetHorizon')
        b=page.locator('#papRenfoCommonTimed').locator('xpath=preceding-sibling::button[contains(@class,"pv-progression-trigger")][1]');b.click();slot=page.locator('#'+b.get_attribute('aria-controls'))
        check(slot.locator('.pv-progression-collectif input:not(:disabled)').count()==1,'durée chronométrée collective : seul exercice éligible')
        slot.locator('[data-pap-collective-all]').check();fill(slot.locator('.pv-progression-target-row input'),'45');slot.locator('[data-pap-progression-action="save"]').click()
        check(val('papProgressionPlan(papRenfoState()).seances[0].cibles.some(c=>c.reference.parametre==="exercice.timedDuration"&&c.cible===45)'),'cible chronométrée enregistrée')
        check(source()==start and docs()==d,'départ et états documentaires inchangés en Simple')
        click('#papRenfoDetailToggle');check(feedback(True),'retour Détaillée conserve feedback sans mutation')
        click('#papRenfoProgressionToggle')
        if page.locator('#papRenfoToggleSelected').get_attribute('aria-expanded')=='false':click('#papRenfoToggleSelected')
        adapt(1);check(page.locator('#papRenfoDose-1-restReps').is_visible() and page.locator('#papRenfoDose-1-restReps').is_disabled(),'R1 individuel statique consultable en Simple')
        aide('papRenfoDose-1-hold','Hold');adapt(0);aide('papRenfoDose-0-timedDuration','Timed')
        check(not errs and val('document.documentElement.scrollWidth<=window.innerWidth+2'),'aucune exception JS ni débordement global')
        page.close()
    browser.close();print(f'{n} contrôles OK',flush=True)
