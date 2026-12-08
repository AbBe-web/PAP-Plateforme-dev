"""Contrôles ciblés v6.141 (reprise intégrale v6.140 et finitions), Chromium isolé + CSS global réel, données fictives."""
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
    for width in [1180,900,740,390,320]:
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
        val("""(()=>{const r=papRenfoState(),s=r.seances[0],v=x=>({source:'seance',valeur:String(x)}),ids=['RM-01','RM-04','RM-06','RM-15','RM-17','RM-20','RM-24','RM-32','RM-33','RM-35'];papRenfoModifierSeance(r,s.id,{nom:'Séance 1',frequence:v(2),duree:v(10),organisation:{format:'circuit_enchaine',rounds:'2',series:'',restSeries:'60',restRounds:'60',restEx:'60'},dosageCommun:{hold:'10'},exercices:ids.map(id=>({id,dosage:{mode:['RM-32','RM-35'].includes(id)?'iso_repete':'dyn',reps:'',hold:'10'}}))});papProgressionHorizon(r,{valeur:6,unite:'semaines'});papProgressionModifierModeDuree(r,s.id,'calculee');papProgressionModifierCibles(r,[{reference:{seanceId:s.id,parametre:'seance.frequence'},choix:{methode:'cible',cible:4}}]);})()""")
        click('#papRenfoDetailToggle');click('#papRenfoSessionTabs [data-pap-session-id]');click('#papRenfoProgressionToggle')
        body=L('#papRenfoProgressionReviewBody');combined=L('#papRenfoValidateSimple');alone=L('#papRenfoObjectifsSeuls');host=L('#papStrengthV19')
        active=lambda:host.evaluate('e=>e.classList.contains("pv-progression-active")')
        series=body.locator('p').filter(has_text='Séries / tour : à renseigner');reps=body.locator('p').filter(has_text='Répétitions (dosage commun) : départ à renseigner')
        check(combined.is_disabled() and not alone.is_disabled(),'objectif fréquence seul : blocage calcul, objectifs seuls possibles')
        check(series.count()==1 and reps.count()==1 and '10 exercices' in reps.inner_text(),'deux alertes pour séries constantes et dix répétitions')
        check(body.locator('p').filter(has_text='Repos entre répétitions').count()==0,'repos facultatif vide non bloquant')
        snap=val('JSON.stringify(papRenfoState())');combined.dispatch_event('click');check(val('JSON.stringify(papRenfoState())')==snap,'garde clic synthétique')
        series.locator('.has-missing-jump').click(timeout=5000)
        check(not active() and val('document.activeElement.id')=='papRenfoCircuitSeries','navigation au champ série')
        check(val('JSON.stringify(papRenfoState())')==snap,'navigation sans écriture métier')
        check(L('#papRenfoCircuitSeries[data-pap-correction-manquante]').count()==1 and L('#papRenfoCommonReps[data-pap-correction-manquante]').count()==1,'les deux champs orange')
        check(L('#papRenfoCorrectionNote').is_visible(),'explication contextuelle')
        fill('#papRenfoCircuitSeries','2');page.wait_for_timeout(100)
        check(not active(),'premier départ corrigé reste en Détaillée')
        check(L('#papRenfoCircuitSeries[data-pap-correction-manquante]').count()==0 and L('#papRenfoCommonReps[data-pap-correction-manquante]').count()==1,'série résolue, répétitions encore orange')
        fill('#papRenfoCommonReps','4');check(not active() and L('#papRenfoCommonReps[data-pap-correction-manquante]').count()==1,'gabarit seul ne résout pas la source effective')
        click('#papRenfoApplyCommon');page.wait_for_timeout(100)
        check(active() and not combined.is_disabled(),'retour automatique après dernière correction')
        check(val('document.activeElement.id')=='papRenfoValidateSimple','focus calcul disponible')
        check(L('[data-pap-correction-manquante]').count()==0 and not L('#papRenfoCorrectionNote').is_visible(),'plus de surlignage au retour')
        check(val('!papProgressionLireCalendrier(papRenfoState(),papRenfoState().seances[0].id)'),'aucun calcul implicite')
        click('#papRenfoValidateSimple');check(L('#papRenfoAdvancedCalendar').evaluate('e=>e.open') and not L('#papRenfoCalendarConstants input').is_checked(),'calendrier volontaire, constantes masquées par défaut')
        check(val('papProgressionLireCalendrier(papRenfoState(),papRenfoState().seances[0].id).base.length')==1,'une seule cible projetée')
        # v6.141 : mêmes dimensions, titres et repli du calendrier.
        buttons=['papRenfoValidateSimple','papRenfoObjectifsSeuls','papRenfoApplyCommon','papRenfoRetainSession']
        stats=val("""ids=>ids.map(id=>{const e=document.getElementById(id),s=getComputedStyle(e);return [s.fontSize,s.fontWeight,s.minHeight,s.paddingTop,s.paddingBottom]})""",buttons)
        check(all(x==stats[0] for x in stats),f'commandes principales homogènes {stats}')
        titles=['papRenfoExerciseHeadingToggle','papRenfoSelectedHeadingToggle']
        sizes=val("""ids=>[...ids.map(id=>document.getElementById(id)),document.querySelector('#papRenfoAdvancedCalendar>summary .pv-disclosure-title')].map(e=>[getComputedStyle(e).fontSize,getComputedStyle(e).fontWeight])""",titles)
        check(all(x==sizes[0] for x in sizes),f'titres homogènes {sizes}')
        check(val("document.getElementById('papRenfoDetailPanel').getBoundingClientRect().top-document.getElementById('papRenfoSessionCard').getBoundingClientRect().bottom>=7"),'espace entre cadres')
        cal=L('#papRenfoAdvancedCalendar');footer=L('#papRenfoHideCalendarBottom');summary=cal.locator('summary').first
        snap=val('JSON.stringify(papRenfoState())')
        check(footer.is_visible() and footer.evaluate('e=>e.getBoundingClientRect().width<e.parentElement.getBoundingClientRect().width-10&&Math.abs(e.getBoundingClientRect().right-e.parentElement.getBoundingClientRect().right)<2'),'repli bas calendrier compact à droite')
        footer.click();page.wait_for_timeout(50)
        check(not cal.evaluate('e=>e.open') and not footer.is_visible(),'repli du cadre entier')
        check(val('document.activeElement===document.querySelector("#papRenfoAdvancedCalendar>summary")'),'focus titre calendrier')
        summary.click();page.wait_for_timeout(50)
        check(cal.evaluate('e=>e.open') and footer.is_visible() and L('#papRenfoCalendarBody table').count()==1,'réouverture et tableau conservés')
        check(val('JSON.stringify(papRenfoState())')==snap,'aucune mutation au repli calendrier')
        # Titres et bas de blocs en Progressif, sans changement métier.
        for heading,top,bottom,bodyid in [('papRenfoExerciseHeadingToggle','papRenfoToggleExerciseChoice','papRenfoHideExerciseChoiceBottom','papRenfoExerciseChoiceBody'),('papRenfoSelectedHeadingToggle','papRenfoToggleSelected','papRenfoHideSelectedBottom','papRenfoSelectedList')]:
            snap=val('JSON.stringify(papRenfoState())');h=L('#'+heading);t=L('#'+top);b=L('#'+bottom);panel=L('#'+bodyid)
            if t.get_attribute('aria-expanded')=='true':t.click()
            h.click();check(panel.is_visible() and b.is_visible() and h.get_attribute('aria-expanded')=='true','titre déplie '+heading)
            b.click();check(not panel.is_visible() and not b.is_visible() and h.get_attribute('aria-expanded')=='false','bas replie '+heading)
            check(val('document.activeElement.id')==top,'focus titre après fermeture '+heading)
            check(val('JSON.stringify(papRenfoState())')==snap,'aucune mutation '+heading)
        check(L('#papRenfoExerciseTitle .pv-heading-toggle').inner_text()=='Choix des exercices','titre catalogue simplifié')
        click('#papRenfoDetailToggle')
        for heading,top,bottom,bodyid in [('papRenfoExerciseHeadingToggle','papRenfoToggleExerciseChoice','papRenfoHideExerciseChoiceBottom','papRenfoExerciseChoiceBody'),('papRenfoSelectedHeadingToggle','papRenfoToggleSelected','papRenfoHideSelectedBottom','papRenfoSelectedList')]:
            h=L('#'+heading);t=L('#'+top);b=L('#'+bottom);panel=L('#'+bodyid)
            if t.get_attribute('aria-expanded')=='false':h.click()
            check(panel.is_visible() and b.is_visible(),'commandes en Détaillée '+heading)
            check(b.evaluate('e=>e.getBoundingClientRect().width<e.parentElement.getBoundingClientRect().width-10&&e.getBoundingClientRect().right<=e.parentElement.getBoundingClientRect().right+1'),'bouton bas compact '+heading)
            if heading=='papRenfoExerciseHeadingToggle':
                check(L('.pv-exercise-free').evaluate('e=>e.scrollWidth<=e.clientWidth+1'),'ajout libre sans débordement')
                if L('.pv-exercise-free').evaluate('e=>e.clientWidth>=620'):
                    check(L('.pv-exercise-free').evaluate('e=>Math.abs(e.children[0].getBoundingClientRect().top-e.children[3].getBoundingClientRect().top)<8'),'quatre commandes sur même ligne large')
            b.click();check(not panel.is_visible(),'repli en Détaillée '+heading)
        # Durée souhaitée : dosage incomplet n'est pas une nouvelle garde.
        val("""(()=>{const r=papRenfoState(),s=r.seances[0];papProgressionModifierModeDuree(r,s.id,'souhaitee');papRenfoModifierSeance(r,s.id,{organisation:{...s.organisation,series:''}});})()""")
        click('#papRenfoSessionTabs [data-pap-session-id]');click('#papRenfoProgressionToggle')
        check(not combined.is_disabled() and series.count()==0,'mode souhaité ne bloque pas pour série constante absente')
        # Retour si le dernier champ à compléter est directement effectif et
        # qu'aucune application du gabarit n'est nécessaire.
        val("""(()=>{const r=papRenfoState(),s=r.seances[0];papProgressionModifierModeDuree(r,s.id,'calculee');})()""")
        click('#papRenfoDetailToggle');click('#papRenfoProgressionToggle')
        check(combined.is_disabled() and series.count()==1,'série manquante seule bloque en mode calculé')
        series.locator('.has-missing-jump').click(timeout=5000)
        fill('#papRenfoCircuitSeries','2');page.wait_for_timeout(100)
        check(active() and not combined.is_disabled(),'dernier champ direct : retour après enregistrement, sans application inutile')
        # Une valeur invalide non héritée ne doit pas être adressée vers le
        # gabarit commun, qui protège justement les personnalisations.
        val("""(()=>{const r=papRenfoState(),s=r.seances[0];papRenfoModifierSeance(r,s.id,{exercices:s.exercices.map((e,i)=>{if(i)return e;const x={...e,dosage:{...e.dosage,reps:'0'}};delete x.dosageCommunApplique;return x;})});})()""")
        click('#papRenfoDetailToggle');click('#papRenfoProgressionToggle')
        invalid=body.locator('p').filter(has_text='Assis-debout sur chaise — Répétitions : à renseigner')
        check(combined.is_disabled() and invalid.count()==1 and reps.count()==0,'valeur individuelle invalide protégée, accès individuel')
        invalid.locator('.has-missing-jump').click(timeout=5000)
        check(val('document.activeElement.dataset.papDoseField')=='reps' and L('#papRenfoSelectedList [data-pap-dose-field="reps"][data-pap-correction-manquante]').count()>=1,'champ individuel orange et focus')
        # Retour volontaire annule le contexte (pas de changement métier).
        snap=val('JSON.stringify(papRenfoState())');click('#papRenfoProgressionToggle')
        check(active() and combined.is_disabled() and val('JSON.stringify(papRenfoState())')==snap,'retour volontaire préserve les données et le blocage')
        check(not errs,'aucune exception JS')
        page.close()
    browser.close();print(f'{n} contrôles OK')
