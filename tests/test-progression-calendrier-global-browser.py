"""P1b-2 : lecture globale, Chromium isolé. Données fictives, sources préparées via API métier."""
from pathlib import Path
from bs4 import BeautifulSoup
from playwright.sync_api import sync_playwright
import os
ROOT=Path(__file__).resolve().parents[1]
CAPTURES=Path(os.environ.get('PAP_CAPTURE_DIR','/tmp'))
CAPTURES.mkdir(parents=True,exist_ok=True)
html=(ROOT/'medecin/generateur-crc/index.html').read_text()
soup=BeautifulSoup(html,'html.parser')
host=soup.select_one('#papStrengthV19')
js=html[html.index('const PAP_RENFO_V19_EXERCISES'):html.index('            function toggleSubgroup',html.index('function initPapRenfoSynthesis()'))]
mods=['prescriptionModel.js','prescriptionProgressionModel.js','prescriptionProgressionEngine.js','prescriptionProgressionProjection.js','prescriptionProgressionRapideUI.js']
# Les états documentaires sont simulés ; les événements généraux sont ceux de l'index.
form=html[html.index('const consultationForm ='):html.index('/* =====================================\n3. INITIALISATION UI',html.index('const consultationForm ='))]
base='<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1">'+''.join(str(s) for s in soup.find_all('style'))+'<form id="consultationForm">'+str(host)+'</form>'
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox'])
    n=0
    for width in [1180,900,390,320]:
        page=browser.new_page(viewport={'width':width,'height':850},has_touch=width<500,is_mobile=width<500)
        errs=[]; page.on('pageerror',lambda e:errs.append(str(e)))
        page.set_content(base)
        for m in mods: page.add_script_tag(content=(ROOT/'core'/m).read_text())
        page.add_script_tag(content='let prescriptionModel=createPrescriptionModel();let dirty=0,report=0,orientation=0;function markPrescriptionDirty(){dirty++}function handleFormModification(){report++}function updateOrientationHelp(){orientation++}')
        page.add_script_tag(content=js+'\n'+form+'\ninitPapRenfoSynthesis();')
        def check(cond,name):
            global n
            assert cond, f'{width}px : {name} — JS {errs}'
            n+=1;print(f'OK {width}px {name}',flush=True)
        def val(expr): return page.evaluate(expr)
        def click(sel): page.locator(sel).click(timeout=3000)
        g=page.locator('#papRenfoGlobalCalendar')
        def cell(row,w): return g.locator(f'[data-global-row="{row}"] [data-global-week="{w}"]').inner_text()
        def refresh():
            click('#papRenfoProgressionModeRapide');click('#papRenfoProgressionModeDetaille')
        def pure(): return val('JSON.stringify(papRenfoState())')
        check(g.is_hidden(),'tableau absent hors Progressif')
        val("""(()=>{const r=papRenfoState(),a=r.seances[0];const v=x=>({source:'seance',valeur:String(x)});papRenfoModifierSeance(r,a.id,{nom:'A',frequence:v(2),duree:v(20)});const b=papRenfoCreerSeance(r);papRenfoModifierSeance(r,b.id,{nom:'B',frequence:v(1),duree:v(15)});papRenfoRetenirSeance(r,a.id);papRenfoRetenirSeance(r,b.id);window.aId=a.id;window.bId=b.id;window.qa={seanceId:a.id,parametre:'seance.frequence'};window.da={seanceId:a.id,parametre:'seance.duree'};window.db={seanceId:b.id,parametre:'seance.duree'};papProgressionHorizon(r,{valeur:6,unite:'semaines'});papProgressionModifierCibles(r,[[qa,3],[da,30],[db,25]].map(([reference,cible])=>({reference,choix:{methode:'cible',cible}})));})()""")
        click('#papRenfoProgressionToggle');before=pure();check(g.is_hidden(),'Simple sans second tableau');click('#papRenfoProgressionModeDetaille');g.locator('summary').click();g.locator('table').wait_for(timeout=3000)
        check(g.locator('table').is_visible(),'accessible Avancé')
        check(g.locator('thead th').all_text_contents()==['Paramètre','S1','S2','S3','S4','S5','S6'],'six semaines côte à côte')
        check(cell('travail-volume',1)=='55' and cell('travail-volume',6)=='—','départ exact et futur non inventé')
        check('Aucun calendrier calculé' in g.inner_text(),'absence calendrier explicite')
        check(pure()==before,'lecture pure sans génération')
        page.locator('#papRenfoAdvancedCalendar summary').click()
        check(page.locator('#papRenfoAdvancedCalendar').evaluate('e=>e.open') and g.is_visible(),'accès au calcul local dans Avancé, global conservé jusqu’au lot suivant')
        check(pure()==before,'accès local sans calcul')
        val('papRenfoProgressionGenererCalendrier(papRenfoState(),aId,[qa])');refresh()
        check('Calendrier partiel' in g.inner_text() and 'Objectifs sans calendrier' in g.inner_text(),'états partiel et absent')
        check(cell('travail-volume',6)=='—','aucun faux total partiel')
        val('papRenfoProgressionGenererCalendrier(papRenfoState(),aId);papRenfoProgressionGenererCalendrier(papRenfoState(),bId)');refresh()
        check([cell('travail-volume',w) for w in range(1,7)]==['55','61','67','99','107','115'],'bilan multi-séances exact')
        check('Calendrier calculé, non retenu' in g.inner_text(),'travail distinct de retenue')
        check(g.locator('[data-global-row="retenues-volume"]').count()==0,'pas de fausse retenue')
        check(val('document.documentElement.scrollWidth<=window.innerWidth+2'),'aucun débordement page')
        check(g.evaluate('e=>e.scrollWidth<=e.clientWidth+1'),'défilement contenu au tableau')
        if width==1180:g.screenshot(path=str(CAPTURES/'Guide_PAP_P1b_tableau_1180.png'))
        if width==320:g.screenshot(path=str(CAPTURES/'Guide_PAP_P1b_tableau_320.png'))
        val('papProgressionModifierRetouche(papRenfoState(),aId,qa,3,1)');refresh()
        check(cell('travail-volume',3)=='43' and g.locator('.pv-global-calendar-mark').filter(has_text='*').count()==1,'retouche individuelle et total révisé')
        val('papRenfoProgressionRetenirCalendrier(papRenfoState(),aId)');refresh()
        check('Calendrier retenu' in g.inner_text() and g.locator('[data-global-row="retenues-volume"]').count()==1,'retenue séparée du travail')
        check(cell('retenues-volume',6)=='105' and cell('travail-volume',6)=='115','total retenu distinct')
        val("papRenfoModifierSeance(papRenfoState(),aId,{frequence:{source:'seance',valeur:'4'}})");refresh()
        check('Calendrier à réexaminer' in g.inner_text() and '†' in g.inner_text(),'caducité explicite et valeurs anciennes marquées')
        check(cell('travail-volume',6)=='—','pas de faux total caduc')
        val("papProgressionHorizon(papRenfoState(),{valeur:15,unite:'semaines'})");refresh()
        check(g.locator('thead th').count()==13,'pagination de douze semaines')
        click('#papRenfoGlobalCalendarNext');check(g.locator('thead th').all_text_contents()==['Paramètre','S13','S14','S15'],'dernière page correcte')
        click('#papRenfoGlobalCalendarPrev');check(g.locator('thead th').all_text_contents()[1]=='S1','retour départ')
        val("papProgressionHorizon(papRenfoState(),{valeur:3,unite:'mois'})");refresh()
        check(g.locator('thead th').all_text_contents()==['Paramètre','S1'] and 'aucune conversion enregistrée' in g.inner_text(),'pas de conversion implicite en mois')
        val('papRenfoRetirerSeance(papRenfoState(),bId)');refresh();check('B —' not in g.inner_text(),'séance retirée exclue')
        before=pure();click('#papRenfoProgressionModeNormal');check(g.is_hidden(),'masqué hors Progressif');click('#papRenfoProgressionToggle');check(pure()==before,'navigation sans mutation')
        # Le tableau utilise aussi les références individuelles (occurrence), pas le dosage commun.
        val("""(()=>{const r=papRenfoState(),s=r.seances[0];papProgressionHorizon(r,{valeur:6,unite:'semaines'});papRenfoModifierSeance(r,s.id,{exercices:[{id:'RM-19',dosage:{mode:'dyn',series:'2',reps:'8',repDuration:'3',rest:'30'}}]});const ref={seanceId:s.id,occurrenceId:r.seances[0].exercices[0].occurrenceId,parametre:'exercice.reps'};window.repRef=ref;papProgressionModifierCibles(r,[{reference:ref,choix:{methode:'cible',cible:12}}]);papRenfoProgressionGenererCalendrier(r,s.id,null,'remplacer');})()""")
        refresh();rr=g.locator('tbody tr').filter(has=page.get_by_role('rowheader',name='Pompes classiques — Répétitions (rep)',exact=True))
        if rr.count()==0:rr=g.locator('tbody tr').filter(has=page.locator('th[scope="row"]').filter(has_text='Pompes classiques'))
        check(rr.count()==1 and rr.locator('td').first.inner_text()=='8' and rr.locator('td').last.inner_text()=='12','cible individuelle par occurrence, 8 vers 12')
        val('papProgressionModifierRetouche(papRenfoState(),aId,repRef,3,7)');refresh()
        check(rr.locator('[data-global-week="3"]').inner_text()=='7 *','retouche individuelle affichée')
        check(not errs,'aucune exception JS')
        page.close()
    browser.close()
print(f'{n} contrôles réussis')
