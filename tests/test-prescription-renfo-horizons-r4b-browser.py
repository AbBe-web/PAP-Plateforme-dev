"""R4b : parcours réel des échéances et maintien, données fictives, DOM complet local."""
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
        check(L(field).input_value()=='','B vierge')
        def choose(n):
            click(field);L(portal).get_by_role('button',name=str(n),exact=True).click()
            check(L(ok).get_attribute('data-pap-ok-pret')=='true','OK orange, valeur nouvelle')
            click(ok);check(L(feedback).inner_text()=='✓ Durée enregistrée' and L(feedback).evaluate('e=>getComputedStyle(e).color')=='rgb(36, 96, 57)','feedback vert effectif')
        click(field);check(L(portal).is_visible(),'menu numérique réel');check(L(portal+' button').all_inner_texts()[:10]==list(map(str,range(1,11))),'suggestions 1–10 exactes');L(portal).get_by_role('button',name='8',exact=True).click();check(L(field).input_value()=='8' and global_weeks() is None,'choix sans validation implicite');click(ok)
        check(weeks()==[None,8],'OK de B ne renseigne pas A');tab(0);check(L(field).input_value()=='','A encore vierge');choose(6);check(weeks()==[6,8] and global_weeks()==8,'échéances A6 B8, commun 8')
        tab(1);check(L(field).input_value()=='8','retour B8');choose(6);tab(0);choose(8);check(weeks()==[8,6],'ordre inverse indépendant');choose(6);tab(1);choose(8)
        tab(0);click(field);L(portal).get_by_role('button',name='7',exact=True).click();tab(1);check(L(field).input_value()=='8' and weeks()==[6,8],'brouillon A indépendant de B');tab(0);check(L(field).input_value()=='7' and L(ok).get_attribute('data-pap-ok-pret')=='true','brouillon A préservé');click('#papRenfoHorizonCancel');check(L(field).input_value()=='6' and weeks()==[6,8],'fermer sans écrasement')
        # Saisie libre au-delà de dix puis retour au plan de test.
        fill(field,12);click(ok);check(weeks()==[12,8] and global_weeks()==12,'saisie libre 12');choose(6)
        check('Calendrier commun : 8 semaines' in L('#papRenfoProgressionInfo').inner_text(),'résumé local/global lisible');L('#papRenfoProgressionQuick').screenshot(path=f'/tmp/R4b_horizon_{w}.png')
        def target(v):
            tr=L('#papRenfoDuration').locator('xpath=preceding-sibling::button[contains(@class,"pv-progression-trigger")][1]');tr.click();slot=L('#'+tr.get_attribute('aria-controls'));el=slot.locator('.pv-progression-target-row :is(input,select)')
            if el.evaluate('e=>e.tagName')=='SELECT':el.select_option(str(v))
            else:fill('#'+el.get_attribute('id'),v)
            opts=slot.locator('[data-pap-progression-debut] option').all_inner_texts();check(opts[-1]=='S'+str(L(field).input_value()),'liste de début limitée à échéance locale')
            slot.locator('[data-pap-progression-action="save"]').click()
        target(30);tab(1);target(29)
        check(not L('#papRenfoValidateSimple').is_disabled(),'calcul volontaire accessible');click('#papRenfoValidateSimple');check(L('#papRenfoCalendarBody table').is_visible(),'calendrier affiché')
        check([week(i)['seances'][0]['bilan']['dureeSecondes']//60 for i in range(1,9)]==[20,22,24,26,28,30,30,30],'trajectoire A et maintien S7/S8')
        check([week(i)['seances'][1]['bilan']['dureeSecondes']//60 for i in range(1,9)]==[15,17,19,21,23,25,27,29],'trajectoire B8');check(week(8)['travail']['volumeSecondes']==89*60,'volume global 89 min/sem S8');check(initial()==before,'S1 et retenues initiales intactes')
        check(L('#papRenfoCalendarBody .pv-calendar-page').count()==0,'calendrier continu sans pagination');row=L(f'#papRenfoCalendarBody .pv-unified-session[data-calendar-week="7"][data-calendar-session="{sid(0)}"]');rowB=L(f'#papRenfoCalendarBody .pv-unified-session[data-calendar-week="7"][data-calendar-session="{sid(1)}"]');check('maintien après S6' in row.inner_text() and '30 min (souhaitée)' in row.inner_text(),'maintien lisible S7');check(row.locator('[data-calendar-edit="seance.duree"]').count()==0,'pas de retouche après échéance');check(rowB.locator('[data-calendar-edit="seance.duree"]').count()==1,'B reste éditable S7');check('89 min/sem.' in L('#papRenfoCalendarBody').inner_text(),'bilan textuel S8');L('#papRenfoCalendarBody').screenshot(path=f'/tmp/R4b_fin_{w}.png')
        # Validation B et A, modification de B ne doit pas invalider A.
        for i in [0,1]:
            click(f'#papRenfoAdvancedCalendar [data-renfo-calendar-session="{sid(i)}"] .pv-calendar-retain')
        check(E('(()=>{const r=prescriptionModel.renforcement;return r.seances.every(s=>papRenfoProgressionLireRetenue(r,s.id).calendrierValide)})()'),'deux calendriers effectivement retenus');choose(9);check(E('(()=>{const r=prescriptionModel.renforcement;return papRenfoProgressionLireRetenue(r,r.seances[0].id).calendrierValide&&!papRenfoProgressionLireRetenue(r,r.seances[1].id).calendrierValide})()'),'changement B préserve A retenue');check(weeks()==[6,9] and global_weeks()==9,'nouvel horizon commun')
        check(not errors and not dialogs,'aucune exception ni popup inattendue')
        # Effacer uniquement B, puis corriger via raccourci de durée.
        click(field);click('#papRenfoHorizonClear');check(weeks()==[6,None] and L('#papRenfoValidateSimple').is_disabled(),'effacement local, garde horizon manquant')
        tab(0);check('Séance B : enregistrer la durée' in L('#papRenfoProgressionReviewBody').inner_text(),'motif et accès à échéance B')
        L('#papRenfoProgressionReviewBody').get_by_role('button',name='Durée du plan',exact=True).click();check(L('#papRenfoSessionTabs .pv-current').inner_text()=='Séance B','raccourci vers B')
        # Conversion locale confirmée, normalisée en semaines comme Endurance.
        click(field);L(portal).get_by_role('button',name='3',exact=True).click();L('#papRenfoProgressionUnit').select_option('mois');click(ok)
        check(weeks()==[6,13] and global_weeks()==13 and L(field).input_value()=='13' and L('#papRenfoProgressionUnit').input_value()=='semaines','3 mois convertis en 13 semaines après confirmation')
        check(len(dialogs)==1 and '3 mois ≈ 13 semaines' in dialogs[0],'conversion explicite unique')
        check(not errors,'aucune exception JS après correction et conversion');page.close()
    browser.close();print(f'{n}/{n} contrôles R4b OK')
