"""Contrôle du rendu réel du lot compacité à trois largeurs, en consultation complète et rapide."""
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
        def metrics():
            return page.evaluate("""() => {
              const e=s=>document.querySelector(s), b=s=>e(s).getBoundingClientRect(), c=s=>getComputedStyle(e(s));
              return {
                grid:b('.pathologies-grid').height,
                cols:c('.pathologies-grid').gridTemplateColumns, colgap:c('.pathologies-grid').columnGap,
                font:c('.pathologies-grid label').fontSize, boxWidth:b('.pathologies-grid input').width,
                titleSpace:c('.pathologies-grid strong').marginBottom,
                context:b('#papMedicalContextSection').height, treatment:b('#traitementsActuels').height,
                testGap:b('.pap-physical-tests-heading').top-b('#niveau-vise-container').bottom,
                careGap:c('label:has(> input[name="consultation_ap"])').marginTop
              }
            }""")
        page.evaluate("""() => {document.querySelector('#papConsultationP19Lot1UxStyles').sheet.disabled=true;document.querySelector('#traitementsActuels').rows=5}""")
        for quick in [False,True]:
            if quick:
                L('#papQuickModeBtn').click()
                if not L('#traitementsActuels').is_visible(): L('#papQuickTreatmentsToggle').click()
                if L('#niveau-vise-container').is_hidden(): L('#papQuickApDetailsToggle').click()
            after=metrics()
            page.evaluate("""() => {document.querySelector('#papConsultationCompactUxStyles').sheet.disabled=true;document.querySelector('#traitementsActuels').rows=6}""")
            before=metrics()
            page.evaluate("""() => {document.querySelector('#papConsultationCompactUxStyles').sheet.disabled=false;document.querySelector('#traitementsActuels').rows=5}""")
            assert after['grid']<before['grid'], (width,quick,before,after)
            assert after['context']<before['context'], (width,quick)
            assert after['treatment']<before['treatment'], (width,quick)
            assert 0<=after['testGap']<before['testGap'], (width,quick,before,after)
            for k in ['cols','colgap','font','boxWidth']: assert before[k]==after[k], (width,quick,k)
            assert after['titleSpace']=='3px'
            assert after['careGap']=='3px'
            L('input.patho[value="hta"]').check()
            assert L('input.patho[value="hta"]').is_checked()
            L('input.patho[value="hta"]').uncheck()
            L('#traitementsActuels').fill('Traitement exemple')
            L('#physicalTestsToggleButton').click()
            assert L('#physicalTestsToggleButton').get_attribute('aria-expanded')=='true'
            L('#physicalTestsToggleButton').click()
            assert L('#traitementsActuels').input_value()=='Traitement exemple'
        assert not errors,errors
        print('OK',width)
        page.close()
    browser.close()
