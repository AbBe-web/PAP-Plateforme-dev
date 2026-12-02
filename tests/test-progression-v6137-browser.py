"""Contrôles ciblés v6.137, Chromium isolé + CSS global réel, données fictives."""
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
        val("""(()=>{const r=papRenfoState(),s=r.seances[0],v=x=>({source:'seance',valeur:String(x)});papRenfoModifierSeance(r,s.id,{nom:'Séance 1',frequence:v(''),duree:v(10),organisation:{format:'circuit_enchaine',rounds:'2',series:'2'},dosageCommun:{},exercices:[{id:'RM-01',dosage:{mode:'dyn',reps:'4',repDuration:'3'}},{id:'RM-32',dosage:{mode:'iso_repete',reps:'4',hold:''}}]});papProgressionHorizon(r,{valeur:6,unite:'semaines'});})()""")
        click('#papRenfoDetailToggle');click('#papRenfoSessionTabs [data-pap-session-id]')
        grid=L('.pv-dose-grid-common')
        geometry=lambda: grid.evaluate("""g=>{const b=g.getBoundingClientRect(),children=[...g.children].filter(e=>e.getClientRects().length).map(e=>e.getBoundingClientRect());return {width:b.width,count:children.length,unused:b.right-Math.max(...children.map(r=>r.right)),rows:new Set(children.map(r=>r.top)).size};}""")
        g=geometry();check(g['count']==4,'quatre paramètres pertinents, durée/série masquée')
        check(g['unused']<2,'largeur utilisée par les champs visibles')
        if g['width']>=560:check(g['rows']==1,'quatre champs sur une ligne large')
        click('#papRenfoProgressionToggle')
        ed=target('#papRenfoFrequency','4');ed.locator('[data-pap-progression-action="save"]').click(timeout=5000)
        ed=target('#papRenfoCommonHold','20',True);ed.locator('[data-pap-progression-action="save"]').click(timeout=5000)
        body=L('#papRenfoProgressionReviewBody')
        check(L('#papRenfoValidateSimple').is_disabled(),'retenue bloquée tant que la source de durée manque')
        check('Séance 1 : Départ non renseigné.' not in body.inner_text(),'doublon générique de départ supprimé')
        check(body.get_by_text('À compléter pour retenir le plan : source de durée.',exact=False).count()==1,'source de durée clairement identifiée')
        snap=val('JSON.stringify(papRenfoState())')
        body.locator('p').filter(has_text='source de durée').locator('.has-missing-jump').click(timeout=5000)
        check(L('#papRenfoDurationMode').evaluate('e=>e===document.activeElement'),'raccourci source de durée, focus correct')
        check(val('JSON.stringify(papRenfoState())')==snap,'navigation source pure')
        L('#papRenfoDurationMode').select_option('calculee')
        check(not L('#papRenfoObjectifsSeuls').is_disabled(),'départ absent ne bloque pas les objectifs seuls')
        snap=val('JSON.stringify(papRenfoState())')
        body.locator('p').filter(has_text='Séances par semaine').locator('.has-missing-jump').click(timeout=5000)
        check(not L('#papStrengthV19').evaluate('e=>e.classList.contains("pv-progression-active")'),'raccourci départ ouvre Détaillée')
        check(L('#papRenfoFrequency').evaluate('e=>e===document.activeElement'),'focus sur fréquence initiale')
        check(val('JSON.stringify(papRenfoState())')==snap,'navigation départ pure')
        fill('#papRenfoFrequency','2')
        click('#papRenfoProgressionToggle')
        snap=val('JSON.stringify(papRenfoState())')
        body.locator('p').filter(has_text='Tenue').locator('.has-missing-jump').click(timeout=5000)
        check(L('#papRenfoCommonHold').is_visible(),'raccourci tenue ouvre dosage commun')
        check(val('document.activeElement.id')=='papRenfoCommonHold','focus sur tenue commune')
        check(val('JSON.stringify(papRenfoState())')==snap,'navigation commune pure')
        # Vérifier la réapparition et la répartition à cinq champs après passage en durée.
        val("""(()=>{const r=papRenfoState(),s=r.seances[0];papRenfoModifierSeance(r,s.id,{exercices:[...s.exercices,{id:'RM-04',dosage:{mode:'dyn_duree',timedDuration:'45'}}]});})()""")
        click('#papRenfoProgressionToggle');click('#papRenfoDetailToggle');click('#papRenfoSessionTabs [data-pap-session-id]')
        g=geometry();check(g['count']==5,'cinq paramètres lorsque durée/série pertinente')
        check(g['unused']<2,'largeur utilisée avec cinq champs')
        # Une alerte d'une autre séance doit ouvrir son onglet, pas la séance active.
        val("""(()=>{const r=papRenfoState(),s=papRenfoCreerSeance(r);papRenfoModifierSeance(r,s.id,{nom:'Autre séance',duree:{source:'seance',valeur:'10'}});papProgressionModifierCibles(r,[{reference:{seanceId:s.id,parametre:'seance.frequence'},choix:{methode:'cible',cible:3}}]);})()""")
        click('#papRenfoSessionTabs [data-pap-session-id].pv-current');click('#papRenfoProgressionToggle')
        snap=val('JSON.stringify(papRenfoState())')
        body.locator('p').filter(has_text='Autre séance — À compléter pour retenir le plan : source de durée').locator('.has-missing-jump').click(timeout=5000)
        check(L('#papRenfoSessionTabs .pv-current').inner_text()=='Autre séance','raccourci sélectionne la bonne séance')
        check(L('#papRenfoDurationMode').evaluate('e=>e===document.activeElement'),'focus source de durée autre séance')
        check(val('JSON.stringify(papRenfoState())')==snap,'navigation multisession pure')
        body.locator('p').filter(has_text='Autre séance — Séances par semaine').locator('.has-missing-jump').click(timeout=5000)
        check(L('#papRenfoSessionTabs .pv-current').inner_text()=='Autre séance' and L('#papRenfoFrequency').evaluate('e=>e===document.activeElement'),'départ de la bonne séance')
        check(val('JSON.stringify(papRenfoState())')==snap,'départ multisession sans mutation')
        val('papProgressionEffacerHorizon(papRenfoState())');click('#papRenfoProgressionToggle')
        snap=val('JSON.stringify(papRenfoState())')
        body.locator('p').filter(has_text='durée du plan (puis OK)').locator('.has-missing-jump').click(timeout=5000)
        check(L('#papRenfoProgressionHorizon').evaluate('e=>e===document.activeElement'),'focus durée du plan')
        check(val('JSON.stringify(papRenfoState())')==snap,'navigation horizon pure')
        check(not errs,'aucune exception JS')
        page.close()
    browser.close();print(f'{n} contrôles OK')
