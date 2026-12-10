"""UX-S3: group suspension and weekly volume only in suspended S; preserve D/P and model."""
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
    for w in [814,686,390,320]:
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
        check(L(meta).is_hidden() and 'pe-pas-row' in parent(),'normal : bilan à sa place initiale')
        fill('#papEnduranceFrequency',2);fill('#papEnduranceDuration',10);fill('#papEnduranceSteps',7000)
        check(L('#papEnduranceWeekly').inner_text()=='20 min/sem.','bilan initial exact')
        click('#papEnduranceSuspend');before=snap()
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
        click('#papEnduranceSuspend');check(L(meta).is_hidden() and 'pe-pas-row' in parent() and L('#papEnduranceFrequency').input_value()=='2' and L('#papEnduranceDuration').input_value()=='10' and L('#papEnduranceWeekly').inner_text()=='20 min/sem.','réactivation : données et disposition initiales')
        click('#papEnduranceSuspend');click('#papEnduranceReset');check(L(meta).is_hidden() and 'pe-pas-row' in parent(),'reset depuis suspension')
        check(not errors,'aucune exception JS');page.close()
    browser.close();print(f'{n}/{n} contrôles UX-S3 OK')
