"""4b: interactions réelles, DOM intégral local, données fictives."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import re,os
root=Path(__file__).resolve().parents[1];p=root/'medecin/generateur-crc/index.html';html=p.read_text()
html=re.sub(r'<script src="([^"]+)"></script>',lambda m:'' if m[1].startswith('https://') else '<script>'+(p.parent/m[1]).read_text()+'</script>',html)
html=re.sub(r'<link[^>]*href="../../css/style-global.css"[^>]*>',lambda m:'<style>'+(root/'css/style-global.css').read_text()+'</style>',html)
caps=Path(os.environ.get('PAP_CAPTURE_DIR','/tmp/pap4dproof/caps/4d'));caps.mkdir(parents=True,exist_ok=True)
n=0
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox'])
    for w in [814,686,390]:
        page=browser.new_page(viewport={'width':w,'height':1000},has_touch=w<=390,is_mobile=w<=390);errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)));page.on('dialog',lambda d:d.accept());page.route('**/*',lambda r:r.abort());page.set_content(html,wait_until='domcontentloaded',timeout=20000);page.wait_for_timeout(120);page.set_default_timeout(5000)
        L=page.locator;E=page.evaluate
        def check(cond,label):
            global n
            assert cond,f'{w}: {label}; JS {errors}';n+=1;print('OK',w,label,flush=True)
        def sm(id):return L('#papSouplesse'+id)
        def weektext(w):return ' '.join(sm('ProgressionPreview').locator(f'tr[data-calendar-week="{w}"]').all_inner_texts())
        def click(id):sm(id).click()
        def fill(el,v,blur=True):
            el.scroll_into_view_if_needed()
            if el.evaluate('e=>e.readOnly'):
                el.click();L('#papRenfoSuggestionPortal [data-pap-manual]').click()
            el.fill(str(v));
            if blur:el.blur()
        def target(param):return sm('V1').locator(f'[data-sm-p-target="{param}"]:visible').first
        def editor(t):t.click();slot=L('#'+t.get_attribute('aria-controls'));slot.wait_for(state='visible');return slot
        def edit(param,val):
            slot=editor(target(param));inp=slot.locator('input[type=number]').first;fill(inp,val);slot.get_by_role('button',name='Enregistrer la cible').click()
        def horizon(v):fill(sm('ProgressionHorizon'),v);click('ProgressionSetHorizon')
        def initial(f,d):fill(sm('Frequency'),f);fill(sm('Duration'),d);click('RetainSession')
        # Exact source without desired duration; add a real divergence and refuse retention.
        click('DetailToggle');fill(sm('Frequency'),2);sm('ExerciseLibrary').locator('[data-pap-exercise-id="SM-02"]').check()
        for k,v in [('Series',2),('Reps',4),('Time',15),('RestSeriesSec',10),('RestRepsSec',5)]:fill(sm('V1').locator(f'[data-pap-sm-dose="{k}"]'),v)
        sm('V1').locator('[data-pap-sm-dose="Basis"]').select_option('per_rep');click('ApplyCommon');check(sm('DurationReport').locator('[data-sm-arbitrage="accepter"]').count()==0,'SM exact seul sans arbitrage');click('RetainSession');check('5 min 20 s' in sm('Weekly').inner_text(),'SM exact seul retenu');click('ProgressionToggle');check(not sm('ProgressionCorrect').is_visible(),'pas de fausse alerte');click('BottomDetail');fill(sm('Duration'),10);click('RetainSession');check(E("papSouplesseState().seances[0].statut==='brouillon'") and sm('DurationReport').locator('[data-sm-arbitrage="accepter"]').is_visible(),'SM divergence interdit retenue avant choix');sm('DurationReport').locator('[data-sm-arbitrage="accepter"]').click();click('RetainSession')
        # Second exercise, two targets and calendar retained before removal.
        sm('ExerciseLibrary').locator('[data-pap-exercise-id="SM-04"]').check();fill(sm('V1').locator('[data-pap-sm-dose="TransitionSec"]'),0);click('ApplyCommon');sm('DurationReport').locator('[data-sm-arbitrage="accepter"]').click();click('RetainSession');click('ProgressionToggle');horizon(6);edit('seance.frequence',3);slot=editor(sm('V1').locator('[data-sm-p-group="per_rep"]'));fill(slot.locator('input[type=number]').first,20);slot.get_by_role('button',name='Enregistrer les cibles collectives').click();click('ProgressionCalculate');sm('ProgressionPreview').locator('[data-sm-calendar-retain]').click();click('BottomDetail');sm('ExerciseLibrary').locator('[data-pap-exercise-id="SM-04"]').uncheck();sm('DurationReport').locator('[data-sm-arbitrage="accepter"]').click();click('RetainSession');click('ProgressionToggle');check('1 ex. retiré' in sm('ProgressionReview').inner_text() and sm('ProgressionCalculate').inner_text()=='Actualiser le calendrier','SM actualisation compacte');
        if w==686:sm('ProgressionReview').screenshot(path=str(caps/'actualisation_SM.png'))
        click('ProgressionCalculate');check('10 min' in weektext(6) and E('papSouplesseState().progression.seances[0].ciblesSuspendues.length===1'),'SM un clic, cible restante et fréquence conservées');check(E('!papSouplesseProgressionLireCalendrier(papSouplesseState(),papSouplesseState().seances[0].id).retenu'),'SM nouvelle validation distincte');check(sm('InitialStatusFooter').is_visible() and sm('Retain').is_hidden(),'SM statut discret');click('ShowSummary');check(sm('ShowSummary').is_hidden() and sm('HideSummary').is_visible(),'SM petit masquer initial');click('HideSummary');check(sm('ShowSummary').is_visible(),'SM réouverture');click('ProgressionSummary');check(sm('ProgressionSummary').is_hidden() and sm('ProgressionSummaryBody').get_by_role('button',name='Masquer la synthèse').is_visible(),'SM petit masquer progressif');sm('ProgressionSummaryBody').get_by_role('button',name='Masquer la synthèse').click();check(sm('ProgressionSummary').is_visible(),'SM réouverture progressive');
        # Renfo fixture: no desired duration, exact. Then divergence and an old plan with two exercises.
        E("""(()=>{const r=prescriptionModel.renforcement,s=r.seances[0],v=x=>({source:'seance',valeur:String(x)});papRenfoModifierSeance(r,s.id,{frequence:v(2),duree:v(''),organisation:{format:'classique',restEx:'0'},exercices:['RM-01','RM-02'].map(id=>({id,dosage:{mode:'dyn',series:'2',reps:'8',repDuration:'3',rest:'30',restReps:'0'}}))});})()""")
        L('#papRenfoDetailToggle').click();L('#papRenfoSessionTabs [data-pap-session-id]').click();check(L('[data-renfo-arbitrage="accepter"]').count()==0,'Renfo exact seul sans arbitrage');L('#papRenfoRetainSession').click();check(E('papRenfoDureeRetenue(prescriptionModel.renforcement,prescriptionModel.renforcement.seances[0].id)===156'),'Renfo exact seul retenu');L('#papRenfoProgressionToggle').click();check('calculée' in L('#papRenfoDurationMode').inner_text(),'Renfo source calculée sans durée souhaitée');L('#papRenfoDetailToggle').click();fill(L('#papRenfoDuration'),20);L('#papRenfoRetainSession').click();check(E("prescriptionModel.renforcement.seances[0].statut==='brouillon'") and L('[data-renfo-arbitrage="accepter"]').is_visible(),'Renfo divergence interdit retenue');L('[data-renfo-arbitrage="accepter"]').click();L('#papRenfoRetainSession').click()
        E("""(()=>{const r=prescriptionModel.renforcement,s=r.seances[0];papRenfoProgressionEnregistrerHorizonSeance(r,s.id,{valeur:6,unite:'semaines'});papProgressionModifierCibles(r,[{reference:{seanceId:s.id,parametre:'seance.frequence'},choix:{methode:'cible',cible:3}},...s.exercices.map(e=>({reference:{seanceId:s.id,occurrenceId:e.occurrenceId,parametre:'exercice.reps'},choix:{methode:'cible',cible:10}}))]);if(!papRenfoProgressionGenererCalendrier(r,s.id).ok)throw Error('fixture');})()""")
        if L('#papRenfoToggleSelected').get_attribute('aria-expanded')=='false':L('#papRenfoToggleSelected').click()
        L('#papRenfoSelectedList [data-pap-exercise-action="remove"]').last.click();L('[data-renfo-arbitrage="accepter"]').click();L('#papRenfoRetainSession').click();L('#papRenfoProgressionToggle').click();bar=L('#papRenfoProgressionReviewBody .pv-update-calendar');check(bar.is_visible() and '1 ex. retiré' in bar.inner_text(),'Renfo une alerte groupée');
        if w==686:bar.screenshot(path=str(caps/'actualisation_R.png'))
        bar.get_by_role('button',name='Actualiser le calendrier').click();check(E('prescriptionModel.renforcement.progression.seances[0].ciblesSuspendues.length===1 && prescriptionModel.renforcement.progression.seances[0].cibles.length===2'),'Renfo un clic suspend retrait et garde cibles');check(L('#papRenfoAdvancedCalendar').evaluate('e=>e.open') and 'S6' in L('#papRenfoCalendarBody').inner_text(),'Renfo calendrier réellement affiché');check(not E('papRenfoProgressionLireRetenue(prescriptionModel.renforcement,prescriptionModel.renforcement.seances[0].id).calendrierValide'),'Renfo nouveau calendrier non retenu');check(L('#papRenfoRetain').is_hidden(),'Renfo gros statut supprimé en P');L('#papRenfoShowSummary').click();check(L('#papRenfoShowSummary').is_hidden() and L('[data-pap-hide-progressive]').is_visible(),'Renfo petit masquer');L('[data-pap-hide-progressive]').click();check(L('#papRenfoShowSummary').is_visible(),'Renfo réouverture');check(not errors,'aucune exception JS');page.close()
    browser.close()
print(f'{n}/{n} contrôles 4d navigateur OK')
