"""R3, données fictives, DOM complet local. Aucun test de production/HTTP."""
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
        E("""(()=>{const r=prescriptionModel.renforcement,a=r.seances[0],v=x=>({source:'seance',valeur:String(x)});papRenfoModifierSeance(r,a.id,{nom:'Séance A',frequence:v(2),duree:v(20)});papRenfoRetenirSeance(r,a.id);const b=papRenfoCreerSeance(r);papRenfoModifierSeance(r,b.id,{nom:'Séance B',frequence:v(1)});papProgressionHorizon(r,{valeur:6,unite:'semaines'});papProgressionModifierCibles(r,[{reference:{seanceId:a.id,parametre:'seance.duree'},choix:{methode:'cible',cible:30}}]);})()""")
        click('#papRenfoDetailToggle');click('#papRenfoSessionTabs [data-pap-session-id]:first-child');before=state()
        check(len(projection()['activites'])==1,'retenue individuelle déjà acquise')
        click('#papRenfoRetain');check(state()==before,'retenue globale refusée sans mutation')
        check(L('#papRenfoSessionTabs .pv-current').inner_text()=='Séance B','séance fautive sélectionnée')
        check('Compléter' in L('#papRenfoFooterStatus').inner_text(),'motif global explicite')
        check(E('document.activeElement.id')=='papRenfoDuration' and L('#papRenfoDuration').get_attribute('data-pap-correction-manquante') is not None,'focus et surlignage durée manquante')
        click('#papRenfoProgressionToggle');check(L('#papRenfoValidateSimple').is_disabled(),'calcul combiné bloqué')
        check(not L('#papRenfoObjectifsSeuls').is_disabled(),'objectifs seuls disponibles')
        check('Séance B' in L('#papRenfoProgressionReviewBody').inner_text(),'manque initial sans cible affiché')
        L('#papRenfoProgressionReviewBody').screenshot(path=f'/tmp/R3_garde_{w}.png')
        click('#papRenfoObjectifsSeuls');check(E('prescriptionModel.renforcement.progression.seances[0].retenueObjectifs!==null'),'objectifs seuls retenus')
        if not L('#papRenfoAdvancedCalendar').evaluate('e=>e.open'):click('#papRenfoProgressionChevron')
        before=state();click('#papRenfoCalendarGenerate');check(state()==before,'calcul direct refusé sans mutation')
        check('Séance B' in L('#papRenfoCalendarStatus').inner_text(),'motif calendrier explicite')
        L('#papRenfoCalendarStatus').get_by_role('button',name='Voir la séance').click()
        check(L('#papRenfoDetailToggle').get_attribute('aria-pressed')=='true' and L('#papRenfoDuration').get_attribute('data-pap-correction-manquante') is not None,'raccourci et surlignage orange')
        fill('#papRenfoDuration',15)
        check(L('#papRenfoRetainSession').is_visible() and L('#papRenfoRetainSession').get_attribute('data-pap-correction-manquante') is not None,'retenue initiale explicite encore requise')
        L('#papRenfoCorrectionNote').screenshot(path=f'/tmp/R3_correction_{w}.png')
        click('#papRenfoRetainSession');check(L('#papRenfoProgressionToggle').get_attribute('aria-pressed')=='true','retour automatique après retenue explicite')
        check(E('!prescriptionModel.renforcement.progression.seances[0].calendrier'),'aucun calcul automatique')
        check(len(projection()['activites'])==2,'les deux séances initiales publiables')
        check(not L('#papRenfoValidateSimple').is_disabled(),'calcul redevenu accessible')
        click('#papRenfoValidateSimple');check(L('#papRenfoCalendarBody table').is_visible(),'calendrier créé seulement par clic volontaire')
        check(E("(()=>{const r=prescriptionModel.renforcement;return papRenfoProgressionBilanSemaine(r,6).travail.volumeSecondes===4500})()"),'progression A et maintien B, 75 min/sem')
        check('30 min (souhaitée)' in L('#papRenfoCalendarBody .pv-unified-session[data-calendar-week="6"]').first.inner_text(),'convention de durée maintenue')
        L('#papRenfoCalendarBody').screenshot(path=f'/tmp/R3_calendrier_{w}.png')
        # Nouvelle séance : liberté de création et conservation du calendrier en cas de blocage.
        click('#papRenfoDetailToggle');click('#papRenfoAddSession');click('#papRenfoCreateBlank')
        check(E('prescriptionModel.renforcement.seances.length')==3,'ajout de séance libre')
        check(E('!!prescriptionModel.renforcement.progression.seances[0].calendrier'),'ancien calendrier conservé')
        click('#papRenfoProgressionToggle');check(L('#papRenfoValidateSimple').is_disabled(),'nouvelle séance non retenue bloque recalcul')
        check(not L('#papRenfoCalendarBody table').count(),'calendrier non présenté comme actualisé')
        click('#papRenfoDetailToggle');fill('#papRenfoFrequency',1);fill('#papRenfoDuration',10)
        check(E('prescriptionModel.renforcement.seances[2].statut')=='brouillon','troisième séance reste brouillon avant retenue globale')
        click('#papRenfoRetain');check(E('prescriptionModel.renforcement.seances.every(s=>s.statut==="retenue")'),'retenue globale explicite réussie')
        check(L('#papRenfoRetain').get_attribute('class').find('pv-retained')>=0,'feedback vert global exact')
        check(len(projection()['activites'])==3,'trois séances initiales publiables')
        check(L('#papRenfoDetailToggle').get_attribute('aria-pressed')=='true','pas de navigation imposée après retenue globale ordinaire')
        check(E('!!prescriptionModel.renforcement.progression.seances[0].calendrier'),'calendrier de travail conservé après retenue globale')
        check(not errors and not dialogs,'aucune exception ni popup');page.close()
    browser.close();print(f'{n}/{n} contrôles R3 OK')
