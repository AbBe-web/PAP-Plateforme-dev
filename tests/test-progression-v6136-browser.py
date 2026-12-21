"""Contrôles ciblés v6.136, Chromium isolé + CSS global réel, données fictives."""
from pathlib import Path
from bs4 import BeautifulSoup
from playwright.sync_api import sync_playwright
import os
ROOT=Path(__file__).resolve().parents[1]
html=(ROOT/'medecin/generateur-crc/index.html').read_text(); soup=BeautifulSoup(html,'html.parser'); host=soup.select_one('#papStrengthV19')
js=html[html.index('const PAP_RENFO_V19_EXERCISES'):html.index('            function toggleSubgroup',html.index('function initPapRenfoSynthesis()'))]
form=html[html.index('const consultationForm ='):html.index('/* =====================================\n3. INITIALISATION UI',html.index('const consultationForm ='))]
base='<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1">'+'<style>'+ (ROOT/'css/style-global.css').read_text()+'</style>'+''.join(str(s) for s in soup.find_all('style'))+'<form id="consultationForm">'+str(host)+'</form>'
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox']); n=0
    for width in [1180,390]:
        page=browser.new_page(viewport={'width':width,'height':850},has_touch=width<500,is_mobile=width<500); errs=[]; dialogs=[]
        page.on('pageerror',lambda e:errs.append(str(e)))
        def dialog(d): dialogs.append(d.message);d.accept()
        page.on('dialog',dialog);page.set_content(base)
        for m in ['prescriptionModel.js','prescriptionProgressionModel.js','prescriptionProgressionEngine.js','prescriptionProgressionProjection.js','prescriptionProgressionRapideUI.js']:page.add_script_tag(content=(ROOT/'core'/m).read_text())
        page.add_script_tag(content='let prescriptionModel=createPrescriptionModel();let dirty=0,report=0,orientation=0;function markPrescriptionDirty(){dirty++}function handleFormModification(){report++}function updateOrientationHelp(){orientation++}')
        page.add_script_tag(content=js+'\n'+form+'\ninitPapRenfoSynthesis();')
        def check(cond,name):
            global n
            assert cond,f'{width}px : {name} ; JS {errs}'
            n+=1;print(f'OK {width}px {name}',flush=True)
        val=page.evaluate; L=page.locator
        def click(sel):L(sel).click(timeout=5000)
        def fill(sel,v):
            el=L(sel)
            if el.evaluate('e=>e.readOnly'):el.click();L('#papRenfoSuggestionPortal [data-pap-manual]').click(timeout=5000)
            el.fill(v);el.blur()
        def target(source,v,collective=False):
            b=L(source).locator('xpath=preceding-sibling::button[contains(@class,"pv-progression-trigger")][1]');b.click(timeout=5000);ed=L('#'+b.get_attribute('aria-controls'))
            f=ed.locator('.pv-progression-target-row input')
            if f.evaluate('e=>e.readOnly'):f.click();L('#papRenfoSuggestionPortal [data-pap-manual]').click(timeout=5000)
            f.fill(v)
            if collective:ed.locator('[data-pap-collective-all]').check(timeout=5000)
            return ed
        val("""(()=>{const r=papRenfoState(),s=r.seances[0],v=x=>({source:'seance',valeur:String(x)});papRenfoModifierSeance(r,s.id,{nom:'Séance 1',frequence:v(2),duree:v(10),organisation:{format:''},dosageCommun:{},zones:['MI']});papProgressionHorizon(r,{valeur:6,unite:'semaines'});})()""")
        click('#papRenfoDetailToggle');before=len(dialogs)
        click('#papRenfoPresetCatalogue')
        check(len(dialogs)==before,'ajout du programme type sans confirmation native')
        check(val('papRenfoState().seances[0].exercices.length')>0,'programme type effectivement ajouté')
        L('#papRenfoDoseFormat').select_option('circuit_enchaine');check(len(dialogs)==before,'premier choix Circuit sans confirmation')
        L('#papRenfoDoseFormat').select_option('classique');check(len(dialogs)>before,'protection changement organisation existante maintenue')
        val("""(()=>{const r=papRenfoState(),s=r.seances[0];papRenfoModifierSeance(r,s.id,{organisation:{format:'classique',restEx:'0',warmup:'0',cooldown:'0'},exercices:[{id:'RM-01',dosage:{mode:'dyn_duree',series:'2',timedDuration:'45',rest:'0'}},{id:'RM-04',dosage:{mode:'dyn',series:'2',reps:'8',repDuration:'3',rest:'0',restReps:'0'}},{id:'RM-32',dosage:{mode:'iso_repete',series:'2',reps:'4',hold:'',rest:'0',restReps:'0'}}]});})()""")
        click('#papRenfoProgressionToggle');L('#papRenfoDurationMode').select_option('calculee')
        def trigger(source):return L(source).locator('xpath=preceding-sibling::button[contains(@class,"pv-progression-trigger")][1]')
        check('45' in trigger('#papRenfoCommonTimed').inner_text(),'départ individuel durée/série 45 s affiché')
        check(not val('papRenfoState().seances[0].dosageCommun.timedDuration'),'gabarit non modifié')
        check(L('#papRenfoProgressionUnit').evaluate('e=>e.getBoundingClientRect().height<=31') and L('#papRenfoDurationMode').evaluate('e=>e.getBoundingClientRect().height<=31'),'sélecteurs compacts')
        ed=target('#papRenfoCommonHold','20',True)
        check('Départ non renseigné' in ed.inner_text() and 'Détaillée' in ed.inner_text(),'départ individuel manquant signalé dans éditeur collectif')
        ed.locator('[data-pap-progression-action="save"]').click(timeout=5000)
        check(val('papProgressionPlan(papRenfoState()).seances[0].cibles.some(c=>c.reference.parametre==="exercice.hold"&&c.cible===20)'),'cible sans départ préparée sans inventer la source')
        ed=target('#papRenfoFrequency','4');ed.locator('[data-pap-progression-action="save"]').click(timeout=5000)
        ed=target('#papRenfoCommonTimed','60',True);ed.locator('[data-pap-progression-action="save"]').click(timeout=5000)
        check(not val('papProgressionLireCalendrier(papRenfoState(),papRenfoState().seances[0].id)'),'aucun calcul spontané')
        check(L('#papRenfoValidateSimple').is_disabled() and not L('#papRenfoObjectifsSeuls').is_disabled(),'départ absent bloque le calcul combiné, objectifs seuls possibles')
        # Le calcul partiel volontaire reste possible par la commande indépendante.
        click('#papRenfoObjectifsSeuls');cal=L('#papRenfoAdvancedCalendar');body=L('#papRenfoCalendarBody')
        if not cal.evaluate('e=>e.open'):click('#papRenfoProgressionChevron')
        click('#papRenfoCalendarGenerate')
        check(cal.evaluate('e=>e.open') and body.is_visible(),'calcul partiel explicite ouvre calendrier')
        check(val('papProgressionLireCalendrier(papRenfoState(),papRenfoState().seances[0].id).base.length')==2,'calcul des seules cibles avec départ')
        check(val('papRenfoProgressionLireRetenue(papRenfoState(),papRenfoState().seances[0].id).objectifsValides') and not val('papRenfoProgressionLireRetenue(papRenfoState(),papRenfoState().seances[0].id).calendrierValide'),'objectifs retenus, étapes non retenues')
        check('sans départ utilisable' in body.inner_text(),'limite du calendrier partiel explicite')
        L('#papRenfoProgressionReviewBody p').filter(has_text='Tenue (dosage commun)').locator('.has-missing-jump').click(timeout=5000)
        fill('#papRenfoCommonHold','10');click('#papRenfoApplyCommon')
        check(not L('#papRenfoValidateSimple').is_disabled(),'départ complété, calcul combiné disponible')
        initial=val('JSON.stringify(papRenfoState().seances)')
        click('#papRenfoValidateSimple')
        check(cal.evaluate('e=>e.open') and body.is_visible(),'retenue combinée ouvre calendrier complet')
        check(val('papProgressionLireCalendrier(papRenfoState(),papRenfoState().seances[0].id).base.length')==3,'trois cibles projetées après correction')
        check(body.locator('[data-calendar-week="1"] [data-calendar-edit]').count()==0,'S1 protégée')
        b=body.locator('[data-calendar-week="6"] [data-calendar-edit="exercice.timedDuration"]').first
        check(b.evaluate('e=>e.parentElement.classList.contains("pv-calendar-evolves")'),'cible évolutive orange')
        b.click(timeout=5000);ed=L('#papRenfoCalendarEdit');check(ed.is_visible() and ed.evaluate('e=>getComputedStyle(e).position')=='fixed','éditeur local ancré')
        fill('#papRenfoCalendarEditValue','65');ed.get_by_role('button',name='OK',exact=True).click(timeout=5000)
        check(b.evaluate('e=>e===document.activeElement') and '65' in b.inner_text(),'focus restauré sur cellule S6 modifiée')
        check(val('JSON.stringify(papRenfoState().seances)')==initial,'départ intact')
        # Pas de recalcul sur un calendrier déjà actuel : conserver sa retouche.
        snap=val('JSON.stringify(papProgressionLireCalendrier(papRenfoState(),papRenfoState().seances[0].id))')
        click('#papRenfoValidateSimple');check(val('JSON.stringify(papProgressionLireCalendrier(papRenfoState(),papRenfoState().seances[0].id))')==snap,'retenue répétée conserve calendrier actuel et retouche')
        ed=target('#papRenfoFrequency','5');ed.locator('[data-pap-progression-action="save"]').click(timeout=5000)
        click('#papRenfoValidateSimple');check(L('#papRenfoCalendarConfirm').get_by_text('Recalculer en conservant les retouches',exact=True).is_visible(),'recalcul caduc demande devenir des retouches')
        L('#papRenfoCalendarConfirm').get_by_text('Recalculer en conservant les retouches',exact=True).click(timeout=5000)
        check(val('papProgressionLireCalendrier(papRenfoState(),papRenfoState().seances[0].id).retouches.some(t=>t.valeur===65)'),'recalcul conserve retouche choisie')
        click('#papRenfoProgressionChevron');check(not cal.evaluate('e=>e.open'),'repli volontaire')
        click('#papRenfoDetailToggle');click('#papRenfoProgressionToggle');check(not cal.evaluate('e=>e.open'),'repli conservé après navigation')
        # Une retenue calendaire valide, même partielle, ne doit pas être détruite par le raccourci.
        val("""(()=>{const r=papRenfoState(),s=r.seances[0];papProgressionModifierModeDuree(r,s.id,'souhaitee');papRenfoProgressionGenererCalendrier(r,s.id,[{seanceId:s.id,parametre:'seance.frequence'}],'conserver');papRenfoProgressionRetenirCalendrier(r,s.id);})()""")
        click('#papRenfoDetailToggle');click('#papRenfoProgressionToggle')
        check(val('papRenfoProgressionLireRetenue(papRenfoState(),papRenfoState().seances[0].id).calendrierValide'),'retenue calendaire valide avant nouvelle action')
        snap=val('JSON.stringify(papRenfoState().progression)')
        click('#papRenfoValidateSimple');check(val('JSON.stringify(papRenfoState().progression)')==snap,'retenue existante préservée intégralement')
        check(not errs,'aucune exception JS')
        page.close()
    browser.close();print(f'{n} contrôles OK')
