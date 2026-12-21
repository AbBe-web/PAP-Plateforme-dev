"""4b: maintien, indépendance des horizons, cibles qualitatives et partielles en DOM réel."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import re,os
root=Path(__file__).resolve().parents[1];p=root/'medecin/generateur-crc/index.html';html=p.read_text()
html=re.sub(r'<script src="([^"]+)"></script>',lambda m:'' if m[1].startswith('https://') else '<script>'+(p.parent/m[1]).read_text()+'</script>',html)
html=re.sub(r'<link[^>]*href="../../css/style-global.css"[^>]*>',lambda m:'<style>'+(root/'css/style-global.css').read_text()+'</style>',html)
caps=Path(os.environ.get('PAP_CAPTURE_DIR','/tmp/pap4bproof/caps/multi'));caps.mkdir(parents=True,exist_ok=True)
n=0
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox'])
    for w in [814,390]:
        page=browser.new_page(viewport={'width':w,'height':1000},has_touch=w<=390,is_mobile=w<=390);errors=[];page.on('pageerror',lambda e:errors.append(str(e)));page.on('dialog',lambda d:d.accept());page.route('**/*',lambda r:r.abort());page.set_content(html,wait_until='domcontentloaded',timeout=20000);page.wait_for_timeout(120);page.set_default_timeout(5000)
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
        def edit(param,val,begin=None):
            slot=editor(target(param));inp=slot.locator('input[type=number]').first;fill(inp,val)
            if begin:slot.locator('select').select_option(str(begin))
            slot.get_by_role('button',name='Enregistrer la cible').click()
        def horizon(v):fill(sm('ProgressionHorizon'),v);click('ProgressionSetHorizon')
        def initial(f,d):fill(sm('Frequency'),f);fill(sm('Duration'),d);click('RetainSession')
        def tab(i):sm('SessionTabs').locator('[data-pap-session-id]').nth(i).click()
        click('DetailToggle');fill(sm('Name'),'Mobilité A');sm('Tolerance').select_option(label='Amplitude confortable, sans douleur recherchée');initial(2,10)
        click('AddSession');click('CreateBlank');fill(sm('Name'),'Mobilité B');initial(1,15);click('ProgressionToggle');horizon(8)
        click('ProgressionMaintien');check('Séance maintenue' in sm('ProgressionStatus').inner_text(),'maintien volontaire et navigation');check(sm('Name').input_value()=='Mobilité A','accès à séance non traitée');horizon(6)
        edit('seance.duree',20);slot=editor(target('seance.tolerance'));slot.locator('select').first.select_option(label='Légère tension musculaire, sans douleur recherchée');slot.locator('select').last.select_option('4');slot.get_by_role('button',name='Enregistrer la cible').click()
        click('ProgressionObjectifs');check('Objectifs retenus' in sm('ProgressionStatus').inner_text(),'objectifs seuls');check(not sm('ProgressionPreview').is_visible(),'pas de calendrier implicite');click('ProgressionCalculate');check(sm('ProgressionPreview').is_hidden(),'calendrier replié après calcul');click('ProgressionShowCalendar');rows=sm('ProgressionPreview').locator('tbody tr.pv-calendar-week-row');check(rows.count()==8,'8 semaines continues');check('35 min' in weektext(1) and '55 min' in weektext(rows.count()),'bilan global 35 vers 55 min');check('maintien' in weektext(rows.count()),'maintien après échéance courte');check('Amplitude confortable' in weektext(3) and 'Légère tension' in weektext(4),'cible qualitative changement S4 sans interpolation');check(sm('ProgressionPreview').locator('[data-sm-calendar-week="7"]').count()==0,'pas de retouche hors échéance locale')
        check('✓ Plan calculé'==sm('ProgressionCalculate').inner_text().strip() and 'Synthèse du plan calculé' in sm('ProgressionSummaryBody').inner_text(),'plan calculé distinct du calendrier validé');check('✓ Retenu' not in weektext(rows.count()),'total de travail non retenu');sm('ProgressionPreview').locator('[data-sm-calendar-retain]').click();check('✓ Retenu' in weektext(rows.count()),'total retenu après validation individuelle et maintien');check('Plan progressif validé' in sm('ProgressionCalculate').inner_text(),'statut global validé seulement après calendrier');check(sm('ProgressionSummaryBody').is_visible(),'synthèse déjà ouverte');check('Maintien volontaire' in sm('ProgressionSummaryBody').inner_text() and '35 min → 55 min' in sm('ProgressionSummaryBody').inner_text(),'synthèse globale cohérente')
        if w==814:sm('ProgressionFooter').screenshot(path=str(caps/'multi_814.png'))
        before=E('JSON.stringify(papSouplesseState().seances)');tab(1);check(sm('ProgressionHorizon').input_value()=='8' and 'Séance maintenue' in sm('ProgressionMaintien').inner_text(),'horizon B et maintien conservés');tab(0);check(sm('ProgressionHorizon').input_value()=='6','horizon A indépendant');click('ProgressionShowCalendar');check(rows.count()==8,'réaffichage global');check(E('JSON.stringify(papSouplesseState().seances)')==before,'initiales intactes');check(not errors,'aucune exception JS');page.close()
    browser.close()
print(f'{n}/{n} contrôles 4b multi navigateur OK')
