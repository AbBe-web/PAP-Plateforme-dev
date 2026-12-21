"""Recette navigateur : repli uniquement rapide, conservation des saisies."""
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
        L=lambda id:page.locator('#'+id)
        toggle=L('papQuickPastPracticeToggle')
        past=L('papQuickPastPracticeDetail')
        assert past.is_visible() and toggle.is_hidden()
        L('activities_past').fill('Natation')
        L('activity_experience_comment').fill('Activité appréciée')
        L('papQuickModeBtn').click()
        assert past.is_hidden() and toggle.is_visible()
        assert L('papQuickPastPracticeSummary').is_visible()
        assert L('niveau-container').is_visible()
        L('papQuickApDetailsToggle').click()
        assert past.is_hidden()
        toggle.click()
        assert past.is_visible() and toggle.inner_text()=='▾ Masquer'
        assert L('activities_past').input_value()=='Natation'
        assert L('activity_experience_comment').input_value()=='Activité appréciée'
        toggle.click();assert past.is_hidden()
        L('papFullModeBtn').click();assert past.is_visible() and toggle.is_hidden()
        L('papQuickModeBtn').click();assert past.is_hidden()
        L('resetConsultationBtnTop').click();L('confirmResetBtn').click()
        assert past.is_visible() and toggle.is_hidden()
        L('papQuickModeBtn').click();assert past.is_hidden() and L('papQuickPastPracticeSummary').is_hidden()
        toggle.click();assert L('activities_past').input_value()=='' and L('activity_experience_comment').input_value()==''
        assert not errors,errors
        print('OK',width)
        page.close()
    browser.close()
