"""R7: feedback partagé, copie réussie/refusée, dimensions et durée; DOM complet fictif."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import re,os
root=Path(__file__).resolve().parents[1]
p=root/'medecin/generateur-crc/index.html';html=p.read_text()
html=re.sub(r'<script src="([^"]+)"></script>',lambda m:'' if m.group(1).startswith('https://') else '<script>'+(p.parent/m.group(1)).read_text()+'</script>',html)
html=re.sub(r'<link[^>]*href="../../css/style-global.css"[^>]*>',lambda m:'<style>'+(root/'css/style-global.css').read_text()+'</style>',html)
n=0
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox'])
    for w in [814,390]:
        page=browser.new_page(viewport={'width':w,'height':1000},has_touch=w<500,is_mobile=w<500);errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)));page.route('**/*',lambda r:r.abort());page.set_content(html,wait_until='domcontentloaded',timeout=20000);page.wait_for_timeout(200);page.set_default_timeout(6000)
        L=page.locator;E=page.evaluate
        def check(cond,label):
            global n
            assert cond,f'{w}: {label}; JS {errors}';n+=1;print('OK',w,label,flush=True)
        def click(s):L(s).click()
        E("Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async t=>{if(window.refusR7)throw Error('refus');window.copieR7=t;}}})")
        def testcopy(b,status,expected,tag):
            b.scroll_into_view_if_needed();label=b.inner_text();rect=b.bounding_box();snap=E('JSON.stringify(prescriptionModel)');b.click()
            b.locator('xpath=self::*[contains(@class,"pv-copy-success")]').wait_for()
            after=b.bounding_box()
            check(b.inner_text()=='✓ Copié' and b.evaluate('e=>getComputedStyle(e).color')=='rgb(36, 96, 57)',tag+' vert après réussite')
            check(all(abs(rect[k]-after[k])<1 for k in ['width','height','x','y']),tag+' géométrie stable')
            check(expected in E('window.copieR7') and not L(status).inner_text(),tag+' contenu copié, pas de message éloigné')
            check(E('JSON.stringify(prescriptionModel)')==snap,tag+' modèle inchangé')
            if tag=='Renfo initial':b.screenshot(path=f'/tmp/r7proof/copie_{w}.png')
            b.click();check(b.inner_text()=='✓ Copié',tag+' second clic')
            page.wait_for_function('(el)=>!el.classList.contains("pv-copy-success")',arg=b.element_handle(),timeout=3500)
            check(b.inner_text()==label and abs(b.bounding_box()['width']-rect['width'])<1,tag+' retour libellé et dimensions')
            E('window.refusR7=true');b.click()
            page.wait_for_function('(s)=>document.querySelector(s).textContent.includes("Copie non disponible")',arg=status)
            check(b.inner_text()==label and not b.evaluate('e=>e.classList.contains("pv-copy-success")'),tag+' refus sans faux succès')
            E('window.refusR7=false');b.click();page.wait_for_function('(el)=>el.classList.contains("pv-copy-success")',arg=b.element_handle());check(not L(status).inner_text(),tag+' nouvelle réussite efface erreur')
        E("""(()=>{const r=prescriptionModel.renforcement,a=r.seances[0],v=x=>({source:'seance',valeur:String(x)});papRenfoModifierSeance(r,a.id,{frequence:v(2),duree:v(20)});papRenfoRetenirSeance(r,a.id);papProgressionHorizon(r,{valeur:6,unite:'semaines'});papProgressionModifierCibles(r,[{reference:{seanceId:a.id,parametre:'seance.duree'},choix:{methode:'cible',cible:30}}]);})()""")
        click('#papRenfoDetailToggle');click('#papRenfoShowSummary')
        testcopy(L('#papRenfoCopySummary'),'#papRenfoCopyStatus','40 min/sem.','Renfo initial')
        click('#papRenfoProgressionToggle');click('#papRenfoValidateSimple')
        if not L('#papRenfoAdvancedCalendar').evaluate('e=>e.open'):click('#papRenfoProgressionChevron')
        if not L('#papRenfoAdvancedCalendar').get_by_role('button',name='Valider le calendrier',exact=True).count():click('#papRenfoCalendarGenerate')
        L('#papRenfoAdvancedCalendar').get_by_role('button',name='Valider le calendrier',exact=True).click()
        if not L('#papRenfoProgressionSummary').is_visible():click('#papRenfoShowSummary')
        ps=L('#papRenfoProgressionSummary');status='#papRenfoProgressionSummary [role="status"]'
        testcopy(ps.locator(':scope > div > .pv-summary-actions > button').first,status,'60 min/sem.','Renfo progressif')
        click('[data-renfo-summary-etapes] > summary')
        testcopy(ps.locator('[data-renfo-summary-etapes] .pv-summary-actions button'),status,'S6','Renfo étapes')
        for s,v in [('#papEnduranceFrequency','2'),('#papEnduranceDuration','20')]:
            b=L(s)
            if b.evaluate('e=>e.readOnly'):b.click();click('#papRenfoSuggestionPortal [data-pap-manual]')
            b.fill(v);b.blur()
        L('#papEnduranceActivity1').fill('Marche');L('#papEnduranceActivity1').blur();click('#papEnduranceShowSummary')
        testcopy(L('#papEnduranceCopySummary'),'#papEnduranceCopyStatus','40 min','Endurance initial')
        E("""(()=>{const e=prescriptionModel.endurance,s=e.seances[0];if(!papEnduranceRetenirSeance(e,s.id))throw Error('initiale');papEnduranceProgressionHorizon(e,{valeur:6,unite:'semaines'});papEnduranceProgressionModifierCible(e,{seanceId:s.id,parametre:'duree'},30);papEnduranceCalendrierCalculer(e,'conserver');papEnduranceCalendrierRetenir(e);})()""")
        click('#papEnduranceProgressionToggle')
        if not L('#papEnduranceSummary').is_visible():click('#papEnduranceShowSummary')
        click('[data-pe-summary="autre"] > summary')
        testcopy(L('[data-pe-copy-summary="autre"]'),'#papEnduranceCopyStatus','20 min','Endurance autre synthèse')
        click('[data-pe-summary="etapes"] > summary')
        testcopy(L('[data-pe-copy-summary="etapes"]'),'#papEnduranceCopyStatus','S6','Endurance étapes')
        check(not errors,'aucune exception JS');page.close()
    browser.close();print(f'{n} contrôles OK')
