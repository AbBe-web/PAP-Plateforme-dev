"""7.5c-2b contrôles complémentaires : test Chromium isolé, HTML et init réels Renforcement, styles internes,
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
        def field(source):return page.locator(source).locator('xpath=preceding-sibling::button[contains(@class,"pv-progression-trigger")][1]')
        def slot(trigger):return page.locator('#'+trigger.get_attribute('aria-controls'))
        def target(trigger):return slot(trigger).locator('.pv-progression-target-row :is(input,select)')
        def edit(trigger,v):
            el=target(trigger)
            if el.evaluate('(e)=>e.tagName')=='SELECT':el.select_option(v)
            else:dfill(el,v)
        def action(trigger,which):slot(trigger).locator('[data-pap-progression-action="'+which+'"]').click(timeout=3000)
        def open_field(trigger):trigger.click(timeout=3000)
        def plan():return val('papProgressionPlan(papRenfoState())')
        fill('#papRenfoFrequency','2');page.locator('#papRenfoFrequency').blur()
        fill('#papRenfoDuration','20');page.locator('#papRenfoDuration').blur()
        page.locator('#papRenfoEffort').select_option('Légère')
        val("""(()=>{const r=papRenfoState(),s=r.seances[0];papRenfoModifierSeance(r,s.id,{organisation:{format:'classique'},exercices:[{id:'RM-04',dosage:{mode:'dyn',series:'2',side:'Les deux',perSide:true,rightReps:'8',leftReps:'10',timeSides:'each',repDuration:'3',rest:'30',restReps:'0',load:'Élastique',loadDetail:'bande jaune'}},{id:'RM-32',dosage:{mode:'iso',series:'2',hold:'20',rest:'30'}}]});})()""")
        mode('Detaille');fill('#papRenfoProgressionHorizon','6');click('#papRenfoProgressionSetHorizon')
        section=page.locator('#papRenfoProgressionAdvanced')
        def dfill(el,v):
            if el.evaluate('(e)=>e.readOnly'):
                el.click();page.locator('#papRenfoSuggestionPortal [data-pap-manual]').click()
            el.fill(v)
        for param,v in [('exercice.rightReps','12'),('exercice.leftReps','14')]:
            el=section.locator(f'[data-advanced-ref="{param}"] .pv-table-input');dfill(el,v)
        section.locator('[data-advanced-apply-direct]').click()
        check(val('papProgressionPlan(papRenfoState()).seances[0].cibles.map(c=>c.cible).sort((a,b)=>a-b)')==[12,14],'D/G cibles saisies distinctement')
        val("""(()=>{const r=papRenfoState(),s=r.seances[0],ref=(parametre,i)=>({seanceId:s.id,parametre,...(i===undefined?{}:{occurrenceId:s.exercices[i].occurrenceId})});papProgressionModifierCibles(r,[{reference:ref('seance.intensite'),choix:{methode:'cible',cible:'Modérée',semaineChangement:4}},{reference:ref('exercice.load',0),choix:{methode:'cible',cible:'Charge / lest',semaineChangement:4}},{reference:ref('exercice.loadDetail',0),choix:{methode:'cible',cible:'2 kg',semaineChangement:4}}]);})()""")
        click('#papRenfoProgressionModeRapide');mode('Detaille')
        # Brouillon individuel du Rapide : ne pas le compléter par A8 détaillé.
        click('#papRenfoDetailToggle')
        if page.locator('#papRenfoDetailToggle').get_attribute('aria-expanded')=='false':click('#papRenfoDetailToggle')
        if page.locator('#papRenfoToggleSelected').get_attribute('aria-expanded')=='false':click('#papRenfoToggleSelected')
        mode('Rapide')
        row=page.locator('[data-pap-exercise-row="1"]');trigger=row.locator('.pv-progression-trigger:visible');open_field(trigger);edit(trigger,'28')
        mode('Detaille');section.locator('[data-advanced-collective-toggle]').click();panel=section.locator('[data-advanced-collective]');panel.locator('[data-collective-param]').select_option('commun.hold')
        check(panel.locator('input[type=checkbox]').is_disabled(),'A8 protège brouillon individuel Rapide')
        panel.get_by_role('button',name='Fermer',exact=True).click();click('#papRenfoProgressionModeRapide')
        check(target(trigger).input_value()=='28','brouillon individuel conservé au retour Rapide');action(trigger,'cancel');mode('Detaille')
        section.locator('[data-advanced-collective-toggle]').click();panel=section.locator('[data-advanced-collective]');panel.locator('[data-collective-param]').select_option('commun.hold');el=panel.locator('[data-collective-value]');dfill(el,'30');panel.locator('input[type=checkbox]').check();panel.locator('[data-collective-apply]').click()
        check(val('papProgressionPlan(papRenfoState()).seances[0].cibles.some(c=>c.reference.parametre==="exercice.hold"&&c.cible===30)'),'A8 tenue statique')
        calendar=page.locator('#papRenfoAdvancedCalendar');body=calendar.locator('#papRenfoCalendarBody');status=calendar.locator('#papRenfoCalendarStatus');editor=calendar.locator('#papRenfoCalendarEdit');editValue='#papRenfoCalendarEditValue'
        def b(name):calendar.get_by_role('button',name=name,exact=True).click(timeout=4000)
        def cal():return val('papProgressionLireCalendrier(papRenfoState(),papRenfoState().seances[0].id)')
        def cell(w,param):return body.locator(f'[data-calendar-week="{w}"] [data-calendar-edit="{param}"]').first
        calendar.locator('summary').click();b('Sélectionner toutes les cibles calculables');b('Calculer le calendrier')
        check(cal() is not None and len(cal()['lignes'])==6,'calendrier D/G qualitatif texte et tenue')
        check(cell(6,'exercice.rightReps').inner_text()=='12' and cell(6,'exercice.leftReps').inner_text()=='14','D/G paliers distincts')
        src=val('JSON.stringify(papRenfoState().seances)')
        cell(3,'exercice.rightReps').click();fill(editValue,'7');b('OK');check(cell(3,'exercice.rightReps').inner_text()=='7 *' and cell(3,'exercice.leftReps').inner_text()=='12','retouche D sans changer G')
        cell(3,'seance.intensite').click();page.locator(editValue).select_option('Modérée');b('OK');check(cell(3,'seance.intensite').inner_text()=='Modérée *','retouche intensité qualitative')
        cell(3,'exercice.load').click();page.locator(editValue).select_option('Assistance');b('OK');check(cell(3,'exercice.load').inner_text()=='Assistance *','retouche résistance qualitative')
        cell(3,'exercice.loadDetail').click();fill(editValue,'test <texte>');b('OK');check(cell(3,'exercice.loadDetail').inner_text()=='test <texte> *','retouche texte littérale')
        check(val('JSON.stringify(papRenfoState().seances)')==src,'source intacte après retouches')
        cell(3,'exercice.loadDetail').click();b('Restaurer le calcul');check(cell(3,'exercice.loadDetail').inner_text()=='bande jaune','restauration texte')
        review=calendar.locator('#papRenfoCalendarReview');b('Examiner le calendrier');review.get_by_role('button',name='Retenir ce calendrier',exact=True).click()
        def retained():return val('papRenfoProgressionLireRetenue(papRenfoState(),papRenfoState().seances[0].id)')
        check(retained()['calendrierValide'],'calendrier mixte retenu explicitement')
        old=cal()['retouches'];click('#papRenfoProgressionExamine');check('annule la retenue du calendrier, sans effacer celui-ci' in page.locator('#papRenfoProgressionReview').inner_text(),'objectifs seuls avertissent de révocation')
        click('#papRenfoProgressionValidate');check(not retained()['calendrierValide'] and retained()['objectifsValides'] and cal()['retouches']==old,'objectifs seuls révoquent retenue mais gardent retouches')
        val("""(()=>{const r=papRenfoState(),s=r.seances[0];papRenfoModifierSeance(r,s.id,{exercices:[s.exercices[1]]});})()""")
        click('#papRenfoProgressionModeRapide');mode('Detaille')
        check(len(cal()['retouchesSansCibleDisponible'])==2 and body.get_by_role('button',name='Supprimer cette retouche',exact=True).count()==2,'orphelines conservées et identifiées')
        body.get_by_role('button',name='Supprimer cette retouche',exact=True).first.click();check(len(cal()['retouchesSansCibleDisponible'])==1 and len(cal()['retouches'])==2,'suppression orpheline unitaire')
        check(any(t['reference']['parametre']=='seance.intensite' for t in cal()['retouches']),'retouche indépendante préservée')
        check(not errs,'aucune exception JS')
        page.close()
    browser.close()
    print(f'{n} contrôles OK',flush=True)
