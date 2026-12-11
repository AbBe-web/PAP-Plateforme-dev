"""7.10c-3b-2 : contrôle DOM complet, composants Renfo partagés, valeurs fictives."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import re,os
root=Path(__file__).resolve().parents[1];p=root/'medecin/generateur-crc/index.html';html=p.read_text()
html=re.sub(r'<script src="([^"]+)"></script>',lambda m:'' if m[1].startswith('https://') else '<script>'+(p.parent/m[1]).read_text()+'</script>',html)
html=re.sub(r'<link[^>]*href="../../css/style-global.css"[^>]*>',lambda m:'<style>'+(root/'css/style-global.css').read_text()+'</style>',html)
caps=Path(os.environ.get('PAP_CAPTURE_DIR','/tmp/smproof'));caps.mkdir(parents=True,exist_ok=True)
n=0
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox'])
    for w in [814,740,686,650,390,320]:
        page=browser.new_page(viewport={'width':w,'height':1000},has_touch=w<=390,is_mobile=w<=390);errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)));page.on('dialog',lambda d:d.accept());page.route('**/*',lambda r:r.abort());page.set_content(html,wait_until='domcontentloaded',timeout=20000);page.wait_for_timeout(120);page.set_default_timeout(5000)
        L=page.locator;E=page.evaluate
        def check(cond,label):
            global n
            assert cond,f'{w}: {label}; JS {errors}';n+=1;print('OK',w,label,flush=True)
        def sm(id):return L('#papSouplesse'+id)
        def click(id):sm(id).click()
        def dose(key):return L(f'#papSouplesseV1 [data-pap-sm-dose="{key}"]')
        def ex(ref):return L(f'#papSouplesseExerciseLibrary [data-pap-exercise-id="{ref}"]')
        def fill(el,v):
            el.scroll_into_view_if_needed()
            if el.evaluate('e=>e.readOnly'):
                el.click();L('#papRenfoSuggestionPortal [data-pap-manual]').click()
            el.fill(str(v));el.blur()
        def data():return E('papSouplesseState().seances[0]')
        def row(i=0):return sm('SelectedList').locator('[data-sm-occurrence]').nth(i)
        def field(k,i=0):return row(i).locator(f'[data-pap-sm-individual="{k}"]:visible').last
        def green():return all(sm(id).evaluate('e=>e.classList.contains("pv-dosage-applied")') for id in ['ApplyCommon','ApplyCommonNear'])
        def bg(id):return sm(id).evaluate('e=>getComputedStyle(e).backgroundColor')
        def css(id):return sm(id).evaluate('e=>{const s=getComputedStyle(e);return [s.fontFamily,s.fontSize,s.fontWeight,s.backgroundColor,s.borderColor,s.color]}')
        box=sm('V1');card=sm('SessionCard');other=E('JSON.stringify([prescriptionModel.endurance,prescriptionModel.renforcement,prescriptionModel.sedentarite])')
        base=E('JSON.stringify(papSouplesseState())')
        click('DetailToggle');check(sm('ExercisePanel').is_visible() and sm('SelectedPanel').is_visible() and not data()['exercices'],'catalogue visible, aucun choix imposé')
        check(sm('ExerciseLibrary').locator('input').count()==6,'six prioritaires affichés')
        click('ToggleCatalog');check(sm('ExerciseLibrary').locator('input').count()==16,'catalogue complet exact 16');click('ToggleCatalog')
        fill(sm('ExerciseSearch'),'SM-10');check(sm('ExerciseLibrary').locator('input').count()==1 and ex('SM-10').count()==1,'recherche hors prioritaires');fill(sm('ExerciseSearch'),'')
        fill(dose('Series'),2);fill(dose('Reps'),5);fill(dose('Time'),20);dose('Basis').select_option('per_rep');fill(dose('RestSeriesSec'),0)
        page.mouse.move(0,0);blue=css('ApplyCommon');check(blue[1:]==css('ApplyCommonNear')[1:] and blue[1:3]==['11px','400'] and blue[3]=='rgb(227, 239, 255)','deux commandes bleues identiques, typographie 11/400')
        click('ApplyCommon');check(data()['dosage']['prepare'] and not green() and 'Aucun exercice dosé' in sm('DoseStatus').inner_text(),'préparation volontaire, pas de vert à vide')
        ex('SM-02').check();check(data()['exercices'][0]['dosage']['timedDuration']=='20' and data()['exercices'][0]['dosage']['durationBasis']=='per_rep','application effective après choix volontaire')
        page.mouse.move(0,0);check(green() and css('ApplyCommon')[1:]==css('ApplyCommonNear')[1:] and bg('ApplyCommon')=='rgb(233, 245, 235)' and sm('ApplyCommon').inner_text()=='✓ Dosage appliqué','vrai vert, deux boutons synchronisés')
        # compare directly with real reference CSS in Renfo, no class fabrication. Use model/DOM independently after checking state later.
        ex('SM-09').check();check(len(data()['exercices'])==2 and data()['exercices'][1]['dosage']['reps']=='5' and green(),'reprise future volontaire et verte')
        click('CancelPrepared');check(not data()['dosage']['prepare'] and green(),'annulation reprise future sans effacer doses')
        if w in [686,390,814]:box.screenshot(path=str(caps/f'SM_catalogue_vert_{w}.png'))
        click('ToggleSelected');row().locator('[data-sm-ex-action="adapt"]').click();check(field('durationBasis').input_value()=='per_rep','éditeur convention et répétitions/durée')
        fill(field('reps'),8);check(data()['exercices'][0]['dosage']['reps']=='8' and not green(),'personnalisation invalide feedback')
        fill(dose('Reps'),6);click('ApplyCommonNear');page.mouse.move(0,0);check(data()['exercices'][0]['dosage']['reps']=='8' and data()['exercices'][1]['dosage']['reps']=='6' and green(),'valeurs héritées actualisées, personnalisées protégées')
        fill(field('timedDuration'),25);dose('Basis').select_option('per_set');fill(dose('Time'),30);click('ApplyCommon');check(data()['exercices'][0]['dosage']['timedDuration']=='25' and data()['exercices'][0]['dosage']['durationBasis']=='per_rep' and data()['exercices'][1]['dosage']['durationBasis']=='per_set','convention de durée protégée')
        field('side').select_option('separate');check(field('rightReps').is_visible() and field('leftDuration').is_visible() and not green(),'D/G distinct, pas de faux vert')
        fill(field('rightReps'),3);fill(field('rightDuration'),12);fill(field('leftReps'),4);fill(field('leftDuration'),18);fill(field('variant'),'Variante fictive');fill(field('note'),'Consigne fictive');field('timeSides').select_option('each')
        if w in [686,390]:row().screenshot(path=str(caps/f'SM_adaptations_{w}.png'))
        fill(field('restSec'),60);click('RetainSession');check(data()['statut']=='brouillon' and sm('Feedback').inner_text(),'secondes invalides bloquent la retenue');fill(field('restSec'),0)
        fill(sm('Frequency'),2);fill(sm('Duration'),10);click('RetainSession');check(data()['statut']=='retenue','retenue volontaire avec exercices et durée souhaitée')
        click('ShowSummary');check('Variante fictive' in sm('SummaryText').inner_text() and 'D : 3 répétition' in sm('SummaryText').inner_text(),'synthèse doses réelles')
        if w==814:
            for mode in ['long','paragraph','medical','patient','ordonnance','apa']:
                E('mode=>displayGeneratedDocument(mode,prepareDocumentData())',mode);page.wait_for_timeout(75)
                t=L('#outputContainer').inner_text().lower();check('chat-vache' in t and 'variante fictive' in t and '18 s/' in t,mode+' : exercices et dose individuelle retenue')
        snap=E('JSON.stringify(papSouplesseState())');click('ToggleExerciseChoice');check(sm('ExerciseChoiceBody').is_hidden() and E('JSON.stringify(papSouplesseState())')==snap,'repli catalogue sans mutation');click('ExerciseHeadingToggle');check(sm('ExerciseChoiceBody').is_visible(),'réouverture catalogue');click('HideSelectedBottom');check(sm('SelectedList').is_hidden() and sm('ApplyCommonNear').is_visible(),'repli dosage et bouton proche préservé');click('ToggleSelected');check(sm('SelectedList').is_visible(),'réouverture dosage')
        sm('Zones').locator('label').filter(has_text='Membres supérieurs').click();check(len(data()['exercices'])==2 and 'hors zones conservé' in sm('ExerciseHint').inner_text(),'filtrage non destructif');click('Preset');check(len(data()['exercices'])==3 and data()['exercices'][-1]['id']=='SM-12' and data()['exercices'][-1]['dosage']['reps']=='','programme volontaire selon zone sans dose imposée')
        fill(sm('FreeExerciseName'),'Mouvement libre fictif');click('AddFreeExercise');check(data()['exercices'][-1]['libre'] and data()['exercices'][-1]['name']=='Mouvement libre fictif','ajout libre')
        row(3).locator('[data-sm-ex-action="up"]').click();check(data()['exercices'][2]['libre'],'réorganisation explicite')
        check(not E('papSouplesseProjeterPrescription(papSouplesseState()).activites.length'),'modification invalide retenue')
        click('ResetDose');check(len(data()['exercices'])==4 and data()['exercices'][0]['dosage']['rightDuration']=='12','reset commun préserve exercices et doses')
        click('ClearExerciseDoses');check(data()['exercices'][0]['dosage']['rightDuration']=='' and data()['exercices'][0]['dosage']['note']=='Consigne fictive','effacement doses ciblé, adaptations conservées')
        click('ResetExercises');check(not data()['exercices'] and not green(),'reset exercices ciblé')
        click('Normal');check(sm('ExercisePanel').is_hidden() and sm('SelectedPanel').is_hidden(),'S reste compacte')
        check(E('JSON.stringify([prescriptionModel.endurance,prescriptionModel.renforcement,prescriptionModel.sedentarite])')==other and not errors,'autres composantes intactes, aucune exception')
        click('Reset');check(E('JSON.stringify(papSouplesseState())')==base,'reset local intégral');page.close()
    browser.close();print(f'{n}/{n} contrôles Souplesse catalogue DOM OK')
