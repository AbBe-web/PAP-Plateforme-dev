"""Contrôle comparé de la compacité orientation/objectifs et de la sélection en navigateur."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import re, os
root=Path(__file__).resolve().parents[1]
p=root/'medecin/generateur-crc/index.html'
html=p.read_text()
html=re.sub(r'<script src="([^"]+)"></script>',lambda m:'' if m[1].startswith('https://') else '<script>'+(p.parent/m[1]).read_text()+'</script>', html)
html=re.sub(r'<link[^>]*href="../../css/style-global.css"[^>]*>',lambda m:'<style>'+(root/'css/style-global.css').read_text()+'</style>',html)
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox'])
    for width in [1100,686,390]:
        page=browser.new_page(viewport={'width':width,'height':1000})
        errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.route('**/*',lambda r:r.abort())
        page.set_content(html,wait_until='domcontentloaded')
        L=page.locator
        card=L('#papOrientationRetainedCard')
        def metrics():
            return page.evaluate("""() => {
              const e=s=>document.querySelector(s), b=s=>e(s).getBoundingClientRect(), c=s=>getComputedStyle(e(s));
              const input='#papOrientationRetainedCard input[name="orientation_framework"]';
              const first='label:has(> input[name="objectif_ap"][value="augmenter_ap"])';
              const last='label:has(> input[name="objectif_ap"][value="progresser_recommandations"])';
              return {height:b('#papOrientationRetainedCard').height, objectives:b(last).bottom-b(first).top,
                font:c(input).fontSize, box:b(input).width, left:c('#papOrientationRetainedCard > div > div:has(>label>input[name="orientation_ap"])').paddingLeft};
            }""")
        css=L('#papConsultationCompactUxStyles')
        original=css.text_content()
        marker='/* Cadre de pratique retenu : marges seules'
        assert marker in original
        page.evaluate("() => {document.querySelector('#papConsultationP19Lot1UxStyles').sheet.disabled=true}")
        for quick in [False,True]:
            if quick:
                L('#papQuickModeBtn').click()
                # Comparer la vue historique sur les controles desormais depliables.
                if L('#orientation_ap_subgroup').is_hidden(): L('#orientationApaToggleButton').click()
                if L('#papP20GeneralObjectivesDetail').is_hidden(): L('#papP20GeneralObjectivesToggle').click()
            assert card.is_visible()
            new=metrics()
            css.evaluate('(e,s)=>e.textContent=s',original.split(marker)[0])
            old=metrics()
            css.evaluate('(e,s)=>e.textContent=s',original)
            assert new['height']<old['height'], (width,quick,new,old)
            assert new['objectives']<old['objectives'], (width,quick,new,old)
            for k in ['font','box','left']: assert new[k]==old[k]
            level=L('input[name="orientation_framework"][value="rehabilitation"]')
            kine=L('input[name="orientation_ap"][value="kine"]')
            kine.check()
            assert level.is_checked()
            L('input[name="orientation_framework"][value="apa"]').check()
            toggle=L('#orientationApaToggleButton')
            toggle.click()
            assert kine.is_checked() and level.is_checked()
            toggle.click()
            assert kine.is_checked() and L('input[name="orientation_framework"][value="apa"]').is_checked()
            kine.uncheck()
            level.uncheck()
            L('input[name="orientation_framework"][value="apa"]').uncheck()
        assert not errors,errors
        print('OK',width)
        page.close()
    browser.close()
