"""V3b : test Chromium isolé, HTML et init réels Renforcement, styles internes,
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
        val("""(()=>{const r=papRenfoState(),s=r.seances[0];papRenfoModifierSeance(r,s.id,{organisation:{format:'classique'},exercices:[{id:'RM-18',dosage:{mode:'dyn',series:'2',reps:'8',repDuration:'3',rest:'60',restReps:'0'}}]});papRenfoModifierAutorisationVariante(r,s.id,s.exercices[0].occurrenceId,'RM-18',{idCible:'RM-19',conditions:'Conditions du médecin',dosage:'Dosage choisi'});papRenfoRetenirSeance(r,s.id);})()""")
        if page.locator('#papRenfoDetailToggle').get_attribute('aria-expanded')=='false':click('#papRenfoDetailToggle')
        mode('Detaille');fill('#papRenfoProgressionHorizon','6');click('#papRenfoProgressionSetHorizon')
        panel=page.locator('#papRenfoProgressionAdvanced');table=panel.locator('.pv-advanced-table')
        source=val('JSON.stringify(papRenfoState().seances)');before=val('JSON.stringify(papRenfoState())');dirty0=val('[dirty,report]')
        table.get_by_role('button',name='Options de Pompes genoux au sol',exact=True).click()
        row=table.locator('[data-advanced-ref="exercice.variante"]');check(row.is_visible() and 'Pompes genoux au sol' in row.inner_text(),'variante disponible en Options, départ lisible')
        row.get_by_role('button',name='Définir',exact=True).click();editor=table.locator('[data-advanced-editor]');target=editor.locator('[data-advanced-field="cible"]');week=editor.locator('[data-advanced-field="changement"]')
        check(target.locator('option').all_text_contents()==['—','Pompes contre un mur','Pompes genoux au sol','Pompes classiques'],'choix contextuels et noms catalogue')
        target.select_option('RM-19');fill('[data-advanced-editor] [data-advanced-field="changement"]','4');check(val('JSON.stringify(papRenfoState())')==before,'brouillon pur')
        click('#papRenfoProgressionModeRapide');click('#papRenfoProgressionExamine');check(page.locator('#papRenfoProgressionValidate').is_disabled(),'brouillon protège validation Rapide')
        mode('Detaille');check(target.input_value()=='RM-19' and week.input_value()=='4','brouillon conservé intermode')
        editor.get_by_role('button',name='OK',exact=True).click();check('Pompes classiques' in row.inner_text() and 'S4' in row.inner_text(),'cible programmée saisie par UI')
        inp=table.locator('[data-advanced-ref="exercice.reps"] input');fill('[data-advanced-ref="exercice.reps"] input','9');panel.get_by_role('button',name='Appliquer les cibles saisies',exact=True).click()
        # Maintien explicite des séries, pour afficher aussi ce dosage dans le tableau.
        table.locator('[data-advanced-ref="exercice.series"] .pv-table-method').click();editor.get_by_role('button',name='OK',exact=True).click()
        calendar=page.locator('#papRenfoAdvancedCalendar');body=calendar.locator('#papRenfoCalendarBody');status=calendar.locator('#papRenfoCalendarStatus');review=calendar.locator('#papRenfoCalendarReview');ed=calendar.locator('#papRenfoCalendarEdit')
        def b(name):calendar.get_by_role('button',name=name,exact=True).click(timeout=4000)
        def cal():return val('papProgressionLireCalendrier(papRenfoState(),papRenfoState().seances[0].id)')
        calendar.locator('summary').click();calendar.locator('[data-calendar-choice]').first.wait_for();check(calendar.locator('[data-calendar-choice]:checked').count()==0,'choix explicite sans présélection')
        b('Sélectionner toutes les cibles calculables');b('Calculer le calendrier');check(cal() is not None and len(cal()['lignes'])==3,'calendrier avec trois paramètres sélectionnés')
        def cell(w,param):return body.locator(f'[data-calendar-week="{w}"] [data-calendar-edit="{param}"]')
        for w,v in [(2,'10'),(3,'12'),(4,'5'),(5,'7')]:
            cell(w,'exercice.reps').click();fill('#papRenfoCalendarEditValue',v);b('OK')
        check([cell(w,'exercice.reps').inner_text().strip(' *') for w in range(2,7)]==['10','12','5','7','9'],'retouches numériques réelles S2 à S5')
        check([cell(w,'exercice.variante').inner_text() for w in range(2,7)]==['Pompes genoux au sol']*2+['Pompes classiques']*3,'libellés variante effective S2 à S6')
        check(body.locator('[data-calendar-week="1"] td[data-label="Variante effective"]').inner_text()=='Pompes genoux au sol' and cell(1,'exercice.variante').count()==0,'S1 immuable')
        check(val('JSON.stringify(papRenfoState().seances)')==source and val('[dirty,report]')==dirty0,'source et documents inchangés')
        projections=val("""(()=>{const r=papRenfoState(),s=r.seances[0];return [2,3,4,5,6].map(w=>papRenfoProgressionProjeterSemaine(r,s.id,w).variantesProjetees[0]);})()""")
        check(len({x['occurrenceId'] for x in projections})==1 and 'varianteAutorisee' in projections[1] and 'varianteAutorisee' not in projections[2],'même occurrence, autorisation non transférée')
        if width in [1180,320]:body.screenshot(path=f'/tmp/papv3b-calendar-{width}.png')
        cell(4,'exercice.variante').click();ed.locator('select').select_option('RM-17');b('OK');check(cell(4,'exercice.variante').inner_text()=='Pompes contre un mur *' and cell(5,'exercice.variante').inner_text()=='Pompes classiques','retouche variante locale')
        cell(4,'exercice.variante').click();b('Restaurer le calcul');check(cell(4,'exercice.variante').inner_text()=='Pompes classiques','restauration explicite')
        before=val('JSON.stringify(papRenfoState())');b('Examiner le calendrier');check('Pompes genoux au sol → Pompes classiques' in review.inner_text() and 'S4' in review.inner_text() and 'vérifier dosage' in review.inner_text(),'examen transition et rappel médical')
        check(val('JSON.stringify(papRenfoState())')==before,'examen sans mutation')
        if width in [1180,320]:review.screenshot(path=f'/tmp/papv3b-review-{width}.png')
        b('Retenir ce calendrier');check(val('papRenfoProgressionLireRetenue(papRenfoState(),papRenfoState().seances[0].id).calendrierValide') and val('JSON.stringify(papRenfoState().seances)')==source,'retenue explicite sans mutation source')
        # Projection partielle et objectif sans semaine explicite : même modèle.
        b('Tout désélectionner');calendar.locator('[data-calendar-choice="exercice.reps"]').check();b('Calculer le calendrier');b('Recalculer en conservant les retouches')
        check(len(cal()['lignes'])==1 and 'Variante effective' not in body.inner_text(),'projection partielle : pas de variante implicite')
        row.locator('button').click();fill('[data-advanced-editor] [data-advanced-field="changement"]','');editor.get_by_role('button',name='OK',exact=True).click()
        check('Pompes classiques' in row.inner_text() and 'S4' not in row.inner_text(),'objectif sans semaine conservé')
        click('#papRenfoProgressionExamine');check(page.locator('#papRenfoProgressionValidate').is_enabled() and 'Pompes classiques' in page.locator('#papRenfoProgressionReviewBody').inner_text(),'objectif seul sans calendrier examinable')
        click('#papRenfoProgressionValidate');check(val('papRenfoProgressionLireRetenue(papRenfoState(),papRenfoState().seances[0].id).objectifsValides'),'objectif seul retenu volontairement')
        b('Tout désélectionner');calendar.locator('[data-calendar-choice="exercice.variante"]').check();before=val('JSON.stringify(papRenfoState())');b('Calculer le calendrier');b('Recalculer en conservant les retouches');check('Préciser la semaine de changement' in status.inner_text() and val('JSON.stringify(papRenfoState())')==before,'génération sans semaine refusée, calendrier de travail conservé')
        # Une cible déjà enregistrée devenue indisponible doit rester lisible et corrigible.
        val("""(()=>{const r=papRenfoState(),s=r.seances[0];papRenfoModifierSeance(r,s.id,{exercices:[...s.exercices,{id:'RM-19',dosage:{mode:'dyn'}}]});})()""")
        click('#papRenfoProgressionModeRapide');mode('Detaille');row.locator('button').click();check(target.input_value()=='RM-19' and target.locator('option[value="RM-19"]').evaluate('(e)=>e.disabled'),'ancienne cible indisponible visible, non reproposée')
        before=val('JSON.stringify(papRenfoState())');editor.get_by_role('button',name='OK',exact=True).click();check('Objectif non enregistré' in editor.inner_text() and val('JSON.stringify(papRenfoState())')==before,'refus cible caduque sans écrasement')
        target.select_option('RM-17');editor.get_by_role('button',name='OK',exact=True).click();check('Pompes contre un mur' in row.inner_text(),'correction volontaire cible caduque')
        check(not errs,'aucune exception JS');page.close()
    browser.close();print(f'{n} contrôles OK',flush=True)
