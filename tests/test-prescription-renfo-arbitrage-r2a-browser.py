"""R2a, données fictives, DOM complet local. Aucun test de production/HTTP."""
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
        E("""(()=>{const r=prescriptionModel.renforcement,s=r.seances[0],v=x=>({source:'seance',valeur:String(x)});papRenfoModifierSeance(r,s.id,{frequence:v(2),duree:v(20),organisation:{format:'classique'},exercices:[{id:'RM-01',dosage:{mode:'dyn',series:'2',reps:'8',repDuration:'3',rest:'30'}}]});})()""")
        click('#papRenfoDetailToggle');click('#papRenfoSessionTabs [data-pap-session-id]');before=state();accept='[data-renfo-arbitrage="accepter"]';correct='[data-renfo-arbitrage="corriger"]'; retain='#papRenfoRetainSession'
        check(L(accept).is_visible() and L(correct).is_visible(),'arbitrage visible dans bilan initial')
        check('1 min 18 s' in L('#papRenfoDurationValues').inner_text(),'calcul exact affiché')
        check(projection()['activites']==[],'pas de dose contradictoire publiée')
        click(retain);check(state()==before and retained()=='brouillon','retenue refusée sans mutation')
        check(E('document.activeElement.dataset.renfoArbitrage')=='accepter','focus vers correction')
        click(correct);check(E('document.activeElement.id')=='papRenfoDuration','correction accessible')
        click(accept);check(retained()=='brouillon' and projection()['activites']==[],'acceptation distincte de retenue')
        check(L(accept).count()==0 and 'acceptée' in L('#papRenfoDurationReport').inner_text(),'acceptation explicite visible')
        click(retain);check(retained()=='retenue','retenue volontaire')
        check(projection()['activites'][0]['duree']['secondes']==78,'projection initiale exacte')
        check(E('prescriptionModel.renforcement.seances[0].duree.valeur')=='20','saisie initiale préservée')
        fill('#papRenfoDuration','25');check(L(accept).is_visible() and retained()=='brouillon','nouvel écart révoque la retenue')
        fill('#papRenfoDuration','20');check(L(accept).is_visible(),'ancienne acceptation non réactivée')
        fill('#papRenfoDuration','1.3');check(L(accept).count()==0,'concordance sans confirmation supplémentaire')
        click(retain);check(retained()=='retenue' and projection()['activites'][0]['duree']['secondes']==78,'concordance retenue')
        check(not E('Object.hasOwn(prescriptionModel.renforcement,"progression")'),'aucun plan créé')
        check(not errors and not dialogs,'aucune exception ni popup');page.close()
    browser.close();print(f'{n}/{n} contrôles R2a OK')
