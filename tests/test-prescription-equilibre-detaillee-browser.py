"""Équilibre D : DOM complet hors HTTP ; scénarios fictifs, aucune dose recommandée."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import re,os
root=Path(__file__).resolve().parents[1];p=root/'medecin/generateur-crc/index.html';html=p.read_text()
html=re.sub(r'<script src="([^"]+)"></script>',lambda m:'' if m[1].startswith('https://') else '<script>'+(p.parent/m[1]).read_text()+'</script>',html)
html=re.sub(r'<link[^>]*href="../../css/style-global.css"[^>]*>',lambda m:'<style>'+(root/'css/style-global.css').read_text()+'</style>',html)
caps=Path(os.environ.get('PAP_CAPTURE_DIR','/tmp/eqd_proof'));caps.mkdir(parents=True,exist_ok=True)
n=0
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox'])
    for w in [int(v) for v in os.environ.get('PAP_TEST_WIDTHS','814,740,686,650,390,320').split(',')]:
        page=browser.new_page(viewport={'width':w,'height':1000},has_touch=w<=390,is_mobile=w<=390);errors=[];page.on('pageerror',lambda e:errors.append(str(e)));page.on('dialog',lambda d:d.accept());page.route('**/*',lambda r:r.abort());page.set_content(html,wait_until='domcontentloaded',timeout=20000);page.wait_for_timeout(150);page.set_default_timeout(5000)
        # Scénario historique : conserver la convention antérieure à EQ1 explicitement.
        page.evaluate("papEquilibreState().seances[0].dosage=papSouplesseDosageVierge()")
        L=page.locator;E=page.evaluate;host=L('#papEquilibreV1')
        def check(cond,label):
            global n
            assert cond,f'{w}: {label}; JS {errors}';n+=1;print('OK',w,label,flush=True)
        def eq(id):return L('#papEquilibre'+id)
        def click(id):eq(id).click()
        def fill(el,v):
            if isinstance(el,str):el=eq(el)
            el.scroll_into_view_if_needed()
            if el.evaluate('e=>e.readOnly'):
                el.click();L('#papRenfoSuggestionPortal [data-pap-manual]').click()
            el.fill(str(v));el.blur()
        def goal(v):
            click('ObjectivesToggle');eq('ObjectivesMenu').locator('[data-pap-eq-choice]').filter(has_text=v).click();page.keyboard.press('Escape')
        def dose(k,v):fill(host.locator(f'[data-pap-sm-dose="{k}"]'),v)
        def state():return E('JSON.stringify(prescriptionModel.equilibre)')
        def curr():return E('papEquilibreState().seances[0]')
        def project():return E('papEquilibreProjeterPrescription(papEquilibreState()).activites')
        base=state();other=E('JSON.stringify([prescriptionModel.endurance,prescriptionModel.renforcement,prescriptionModel.souplesse,prescriptionModel.sedentarite])')
        fill('Frequency','2');fill('Duration','15');click('Retain');before=state();click('DetailToggle')
        check(state()==before and eq('Detail').is_visible() and eq('ProgressionToggle').is_enabled(),'S vers D sans mutation')
        check(eq('ObjectivesCompact').is_visible() and eq('ContextRow').locator('#papEquilibreObjectivesCompact').count()==1 and eq('ObjectivesMenu').locator('[data-pap-eq-choice]').count()==4,'quatre objectifs cumulables dans le même menu déplacé en D')
        check(eq('ExerciseLibrary').locator('input').count()==18 and eq('ExerciseLibrary').locator('h5').count()==6,'18 candidats / six familles, aucun préchoix')
        check(eq('SelectedList').is_hidden(),'dosage individuel replié')
        check(eq('Assistance').is_visible() and eq('Assistance').input_value()=='' and eq('Assistance').locator('option').count()==6 and eq('LegacyConditions').is_hidden(),'deux champs utiles, aucune condition présélectionnée')
        check(eq('ToggleCatalog').is_disabled(),'catalogue complet sans objectifs')
        check(E("()=>{const a=['Practice','Equipment','Assistance'].map(x=>document.getElementById('papEquilibre'+x).getBoundingClientRect());return a.every(x=>Math.abs(x.height-36)<1&&Math.abs(x.width-a[0].width)<1)&&true;}"),'trois champs contexte homogènes 36 px et alignés ou repliés')
        check(E("()=>{const h=document.getElementById('papEquilibreV1'),r=h.getBoundingClientRect();return [...h.querySelectorAll('input,button,select,textarea')].filter(e=>e.getClientRects().length&&getComputedStyle(e).visibility!=='hidden'&&e.getBoundingClientRect().width>0).every(e=>{const b=e.getBoundingClientRect();return b.left>=r.left-1&&b.right<=r.right+1;});}"),'commandes visibles sans débordement')
        check(E("()=>{const a=['DoseWarmup','DoseCooldown'].map(x=>document.getElementById('papEquilibre'+x).getBoundingClientRect());return Math.abs(a[0].top-a[1].top)<1&&Math.abs(a[0].width-a[1].width)<1;}"),'échauffement et retour au calme alignés sur une ligne')
        if w in [814,390,320]:host.screenshot(path=str(caps/f'EQ_D_vierge_{w}.png'))
        goal('Coordination / agilité');fill('Name','Séance A');fill('Practice','Exercices de marche');fill('Equipment','Chaise stable');eq('Assistance').select_option('En présence d’une autre personne');fill('Notes','Adaptation personnelle — support stable, sol dégagé, consignes discutées')
        check(len(project())==0 and E('papEquilibreState().general.materiel')=='Chaise stable','modification invalide retenue ; matériel général')
        before=state();click('ToggleCatalog');check(state()==before and 0<eq('ExerciseLibrary').locator('input').count()<18 and eq('ExerciseLibrary').locator('[data-pap-exercise-id="EQ-1-1"]').count()==0,'filtre fonctionnel volontaire sans modification état');click('ToggleCatalog');check(state()==before and eq('ExerciseLibrary').locator('input').count()==18,'catalogue complet restauré')
        eq('ExerciseLibrary').locator('[data-pap-exercise-id="EQ-1-1"]').check();eq('ExerciseLibrary').locator('[data-pap-exercise-id="EQ-2-1"]').check();check(len(curr()['exercices'])==2 and eq('SelectedList').is_hidden(),'choix volontaire et repli maintenu')
        # Calcul partiel : lien exact et surlignage sans mutation ; ouvre le dosage individuel.
        eq('DoseFormat').select_option('circuit');before=state();report=eq('DurationReport');jump=report.locator('[data-sm-duration-jump]').filter(has_text='Nombre de tours');check(jump.is_visible(),'alerte visible avec lien vers tours');jump.click();check(state()==before and eq('DoseTours').get_attribute('data-sm-duration-mark') is not None and eq('DoseTours').evaluate('e=>document.activeElement===e'),'lien tours cible exacte, focus et surlignage sans mutation');dose('Tours','1');check(eq('DoseTours').get_attribute('data-sm-duration-mark') is None,'surlignage retiré après correction');eq('DoseFormat').select_option('successive');before=state();report.locator('[data-sm-duration-jump]').filter(has_text='Pieds rapprochés : durée').click();check(state()==before and eq('SelectedList').is_visible() and eq('SelectedList').locator('li').first.locator('.pv-dose-editor [data-pap-sm-individual=timedDuration]').get_attribute('data-sm-duration-mark') is not None,'lien durée ouvre le bon exercice et surligne le champ exact');click('ToggleSelected');
        dose('Series','2');dose('Time','30');dose('RestSeriesMin','0');dose('RestSeriesSec','15');dose('TransitionMin','0');dose('TransitionSec','10');dose('Warmup','0');dose('Cooldown','0');click('ApplyCommon')
        check(all(x['dosage']['series']=='2' and x['dosage']['timedDuration']=='30' for x in curr()['exercices']),'dosage commun appliqué')
        check(eq('SelectedList').is_hidden() and 'appliqué' in eq('ApplyCommon').inner_text(),'statut effectif et repli')
        click('ToggleSelected');row=eq('SelectedList').locator('li').first;
        if row.locator('.pv-dose-editor').is_hidden():row.locator('[data-sm-ex-action="adapt"]').click()
        fill(row.locator('.pv-dose-editor [data-pap-sm-individual="timedDuration"]'),'40');fill(row.locator('[data-pap-sm-individual="note"]'),'Appui individuel ; aide individuelle ; note individuelle')
        dose('Time','35');click('ApplyCommon');check([x['dosage']['timedDuration'] for x in curr()['exercices']]==['40','35'],'provenance : valeur personnalisée protégée, commune actualisée')
        # 2 x 40 + 15 + 2 x 35 + 15 + 10 = 190 s, pauses reps non précisées => estimation si applicable.
        check('Appui individuel' in curr()['exercices'][0]['dosage']['note'],'appuis individuels conservés')
        fill('Duration','');c=E('papSouplesseCalculDuree(papEquilibreState(),papEquilibreState().seances[0].id)');print('CALCUL',c,flush=True)
        check(c['total']==190 and c['complete'] and not c['estimated'],'calcul exact sans tempo implicite')
        click('RetainSession');check(len(project())==1 and project()[0]['duree']['secondes']==190 and eq('Weekly').inner_text()=='6 min 20 s','durée exacte seule retenue et bilan')
        check('Appui individuel' in project()[0]['type'] and 'En présence d’une autre personne' in project()[0]['type'],'adaptations projetées')
        fill('Duration','15');click('RetainSession');check(len(project())==0 and 'Arbitrer' in eq('Feedback').inner_text(),'écart bloque retenue sans arbitrage')
        eq('DurationReport').locator('[data-sm-arbitrage="accepter"]').click();click('RetainSession');check(project()[0]['duree']['secondes']==190,'arbitrage calculée explicite')
        if w in [814,390]:host.screenshot(path=str(caps/f'EQ_D_dosage_{w}.png'))
        before=state();click('Normal');check(state()==before and eq('Frequency').is_disabled() and eq('Duration').is_disabled(),'retour S protégé sans perte');check(eq('WeeklyLabel').inner_text()=='Temps hebdomadaire prévu' and eq('Weekly').inner_text()=='6 min 20 s' and eq('Protected').is_hidden(),'bilan compact après arbitrage calculé');click('DetailToggle');check(state()==before,'retour D identique')
        first=curr();click('AddSessionBottom');eq('CreateChoices').locator('[data-pap-prefill-from]').first.click();check(E('papEquilibreState().seances.length')==2,'ajout en bas et préremplissage')
        second=E('papEquilibreState().seances[1]');check(second['nom']=='' and second['frequence']['valeur']=='' and second['exercices']==[] and second['statut']=='brouillon','préremplissage sans données individuelles')
        click('Retain');check(len(project())==2,'retenue globale si préremplissage valide')
        # Nouvelle séance vierge : global ne détruit pas les retenues déjà valides.
        click('AddSession');click('CreateBlank');click('Retain');check(len(project())==2 and 'Renseigner' in eq('Feedback').inner_text(),'échec global conserve retenues')
        click('RemoveSession');check(E('papEquilibreState().seances.length')==2 and len(project())==2,'retrait ciblé')
        # Second session prefilled without frequency: no invented global total.
        click('Normal');check(eq('GlobalVolume').is_hidden() and eq('WeeklyLabel').inner_text()=='Temps hebdomadaire prévu' and eq('Weekly').inner_text()=='À préciser','S multi retenu : ligne unique, total inconnu explicite');click('DetailToggle')
        if w==814:
            for mode in ['long','paragraph','medical','patient','ordonnance','apa']:
                E('mode=>displayGeneratedDocument(mode,prepareDocumentData())',mode);page.wait_for_timeout(60);text=L('#outputContainer').inner_text();copy=E('renderedOutput.text');check(all('Appui individuel' in x and '3 min 10 s/séance' in x for x in [text,copy]),mode+' : dosage et adaptations')
        click('Exclude');check(len(project())==0,'exclusion multi');click('Exclude');check(len(project())==2,'réactivation')
        click('Reset');check(state()==base and eq('Detail').is_hidden(),'reset complet composante')
        if w==814:
            click('DetailToggle');dose('Series','2');dose('Time','25');click('ApplyCommon');check('préparé' in eq('ApplyCommon').inner_text() and not curr()['exercices'],'dosage préparé, aucun exercice créé')
            eq('ExerciseLibrary').locator('[data-pap-exercise-id="EQ-1-2"]').check();check(curr()['exercices'][0]['dosage']['timedDuration']=='25','reprise volontaire du dosage préparé')
            fill('ExerciseSearch','tandem');check(eq('ExerciseLibrary').locator('input').count()==1,'recherche fonctionnelle');fill('ExerciseSearch','');check(eq('ToggleCatalog').is_disabled(),'sans objectif, pas de filtre arbitraire');goal('Coordination / agilité');click('ToggleCatalog');check(eq('ExerciseLibrary').locator('[data-pap-exercise-id="EQ-1-2"]').count()==1,'filtre conserve exercice sélectionné');click('ToggleCatalog')
            fill('FreeExerciseName','Exercice libre fictif');click('AddFreeExercise');check(len(curr()['exercices'])==2 and curr()['exercices'][1]['libre'],'exercice libre')
            click('ToggleSelected');row=eq('SelectedList').locator('li').first;row.locator('[data-sm-ex-action="adapt"]').click();fill(row.locator('[data-pap-sm-individual="note"]'),'Adaptation gardée');click('ClearExerciseDoses');check(curr()['exercices'][0]['dosage']['note']=='Adaptation gardée' and curr()['exercices'][0]['dosage']['timedDuration']=='','effacer dosages garde adaptations')
            click('ResetDose');check(len(curr()['exercices'])==2 and curr()['dosage']['Time']=='','reset dosage commun ciblé')
            click('ResetExercises');check(not curr()['exercices'],'reset exercices ciblé');click('Reset')
            # Reproduction du cas utilisateur : 2 x 15 + 1 x 5 = 35, arbitrage souhaité malgré calcul exact distinct.
            click('DetailToggle');fill('Frequency','2');fill('Duration','15');goal('Équilibre fonctionnel / marche');eq('ExerciseLibrary').locator('[data-pap-exercise-id="EQ-1-2"]').check();dose('Series','1');dose('Time','30');dose('Warmup','0');dose('Cooldown','0');click('ApplyCommon');eq('DurationReport').locator('[data-sm-arbitrage="souhaitee"]').click();click('RetainSession');check(project()[0]['duree']['valeur']=='15','arbitrage souhaité conservé')
            click('AddSessionBottom');click('CreateBlank');fill('Frequency','1');fill('Duration','5');click('Retain');before=state();click('Normal');check(state()==before and eq('Weekly').inner_text()=='35 min' and eq('WeeklyLabel').inner_text()=='Temps hebdomadaire prévu' and eq('GlobalVolume').is_hidden() and eq('Protected').is_hidden(),'S après retenue multi : une ligne 35 min, aucune perte')
            click('ShowSummary');check('Durée souhaitée retenue' not in eq('SummaryText').inner_text() and '15 min/séance' in eq('SummaryText').inner_text() and '5 min/séance' in eq('SummaryText').inner_text(),'synthèse compacte sans trace arbitrage redondante');host.screenshot(path=str(caps/'EQ_S_multi_35.png'));click('DetailToggle');check(state()==before and 'Durée souhaitée retenue' in project()[0]['type'],'trace documentaire et modèle préservés')
            # Anciennes données injectées dans le modèle uniquement pour vérifier leur compatibilité.
            E("()=>{const r=papEquilibreState(),s=r.seances[1];papEquilibreModifier(r,'appuis','Support ancien',s.id);papEquilibreModifier(r,'assistance','Assistance ancienne libre',s.id);papEquilibreModifier(r,'environnement','Sol ancien',s.id);}");click('Normal');click('DetailToggle');check(eq('LegacyConditions').is_visible() and eq('Support').input_value()=='Support ancien' and eq('Environment').input_value()=='Sol ancien' and eq('Assistance').input_value()=='Assistance ancienne libre','anciennes valeurs affichées et non effacées');click('Reset')
        check(other==E('JSON.stringify([prescriptionModel.endurance,prescriptionModel.renforcement,prescriptionModel.souplesse,prescriptionModel.sedentarite])'),'autres composantes intactes')
        check(not errors,'aucune exception JS');page.close()
    browser.close();print(f'{n}/{n} contrôles Équilibre D DOM OK')
