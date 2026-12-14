"""Stabilisation: durée estimée et manques, correction réelle; dépliage volontaire."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import re,os
root=Path(__file__).resolve().parents[1];p=root/'medecin/generateur-crc/index.html';html=p.read_text()
html=re.sub(r'<script src="([^"]+)"></script>',lambda m:'' if m[1].startswith('https://') else '<script>'+(p.parent/m[1]).read_text()+'</script>',html)
html=re.sub(r'<link[^>]*href="../../css/style-global.css"[^>]*>',lambda m:'<style>'+(root/'css/style-global.css').read_text()+'</style>',html)
caps=Path(os.environ.get('PAP_CAPTURE_DIR','/tmp/stabproof/caps'));caps.mkdir(parents=True,exist_ok=True)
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
        def r(id):return L('#papRenfo'+id)
        def sm(id):return L('#papSouplesse'+id)
        def fill(el,v):
            el.scroll_into_view_if_needed()
            if el.evaluate('e=>e.readOnly'):
                el.evaluate('e=>e.scrollIntoView({block:"center",behavior:"instant"})');page.wait_for_timeout(80);el.tap() if w<=390 else el.click();portal=L('#papRenfoSuggestionPortal');
                if str(v) and portal.get_by_role('button',name=str(v),exact=True).count():
                    portal.get_by_role('button',name=str(v),exact=True).click();return
                L('#papRenfoSuggestionPortal [data-pap-manual]').click()
            el.fill(str(v));el.blur()
        def org(k):return L(f'[data-pap-time="{k}"] [data-pap-time-part="sec"]')
        def calc():return E('papRenfoCalculDuree(prescriptionModel.renforcement,prescriptionModel.renforcement.seances[0].id)')
        def state():return E('JSON.stringify(prescriptionModel.renforcement)')
        def marks(k):return r('SelectedList').locator(f'[data-pap-dose-field="{k}"][data-pap-correction-manquante]:visible')
        # Reproduce the user's ten-exercise example via UI.
        r('DetailToggle').click();fill(r('Frequency'),2);r('AllZones').click();r('Preset').click()
        check(E('prescriptionModel.renforcement.seances[0].exercices.length===10'),'programme volontaire 10 ex')
        check(r('SelectedList').is_hidden(),'Renfo détail replié par défaut')
        for k,v in [('CommonSeries',3),('CommonReps',3),('CommonHold',10),('DoseWarmup',5),('DoseCooldown',5)]:fill(r(k),v)
        for k,v in [('rest',15),('restEx',10),('restReps',10)]:fill(org(k),v)
        r('ApplyCommon').click();c=calc();print('CALCUL',w,c['total'],c['assumptions'],flush=True)
        check(c['complete'] and c['estimated'] and c['total']==2136,'35 min 36 s estimées (cas transmis)')
        check(r('SelectedList').is_hidden(),'application commune sans dépliage')
        before=state();r('RetainSession').click();check(state()==before,'estimation seule: refus sans mutation')
        print("MARKS",r("SelectedList").is_visible(),marks("repDuration").count(),marks("timeSides").count(),E("[...document.querySelectorAll('#papStrengthV19 [data-pap-correction-manquante]')].map(x=>[x.id,x.dataset.papDoseField,x.getClientRects().length])"),flush=True)
        check(r('SelectedList').is_visible() and marks('repDuration').count()==8 and marks('timeSides').count()==3,'champs individuels tempo et latéralité ouverts et orange')
        check(all(marks(k).evaluate_all('els=>els.every(e=>{const s=getComputedStyle(e.matches(".pv-dose-time>label>input")?e.parentElement:e);return s.backgroundColor==="rgb(255, 237, 207)"&&s.borderColor==="rgb(184, 91, 8)"&&s.boxShadow.includes("inset")})') for k in ['repDuration','timeSides']),'orange renforcé sur tous les champs individuels')
        check(E('document.activeElement.dataset.papDoseField') in ['repDuration','timeSides'],'focus champ réel, pas durée souhaitée')
        check(r('Duration').input_value()=='' and not r('Duration').get_attribute('data-pap-correction-manquante'),'durée souhaitée non imposée')
        if w==686:r('SelectedList').locator('[data-pap-exercise-row="0"]').screenshot(path=str(caps/'Renfo_correction.png'))
        # All marked values are entered deliberately, not by the renderer.
        for _ in range(8):fill(L('#'+marks('repDuration').first.get_attribute('id')),3)
        for _ in range(3):marks('timeSides').first.select_option('total')
        check(calc()['complete'] and not calc()['estimated'],'hypothèses levées par saisie réelle')
        check(marks('repDuration').count()==marks('timeSides').count()==0,'orange retiré après correction')
        r('RetainSession').click();check(E('prescriptionModel.renforcement.seances[0].sourceDureeInitiale')=='calculee' and r('Duration').input_value()=='','exacte seule retenue sans durée souhaitée')
        r('ProgressionToggle').click();check('calculée' in r('DurationMode').inner_text() and r('DurationModeCorrection').is_hidden(),'source héritée valide en P')
        # Deliberately invalidate an effective tempo then use the P correction link.
        r('DetailToggle').click();
        if r('SelectedList').is_hidden():r('ToggleSelected').click()
        row=r('SelectedList').locator('[data-pap-exercise-row="0"]')
        if row.locator('.pv-dose-editor').is_hidden():row.locator('[data-pap-dose-toggle]').click()
        fill(row.locator('.pv-dose-editor [data-pap-dose-field="repDuration"]'),'')
        r('ProgressionToggle').click();check(r('DurationModeCorrection').is_visible(),'raccourci P sur durée non exacte')
        r('DurationModeCorrection').click();check(marks('repDuration').count()==1 and r('SelectedList').is_visible(),'P vers D ouvre et surligne le vrai champ')
        fill(L('#'+marks('repDuration').first.get_attribute('id')),3);r('RetainSession').click();check(r('ProgressionToggle').get_attribute('aria-pressed')=='true','retour P après retenue explicite')
        check(not E('prescriptionModel.renforcement.progression?.seances?.some(q=>q.calendrier)'),'aucun calcul automatique au retour')
        # Souplesse : no automatic opening on selection/application, manual view preserved.
        sm('DetailToggle').click();sm('ExerciseLibrary').locator('[data-pap-exercise-id="SM-02"]').check();check(sm('SelectedList').is_hidden(),'SM sélection laisse le dosage replié')
        fill(sm('V1').locator('[data-pap-sm-dose="Series"]'),2);sm('ApplyCommon').click();check(sm('SelectedList').is_hidden(),'SM application commune laisse replié')
        before=E('JSON.stringify(papSouplesseState())');sm('ToggleSelected').click();check(sm('SelectedList').is_visible() and E('JSON.stringify(papSouplesseState())')==before,'SM ouverture volontaire sans mutation');sm('HideSelectedBottom').click();check(sm('SelectedList').is_hidden(),'SM repli volontaire')
        check(not errors,'aucune exception JS');page.close()
    browser.close()
print(f'{n}/{n} contrôles 7.10c-5 navigateur OK')
