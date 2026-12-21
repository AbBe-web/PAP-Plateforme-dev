"""RENFO-CLARIFICATION : contrat UX de la dose de base. Chromium local, données fictives."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import os,re

ROOT=Path(__file__).resolve().parents[1]
p=ROOT/'medecin/generateur-crc/index.html';html=p.read_text()
def inline_script(match):
    src=match.group(1)
    if src.startswith('https://'):return ''
    return '<script>'+(p.parent/src).read_text()+'</script>'
html=re.sub(r'<script src="([^"]+)"></script>',inline_script,html)
html=re.sub(r'<link[^>]*href="../../css/style-global.css"[^>]*>',lambda m:'<style>'+(ROOT/'css/style-global.css').read_text()+'</style>',html)

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox'])
    checks=0
    for width in [1180,390,320]:
        page=browser.new_page(viewport={'width':width,'height':900},has_touch=width<500,is_mobile=width<500)
        errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.on('console',lambda m:errors.append(m.text) if m.type=='error' else None)
        page.route('**/*',lambda route:route.abort())
        page.set_content(html,wait_until='domcontentloaded',timeout=20000)
        page.wait_for_timeout(200)
        page.set_default_timeout(5000)
        L,E=page.locator,page.evaluate
        def check(value,label):
            global checks
            assert value,f'{width}px : {label} — JS {errors}'
            checks+=1;print('OK',width,label,flush=True)
        def click(selector):L(selector).click()
        def fill(selector,value):
            field=L(selector)
            if field.evaluate('e=>e.readOnly'):
                field.click();L('#papRenfoSuggestionPortal [data-pap-manual]').click()
            field.fill(str(value));field.press('Tab')
        def session():return E('papRenfoState().seances[0]')

        click('#papRenfoDetailToggle')
        L('#papRenfoDoseFormat').select_option('classique')
        click('[data-pap-dose-level="decouverte"]')
        for exercise_id in ['RM-17','RM-32']:
            L('#papRenfoExerciseSearch').fill(exercise_id)
            L(f'[data-pap-exercise-id="{exercise_id}"]').check()
        check([e['dosage']['mode'] for e in session()['exercices']]==['dyn_duree','iso'],'nouveaux exercices : dynamique chronométré et statique simple')
        check(L('#papRenfoCommonBaseDuration').count()==1 and L('#papRenfoCommonHold').count()==0 and L('#papRenfoCommonTimed').count()==0,'une seule durée commune')
        check(L('label[for="papRenfoCommonReps"]').inner_text().startswith('Répétitions') and 'Répétitions dynamiques' in L('[aria-label="Aide : répétitions dynamiques"]').get_attribute('aria-label'),'libellé court et aide explicite pour les répétitions dynamiques')
        check(L('#papRenfoCommonDynamicBasis').is_visible() and L('#papRenfoCommonDynamicBasis').is_disabled(),'menu commun visible mais non modifiable tant que le dosage est univoque')
        if L('#papRenfoToggleSelected').get_attribute('aria-expanded')=='false':click('#papRenfoToggleSelected')
        rows=L('#papRenfoSelectedList [data-pap-occurrence-id]')
        for i in [0,1]:
            toggle=rows.nth(i).locator('[data-pap-dose-toggle]')
            if toggle.get_attribute('aria-expanded')=='false':toggle.click()
        rows.nth(0).locator('[data-pap-dose-field="basis"]').select_option('duration_reps')
        check(L('#papRenfoDose-0-baseDuration').is_visible() and L('#papRenfoDose-0-reps').is_visible() and L('#papRenfoDose-0-restReps').is_visible(),'dynamique durée + répétitions : trois paramètres explicites')
        check(L('#papRenfoDose-1-baseDuration').is_visible() and L('#papRenfoDose-1-reps').count()==0 and L('#papRenfoDose-1-restReps').count()==0,'statique : durée seule au niveau de base')
        fill('#papRenfoCommonSeries','1');fill('#papRenfoCommonBaseDuration','20')
        click('#papRenfoApplyCommon')
        check(L('#papRenfoCommonReps').is_visible(),'le champ Répétitions reste disponible après application d’une durée seule')
        fill('#papRenfoCommonReps','8')
        check(not L('#papRenfoCommonDynamicBasis').is_disabled() and L('#papRenfoCommonDynamicBasis').get_attribute('data-pap-correction-manquante') is not None,'durée et répétitions : arbitrage commun requis en orange')
        L('#papRenfoCommonDynamicBasis').select_option('duration_reps')
        fill('[data-pap-time="restReps"] [data-pap-time-part="sec"]','5')
        click('#papRenfoApplyCommon')
        dynamic,static=session()['exercices']
        check(dynamic['dosage']['baseDuration']=='20' and dynamic['dosage']['reps']=='8' and dynamic['dosage']['restReps']=='5','commun appliqué aux paramètres dynamiques actifs')
        check(static['dosage']['baseDuration']=='20' and 'reps' not in static['dosage'] and 'restReps' not in static['dosage'] and static['dosage']['mode']=='iso','commun statique sans changement implicite de mode')
        E("""(()=>{const r=papRenfoState(),s=r.seances[0];papRenfoModifierSeance(r,s.id,{dosageCommun:{series:'1',timedDuration:'30',hold:'20',reps:'8',restReps:'5'},exercices:[{id:'RM-17',dosage:{mode:'dyn_duree'}},{id:'RM-32',dosage:{mode:'iso'}}]});renderPapRenfoSessionDose();renderExerciseLibrary();})()""")
        check(L('#papRenfoLegacyCommonDose').is_visible() and 'non réappliqué automatiquement' in L('#papRenfoLegacyCommonDose').inner_text(),'ancien commun signalé sans migration silencieuse')
        click('#papRenfoApplyCommon')
        dynamic,static=session()['exercices']
        check('baseDuration' not in dynamic['dosage'] and 'baseDuration' not in static['dosage'] and 'reps' not in static['dosage'],'anciens champs masqués non réappliqués')
        E("""(()=>{const r=papRenfoState(),s=r.seances[0],e=s.exercices[0];papRenfoModifierSeance(r,s.id,{organisation:{format:'circuit_enchaine',rounds:'1',series:'8',restSeries:'20'},exercices:[{...e,dosage:{mode:'dyn_duree',baseDuration:'20'}}]});})()""")
        calc=E('papRenfoCalculDuree(papRenfoState(),papRenfoState().seances[0].id)')
        check(calc['complete'] and calc['total']==300 and calc['parts']['work']==160 and calc['parts']['series']==140,'8 x 20 s avec 7 récupérations de 20 s = 5 min')
        check(not errors and E('document.documentElement.scrollWidth<=window.innerWidth+2'),'aucune exception ni débordement global')
        page.close()
    browser.close();print(f'{checks} contrôles UX dose de base OK',flush=True)
