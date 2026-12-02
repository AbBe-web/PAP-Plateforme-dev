"""Contrôles ciblés v6.138, Chromium isolé + CSS global réel, données fictives."""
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
    for width in [1180,900,390]:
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
            if el.evaluate('e=>e.readOnly'):
                manual=L('#papRenfoSuggestionPortal [data-pap-manual]')
                if not manual.is_visible():
                    el.tap() if width<500 else el.click()
                manual.click(timeout=5000)
            el.fill(v);el.blur()
        def target(source,v,collective=False):
            b=L(source).locator('xpath=preceding-sibling::button[contains(@class,"pv-progression-trigger")][1]');b.click(timeout=5000);ed=L('#'+b.get_attribute('aria-controls'))
            f=ed.locator('.pv-progression-target-row input')
            if f.evaluate('e=>e.readOnly'):f.click();L('#papRenfoSuggestionPortal [data-pap-manual]').click(timeout=5000)
            f.fill(v)
            if collective:ed.locator('[data-pap-collective-all]').check(timeout=5000)
            return ed
        val("""(()=>{const r=papRenfoState(),s=r.seances[0],v=x=>({source:'seance',valeur:String(x)}),ids=['RM-01','RM-04','RM-06','RM-15','RM-17','RM-20','RM-24','RM-32','RM-33','RM-35'];papRenfoModifierSeance(r,s.id,{nom:'Séance 1',frequence:v(2),duree:v(10),organisation:{format:'circuit_enchaine',rounds:'2',series:'2',restSeries:'0',restRounds:'0',restEx:'0'},dosageCommun:{},exercices:ids.map(id=>({id,dosage:{mode:['RM-32','RM-35'].includes(id)?'iso_repete':'dyn',reps:'',hold:''}}))});papProgressionHorizon(r,{valeur:6,unite:'semaines'});papProgressionModifierModeDuree(r,s.id,'calculee');})()""")
        click('#papRenfoDetailToggle');click('#papRenfoSessionTabs [data-pap-session-id]');click('#papRenfoProgressionToggle')
        ed=target('#papRenfoCommonReps','10',True);ed.locator('[data-pap-progression-action="save"]').click(timeout=5000)
        ed=target('#papRenfoCommonHold','20',True);ed.locator('[data-pap-progression-action="save"]').click(timeout=5000)
        body=L('#papRenfoProgressionReviewBody')
        reps=body.locator('p').filter(has_text='Répétitions (dosage commun) : départ à renseigner')
        hold=body.locator('p').filter(has_text='Tenue (dosage commun) : départ à renseigner')
        check(reps.count()==1 and '10 exercices' in reps.inner_text(),'dix départs répétitions regroupés en une ligne')
        check(hold.count()==1 and '2 exercices' in hold.inner_text(),'tenue séparée, deux exercices')
        check(body.locator('p').filter(has_text='— Répétitions : Départ à renseigner').count()==0,'aucune ligne individuelle redondante')
        snap=val('JSON.stringify(papRenfoState())')
        reps.locator('.has-missing-jump').click(timeout=5000)
        check(val('document.activeElement.id')=='papRenfoCommonReps','focus répétitions communes en Détaillée')
        check(val('JSON.stringify(papRenfoState())')==snap,'raccourci sans mutation')
        fill('#papRenfoCommonReps','4');click('#papRenfoApplyCommon')
        check(val('papRenfoState().seances[0].exercices.every(e=>e.dosage.reps==="4")'),'application volontaire des dix départs')
        check(not L('#papStrengthV19').evaluate('e=>e.classList.contains("pv-progression-active")'),'reste en Détaillée si tenue manquante')
        click('#papRenfoProgressionToggle')
        check(reps.count()==0 and hold.count()==1,'alerte répétitions résolue, tenue conservée')
        # Un paramètre sans équivalent commun conserve le raccourci individuel.
        val("""(()=>{const r=papRenfoState(),s=r.seances[0],e=s.exercices[0];papProgressionModifierCibles(r,[{reference:{seanceId:s.id,occurrenceId:e.occurrenceId,parametre:'exercice.repDuration'},choix:{methode:'cible',cible:5}}]);})()""")
        click('#papRenfoDetailToggle');click('#papRenfoProgressionToggle')
        indiv=body.locator('p').filter(has_text='Durée par répétition (hors maintien si associé)')
        check(indiv.count()==1,'paramètre sans gabarit signalé individuellement')
        snap=val('JSON.stringify(papRenfoState())');indiv.locator('.has-missing-jump').click(timeout=5000)
        check(val('document.activeElement.dataset.papDoseField')=='repDuration','focus durée par répétition individuelle')
        check(val('JSON.stringify(papRenfoState())')==snap,'navigation individuelle pure')
        # Même paramètre manquant dans une autre séance : pas de fusion entre séances.
        val("""(()=>{const r=papRenfoState(),s=papRenfoCreerSeance(r);papRenfoModifierSeance(r,s.id,{nom:'Autre séance',frequence:{source:'seance',valeur:'2'},duree:{source:'seance',valeur:'10'},exercices:[{id:'RM-32',dosage:{mode:'iso_repete',reps:'4',hold:''}}]});papProgressionModifierModeDuree(r,s.id,'calculee');const e=r.seances.find(x=>x.id===s.id).exercices[0];papProgressionModifierCibles(r,[{reference:{seanceId:s.id,occurrenceId:e.occurrenceId,parametre:'exercice.hold'},choix:{methode:'cible',cible:20}}]);})()""")
        click('#papRenfoSessionTabs [data-pap-session-id].pv-current');click('#papRenfoProgressionToggle')
        check(hold.count()==2,'regroupement séparé par séance')
        snap=val('JSON.stringify(papRenfoState())');hold.filter(has_text='Autre séance').locator('.has-missing-jump').click(timeout=5000)
        check(L('#papRenfoSessionTabs .pv-current').inner_text()=='Autre séance' and val('document.activeElement.id')=='papRenfoCommonHold','bon champ commun de la bonne séance')
        check(val('JSON.stringify(papRenfoState())')==snap,'navigation multisession pure')
        check(not errs,'aucune exception JS')
        page.close()
    browser.close();print(f'{n} contrôles OK')
