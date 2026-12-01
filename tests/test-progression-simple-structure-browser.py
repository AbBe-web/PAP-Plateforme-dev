"""7.7 Simple : structure commune, premières vérifications, Chromium isolé. Données fictives, sources préparées via API métier."""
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
        val("""(()=>{const r=papRenfoState(),a=r.seances[0];const v=x=>({source:'seance',valeur:String(x)});papRenfoModifierSeance(r,a.id,{nom:'A',frequence:v(2),duree:v(20),exercices:[{id:'RM-18',dosage:{mode:'dyn',series:'2',reps:'8',repDuration:'3',rest:'30'}}],dosageCommun:{series:'3',reps:'10',hold:'15'},organisation:{format:'circuit',rounds:'2',restRounds:'30',warmup:'5'}});papRenfoRetenirSeance(r,a.id);window.aId=a.id;})()""")
        click('#papRenfoDetailToggle')
        if page.locator('#papRenfoToggleSelected').get_attribute('aria-expanded')=='false':click('#papRenfoToggleSelected')
        if page.locator('[data-pap-dose-toggle]').get_attribute('aria-expanded')=='false':click('[data-pap-dose-toggle]')
        ids=['papRenfoGoalsRow','papRenfoSessionNameWrap','papRenfoDays','papRenfoZones','papRenfoSessionTitlebar','papRenfoExercisePanel','papRenfoExerciseSearch','papRenfoSelectedPanel','papRenfoSelectedTools','papRenfoDurationPanel','papRenfoRetainSession','papRenfoApplyCommon','papRenfoRemoveSession','papRenfoResetDose','papRenfoApplyCommonNear','papRenfoCommonHold','papRenfoDoseWarmup']
        # Store references to actual fixed nodes, not a second copy of the interface.
        val('window.sharedIds='+__import__('json').dumps(ids)+';window.sharedNodes=sharedIds.map(id=>document.getElementById(id));window.originalVis=sharedNodes.map(e=>!!e.getClientRects().length);window.grid0=[...document.querySelectorAll("#papRenfoEssentialRow,.pv-dose-grid-common")].map(e=>getComputedStyle(e).gridTemplateColumns);')
        before=source();d=docs();click('#papRenfoProgressionToggle');click('#papRenfoSimpleChevron')
        check(val('sharedNodes.every((e,i)=>e===document.getElementById(sharedIds[i]))'),'identité des noeuds fixes Détaillée/Simple')
        # Les champs orange remplacent visuellement leur contrôle source, les autres ne disparaissent pas.
        check(val('sharedNodes.every((e,i)=>!originalVis[i]||!!e.getClientRects().length||!!e.previousElementSibling?.matches(".pv-progression-trigger:not([hidden])"))'),'aucun bloc initial visible retiré')
        check(val('JSON.stringify(grid0)===JSON.stringify([...document.querySelectorAll("#papRenfoEssentialRow,.pv-dose-grid-common")].map(e=>getComputedStyle(e).gridTemplateColumns))'),'mêmes colonnes grille')
        check(page.locator('#papRenfoSessionName').is_visible() and page.locator('#papRenfoSessionName').is_disabled(),'nom séance présent protégé')
        check(page.locator('#papRenfoExerciseSearch').is_visible() and page.locator('#papRenfoExerciseSearch').is_enabled(),'recherche catalogue consultable')
        check(page.locator('#papRenfoDoseWarmup').is_visible() and page.locator('#papRenfoDoseWarmup').is_disabled(),'échauffement en place non éditable')
        check(page.locator('#papRenfoGlobalCalendar').is_hidden() and page.locator('#papRenfoAdvancedCalendar').is_hidden(),'aucun calendrier redondant dans Simple')
        common=page.locator('#papRenfoCommonReps').locator('xpath=preceding-sibling::button[contains(@class,"pv-progression-trigger")][1]')
        check(common.is_visible() and common.locator('.pv-progression-start').inner_text()=='10','dosage commun affiche son propre départ')
        fields=page.locator('[data-pap-dose-field="reps"]');check(fields.count()==2,'deux accès individuels historiques présents')
        triggers=page.locator('[data-pap-dose-field="reps"]').locator('xpath=preceding-sibling::button[contains(@class,"pv-progression-trigger")][1]')
        check(triggers.count()==2 and all(t.is_visible() for t in triggers.all()),'les deux accès individuels orange')
        triggers.first.click();slot=page.locator('#'+triggers.first.get_attribute('aria-controls'));target=slot.locator('.pv-progression-target-row input')
        if target.evaluate('e=>e.readOnly'):
            target.click();page.locator('#papRenfoSuggestionPortal [data-pap-manual]').click()
        target.fill('12');target.press('Enter')
        check(val('papProgressionPlan(papRenfoState()).seances[0].cibles.some(c=>c.reference.parametre==="exercice.reps"&&c.cible===12)'),'Entrée enregistre la cible')
        check(all('12' in t.inner_text() for t in triggers.all()),'même cible dans les deux accès')
        check(source()==before and docs()==d,'départ et états documentaires inchangés')
        # Retenue explicite via nouvelle commande, synthèses contextuelles, garde de brouillons.
        h=page.locator('#papRenfoProgressionHorizon');h.fill('6');click('#papRenfoProgressionSetHorizon')
        btn=page.locator('#papRenfoValidateSimple');status=page.locator('#papRenfoPlanStatusSimple')
        check(btn.is_visible() and btn.is_enabled(),'validation orange disponible')
        check(page.locator('#papRenfoProgressionReviewBody table').count()==0,'pas de récapitulatif des cibles systématique')
        check(page.locator('#papRenfoProgressionSummary').is_hidden(),'pas de synthèse progressive automatique')
        # Collective series remains free; reps already set and protected.
        c=page.locator('#papRenfoCommonSeries').locator('xpath=preceding-sibling::button[contains(@class,"pv-progression-trigger")][1]');c.click()
        slotc=page.locator('#'+c.get_attribute('aria-controls'));inp=slotc.locator('.pv-progression-target-row input')
        if inp.evaluate('e=>e.readOnly'):
            inp.click();page.locator('#papRenfoSuggestionPortal [data-pap-manual]').click()
        inp.fill('4');slotc.locator('.pv-progression-collectif input[type=checkbox]').check()
        check(btn.is_disabled(),'brouillon collectif bloque la retenue')
        click('#papRenfoApplyCommon')
        check(val('papProgressionPlan(papRenfoState()).seances[0].cibles.some(c=>c.reference.parametre==="exercice.series"&&c.cible===4)'),'commande commune applique les seules cibles sélectionnées')
        check(val('papProgressionPlan(papRenfoState()).seances[0].cibles.some(c=>c.reference.parametre==="exercice.reps"&&c.cible===12)') and source()==before and docs()==d,'cible individuelle et départ conservés')
        # Click Apply again with no draft = no mutation.
        snap=pure();click('#papRenfoApplyCommon');check(pure()==snap,'aucune application implicite de la dose initiale')
        check(btn.is_enabled(),'retenue disponible après application')
        btn.click();check(val('papRenfoProgressionLireRetenue(papRenfoState(),aId).objectifsValides'),'retenue explicite par commande orange')
        check(status.is_visible() and status.get_attribute('data-retained')=='true' and 'Plan progressif retenu' in status.inner_text(),'statut indépendant au bas du panneau')
        check(val('!papProgressionLireCalendrier(papRenfoState(),aId)') and source()==before and docs()==d,'aucun calendrier ou changement initial implicite')
        check(page.locator('#papRenfoProgressionSummary').is_hidden(),'synthèse à la demande après retenue')
        click('#papRenfoShowSummary');check(page.locator('#papRenfoProgressionSummary').is_visible() and page.locator('#papRenfoProgressionSummary').get_attribute('open') is not None and page.locator('#papRenfoSummary').is_hidden(),'Simple affiche d’abord la synthèse progressive')
        check('Objectifs retenus' in page.locator('#papRenfoProgressionSummary').inner_text(),'synthèse des retenues effectives')
        click('#papRenfoOtherSummary');check(page.locator('#papRenfoSummary').is_visible() and page.locator('#papRenfoProgressionSummary').is_visible(),'synthèse initiale en option, simultanée')
        click('#papRenfoShowSummary');check(page.locator('#papRenfoSummary').is_hidden() and page.locator('#papRenfoProgressionSummary').is_hidden(),'masquer les deux synthèses')
        click('#papRenfoDetailToggle');check(page.locator('#papRenfoSessionName').is_enabled(),'édition initiale rétablie')
        click('#papRenfoShowSummary');check(page.locator('#papRenfoSummary').is_visible() and page.locator('#papRenfoProgressionSummary').is_hidden(),'Détaillée affiche d’abord initiale')
        click('#papRenfoOtherSummary');check(page.locator('#papRenfoSummary').is_visible() and page.locator('#papRenfoProgressionSummary').is_visible(),'Détaillée progressive en option')
        check(val('sharedNodes.every((e,i)=>e===document.getElementById(sharedIds[i]))'),'mêmes noeuds au retour')
        check(source()==before and docs()==d,'consultation synthèses pure')
        click('#papRenfoProgressionToggle');check(page.locator('#papRenfoPlanStatusSimple').get_attribute('data-retained')=='true','statut retenu préservé entre modes')
        check(not errs,'aucune exception JS')
        page.close()
    browser.close();print(f'{n} contrôles OK',flush=True)
