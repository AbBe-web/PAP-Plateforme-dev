"""Recette en navigateur réel, avec scripts locaux et aucun appel distant."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import re, os
root=Path(__file__).resolve().parents[1]
p=root/'medecin/generateur-crc/index.html'
html=p.read_text()
html=re.sub(r'<script src="([^"]+)"></script>',lambda m:'' if m[1].startswith('https://') else '<script>'+(p.parent/m[1].split('?',1)[0]).read_text()+'</script>', html)
html=re.sub(r'<link[^>]*href="../../css/style-global.css"[^>]*>',lambda m:'<style>'+(root/'css/style-global.css').read_text()+'</style>',html)
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox'])
    for width in [1100,390]:
        page=browser.new_page(viewport={'width':width,'height':1000})
        errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.route('**/*',lambda r:r.abort())
        page.set_content(html,wait_until='domcontentloaded')
        L=lambda id:page.locator('#'+id)
        radio=lambda name,value:page.locator(f'input[name="{name}"][value="{value}"]')
        page.locator('.patho[value="hta"]').check()
        general=page.locator('details[data-pap-local-repers][data-section-id="general"]').first
        gray=general.locator('.pap-repers-count-always')
        orange=general.locator('.pap-repers-count-checks')
        assert gray.is_visible() and orange.is_visible()
        assert general.locator('.pap-cognitive-ux-clinician-check').count()==0
        orange.click()
        assert general.locator('.pap-cognitive-ux-clinician-check').is_visible()
        general.locator('.pap-repers-collapse').click()
        assert general.locator('.pap-cognitive-ux-clinician-check').count()==0
        gray.click()
        assert general.locator('.pap-cognitive-ux-list-always').is_hidden()
        orange.click()
        assert general.locator('.pap-cognitive-ux-clinician-check').is_visible()
        assert general.locator('.pap-cognitive-ux-list-always').is_hidden()
        page.evaluate('renderClinicalCognitiveAidV2()')
        assert general.locator('.pap-cognitive-ux-clinician-check').is_visible()
        assert general.locator('.pap-cognitive-ux-list-always').is_hidden()
        # global show/hide; local reopen remains available even when both lists closed
        global_toggle=page.locator('.pap-clinical-situations-toggle-button').first
        global_toggle.click()
        assert general.locator('.pap-cognitive-ux-clinician-check').is_visible()
        global_toggle.click()
        assert general.locator('.pap-cognitive-ux-clinician-check').count()==0
        assert orange.is_visible()
        assert gray.evaluate('(e)=>e.scrollWidth<=e.clientWidth+1')
        # Guided HAS ordering and conditional IMC
        L('refreshHAS').click()
        L('hasContent').get_by_role('button',name='Compléter les champs manquants').click()
        assert page.evaluate('papHasGuideCurrent')=='age_input'
        L('age_input').fill('55')
        L('age_input').press('Enter')
        assert page.evaluate('papHasGuideCurrent')=='rcv-container'
        radio('rcv','faible').check()
        assert page.evaluate('papHasGuideCurrent')=='niveau-container'
        radio('niveau_actuel','inactif').check()
        assert page.evaluate('papHasGuideCurrent')=='niveau-vise-container'
        radio('niveau_vise','eleve').check()
        assert page.evaluate('papHasGuideCurrent')=='imc_fallback'
        radio('imc_condition','>=35').click()
        assert page.locator('.patho[value="obesite"]').is_checked()
        assert page.evaluate('!papHasGuideActive')
        assert L('hasContent').get_by_text('Compléter les champs manquants').count()==0
        # The lower category clears an automatically checked box.
        radio('imc_condition','<35').click()
        assert not page.locator('.patho[value="obesite"]').is_checked()
        obesity=page.locator('.patho[value="obesite"]')
        obesity.uncheck()
        L('taille_input').fill('200')
        L('poids_input').fill('99')
        L('poids_input').press('Tab')
        assert not obesity.is_checked()
        L('poids_input').fill('100')
        L('poids_input').press('Tab')
        assert obesity.is_checked()
        obesity.uncheck()
        L('poids_input').fill('104')
        L('poids_input').press('Tab')
        assert not obesity.is_checked()
        assert not errors,errors
        print('OK',width)
        page.close()
    browser.close()
