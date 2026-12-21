"""7.10c-4a: sources et aperçu local non retenu, placement des bilans."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import re,os
root=Path(__file__).resolve().parents[1];p=root/'medecin/generateur-crc/index.html';html=p.read_text()
html=re.sub(r'<script src="([^"]+)"></script>',lambda m:'' if m[1].startswith('https://') else '<script>'+(p.parent/m[1]).read_text()+'</script>',html)
html=re.sub(r'<link[^>]*href="../../css/style-global.css"[^>]*>',lambda m:'<style>'+(root/'css/style-global.css').read_text()+'</style>',html)
caps=Path(os.environ.get('PAP_CAPTURE_DIR','/tmp/eq4proof/4a'));caps.mkdir(parents=True,exist_ok=True)
n=0
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox'])
    for w in [814,740,686,650,390,320]:
        page=browser.new_page(viewport={'width':w,'height':1000},has_touch=w<=390,is_mobile=w<=390);errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)));page.on('dialog',lambda d:d.accept());page.route('**/*',lambda r:r.abort());page.set_content(html,wait_until='domcontentloaded',timeout=20000);page.wait_for_timeout(120);page.set_default_timeout(5000)
        # Scénario historique : conserver la convention antérieure à EQ1 explicitement.
        page.evaluate("papEquilibreState().seances[0].dosage=papSouplesseDosageVierge()")
        L=page.locator;E=page.evaluate
        def check(cond,label):
            global n
            assert cond,f'{w}: {label}; JS {errors}';n+=1;print('OK',w,label,flush=True)
        def sm(id):return L('#papEquilibre'+id)
        def weektext(w):return ' '.join(sm('ProgressionPreview').locator(f'tr[data-calendar-week="{w}"]').all_inner_texts())
        def click(id):sm(id).click()
        def fill(el,v,blur=True):
            el.scroll_into_view_if_needed()
            if el.evaluate('e=>e.readOnly'):
                el.click();L('#papRenfoSuggestionPortal [data-pap-manual]').click()
            el.fill(str(v));
            if blur:el.blur()
        def data():return E('papEquilibreState().seances[0]')
        def target(param):return sm('V1').locator(f'[data-sm-p-target="{param}"]:visible').first
        def edit(param,value):
            t=target(param);t.click();slot=L('#'+t.get_attribute('aria-controls'));slot.wait_for(state='visible');inp=slot.locator('input[type=number]').first;ok=slot.get_by_role('button',name='Enregistrer la cible');check(ok.is_disabled(),'OK inactif au départ '+param);fill(inp,value);check(ok.is_enabled(),'OK actif après modification '+param);ok.click();check('→' in t.inner_text(),'cible visible '+param)
        click('DetailToggle');fill(sm('Frequency'),2);fill(sm('Duration'),10);click('RetainSession')
        check(sm('WeeklyDetail').evaluate('e=>e.contains(document.querySelector("#papEquilibreWeekly"))'),'bilan D au pied')
        check(sm('WeeklyDetail').evaluate('e=>e.getBoundingClientRect().bottom<=document.querySelector("#papEquilibreRetainSession").getBoundingClientRect().top+1'),'bilan avant retenue')
        click('ProgressionToggle');check(sm('ProgressionQuick').is_visible() and sm('BottomProgression').get_attribute('aria-pressed')=='true','navigation P synchronisée')
        check('souhaitée' in sm('ProgressionSource').inner_text() and sm('Frequency').is_disabled() and sm('Duration').is_disabled(),'source initiale protégée')
        check(sm('AddSession').is_hidden() and sm('ExercisePanel').is_hidden() and sm('RetainSession').is_hidden(),'pas de commandes de départ en P')
        fill(sm('ProgressionHorizon'),6);click('ProgressionSetHorizon');check('enregistrée' in sm('HorizonFeedback').inner_text(),'horizon 6 semaines')
        edit('seance.duree',20);edit('seance.frequence',3)
        before=E('JSON.stringify(papEquilibreState().seances)');click('ProgressionCalculate');check(sm('ProgressionPreview').is_visible(),'aperçu volontaire')
        rows=sm('ProgressionPreview').locator('tbody tr.pv-calendar-week-row');check(rows.count()==6 and '20 min' in weektext(1) and '60 min' in weektext(rows.count()),'S1 20 min/sem., S6 60 min/sem.')
        check(E('JSON.stringify(papEquilibreState().seances)')==before and E('papSouplesseProgressionObjectifsActuels(papEquilibreState(),papEquilibreState().seances[0].id)&&!papSouplesseProgressionLireCalendrier(papEquilibreState(),papEquilibreState().seances[0].id).retenu'),'acte explicite objectifs, initiale intacte, calendrier non validé')
        if w in [686,390]:sm('ProgressionQuick').screenshot(path=str(caps/f'horizon_{w}.png'));sm('ProgressionFooter').screenshot(path=str(caps/f'apercu_{w}.png'))
        click('BottomDetail');check(sm('Duration').is_enabled() and data()['duree']['valeur']=='10' and data()['frequence']['valeur']=='2','retour D départ intact')
        click('Normal');check(sm('WeeklyHome').evaluate('e=>e.contains(document.querySelector("#papEquilibreWeekly"))'),'bilan S inchangé')
        click('ProgressionToggle');check('20' in target('seance.duree').inner_text(),'cibles conservées au retour P')
        click('DetailToggle');fill(sm('Duration'),11);click('RetainSession');click('ProgressionToggle');click('ProgressionCalculate');check(not sm('ProgressionPreview').is_visible() and 'réexaminer' in sm('ProgressionStatus').inner_text(),'cible devenue caduque')
        if w in [814,390]:
            # Exact calculated source, built through real UI, no second duration target.
            click('DetailToggle');click('Reset');click('DetailToggle');fill(sm('Frequency'),2);fill(sm('Duration'),10)
            sm('ExerciseLibrary').locator('[data-pap-exercise-id="EQ-1-1"]').check()
            for k,v in [('Series',2),('Reps',4),('Time',15),('RestSeriesSec',10),('RestRepsSec',5)]:fill(sm('V1').locator(f'[data-pap-sm-dose="{k}"]'),v)
            sm('V1').locator('[data-pap-sm-dose="Basis"]').select_option('per_rep');click('ApplyCommon');sm('DurationReport').locator('[data-sm-arbitrage="accepter"]').click();click('RetainSession')
            check(sm('Weekly').inner_text()=='5 min 20 s','bilan initial exact du scénario médecin')
            check(sm('WeeklyDetail').evaluate('e=>e.getBoundingClientRect().top>=document.querySelector("#papEquilibreDurationPanel").getBoundingClientRect().bottom-1'),'bilan après calcul et arbitrage')
            click('ProgressionToggle');check('calculée' in sm('ProgressionSource').inner_text() and target('seance.duree').count()==0,'source calculée verrouillée, aucune deuxième cible durée')
            fill(sm('ProgressionHorizon'),6);click('ProgressionSetHorizon');click('ExpandAll');edit('exercice.timedDuration',20)
            click('ProgressionCalculate');rows=sm('ProgressionPreview').locator('tbody tr.pv-calendar-week-row');check(rows.count()==6 and '5 min 20 s' in weektext(1) and '6 min 40 s' in weektext(rows.count()),'calculée : S1 160 s, S6 200 s, hebdomadaire 400 s')
            if w==814:sm('ProgressionFooter').screenshot(path=str(caps/'calculee_814.png'))
            # Endurance : check existing detailed destination and new P destination.
            L('#papEnduranceDetailToggle').click();fill(L('#pe-session-frequence'),2);fill(L('#pe-session-duree'),20);L('#papEnduranceRetain').click()
            check(E('()=>{const v=document.querySelector("#papEnduranceDetailVolume"),c=document.querySelector("#papEnduranceDetailDuration"),b=document.querySelector("#papEnduranceRetainSession");return v.querySelector(".pv-volume")&&v.getBoundingClientRect().top>=c.getBoundingClientRect().bottom-1&&v.getBoundingClientRect().bottom<=b.getBoundingClientRect().top+1;}'),'Endurance D : bilan après durée, avant retenue')
            L('#papEnduranceProgressionToggle').click();check(E('()=>{const v=document.querySelector("[data-pe-progression-weekly]"),b=document.querySelector("#papEnduranceValidateSimple");return v&&v.getBoundingClientRect().height>0&&v.getBoundingClientRect().bottom<=b.getBoundingClientRect().top+1&&v.nextElementSibling.contains(b);}'),'Endurance P : bilan immédiatement avant commandes')
            if w==814:L('#papEnduranceProgressif [data-pe-progression-weekly]').screenshot(path=str(caps/'endurance_bilan_814.png'))
        check(not errors,'aucune exception');page.close()
    browser.close()
print(f'{n}/{n} contrôles EQ 4a navigateur OK')
