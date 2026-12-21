"""R5 : calendrier local continu compact, retenue en un clic et vrais arbitrages.
Données fictives, DOM complet local, aucun accès au poste médecin.
"""
from pathlib import Path
from playwright.sync_api import sync_playwright
import re,os
root=Path(__file__).resolve().parents[1]
p=root/'medecin/generateur-crc/index.html'; html=p.read_text()
html=re.sub(r'<script src="([^"]+)"></script>',lambda m:'' if m.group(1).startswith('https://') else '<script>'+(p.parent/m.group(1)).read_text()+'</script>',html)
html=re.sub(r'<link[^>]*href="../../css/style-global.css"[^>]*>',lambda m:'<style>'+(root/'css/style-global.css').read_text()+'</style>',html)
n=0
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox'])
    for w in [814,390]:
        def makepage():
            page=browser.new_page(viewport={'width':w,'height':1000},has_touch=w<500,is_mobile=w<500); errors=[]; dialogs=[]
            page.on('pageerror',lambda e:errors.append(str(e)));page.on('dialog',lambda d:(dialogs.append(d.message),d.dismiss()));page.route('**/*',lambda r:r.abort());page.set_content(html,wait_until='domcontentloaded',timeout=20000);page.wait_for_timeout(200);page.set_default_timeout(10000);return page,errors,dialogs
        page,errors,dialogs=makepage()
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
        def initial():return E('JSON.stringify(prescriptionModel.renforcement.seances)')
        def sid(i):return E(f'prescriptionModel.renforcement.seances[{i}].id')
        def ret(i):return E(f'papRenfoProgressionLireRetenue(prescriptionModel.renforcement,prescriptionModel.renforcement.seances[{i}].id).calendrierValide')
        def week(n):return E('(n)=>papRenfoProgressionBilanSemaine(prescriptionModel.renforcement,n)',n)
        def openP():
            click('#papRenfoDetailToggle');click('#papRenfoProgressionToggle');click('#papRenfoProgressionChevron')
        def actions(i):return L(f'#papRenfoAdvancedCalendar [data-renfo-calendar-session="{sid(i)}"]')
        def review(i):return L(f'#papRenfoCalendarReview [data-renfo-calendar-review="{sid(i)}"]')
        def save(i):return actions(i).get_by_role('button',name='Valider le calendrier',exact=True)
        def clear(i):return actions(i).get_by_role('button',name='Effacer le calendrier',exact=True)
        def row(i,n):return L(f'#papRenfoCalendarBody .pv-unified-session[data-calendar-week="{n}"][data-calendar-session="{sid(i)}"]')
        def cell(i,n,param):return L(f'#papRenfoCalendarBody tr[data-calendar-week="{n}"][data-calendar-session="{sid(i)}"] [data-calendar-edit="{param}"]')
        body='#papRenfoCalendarBody';footer='#papRenfoAdvancedCalendar > .pv-calendar-footer';confirm='#papRenfoCalendarConfirm';edit='#papRenfoCalendarEdit'
        E("""(()=>{const r=prescriptionModel.renforcement,a=r.seances[0],v=x=>({source:'seance',valeur:String(x)});papRenfoModifierSeance(r,a.id,{nom:'Séance A',frequence:v(2),duree:v(20)});const b=papRenfoCreerSeance(r);papRenfoModifierSeance(r,b.id,{nom:'Séance B',frequence:v(1),duree:v(15)});papRenfoRetenirToutesSeances(r);papProgressionHorizon(r,{valeur:12,unite:'semaines'});papProgressionModifierCibles(r,[{reference:{seanceId:a.id,parametre:'seance.duree'},choix:{methode:'cible',cible:30}},{reference:{seanceId:b.id,parametre:'seance.duree'},choix:{methode:'cible',cible:29}}]);})()""")
        openP();before=initial();click('#papRenfoCalendarGenerate')
        check(L(body+' .pv-calendar-week-row').count()==12,'12 semaines toutes visibles dans un même tableau')
        check(L(body+' .pv-calendar-page').count()==0,'pas de pagination')
        check(L(body+' .pv-calendar-column-head').count()==0 and 'Calcul des exercices partiel' not in L(body).inner_text(),'sans exercices : ni en-tête vide ni alerte partielle inutile')
        check(L(body+' .pv-calendar-week-row').last.get_attribute('data-calendar-week')=='12','dernière semaine sans clic supplémentaire')
        check(week(12)['travail']['volumeSecondes']==89*60,'volume de travail exact')
        check(L(body+' .pv-calendar-week-row').last.inner_text().find('89 min/sem.')>=0,'bilan global dans bandeau S12')
        check(cell(0,1,'seance.duree').count()==0 and cell(0,12,'seance.duree').count()==1,'S1 protégée, S12 éditable')
        check(row(0,12).inner_text().count('30 min (souhaitée)')==1,'durée souhaitée éditable affichée une seule fois en min/s')
        check(not ret(0) and not ret(1),'pas de validation implicite')
        check(L(body+' .pv-renfo-session-line').count()==24,'une ligne flexible par séance et semaine')
        check(row(0,12).locator('.pv-renfo-session-volume').inner_text().endswith('60 min/sem.'),'volume individuel visible avant retenue')
        check(L(footer).locator('#papRenfoHideCalendarBottom').count()==1 and L(footer).locator('.pv-calendar-retain').count()==2,'commandes en pied, Masquer conservé')
        check(L(body).get_by_role('button',name='Examiner le calendrier',exact=True).count()==0,'double validation supprimée')
        check(review(0).is_visible() and 'échéance' in review(0).inner_text(),'bilan avant clic visible')
        check(save(0).is_enabled() and save(1).is_enabled(),'deux validations indépendantes accessibles')
        check(L(body+' .pv-calendar-scroll').evaluate('e=>e.getBoundingClientRect().right<=document.querySelector("#papRenfoAdvancedCalendar").getBoundingClientRect().right+2'),'pas de débordement horizontal du tableau')
        if w==814:check(abs(row(0,12).locator('.pv-renfo-session-line strong').bounding_box()['y']-row(0,12).locator('.pv-renfo-session-volume').bounding_box()['y'])<6,'séance simple sur une ligne à 814 px')
        L(body+' .pv-calendar-scroll').screenshot(path=f'/tmp/R5_simple_{w}.png')
        # Retouche finale avant validation : avertissement réel visible sans examen supplémentaire.
        cell(0,12,'seance.duree').click();fill('#papRenfoCalendarEditValue',31);L(edit).get_by_role('button',name='OK',exact=True).click()
        check('Valeur finale' in review(0).inner_text() and 'différente de la cible' in review(0).inner_text(),'écart de cible visible avant validation')
        check(not ret(0) and initial()==before,'retouche sans mutation initiale ni retenue')
        save(0).scroll_into_view_if_needed();L(footer).scroll_into_view_if_needed();page.screenshot(path=f'/tmp/R5_avant_{w}.png')
        save(0).click();check(ret(0) and not ret(1),'premier clic retient uniquement A')
        kept=actions(0).get_by_role('button',name='✓ Calendrier validé',exact=True)
        check(kept.is_visible() and kept.is_disabled(),'statut vert après retenue effective')
        check(kept.evaluate('e=>getComputedStyle(e).color')=='rgb(40, 115, 67)','couleur verte effective')
        save(1).click();check(ret(0) and ret(1),'second calendrier validé en un clic distinct')
        check(week(12)['retenues']['volumeSecondes']==91*60,'retouche retenue et volume hebdo exact')
        check('Travail :' not in L(body+' .pv-calendar-week-row').last.inner_text() and 'Retenues :' not in L(body+' .pv-calendar-week-row').last.inner_text(),'pas de doublon travail et retenues identiques')
        check('Retenue :' not in row(0,12).inner_text(),'pas de répétition du bilan identique de séance')
        L(footer).scroll_into_view_if_needed();page.screenshot(path=f'/tmp/R5_apres_{w}.png')
        snap=state();clear(1).click();check(L(confirm).is_visible() and L(confirm).evaluate('e=>e.nextElementSibling.classList.contains("pv-calendar-footer")'),'confirmation effacement près du pied')
        L(confirm).get_by_role('button',name='Annuler',exact=True).click();check(state()==snap and not L(confirm).is_visible(),'annuler effacement sans mutation')
        clear(1).click();L(confirm).get_by_role('button',name='Confirmer l’effacement du calendrier',exact=True).click()
        check(ret(0) and not ret(1) and E('!prescriptionModel.renforcement.progression.seances[1].calendrier'),'effacement B ciblé, A conservé')
        check(initial()==before,'initiales inchangées après validation et effacement')
        snap=state();click('#papRenfoCalendarTableToggle');check(not L(body).is_visible() and not actions(0).is_visible(),'repli masque aussi les actions du tableau');click('#papRenfoCalendarTableToggle');check(state()==snap and actions(0).is_visible(),'réouverture sans mutation')
        check(not errors and not dialogs,'aucune exception ni dialogue inattendu');page.close()
        # Variante, retenue partielle, paliers caducs : fixtures du modèle réel, actions UI.
        page,errors,dialogs=makepage();L=page.locator;E=page.evaluate
        E("""(()=>{const r=prescriptionModel.renforcement,s=r.seances[0],v=x=>({source:'seance',valeur:String(x)});papRenfoModifierSeance(r,s.id,{frequence:v(2),duree:v(20),organisation:{format:'classique',restEx:'30'},exercices:[{id:'RM-18',dosage:{mode:'dyn',series:'2',reps:'8',repDuration:'3',rest:'60',restReps:'0'}}]});if(papRenfoArbitrageDuree(r,s.id).requis)papRenfoAccepterDureeCalculee(r,s.id);if(!papRenfoRetenirSeance(r,s.id).retenue)throw Error('initiale');papProgressionHorizon(r,{valeur:6,unite:'semaines'});const q=p=>({seanceId:s.id,occurrenceId:s.exercices[0].occurrenceId,parametre:p});papProgressionModifierCibles(r,[{reference:q('exercice.variante'),choix:{methode:'cible',cible:'RM-19',semaineChangement:4}},{reference:q('exercice.reps'),choix:{methode:'cible',cible:9}},{reference:{seanceId:s.id,parametre:'seance.frequence'},choix:{methode:'cible',cible:3}}]);const g=papRenfoProgressionGenererCalendrier(r,s.id,[q('exercice.variante'),q('exercice.reps')]);if(!g.ok)throw Error(JSON.stringify(g));})()""")
        snap=state();openP();check(state()==snap,'lecture avec avertissements sans mutation')
        check('Retenue partielle' in review(0).inner_text(),'retenue partielle affichée avant clic')
        check('Pompes genoux au sol → Pompes classiques' in review(0).inner_text() and 'S4' in review(0).inner_text() and 'vérifier dosage' in review(0).inner_text(),'variante et rappel clinique conservés')
        check(L(body+' .pv-renfo-single-exercise').count()==6,'exercice unique compact')
        check(cell(0,4,'exercice.variante').inner_text()=='Pompes classiques','variante effective dans calendrier')
        check(cell(0,1,'exercice.variante').count()==0,'variante initiale protégée')
        check(save(0).is_enabled(),'retenue partielle reste possible')
        click('#papRenfoCalendarConstants input');check(cell(0,4,'exercice.variante').count()==1,'variante toujours modifiable avec constantes');check(L(body+' .pv-calendar-column-head').count()==6,'vue complète accessible à la demande');click('#papRenfoCalendarConstants input')
        # Caducité via modification d'une cible et retour de vue.
        click('#papRenfoDetailToggle');E("""(()=>{const r=prescriptionModel.renforcement,s=r.seances[0];papProgressionModifierCibles(r,[{reference:{seanceId:s.id,occurrenceId:s.exercices[0].occurrenceId,parametre:'exercice.reps'},choix:{methode:'cible',cible:12}}]);})()""");click('#papRenfoProgressionToggle');cal=L('#papRenfoAdvancedCalendar');
        if not cal.evaluate('e=>e.open'):click('#papRenfoProgressionChevron')
        check(save(0).is_disabled() and review(0).locator('[data-renfo-review-reexam]').is_visible(),'caducité : refus sans réexamen explicite')
        snap=state();review(0).locator('[data-renfo-review-reexam]').check();check(state()==snap and save(0).is_enabled(),'cocher réexamen ne retient rien, possibilité explicite')
        check('Paliers existants conservés, sans recalcul' in review(0).inner_text() and 'Valeur finale' in review(0).inner_text(),'ancien palier et différence cible signalés')
        review(0).screenshot(path=f'/tmp/R5_reexamen_{w}.png')
        save(0).click();check(ret(0),'réexamen suivi du clic unique : retenue valide')
        check(E('prescriptionModel.renforcement.progression.seances[0].retenueCalendrier.references.length')==2,'retenue limitée aux deux lignes effectivement calculées')
        check(E('prescriptionModel.renforcement.progression.seances[0].cibles.length')==3,'objectif non retenu conservé')
        check(not errors and not dialogs,'aucune exception ni popup');page.close()
    browser.close();print(f'{n}/{n} contrôles R5 OK')
