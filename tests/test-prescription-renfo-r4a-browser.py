"""R4a : commandes communes de création haute/basse, contrôles de rendu et de conservation."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import re,os
root=Path(__file__).resolve().parents[1]
p=root/'medecin/generateur-crc/index.html'; html=p.read_text()
def replace(m):
    src=m.group(1)
    if src.startswith('https://'):return ''
    return '<script>'+(p.parent/src).read_text()+'</script>'
html=re.sub(r'<script src="([^"]+)"></script>',replace,html)
html=re.sub(r'<link[^>]*href="../../css/style-global.css"[^>]*>',lambda m:'<style>'+(root/'css/style-global.css').read_text()+'</style>',html)
n=0
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox'])
    for w in [814,390]:
        page=browser.new_page(viewport={'width':w,'height':1000},has_touch=w<500,is_mobile=w<500); errors=[]; dialogs=[]
        page.on('pageerror',lambda e:errors.append(str(e)));page.on('dialog',lambda d:(dialogs.append(d.message),d.dismiss()));page.route('**/*',lambda r:r.abort());page.set_content(html,wait_until='domcontentloaded',timeout=20000);page.wait_for_timeout(200);page.set_default_timeout(5000)
        L=page.locator; E=page.evaluate
        def check(cond,label):
            global n
            assert cond,f'{w}: {label}; JS {errors}';n+=1;print('OK',w,label,flush=True)
        def click(s):L(s).click()
        def fill(s,v):
            el=L(s)
            if el.evaluate('e=>e.readOnly'):
                el.click();L('#papRenfoSuggestionPortal [data-pap-manual]').click()
            el.fill(str(v));el.blur()
        def state():return E('JSON.stringify(prescriptionModel.renforcement)')
        def projection():return E('papRenfoProjeterPrescription(prescriptionModel.renforcement)')
        def retained():return E('prescriptionModel.renforcement.seances[0].statut')
        add='#papRenfoAddSession';bottom='#papRenfoAddSessionBottom';menu='#papRenfoCreateChoices';retain='#papRenfoRetainSession'
        check(L('#papRenfoFrequency').get_attribute('placeholder')=='—' and L('#papRenfoDuration').get_attribute('placeholder')=='—','tirets numériques en Synthétique')
        check(not L(bottom).is_visible(),'commande basse absente en Synthétique')
        click('#papRenfoDetailToggle')
        check(L(add).inner_text()=='+ Ajouter une séance','libellé haut')
        check(L(retain).inner_text()=='Retenir cette séance' and not L(bottom).is_visible(),'brouillon sans bouton bas')
        check(L('#papRenfoFrequency').input_value()=='' and L('#papRenfoDuration').input_value()=='','aucune valeur implicite')
        click('#papRenfoFrequency');check(L('#papRenfoSuggestionPortal').is_visible(),'menu fréquence préservé');page.keyboard.press('Escape')
        fill('#papRenfoFrequency',2);fill('#papRenfoDuration',20)
        click(retain);check(L(retain).inner_text()=='✓ Séance retenue' and L(bottom).is_visible(),'retenue explicite et bouton bas')
        check('pv-retained' in L(retain).get_attribute('class'),'vert existant')
        a=L(retain).bounding_box();b=L(bottom).bounding_box()
        check(b['x']>=a['x']+a['width']-1 and abs(b['y']-a['y'])<3,'bouton adjacent à droite')
        L(retain).locator('..').screenshot(path=f'/tmp/R4a_boutons_{w}.png')
        before=state();click(bottom);check(state()==before,'ouverture sans mutation')
        check(L(menu).is_visible() and L(menu).count()==1 and L(menu).locator('[data-pap-prefill-from]').count()==1,'même menu, deux choix')
        check(L(menu).evaluate('e=>e.parentNode.classList.contains("pv-session-retain")'),'menu près du bouton bas')
        L(menu).screenshot(path=f'/tmp/R4a_menu_{w}.png')
        page.keyboard.press('Escape');check(not L(menu).is_visible() and E('document.activeElement.id')=='papRenfoAddSessionBottom','Échap, focus bas')
        click(bottom);click(menu+' [data-pap-prefill-from]');check(E('prescriptionModel.renforcement.seances.length')==2,'préremplissage depuis le bas')
        check(E('prescriptionModel.renforcement.seances[0].statut')=='retenue' and E('prescriptionModel.renforcement.seances[1].statut')=='brouillon','retenue précédente conservée')
        check(L('#papRenfoSessionTabs .pv-current').evaluate('e=>{const r=e.getBoundingClientRect();return r.top>=-1&&r.bottom<=window.innerHeight+1&&document.activeElement===e}'),'nouvelle séance visible après ajout bas')
        check(L('#papRenfoFrequency').input_value()=='' and L('#papRenfoDuration').input_value()=='20','copie sélective, fréquence non copiée')
        check(not L(bottom).is_visible(),'bouton bas masqué sur nouveau brouillon')
        click(add);click('#papRenfoCreateBlank');check(E('prescriptionModel.renforcement.seances.length')==3,'ajout haut libre malgré brouillon')
        check(L('#papRenfoDuration').input_value()=='','nouvelle séance vierge')
        click('#papRenfoSessionTabs [data-pap-session-id]:first-child');check(L(bottom).is_visible(),'retour à la séance retenue')
        click(bottom);click('#papRenfoCreateBlank');check(E('prescriptionModel.renforcement.seances.length')==4,'création vierge depuis le bas')
        click('#papRenfoSessionTabs [data-pap-session-id]:first-child');fill('#papRenfoDuration',25);check(not L(bottom).is_visible(),'caducité masque bouton bas')
        click(retain);check(L(bottom).is_visible(),'nouvelle retenue restaure bouton')
        click('#papRenfoProgressionToggle');check(not L(bottom).is_visible(),'pas de bouton bas en Progressif')
        click('#papRenfoDetailToggle');check(L(bottom).is_visible(),'retour Détaillée conserve la retenue')
        # Replis existants : même état canonique, commandes haut/bas conservées.
        if L('#papRenfoToggleExerciseChoice').get_attribute('aria-expanded')=='false':click('#papRenfoToggleExerciseChoice')
        before=state();click('#papRenfoHideExerciseChoiceBottom');check(not L('#papRenfoExerciseChoiceBody').is_visible() and state()==before,'repli bas catalogue sans mutation')
        click('#papRenfoToggleExerciseChoice');check(L('#papRenfoExerciseChoiceBody').is_visible(),'réouverture catalogue')
        L('[data-pap-exercise-id="RM-01"]').check()
        fill('#papRenfoCommonSeries',2);fill('#papRenfoCommonReps',8);click('#papRenfoApplyCommon')
        check('pv-dosage-applied' in L('#papRenfoApplyCommon').get_attribute('class'),'feedback vert dosage appliqué préservé')
        if L('#papRenfoToggleSelected').get_attribute('aria-expanded')=='false':click('#papRenfoToggleSelected')
        before=state();click('#papRenfoHideSelectedBottom');check(not L('#papRenfoSelectedList').is_visible() and state()==before,'repli bas dosage sans mutation')
        click('#papRenfoToggleSelected');check(L('#papRenfoSelectedList').is_visible(),'réouverture dosage')
        check(not errors and not dialogs,'aucune exception ni popup');page.close()
    browser.close();print(f'{n}/{n} contrôles R4a OK')
