"""4b: interactions réelles, DOM intégral local, données fictives."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import re,os
root=Path(__file__).resolve().parents[1];p=root/'medecin/generateur-crc/index.html';html=p.read_text()
html=re.sub(r'<script src="([^"]+)"></script>',lambda m:'' if m[1].startswith('https://') else '<script>'+(p.parent/m[1]).read_text()+'</script>',html)
html=re.sub(r'<link[^>]*href="../../css/style-global.css"[^>]*>',lambda m:'<style>'+(root/'css/style-global.css').read_text()+'</style>',html)
caps=Path(os.environ.get('PAP_CAPTURE_DIR','/tmp/eq4proof/4b'));caps.mkdir(parents=True,exist_ok=True)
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
        def horizon(v):fill(sm('ProgressionHorizon'),v);click('ProgressionSetHorizon')
        def initial(f,d):fill(sm('Frequency'),f);fill(sm('Duration'),d);click('RetainSession')
        def geometry(prefix):
            return E('''prefix=>{const el=s=>document.querySelector('#'+prefix+s),r=x=>x.getBoundingClientRect(),t=r(el('SelectedTitle')),a=r(el('ExpandAll')),b=r(el('CollapseAll')),h=r(el('SelectedPanel').querySelector('.pv-selected-commandbar')),l=r(el('SelectedList'));return {same:Math.abs(t.y+t.height/2-a.y-a.height/2)<3&&Math.abs(a.y-b.y)<2,gap:l.y-h.bottom,overflow:[t,a,b].some(x=>x.x<h.x-1||x.right>h.right+1),height:h.height}}''',prefix)
        click('DetailToggle');fill(sm('Frequency'),2);fill(sm('Duration'),10);sm('ExerciseLibrary').locator('[data-pap-exercise-id="EQ-1-1"]').check()
        for k,v in [('Series',2),('Reps',4),('Time',15),('RestSeriesSec',10),('RestRepsSec',5)]:fill(sm('V1').locator(f'[data-pap-sm-dose="{k}"]'),v)
        sm('V1').locator('[data-pap-sm-dose="Basis"]').select_option('per_rep');click('ApplyCommon');click('ToggleSelected');click('ExpandAll')
        geo=geometry('papEquilibre');print('GEOM SM',w,geo,flush=True);check(not geo['overflow'],'bandeau SM sans débordement');check(-1<=geo['gap']<=5,'écart réel avant premier exercice');
        if w>=686:check(geo['same'],'titre et développer/réduire même ligne')
        helpers=sm('SelectedList').locator('[data-sm-editor-field] > label > .pv-assist');check(helpers.count()>=8,'aides de champ présentes');check(helpers.evaluate_all('xs=>xs.every(x=>{const r=x.getBoundingClientRect();return r.width<=17&&r.height<=17&&r.width>0})'),'aides i dimensions compactes')
        if w in [686,390]:sm('SelectedPanel').screenshot(path=str(caps/f'detail_{w}.png'))
        sm('DurationReport').locator('[data-sm-arbitrage="accepter"]').click();click('RetainSession');click('ProgressionToggle');horizon(6)
        slot=editor(target('seance.frequence'));inp=slot.locator('input[type=number]').first
        check(slot.locator('[data-pap-progression-step]').count()==2,'plus et moins cible fréquence');slot.locator('[data-pap-progression-step="1"]').click();check(inp.input_value()=='3','plus réel');slot.locator('[data-pap-progression-step="-1"]').click();check(inp.input_value()=='2','moins réel');slot.get_by_role('button',name='Fermer').click()
        click('CollapseAll');click('ExpandAll');check(target('exercice.timedDuration').is_visible(),'cibles réinstallées après repli')
        if w in [814,686,390]:
            slot=editor(sm('V1').locator('[data-sm-p-group="per_rep"]'));fill(slot.locator('input[type=number]').first,20);slot.get_by_role('button',name='Enregistrer les cibles collectives').click();check('20' in target('exercice.timedDuration').inner_text(),'cible collective réelle')
            edit('seance.frequence',3);click('ProgressionCalculate');rows=sm('ProgressionPreview').locator('tbody tr.pv-calendar-week-row');check(rows.count()==6 and '5 min 20 s' in weektext(1) and '10 min' in weektext(rows.count()),'calcul exact S1 320s et S6 600s')
            initialJSON=E('JSON.stringify(papEquilibreState().seances)');check(E('!papSouplesseProgressionLireCalendrier(papEquilibreState(),papEquilibreState().seances[0].id).retenu'),'calcul distinct de retenue');check(sm('ProgressionPreview').locator('[data-sm-calendar-week="1"]').count()==0,'S1 non éditable')
            sm('ProgressionPreview').locator('[data-sm-calendar-param="exercice.timedDuration"][data-sm-calendar-week="6"]').click();fill(sm('ProgressionPreview').get_by_label('Valeur S6'),25);sm('ProgressionPreview').get_by_role('button',name='OK',exact=True).click();check('12 min' in weektext(rows.count()),'retouche S6 720s');check(E('JSON.stringify(papEquilibreState().seances)')==initialJSON,'retouche sans mutation initiale');
            sm('ProgressionPreview').locator('[data-sm-calendar-retain]').click();check('Calendrier validé' in sm('ProgressionPreview').inner_text() and '✓ Retenu' in weektext(rows.count()),'retenue effective et total retenu');click('ProgressionSummary');check('Dernière dose effectivement retenue : 3 × 4 min = 12 min/sem.' in sm('ProgressionFooter').inner_text(),'synthèse valeur retouchée réellement retenue')
            check(not sm('ProgressionFooter').locator('details').evaluate('e=>e.open'),'étapes repliées')
            if w in [686,390]:sm('ProgressionFooter').screenshot(path=str(caps/f'calendrier_{w}.png'))
            click('BottomDetail');check(sm('Frequency').input_value()=='2','retour départ intact');click('ProgressionToggle');click('ProgressionShowCalendar');check('Calendrier validé' in sm('ProgressionPreview').inner_text(),'réaffichage sans nouveau calcul')
        # Renforcement : contrôle du même bandeau, commandes et valeurs existantes.
        L('#papRenfoDetailToggle').click();L('#papRenfoExerciseSearch').fill('RM-01');L('#papRenfoExerciseLibrary [data-pap-exercise-id="RM-01"]').check() if L('#papRenfoExerciseLibrary [data-pap-exercise-id="RM-01"]').count() else L('[data-pap-exercise-id="RM-01"]').check()
        if L('#papRenfoToggleSelected').get_attribute('aria-expanded')=='false':L('#papRenfoToggleSelected').click()
        geo=geometry('papRenfo');print('GEOM R',w,geo,flush=True);check(not geo['overflow'],'bandeau Renfo sans débordement');check(-1<=geo['gap']<=5,'écart Renfo');
        if w>=686:check(geo['same'],'titre et développer/réduire même ligne Renfo')
        if w==686:L('#papRenfoSelectedPanel').screenshot(path=str(caps/'renfo_686.png'))
        check(not errors,'aucune exception JS');page.close()
    browser.close()
print(f'{n}/{n} contrôles EQ 4b navigateur OK')
