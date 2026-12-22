"""Recette navigateur section 4 : présentation, parcours motivationnel et persistance."""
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
    for width in [1100,686,390]:
        page=browser.new_page(viewport={'width':width,'height':1000})
        errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.route('**/*',lambda r:r.abort())
        page.set_content(html,wait_until='domcontentloaded')
        L=lambda id:page.locator('#'+id)
        radio=lambda name,value:page.locator(f'input[name="{name}"][value="{value}"]')
        hours=L('papSedentariteHoursRow')
        field=hours.locator('.pap-sedentary-duration')
        assert field.is_visible() and hours.locator('input').is_hidden()
        assert hours.evaluate('e=>getComputedStyle(e).flexDirection')=='row'
        assert 28<=L('papSedHeures').bounding_box()['height']<=32
        if width>=686:
            label=hours.locator('span').first.bounding_box()
            assert field.bounding_box()['x']>=label['x']+label['width']
            assert abs(field.bounding_box()['y']+field.bounding_box()['height']/2-label['y']-label['height']/2)<3
        assert L('papSedHeures').input_value()==''
        L('papSedHeures').select_option('8')
        L('papSedMinutes').select_option('30')
        assert hours.locator('input').input_value()=='8.5'
        assert radio('sedentaire','sedentaire').is_checked()
        assert L('papSedMinutes').locator('option').evaluate_all('(es)=>es.map(e=>e.value)')==['0','15','30','45']
        page.evaluate("papSedAssisesSet('7:20')")
        assert L('papSedMinutes').input_value()=='20'
        L('papSedHeures').select_option('12')
        assert hours.locator('input').input_value()=='12' and L('papSedMinutes').is_disabled()
        L('papSedHeures').select_option('>12')
        assert hours.locator('input').input_value()=='>12' and L('papSedMinutes').is_disabled()
        assert radio('sedentaire','sedentaire').is_checked()
        page.evaluate('papSedAssisesSet(13.5)')
        assert L('papSedHeures').input_value()=='>12' and hours.locator('input').input_value()=='13.5'
        page.evaluate('papSedAssisesSet(null)')
        assert L('papSedHeures').input_value()==''
        for id in ['activities_past','activities_current','activity_experience_comment','current_activity_experience_comment']:
            assert L(id).evaluate('e=>getComputedStyle(e).fontSize')=='13px'
        for id in ['activity_experience_comment','current_activity_experience_comment']:
            assert L(id).get_attribute('rows')=='2'
            assert L(id).evaluate('e=>getComputedStyle(e).resize')=='vertical'
        assert L('activities_past_competition').is_hidden()
        page.locator('#papQuickModeBtn').click()
        radio('niveau_actuel','inactif').check()
        assert hours.is_hidden() and L('inactif-subgroup').is_hidden()
        toggle=L('papQuickApDetailsToggle')
        toggle.click()
        assert hours.is_visible() and L('inactif-subgroup').is_visible()
        assert L('month-subgroup').is_hidden()
        assert L('papQuickPastPracticeDetail').is_hidden()
        radio('augmentation_deja_engagee','non').check()
        assert L('month-subgroup').is_visible()
        radio('ap_envisagee','non').check()
        assert L('sixmois-subgroup').is_visible()
        radio('ap_6_mois','oui').check()
        stage=page.evaluate('getStadeMotivation()')
        assert stage
        toggle.click()
        assert L('inactif-subgroup').is_hidden() and hours.is_hidden()
        assert page.evaluate('getStadeMotivation()')==stage
        toggle.click()
        assert L('sixmois-subgroup').is_visible() and radio('ap_6_mois','oui').is_checked()
        assert page.evaluate('getStadeMotivation()')==stage
        radio('niveau_actuel','actif').check()
        assert L('actif-subgroup').is_visible() and L('inactif-subgroup').is_hidden()
        radio('actif_depuis','plus_6_mois').check()
        stage=page.evaluate('getStadeMotivation()')
        toggle.click()
        assert L('actif-subgroup').is_hidden()
        L('papFullModeBtn').click()
        assert L('actif-subgroup').is_visible() and hours.is_visible()
        assert page.evaluate('getStadeMotivation()')==stage
        assert not errors,errors
        print('OK',width)
        page.close()
    browser.close()
