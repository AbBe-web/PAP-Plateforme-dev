"""Contrôles ciblés v6.139, Chromium isolé + CSS global réel, données fictives."""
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
                if el.get_attribute('aria-expanded')!='true' or not manual.is_visible():
                    page.keyboard.press('Escape')
                    el.tap(timeout=5000) if width<500 else el.click(timeout=5000)
                manual.click(timeout=5000)
            el.fill(v,timeout=5000);el.blur()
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
        combined=L('#papRenfoValidateSimple');alone=L('#papRenfoObjectifsSeuls');host=L('#papStrengthV19')
        active=lambda:host.evaluate('e=>e.classList.contains("pv-progression-active")')
        check(combined.is_disabled() and not alone.is_disabled(),'deux départs manquants bloquent seulement le calcul combiné')
        snap=val('JSON.stringify(papRenfoState())')
        combined.dispatch_event('click');check(val('JSON.stringify(papRenfoState())')==snap,'garde logique même si événement synthétique')
        reps.locator('.has-missing-jump').click(timeout=5000)
        check(not active() and val('document.activeElement.id')=='papRenfoCommonReps','raccourci ouvre le commun en Détaillée')
        # Pas de retour sans correction effective, même si un autre champ est complété.
        fill('#papRenfoCommonHold','10');click('#papRenfoApplyCommon')
        check(not active(),'application autre paramètre ne déclenche pas le retour')
        fill('#papRenfoCommonReps','4');check(not active(),'saisie du gabarit seule ne déclenche pas de retour')
        click('#papRenfoApplyCommon')
        check(active() and not combined.is_disabled(),'retour automatique si les deux départs sont résolus')
        check(val('document.activeElement.id')=='papRenfoValidateSimple','focus sur commande de calcul disponible')
        check(val('!papProgressionLireCalendrier(papRenfoState(),papRenfoState().seances[0].id)'),'aucun calcul automatique au retour')
        # Recréer un manque de deux paramètres, puis corriger successivement.
        val("""(()=>{const r=papRenfoState(),s=r.seances[0];papRenfoModifierSeance(r,s.id,{dosageCommun:{},exercices:s.exercices.map(e=>{const x={...e,dosage:{...e.dosage,reps:'',hold:''}};delete x.dosageCommunApplique;return x;})});})()""")
        click('#papRenfoDetailToggle');click('#papRenfoProgressionToggle')
        check(combined.is_disabled(),'deux départs absents après modification')
        reps.locator('.has-missing-jump').click(timeout=5000);fill('#papRenfoCommonReps','4');click('#papRenfoApplyCommon')
        check(not active() and L('#papRenfoCommonHold[data-pap-correction-manquante]').count()==1,'reste en Détaillée avec tenue surlignée')
        click('#papRenfoProgressionToggle') # retour volontaire possible même si des données manquent
        check(active() and reps.count()==0 and hold.count()==1,'retour volontaire avec seule alerte restante')
        check(combined.is_disabled() and not alone.is_disabled(),'une alerte de départ restante maintient blocage du calcul')
        check('Compléter les départs' in L('#papRenfoProgressionReviewStatus').inner_text(),'raison du blocage explicite')
        hold.locator('.has-missing-jump').click(timeout=5000);fill('#papRenfoCommonHold','10');click('#papRenfoApplyCommon')
        check(active() and not combined.is_disabled() and hold.count()==0,'dernier départ corrigé, calcul disponible')
        check(val('document.activeElement.id')=='papRenfoValidateSimple','focus sur calcul après dernière correction')
        click('#papRenfoValidateSimple');constants=L('#papRenfoCalendarConstants input');cal=L('#papRenfoAdvancedCalendar')
        check(cal.evaluate('e=>e.open') and constants.is_checked(),'calendrier complet, constantes cochées par défaut')
        check(val('papProgressionLireCalendrier(papRenfoState(),papRenfoState().seances[0].id).base.length')==12,'douze cibles calculées après résolution')
        snap=val('JSON.stringify(papRenfoState())');constants.uncheck(timeout=5000)
        check(not constants.is_checked() and val('JSON.stringify(papRenfoState())')==snap,'vue compacte volontaire sans mutation')
        click('#papRenfoDetailToggle');click('#papRenfoApplyCommon')
        check(not active(),'application ordinaire hors raccourci reste en Détaillée')
        click('#papRenfoProgressionToggle')
        check(not constants.is_checked(),'choix compact conservé après navigation')
        check(not errs,'aucune exception JS')
        page.close()
    browser.close();print(f'{n} contrôles OK')
