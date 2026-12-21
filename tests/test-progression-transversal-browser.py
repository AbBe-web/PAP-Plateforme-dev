"""7.6a/b : test Chromium isolé, HTML et init réels Renforcement, styles internes,
modules réels et fonctions de synchronisation/reset fournies. Pas de consultation complète ni Safari/PWA.
Dépendances locales Python : bs4, playwright, Chromium.
"""
from pathlib import Path
from bs4 import BeautifulSoup
from playwright.sync_api import sync_playwright
import os
ROOT=Path(__file__).resolve().parents[1]
html=(ROOT/'medecin/generateur-crc/index.html').read_text()
soup=BeautifulSoup(html,'html.parser')
host=soup.select_one('#papStrengthV19')
js=html[html.index('const PAP_RENFO_V19_EXERCISES'):html.index('            function toggleSubgroup',html.index('function initPapRenfoSynthesis()'))]
mods=['prescriptionModel.js','prescriptionProgressionModel.js','prescriptionProgressionEngine.js','prescriptionProgressionProjection.js','prescriptionProgressionRapideUI.js']
# Fonctions réelles de synchronisation et de CRC ; état initial de test, orientation simulée.
form=html[html.index('const consultationForm ='):html.index('/* =====================================\n3. INITIALISATION UI',html.index('const consultationForm ='))]
base='<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1">'+''.join(str(s) for s in soup.find_all('style'))+'<form id="consultationForm">'+str(host)+'<input id=otherComponent value=""><div id=crcDirtyWarning class=hidden></div></form><button id=resetConsultationBtn>Nouvelle consultation</button><div id=resetConfirmModal class=hidden><button id=confirmResetBtn>Confirmer</button><button id=cancelResetBtn>Annuler</button></div>'
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox'])
    n=0
    for width in [1180,390,320]:
        page=browser.new_page(viewport={'width':width,'height':850},has_touch=width<500,is_mobile=width<500)
        errs=[]; page.on('pageerror',lambda e:errs.append(str(e)))
        page.set_content(base)
        for m in mods: page.add_script_tag(content=(ROOT/'core'/m).read_text())
        page.add_script_tag(content='let prescriptionModel=createPrescriptionModel();const consultationState={reportGenerated:true,reportDirty:false};function updateOrientationHelp(){}')
        page.add_script_tag(content=Path(os.environ.get('PAP_SYNC',ROOT/'core/prescriptionSync.js')).read_text())
        page.add_script_tag(content=html[html.index('function handleFormModification()'):html.index('/* =====================================',html.index('function handleFormModification()'))])
        page.add_script_tag(content=js+'\n'+form+'\ninitPapRenfoSynthesis();')
        def check(cond,name):
            global n
            assert cond, f'{width}px : {name} — JS {errs}'
            n+=1;print(f'OK {width}px {name}',flush=True)
        def val(expr): return page.evaluate(expr)
        def click(sel): page.locator(sel).click(timeout=3000)
        def fresh_docs():
            val('markPrescriptionGenerated();consultationState.reportGenerated=true;consultationState.reportDirty=false;document.getElementById("crcDirtyWarning").classList.add("hidden")')
        def dirty_docs():
            return val('prescriptionState.dirty&&!prescriptionState.generated&&consultationState.reportGenerated&&consultationState.reportDirty&&!document.getElementById("crcDirtyWarning").classList.contains("hidden")')
        def clean_docs():
            return val('!prescriptionState.dirty&&prescriptionState.generated&&consultationState.reportGenerated&&!consultationState.reportDirty&&document.getElementById("crcDirtyWarning").classList.contains("hidden")')
        def projection():return val('papRenfoProjeterPrescription(papRenfoState())')
        def fill(sel,v):
            # Utiliser les événements réels de saisie ; pour les inputs numériques
            # tactiles readonly, sélectionner Autre valeur via le menu.
            el=page.locator(sel)
            if el.evaluate('(e)=>e.readOnly'):
                el.click();page.locator('#papRenfoSuggestionPortal [data-pap-manual]').click()
            el.fill(v)
        def mode(which):
            if which=='Normal':
                click('#papRenfoDetailToggle');return
            if not page.locator('#papRenfoProgressionMode'+which).is_visible():click('#papRenfoProgressionToggle')
            click('#papRenfoProgressionMode'+which)
        val("""(()=>{const r=papRenfoState(),a=r.seances[0];papRenfoModifierSeance(r,a.id,{nom:'A',frequence:{source:'seance',valeur:'2'},duree:{source:'seance',valeur:'20'}});papRenfoRetenirSeance(r,a.id);window.aId=a.id;})()""")
        click('#papRenfoDetailToggle');fresh_docs();click('#papRenfoAddSession');click(f'[data-pap-prefill-from="{val("aId")}"]')
        check(projection()['frequenceClinique']=='2' and not val('consultationState.reportDirty'),'création B brouillon : projection inchangée, pas de nouvelle alerte CRC')
        val("""(()=>{const r=papRenfoState(),b=r.seances[1];papRenfoModifierSeance(r,b.id,{nom:'B',frequence:{source:'seance',valeur:'2'},duree:{source:'seance',valeur:'20'}});window.bId=b.id;})()""")
        fresh_docs();click('#papRenfoRetainSession');check(projection()['frequenceClinique']=='4' and dirty_docs(),'retenue initiale B : projection 2→4 et alerte CRC')
        fresh_docs();click('#papRenfoRetainSession');check(projection()['frequenceClinique']=='4' and not val('consultationState.reportDirty'),'retenue répétée sans changement de projection : pas de nouvelle alerte CRC')
        val("""(()=>{const r=papRenfoState(),b=r.seances[1];papProgressionHorizon(r,{valeur:6,unite:'semaines'});for(const s of r.seances){papProgressionModifierCibles(r,[{reference:{seanceId:s.id,parametre:'seance.frequence'},choix:{methode:'cible',cible:3}}]);papProgressionRetenirObjectifs(r,s.id);}window.bId=b.id;})()""")
        mode('Detaille')
        # B contient une cible enregistrée + un calendrier historique + une note non appliquée.
        val("""(()=>{const r=papRenfoState();papRenfoProgressionGenererCalendrier(r,bId);papRenfoProgressionRetenirCalendrier(r,bId);papProgressionModifierConsignes(r,bId,'Consigne enregistrée B');})()""")
        click('#papRenfoProgressionModeRapide');mode('Detaille')
        if not page.locator('#papRenfoAdvancedNotesWrap').evaluate('e=>e.open'):click('#papRenfoAdvancedNotesWrap summary')
        fill('#papRenfoAdvancedNotes','brouillon B')
        click(f'[data-pap-session-id="{val("aId")}"]')
        if not page.locator('#papRenfoAdvancedNotesWrap').evaluate('e=>e.open'):click('#papRenfoAdvancedNotesWrap summary')
        fill('#papRenfoAdvancedNotes','brouillon A')
        click(f'[data-pap-session-id="{val("bId")}"]')
        check(page.locator('#papRenfoAdvancedNotes').input_value()=='brouillon B','brouillons par séance indépendants')
        click('#papRenfoDetailToggle')
        accept=False
        page.on('dialog',lambda d:d.accept() if accept else d.dismiss())
        fresh_docs();source_projection=projection()
        before=val('JSON.stringify(papRenfoState())');click('#papRenfoRemoveSession');check(val('JSON.stringify(papRenfoState())')==before,'retrait annulé sans effet')
        check(clean_docs(),'retrait annulé ne signale aucune modification documentaire')
        accept=True;click('#papRenfoRemoveSession');check(val('papRenfoState().seances.length')==1,'retrait réel de B')
        check(source_projection['frequenceClinique']=='4' and projection()['frequenceClinique']=='2' and dirty_docs(),'retrait effectif : fréquence CRC 4→2, alerte et invalidation')
        check(val('papProgressionEtatSeance(papRenfoState(),aId).statut')=='retenu','retenue A conservée')
        check(val('papProgressionEtatSeance(papRenfoState(),bId).statut')=='a_reexaminer' and val('papProgressionConsignes(papRenfoState(),bId)')=='Consigne enregistrée B','historique B non transmissible conservé')
        mode('Detaille');check(page.locator('#papRenfoAdvancedNotes').input_value()=='brouillon A','brouillon indépendant A préservé')
        click('#papRenfoAdvancedCancelNotes');click('#papRenfoProgressionModeRapide')
        review=page.locator('#papRenfoProgressionReviewBody')
        check(page.locator('#papRenfoValidateSimple').is_enabled(),'B retirée et son brouillon ne bloquent plus A en Simple')
        check('hors du plan actif' in review.inner_text() and val('papRenfoProgressionApercuFinal(papRenfoState()).final.travail.volumeSecondes')==3600,'historique signalé et bilan limité à A')
        fresh_docs()
        doc=val('JSON.stringify([prescriptionState,consultationState,papRenfoProjeterPrescription(papRenfoState())])');hist=val('JSON.stringify(papProgressionEtatSeance(papRenfoState(),bId))')
        click('#papRenfoValidateSimple');check(val('JSON.stringify([prescriptionState,consultationState,papRenfoProjeterPrescription(papRenfoState())])')==doc,'retenue du Progressif sans invalidation documentaire prématurée')
        check(clean_docs(),'retenue du Progressif : avertissement CRC reste masqué')
        check(val('JSON.stringify(papProgressionEtatSeance(papRenfoState(),bId))')==hist,'historique B intact après retenue A')
        click('#papRenfoProgressionModeDetaille');click('#papRenfoProgressionExamine');click('#papRenfoProgressionReviewBody details summary');review.get_by_role('button',name='Supprimer cette cible',exact=True).click()
        check(val('papProgressionEtatSeance(papRenfoState(),bId).cibles.length')==0 and val('papProgressionConsignes(papRenfoState(),bId)')=='Consigne enregistrée B','suppression explicite cible historique sans perte de consigne')
        check(page.locator('#papRenfoProgressionValidate').is_enabled(),'examen reste possible')
        click('#papRenfoDetailToggle') if page.locator('#papRenfoProgressionModeNormal').is_visible() else mode('Normal')
        fresh_docs();accept=False;click('#papRenfoDeactivate');check(clean_docs() and projection()['frequenceClinique']=='2','exclusion annulée : documents intacts')
        accept=True;click('#papRenfoDeactivate');check(val('papRenfoProjeterPrescription(papRenfoState()).activites.length')==0 and val('papProgressionEtatSeance(papRenfoState(),aId).statut')=='a_reexaminer','exclusion sans transmission et révocation de retenue')
        check(dirty_docs() and projection()['frequenceClinique'] is None,'exclusion : projection vide, CRC à actualiser')
        fresh_docs()
        click('#papRenfoReactivate');check(val('papProgressionEtatSeance(papRenfoState(),aId).statut')=='a_reexaminer','réactivation sans revalidation automatique')
        check(dirty_docs() and projection()['frequenceClinique']=='2','réactivation : fréquence restaurée, CRC à actualiser')
        page.locator('#otherComponent').fill('autre composante');page.locator('#otherComponent').blur()
        fresh_docs();accept=False;click('#papRenfoResetTop');check(clean_docs() and projection()['frequenceClinique']=='2','reset local annulé : source et documents intacts');accept=True
        click('#papRenfoResetTop');check(val('papProgressionPlan(papRenfoState())') is None and page.locator('#otherComponent').input_value()=='autre composante','reset local efface plan, conserve autre composante')
        check(dirty_docs() and projection()['frequenceClinique'] is None,'reset local : projection supprimée, alerte CRC')
        val("""(()=>{const r=papRenfoState(),s=r.seances[0];papRenfoModifierSeance(r,s.id,{frequence:{source:'seance',valeur:'2'},duree:{source:'seance',valeur:'20'}});papProgressionHorizon(r,{valeur:6,unite:'semaines'});papProgressionModifierCibles(r,[{reference:{seanceId:s.id,parametre:'seance.frequence'},choix:{methode:'cible',cible:4}}]);})()""")
        mode('Detaille');fresh_docs();val('window.toggleSubgroup=()=>{};window.updatePathoHelp=()=>{};window.updatePathoRules=()=>{}')
        # Script reset de référence exécuté réellement ; autres blocs absents/stubés.
        page.add_script_tag(content=Path(os.environ.get('PAP_RESET',ROOT/'medecin/generateur-crc/reset.js')).read_text())
        val('document.dispatchEvent(new Event("DOMContentLoaded"))');click('#resetConsultationBtn');click('#cancelResetBtn');check(val('papProgressionPlan(papRenfoState())') is not None,'nouvelle consultation annulée conserve plan')
        check(clean_docs(),'nouvelle consultation annulée : états documentaires conservés')
        click('#resetConsultationBtn');click('#confirmResetBtn');check(val('papProgressionPlan(papRenfoState())') is None and page.locator('#otherComponent').input_value()=='' and page.locator('#papRenfoProgressionAdvanced').is_hidden(),'reset global efface plan, champs et interface')
        check(val('!consultationState.reportGenerated&&!consultationState.reportDirty'),'CRC réinitialisé par reset global')
        check(val('!prescriptionState.generated&&!prescriptionState.dirty&&document.getElementById("crcDirtyWarning").classList.contains("hidden")'),'reset global : prescription et CRC propres, aucun ancien document signalé')
        fill('#papRenfoFrequency','2');page.locator('#papRenfoFrequency').blur();check(not val('consultationState.reportGenerated||consultationState.reportDirty') and val('document.getElementById("crcDirtyWarning").classList.contains("hidden")'),'nouvelle saisie sans CRC généré : aucun avertissement')
        check(not errs,'aucune exception JS');page.close()
    browser.close();print(f'{n} contrôles OK',flush=True)
