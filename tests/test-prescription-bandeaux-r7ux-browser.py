"""R7-UX: DOM complet, largeur commune, commandes et protections préservées."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import re,os
root=Path(__file__).resolve().parents[1]
p=root/'medecin/generateur-crc/index.html';html=p.read_text()
html=re.sub(r'<script src="([^"]+)"></script>',lambda m:'' if m[1].startswith('https://') else '<script>'+(p.parent/m[1]).read_text()+'</script>',html)
html=re.sub(r'<link[^>]*href="../../css/style-global.css"[^>]*>',lambda m:'<style>'+(root/'css/style-global.css').read_text()+'</style>',html)
caps=Path(os.environ.get('PAP_CAPTURE_DIR','/tmp'));caps.mkdir(parents=True,exist_ok=True)
n=0
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox'])
    for w in [814,740,686,650,390,320]:
        page=browser.new_page(viewport={'width':w,'height':1000},has_touch=w<=390,is_mobile=w<=390);errors=[];dialogs=[]
        page.on('pageerror',lambda e:errors.append(str(e)));page.on('dialog',lambda d:(dialogs.append(d.message),d.dismiss()));page.route('**/*',lambda r:r.abort());page.set_content(html,wait_until='domcontentloaded',timeout=20000);page.wait_for_timeout(150);page.set_default_timeout(6000)
        L=page.locator;E=page.evaluate
        def check(cond,label):
            global n
            assert cond,f'{w}: {label}; JS {errors}';n+=1;print('OK',w,label,flush=True)
        initial=E('JSON.stringify(prescriptionModel)')
        for host,normal,detail,prog,reset,exclude,helpid,full in [('#papEnduranceV1','papEnduranceNormal','papEnduranceDetailToggle','papEnduranceProgressionToggle','papEnduranceReset','papEnduranceExclude','papEnduranceHelpDeactivate','Réinitialiser l’endurance'),('#papStrengthV19','papRenfoProgressionModeNormal','papRenfoDetailToggle','papRenfoProgressionToggle','papRenfoResetTop','papRenfoDeactivate','papRenfoHelpDeactivate','Réinitialiser le renforcement')]:
            h=L(host+' .pv-head');r=L('#'+reset);x=L('#'+exclude);i=L(f'[data-pv-help="{helpid}"]')
            check(r.inner_text()=='Réinitialiser' and r.get_attribute('aria-label')==full and r.get_attribute('title')==full,host+' libellé et accessibilité')
            for k,view in enumerate([normal,detail,prog,normal]):
                if k:L('#'+view).click()
                g=h.evaluate('''e=>{const a=e.querySelector('.pv-main-views'),b=e.querySelector('.pv-main-actions'),r=e.getBoundingClientRect();return {ay:a.getBoundingClientRect().top,by:b.getBoundingClientRect().top,width:r.width,contained:[...e.querySelectorAll('button')].every(x=>{const z=x.getBoundingClientRect();return z.left>=r.left-1&&z.right<=r.right+1&&z.width>0&&z.height>0})}}''')
                check(g['contained'],host+' commandes sans débordement '+view)
                if w>=686:check(abs(g['ay']-g['by'])<1.5,host+' une seule ligne '+view)
                if w<=390:check(r.bounding_box()['height']>=34 and x.bounding_box()['height']>=(40 if host=='#papStrengthV19' else 34),host+' hauteur tactile '+view)
            check(abs(i.bounding_box()['x']-(x.bounding_box()['x']+x.bounding_box()['width']))<=4,host+' aide rapprochée sans chevauchement')
            if w in [740,686,390]:h.screenshot(path=str(caps/f'R7ux_{host[1:]}_{w}.png'))
            i.click();check(L('#'+helpid).is_visible(),host+' aide accessible');page.keyboard.press('Escape')
        check(E('JSON.stringify(prescriptionModel)')==initial,'navigation et aide sans mutation')
        if w in [740,390]:
            E("""(()=>{const r=prescriptionModel.renforcement,a=r.seances[0],v=x=>({source:'seance',valeur:String(x)});papRenfoModifierSeance(r,a.id,{frequence:v(2),duree:v(20)});papRenfoRetenirSeance(r,a.id);papEnduranceModifierSynthese(prescriptionModel.endurance,'frequence','2');papEnduranceModifierSynthese(prescriptionModel.endurance,'duree','20');})()""")
            before=E('JSON.stringify(prescriptionModel)')
            for button in ['papRenfoResetTop','papRenfoDeactivate','papEnduranceReset','papEnduranceExclude']:
                count=len(dialogs);L('#'+button).click();check(len(dialogs)==count+1 and E('JSON.stringify(prescriptionModel)')==before,'annulation protégée '+button)
        check(not errors,'aucune exception JS');page.close()
    browser.close();print(f'{n}/{n} contrôles bandeaux R7-UX OK')
