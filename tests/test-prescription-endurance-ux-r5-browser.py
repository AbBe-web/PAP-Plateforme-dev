"""Parité des espacements et libellés R5, DOM complet local sans HTTP/PWA."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import re, os
root=Path(__file__).resolve().parents[1]; p=root/'medecin/generateur-crc/index.html'; html=p.read_text()
def replace(m):
    src=m.group(1)
    if src.startswith('https://'): return ''
    return '<script>'+ (p.parent/src).read_text()+'</script>'
html=re.sub(r'<script src="([^"]+)"></script>',replace,html)
html=re.sub(r'<link[^>]*href="../../css/style-global.css"[^>]*>',lambda m:'<style>'+(root/'css/style-global.css').read_text()+'</style>',html)
n=0
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox'])
    for w in [1360,814,740,390,320]:
        page=browser.new_page(viewport={'width':w,'height':1000},has_touch=w<500,is_mobile=w<500); errs=[]
        page.on('pageerror',lambda e:errs.append(str(e)));page.on('dialog',lambda d:d.accept());page.route('**/*',lambda r:r.abort());page.set_content(html,wait_until='domcontentloaded',timeout=20000);page.wait_for_timeout(300)
        E=page.evaluate; L=page.locator
        def check(v,label):
            global n
            assert v,f'{w}: {label} {errs}';n+=1;print('OK',w,label,flush=True)
        def box(sel): return L(sel).bounding_box()
        def fill(id,v):
            el=L('#'+id)
            if w<500 and id in ('papEnduranceFrequency','papEnduranceDuration','papEnduranceSteps'):
                el.click();L('#papRenfoSuggestionPortal button[data-pap-manual]').click()
            el.fill(v);el.press('Tab')
        def same(a,b):return abs(a['y']-b['y'])<3
        def gap(a,b):
            x,y=box(a),box(b);return y['y']-x['y']-x['height']
        en=gap('#papEnduranceV1 .pv-head','label[for=papEnduranceActivity1]')
        rn=gap('#papStrengthV19 .pv-head','label[for=papRenfoFrequency]')
        check(abs(en-rn)<1, f'espacement bandeau / titre égal: {en:g}/{rn:g}px')
        L('#papEnduranceNotesToggle').click(); L('#papRenfoDetailToggle').click()
        en=gap('label[for=papEnduranceNotes]','#papEnduranceNotes')
        rn=gap('label[for=papRenfoNotes]','#papRenfoNotes')
        check(abs(en-rn)<1 and abs(rn-4)<1, f'espacement adaptations égal: {en:g}/{rn:g}px')
        for id in ('papEnduranceNotes','papRenfoNotes'):
            check(L('label[for='+id+']').inner_text()=='Adaptations complémentaires','titre sans mention redondante '+id)
            check(box('#'+id)['height']==40,'hauteur textarea conservée '+id)
        check(not errs,'aucune exception JS');page.close()
    browser.close();print(n,'contrôles R5 OK')
