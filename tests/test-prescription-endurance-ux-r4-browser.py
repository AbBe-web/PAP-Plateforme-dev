"""Parité R3 et ajustements de compacité R4, DOM complet local sans HTTP/PWA."""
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
        snap=E('JSON.stringify(prescriptionModel.renforcement)')
        check(not L('#papEnduranceSuspendWrap').is_visible(),'commande et i absents sans pas')
        fill('papEnduranceActivity1','Marche');fill('papEnduranceFrequency','2');fill('papEnduranceDuration','20')
        check(not L('#papEnduranceSuspend').is_visible(),'FITT seul sans commande de suspension')
        fill('papEnduranceSteps','0');check(not L('#papEnduranceSuspend').is_visible(),'pas invalide ne permet pas suspension')
        fill('papEnduranceSteps','4000');check(L('#papEnduranceSuspend').is_visible() and L('#papEnduranceSuspendInfo').is_visible(),'pas valide affiche commande et i')
        a,b,i=map(box,['#papEnduranceSteps','#papEnduranceSuspend','#papEnduranceSuspendInfo'])
        if w>=740:
            check(same(a,b) and 0<=b['x']-a['x']-a['width']<=12,'pas et suspension adjacents même ligne')
            check(i['x']>=b['x']+b['width']-1,'i immédiatement à droite')
            v=box('#papEnduranceV1 .pv-volume');check(v['x']>=i['x']+i['width']+10,'bilan distinct du groupe pas')
        check(L('#papEnduranceWeekly').inner_text()=='40 min/sem.','bilan indépendant des pas')
        before=E('JSON.stringify(prescriptionModel.endurance)'); L('#papEnduranceSuspendInfo').click()
        check(L('#papEnduranceHelpSuspend').is_visible() and E('JSON.stringify(prescriptionModel.endurance)')==before,'aide partagée sans mutation')
        page.keyboard.press('Escape');check(not L('#papEnduranceHelpSuspend').is_visible(),'fermeture aide Échap')
        L('#papEnduranceAdd').click();L('#papEnduranceActivities input').nth(1).fill('Vélo')
        acts=L('#papEnduranceActivities input'); a=acts.nth(0).bounding_box(); b=acts.nth(1).bounding_box();rel=box('#papEnduranceRelation')
        print('GEOMETRIE',w,'carte',box('#papEnduranceV1')['width'],'activités',a,b,'relation',rel,flush=True)
        if w>=740:
            check(same(a,b) and b['x']>a['x'],'Marche et Vélo sur une ligne')
            check(same(b,rel) and rel['x']>b['x'],'relation sur la ligne des activités')
        add=box('#papEnduranceAdd');check(same(b,add) and add['x']>b['x'],'Ajouter sur la dernière activité')
        L('#papEnduranceRelation').focus(); L('#papEnduranceRelation').press('End');check(L('#papEnduranceWeekly').inner_text()=='40 min/sem.','volume non dupliqué')
        if w==814: L('#papEnduranceV1').screenshot(path='/tmp/pap-r4-814.png')
        L('#papEnduranceSuspend').click();check(L('#papEnduranceFrequency').is_disabled(),'suspension explicite')
        fill('papEnduranceSteps','');check(L('#papEnduranceSuspend').is_visible() and L('#papEnduranceSuspend').inner_text()=='Réactiver les séances' and E('papEnduranceProjeterPrescription(prescriptionModel.endurance).activites.length===0'),'pas effacés : pas de prescription fantôme ni réactivation implicite')
        L('#papEnduranceSuspend').click();check(L('#papEnduranceFrequency').input_value()=='2' and not L('#papEnduranceSuspendWrap').is_visible(),'réactivation conserve FITT et masque commande sans pas')
        L('#papEnduranceActivities button[data-remove-activity]').last.click();check(not L('#papEnduranceRelationWrap').is_visible() and not E("document.querySelector('#papEnduranceV1 .pe-grid').classList.contains('pe-multi')"),'retour grille une activité')
        check(E('JSON.stringify(prescriptionModel.renforcement)')==snap,'Renforcement intact')
        check(E("(()=>{let h=document.getElementById('papEnduranceV1');return h.scrollWidth<=h.clientWidth+1})()"),'aucun débordement horizontal carte')
        check(not errs,'aucune exception JS');page.close()
    browser.close();print(n,'contrôles R4 OK')
