"""4c: retours du médecin 11/12, DOM complet local, données fictives."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import re,os
root=Path(__file__).resolve().parents[1];p=root/'medecin/generateur-crc/index.html';html=p.read_text()
html=re.sub(r'<script src="([^"]+)"></script>',lambda m:'' if m[1].startswith('https://') else '<script>'+(p.parent/m[1]).read_text()+'</script>',html)
html=re.sub(r'<link[^>]*href="../../css/style-global.css"[^>]*>',lambda m:'<style>'+(root/'css/style-global.css').read_text()+'</style>',html)
caps=Path(os.environ.get('PAP_CAPTURE_DIR','/tmp/eq4proof/4c'));caps.mkdir(parents=True,exist_ok=True)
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
        def target(param):return sm('V1').locator(f'[data-sm-p-target="{param}"]:visible').first
        def editor(t):t.click();slot=L('#'+t.get_attribute('aria-controls'));slot.wait_for(state='visible');return slot
        def edit(param,val):
            slot=editor(target(param));inp=slot.locator('input[type=number]').first;fill(inp,val);slot.get_by_role('button',name='Enregistrer la cible').click()
        def cancelEditor(slot,portal):
            page.keyboard.press('Escape');check(portal.is_hidden(),'menu fermé sans choix')
            if slot.is_visible():slot.get_by_role('button',name='Fermer').click()
            check(slot.is_hidden(),'éditeur fermé sans enregistrement')
        def top(prefix):return E('''p=>{const h=document.querySelector('#'+p+' .pv-head'),r=h.getBoundingClientRect();return r.top>=-2&&r.top<60&&r.bottom<=innerHeight+2}''',prefix)
        click('DetailToggle');fill(sm('Frequency'),2);fill(sm('Duration'),8);sm('ExerciseLibrary').locator('[data-pap-exercise-id="EQ-1-1"]').check()
        for k,v in [('Series',2),('Reps',4),('Time',15),('RestSeriesSec',10),('RestRepsSec',5)]:fill(sm('V1').locator(f'[data-pap-sm-dose="{k}"]'),v)
        sm('V1').locator('[data-pap-sm-dose="Basis"]').select_option('per_rep');click('ApplyCommon');click('ToggleSelected');click('ExpandAll');sm('DurationReport').locator('[data-sm-arbitrage="accepter"]').click();click('RetainSession')
        initial=E('JSON.stringify(papEquilibreState().seances)')
        E("()=>{window.eqHeadScrolls=0;const h=document.querySelector('#papEquilibreV1 .pv-head'),orig=h.scrollIntoView.bind(h);h.scrollIntoView=(...args)=>{window.eqHeadScrolls++;return orig(...args);};}");click('ProgressionToggle');check(E('window.eqHeadScrolls')==0,'entrée haute sans scroll forcé');click('DetailToggle');
        click('BottomProgression');check(E('window.eqHeadScrolls')==1 and top('papEquilibreV1'),'entrée basse P au haut Équilibre');check(sm('ProgressionQuick').is_visible(),'durée du plan visible')
        check(not sm('GoalsRow').is_visible() and not sm('Days').is_visible() and not sm('TransitionWrap').is_visible(),'contexte initial vide et non applicable masqué')
        check(E('JSON.stringify(papEquilibreState().seances)')==initial,'masquage sans mutation')
        fill(sm('ProgressionHorizon'),6);click('ProgressionSetHorizon')
        slot=editor(target('seance.frequence'));inp=slot.locator('input[type=number]').first
        check(slot.locator('[data-pap-progression-step]').count()==2,'commandes plus moins présentes')
        if w>390:
            check(inp.evaluate("e=>getComputedStyle(e).appearance")=='auto','flèches natives non supprimées par CSS')
            inp.hover();slot.screenshot(path=str(caps/f'fleches_{w}.png'))
        slot.get_by_role('button',name='Fermer').click()
        click('ExpandAll')
        for group,expected in [('series','2'),('reps','4'),('per_rep','20'),('rest','10'),('restReps','5')]:
            slot=editor(sm('V1').locator(f'[data-sm-p-group="{group}"]'));inp=slot.get_by_role('spinbutton',name='Cible collective');portal=L('#papRenfoSuggestionPortal');check(portal.is_visible() and portal.get_by_role('button',name=expected,exact=True).is_visible(),f'vrai menu collectif {group}');
            if group=='per_rep':
                if w==686:page.screenshot(path=str(caps/'menu_collectif_686.png'))
                portal.get_by_role('button',name=expected,exact=True).click();slot.get_by_role('button',name='Enregistrer les cibles collectives').click();check('20' in target('exercice.timedDuration').inner_text(),'choix du menu appliqué explicitement')
            else:cancelEditor(slot,portal)
        for param,expected in [('exercice.series','2'),('exercice.reps','4'),('exercice.timedDuration','20'),('exercice.rest','0'),('exercice.restReps','0')]:
            slot=editor(target(param));portal=L('#papRenfoSuggestionPortal');check(portal.is_visible() and portal.get_by_role('button',name=expected,exact=True).is_visible(),f'vrai menu individuel {param}');cancelEditor(slot,portal)
        edit('seance.frequence',3);edit('organisation.warmup',10);edit('organisation.cooldown',5)
        review=sm('ProgressionReview');check(review.is_visible() and 'Échauffement' in review.inner_text() and 'Retour au calme' in review.inner_text(),'deux départs absents expliqués avant calcul')
        click('ProgressionCalculate');check(not sm('ProgressionPreview').is_visible() and review.is_visible() and E('JSON.stringify(papEquilibreState().seances)')==initial,'refus sans mutation du scénario utilisateur')
        if w==686:review.screenshot(path=str(caps/'alerte_686.png'))
        if w in [814,686,390]:
            review.locator('p').filter(has_text='Retour au calme').get_by_role('button',name='Corriger le départ').click();check(not sm('ProgressionQuick').is_visible() and sm('DoseCooldown').get_attribute('data-sm-correction') is not None,'raccourci direct départ en D')
            fill(sm('DoseCooldown'),0);fill(sm('DoseWarmup'),0)
            b=sm('DurationReport').locator('[data-sm-arbitrage="accepter"]');
            if b.is_visible():b.click()
            click('RetainSession');check(sm('ProgressionQuick').is_visible() and not sm('ProgressionPreview').is_visible(),'retour P après retenue sans calcul implicite')
            review.locator('[data-sm-reexamen] > summary').click()
            check(review.get_by_role('button',name='Réexaminer la cible').count()==2,'seules les deux cibles dont le départ change restent à réexaminer')
            for k in ['Échauffement','Retour au calme']:
                review.locator('p').filter(has_text=k).get_by_role('button',name='Effacer la cible').click()
            check(review.get_by_role('button',name='Réexaminer la cible').count()==0 and 'Cibles compatibles conservées' in review.inner_text(),'départs inchangés conservés au recalcul explicite')
            click('ProgressionCalculate');rows=sm('ProgressionPreview').locator('tbody tr.pv-calendar-week-row');check(rows.count()==6 and '5 min 20 s' in weektext(1) and '10 min' in weektext(rows.count()),'calcul normal après correction')
        click('BottomDetail');check(sm('GoalsRow').is_visible() and sm('Days').is_visible() and sm('TransitionWrap').is_visible(),'tous champs restaurés en D')
        L('#papRenfoDetailToggle').click();L('#papRenfoBottomProgression').click();check(top('papStrengthV19'),'entrée basse P au haut Renfo')
        check(not errors,'aucune exception JS');page.close()
    browser.close()
print(f'{n}/{n} contrôles EQ 4c navigateur OK')
