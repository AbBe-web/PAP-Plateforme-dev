"""R4c : maintien volontaire, états, navigation, données fictives, DOM complet local."""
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
        page.on('pageerror',lambda e:errors.append(str(e)));page.on('dialog',lambda d:(dialogs.append(d.message),d.accept()));page.route('**/*',lambda r:r.abort());page.set_content(html,wait_until='domcontentloaded',timeout=20000);page.wait_for_timeout(200);page.set_default_timeout(5000)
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
        E("""(()=>{const r=prescriptionModel.renforcement,a=r.seances[0],v=x=>({source:'seance',valeur:String(x)});papRenfoModifierSeance(r,a.id,{nom:'Séance A',frequence:v(2),duree:v(20)});const b=papRenfoCreerSeance(r);papRenfoModifierSeance(r,b.id,{nom:'Séance B',frequence:v(1),duree:v(15)});papRenfoRetenirToutesSeances(r);})()""")
        def sid(i):return E(f'prescriptionModel.renforcement.seances[{i}].id')
        def tab(i):click(f'#papRenfoSessionTabs [data-pap-session-id="{sid(i)}"]')
        def weeks():return E('prescriptionModel.renforcement.seances.map(s=>papRenfoProgressionSemainesSeance(prescriptionModel.renforcement,s.id).semaines??null)')
        def global_weeks():return E('prescriptionModel.renforcement.progression?.horizon?.valeur??null')
        def initial():return E('JSON.stringify(prescriptionModel.renforcement.seances)')
        def week(n):return E('(n)=>papRenfoProgressionBilanSemaine(prescriptionModel.renforcement,n)',n)
        field='#papRenfoProgressionHorizon';ok='#papRenfoProgressionSetHorizon';portal='#papRenfoSuggestionPortal';feedback='#papRenfoHorizonFeedback';before=initial()
        click('#papRenfoDetailToggle');tab(0);click('#papRenfoProgressionToggle');tab(1)
        maintain='#papRenfoRetainMaintien';calc='#papRenfoValidateSimple'
        def signed(i):return E(f'papRenfoProgressionMaintien(prescriptionModel.renforcement,prescriptionModel.renforcement.seances[{i}].id)')
        def choose(n):
            click(field);L(portal).get_by_role('button',name=str(n),exact=True).click();click(ok)
        def target(v):
            tr=L('#papRenfoDuration').locator('xpath=preceding-sibling::button[contains(@class,"pv-progression-trigger")][1]');tr.click();slot=L('#'+tr.get_attribute('aria-controls'));el=slot.locator('.pv-progression-target-row :is(input,select)')
            if el.evaluate('e=>e.tagName')=='SELECT':el.select_option(str(v))
            else:fill('#'+el.get_attribute('id'),v)
            slot.locator('[data-pap-progression-action="save"]').click()
        check(not L('#papRenfoAddSession').is_visible(),'commande ajout absente en Progressif')
        check(L(maintain).is_visible() and L(maintain).is_disabled(),'maintien proposé mais bloqué sans horizon')
        choose(8);tab(0);choose(6);tab(1)
        check(not signed(0) and not signed(1),'aucune décision implicite')
        check(L(maintain).is_visible() and not L(maintain).is_disabled(),'maintien explicite disponible');check(L(maintain).evaluate('e=>getComputedStyle(e).backgroundColor')=='rgb(207, 114, 19)','action maintien orange');check(L(maintain).evaluate('e=>e.getBoundingClientRect().height')>=34,'hauteur action homogène')
        click(maintain);check(signed(1),'B maintien signé par clic');check(L('#papRenfoSessionTabs .pv-current').inner_text()=='Séance A','navigation prochaine séance A')
        check(not E('prescriptionModel.renforcement.progression.seances.some(s=>s.calendrier)'),'aucun calcul automatique')
        check(initial()==before,'initiales intactes')
        tab(1);check(L(maintain).inner_text()=='✓ Séance maintenue' and L(maintain).is_disabled(),'état vert exact');check(L(maintain).evaluate('e=>getComputedStyle(e).color')=='rgb(40, 115, 67)','couleur verte');check(L(maintain).evaluate('e=>e.getBoundingClientRect().height')>=34,'bouton vert même hauteur')
        L('#papRenfoSessionCard').screenshot(path=f'/tmp/R4c_maintien_{w}.png')
        tab(0);target(30);check(not L(maintain).is_visible(),'cible évolutive : maintien non proposé')
        check(L(calc).inner_text()=='Retenir le plan et calculer' and not L(calc).is_disabled(),'calcul explicite accessible')
        click(calc);check(L(calc).inner_text()=='✓ Plan progressif retenu' and L(calc).is_disabled(),'plan vert seulement après calendrier calculé');check(L(calc).evaluate('e=>getComputedStyle(e).color')=='rgb(40, 115, 67)','plan vert couleur')
        check(week(8)['travail']['volumeSecondes']==75*60,'A30×2 + B15×1')
        check(week(8)['seances'][1]['bilan']['dureeSecondes']==900,'B stable')
        row=L(f'#papRenfoCalendarBody .pv-unified-session[data-calendar-week="1"][data-calendar-session="{sid(1)}"]');check('séance maintenue' in row.inner_text() and '15 min' in row.inner_text(),'maintien visible calendrier')
        check(L(f'#papRenfoCalendarBody [data-calendar-edit][data-calendar-session="{sid(1)}"]').count()==0,'pas de retouche séance maintenue')
        check(not E('prescriptionModel.renforcement.progression.seances.some(s=>s.retenueCalendrier)'),'étapes non retenues implicitement')
        L('#papRenfoCalendarBody').screenshot(path=f'/tmp/R4c_calendrier_{w}.png')
        # Nouvelle cible B révoque le maintien, sans toucher A.
        tab(1);target(29);check(not signed(1),'cible nouvelle révoque maintien B');check(not L(maintain).is_visible(),'pas de bouton maintien pour B évolutive')
        check(L(calc).inner_text()=='Retenir le plan et calculer' and not L(calc).is_disabled(),'état vert caduc')
        click(calc);check(week(8)['travail']['volumeSecondes']==89*60,'progression B rétablie volontairement')
        # Remettre A et B à la dose de départ par cibles égales ; aucune réactivation automatique.
        tab(0);target(20);check(L(maintain).is_visible() and not signed(0),'cible égale : maintien seulement explicite');click(maintain);check(signed(0),'A maintien signé')
        tab(1);target(15);click(maintain);check(signed(0) and signed(1),'deux décisions signées')
        check(not L('#papRenfoCalendarBody table').count(),'pas de nouveau calendrier automatique après maintien intégral');check(L('#papRenfoCalendarGenerate').inner_text()=='Afficher le calendrier de maintien','commande explicite pour aperçu constant')
        snap=state();click('#papRenfoCalendarGenerate');check(state()==snap,'aperçu sans mutation ni fausse retenue');check(week(8)['travail']['volumeSecondes']==55*60,'total constant');check('séance maintenue' in L('#papRenfoCalendarBody').inner_text(),'aperçu visible')
        L('#papRenfoCalendarBody').screenshot(path=f'/tmp/R4c_maintien_integral_{w}.png')
        # Navigation haut et bas, sauvegarde des décisions.
        click('#papRenfoDetailToggle');check(L('#papRenfoAddSession').is_visible(),'ajout toujours accessible en Détaillée');click('#papRenfoBottomProgression');check(signed(0) and signed(1),'navigation sans mutation des décisions');check(not L('#papRenfoAddSession').is_visible(),'ajout masqué après navigation basse')
        check(not errors and not dialogs,'aucune exception ni popup inattendue');page.close()
    browser.close();print(f'{n}/{n} contrôles R4c OK')
