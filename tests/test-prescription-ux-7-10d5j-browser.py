"""5j : durée compacte, alerte minimale unique et saisie numérique Endurance."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import re,os
root=Path(__file__).resolve().parents[1];p=root/'medecin/generateur-crc/index.html';html=p.read_text()
html=re.sub(r'<script src="([^"]+)"></script>',lambda m:'' if m[1].startswith('https://') else '<script>'+(p.parent/m[1]).read_text()+'</script>',html)
html=re.sub(r'<link[^>]*href="../../css/style-global.css"[^>]*>',lambda m:'<style>'+(root/'css/style-global.css').read_text()+'</style>',html)
n=0;caps=Path(os.environ.get('PAP_CAPTURE_DIR','/tmp/pap5j_caps/final'));caps.mkdir(parents=True,exist_ok=True)
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox'])
    for w in map(int,os.getenv('PAP_WIDTHS','1054,814,390,320').split(',')):
        page=browser.new_page(viewport={'width':w,'height':1000});errors=[];page.on('pageerror',lambda e:errors.append(str(e)));page.on('dialog',lambda d:d.accept());page.route('**/*',lambda r:r.abort());page.set_content(html,wait_until='domcontentloaded',timeout=20000);page.set_default_timeout(5000)
        L=page.locator;E=page.evaluate
        def check(cond,label):
            global n
            assert cond,f'{w}: {label}; JS {errors}';n+=1;print('OK',w,label,flush=True)
        def click(s):L(s).click()
        E("""(()=>{const r=prescriptionModel.renforcement,s=r.seances[0],v=x=>({source:'seance',valeur:String(x)}),ids=['RM-01','RM-04','RM-06','RM-15','RM-17','RM-20','RM-24','RM-32','RM-33','RM-35'];papRenfoModifierSeance(r,s.id,{frequence:v(2),duree:v(20),organisation:{format:'classique',restEx:'20',warmup:'5',cooldown:'5'},exercices:ids.map((id,i)=>({id,dosage:{mode:['RM-32','RM-35'].includes(id)?'iso_repete':'dyn',series:'2',reps:'2',hold:['RM-32','RM-35'].includes(id)?'10':'',repDuration:'',rest:i?'60':'120',restReps:''}}))});})()""")
        click('#papRenfoDetailToggle');click('#papRenfoSessionTabs [data-pap-session-id]');report=L('#papRenfoDurationReport');notice=report.locator('.pv-duration-notice');detail=report.locator('details summary')
        check(report.locator('.pv-duration-alert').count()==1 and '24 min' in notice.inner_text() and '+7 min 36 s' in notice.inner_text(),'R : alerte unique, écart et borne conservés')
        check(notice.evaluate('e=>[getComputedStyle(e).fontSize,getComputedStyle(e).color]')==['11px','rgb(166, 75, 8)'],'R : orange compact')
        check(report.locator('[data-renfo-arbitrage="souhaitee"]').count()==0,'R : durée impossible non retenable')
        check(report.evaluate('e=>e.scrollWidth<=e.clientWidth+1'),'R : bilan sans débordement')
        if w==1054:L('#papRenfoDurationPanel').screenshot(path=str(caps/'R_alerte_unique.png'))
        # Un budget compatible, puis retenir la durée issue du calcul ; conserver les commandes alternatives.
        dur=L('#papRenfoDuration');dur.fill('30');dur.blur();report.locator('[data-renfo-arbitrage="accepter"]').click();click('#papRenfoRetainSession')
        check('Durée estimée retenue' in notice.inner_text() and report.locator('[data-renfo-arbitrage="souhaitee"]').is_visible(),'R : retenue estimative, autre arbitrage accessible')
        check(report.locator('.pv-duration-bottom > .pe-arbitrage').count()==1,'R : commandes dans la même disposition flexible')
        if w>=814:
            a,b,c=notice.bounding_box(),detail.bounding_box(),report.locator('.pe-arbitrage').bounding_box()
            check(abs(a['y']+a['height']/2-b['y']-b['height']/2)<3 and abs(a['y']+a['height']/2-c['y']-c['height']/2)<4,'R : statut, détail et commandes sur une ligne si place')
            check(b['x']>=a['x']+a['width']-1 and b['x']-(a['x']+a['width'])<15,'R : détail proche du statut')
        if w==1054:L('#papRenfoDurationPanel').screenshot(path=str(caps/'R_arbitrage_retenu.png'))
        before=E('JSON.stringify(prescriptionModel.renforcement)');detail.click();check(report.locator('details').evaluate('e=>e.open'),'R : détail accessible');check(E('JSON.stringify(prescriptionModel.renforcement)')==before,'R : détail sans mutation');detail.click()
        # Endurance : saisie réelle d'un bloc continu, Entrée termine la saisie sans retenue.
        for sel,value in [('#papEnduranceFrequency','3'),('#papEnduranceDuration','30')]:
            L(sel).fill(value);L(sel).blur()
        click('#papEnduranceDetailToggle');base='#papEnduranceDetailBody ';block=base+'[data-pe-block-card] '
        inp=L('#pe-session-echauffement');inp.fill('5');page.keyboard.press('Enter')
        check(inp.evaluate('e=>document.activeElement!==e'),'E : Entrée libère le champ numérique');check(L('#papRenfoSuggestionPortal').is_hidden(),'E : menu fermé');check(E('String(prescriptionModel.endurance.seances[0].echauffement)')=='5','E : valeur effective prise en compte');check(not E('papEnduranceEstRetenue(prescriptionModel.endurance.seances[0])'),'E : aucune retenue automatique')
        check(not errors,'aucune exception JS');page.close()
    browser.close()
print(f'{n}/{n} contrôles 5j OK')
