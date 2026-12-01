"""7.7 R3 : circuit enchaîné, quatre repos, interface et départ protégé. Chromium isolé, fictif."""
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
        check(page.locator('#papRenfoDoseFormat option').all_text_contents()==['Non précisée','Exercices successifs','Circuit'],'nouvelle séance: trois choix seulement')
        val("""(()=>{const r=papRenfoState(),a=r.seances[0],v=x=>({source:'seance',valeur:String(x)});papRenfoModifierSeance(r,a.id,{nom:'Circuit',frequence:v(2),duree:v(17),organisation:{format:'circuit',rounds:'2',restRounds:'120',restEx:'10'},exercices:[{id:'RM-18',dosage:{mode:'dyn',series:'3',reps:'10',repDuration:'2',rest:'60'}},{id:'RM-32',dosage:{mode:'iso',series:'3',hold:'5',rest:'60'}}],dosageCommun:{series:'3',reps:'10',hold:'5',rest:'60'}});window.aId=a.id;})()""")
        click('#papRenfoDetailToggle')
        click('#papRenfoSessionTabs [data-pap-session-id]') # relecture de la fixture importée
        def fill(el,v):
            if el.evaluate('e=>e.readOnly'):
                el.click();page.locator('#papRenfoSuggestionPortal [data-pap-manual]').click()
            el.fill(v);el.press('Tab')
        def field(sel,v):fill(page.locator(sel),v)
        def target(id):
            b=page.locator('#'+id).locator('xpath=preceding-sibling::button[contains(@class,"pv-progression-trigger")][1]');b.click();return page.locator('#'+b.get_attribute('aria-controls'))
        def calc():return val('papRenfoCalculDuree(papRenfoState(),aId)')
        def session():return val('papRenfoTrouverSeance(papRenfoState(),aId)')
        check(page.locator('#papRenfoCommonSeries').is_visible() and page.locator('#papRenfoCircuitSeries').is_hidden(),'ancien circuit conservé')
        check(page.locator('#papRenfoDoseFormat').input_value()=='circuit' and page.locator('#papRenfoDoseFormat option[value="circuit"]').is_disabled(),'ancienne organisation lisible mais non sélectionnable')
        check(page.locator('#papRenfoDoseFormat option:not(:disabled)').all_text_contents()==['Non précisée','Exercices successifs','Circuit'],'trois choix actifs uniquement')
        page.locator('#papRenfoDoseFormat').select_option('circuit_enchaine')
        check(session()['organisation']['format']=='circuit_enchaine' and page.locator('#papRenfoCircuitSeries').is_visible() and page.locator('#papRenfoCommonSeries').is_hidden(),'nouvelle organisation explicite')
        check(page.locator('#papRenfoCircuitSeries').input_value()=='' and session()['exercices'][0]['dosage']['series']=='3','aucune copie ou effacement automatique')
        field('#papRenfoCircuitSeries','3');field('[data-pap-time="restSeries"] [data-pap-time-part="min"]','1');check(session()['organisation']['restSeries']=='60','repos de série commun effectif, minute seule')
        if page.locator('#papRenfoToggleSelected').get_attribute('aria-expanded')=='false':click('#papRenfoToggleSelected')
        rows=page.locator('#papRenfoSelectedList [data-pap-occurrence-id]')
        check(rows.count()==2,'deux exercices sélectionnés')
        if rows.nth(1).locator('[data-pap-dose-toggle]').get_attribute('aria-expanded')=='false':rows.nth(1).locator('[data-pap-dose-toggle]').click()
        check(page.locator('#papRenfoMode-1 option').all_text_contents()==['Dynamique','Statique','Dynamique avec maintien'] and rows.nth(1).locator('[data-pap-quick-dose]').count()==2,'statique unifié: répétitions et tenue sur ligne')
        check(page.locator('#papRenfoDose-1-restReps').is_visible() and page.locator('#papRenfoDose-1-series').count()==0,'R1 accessible et séries individuelles inactives')
        click('#papRenfoApplyCommon');check(session()['exercices'][1]['dosage']['reps']=='10' and session()['exercices'][1]['dosage']['hold']=='5','gabarit complète répétitions sans écraser maintien')
        field('#papRenfoDose-1-restReps','3');c=calc()
        check(c['total']==1002 and c['parts']=={'warmup':0,'work':420,'repetitions':162,'series':240,'exercises':60,'rounds':120,'cooldown':0},'calcul référence 1002 s via saisie réelle')
        # Ancienne organisation non proposée après changement, valeurs historiques préservées.
        check(page.locator('#papRenfoDoseFormat option').count()==3 and page.locator('#papRenfoDoseFormat option[value="circuit"]').count()==0,'ancienne organisation retirée du menu')
        page.locator('#papRenfoDoseFormat').select_option('classique');check(page.locator('#papRenfoCommonSeries').input_value()=='3' and session()['organisation']['series']=='3','classique conserve valeurs inactives')
        page.locator('#papRenfoDoseFormat').select_option('circuit_enchaine');check(calc()['total']==1002,'retour circuit retrouve calcul')
        # Événement forcé : ne doit pas réactiver une ancienne organisation.
        before=pure();val('''(()=>{const e=document.getElementById('papRenfoDoseFormat');e.add(new Option('ancien','circuit'));e.value='circuit';e.dispatchEvent(new Event('change',{bubbles:true}));e.querySelector('option[value="circuit"]').remove();})()''');check(pure()==before and page.locator('#papRenfoDoseFormat').input_value()=='circuit_enchaine','ancienne organisation refusée même par événement forcé')
        click('#papRenfoRetainSession');check(val('papRenfoSeanceRetenueValide(papRenfoState(),papRenfoTrouverSeance(papRenfoState(),aId))'),'retenue initiale explicite')
        click('#papRenfoShowSummary');text=page.locator('#papRenfoSummary').inner_text();check('Circuit' in text and '3 séries / tour' in text and 'repos/rép. 3 s' in text,'synthèse organisation et R1')
        click('#papRenfoShowSummary')
        click('#papRenfoProgressionToggle');start=source();d=docs()
        check(page.locator('#papRenfoDoseFormat').is_disabled(),'organisation protégée en Simple')
        h=page.locator('#papRenfoProgressionHorizon');h.fill('6');click('#papRenfoProgressionSetHorizon')
        trigger=page.locator('#papRenfoCircuitSeries').locator('xpath=preceding-sibling::button[contains(@class,"pv-progression-trigger")][1]')
        trigger.evaluate('e=>window.scrollBy(0,e.getBoundingClientRect().top-260)')
        pos0=trigger.bounding_box();neighbor=page.locator('#papRenfoCommonReps').locator('xpath=preceding-sibling::button[contains(@class,"pv-progression-trigger")][1]');other0=neighbor.bounding_box()
        slot=target('papRenfoCircuitSeries');inp=slot.locator('.pv-progression-target-row input');pos1=trigger.bounding_box();other1=neighbor.bounding_box();editpos=inp.bounding_box()
        check(abs(pos1['y']-pos0['y'])<3 and abs(other0['y']-other1['y'])<3 and abs(editpos['y']-pos0['y'])<20,'édition à hauteur du champ, voisin inchangé')
        slot.locator('[data-pap-progression-step="1"]').click();check(inp.input_value()=='4' and source()==start,'plus immédiat, départ intact')
        slot.locator('[data-pap-progression-step="-1"]').click();check(inp.input_value()=='3','moins immédiat')
        slot.locator('[data-pap-progression-step="1"]').click();slot.locator('[data-pap-progression-action="save"]').click()
        check(val('papProgressionPlan(papRenfoState()).seances[0].cibles.some(c=>c.reference.parametre==="organisation.series"&&c.cible===4)'),'cible séries commune réelle unique')
        if page.locator('#papRenfoToggleSelected').get_attribute('aria-expanded')=='true':click('#papRenfoToggleSelected')
        slot=target('papRenfoCommonReps');check(slot.locator('.pv-progression-collectif input:not(:disabled)').count()==2,'deux exercices répétitions éligibles')
        slot.locator('[data-pap-collective-all]').check();fill(slot.locator('.pv-progression-target-row input'),'12');slot.locator('[data-pap-progression-action="save"]').click()
        check(page.locator('#papRenfoSelectedList').is_hidden(),'compact préserve liste fermée après collectif')
        check(val('papProgressionPlan(papRenfoState()).seances[0].cibles.filter(c=>c.reference.parametre==="exercice.reps"&&c.cible===12).length')==2,'cibles répétitions dynamique et statique')
        slot=target('papRenfoCommonHold');check(slot.locator('.pv-progression-collectif input:not(:disabled)').count()==1,'tenue maintien éligible seule');slot.locator('[data-pap-collective-all]').check();fill(slot.locator('.pv-progression-target-row input'),'8');slot.locator('[data-pap-progression-action="save"]').click()
        check(source()==start and docs()==d,'départ et sorties protégés')
        click('#papRenfoProgressionModeDetaille');check(page.locator('[data-advanced-ref="organisation.restSeries"]').count()==1,'R3 avancé référence commune')
        click('#papRenfoDetailToggle')
        if page.locator('#papRenfoToggleSelected').get_attribute('aria-expanded')=='false':click('#papRenfoToggleSelected')
        if rows.nth(1).locator('[data-pap-dose-toggle]').get_attribute('aria-expanded')=='false':rows.nth(1).locator('[data-pap-dose-toggle]').click()
        page.locator('#papRenfoMode-1').select_option('dyn_maintien');field('#papRenfoDose-1-repDuration','2')
        check(calc()['total']==1122 and page.locator('#papRenfoDose-1-hold').is_visible() and page.locator('#papRenfoDose-1-reps').is_visible(),'mouvement hors maintien ajouté sans double comptage')
        # Ajout dans le catalogue réel puis dosage différencié D/G.
        page.locator('#papRenfoExerciseSearch').fill('RM-35')
        page.locator('[data-pap-exercise-id="RM-35"]').check(timeout=4000)
        if page.locator('#papRenfoToggleSelected').get_attribute('aria-expanded')=='false':click('#papRenfoToggleSelected')
        if rows.nth(2).locator('[data-pap-dose-toggle]').get_attribute('aria-expanded')=='false':rows.nth(2).locator('[data-pap-dose-toggle]').click()
        check(session()['exercices'][2]['dosage']['mode']=='iso_repete','nouvelle planche : mode statique combinable directement')
        rows.nth(2).locator('[data-pap-dose-field="perSide"]').check()
        rows.nth(2).locator('[data-pap-dose-field="timeSides"]').select_option('each')
        field('#papRenfoDose-2-restReps','3')
        for k,v in [('rightReps','4'),('leftReps','5'),('rightHold','10'),('leftHold','6')]:field('#papRenfoDose-2-'+k,v)
        check(page.locator('#papRenfoDose-2-reps').count()==0 and page.locator('#papRenfoDose-2-hold').count()==0 and calc()['parts']['work']==960,'D/G distinct : quatre champs actifs, bases génériques inactives')
        check(calc()['parts']['repetitions']==288,'D/G successif : pauses entre répétitions propres à chaque côté')
        check(not errs and val('document.documentElement.scrollWidth<=window.innerWidth+2'),'aucune exception JS ni débordement global')
        page.close()
    browser.close();print(f'{n} contrôles OK',flush=True)
