"""v6.133 — régression réelle signalée : organisation, calendrier caduc et retouches."""
from pathlib import Path
from bs4 import BeautifulSoup
from playwright.sync_api import sync_playwright
import os
ROOT=Path(__file__).resolve().parents[1]
html=(ROOT/'medecin/generateur-crc/index.html').read_text(); soup=BeautifulSoup(html,'html.parser'); host=soup.select_one('#papStrengthV19')
js=html[html.index('const PAP_RENFO_V19_EXERCISES'):html.index('            function toggleSubgroup',html.index('function initPapRenfoSynthesis()'))]
form=html[html.index('const consultationForm ='):html.index('/* =====================================\n3. INITIALISATION UI',html.index('const consultationForm ='))]
base='<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1">'+'<style>'+ (ROOT/'css/style-global.css').read_text()+'</style>'+''.join(str(s) for s in soup.find_all('style'))+'<div class="crc-page"><form id="consultationForm"><div class="form-group"><div>'+str(host)+'</div></div></form></div>'
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox']); n=0
    for width in [1180,900,390]:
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
        val("""(()=>{const r=papRenfoState(),s=r.seances[0],v=x=>({source:'seance',valeur:String(x)}),ids=['RM-01','RM-04','RM-06','RM-15','RM-17','RM-20','RM-24','RM-32','RM-33','RM-35'];papRenfoModifierSeance(r,s.id,{nom:'Séance 1',frequence:v(2),duree:v(10),organisation:{format:''},dosageCommun:{},exercices:ids.map(id=>({id,dosage:{mode:['RM-32','RM-35'].includes(id)?'iso_repete':'dyn',reps:'2',hold:['RM-32','RM-35'].includes(id)?'20':'',restReps:'20'}}))});papProgressionHorizon(r,{valeur:6,unite:'semaines'});})()""")
        click('#papRenfoDetailToggle')
        fill('#papRenfoCommonSeries','2');fill('[data-pap-time="rest"] [data-pap-time-part="sec"]','20')
        check(val('papRenfoState().seances[0].dosageCommun.series')=='2','séries saisies avant organisation')
        check(val('papRenfoState().seances[0].dosageCommun.rest')=='20','repos saisi avant organisation')
        L('#papRenfoDoseFormat').select_option('circuit_enchaine')
        check(L('#papRenfoCircuitSeries').input_value()=='2' and L('[data-pap-time="restSeries"] [data-pap-time-part="sec"]').input_value()=='20','premier choix Circuit reprend valeurs')
        check(val('papRenfoState().seances[0].dosageCommun.series')=='2' and val('papRenfoState().seances[0].dosageCommun.rest')=='20','gabarits initiaux conservés')
        fill('#papRenfoDoseRounds','2');fill('#papRenfoDoseWarmup','5');fill('#papRenfoDoseCooldown','5')
        geo=val("""(()=>{const a=document.querySelector('#papRenfoDoseWarmup').getBoundingClientRect(),b=document.querySelector('#papRenfoDoseCooldown').getBoundingClientRect(),r=document.querySelector('[data-pap-time="restSeries"] label').getBoundingClientRect(),t=document.querySelector('#papRenfoDoseTemporal')||document.querySelector('.pv-dose-temporal');return {a:a.top,b:b.top,r:r.top,ab:a.bottom,rb:r.bottom,width:t.clientWidth}})()""")
        print('GEOMETRIE',width,geo,flush=True)
        check(abs(geo['a']-geo['b'])<2,'échauffement et RAC alignés')
        if geo['width']>=950:check(abs(geo['ab']-geo['rb'])<2,'repos et préparation alignés si ligne commune')
        # Retour à Non précisée puis nouveau choix : ne pas écraser les champs de circuit existants.
        fill('#papRenfoCircuitSeries','3');fill('[data-pap-time="restSeries"] [data-pap-time-part="sec"]','0')
        L('#papRenfoDoseFormat').select_option('');L('#papRenfoDoseFormat').select_option('circuit_enchaine')
        check(L('#papRenfoCircuitSeries').input_value()=='3' and val('papRenfoState().seances[0].organisation.restSeries')=='0','valeurs historiques circuit prioritaires, zéro explicite conservé')
        fill('#papRenfoCircuitSeries','2');fill('[data-pap-time="restSeries"] [data-pap-time-part="sec"]','20')
        click('#papRenfoProgressionToggle');L('#papRenfoDurationMode').select_option('calculee')
        check(val("""(()=>{const p=['fontSize','fontWeight','color','lineHeight'];const a=getComputedStyle(document.querySelector('label[for=papRenfoSessionName]'));return ['papRenfoProgressionHorizon','papRenfoDurationMode'].every(id=>{const b=getComputedStyle(document.querySelector('label[for='+id+']'));return p.every(k=>a[k]===b[k]);})})()"""),'libellés identiques dans contexte CRC')
        source=val('JSON.stringify(papRenfoState().seances)')
        def edit_target(source,v,collective=False):
            b=L(source).locator('xpath=preceding-sibling::button[contains(@class,"pv-progression-trigger")][1]');b.click(timeout=4000);ed=L('#'+b.get_attribute('aria-controls'))
            field=ed.locator('.pv-progression-target-row input')
            if field.evaluate('e=>e.readOnly'):field.click();L('#papRenfoSuggestionPortal [data-pap-manual]').click(timeout=4000)
            field.fill(v)
            if collective:ed.locator('[data-pap-collective-all]').check(timeout=4000)
            ed.locator('[data-pap-progression-action="save"]').click(timeout=4000)
        for param in ['#papRenfoFrequency','#papRenfoDoseRounds','#papRenfoCircuitSeries']:edit_target(param,'4')
        click('#papRenfoProgressionChevron');click('#papRenfoCalendarGenerate')
        check(val('papProgressionPlan(papRenfoState()).seances[0].calendrier.base.length')==3,'premier calendrier trois cibles')
        edit_target('#papRenfoCommonReps','4',True);body=L('#papRenfoCalendarBody')
        check(val('papProgressionPlan(papRenfoState()).seances[0].cibles.length')==13,'treize objectifs, dix ajoutés après calcul')
        click('#papRenfoObjectifsSeuls')
        check(val('papRenfoProgressionLireRetenue(papRenfoState(),papRenfoState().seances[0].id).objectifsValides'),'retenue objectifs explicite')
        check(val('papProgressionPlan(papRenfoState()).seances[0].calendrier.aReexaminer'),'ancien calendrier demeure caduc, pas de calcul implicite')
        check('3/13' in body.inner_text() and '10 cible(s)' in body.inner_text() and 'À calculer' in body.inner_text(),'diagnostic visible du calendrier partiel')
        check(L('#papRenfoCalendarGenerate').inner_text()=='Recalculer le calendrier','action explicite de recalcul')
        click('#papRenfoCalendarGenerate')
        check(val('papProgressionPlan(papRenfoState()).seances[0].calendrier.base.length')==13,'recalcul explicite des treize cibles')
        check(body.locator('tr[data-calendar-week="2"] [data-calendar-edit="exercice.reps"]').count()==10,'dix répétitions en S2 modifiables')
        check(body.locator('tr[data-calendar-week="3"] [data-calendar-edit="exercice.reps"]').count()==10,'dix répétitions en S3 modifiables')
        check(not body.locator('tr[data-calendar-week="1"] [data-calendar-edit]').count(),'S1 immuable')
        for w in [2,3]:
            cell=body.locator(f'tr[data-calendar-week="{w}"] [data-calendar-edit="exercice.reps"]').first;cell.click(timeout=4000);fill('#papRenfoCalendarEditValue',str(w+5));L('#papRenfoCalendarEdit').get_by_role('button',name='OK',exact=True).click(timeout=4000)
            check(body.locator(f'tr[data-calendar-week="{w}"] [data-calendar-edit="exercice.reps"]').count()==10,'colonne répétitions préservée après retouche S'+str(w))
            check(str(w+5)+' *' in body.locator(f'tr[data-calendar-week="{w}"] [data-calendar-edit="exercice.reps"]').first.inner_text(),'retouche visible S'+str(w))
        check(val('papProgressionPlan(papRenfoState()).seances[0].calendrier.retouches.length')==2,'deux retouches conservées')
        check(val('JSON.stringify(papRenfoState().seances)')==source,'départ préservé pendant tout le calendrier')
        check(not errs,'aucune exception JS')
        page.close()
    browser.close();print(f'{n} contrôles OK')
