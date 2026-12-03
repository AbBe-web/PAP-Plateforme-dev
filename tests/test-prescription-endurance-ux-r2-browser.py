"""DOM PAP complet inliné : contrôles de parité visuelle et du portail partagé. Pas HTTP/PWA."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import re,os
root=Path(__file__).resolve().parents[1]; p=root/'medecin/generateur-crc/index.html'; html=p.read_text()
def replace(m):
    src=m.group(1)
    if src.startswith('https://'): return ''
    return '<script>'+ (p.parent/src).read_text()+'</script>'
html=re.sub(r'<script src="([^"]+)"></script>',replace,html)
html=re.sub(r'<link[^>]*href="../../css/style-global.css"[^>]*>',lambda m:'<style>'+(root/'css/style-global.css').read_text()+'</style>',html)
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox']); n=0
    for w in [1360,390]:
        page=browser.new_page(viewport={'width':w,'height':900},has_touch=w<500,is_mobile=w<500); errs=[];page.on('pageerror',lambda e:errs.append(str(e)));page.on('dialog',lambda d:d.accept());page.route('**/*',lambda r:r.abort());page.set_content(html,wait_until='domcontentloaded',timeout=20000);page.wait_for_timeout(300)
        E=page.evaluate; L=page.locator
        def check(v,label):
            global n
            assert v,f'{w}: {label} {errs}';n+=1;print('OK',w,label,flush=True)
        def choose(id,value):
            a=L('#'+id); a.scroll_into_view_if_needed();a.click();L('#papRenfoSuggestionPortal button').get_by_text(value,exact=True).click() if False else L('#papRenfoSuggestionPortal button').filter(has_text=re.compile('^'+re.escape(value)+'$')).click()
            check(a.input_value()==value,id+' '+value+' menu')
        check(E("document.querySelectorAll('#papRenfoSuggestionPortal').length===1"),'portail unique')
        check(L('#papEnduranceDetailToggle').is_disabled() and L('#papEnduranceProgressionToggle').is_disabled(),'navigation visible, vues non implémentées désactivées')
        for a,b in [('#papEnduranceNormal','#papRenfoProgressionModeNormal'),('#papEnduranceWeekly','#papRenfoVolume'),('#papEnduranceV1 .pv-volume span','#papStrengthV19 .pv-volume span')]:
            keys=['fontSize','fontWeight','color','lineHeight']; style=lambda sel:E('([s,k])=>k.map(x=>getComputedStyle(document.querySelector(s))[x])',[sel,keys]);check(style(a)==style(b),'parité styles '+a)
        check(E("(()=>{let a=document.querySelector('#papEnduranceActivity1').getBoundingClientRect(),b=document.querySelector('#papEnduranceAdd').getBoundingClientRect();return Math.abs(a.top-b.top)<2&&b.left>=a.right-1})()"),'Ajouter sur même ligne')
        choose('papEnduranceActivity1','Marche')
        check(E("papEnduranceActivites(prescriptionModel.endurance)[0]==='Marche'"),'menu activité écrit canonique')
        L('#papEnduranceAdd').click(); a=L('#papEnduranceActivities input').nth(1);a.click();L('#papRenfoSuggestionPortal button').filter(has_text=re.compile('^Vélo$')).click();check(a.input_value()=='Vélo','2e activité menu')
        L('#papEnduranceRelation').focus(); L('#papEnduranceRelation').press('Home'); L('#papEnduranceRelation').press('ArrowDown'); L('#papEnduranceRelation').press('ArrowDown')
        choose('papEnduranceFrequency','3');choose('papEnduranceDuration','30');choose('papEnduranceSteps','6000')
        check('90 min/sem.'==L('#papEnduranceWeekly').inner_text(),'calcul 90 sans pas ajoutés')
        check(E('papEnduranceProjeterPrescription(prescriptionModel.endurance).activites.length===2'),'FITT et pas projetés depuis menus')
        snap=E('JSON.stringify(prescriptionModel.endurance)');choose('papRenfoFrequency','2');choose('papRenfoDuration','20');check(E('JSON.stringify(prescriptionModel.endurance)')==snap,'menus Renfo sans mutation Endurance')
        # Autre valeur numérique : saisie libre après geste explicite sur tactile.
        field=L('#papEnduranceDuration');field.click()
        if w<500: L('#papRenfoSuggestionPortal button[data-pap-manual]').click()
        field.fill('37');field.press('Tab');check(E('prescriptionModel.endurance.seances[0].duree')=='37','saisie libre conservée')
        # Les commandes principales de la même carte utilisent les styles Renfo.
        for a,b in [('#papEnduranceRetain','#papRenfoRetain'),('#papEnduranceShowSummary','#papRenfoShowSummary')]:
            keys=['fontSize','fontWeight','color','lineHeight','height','backgroundColor','borderRadius','paddingTop','paddingBottom'];check(style(a)==style(b),'parité commandes '+a)
        state=E('JSON.stringify(prescriptionModel.endurance)')
        L('#papEnduranceShowSummary').click();check(L('#papEnduranceSummary').is_visible() and '37 min/séance' in L('#papEnduranceSummaryText').inner_text(),'synthèse ouverte et dose correcte')
        check(E('JSON.stringify(prescriptionModel.endurance)')==state,'ouverture sans mutation')
        L('#papEnduranceHideSummary').click();check(not L('#papEnduranceSummary').is_visible(),'masquage synthèse')
        L('#papEnduranceRetain').click();check(L('#papEnduranceSummary').is_visible() and E("document.querySelector('#papEnduranceRetain').classList.contains('pv-retained')"),'retenue confirmation verte et ouverture synthèse')
        field.click()
        if w<500: L('#papRenfoSuggestionPortal button[data-pap-manual]').click()
        field.fill('38');field.press('Tab');check(not E("document.querySelector('#papEnduranceRetain').classList.contains('pv-retained')") and '38 min/séance' in L('#papEnduranceSummaryText').inner_text(),'modification invalide confirmation et actualise synthèse')
        L('#papEnduranceCopySummary').click();page.wait_for_timeout(150);check(bool(L('#papEnduranceCopyStatus').inner_text()),'copie : résultat ou repli explicite')
        L('#papEnduranceReset').click();check(not L('#papEnduranceSummary').is_visible() and not E("document.querySelector('#papEnduranceRetain').classList.contains('pv-retained')"),'reset efface confirmation et ferme synthèse')
        check(not errs,'aucune exception JS');page.close()
    browser.close();print(n,'contrôles UX r3 OK')
