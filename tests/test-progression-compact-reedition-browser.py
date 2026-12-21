"""7.7 Simple : Tous éligibles et navigation basse. Chromium isolé, fictif."""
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
        val("""(()=>{const r=papRenfoState(),a=r.seances[0],v=x=>({source:'seance',valeur:String(x)});papRenfoModifierSeance(r,a.id,{nom:'A',frequence:v(2),duree:v(20),exercices:[{id:'RM-18',dosage:{mode:'dyn',series:'2',reps:'8',repDuration:'3',rest:'30'}},{id:'RM-19',dosage:{mode:'dyn',series:'2',reps:'10',repDuration:'3',rest:'30'}},{id:'RM-32',dosage:{mode:'iso',series:'2',hold:'20',rest:'30'}},{id:'RM-35',dosage:{mode:'iso',series:'2',hold:'5',rest:'30'}}],dosageCommun:{series:'2',reps:'10',hold:'5'}});papRenfoRetenirSeance(r,a.id);papProgressionHorizon(r,{valeur:6,unite:'semaines'});window.aId=a.id;window.ids=a.exercices.map(e=>e.occurrenceId);papProgressionModifierCibles(r,[{reference:{seanceId:a.id,occurrenceId:ids[0],parametre:'exercice.series'},choix:{methode:'cible',cible:3}}]);})()""")
        click('#papRenfoDetailToggle');durationVisible=page.locator('#papRenfoDurationPanel').is_visible();snap=pure();d=docs();click('#papRenfoBottomProgression')
        def top():return val("(()=>{const e=document.querySelector('#papStrengthV19 .pv-head'),r=e.getBoundingClientRect();return r.top>=-2&&r.bottom<=window.innerHeight+2&&document.activeElement.id==='papRenfoProgressionToggle'})()")
        check(top() and pure()==snap and docs()==d,'navigation basse vers haut Progressif, pure')
        def editor(id):
            t=page.locator('#'+id).locator('xpath=preceding-sibling::button[contains(@class,"pv-progression-trigger")][1]');t.click();return page.locator('#'+t.get_attribute('aria-controls'))
        def fill(el,v):
            if el.evaluate('e=>e.readOnly'):
                el.click();page.locator('#papRenfoSuggestionPortal [data-pap-manual]').click()
            el.fill(v)
        def allbox(slot):return slot.locator('[data-pap-collective-all]')
        def eligible(slot):return slot.locator('.pv-progression-collectif input:not(:disabled)')
        def chosen(slot):return slot.locator('.pv-progression-collectif input:checked:not(:disabled)')
        def states(slot):return allbox(slot).evaluate('e=>[e.checked,e.indeterminate,e.disabled]')
        def count(param):return val(f'papProgressionPlan(papRenfoState()).seances[0].cibles.filter(c=>c.reference.parametre==="{param}").length')
        start=source();d=docs();before=pure()
        check(page.locator('#papRenfoSimpleChevron').get_attribute('aria-expanded')=='false','compact par défaut')
        check(all(page.locator(x).is_hidden() for x in ['#papRenfoGoalsRow','#papRenfoDays','#papRenfoZones','#papRenfoExercisePanel','#papRenfoDoseWarmup','#papRenfoNotes']),'groupes de lecture masqués')
        check(all(page.locator(x).is_visible() for x in ['#papRenfoEssentialRow','.pv-dose-grid-common','#papRenfoValidateSimple','#papRenfoToggleSelected','#papRenfoBottomViews']) and page.locator('#papRenfoDurationPanel').is_visible()==durationVisible,'champs évolutifs, informations et accès conservés')
        val('window.shared=[...document.querySelectorAll("#papRenfoSessionCard,#papRenfoEssentialRow,#papRenfoGoalsRow,#papRenfoExercisePanel,#papRenfoSelectedPanel")]')
        click('#papRenfoSimpleChevron');check(page.locator('#papRenfoGoalsRow').is_visible() and page.locator('#papRenfoExercisePanel').is_visible() and page.locator('#papRenfoDoseWarmup').is_visible(),'complet restaure tous les groupes')
        check(val('shared.every(e=>e===document.getElementById(e.id))') and pure()==before and docs()==d,'mêmes noeuds, dépliage pur')
        click('#papRenfoSimpleChevron');check(page.locator('#papRenfoGoalsRow').is_hidden() and pure()==before,'repli pur')
        slot=editor('papRenfoFrequency');t=slot.locator('.pv-progression-target-row input');trigger=page.locator('[aria-controls="'+slot.get_attribute('id')+'"]')
        if width>=500:
            check(t.evaluate('e=>document.activeElement===e') and trigger.get_attribute('title')=='','focus direct sans tooltip')
            page.keyboard.type('4');check(t.input_value()=='4','saisie clavier remplace la valeur, sans clic')
        else:
            check(t.evaluate('e=>e.readOnly') and page.locator('#papRenfoSuggestionPortal').is_visible(),'menu tactile conservé');fill(t,'4')
        click('#papRenfoSimpleChevron');check(t.input_value()=='4' and pure()==before,'brouillon conservé au dépliage')
        click('#papRenfoSimpleChevron');check(t.input_value()=='4' and pure()==before,'brouillon conservé au repli')
        slot.locator('[data-pap-progression-action="cancel"]').click()
        # Cibles simples existantes identiques, une avancée et une libre.
        val("""(()=>{let r=papRenfoState();papProgressionModifierCibles(r,[{reference:{seanceId:aId,occurrenceId:ids[1],parametre:'exercice.series'},choix:{methode:'cible',cible:3}},{reference:{seanceId:aId,occurrenceId:ids[2],parametre:'exercice.series'},choix:{methode:'cible',cible:5,fenetre:{debut:2,fin:5}}}]);papProgressionRetenirObjectifs(r,aId);})()""")
        click('#papRenfoProgressionModeDetaille');click('#papRenfoProgressionModeRapide');before=pure()
        slot=editor('papRenfoCommonSeries');t=slot.locator('.pv-progression-target-row input');save=slot.locator('[data-pap-progression-action="save"]');opts=eligible(slot)
        check(t.input_value()=='3' and chosen(slot).count()==2 and opts.count()==3,'valeur commune préremplie, deux cibles simples cochées, avancée protégée')
        check(save.get_attribute('data-pap-ok-pret')=='false' and pure()==before,'ouverture sans modification ni nouvelle retenue nécessaire')
        check(slot.locator('.pv-progression-collectif').evaluate('e=>e.scrollWidth<=e.clientWidth+2'),'aucun scroll horizontal de liste')
        check(slot.locator('.pv-progression-collectif').inner_text().find('modalités avancées protégées')>=0,'protection avancée explicite')
        opts.nth(1).uncheck();fill(t,'4');check(save.get_attribute('data-pap-ok-pret')=='true' and 'nouvelle validation' in slot.inner_text(),'avertissement avant modification retenue')
        click('#papRenfoApplyCommon');check(pure()==before and t.input_value()=='4','commande champs vides refuse réédition et conserve brouillon')
        # D'abord annuler, puis confirmer exactement la même commande.
        page.once('dialog',lambda d:d.dismiss());save.click();check(pure()==before and t.input_value()=='4','annulation confirmation sans perte')
        page.once('dialog',lambda d:d.accept());save.click()
        def series():return val('papProgressionPlan(papRenfoState()).seances[0].cibles.filter(c=>c.reference.parametre==="exercice.series").map(c=>[ids.indexOf(c.reference.occurrenceId),c.cible,c.fenetre??null])')
        check(series()==[[0,4,None],[1,3,None],[2,5,{'debut':2,'fin':5}]] and source()==start and docs()==d,'réédition sélective sans écraser les autres ni le départ')
        check(not val('papRenfoProgressionLireRetenue(papRenfoState(),aId).objectifsValides'),'retenue concernée invalidée')
        slot=editor('papRenfoCommonSeries');t=slot.locator('.pv-progression-target-row input');check(t.input_value()=='' and chosen(slot).count()==2,'cibles divergentes sans valeur commune inventée')
        check('cible(s) : 4' in slot.inner_text() and 'cible(s) : 3' in slot.inner_text(),'valeurs actuelles lisibles')
        allbox(slot).check();fill(t,'6');snap=pure();slot.locator('[data-pap-progression-action="cancel"]').click();check(pure()==snap,'Fermer n efface ni ne modifie une cible')
        slot=editor('papRenfoCommonSeries');t=slot.locator('.pv-progression-target-row input');opts=eligible(slot);opts.nth(0).uncheck();opts.nth(1).uncheck();opts.nth(2).check();fill(t,'7');click('#papRenfoApplyCommon');check(series()==[[0,4,None],[1,3,None],[2,5,{'debut':2,'fin':5}],[3,7,None]],'application aux seuls champs vides explicites')
        # Calendrier et retouche existants : modifier une cible ne détruit pas les retouches.
        val("""(()=>{let r=papRenfoState();papRenfoProgressionGenererCalendrier(r,aId);papProgressionModifierRetouche(r,aId,{seanceId:aId,occurrenceId:ids[0],parametre:'exercice.series'},3,3);})()""")
        click('#papRenfoProgressionModeDetaille');click('#papRenfoProgressionModeRapide');
        check(val('!!papProgressionLireCalendrier(papRenfoState(),aId)'),'calendrier présent avant réédition')
        snap=val('JSON.stringify(papProgressionLireCalendrier(papRenfoState(),aId).retouches)');slot=editor('papRenfoCommonSeries');t=slot.locator('.pv-progression-target-row input');fill(t,'8');slot.locator('[data-pap-progression-action="save"]').click();check(val('JSON.stringify(papProgressionLireCalendrier(papRenfoState(),aId).retouches)')==snap and source()==start,'calendrier conservé, retouches non effacées')
        check(val('document.documentElement.scrollWidth<=window.innerWidth+2') and not errs,'pas de débordement global ni exception')
        if width in [1180,320]:page.locator('#papStrengthV19').screenshot(path=f'/tmp/paplast/new-compact-{width}.png')
        page.close()
    browser.close();print(f'{n} contrôles OK',flush=True)
