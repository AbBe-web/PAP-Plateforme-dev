"""Menus de temps facultatifs : zéro explicite et vide distincts, vrais clics desktop/tactile."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import os,re
root=Path(__file__).resolve().parents[1];p=root/'medecin/generateur-crc/index.html';html=p.read_text()
html=re.sub(r'<script src="([^"]+)"></script>',lambda m:'' if m[1].startswith('https://') else '<script>'+(p.parent/m[1]).read_text()+'</script>',html)
html=re.sub(r'<link[^>]*href="../../css/style-global.css"[^>]*>',lambda m:'<style>'+(root/'css/style-global.css').read_text()+'</style>',html)
n=0
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox'])
    for w in map(int,os.getenv('PAP_WIDTHS','1054,390').split(',')):
        page=browser.new_page(viewport={'width':w,'height':1000},has_touch=w<500,is_mobile=w<500);errors=[];page.on('pageerror',lambda e:errors.append(str(e)));page.on('dialog',lambda d:d.accept());page.route('**/*',lambda r:r.abort());page.set_content(html,wait_until='domcontentloaded',timeout=20000);page.set_default_timeout(5000)
        L=page.locator;E=page.evaluate
        def check(cond,label):
            global n
            assert cond,f'{w}: {label}; JS {errors}';n+=1;print('OK',w,label,flush=True)
        def pick(el,value):
            el.click();menu=L('#papRenfoSuggestionPortal');check(menu.is_visible(),'menu visible');menu.get_by_role('button',name=value,exact=True).click();check(el.input_value()==('' if value=='— Non renseigné' else value),'valeur du champ '+value)
        for prefix,kind,ids in [('papRenfo','R',['RM-01']),('papSouplesse','SM',['SM-02']),('papEquilibre','EQ',['EQ-2-1'])]:
            L('#'+prefix+'DetailToggle').click();library=L('#'+prefix+'ExerciseLibrary')
            if not library.is_visible():L('#'+prefix+'ToggleExerciseChoice').click()
            option=library.locator('[data-pap-exercise-id="'+ids[0]+'"]')
            if not option.count():L('#'+prefix+'ToggleCatalog').click()
            option.check()
            state='prescriptionModel.renforcement' if kind=='R' else prefix+'State()'
            session=state+'.seances[0]';snap=E('JSON.stringify('+session+'.exercices)')
            warm=L('#'+prefix+'DoseWarmup');cool=L('#'+prefix+'DoseCooldown')
            if kind=='R':
                common=L('#papRenfoCommonRestRepsWrap');parts=[common.locator('[data-pap-time-part="'+part+'"]') for part in ['min','sec']]; series=L('#papRenfoCommonSeries');reps=L('#papRenfoCommonReps')
            else:
                parts=[L('#'+prefix+'V1 [data-pap-sm-dose="RestReps'+part+'"]') for part in ['Min','Sec']];series=L('#'+prefix+'DoseSeries');reps=L('#'+prefix+'DoseReps')
            for el in [warm,cool,*parts]:
                pick(el,'5');pick(el,'0');pick(el,'— Non renseigné');pick(el,'0')
            check(E('JSON.stringify('+session+'.exercices)')==snap,kind+' : dosage individuel intact avant application')
            org=E(session+('.organisation' if kind=='R' else '.dosage'));keys=('warmup','cooldown') if kind=='R' else ('Warmup','Cooldown');check(all(str(org[k])=='0' for k in keys),kind+' : zéro organisation canonique')
            for el in [series,reps]:
                el.click();check(L('#papRenfoSuggestionPortal').get_by_role('button',name='0',exact=True).count()==0,kind+' : zéro non proposé pour séries/répétitions');L('#papRenfoSuggestionPortal').get_by_role('button',name='2',exact=True).click()
            L('#'+prefix+'ApplyCommon').click()
            check(str(E(session+'.exercices[0].dosage.restReps'))=='0',kind+' : zéro effectivement appliqué aux exercices')
            if w==1054:
                warm.click();page.screenshot(path='/tmp/pap5k_'+kind+'_zero.png');page.keyboard.press('Escape')
            selected=L('#'+prefix+'SelectedList')
            if not selected.is_visible():L('#'+prefix+'ToggleSelected').click()
            selected.get_by_role('button',name=re.compile('^Adapter')).first.click()
            individual=selected.locator('[data-pap-dose-field="restReps"]') if kind=='R' else selected.locator('[data-pap-sm-individual="restRepsSec"]')
            pick(individual,'5');check(str(E(session+'.exercices[0].dosage.restReps'))=='5',kind+' : repos individuel positif')
            pick(individual,'0');check(str(E(session+'.exercices[0].dosage.restReps'))=='0',kind+' : repos individuel explicitement nul')
            pick(individual,'— Non renseigné')
            if kind!='R':pick(selected.locator('[data-pap-sm-individual="restRepsMin"]'),'— Non renseigné')
            check(E(session+'.exercices[0].dosage.restReps')=='',kind+' : absence de repos renseigné distincte de zéro')

        check(not errors,'aucune exception JS');page.close()
    browser.close()
print(f'{n}/{n} contrôles 5k OK')
