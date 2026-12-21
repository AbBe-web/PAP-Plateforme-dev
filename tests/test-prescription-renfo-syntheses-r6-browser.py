"""R6 : synthèses internes et finition du récapitulatif R5. DOM complet, données fictives."""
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
            page.on('pageerror',lambda e:errors.append(str(e)));page.on('dialog',lambda d:(dialogs.append(d.message),d.dismiss()));page.route('**/*',lambda r:r.abort());page.set_content(html,wait_until='domcontentloaded',timeout=20000);page.wait_for_timeout(200);page.set_default_timeout(6000)
            page.evaluate("Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async t=>{window.copieR6=t;}}})")
            return page,errors,dialogs
        page,errors,dialogs=makepage();L=page.locator;E=page.evaluate
        def check(cond,label):
            global n
            assert cond,f'{w}: {label}; JS {errors}';n+=1;print('OK',w,label,flush=True)
        def click(s):L(s).click()
        def state():return E('JSON.stringify(prescriptionModel.renforcement)')
        def initial():return E('JSON.stringify(prescriptionModel.renforcement.seances)')
        def proj():return E('JSON.stringify(papRenfoProjeterPrescription(prescriptionModel.renforcement))')
        def sid(i):return E(f'prescriptionModel.renforcement.seances[{i}].id')
        def actions(i):return L(f'#papRenfoAdvancedCalendar [data-renfo-calendar-session="{sid(i)}"]')
        def save(i):actions(i).get_by_role('button',name='Valider le calendrier',exact=True).click()
        def openP():click('#papRenfoProgressionToggle')
        def refreshP():click('#papRenfoDetailToggle');openP()
        def showP():
            if not L('#papRenfoProgressionSummary').is_visible():click('#papRenfoShowSummary')
        def text():return L('#papRenfoProgressionSummary [data-renfo-summary-main]').inner_text()
        def stepText():return L('#papRenfoProgressionSummary [data-renfo-etapes-text]').inner_text()
        def openSteps():
            if not L('#papRenfoProgressionSummary [data-renfo-summary-etapes]').evaluate('e=>e.open'):click('#papRenfoProgressionSummary [data-renfo-summary-etapes] > summary')
            L('#papRenfoProgressionSummary [data-renfo-etapes-text] div').first.wait_for()
        E("""(()=>{const r=prescriptionModel.renforcement,a=r.seances[0],v=x=>({source:'seance',valeur:String(x)});papRenfoModifierSeance(r,a.id,{nom:'Séance A',frequence:v(2),duree:v(20)});const b=papRenfoCreerSeance(r);papRenfoModifierSeance(r,b.id,{nom:'Séance B',frequence:v(1),duree:v(15)});papRenfoRetenirToutesSeances(r);papRenfoProgressionEnregistrerHorizonSeance(r,a.id,{valeur:6,unite:'semaines'});papRenfoProgressionEnregistrerHorizonSeance(r,b.id,{valeur:8,unite:'semaines'});papProgressionModifierCibles(r,[{reference:{seanceId:a.id,parametre:'seance.duree'},choix:{methode:'cible',cible:30}},{reference:{seanceId:b.id,parametre:'seance.duree'},choix:{methode:'cible',cible:29}}]);})()""")
        click('#papRenfoDetailToggle');snap=state();docs=proj();beforeInitial=initial();click('#papRenfoShowSummary');t=L('#papRenfoSummaryText').inner_text()
        check('55 min/sem.' in t and '20 min/séance' in t and '15 min/séance' in t,'synthèse initiale multi-séances exacte')
        check('non renseignée' not in t and 'Non précisées' not in t and 'Intensité' not in t and 'Zones :' not in t,'paramètres facultatifs absents omis')
        check('55 min/sem.' in L('#papRenfoSummaryText strong').first.inner_text(),'bilan initial entier en gras')
        check(state()==snap and proj()==docs,'lecture initiale pure')
        L('#papRenfoSummary').screenshot(path=f'/tmp/R6_initiale_{w}.png')
        openP();click('#papRenfoObjectifsSeuls');showP()
        check('Objectifs retenus' in text() and 'Calendrier non calculé' in text(),'objectifs seuls distincts du calendrier')
        check('55 min/sem.' in text() and '89 min/sem.' in text(),'bilan départ et cible des objectifs seuls')
        check('maintien après S6' in text(),'échéance locale et maintien explicites')
        check(L('[data-renfo-summary-etapes]').count()==0,'aucune étape inventée avant validation')
        if not L('#papRenfoAdvancedCalendar').evaluate('e=>e.open'):click('#papRenfoProgressionChevron')
        click('#papRenfoCalendarGenerate')
        check('Calendrier de travail calculé, non retenu' in text(),'calendrier de travail identifié')
        check(L('[data-renfo-summary-etapes]').count()==0,'calendrier de travail non exporté en étapes')
        E("""(()=>{const r=prescriptionModel.renforcement,a=r.seances[0];papProgressionModifierRetouche(r,a.id,{seanceId:a.id,parametre:'seance.duree'},6,31);})()""");refreshP();showP()
        check('91 min/sem.' in text() and '89 min/sem.' in text(),'travail retouché et objectifs retenus distingués')
        save(0);showP()
        check('S6 retenue : 31 min' in text() and '(retouche)' in text(),'valeur finale effectivement retenue')
        check(L('[data-renfo-summary-etapes]').count()==1 and not L('[data-renfo-summary-etapes]').evaluate('e=>e.open'),'étapes accessibles mais repliées')
        snap=state();openSteps();t=stepText()
        check('aucun total global complet' in t and 'Séance B :' not in t and 'S8 —' not in t,'étapes partielles : aucune séance B non validée ni faux total')
        check('Séance A (maintien après S6)' in t and '31 min/séance' in t,'retouche finale maintenue après échéance')
        check(state()==snap,'ouverture étapes pure')
        save(1);showP();openSteps();t=stepText()
        check('S8 — 3 séances/sem. · 91 min/sem.' in t,'bilan S8 retenu complet exact')
        check('Séance B : 1 séance/sem. · 29 min/séance' in t,'séance B retenue présente')
        check('aucun total global complet' not in t,'plus d’alerte de retenue partielle')
        check(L('#papRenfoCalendarBody .pv-calendar-constants').filter(has_text='Séance A').count()==1 and 'Constantes :' in L('#papRenfoCalendarBody .pv-calendar-constants').filter(has_text='Séance A').inner_text(),'récapitulatif A sur une seule ligne')
        check(L('#papRenfoCalendarBody .pv-calendar-constants').filter(has_text='Séance B').count()==1 and '✓ Calendrier validé' in L('#papRenfoCalendarBody .pv-calendar-constants').filter(has_text='Séance B').inner_text(),'récapitulatif B sur une seule ligne')
        L('#papRenfoCalendarBody .pv-calendar-constants').first.screenshot(path=f'/tmp/R6_recap_{w}.png')
        L('#papRenfoProgressionSummary').get_by_role('button',name='Copier les étapes',exact=True).click();check(E('window.copieR6')==t,'copie étapes séparée et exacte')
        L('#papRenfoProgressionSummary').get_by_role('button',name='Copier la synthèse progressive',exact=True).click();check('S8 —' not in E('window.copieR6') and '91 min/sem.' in E('window.copieR6'),'copie synthèse sans déroulé des semaines')
        check(initial()==beforeInitial and proj()==docs,'sorties et prescription initiale préservées')
        L('#papRenfoProgressionSummary').screenshot(path=f'/tmp/R6_etapes_{w}.png')
        click('#papRenfoProgressionSummary [data-renfo-summary-etapes] > summary');L('#papRenfoProgressionSummary').screenshot(path=f'/tmp/R6_progressif_{w}.png')
        # La caducité d'une seule séance ne publie plus ses étapes, mais préserve A.
        E("""(()=>{const r=prescriptionModel.renforcement,b=r.seances[1];papProgressionModifierCibles(r,[{reference:{seanceId:b.id,parametre:'seance.duree'},choix:{methode:'cible',cible:35}}]);})()""");refreshP();showP();openSteps();t=stepText()
        check('Séance B :' not in t and 'aucun total global complet' in t,'caducité ciblée des étapes')
        check('Séance A' in t,'étapes valides A préservées')
        check(not errors and not dialogs,'aucune exception JS ni popup')
        page.close()
        # Source calculée exacte : les secondes ne sont pas converties en minutes décimales.
        page,errors,dialogs=makepage();L=page.locator;E=page.evaluate
        E("""(()=>{const r=prescriptionModel.renforcement,s=r.seances[0],v=x=>({source:'seance',valeur:String(x)});papRenfoModifierSeance(r,s.id,{frequence:v(2),duree:v(20),exercices:[{id:'RM-01',dosage:{mode:'dyn',series:'2',reps:'8',repDuration:'3',rest:'30',restReps:'0',note:'Consigne <test>'}}]});papRenfoAccepterDureeCalculee(r,s.id);if(!papRenfoRetenirSeance(r,s.id).retenue)throw Error('initiale');papProgressionHorizon(r,{valeur:6,unite:'semaines'});papProgressionModifierCibles(r,[{reference:{seanceId:s.id,occurrenceId:s.exercices[0].occurrenceId,parametre:'exercice.reps'},choix:{methode:'cible',cible:18}}]);})()""")
        click('#papRenfoDetailToggle');click('#papRenfoShowSummary');t=L('#papRenfoSummaryText').inner_text()
        check('1 min 18 s/séance' in t and '2 min 36 s/sem.' in t,'initiale durée calculée exacte min/s')
        check('Consigne <test>' in t and L('#papRenfoSummaryText test').count()==0,'consigne individuelle littérale conservée')
        openP();click('#papRenfoValidateSimple');showP();save(0);showP();t=text()
        check('2 min 36 s/sem.' in t and '4 min 36 s/sem.' in t and '4,6 min' not in t,'bilan progressif exact en min/s')
        check('Assis-debout sur chaise' in t and '8 rep' in t and '18 rep' in t,'dose exercice et cible nommées')
        openSteps();t=stepText();check('S6 — 2 séances/sem. · 4 min 36 s/sem.' in t and '2 min 18 s/séance' in t,'étapes calculées exactes')
        check(not errors and not dialogs,'aucune exception source calculée')
        page.close()
        # Variante retenue partiellement + maintien signé d'une autre séance.
        page,errors,dialogs=makepage();L=page.locator;E=page.evaluate
        E("""(()=>{const r=prescriptionModel.renforcement,s=r.seances[0],v=x=>({source:'seance',valeur:String(x)});papRenfoModifierSeance(r,s.id,{nom:'Pompes',frequence:v(2),duree:v(20),organisation:{format:'classique',restEx:'30'},exercices:[{id:'RM-18',dosage:{mode:'dyn',series:'2',reps:'8',repDuration:'3',rest:'60',restReps:'0'}}]});if(papRenfoArbitrageDuree(r,s.id).requis)papRenfoAccepterDureeCalculee(r,s.id);if(!papRenfoRetenirSeance(r,s.id).retenue)throw Error('initiale');const b=papRenfoCreerSeance(r);papRenfoModifierSeance(r,b.id,{nom:'Maintien B',frequence:v(1),duree:v(15)});papRenfoRetenirSeance(r,b.id);papRenfoProgressionEnregistrerHorizonSeance(r,s.id,{valeur:6,unite:'semaines'});papRenfoProgressionEnregistrerHorizonSeance(r,b.id,{valeur:8,unite:'semaines'});papRenfoProgressionRetenirMaintien(r,b.id);const q=p=>({seanceId:s.id,occurrenceId:s.exercices[0].occurrenceId,parametre:p});papProgressionModifierCibles(r,[{reference:q('exercice.variante'),choix:{methode:'cible',cible:'RM-19',semaineChangement:4}},{reference:q('exercice.reps'),choix:{methode:'cible',cible:9}},{reference:{seanceId:s.id,parametre:'seance.frequence'},choix:{methode:'cible',cible:3}}]);const g=papRenfoProgressionGenererCalendrier(r,s.id,[q('exercice.variante'),q('exercice.reps')]);if(!g.ok)throw Error(JSON.stringify(g));})()""")
        click('#papRenfoDetailToggle');openP()
        if not L('#papRenfoAdvancedCalendar').evaluate('e=>e.open'):click('#papRenfoProgressionChevron')
        save(0);showP();t=text()
        check('Calendrier retenu (partiel)' in t and 'Objectifs retenus (2/3)' in t,'retenue partielle des cibles explicite')
        check('Pompes genoux au sol' in t and 'Pompes classiques' in t and 'changement S4' in t,'variante et date de changement préservées')
        check('Maintien B : Séance maintenue' in t,'maintien signé dans synthèse')
        openSteps();t=stepText();check('aucun total global complet' in t and 'Pompes (retenue partielle)' in t,'aucun total complet sur retenue partielle')
        check('Maintien B (maintien) : 1 séance/sem. · 15 min/séance' in t,'maintien signé restitué aux étapes')
        check('Variante technique Pompes classiques' in t and '3 séances/sem.' not in t,'variante retenue, cible fréquence non retenue exclue')
        check(not errors and not dialogs,'aucune exception sur variante et maintien')
        page.close()
    browser.close();print(f'{n}/{n} contrôles R6 OK')
