"""P1b-4 : synthèse progressive distincte, Chromium isolé. Données fictives, sources préparées via API métier."""
from pathlib import Path
from bs4 import BeautifulSoup
from playwright.sync_api import sync_playwright
import os
ROOT=Path(__file__).resolve().parents[1]
CAPTURES=Path(os.environ.get('PAP_CAPTURE_DIR','/tmp'))
CAPTURES.mkdir(parents=True,exist_ok=True)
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
        body=page.locator('#papRenfoProgressionReviewBody');save=page.locator('#papRenfoValidateSimple');status=page.locator('#papRenfoPlanStatusSimple')
        def pure(): return val('JSON.stringify(papRenfoState())')
        def refresh():
            click('#papRenfoProgressionModeDetaille');click('#papRenfoProgressionModeRapide');click('#papRenfoShowSummary')
        def retained():return val('[aId,bId].map(id=>papRenfoProgressionLireRetenue(papRenfoState(),id).objectifsValides)')
        val("""(()=>{const r=papRenfoState(),a=r.seances[0];const v=x=>({source:'seance',valeur:String(x)});papRenfoModifierSeance(r,a.id,{nom:'A',frequence:v(2),duree:v(20)});const b=papRenfoCreerSeance(r);papRenfoModifierSeance(r,b.id,{nom:'B',frequence:v(1),duree:v(15)});papRenfoRetenirSeance(r,a.id);papRenfoRetenirSeance(r,b.id);window.aId=a.id;window.bId=b.id;window.qa={seanceId:a.id,parametre:'seance.frequence'};window.da={seanceId:a.id,parametre:'seance.duree'};window.db={seanceId:b.id,parametre:'seance.duree'};papProgressionHorizon(r,{valeur:6,unite:'semaines'});papProgressionModifierCibles(r,[[qa,3],[da,30],[db,25]].map(([reference,cible])=>({reference,choix:{methode:'cible',cible}})));})()""")
        synth=page.locator('#papRenfoProgressionSummary');head=synth.locator('summary');total=synth.locator('.pv-progression-summary-total')
        def opened():return synth.evaluate('e=>e.open')
        def line(i):
            first=total.locator('p').first.inner_text()
            return first if i==1 and 'travail et retenue' in first else total.locator('p').nth(i).inner_text()
        def section(i):return synth.locator('.pv-progression-summary-session').nth(i)
        def local():return page.locator('#papRenfoAdvancedCalendar')
        def retain_calendar():
            local().get_by_role('button',name='Examiner le calendrier',exact=True).click(timeout=4000)
            b=local().get_by_role('button',name='Retenir ce calendrier',exact=True);assert b.is_enabled();b.click(timeout=4000)
        before=pure();initial=val('JSON.stringify(papRenfoState().seances)');docs=val('[dirty,report,orientation]')
        check(synth.is_hidden(),'synthèse absente hors Progressif')
        click('#papRenfoProgressionToggle');check(synth.is_hidden() and pure()==before,'aucune synthèse retenue avant action')
        # Couverture supplémentaire P1b-3 : brouillon de cible simple réel.
        trigger=page.locator('#papRenfoFrequency').locator('xpath=preceding-sibling::button[contains(@class,"pv-progression-trigger")][1]');trigger.click()
        slot=page.locator('#'+trigger.get_attribute('aria-controls'));target=slot.locator('.pv-progression-target-row input')
        if target.evaluate('e=>e.readOnly'):
            target.click();page.locator('#papRenfoSuggestionPortal [data-pap-manual]').click()
        target.fill('4');check(save.is_disabled() and pure()==before,'brouillon simple bloque retenue sans mutation')
        slot.locator('[data-pap-progression-action="cancel"]').click();check(save.is_enabled() and pure()==before,'annulation brouillon simple')
        save.click();check(synth.is_hidden() and retained()==[True,True],'pas d’ouverture automatique après retenue explicite');click('#papRenfoShowSummary');check(synth.is_visible() and opened(),'synthèse à la demande')
        check('Calendrier non calculé' in section(0).inner_text() and 'Objectifs retenus (2/2)' in section(0).inner_text(),'objectifs seuls, sans calendrier inventé')
        check('55 min/sem.' in line(0) and '115 min/sem.' in line(0) and '115 min/sem.' in line(1) and total.locator('p').count()==1,'bilan travail et objectifs retenus exact')
        check(val('JSON.stringify(papRenfoState().seances)')==initial and val('[dirty,report,orientation]')==docs and val('[aId,bId].every(id=>!papProgressionLireCalendrier(papRenfoState(),id))'),'initiale/documents intacts, aucun calendrier implicite')
        if width in [1180,320]:synth.screenshot(path=str(CAPTURES/f'Guide_PAP_P1b_4_synthese_{width}.png'))
        before=pure();click('#papRenfoShowSummary');check(synth.is_hidden(),'repli volontaire');click('#papRenfoProgressionModeDetaille');click('#papRenfoProgressionModeRapide');check(synth.is_hidden() and pure()==before,'repli conservé entre modes, lecture pure');click('#papRenfoShowSummary')
        click('#papRenfoProgressionModeNormal');check(synth.is_hidden(),'masquée en initiale');click('#papRenfoDetailToggle');check(page.locator('#papRenfoDetailPanel').evaluate('e=>e.open'),'initiale détaillée accessible');click('#papRenfoShowSummary');check(page.locator('#papRenfoSummary').is_visible(),'synthèse initiale accessible');click('#papRenfoProgressionToggle');check(pure()==before and synth.is_hidden(),'retour progressif pur, synthèse à la demande');click('#papRenfoShowSummary')
        val('papRenfoProgressionGenererCalendrier(papRenfoState(),aId);papProgressionModifierRetouche(papRenfoState(),aId,qa,6,2)');refresh()
        check('Calendrier de travail calculé, non retenu' in section(0).inner_text(),'calendrier de travail non confondu avec retenue')
        check('85 min/sem.' in line(0) and '115 min/sem.' in line(1) and 'travail et retenue' not in line(0),'retouche finale : travail 85 distinct des objectifs retenus 115')
        # Clic de retenue locale réel, volet synthèse préalablement replié.
        head.click();click('#papRenfoProgressionModeDetaille');local().locator('summary').click();local().get_by_role('button',name='Examiner le calendrier',exact=True).wait_for(timeout=4000)
        before=pure();retain_calendar();check(opened() and val('papRenfoProgressionLireRetenue(papRenfoState(),aId).calendrierValide'),'retenue locale rouvre synthèse')
        check('Calendrier retenu' in section(0).inner_text() and '85 min/sem.' in line(1),'bilan retenu utilise le calendrier effectif, pas cible théorique')
        check('S6 retenue : 2' in section(0).inner_text() and '(retouche)' in section(0).inner_text(),'valeur finale retouchée distincte de la cible')
        if width in [1180,320]:synth.screenshot(path=str(CAPTURES/f'Guide_PAP_P1b_4_calendrier_{width}.png'))
        val('papProgressionModifierRetouche(papRenfoState(),aId,qa,6,1)');refresh()
        check('à réexaminer' in head.inner_text() and 'Objectifs retenus (2/2)' in section(0).inner_text() and 'Calendrier de travail calculé, non retenu' in section(0).inner_text(),'retouche révoque calendrier seul')
        check('55 min/sem.' in line(0) and 'non déterminé' in line(1),'travail lisible, aucun faux total retenu caduc')
        val("papRenfoModifierSeance(papRenfoState(),aId,{frequence:{source:'seance',valeur:'4'}})");refresh()
        check('Calendrier à réexaminer' in section(0).inner_text() and 'Objectifs à réexaminer' in section(0).inner_text(),'changement source rend objectifs et calendrier caducs')
        check('non déterminé' in line(0) and '25 min/sem.' in line(1) and 'non prescriptible' in section(0).inner_text(),'pas de total de travail caduc, bilan retenu limité à B')
        # Calendrier partiel (une cible sur deux) : aucun total complet inventé.
        val("papRenfoProgressionGenererCalendrier(papRenfoState(),aId,[qa],'remplacer');papRenfoProgressionRetenirCalendrier(papRenfoState(),aId)");refresh()
        check('Calendrier retenu (partiel)' in section(0).inner_text() and 'Objectifs retenus (1/2)' in section(0).inner_text(),'retenue partielle explicite')
        check('non déterminé' in line(0) and '25 min/sem.' in line(1),'retenue partielle sans faux total complet, B seule initialement prescriptible')
        val('papRenfoRetenirSeance(papRenfoState(),aId)');refresh()
        check(val('papRenfoProgressionLireRetenue(papRenfoState(),aId).initialePrescriptible') and 'non déterminé' in line(1),'calendrier partiel même sur séance initiale prescriptible : aucun total complet')
        val('papRenfoRetirerSeance(papRenfoState(),bId)');refresh();check(synth.locator('.pv-progression-summary-session').count()==1,'séance retirée exclue')
        # Durée en mois : objectifs seuls, pas de conversion ni calendrier transitoire.
        val("papProgressionEffacer(papRenfoState());papProgressionHorizon(papRenfoState(),{valeur:3,unite:'mois'});papProgressionModifierCibles(papRenfoState(),[{reference:da,choix:{methode:'cible',cible:30}}])");refresh();save.click();click('#papRenfoShowSummary');click('#papRenfoShowSummary')
        check('3 mois' in synth.inner_text() and '120 min/sem.' in line(1) and val('!papProgressionLireCalendrier(papRenfoState(),aId)'),'objectif en mois sans conversion ni calendrier')
        # Variante programmée : nom du catalogue, occurrence stable, calendrier réellement retenu.
        val("""(()=>{const r=papRenfoState();papProgressionEffacer(r);papRenfoModifierSeance(r,aId,{exercices:[{id:'RM-18',dosage:{mode:'dyn',series:'2',reps:'8',repDuration:'3',rest:'30'}}]});const ref={seanceId:aId,occurrenceId:r.seances[0].exercices[0].occurrenceId,parametre:'exercice.variante'};papProgressionHorizon(r,{valeur:6,unite:'semaines'});papProgressionModifierCibles(r,[{reference:ref,choix:{methode:'cible',cible:'RM-19',semaineChangement:4}}]);papRenfoProgressionGenererCalendrier(r,aId);papRenfoProgressionRetenirCalendrier(r,aId);})()""");refresh()
        check('Pompes genoux au sol' in section(0).inner_text() and 'Pompes classiques' in section(0).inner_text() and 'changement S4' in section(0).inner_text(),'variante programmée nommée, échéance réelle')
        check(val("papRenfoState().seances[0].exercices[0].id==='RM-18'"),'variante initiale non modifiée')
        before=pure();click('#papRenfoProgressionModeDetaille');click('#papRenfoProgressionModeRapide');check(pure()==before,'rendu pur')
        check(val('document.documentElement.scrollWidth<=window.innerWidth+2'),'aucun débordement')
        page.on('dialog',lambda d:d.accept());click('#papRenfoResetTop');check(synth.is_hidden() and not opened() and val('papProgressionPlan(papRenfoState())===null'),'reset sans synthèse résiduelle')
        check(not errs,'aucune exception ou erreur console')
        page.close()
    browser.close()
print(f'{n} contrôles réussis')
