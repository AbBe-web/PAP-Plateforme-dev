"""v6.131 : scénario dense, Chromium isolé et CSS global, données fictives."""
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
    for width in [900,740,390]:
        page=browser.new_page(viewport={'width':width,'height':850},has_touch=width<500,is_mobile=width<500); errs=[]
        page.on('pageerror',lambda e:errs.append(str(e))); page.on('dialog',lambda d:d.accept()); page.set_content(base)
        for m in ['prescriptionModel.js','prescriptionProgressionModel.js','prescriptionProgressionEngine.js','prescriptionProgressionProjection.js','prescriptionProgressionRapideUI.js']:page.add_script_tag(content=(ROOT/'core'/m).read_text())
        page.add_script_tag(content='let prescriptionModel=createPrescriptionModel();let dirty=0,report=0,orientation=0;function markPrescriptionDirty(){dirty++}function handleFormModification(){report++}function updateOrientationHelp(){orientation++}')
        page.add_script_tag(content=js+'\n'+form+'\ninitPapRenfoSynthesis();')
        def check(cond,name):
            global n
            assert cond,f'{width}px : {name} ; JS {errs}'
            n+=1;print(f'OK {width}px {name}',flush=True)
        val=page.evaluate; L=page.locator
        def click(sel):L(sel).click(timeout=4000)
        def fill(sel,v):
            el=L(sel)
            if el.evaluate('e=>e.readOnly'):el.click();L('#papRenfoSuggestionPortal [data-pap-manual]').click()
            el.fill(v);el.blur()
        val("""(()=>{const r=papRenfoState(),s=r.seances[0],v=x=>({source:'seance',valeur:String(x)}),ids=['RM-01','RM-04','RM-06','RM-15','RM-17','RM-20','RM-24','RM-32','RM-33','RM-35'];papRenfoModifierSeance(r,s.id,{nom:'Séance 1',frequence:v(2),duree:v(10),organisation:{format:'circuit_enchaine',rounds:'2',series:'2',restSeries:'60',restEx:'10',restRounds:'60',warmup:'5',cooldown:'5'},dosageCommun:{reps:'4',hold:'10',restReps:'10'},exercices:ids.map(id=>({id,dosage:{mode:['RM-32','RM-35'].includes(id)?'iso_repete':'dyn',reps:'4',hold:['RM-32','RM-35'].includes(id)?'10':'',restReps:'10'}}))});papProgressionHorizon(r,{valeur:12,unite:'semaines'});})()""")
        click('#papRenfoDetailToggle')
        # La mise en page de la Détaillée doit rester correcte après ouverture de la liste.
        if L('#papRenfoToggleSelected').get_attribute('aria-expanded')=='false':click('#papRenfoToggleSelected')
        check(L('#papRenfoToggleSelected').inner_text()=='▾ Masquer','bouton ouvert Masquer')
        check(L('#papRenfoToggleSelected').evaluate('e=>e.getBoundingClientRect().width<120'),'bouton compact même ouvert')
        check(L('#papRenfoSelectedTitle').evaluate('e=>Math.abs(e.getBoundingClientRect().left-e.closest(".pv-selected-commandbar").getBoundingClientRect().left)<2'),'titre à gauche, même liste ouverte')
        # v6.132 : l'action de dosage doit garder sa largeur intrinsèque en Détaillée,
        # y compris son état vert et le repli de la liste.
        near=L('#papRenfoApplyCommonNear')
        def compact_near():
            return near.evaluate('e=>{const r=e.getBoundingClientRect(),p=e.parentElement.getBoundingClientRect();return r.width<p.width-15&&r.width<=235&&r.right<=p.right+1}')
        check(compact_near(),'commande dosage bleu compacte')
        click('#papRenfoApplyCommonNear')
        check(near.inner_text()=='✓ Dosage appliqué' and compact_near(),'commande dosage verte compacte, liste ouverte')
        if L('#papRenfoToggleSelected').get_attribute('aria-expanded')=='true':click('#papRenfoToggleSelected')
        check(near.inner_text()=='✓ Dosage appliqué' and compact_near(),'commande dosage verte compacte, liste repliée')
        click('#papRenfoProgressionToggle');L('#papRenfoDurationMode').select_option('calculee')
        check(val("""(()=>{const props=['fontSize','fontWeight','color','lineHeight'];const a=getComputedStyle(document.querySelector('label[for=papRenfoSessionName]'));return ['papRenfoProgressionHorizon','papRenfoDurationMode'].every(id=>{const b=getComputedStyle(document.querySelector('label[for='+id+']'));return props.every(p=>a[p]===b[p]);})})()"""),'typographie horizon et source identique au nom de séance')
        check(L('#papRenfoToggleExerciseChoice').inner_text()=='▸ Afficher','bouton replié Afficher')
        source=val('JSON.stringify(papRenfoState().seances)')
        def trigger(source):return L(source).locator('xpath=preceding-sibling::button[contains(@class,"pv-progression-trigger")][1]')
        def open_ed(source):
            b=trigger(source);b.click(timeout=4000);return L('#'+b.get_attribute('aria-controls'))
        def dfill(e,v):
            if e.evaluate('e=>e.readOnly'):
                e.click();L('#papRenfoSuggestionPortal [data-pap-manual]').click(timeout=4000)
            e.fill(v)
        def edit(source,v,w,collective=False):
            ed=open_ed(source);dfill(ed.locator('.pv-progression-target-row input'),v);ed.locator('[data-pap-progression-debut]').select_option(str(w))
            if collective:ed.locator('[data-pap-collective-all]').check(timeout=4000)
            ed.locator('[data-pap-progression-action="save"]').click(timeout=4000)
        edit('#papRenfoFrequency','4',4)
        edit('#papRenfoDoseRounds','3',5)
        edit('#papRenfoCircuitSeries','4',6)
        edit('#papRenfoCommonReps','10',3,True)
        edit('#papRenfoCommonHold','20',5,True)
        check(val('papProgressionPlan(papRenfoState()).seances[0].cibles.length')==15,'15 cibles collectives/séance enregistrées')
        check(val('papProgressionPlan(papRenfoState()).seances[0].cibles.filter(c=>c.reference.parametre==="exercice.reps").every(c=>c.fenetre.debut===3)'),'répétitions des dix exercices commencent en S3')
        check(val('papProgressionPlan(papRenfoState()).seances[0].cibles.filter(c=>c.reference.parametre==="exercice.hold").every(c=>c.fenetre.debut===5)'),'tenues commencent en S5')
        if L('#papRenfoToggleSelected').get_attribute('aria-expanded')=='false':click('#papRenfoToggleSelected')
        # Réédition individuelle d'un début différé, sans toucher aux autres cibles.
        row=L('#papRenfoSelectedList [data-pap-occurrence-id]').first
        b=row.locator('.pv-progression-trigger:visible').first;b.click(timeout=4000);ed=L('#'+b.get_attribute('aria-controls'));ed.locator('[data-pap-progression-debut]').select_option('7');ed.locator('[data-pap-progression-action="save"]').click(timeout=4000)
        check(val('papProgressionPlan(papRenfoState()).seances[0].cibles.filter(c=>c.reference.parametre==="exercice.reps"&&c.fenetre.debut===7).length')==1,'début individuel S7, un exercice seul')
        ed=open_ed('#papRenfoCommonReps');check(ed.locator('[data-pap-progression-debut]').input_value()=='','Divers affiché pour débuts différents')
        dfill(ed.locator('.pv-progression-target-row input'),'12');ed.locator('[data-pap-progression-debut]').focus();ed.locator('[data-pap-progression-action="save"]').click(timeout=4000)
        check(val('papProgressionPlan(papRenfoState()).seances[0].cibles.filter(c=>c.reference.parametre==="exercice.reps").every(c=>c.cible===12)'),'réédition collective numérique')
        check(val('papProgressionPlan(papRenfoState()).seances[0].cibles.filter(c=>c.reference.parametre==="exercice.reps"&&c.fenetre.debut===7).length')==1,'début individuel conservé à la réédition numérique')
        # Aide sur le début : Echap ne perd pas le brouillon de l’éditeur.
        ed=open_ed('#papRenfoCommonReps');ed.locator('[data-pap-progression-debut]').select_option('4');ed.locator('[data-pv-help="papRenfoHelpProgressionDebut"]').click(timeout=4000);page.keyboard.press('Escape')
        check(ed.is_visible() and ed.locator('[data-pap-progression-debut]').input_value()=='4','Echap ferme aide et conserve brouillon')
        ed.locator('[data-pap-progression-action="cancel"]').click(timeout=4000)
        check(val('JSON.stringify(papRenfoState().seances)')==source,'aucun changement départ')
        click('#papRenfoProgressionChevron');click('#papRenfoCalendarGenerate');body=L('#papRenfoCalendarBody')
        check(body.locator('tr[data-calendar-week="1"][data-calendar-occurrence]').count()==10,'dix lignes exercice en S1')
        check(body.locator('tr[data-calendar-week="6"][data-calendar-occurrence]').count()==10,'dix lignes exercice en S6')
        check(body.locator('tr[data-calendar-week="1"] [data-calendar-edit]').count()==0,'S1 protégée')
        review=L('#papRenfoProgressionReview');check(review.is_visible(),'alerte durée visible')
        check(review.evaluate('e=>Math.abs(e.getBoundingClientRect().width-e.parentElement.clientWidth+parseFloat(getComputedStyle(e.parentElement).paddingLeft)+parseFloat(getComputedStyle(e.parentElement).paddingRight))<=3'),'alerte largeur du conteneur')
        constants=L('#papRenfoCalendarConstants input')
        check(constants.is_checked(),'constantes visibles par défaut')
        constants.uncheck(timeout=4000)
        def heights():
            return body.locator('tr[data-calendar-week="2"][data-calendar-occurrence]').evaluate_all('rows=>Math.round(rows.reduce((n,r)=>n+r.getBoundingClientRect().height,0))')
        print(f'METRIQUE {width}px lignes S2 compactes : {heights()} px',flush=True)
        if width>=740:
            check(body.locator('.pv-calendar-row [data-calendar-edit="exercice.reps"]').first.evaluate('e=>e.getBoundingClientRect().width<=77'),'largeur numérique limitée en vue compacte')
            check(body.locator('.pv-calendar-row [data-calendar-edit="exercice.reps"]').first.evaluate('e=>e.getBoundingClientRect().height>=22&&e.getBoundingClientRect().height<=23'),'hauteur numérique compacte sans réduire la police')
        constants.check(timeout=4000)
        print(f'METRIQUE {width}px lignes S2 constantes : {heights()} px',flush=True)
        check(body.locator('.pv-calendar-column-head th').count()>5,'colonnes constantes affichées')
        widths=body.locator('.pv-calendar-scroll').evaluate('e=>({width:e.clientWidth,scroll:e.scrollWidth,right:e.getBoundingClientRect().right,outer:document.querySelector("#papRenfoAdvancedCalendar").getBoundingClientRect().right,viewport:document.documentElement.clientWidth})')
        check(widths['right']<=widths['outer']+2,'tableau contenu dans cadre')
        if width>=740:check(widths['scroll']<=widths['width']+2,'tableau complet sans scroll horizontal à largeur ordinateur')
        check(body.locator('.pv-calendar-row td').first.evaluate('e=>getComputedStyle(e).fontSize')=='11px','caractères de cellule 11 px')
        check(body.locator('.pv-calendar-cell-edit').first.evaluate('e=>getComputedStyle(e).fontSize')=='11px','caractères des boutons 11 px')
        check(body.locator('.pv-unified-session-fields small').first.evaluate('e=>getComputedStyle(e).textAlign')=='center','titres séance centrés')
        check(body.locator('.pv-unified-prep-pair').first.evaluate('e=>e.children.length===2&&Math.abs(e.children[0].getBoundingClientRect().bottom-e.children[1].getBoundingClientRect().bottom)<2'),'échauffement/RAC ensemble dans le calendrier')
        # Captures d'un bloc réel isolé, sans données personnelles.
        body.locator('.pv-calendar-scroll').scroll_into_view_if_needed()
        if os.environ.get('PAP_TEST_SCREENSHOTS'):
            dest=Path(os.environ['PAP_TEST_SCREENSHOTS']);dest.mkdir(parents=True,exist_ok=True);page.screenshot(path=str(dest/('dense-'+str(width)+'.png')))
        click('#papRenfoCalendarTableToggle');check(not body.is_visible() and constants.is_visible(),'repli tableau seul, constantes accessibles')
        click('#papRenfoCalendarGenerate');check(body.is_visible(),'nouveau calcul volontaire réaffiche tableau')
        check(not errs,'aucune exception JS')
        page.close()
    browser.close();print(f'{n} contrôles OK')
