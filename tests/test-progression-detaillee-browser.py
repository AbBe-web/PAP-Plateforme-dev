"""7.5c-2a : test Chromium isolé, HTML et init réels Renforcement, styles internes,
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
            else:fill('#'+el.get_attribute('id'),v)
        def action(trigger,which):slot(trigger).locator('[data-pap-progression-action="'+which+'"]').click(timeout=3000)
        def open_field(trigger):trigger.click(timeout=3000)
        def plan():return val('papProgressionPlan(papRenfoState())')
        fill('#papRenfoFrequency','2');page.locator('#papRenfoFrequency').blur()
        fill('#papRenfoDuration','20');page.locator('#papRenfoDuration').blur()
        page.locator('#papRenfoEffort').select_option('Légère')
        click('#papRenfoDetailToggle')
        for id in ['RM-01','RM-04','RM-32']:page.locator(f'[data-pap-exercise-id="{id}"]').check(timeout=3000)
        if page.locator('#papRenfoToggleSelected').get_attribute('aria-expanded')=='false':click('#papRenfoToggleSelected')
        for idx,dosekey,amount in [(0,'reps','10'),(1,'reps','8'),(2,'hold','20')]:
            row=page.locator(f'[data-pap-exercise-row="{idx}"]');row.locator('[data-pap-dose-toggle]').click()
            for k,v in [('series','2'),(dosekey,amount)]:
                sel=f'[data-pap-exercise-row="{idx}"] .pv-dose-editor [data-pap-dose-field="{k}"]';fill(sel,v);page.locator(sel).blur()
        mode('Rapide');fill('#papRenfoProgressionHorizon','12');click('#papRenfoProgressionSetHorizon')
        open_field(field('#papRenfoFrequency'));edit(field('#papRenfoFrequency'),'3');action(field('#papRenfoFrequency'),'save')
        open_field(field('#papRenfoDuration'));edit(field('#papRenfoDuration'),'30');action(field('#papRenfoDuration'),'save')
        mode('Detaille')
        val("""(()=>{const r=papRenfoState(),s=r.seances[0],ref=(parametre,i)=>({seanceId:s.id,parametre,...(i===undefined?{}:{occurrenceId:s.exercices[i].occurrenceId})});papProgressionModifierCibles(r,[{reference:ref('exercice.series',0),choix:{methode:'cible',cible:3}},{reference:ref('exercice.reps',0),choix:{methode:'increment',increment:2,palier:2}},{reference:ref('exercice.reps',1),choix:{methode:'cible',cible:12}},{reference:ref('exercice.hold',2),choix:{methode:'cible',cible:30}}]);})()""")
        click('#papRenfoProgressionModeRapide');mode('Detaille')
        section=page.locator('#papRenfoProgressionAdvanced');check(section.is_visible(),'détaillé ouvert')
        page.locator('#papRenfoAdvancedTargets').screenshot(path=f'/tmp/pap-compact-{os.environ.get("VARIANT","old")}-{width}.png')
        print('HEIGHT',width,section.bounding_box()['height'],flush=True)
        if width==1180:
            boxes=[x.bounding_box() for x in section.locator('[data-advanced-ref="exercice.series"] .pv-table-input').all()]
            check(len(boxes)==3 and max(x['x'] for x in boxes)-min(x['x'] for x in boxes)<1 and max(x['width'] for x in boxes)-min(x['width'] for x in boxes)<1,'colonnes séries alignées')
            check(section.locator('.pv-advanced-table thead th').count()==8,'en-têtes communs, six paramètres et options')
            check(section.locator('.pv-table-exercise').count()==3,'une ligne par exercice')
        check(section.evaluate('e=>e.scrollWidth <= e.clientWidth+1'),'pas de débordement du panneau')
        check(page.locator('[data-advanced-ref="exercice.reps"] .pv-advanced-target').first.inner_text().startswith('Incrément +2'),'incrément visible')
        # Saisie directe sans créer de cible sur le simple préremplissage.
        direct=section.locator('[data-advanced-ref="exercice.series"] .pv-table-input').nth(1)
        check(direct.input_value()=='2' and not val('papRenfoState().progression.seances[0].cibles.some(c=>c.reference.parametre==="exercice.series"&&c.reference.occurrenceId===papRenfoState().seances[0].exercices[1].occurrenceId)'),'préremplissage sans cible implicite')
        def dfill(el,v):
            if el.evaluate('(e)=>e.readOnly'):
                el.click();page.locator('#papRenfoSuggestionPortal [data-pap-manual]').click()
            el.fill(v)
        initial_state=val('JSON.stringify(papRenfoState())')
        direct.click();check(page.locator('#papRenfoSuggestionPortal').is_visible(),'menu cible directe')
        page.locator('#papRenfoSuggestionPortal button:text-is("4")').click()
        check(direct.input_value()=='4','choix direct par menu')
        d2=section.locator('[data-advanced-ref="exercice.hold"] .pv-table-input');dfill(d2,'0')
        check(val('JSON.stringify(papRenfoState())')==initial_state and direct.evaluate('e=>e.classList.contains("pv-table-draft")'),'saisie directe reste un brouillon identifié')
        apply=section.locator('[data-advanced-apply-direct]')
        snapshot=val('JSON.stringify(papRenfoState())');apply.click()
        check(val('JSON.stringify(papRenfoState())')==snapshot and 'Aucune cible' in section.locator('[data-advanced-direct-error]').inner_text(),'lot invalide atomique')
        dfill(d2,'35');apply.click()
        check(val('(()=>{const r=papRenfoState();return r.progression.seances[0].cibles.some(c=>c.reference.parametre==="exercice.series"&&c.reference.occurrenceId===r.seances[0].exercices[1].occurrenceId&&c.cible===4)&&r.progression.seances[0].cibles.some(c=>c.reference.parametre==="exercice.hold"&&c.cible===35)})()'),'deux cibles directes enregistrées')
        check(val('papRenfoState().seances[0].exercices[1].dosage.series')in (2,'2'),'source exercice inchangée')
        # Supprimer la cible créée pour reprendre le scénario historique d’incrément seul.
        section.locator('[data-advanced-ref="exercice.series"] .pv-advanced-target').nth(1).click();section.locator('.pv-advanced-editor').get_by_role('button',name='Effacer',exact=True).click()
        # Réduire les colonnes et les retrouver sans effacer de cibles.
        section.get_by_role('button',name='Réduire durée et repos').click()
        check(section.locator('.pv-advanced-table thead th').count()==5,'colonnes secondaires repliées')
        print('HEIGHT_COMPACT',width,section.bounding_box()['height'],flush=True)
        section.locator('#papRenfoAdvancedTargets').screenshot(path=f'/tmp/pap-table-repli-{width}.png')
        section.get_by_role('button',name='Afficher durée et repos').click()
        check(section.locator('.pv-advanced-table thead th').count()==8,'colonnes secondaires restaurées')
        # La cible avancée ne doit pas être remplaçable par une saisie directe.
        check(section.locator('[data-advanced-ref="exercice.reps"]').first.locator('.pv-table-input').count()==0,'incrément protégé de la saisie directe')
        rest=section.locator('[data-advanced-ref="exercice.restReps"] .pv-table-input').first
        rest.click();check(page.locator('#papRenfoSuggestionPortal button:text-is("0")').is_visible(),'zéro explicite proposé pour repos')
        page.locator('#papRenfoSuggestionPortal button:text-is("0")').click()
        click('#papRenfoProgressionModeRapide');click('#papRenfoProgressionExamine');check(page.locator('#papRenfoProgressionValidate').is_disabled(),'brouillon direct bloque validation depuis rapide')
        mode('Detaille');rest=section.locator('[data-advanced-ref="exercice.restReps"] .pv-table-input').first
        check(rest.input_value()=='0','brouillon direct conservé entre modes')
        section.locator('[data-advanced-apply-direct]').click()
        check(val('papRenfoState().progression.seances[0].cibles.some(c=>c.reference.parametre==="exercice.restReps"&&c.cible===0)'),'zéro enregistré explicitement')
        section.get_by_role('button',name='Réduire durée et repos').click()
        check(section.locator('.pv-advanced-table thead th').count()==6 and section.locator('[data-advanced-ref="exercice.restReps"] .pv-table-input').first.is_visible(),'cible supplémentaire reste visible malgré repli')
        section.get_by_role('button',name='Afficher durée et repos').click()
        section.locator('[data-advanced-ref="exercice.restReps"] .pv-advanced-target').first.click();section.locator('.pv-advanced-editor').get_by_role('button',name='Effacer',exact=True).click()
        page.locator('#papRenfoProgressionCloseReview').is_visible() and click('#papRenfoProgressionCloseReview')
        freq=page.locator('[data-advanced-ref="seance.frequence"] button');freq.click()
        editbox=section.locator('.pv-advanced-editor');check(editbox.is_visible(),'éditeur visible')
        targetfield=editbox.locator('[data-advanced-field="cible"]');targetfield.click()
        check(page.locator('#papRenfoSuggestionPortal').is_visible(),'menu numérique')
        page.locator('#papRenfoSuggestionPortal button:text-is("4")').click();check(targetfield.input_value()=='4','choix menu')
        editbox.get_by_role('button',name='OK',exact=True).click()
        check(val('papRenfoState().progression.seances[0].cibles.find(c=>c.reference.parametre==="seance.frequence").cible')==4,'cible partagée enregistrée')
        check(val('papRenfoState().seances[0].frequence.valeur')=='2','départ non modifié')
        section.locator('.pv-advanced-extra summary').first.click();check(section.locator('.pv-advanced-extra').first.evaluate('e=>e.open'),'options accessibles')
        section.screenshot(path=f'/tmp/pap-compact-open-{width}.png')
        # Les vrais éditeurs (pas d'injection des choix testés ci-dessous).
        def adv(param,idx=0):return section.locator(f'[data-advanced-ref="{param}"] .pv-advanced-target').nth(idx)
        def ainput(k,v):
            el=section.locator(f'.pv-advanced-editor [data-advanced-field="{k}"]')
            if el.evaluate('(e)=>e.readOnly'):
                el.click();page.locator('#papRenfoSuggestionPortal [data-pap-manual]').click()
            el.fill(v)
        def abtn(name):section.locator('.pv-advanced-editor').get_by_role('button',name=name,exact=True).click()
        # Un incrément choisi sans objectif ne doit pas retenir le départ prérempli comme cible.
        adv('exercice.series',1).click();section.locator('[data-advanced-field="methode"]').select_option('increment')
        check(section.locator('[data-advanced-field="cible"]').input_value()=='','pas de cible implicite en mode incrément')
        ainput('increment','1');ainput('palier','2');abtn('OK')
        check(val('(()=>{const r=papRenfoState(),c=r.progression.seances[0].cibles.find(c=>c.reference.parametre==="exercice.series"&&c.reference.occurrenceId===r.seances[0].exercices[1].occurrenceId);return c.methode==="increment"&&!Object.hasOwn(c,"cible")})()'),'incrément seul enregistré sans cible')
        adv('exercice.series',1).click();abtn('Effacer')
        # Note séparée : conserver brouillon et ne pas l'écrire sur changement de mode.
        if not section.locator('#papRenfoAdvancedNotesWrap').evaluate('e=>e.open'):section.locator('#papRenfoAdvancedNotesWrap summary').click()
        section.locator('#papRenfoAdvancedNotes').fill('Réexaminer la tolérance.')
        check('Réexaminer' not in val('papProgressionConsignes(papRenfoState(),papRenfoState().seances[0].id)'),'note brouillon non écrite')
        adv('seance.duree').click();ainput('cible','35')
        click('#papRenfoProgressionModeRapide')
        check('30' in field('#papRenfoDuration').inner_text(),'cible non enregistrée non propagée')
        mode('Detaille');check(section.locator('#papRenfoAdvancedNotes').input_value()=='Réexaminer la tolérance.','note brouillon préservée entre modes')
        if not section.locator('.pv-advanced-editor').is_visible():adv('seance.duree').click()
        check(section.locator('[data-advanced-field="cible"]').input_value()=='35','brouillon cible préservé entre modes')
        abtn('OK');section.locator('#papRenfoAdvancedSaveNotes').click()
        check(val('papProgressionConsignes(papRenfoState(),papRenfoState().seances[0].id)')=='Réexaminer la tolérance.','note canonique enregistrée')
        click('#papRenfoProgressionModeRapide');check('35' in field('#papRenfoDuration').inner_text(),'cible avancée visible dans rapide')
        mode('Detaille')
        adv('exercice.reps').click()
        check(section.locator('[data-advanced-field="increment"]').input_value()=='2','incrément relu dans éditeur')
        ainput('increment','-1');ainput('palier','3');ainput('cible','6');section.locator('[data-advanced-field="limite"]').check()
        editor=section.locator('.pv-advanced-editor');editor.locator('details summary').click();ainput('debut','3');ainput('fin','9');abtn('OK')
        check(val('(()=>{const c=papRenfoState().progression.seances[0].cibles.find(c=>c.reference.parametre==="exercice.reps");return c.increment===-1&&c.palier===3&&c.cible===6&&c.limiteCible&&c.fenetre.debut===3&&c.fenetre.fin===9})()'),'incrément décroissant, limite et fenêtre enregistrés')
        adv('seance.intensite').click();section.locator('[data-advanced-field="cible"]').select_option('Modérée');section.locator('.pv-advanced-editor details summary').click();ainput('changement','4');abtn('OK')
        check(val('papRenfoState().progression.seances[0].cibles.some(c=>c.reference.parametre==="seance.intensite"&&c.cible==="Modérée"&&c.semaineChangement===4)'),'changement qualitatif explicite')
        click('#papRenfoProgressionExamine');check('Réexaminer la tolérance.' in page.locator('#papRenfoProgressionReviewBody').inner_text(),'note affichée dans examen')
        check(page.locator('#papRenfoProgressionValidate').is_enabled(),'objectif avancé retenable sans calendrier')
        snap=val('JSON.stringify(papRenfoState().seances)');click('#papRenfoProgressionValidate');check(val('JSON.stringify(papRenfoState().seances)')==snap,'retenue sans modifier la prescription source')
        check(val('papProgressionEtatSeance(papRenfoState(),papRenfoState().seances[0].id).statut')=='retenu','objectifs avancés retenus volontairement')
        click('#papRenfoProgressionModeRapide');click('#papRenfoProgressionExamine');check(page.locator('#papRenfoProgressionValidate').is_disabled(),'rapide ne remplace pas modalités avancées')
        mode('Detaille');adv('seance.duree').click();ainput('cible','38');click('#papRenfoProgressionExamine');check(page.locator('#papRenfoProgressionValidate').is_disabled(),'brouillon avancé bloque retenue')
        click('#papRenfoProgressionDiscardDrafts');check(page.locator('#papRenfoProgressionValidate').is_enabled(),'abandon volontaire du brouillon avancé')
        check(val('papRenfoState().progression.seances[0].cibles.find(c=>c.reference.parametre==="seance.duree").cible')==35,'abandon conserve cible enregistrée')
        click('#papRenfoProgressionCloseReview');click('#papRenfoDetailToggle');fill('#papRenfoDuration','22');page.locator('#papRenfoDuration').blur();mode('Detaille')
        check('22' in section.locator('[data-advanced-ref="seance.duree"] .pv-advanced-source').inner_text() and '35' in adv('seance.duree').inner_text(),'source actualisée, cible conservée')
        check(val('papProgressionEtatSeance(papRenfoState(),papRenfoState().seances[0].id).statut')=='a_reexaminer','modification source révoque retenue')
        # Une cible directe en brouillon ne doit pas écraser une valeur changée ailleurs.
        direct=section.locator('[data-advanced-ref="exercice.series"] .pv-table-input').first;dfill(direct,'5')
        click('#papRenfoProgressionModeRapide')
        # Mutation concurrente simulée via API du même modèle.
        val("""(()=>{const r=papRenfoState(),s=r.seances[0];papProgressionModifierCibles(r,[{reference:{seanceId:s.id,parametre:'exercice.series',occurrenceId:s.exercices[0].occurrenceId},choix:{methode:'cible',cible:4}}]);})()""")
        mode('Detaille');snapshot=val('JSON.stringify(papRenfoState())');section.locator('[data-advanced-apply-direct]').click()
        check(val('JSON.stringify(papRenfoState())')==snapshot and 'Contexte modifié' in section.locator('[data-advanced-direct-error]').inner_text(),'brouillon direct caduc protégé contre écrasement')

        page.on('dialog',lambda d:d.accept());click('#papRenfoResetTop');check(plan() is None and section.is_hidden(),'reset efface plan et interface avancée')
        # A8 : scénario indépendant après le reset précédent.
        fill('#papRenfoFrequency','2');page.locator('#papRenfoFrequency').blur()
        if page.locator('#papRenfoDetailToggle').get_attribute('aria-expanded')=='false':click('#papRenfoDetailToggle')
        for id in ['RM-01','RM-04','RM-32']:page.locator(f'[data-pap-exercise-id="{id}"]').check(timeout=3000)
        if page.locator('#papRenfoToggleSelected').get_attribute('aria-expanded')=='false':click('#papRenfoToggleSelected')
        step=page.locator('[data-pap-exercise-row="1"]');step.locator('[data-pap-dose-toggle]').click();step.locator('[data-pap-dose-field="perSide"]').check()
        mode('Detaille');fill('#papRenfoProgressionHorizon','6');click('#papRenfoProgressionSetHorizon')
        panel=section.locator('[data-advanced-collective]');toggle=section.locator('[data-advanced-collective-toggle]')
        ids=val('papRenfoState().seances[0].exercices.map(x=>x.occurrenceId)')
        def copen(param):
            toggle.click();panel.locator('[data-collective-param]').select_option(param)
        def cvalue(v):dfill(panel.locator('[data-collective-value]'),v)
        def ccheck(i):return panel.locator(f'input[type=checkbox][value="{ids[i]}"]')
        def capply():panel.locator('[data-collective-apply]').click()
        def cclose():panel.get_by_role('button',name='Fermer',exact=True).click()
        val("""(()=>{const r=papRenfoState(),s=r.seances[0];papProgressionModifierCibles(r,[{reference:{seanceId:s.id,occurrenceId:s.exercices[0].occurrenceId,parametre:'exercice.reps'},choix:{methode:'increment',increment:2,palier:2}},{reference:{seanceId:s.id,occurrenceId:s.exercices[1].occurrenceId,parametre:'exercice.rightReps'},choix:{methode:'cible',cible:9}}]);})()""")
        click('#papRenfoProgressionModeRapide');mode('Detaille')
        check(section.locator('[data-advanced-ref="exercice.rightReps"]').count()==1 and section.locator('[data-advanced-ref="exercice.leftReps"]').count()==1,'A8 tableau D/G distinct')
        snap=val('JSON.stringify(papRenfoState())');copen('commun.reps')
        check(val('JSON.stringify(papRenfoState())')==snap and panel.locator('input:checked').count()==0,'A8 ouverture pure et sélection explicite')
        check(ccheck(0).is_disabled() and ccheck(1).is_enabled() and ccheck(2).count()==0,'A8 cible avancée protégée, côté restant, statique exclu')
        cvalue('12');ccheck(1).check()
        check(panel.locator('[data-collective-apply]').is_enabled(),'A8 sélection du côté libre')
        if width==1180:panel.screenshot(path='/tmp/pap-a8-PC.png')
        if width==320:panel.screenshot(path='/tmp/pap-a8-320.png')
        click('#papRenfoProgressionModeRapide');mode('Detaille')
        check(ccheck(1).is_checked() and panel.locator('[data-collective-value]').input_value()=='12','A8 brouillon collectif préservé entre modes')
        capply()
        check(val('(()=>{const c=papRenfoState().progression.seances[0].cibles;return c.find(x=>x.reference.parametre==="exercice.rightReps").cible===9&&c.find(x=>x.reference.parametre==="exercice.leftReps").cible===12&&c.find(x=>x.reference.parametre==="exercice.reps").increment===2})()'),'A8 ne complète que le côté libre')
        series=section.locator('[data-advanced-ref="exercice.series"] .pv-table-input').first;dfill(series,'4')
        copen('commun.series');check(ccheck(0).is_disabled(),'A8 brouillon direct protégé')
        cvalue('0');ccheck(1).check();ccheck(2).check();snap=val('JSON.stringify(papRenfoState())');capply()
        check(val('JSON.stringify(papRenfoState())')==snap and 'Aucune cible' in panel.inner_text(),'A8 lot invalide sans écriture partielle')
        cvalue('3');capply()
        check(val('papRenfoState().progression.seances[0].cibles.filter(c=>c.reference.parametre==="exercice.series"&&c.cible===3).length')==2 and series.input_value()=='4','A8 lot valide et brouillon conservé')
        copen('commun.rest');panel.locator('[data-collective-value]').click();check(page.locator('#papRenfoSuggestionPortal button:text-is("0")').is_visible(),'A8 menu zéro repos')
        page.locator('#papRenfoSuggestionPortal button:text-is("0")').click();ccheck(0).check();capply()
        check(val('papRenfoState().progression.seances[0].cibles.filter(c=>c.reference.parametre==="exercice.rest"&&c.cible===0).length')==1,'A8 zéro explicite une occurrence')
        check(val('!papRenfoState().progression.seances[0].cibles.some(c=>c.reference.parametre.startsWith("commun."))'),'A8 aucune cible commune autonome')
        copen('commun.rest');cvalue('30');ccheck(1).check()
        val("""(()=>{const r=papRenfoState(),s=r.seances[0];papProgressionModifierCibles(r,[{reference:{seanceId:s.id,occurrenceId:s.exercices[1].occurrenceId,parametre:'exercice.rest'},choix:{methode:'cible',cible:45}}]);})()""")
        snap=val('JSON.stringify(papRenfoState())');capply()
        check(val('JSON.stringify(papRenfoState())')==snap and 'Contexte modifié' in panel.inner_text(),'A8 garde contexte caduc')
        cclose();check(panel.is_hidden(),'A8 fermeture explicite')
        click('#papRenfoResetTop');check(plan() is None,'A8 reset du plan')
        check(not errs,'aucune exception')
        page.close()
    browser.close()
