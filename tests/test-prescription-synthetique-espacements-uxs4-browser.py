"""UX-S4: balanced weekly-line spacing in S, preserve suspension and navigation."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import re,os
root=Path(__file__).resolve().parents[1];p=root/'medecin/generateur-crc/index.html';html=p.read_text()
html=re.sub(r'<script src="([^"]+)"></script>',lambda m:'' if m[1].startswith('https://') else '<script>'+(p.parent/m[1]).read_text()+'</script>',html)
html=re.sub(r'<link[^>]*href="../../css/style-global.css"[^>]*>',lambda m:'<style>'+(root/'css/style-global.css').read_text()+'</style>',html)
caps=Path(os.environ.get('PAP_CAPTURE_DIR','/tmp/uxs3proof'));caps.mkdir(parents=True,exist_ok=True)
n=0

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox'])
    for w in [814,740,686,650,390,320]:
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
        def click(s):L(s).click()
        def snap():return E('JSON.stringify(prescriptionModel)')
        def parent():return L('#papEnduranceWeekly').evaluate('e=>e.parentElement.parentElement.id || e.parentElement.parentElement.className')
        status='#papEnduranceSuspended';meta='#papEnduranceSuspendedMeta';vol='#papEnduranceV1 .pv-volume';label=vol+' span'
        def geom(state,renfo=False):
            v=L('#papRenfoVolume' if renfo else '#papEnduranceWeekly').bounding_box(); b=L('#papRenfoRetain' if renfo else '#papEnduranceRetain').bounding_box()
            ctl=[L('#papRenfoEssentialRow').bounding_box()] if renfo else [L(s).bounding_box() for s in ['#papEnduranceSteps','#papEnduranceNotesToggle','#papEnduranceSuspend'] if L(s).is_visible()]
            a=v['y']-max(x['y']+x['height'] for x in ctl); z=b['y']-(v['y']+v['height'])
            print('MEASURE',w,state,round(a,2),round(z,2),flush=True)
            check(abs(z-8)<1, state+' : espacement bas 8 px')
            if state=='suspendu':
                top=L(meta).bounding_box()['y']-max(x['y']+x['height'] for x in ctl)
                print('META TOP',w,top,flush=True)
                check(abs(top-4)<1,'suspension : espacement haut du bloc 4 px, y compris repli')
                if w>=686:check(abs(L(status).bounding_box()['y']-L(meta).bounding_box()['y'])<1,'suspension : texte aligné en vue large')
            if w in [686,390]:L('#papStrengthV19' if renfo else '#papEnduranceV1').screenshot(path=str(caps/f'{state}_{w}.png'))
            return a,z
        geom('vide');geom('renfo',True)
        check(L(meta).is_hidden() and 'pe-pas-row' in parent(),'normal : bilan à sa place initiale')
        fill('#papEnduranceFrequency',2);fill('#papEnduranceDuration',10);fill('#papEnduranceSteps',7000)
        check(L('#papEnduranceWeekly').inner_text()=='20 min/sem.','bilan initial exact')
        geom('actif');click('#papEnduranceSuspend');before=snap();geom('suspendu')
        check(L(status).is_visible() and parent()=='papEnduranceSuspendedMeta','suspension explicite : ligne commune')
        check(L('#papEnduranceFrequency').is_disabled() and L('#papEnduranceWeekly').inner_text()=='À préciser','FITT suspendu et bilan préservé')
        props='e=>[getComputedStyle(e).fontFamily,getComputedStyle(e).fontSize,getComputedStyle(e).color,getComputedStyle(e).fontWeight]'
        check(L(status).evaluate(props)==L(label).evaluate(props),'typographie identique')
        a,b=L(status).bounding_box(),L(label).bounding_box();print('GEOMETRY',w,a,b,flush=True)
        if w>=686:check(abs((a['y']+a['height']/2)-(b['y']+b['height']/2))<2 and b['x']>=a['x']+a['width']-1,'même ligne, ordre gauche droite')
        check(L(meta).evaluate('e=>e.scrollWidth<=e.clientWidth+1'),'aucun débordement')
        if w in [686,390]:L('#papEnduranceV1').screenshot(path=str(caps/f'suspension_{w}.png'))
        click('#papEnduranceDetailToggle');check(parent()=='papEnduranceDetailVolume' and snap()==before,'D : bilan original et modèle inchangé')
        click('#papEnduranceNormal');check(parent()=='papEnduranceSuspendedMeta' and snap()==before,'retour S : ligne commune rétablie')
        click('#papEnduranceProgressionToggle');check(L(meta).is_hidden(),'P : ligne masquée');click('#papEnduranceNormal');check(parent()=='papEnduranceSuspendedMeta' and snap()==before,'retour P vers S intact')
        click('#papEnduranceSuspend');check(L(meta).is_hidden() and 'pe-pas-row' in parent() and L('#papEnduranceFrequency').input_value()=='2' and L('#papEnduranceDuration').input_value()=='10' and L('#papEnduranceWeekly').inner_text()=='20 min/sem.','réactivation : données et disposition initiales');geom('reactive')
        click('#papEnduranceSuspend');click('#papEnduranceReset');check(L(meta).is_hidden() and 'pe-pas-row' in parent(),'reset depuis suspension')
        fill('#papRenfoFrequency',2);fill('#papRenfoDuration',20);geom('renfo_renseigne',True)
        check(L('#papRenfoVolume').inner_text()=='40 min/sem.','renfo : bilan intact')
        before=snap();click('#papRenfoDetailToggle');check(L('#papRenfoVolume').evaluate('e=>e.parentElement.previousElementSibling.id==="papRenfoDurationPanel"') and snap()==before,'renfo D : bilan après durée, modèle préservé')
        check(L('#papRenfoVolume').is_visible() and L('#papRenfoVolume').inner_text()=='40 min/sem.','renfo D : bilan visible et inchangé')
        check(L('#papRenfoVolume').evaluate('e=>e.parentElement.getBoundingClientRect().bottom<=document.querySelector("#papRenfoRetainSession").getBoundingClientRect().top+1'),'renfo D : bilan avant retenue')
        click('#papRenfoProgressionToggle');check(L('#papRenfoVolume').is_visible() and L('#papRenfoVolume').evaluate('e=>e.parentElement.previousElementSibling.id==="papRenfoDurationPanel"') and L('#papRenfoVolume').inner_text()=='40 min/sem.','renfo P : bilan initial visible après durée')
        check(snap()==before,'renfo P : navigation sans mutation')
        if w in [686,390]:L('#papRenfoSelectedPanel').screenshot(path=str(caps/f'renfo_P_bilan_{w}.png'))
        click('#papRenfoBottomDetail');check(L('#papRenfoVolume').is_visible() and L('#papRenfoVolume').evaluate('e=>e.parentElement.previousElementSibling.id==="papRenfoDurationPanel"') and snap()==before,'renfo P vers D : bilan en bas, modèle préservé')
        click('#papRenfoProgressionModeNormal');check(snap()==before,'renfo retour S sans mutation');geom('renfo_retour_s',True)
        check(not errors,'aucune exception JS');page.close()
    browser.close();print(f'{n}/{n} contrôles UX-S4 OK')
