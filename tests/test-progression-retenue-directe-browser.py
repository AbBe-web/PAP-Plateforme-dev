"""P1b-3 : retenue directe des objectifs, Chromium isolé. Données fictives, sources préparées via API métier."""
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
        body=page.locator('#papRenfoProgressionReviewBody');save=page.locator('#papRenfoValidateSimple');status=page.locator('#papRenfoPlanStatusSimple');advancedSave=page.locator('#papRenfoProgressionValidate')
        def pure(): return val('JSON.stringify(papRenfoState())')
        def refresh():
            click('#papRenfoProgressionModeDetaille');click('#papRenfoProgressionModeRapide')
        def retained():return val('[aId,bId].map(id=>papRenfoProgressionLireRetenue(papRenfoState(),id).objectifsValides)')
        val("""(()=>{const r=papRenfoState(),a=r.seances[0];const v=x=>({source:'seance',valeur:String(x)});papRenfoModifierSeance(r,a.id,{nom:'A',frequence:v(2),duree:v(20)});const b=papRenfoCreerSeance(r);papRenfoModifierSeance(r,b.id,{nom:'B',frequence:v(1),duree:v(15)});papRenfoRetenirSeance(r,a.id);papRenfoRetenirSeance(r,b.id);window.aId=a.id;window.bId=b.id;window.qa={seanceId:a.id,parametre:'seance.frequence'};window.da={seanceId:a.id,parametre:'seance.duree'};window.db={seanceId:b.id,parametre:'seance.duree'};papProgressionHorizon(r,{valeur:6,unite:'semaines'});papProgressionModifierCibles(r,[[qa,3],[da,30],[db,25]].map(([reference,cible])=>({reference,choix:{methode:'cible',cible}})));})()""")
        before=pure();initial=val('JSON.stringify(papRenfoState().seances)');docs=val('[dirty,report,orientation]')
        click('#papRenfoProgressionToggle')
        check(body.locator('table').count()==0 and save.is_visible(),'pas de récapitulatif systématique, commande directe visible')
        check(save.is_enabled() and retained()==[False,False] and pure()==before,'retenue possible mais aucune mutation au rendu')
        check(val('papRenfoProgressionApercuFinal(papRenfoState()).initial.travail.volumeSecondes')==3300 and val('papRenfoProgressionApercuFinal(papRenfoState()).final.travail.volumeSecondes')==6900,'bilan exact deux séances sur même moteur')
        check(val('papProgressionPlan(papRenfoState()).seances.reduce((n,s)=>n+s.cibles.length,0)')==3,'trois cibles enregistrées')
        # Horizon non appliqué bloque, sans toucher au modèle.
        horizon=page.locator('#papRenfoProgressionHorizon')
        horizon.fill('7');check(save.is_disabled() and pure()==before,'horizon brouillon bloque')
        click('#papRenfoHorizonCancel');check(save.is_enabled() and pure()==before,'annulation restaure la possibilité')
        # Modification externe sans rerendu : la signature protège même un clic périmé.
        val("papRenfoModifierSeance(papRenfoState(),aId,{frequence:{source:'seance',valeur:'4'}})")
        changed=pure();save.click();check(retained()==[False,False] and pure()==changed and save.is_disabled(),'clic sur aperçu périmé bloqué')
        val("papRenfoModifierSeance(papRenfoState(),aId,{frequence:{source:'seance',valeur:'2'}})");refresh()
        check(save.is_enabled(),'aperçu actualisé après rendu')
        # Une cible incohérente sur B ne doit pas permettre de retenir A.
        val("papProgressionHorizon(papRenfoState(),{valeur:1,unite:'semaines'})");refresh();before=pure()
        check(save.is_disabled() and 'Une semaine ne permet pas' in body.inner_text() and retained()==[False,False] and pure()==before,'contrôle incohérence multi-séances')
        val("papProgressionHorizon(papRenfoState(),{valeur:6,unite:'semaines'})");refresh()
        # Réel clic direct, sans examen ni calcul de calendrier.
        initial=val('JSON.stringify(papRenfoState().seances)');docs=val('[dirty,report,orientation]')
        save.click();check(retained()==[True,True],'retenue atomique A et B')
        check(val('[aId,bId].every(id=>!papProgressionLireCalendrier(papRenfoState(),id))'),'aucun calendrier implicite')
        check(val('JSON.stringify(papRenfoState().seances)')==initial and val('[dirty,report,orientation]')==docs,'initiale et états documentaires inchangés')
        check('Plan progressif retenu' in status.inner_text(),'feedback de retenue')
        if width in [1180,320]:status.screenshot(path=str(CAPTURES/f'Guide_PAP_Simple_statut_{width}.png'))
        # Variante avancée : pas de raccourci, examen historique préservé.
        val("papProgressionModifierCibles(papRenfoState(),[{reference:qa,choix:{methode:'increment',increment:1,palier:2}}])");refresh()
        check(save.is_disabled() and 'Modalités avancées' in body.inner_text(),'modalité avancée hors retenue directe, avertissement visible')
        check(body.is_visible(),'garde Simple/Avancé conservée')
        click('#papRenfoProgressionModeDetaille');click('#papRenfoProgressionExamine');check(advancedSave.is_enabled(),'examen Avancé disponible')
        # Calendrier retenu et retouché : avertissement, conservation du travail après retenue objectifs seuls.
        val("papProgressionModifierCibles(papRenfoState(),[{reference:qa,choix:{methode:'cible',cible:3}}]);papRenfoProgressionGenererCalendrier(papRenfoState(),aId);papProgressionModifierRetouche(papRenfoState(),aId,qa,3,1);papRenfoProgressionRetenirCalendrier(papRenfoState(),aId)")
        refresh();check(save.is_disabled() and 'calendrier conservés' in body.inner_text(),'calendrier conservé hors retenue directe')
        click('#papRenfoProgressionModeDetaille');before=pure();click('#papRenfoProgressionExamine')
        check(advancedSave.is_enabled() and 'annule la retenue du calendrier' in body.inner_text() and pure()==before,'avertissement avant révocation et examen pur')
        cal=val('JSON.stringify(papProgressionLireCalendrier(papRenfoState(),aId))');advancedSave.click()
        check(val('!papRenfoProgressionLireRetenue(papRenfoState(),aId).calendrierValide') and retained()==[True,True],'révocation uniquement sur action explicite')
        check(val('JSON.stringify(papProgressionLireCalendrier(papRenfoState(),aId))')==cal,'calendrier de travail et retouches inchangés')
        check(val('document.documentElement.scrollWidth<=window.innerWidth+2'),'aucun débordement page')
        check(not errs,'aucune exception JS')
        page.close()
    browser.close()
print(f'{n} contrôles réussis')
