"""V2b : test Chromium isolé, HTML et init réels Renforcement, styles internes,
modules réels. Pas de CSS externe, ni consultation complète, ni Safari/PWA.
Dépendances locales Python : bs4, playwright, Chromium.
"""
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
        fill('#papRenfoFrequency','2');page.locator('#papRenfoFrequency').blur()
        fill('#papRenfoDuration','20');page.locator('#papRenfoDuration').blur()
        val("""(()=>{const r=papRenfoState(),s=r.seances[0];papRenfoModifierSeance(r,s.id,{organisation:{format:'classique'},exercices:[{id:'RM-18',dosage:{mode:'dyn',series:'2',reps:'8',repDuration:'3',rest:'60',restReps:'0'}},{id:'RM-01',dosage:{series:'2',reps:'10'}}],programmeType:{ids:['RM-18'],exclusions:['RM-19']}});papRenfoRetenirSeance(r,s.id);const ref={seanceId:s.id,occurrenceId:s.exercices[0].occurrenceId,parametre:'exercice.reps'};papProgressionHorizon(r,{valeur:6,unite:'semaines'});papProgressionModifierCibles(r,[{reference:ref,choix:{methode:'cible',cible:12}}]);papRenfoProgressionGenererCalendrier(r,s.id);papProgressionModifierRetouche(r,s.id,ref,4,5);papRenfoProgressionRetenirCalendrier(r,s.id);})()""")
        if page.locator('#papRenfoDetailToggle').get_attribute('aria-expanded')=='false':click('#papRenfoDetailToggle')
        if page.locator('#papRenfoToggleSelected').get_attribute('aria-expanded')=='false':click('#papRenfoToggleSelected')
        click('[data-pap-dose-toggle="0"]')
        row=page.locator('[data-pap-exercise-row="0"]');bloc=row.locator('.pv-variant-authorisation');alt=bloc.locator('[data-pap-variant-alt]');conditions=bloc.locator('[data-pap-variant-conditions]');dose=bloc.locator('[data-pap-variant-dose]');save=bloc.locator('[data-pap-variant-authorize="save"]')
        check(bloc.is_visible() and not alt.is_visible(),'autorisation facultative repliée')
        before=val('JSON.stringify(papRenfoState())');d0=val('[dirty,report,orientation]');ex0=val('papRenfoState().seances[0].exercices[0]');p0=val('papRenfoState().progression.seances[0]')
        bloc.locator('summary').click();alt.select_option('RM-19');conditions.fill('Si bonne tolérance et technique maîtrisée');dose.fill('2 séries de 5 répétitions <exemple>');check(val('JSON.stringify(papRenfoState())')==before and val('[dirty,report,orientation]')==d0,'saisie préparatoire pure')
        dose.fill('');save.click();check(val('JSON.stringify(papRenfoState())')==before and 'Préciser' in bloc.locator('[data-pap-variant-auth-status]').inner_text(),'refus dosage manquant')
        dose.fill('2 séries de 5 répétitions <exemple>');save.click();ex=val('papRenfoState().seances[0].exercices[0]');a=ex.pop('varianteAutorisee');check(ex==ex0 and a['idCible']=='RM-19' and a['idDepart']=='RM-18','autorisation distincte de la variante et dose initiales')
        check(val('[dirty,report,orientation]')==[x+1 for x in d0],'invalidation documentaire sur commande')
        check(val('papRenfoState().seances[0].statut')=='brouillon','nouvelle retenue volontaire')
        p=val('papRenfoState().progression.seances[0]');check(p['cibles']==p0['cibles'] and p['calendrier']['retouches']==p0['calendrier']['retouches'],'cibles et retouches préservées')
        check(dose.input_value()=='2 séries de 5 répétitions <exemple>','texte rendu littéralement')
        if width in [1180,320]:bloc.screenshot(path=f'/tmp/papv2b-{width}.png')
        click('#papRenfoRetainSession');check(val('papRenfoState().seances[0].statut')=='retenue','retenue volontaire possible')
        click('#papRenfoShowSummary');summary=page.locator('#papRenfoSummaryText');check('Variante alternative autorisée : Pompes classiques' in summary.inner_text() and '2 séries de 5 répétitions <exemple>' in summary.inner_text() and summary.locator('exemple').count()==0,'autorisation retenue restituée littéralement dans la synthèse')
        click('#papRenfoHideSummary')
        click('#papRenfoProgressionToggle');check(not bloc.is_visible(),'édition autorisation absente du Progressif unifié');click('#papRenfoDetailToggle');check(alt.input_value()=='RM-19','autorisation conservée entre modes')
        if page.locator('#papRenfoToggleSelected').get_attribute('aria-expanded')=='false':click('#papRenfoToggleSelected')
        if page.locator('[data-pap-dose-toggle="0"]').get_attribute('aria-expanded')=='false':click('[data-pap-dose-toggle="0"]')
        if not dose.is_visible():bloc.locator('summary').click()
        row.locator('[data-pap-variant-choice]').select_option('RM-19',timeout=4000);row.locator('[data-pap-variant-apply]').click();check('À réexaminer' in bloc.inner_text() and dose.input_value()=='2 séries de 5 répétitions <exemple>','changement initial conserve autorisation caduque')
        click('#papRenfoRetainSession');check(val('papRenfoState().seances[0].statut')=='brouillon','retenue caduque bloquée')
        click('#papRenfoShowSummary');check('Variante alternative autorisée' not in summary.inner_text(),'autorisation caduque non restituée dans la synthèse');click('#papRenfoHideSummary')
        bloc.locator('[data-pap-variant-authorize="delete"]').click();check(not val('Object.hasOwn(papRenfoState().seances[0].exercices[0],"varianteAutorisee")'),'effacement explicite')
        check(not errs,'aucune exception JS');page.close()
    browser.close();print(f'{n} contrôles OK',flush=True)
