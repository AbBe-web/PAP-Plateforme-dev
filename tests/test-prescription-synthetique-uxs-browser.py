"""UX-S : géométrie et conservation du modèle, DOM complet."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import re,os
root=Path(__file__).resolve().parents[1];p=root/'medecin/generateur-crc/index.html';html=p.read_text()
html=re.sub(r'<script src="([^"]+)"></script>',lambda m:'' if m[1].startswith('https://') else '<script>'+(p.parent/m[1]).read_text()+'</script>',html)
html=re.sub(r'<link[^>]*href="../../css/style-global.css"[^>]*>',lambda m:'<style>'+(root/'css/style-global.css').read_text()+'</style>',html)
caps=Path(os.environ.get('PAP_CAPTURE_DIR','/tmp/uxsproof'));caps.mkdir(parents=True,exist_ok=True)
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
        def click(s):L(s).click()
        def fill(s,v):
            el=L(s);el.scroll_into_view_if_needed()
            if el.evaluate('e=>e.readOnly'):
                el.click();L('#papRenfoSuggestionPortal [data-pap-manual]').click()
            el.fill(str(v));el.blur()
        def snap():return E('JSON.stringify(prescriptionModel)')
        def zones():return E('prescriptionModel.renforcement.seances[0].zones')
        def zone(z):click(f'[data-pap-zone-compact="{z}"]')
        base=snap();e='#papEnduranceNotesToggle';r='#papRenfoZonesToggle';menu='#papRenfoZonesMenu'
        check(L(e).is_visible() and L('#papEnduranceNotes').is_hidden(),'adaptations E repliées')
        check(L('#papRenfoNotes').is_hidden() and L('#papRenfoZones').is_hidden() and L(r).is_visible(),'renfo S sans adaptations, menu visible')
        fields=[L(x).bounding_box() for x in ['#papRenfoFrequency','#papRenfoDuration','#papRenfoEffort',r]]
        check(max(x['height'] for x in fields)-min(x['height'] for x in fields)<1,'hauteurs identiques 4 champs')
        if w>=686:
            check(max(x['y'] for x in fields)-min(x['y'] for x in fields)<1,'4 champs alignés')
            check(max(x['width'] for x in fields)-min(x['width'] for x in fields)<1,'4 champs de même largeur')
        if w<=390:check(fields[2]['y']>fields[0]['y'],'repli étroit')
        box=L('#papStrengthV19').bounding_box();check(all(x['x']>=box['x'] and x['x']+x['width']<=box['x']+box['width']+1 for x in fields),'champs sans débordement')
        check(abs(L(e).bounding_box()['height']-L('#papEnduranceSteps').bounding_box()['height'])<1,'hauteur adaptations = pas')
        if w>=686:
            y=[L(x).bounding_box()['y'] for x in ['#papEnduranceSteps',e]];check(abs(y[0]-y[1])<1,'adaptations sur ligne pas')
            print('GEOMETRY',w,fields,L('.pe-pas-row .pv-volume').bounding_box(),flush=True)
        if w in [814,686,390,320]:
            for id in ['papEnduranceV1','papStrengthV19']:L('#'+id).screenshot(path=str(caps/f'UXS_{id}_{w}.png'))
        click('#papRenfoZonesCompact [data-pv-help]');check(L('#papRenfoHelpZones').is_visible() and snap()==base,'aide zones accessible sans mutation');page.keyboard.press('Escape')
        click(r);check(L(menu).is_visible() and snap()==base,'ouverture sans mutation')
        mb=L(menu).bounding_box();check(mb['x']>=0 and mb['x']+mb['width']<=E('document.documentElement.clientWidth')+1,'menu dans écran')
        if w in [686,390]:L(menu).screenshot(path=str(caps/f'UXS_menu_{w}.png'))
        zone('MI');zone('MS');check(set(zones())=={'MI','MS'} and 'Mb inf' in L(r).inner_text() and 'Mb sup' in L(r).inner_text(),'multi sélection réelle')
        zone('Tout');check(set(zones())=={'MI','MS','Tronc'} and L(r).get_attribute('title')=='Ensemble du corps','ensemble corps exact')
        zone('Tout');check(zones()==[],'tout désélectionner')
        zone('MI');page.keyboard.press('Escape');check(L(menu).is_hidden() and L(r).evaluate('e=>e===document.activeElement'),'fermeture clavier')
        before=snap();click('#papRenfoDetailToggle');check(L('#papRenfoZones').is_visible() and L('#papRenfoNotes').is_visible() and L(r).is_hidden() and snap()==before,'D intacte et navigation pure')
        check(L('#papRenfoZones input[value=MI]').is_checked(),'zone synchronisée D');click('#papRenfoZones label:has(input[value=Tronc])');fill('#papRenfoNotes','Adaptation renfo fictive');fill('#papRenfoFrequency',2);fill('#papRenfoDuration',20);click('#papRenfoRetainSession')
        before=snap();click('#papRenfoProgressionModeNormal');check(L('#papRenfoNotes').is_hidden() and 'Tronc' in L(r).inner_text() and snap()==before,'retour S conserve notes, zones, retenue')
        click('#papRenfoShowSummary');check('Adaptation renfo fictive' in L('#papRenfoSummary').inner_text(),'notes renfo en synthèse')
        click('#papRenfoProgressionToggle');check(L(r).is_hidden() and L(menu).is_hidden(),'menu absent en P');click('#papRenfoProgressionModeNormal');check(L(r).is_visible() and L(menu).is_hidden(),'retour S menu fermé')
        click(e);check(L('#papEnduranceNotes').is_visible(),'ouverture adaptations E');fill('#papEnduranceNotes','Adaptation endurance fictive');fill('#papEnduranceFrequency',2);fill('#papEnduranceDuration',20)
        click(e);check(L('#papEnduranceNotes').is_hidden() and '✓' in L(e).inner_text() and E('prescriptionModel.endurance.adaptations')=='Adaptation endurance fictive','repli note conservée')
        click('#papEnduranceShowSummary');check('Adaptation endurance fictive' in L('#papEnduranceSummary').inner_text(),'notes E en synthèse')
        before=snap();click('#papEnduranceDetailToggle');check(L('#papEnduranceNotes').is_visible() and L(e).is_hidden() and snap()==before,'E D intacte')
        click('#papEnduranceProgressionToggle');check(L(e).is_hidden() and L('#papEnduranceNotes').is_hidden(),'E P intact');click('#papEnduranceNormal');check(L(e).is_visible() and L('#papEnduranceNotes').is_hidden() and snap()==before,'retour E S sans mutation')
        click('#papEnduranceReset');check(L('#papEnduranceNotes').is_hidden() and '✓' not in L(e).inner_text(),'reset E')
        if w in [814,390]:
            click('#papRenfoDetailToggle');click('#papRenfoAddSession');click('#papRenfoCreateBlank');click('#papRenfoProgressionModeNormal')
            check(L(r).get_attribute('title')=='—','nouvelle séance zones vierges');click(r);zone('MS');page.keyboard.press('Escape')
            check(set(zones())=={'MI','Tronc'} and E('prescriptionModel.renforcement.seances[1].zones')==['MS'],'zones indépendantes par séance')
            click('#papRenfoSessionTabs [data-pap-session-id]:first-child');check('Mb inf' in L(r).inner_text() and 'Tronc' in L(r).inner_text(),'menu synchronisé séance active')
        click('#papRenfoResetTop');check(L(r).get_attribute('title')=='—' and L(menu).is_hidden(),'reset renfo')
        check(not errors,'aucune exception JS');page.close()
    browser.close();print(f'{n}/{n} contrôles UX-S OK')
