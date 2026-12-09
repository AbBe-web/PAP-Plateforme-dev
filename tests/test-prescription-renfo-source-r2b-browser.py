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
        click('#papRenfoProgressionToggle');source='#papRenfoDurationMode';jump='#papRenfoDurationModeCorrection';accept='[data-renfo-arbitrage="accepter"]';retain='#papRenfoRetainSession';cal=L('#papRenfoAdvancedCalendar')
        check(L(source).is_visible() and L(source).evaluate('e=>e.tagName')=='SPAN','rappel de source, aucun sélecteur secondaire')
        check('Arbitrer' in L('#papRenfoDurationModeNote').inner_text() and L(jump).is_visible(),'conflit initial explicite et correction accessible')
        check(L('#papRenfoValidateSimple').is_disabled(),'calcul combiné bloqué avant arbitrage')
        check(state()==before,'navigation et affichage sans mutation')
        if not cal.evaluate('e=>e.open'):click('#papRenfoProgressionChevron')
        click('#papRenfoCalendarGenerate')
        check('Arbitrer' in L('#papRenfoCalendarStatus').inner_text() and E('!prescriptionModel.renforcement.progression.seances[0].calendrier'),'calcul direct bloqué avant arbitrage')
        L('#papRenfoCalendarStatus').get_by_role('button',name='Voir la séance').click()
        check(L(accept).is_visible() and E('document.activeElement.dataset.renfoArbitrage')=='accepter','raccourci calendrier vers arbitrage réel')
        click(accept);check(retained()=='brouillon','acceptation ne retient pas la séance')
        click('#papRenfoProgressionToggle')
        check('Retenir la séance initiale' in L('#papRenfoDurationModeNote').inner_text(),'acceptation seule ne fournit pas de source publiée')
        click(jump);check(L(retain).is_visible() and E('document.activeElement.id')=='papRenfoRetainSession','raccourci vers retenue initiale')
        click(retain);check(retained()=='retenue','retenue volontaire')
        click('#papRenfoProgressionToggle');check('calculée à partir des exercices' in L(source).inner_text() and not L(jump).is_visible(),'source calculée héritée sans second choix')
        check(L('#papRenfoDurationModeLabel').inner_text().endswith(':') and L('#papRenfoDurationModeNote').inner_text()=='(non modifiable directement).','libellé source compact')
        boxes=E("['papRenfoDurationModeLabel','papRenfoDurationMode','papRenfoDurationModeNote'].map(id=>{const b=document.getElementById(id).getBoundingClientRect();return {top:b.top,bottom:b.bottom,height:b.height};})")
        check(all(b['height']<=32 for b in boxes) and boxes[1]['height']<=16.1,'pas de hauteur de menu résiduelle')
        if w==814:check(max(b['top'] for b in boxes)-min(b['top'] for b in boxes)<=1,'trois textes alignés sur une ligne à 814 px')
        check(E("(()=>{const e=document.getElementById('papRenfoProgressionDurationMode');return e.scrollWidth<=e.clientWidth+1;})()"),'aucun débordement du bandeau')
        page.locator('#papRenfoProgressionQuick').screenshot(path=f'/tmp/R2c_source_{w}.png')
        check(E('!prescriptionModel.renforcement.progression.seances[0].calendrier'),'aucun calcul implicite après correction')
        check(not L('#papRenfoValidateSimple').is_disabled(),'calcul volontaire accessible')
        click('#papRenfoValidateSimple');check(cal.evaluate('e=>e.open'),'calendrier calculé ouvert')
        check(E('(()=>{const r=prescriptionModel.renforcement,s=r.seances[0];return papRenfoProgressionProjeterSemaine(r,s.id,1).bilan.dureeSecondes===78&&papRenfoProgressionProjeterSemaine(r,s.id,6).bilan.dureeSecondes===138;})()'),'S1 78 s, S6 138 s')
        for week,(dur,ecart) in enumerate(zip(['1 min 18 s','1 min 30 s','1 min 42 s','1 min 54 s','2 min 6 s','2 min 18 s'],['18 min 42 s','18 min 30 s','18 min 18 s','18 min 6 s','17 min 54 s','17 min 42 s']),1):
            row=L(f'#papRenfoCalendarBody .pv-unified-session[data-calendar-week="{week}"]')
            text=row.inner_text()
            check(dur in text and '−'+ecart in text and not re.search(r'\d+,\d+ min',text),f'S{week} durée ET écart réellement affichés en min/s')
        page.locator('#papRenfoCalendarBody').screenshot(path=f'/tmp/R2c_calendrier_{w}.png')
        check(E('(()=>{const r=prescriptionModel.renforcement;return !papRenfoProgressionLireRetenue(r,r.seances[0].id).calendrierValide;})()'),'calcul et retenue du calendrier distincts')
        check(L('#papRenfoCalendarReview').is_visible(),'examen visible avant clic')
        check('issue des exercices' in L('#papRenfoCalendarReview').inner_text(),'examen sans deuxième choix de source')
        check('1 min 18 s' in L('#papRenfoCalendarReview').inner_text() and '2 min 18 s' in L('#papRenfoCalendarReview').inner_text(),'examen du calendrier également en min/s')
        click('#papRenfoAdvancedCalendar .pv-calendar-footer .pv-calendar-retain');check(E('(()=>{const r=prescriptionModel.renforcement;return papRenfoProgressionLireRetenue(r,r.seances[0].id).calendrierValide;})()'),'calendrier retenu après clic volontaire')
        click('#papRenfoDetailToggle');E("""(()=>{const r=prescriptionModel.renforcement,s=r.seances[0];papRenfoModifierSeance(r,s.id,{exercices:[{...s.exercices[0],dosage:{...s.exercices[0].dosage,repDuration:''}}]});})()""");click('#papRenfoSessionTabs [data-pap-session-id]');click('#papRenfoProgressionToggle')
        check('Retenir la séance initiale' in L('#papRenfoDurationModeNote').inner_text(),'source calculée devenue estimative : réexamen explicite')
        check(projection()['activites']==[],'aucun repli publié sur la durée souhaitée')
        click(jump);click(retain);click('#papRenfoProgressionToggle')
        check('souhaitée' in L(source).inner_text(),'source souhaitée après nouvelle retenue initiale')
        check(not errors and not dialogs,'aucune exception ni popup');page.close()
    browser.close();print(f'{n}/{n} contrôles R2b OK')
