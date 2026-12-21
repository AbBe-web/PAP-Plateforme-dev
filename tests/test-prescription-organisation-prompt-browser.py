"""Contrôle réel du clic sur le champ neutralisé et de l'aide dans R/SM/EQ."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import re, os
root=Path(__file__).resolve().parents[1]
p=root/'medecin/generateur-crc/index.html'
html=p.read_text()
html=re.sub(r'<script src="([^"]+)"></script>',lambda m:'' if m[1].startswith('https://') else '<script>'+(p.parent/m[1]).read_text()+'</script>',html)
html=re.sub(r'<link[^>]*href="../../css/style-global.css"[^>]*>',lambda m:'<style>'+(root/'css/style-global.css').read_text()+'</style>',html)
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox'])
    for width in [1100,686,390]:
        for prefix,rounds,successive,circuit in [('papRenfo','Rounds','classique','circuit_enchaine'),('papSouplesse','Tours','successive','circuit'),('papEquilibre','Tours','successive','circuit')]:
            page=browser.new_page(viewport={'width':width,'height':1000})
            errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
            page.route('**/*',lambda r:r.abort())
            page.set_content(html,wait_until='domcontentloaded')
            L=lambda suffix:page.locator('#'+prefix+suffix)
            L('DetailToggle').click()
            org=L('DoseFormat');wrap=L(rounds+'Wrap');field=L('Dose'+rounds)
            assert org.input_value()=='' and field.is_disabled()
            assert org.get_attribute('data-pap-organisation-needed') is None
            field.scroll_into_view_if_needed()
            b=field.bounding_box();page.mouse.click(b['x']+b['width']/2,b['y']+b['height']/2)
            assert org.get_attribute('data-pap-organisation-needed') is not None
            assert org.evaluate("e=>getComputedStyle(e).backgroundColor")=='rgb(255, 237, 207)'
            assert org.input_value()==''
            org.select_option(successive)
            assert org.get_attribute('data-pap-organisation-needed') is None
            assert 'Récup. entre séries' in L('RestSeriesLabel').inner_text()
            assert L('RestSeriesWrap').locator('button.pv-assist').is_visible()
            org.select_option(circuit)
            assert org.get_attribute('data-pap-organisation-needed') is None
            assert 'Repos entre séries' in L('RestSeriesLabel').inner_text()
            org.select_option('')
            assert org.get_attribute('data-pap-organisation-needed') is None
            wrap.focus();wrap.press('Enter')
            assert org.get_attribute('data-pap-organisation-needed') is not None
            assert not errors,errors
            print('OK',width,prefix,flush=True)
            page.close()
    browser.close()
