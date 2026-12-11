"""UX-S2 : géométrie des bandeaux et conservation des actes de dosage (DOM complet)."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import re,os,json
root=Path(__file__).resolve().parents[1];p=root/'medecin/generateur-crc/index.html';html=p.read_text()
html=re.sub(r'<script src="([^"]+)"></script>',lambda m:'' if m[1].startswith('https://') else '<script>'+(p.parent/m[1]).read_text()+'</script>',html)
html=re.sub(r'<link[^>]*href="../../css/style-global.css"[^>]*>',lambda m:'<style>'+(root/'css/style-global.css').read_text()+'</style>',html)
caps=Path(os.environ.get('PAP_CAPTURE_DIR','/tmp/uxs2proof'));caps.mkdir(parents=True,exist_ok=True)
baseline=os.environ.get('PAP_BASELINE')=='1';n=0
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox'])
    for w in [814,740,686,650,390,320]:
        page=browser.new_page(viewport={'width':w,'height':1000},has_touch=w<=390,is_mobile=w<=390);errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)));page.on('dialog',lambda d:d.accept());page.route('**/*',lambda r:r.abort());page.set_content(html,wait_until='domcontentloaded',timeout=20000);page.wait_for_timeout(150);page.set_default_timeout(5000)
        L=page.locator;E=page.evaluate
        def check(cond,label):
            global n
            assert cond,f'{w}: {label}; JS {errors}';n+=1;print('OK',w,label,flush=True)
        def click(s):L(s).click()
        def fill(s,v):
            el=L(s);el.scroll_into_view_if_needed()
            if el.evaluate('e=>e.readOnly'):
                el.click();L('#papRenfoSuggestionPortal [data-pap-manual]').click()
            el.fill(str(v));el.blur()
        def snap():return E('JSON.stringify(prescriptionModel)')
        def b(s):return L(s).bounding_box()
        def gap(a,c):return b(c)['y']-b(a)['y']-b(a)['height']
        def geom(state):
            page.mouse.move(0,0)  # mesurer le style normal hors survol
            sels=['#papRenfoSelectedTitle','#papRenfoToggleSelected','#papRenfoApplyCommonNear','#papRenfoSelectedTools','#papRenfoSelectedPanel .pv-selected-commandbar']
            boxes={s:b(s) for s in sels};print('GEOM',w,state,json.dumps(boxes),flush=True)
            if not baseline:
                a=boxes[sels[0]];c=boxes[sels[2]];p=boxes[sels[-1]]
                check(all(x is None or x['x']>=p['x']-1 and x['x']+x['width']<=p['x']+p['width']+1 for x in boxes.values()),state+' commandes dans bandeau')
                if w>=650:
                    if boxes[sels[3]]:
                        v=b('#papRenfoExpandAll');check(abs((a['y']+a['height']/2)-(v['y']+v['height']/2))<3,state+' titre et développer même ligne')
                    else:check(abs((a['y']+a['height']/2)-(c['y']+c['height']/2))<2,state+' titre et dosage même ligne si fermé')
                check(c['height']>=33,state+' hauteur bouton préservée')
                for selector in ['#papRenfoApplyCommon','#papRenfoApplyCommonNear']:
                    style=L(selector).evaluate('e=>[getComputedStyle(e).fontWeight,getComputedStyle(e).backgroundColor,e.classList.contains("pv-dosage-applied")]')
                    check(style[0]=='400' and style[1]==('rgb(233, 245, 235)' if style[2] else 'rgb(227, 239, 255)'),state+' police normale et fond de statut '+selector)
                    typography=L(selector).evaluate('e=>[getComputedStyle(e).fontSize,getComputedStyle(e).fontFamily]')
                    reference=L('#papRenfoToggleCatalog').evaluate('e=>[getComputedStyle(e).fontSize,getComputedStyle(e).fontFamily]')
                    check(typography==reference and typography[0]=='11px',state+' taille et police identiques au catalogue '+selector)
                if boxes[sels[3]]:check(boxes[sels[3]]['y']>=a['y']+a['height']-1 and abs(boxes[sels[3]]['y']+boxes[sels[3]]['height']/2-c['y']-c['height']/2)<2,state+' effacer et dosage ensemble sous titre')
            if w in [686,390,320]:L('#papRenfoSelectedPanel').screenshot(path=str(caps/f'{"avant" if baseline else "apres"}_{state}_{w}.png'))
        print('GAPS',w,'pas',gap('#papEnduranceFitt','.pe-pas-row'),flush=True)
        if not baseline:
            check(gap('#papEnduranceFitt','.pe-pas-row')<=4,'espacement pas réduit')
            check(abs(gap('#papEnduranceFitt','.pe-pas-row'))<1,'espacement pas final sans marge supplémentaire')
            check('💪 Renforcement musculaire 💪'==L('#papStrengthV19 .pv-head>strong').inner_text(),'titre muscles')
        click('#papRenfoDetailToggle')
        print('GAPS',w,'notes',gap('#papRenfoApplyCommon','label[for=papRenfoNotes]'),flush=True)
        if not baseline:check(gap('#papRenfoApplyCommon','label[for=papRenfoNotes]')<=4.5,'espace notes réduit')
        if w in [686,390]:L('#papRenfoSessionCard').screenshot(path=str(caps/f'{"avant" if baseline else "apres"}_notes_{w}.png'))
        if L('#papRenfoToggleSelected').get_attribute('aria-expanded')=='false':click('#papRenfoToggleSelected')
        geom('ouvert_vide');s=snap();click('#papRenfoToggleSelected');geom('ferme_vide')
        if not baseline:check(snap()==s,'repli sans mutation')
        click('#papRenfoApplyCommonNear')
        if not baseline:check('✓' not in L('#papRenfoApplyCommonNear').inner_text(),'pas de faux succès sans exercice')
        fill('#papRenfoCommonSeries',2);fill('#papRenfoCommonReps',8)
        L('#papRenfoExerciseSearch').fill('RM-01');L('[data-pap-exercise-id="RM-01"]').check()
        if L('#papRenfoToggleSelected').get_attribute('aria-expanded')=='true':click('#papRenfoToggleSelected')
        click('#papRenfoApplyCommonNear');geom('ferme_vert')
        if not baseline:
            check(all('✓ Dosage appliqué'==L(x).inner_text() for x in ['#papRenfoApplyCommon','#papRenfoApplyCommonNear']),'feedback synchronisé')
            check(E('papRenfoState().seances[0].exercices[0].dosage.reps')=='8','dosage effectivement appliqué')
        click('#papRenfoToggleSelected');geom('ouvert_vert')
        if not baseline:check(L('#papRenfoSelectedTools').is_visible() and L('#papRenfoCollapseAll').is_visible(),'commandes individuelles conservées')
        fill('#papRenfoCommonReps',10)
        if not baseline:check('✓' not in L('#papRenfoApplyCommonNear').inner_text(),'feedback révoqué après modification')
        geom('ouvert_bleu');click('#papRenfoApplyCommonNear')
        if not baseline:
            check(E('papRenfoState().seances[0].exercices[0].dosage.reps')=='10','actualisation collective réelle')
            check(not errors,'aucune exception JS')
        page.close()
    browser.close();print(f'{n}/{n} contrôles UX-S2 OK')
