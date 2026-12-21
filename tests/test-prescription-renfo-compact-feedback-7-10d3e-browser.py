from pathlib import Path
from playwright.sync_api import sync_playwright
import re,os
root=Path(__file__).resolve().parents[1];p=root/'medecin/generateur-crc/index.html';html=p.read_text()
html=re.sub(r'<script src="([^"]+)"></script>',lambda m:'' if m[1].startswith('https://') else '<script>'+(p.parent/m[1]).read_text()+'</script>',html)
html=re.sub(r'<link[^>]*href="../../css/style-global.css"[^>]*>',lambda m:'<style>'+(root/'css/style-global.css').read_text()+'</style>',html)
n=0
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox'])
    for w in [1180,1054,814,740,686,650,390,320]:
        page=browser.new_page(viewport={'width':w,'height':1000},has_touch=w<=390,is_mobile=w<=390);errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)));page.on('dialog',lambda d:d.accept());page.route('**/*',lambda r:r.abort());page.set_content(html,wait_until='domcontentloaded',timeout=20000);page.wait_for_timeout(150);page.set_default_timeout(5000)
        L=page.locator;E=page.evaluate
        def check(cond,label):
            global n
            assert cond,f'{w}: {label}; JS {errors}';n+=1;print('OK',w,label,flush=True)
        def fill(s,v):
            el=L(s);el.scroll_into_view_if_needed()
            if el.evaluate('e=>e.readOnly'):
                el.click();L('#papRenfoSuggestionPortal [data-pap-manual]').click()
            el.fill(str(v));el.blur()
        L('#papRenfoDetailToggle').click();fill('#papRenfoCommonSeries',2);fill('#papRenfoCommonReps',8)
        L('#papRenfoExerciseSearch').fill('RM-01');L('#papRenfoExerciseLibrary [data-pap-exercise-id="RM-01"]').check()
        L('#papRenfoApplyCommon').click();page.mouse.move(0,0)
        a=L('#papRenfoDoseStatus');b=L('#papRenfoApplyCommon');check(not a.inner_text().strip() and b.inner_text()=='✓ Dosage appliqué','réussite simple : vert seul, sans compteurs techniques (5i)')
        # Le statut utile sur les valeurs protégées garde son alignement (test 5i).
        x,y=a.bounding_box(),b.bounding_box();print('GEOM',w,x,y,flush=True)
        check(E('papRenfoState().seances[0].exercices[0].dosage.reps')=='8','dosage effectif')
        check(L('#papRenfoApplyCommonNear').inner_text()=='✓ Dosage appliqué','boutons synchronisés')
        if w in [1054,390]:
            caps=Path(os.environ.get('PAP_CAPTURE_DIR','/tmp/eq3eproof'));caps.mkdir(parents=True,exist_ok=True)
            L('#papRenfoDosePanel').screenshot(path=str(caps/f'statut_{w}.png'))
        if L('#papRenfoToggleSelected').get_attribute('aria-expanded')=='false':L('#papRenfoToggleSelected').click()
        meta=L('#papRenfoSelectedList .pv-ex-meta').first
        check('8 rép.' in meta.get_attribute('title') and '8 rép.' not in meta.inner_text(),'répétitions non dupliquées, détail conservé')
        check('2 séries' in meta.inner_text(),'séries conservées')
        check(L('#papRenfoSelectedList [data-pap-quick-dose="1"]').first.input_value()=='8','valeur rapide conservée')
        if w in [1054,390]:
            caps=Path(os.environ.get('PAP_CAPTURE_DIR','/tmp/eq3eproof'));caps.mkdir(parents=True,exist_ok=True)
            L('#papRenfoSelectedList').screenshot(path=str(caps/f'exercices_{w}.png'))
        fill('#papRenfoCommonReps',10);check('✓' not in b.inner_text(),'statut caduc après changement');L('#papRenfoApplyCommon').click();check(E('papRenfoState().seances[0].exercices[0].dosage.reps')=='10','actualisation collective')
        check(not errors,'aucune exception JS');page.close()
    browser.close();print(f'{n}/{n} contrôles OK')
