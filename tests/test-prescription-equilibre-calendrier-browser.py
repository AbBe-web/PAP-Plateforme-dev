"""Stabilisation des retouches : abandon, navigation, constantes, calendrier long. Données fictives."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import re,os,time
root=Path(__file__).resolve().parents[1];p=root/'medecin/generateur-crc/index.html';html=p.read_text()
html=re.sub(r'<script src="([^"]+)"></script>',lambda m:'' if m[1].startswith('https://') else '<script>'+(p.parent/m[1]).read_text()+'</script>',html)
html=re.sub(r'<link[^>]*href="../../css/style-global.css"[^>]*>',lambda m:'<style>'+(root/'css/style-global.css').read_text()+'</style>',html)
n=0
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox'])
    for w in [686,390]:
        page=browser.new_page(viewport={'width':w,'height':1000},has_touch=w<=390,is_mobile=w<=390);errors=[];page.on('pageerror',lambda e:errors.append(str(e)));page.on('dialog',lambda d:d.accept());page.route('**/*',lambda r:r.abort());page.set_content(html,wait_until='domcontentloaded',timeout=20000);page.wait_for_timeout(120);page.set_default_timeout(10000)
        L=page.locator;E=page.evaluate
        def check(cond,label):
            global n
            assert cond,f'{w}: {label}; JS {errors}';n+=1;print('OK',w,label,flush=True)
        def sm(id):return L('#papEquilibre'+id)
        def click(id):sm(id).click()
        # Modèle canonique réel : deux séances de six exercices, préparation par API métier pour ne pas répéter les tests de saisie.
        ids=E('''()=>{const r=papEquilibreState(),a=r.seances[0],b=papEquilibreCreerSeance(r,null);for(const s of [a,b]){papEquilibreModifier(r,'frequence','2',s.id);papEquilibreModifier(r,'duree','20',s.id);for(const id of ['EQ-1-1','EQ-1-2','EQ-1-3','EQ-2-1','EQ-2-2','EQ-2-3']){const e=papEquilibreAjouterExercice(r,s.id,id);for(const [k,v] of Object.entries({series:'2',reps:'4',timedDuration:'15',durationBasis:'per_rep',rest:'10',restReps:'5'}))papSouplesseModifierExercice(r,s.id,e.occurrenceId,k,v);}papSouplesseModifierDosage(r,s.id,'TransitionSec','0');papSouplesseArbitrerDuree(r,s.id,'calculee');if(!papEquilibreRetenir(r,s.id).ok)throw Error('fixture initiale');papSouplesseProgressionEnregistrerHorizon(r,s.id,{valeur:s===a?12:8,unite:'semaines'});papSouplesseProgressionModifierCible(r,{seanceId:s.id,parametre:'seance.frequence'},3,2);papSouplesseProgressionCollectif(r,s.id,'per_rep',20);}return [a.id,b.id]}''')
        click('DetailToggle');click('ProgressionToggle');click('ProgressionCalculate');prev=sm('ProgressionPreview');rows=prev.locator('tbody tr.pv-calendar-week-row');check(rows.count()==12,'12 semaines continues, deux séances riches');check(prev.locator('[data-sm-calendar-week="1"]').count()==0,'S1 protégée');check(prev.locator('[data-sm-calendar-week="9"][data-sm-calendar-session="'+ids[1]+'"]').count()==0,'B maintenue après échéance courte');
        state=lambda:E('JSON.stringify(papEquilibreState())')
        before=state();cell=prev.locator('[data-sm-calendar-param="exercice.timedDuration"][data-sm-calendar-week="6"]').first;cell.click();inp=prev.get_by_label('Valeur S6');inp.fill('29');prev.get_by_text('Afficher les constantes',exact=False).first.click();check(inp.is_visible() and inp.input_value()=='29','brouillon protégé lors du changement de constantes');check(prev.get_by_text('Enregistrer ou fermer la retouche en cours.',exact=True).is_visible(),'message au niveau de la retouche');click('BottomDetail');check(inp.is_visible() and inp.input_value()=='29','navigation D bloquée sans perte du brouillon');sm('SessionTabs').locator('[data-pap-session-id]').last.click();check(inp.is_visible() and inp.input_value()=='29','changement de séance bloqué');check(state()==before,'aucune mutation canonique des commandes refusées');prev.get_by_role('button',name='Fermer',exact=True).click();check(not inp.is_visible() and state()==before,'abandon explicite sans mutation');
        cell.click();inp.fill('25');prev.get_by_role('button',name='OK',exact=True).click();check(not inp.is_visible() and '25' in prev.locator('[data-sm-calendar-param="exercice.timedDuration"][data-sm-calendar-week="6"]').first.inner_text(),'retouche enregistrée explicitement');check(E('JSON.stringify(papEquilibreState().seances)')==__import__('json').dumps(__import__('json').loads(before)['seances'],ensure_ascii=False,separators=(',',':')),'initiales intactes après retouche');
        if w==686:
            # Mesure ponctuelle, pas de seuil de performance universel. Vérifier horizon global et DOM à 52, 104 et 520 semaines.
            for semaines in [52,104,520]:
                click('BottomDetail');E('''([id,valeur])=>{const r=papEquilibreState();papSouplesseProgressionEnregistrerHorizon(r,id,{valeur,unite:'semaines'});}''',[ids[0],semaines]);click('ProgressionToggle');start=time.monotonic();click('ProgressionCalculate');check(rows.count()==semaines,f'{semaines} semaines continues, deux séances riches');print('MESURE',semaines,'semaines UI',round(time.monotonic()-start,3),'s',flush=True)
        check(not errors,'aucune exception JS');page.close()
    browser.close()
print(f'{n}/{n} contrôles Équilibre calendrier OK')
