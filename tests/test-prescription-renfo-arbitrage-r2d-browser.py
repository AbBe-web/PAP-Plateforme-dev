"""R2b, données fictives, DOM complet local. Aucun test de production/HTTP."""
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
        E("""(()=>{const r=prescriptionModel.renforcement,s=r.seances[0],v=x=>({source:'seance',valeur:String(x)});papRenfoModifierSeance(r,s.id,{frequence:v(2),duree:v(20),organisation:{format:'classique'},exercices:[{id:'RM-01',dosage:{mode:'dyn',series:'2',reps:'8',repDuration:'3',rest:'30',restReps:'0'}}]});papProgressionHorizon(r,{valeur:6,unite:'semaines'});papProgressionModifierCibles(r,[{reference:{seanceId:s.id,occurrenceId:s.exercices[0].occurrenceId,parametre:'exercice.reps'},choix:{methode:'cible',cible:18}}]);})()""")
        click('#papRenfoDetailToggle');click('#papRenfoSessionTabs [data-pap-session-id]');before=state()
        accept='[data-renfo-arbitrage="accepter"]';wish='[data-renfo-arbitrage="souhaitee"]';retain='#papRenfoRetainSession';report=L('#papRenfoDurationReport')
        check(L(accept).is_visible() and L(wish).is_visible() and L('[data-renfo-arbitrage="corriger"]').is_visible(),'trois actions explicites')
        check('1 min 18 s' in L('#papRenfoDurationValues').inner_text() and '18 min 42 s' in report.inner_text(),'bilan min/s')
        check(report.evaluate('e=>e.scrollWidth<=e.clientWidth+1'),'pas de débordement des trois boutons')
        L('#papRenfoDurationPanel').screenshot(path=f'/tmp/R2d_arbitrage_{w}.png')
        click(wish);check(retained()=='brouillon' and projection()['activites']==[],'choix distinct de retenue')
        check('Durée souhaitée acceptée' in report.inner_text() and L(accept).is_visible(),'choix et alternative visibles')
        click(retain);check(retained()=='retenue' and projection()['activites'][0]['duree']['valeur']=='20','durée souhaitée publiée après retenue')
        check('Durée souhaitée retenue' in report.inner_text() and '18 min 42 s' in report.inner_text(),'écart reste visible')
        click('#papRenfoProgressionToggle');source='#papRenfoDurationMode';cal=L('#papRenfoAdvancedCalendar')
        check(L(source).evaluate('e=>e.tagName')=='SPAN' and 'souhaitée' in L(source).inner_text(),'source souhaitée sans second choix')
        check(not L(accept).is_visible() and not L(wish).is_visible(),'aucun arbitrage secondaire visible')
        check(E("(()=>{const e=document.getElementById('papRenfoProgressionDurationMode');return e.scrollWidth<=e.clientWidth+1;})()"),'bandeau sans débordement')
        L('#papRenfoProgressionQuick').screenshot(path=f'/tmp/R2d_source_{w}.png')
        click('#papRenfoValidateSimple');check(cal.evaluate('e=>e.open'),'calcul volontaire')
        for week,ecart in enumerate(['18 min 42 s','18 min 30 s','18 min 18 s','18 min 6 s','17 min 54 s','17 min 42 s'],1):
            row=L(f'#papRenfoCalendarBody .pv-unified-session[data-calendar-week="{week}"]');text=row.inner_text()
            check('20 min (souhaitée)' in text and '−'+ecart in text and not re.search(r'\d+,\d+ min',text),f'S{week} durée souhaitée et écart en min/s')
        L('#papRenfoCalendarBody').screenshot(path=f'/tmp/R2d_calendrier_{w}.png')
        check(L('#papRenfoCalendarReview').is_visible(),'examen visible avant clic')
        check('Durée totale souhaitée (S2+)' in L('#papRenfoCalendarReview').inner_text(),'examen sans second choix')
        click('#papRenfoAdvancedCalendar .pv-calendar-footer .pv-calendar-retain');check(E('(()=>{const r=prescriptionModel.renforcement;return papRenfoProgressionLireRetenue(r,r.seances[0].id).calendrierValide;})()'),'retenue calendrier souhaitée')
        trigger=L('#papRenfoDuration').locator('xpath=preceding-sibling::button[contains(@class,"pv-progression-trigger")][1]')
        check(trigger.is_visible() and trigger.is_enabled(),'cible durée globale accessible')
        trigger.click();slot=L('#'+trigger.get_attribute('aria-controls'));target=slot.locator('.pv-progression-target-row :is(input,select)')
        if target.evaluate('e=>e.tagName')=='SELECT':target.select_option('30')
        else:fill('#'+target.get_attribute('id'),'30')
        slot.locator('[data-pap-progression-action="save"]').click()
        check(E("prescriptionModel.renforcement.progression.seances[0].cibles.some(c=>c.reference.parametre==='seance.duree'&&c.cible===30)"),'cible 30 min enregistrée par UI')
        click('#papRenfoValidateSimple')
        check('30 min (souhaitée)' in L('#papRenfoCalendarBody .pv-unified-session[data-calendar-week="6"]').inner_text(),'S6 30 min après cible volontaire')
        click('#papRenfoDetailToggle');click(accept);check(projection()['activites']==[] and retained()=='brouillon','changement de priorité volontaire révoque retenue')
        click(retain);click('#papRenfoProgressionToggle');check('calculée à partir des exercices' in L(source).inner_text(),'source calculée retrouvée seulement après retenue')
        check(not errors and not dialogs,'aucune exception ni popup');page.close()
    browser.close();print(f'{n}/{n} contrôles R2d OK')
