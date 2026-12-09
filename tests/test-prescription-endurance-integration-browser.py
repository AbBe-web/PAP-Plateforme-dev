"""Banc d'essai du DOM PAP COMPLET, scripts et CSS locaux réels inlinés.
Ce test n'est PAS une navigation HTTP/PWA : les deux dépendances réseau QR/LZ
et les ressources externes sont écartées. Ne teste ni caméra, ni import, ni SW.
Données strictement fictives ; pas de stockage clinique.
"""
from pathlib import Path
from playwright.sync_api import sync_playwright
import re, os
root=Path(__file__).resolve().parents[1]; p=root/'medecin/generateur-crc/index.html'; html=p.read_text()
def replace(m):
    src=m.group(1)
    if src.startswith('https://'): return '<!-- dépendance réseau écartée pour ce banc d’essai -->'
    text=(p.parent/src).read_text()
    assert '</script' not in text.lower(),src
    return '<script>'+text+'</script>'
html=re.sub(r'<script src="([^"]+)"></script>',replace,html)
html=re.sub(r'<link[^>]*href="../../css/style-global.css"[^>]*>',lambda m:'<style>'+(root/'css/style-global.css').read_text()+'</style>',html)
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox']);page=browser.new_page(viewport={'width':1360,'height':900});errs=[]; page.on('pageerror',lambda e:errs.append(str(e)));page.on('dialog',lambda d:d.accept());page.route('**/*',lambda r:r.abort());page.set_content(html,wait_until='domcontentloaded',timeout=20000);page.wait_for_timeout(300)
    E=page.evaluate; L=page.locator; n=0
    def check(cond,label):
        global n
        assert cond,f'{label} ; JS {errs}';n+=1;print('OK '+label,flush=True)
    def fill(id,v):L('#'+id).fill(v)
    def click(id):L('#'+id).click()
    def outputs(mode):
        E('mode=>displayGeneratedDocument(mode,prepareDocumentData())',mode);page.wait_for_timeout(180)
        return L('#outputContainer').inner_text(),E('renderedOutput.text')
    check(E('prescriptionModel.activites.length===0') and E('buildClinicalModel().prescription.aerobie.frequence') is None,'init DOM complet : pas de prescription fictive')
    click('papEnduranceNotesToggle')
    for id,v in [('papEnduranceActivity1','Marche'),('papEnduranceFrequency','3'),('papEnduranceDuration','30'),('papEnduranceSteps','6000'),('papEnduranceNotes','TEST UNIQUE')]:fill(id,v)
    L('#papEnduranceIntensity').focus(); L('#papEnduranceIntensity').press('Home');L('#papEnduranceIntensity').press('ArrowDown');L('#papEnduranceIntensity').press('ArrowDown')
    check(E('buildClinicalModel().prescription.aerobie')=={'frequence':'3','intensite':'moderee'},'modèle clinique réel FITT')
    check(len(E('prescriptionModel.activites'))==2,'projection réelle FITT + pas')
    # Les six producteurs complets, aperçu HTML et texte de copie/DPI préparé.
    for mode in ['long','paragraph','medical','patient','ordonnance','apa']:
        h,t=outputs(mode)
        check(all('6000' in x and '30 min/séance' in x and x.count('TEST UNIQUE')==1 for x in [h,t]),f'{mode} : FITT + pas et adaptations uniques (aperçu et texte)')
    # L’état clinique ne change pas par les modes de consultation.
    snap=E('JSON.stringify(prescriptionModel.endurance)')
    for id in ['papQuickModeBtn','papDirectModeBtn','papFullModeBtn']:
        click(id);check(E('JSON.stringify(prescriptionModel.endurance)')==snap,f'{id} : conserve les données Endurance')
    # Renforcement et autres composantes : vraies fonctions du modèle et champs legacy.
    E("(()=>{const r=papRenfoState();papRenfoModifierSeance(r,r.seances[0].id,{frequence:{source:'seance',valeur:'2'},duree:{source:'seance',valeur:'20'},type:'Poids du corps'});})()")
    L('input[name="souplesse_mobilite"][value="oui"]').check();L('input[name="fois_souplesse"]').fill('2')
    L('input[name="equilibre"][value="oui"]').check();L('input[name="fois_equilibre"]').fill('1')
    L('input[name="pap_sedentarite_prescrire"][value="oui"]').check();L('input[name="pap_sedentarite_action"][value="pause_debout"]').check()
    E('buildClinicalModel()'); cats=[x['categorie'] for x in E('prescriptionModel.activites')];check(cats==['endurance','endurance','renforcement','souplesse','equilibre'] and E('prescriptionModel.sedentarite.actions')==['pause_debout'],'coexistence des quatre composantes et F-SED')
    renfo=E('JSON.stringify(prescriptionModel.renforcement)');click('papEnduranceExclude');E('buildClinicalModel()')
    check([x['categorie'] for x in E('prescriptionModel.activites')]==['renforcement','souplesse','equilibre'] and E('JSON.stringify(prescriptionModel.renforcement)')==renfo and E('prescriptionModel.sedentarite.actions')==['pause_debout'],'exclusion Endurance sans altération autres composantes')
    click('papEnduranceExclude');click('papEnduranceSuspend');fill('papEnduranceSteps','')
    check(E('consultationState.reportDirty'),'mutation clinique : CRC dirty')
    check(E('buildClinicalModel().prescription.aerobie')=={'frequence':None,'intensite':None},'FITT suspendu : pas de fuite vers modèle clinique')
    # Reset global réel via bouton + confirmation, pas un remplacement de modèle simulé.
    click('resetConsultationBtnTop');click('confirmResetBtn');page.wait_for_timeout(300)
    check(E('JSON.stringify(prescriptionModel.endurance)===JSON.stringify(papEnduranceCreerEtatCanonique())') and E('[prescriptionState.dirty,consultationState.reportDirty]')==[False,False],'reset global réel : effacement et états documentaires propres')
    check(E('buildPrescription(buildClinicalModel())').startswith('Aucune prescription spécifique'),'après reset : aucune prescription fantôme')
    # Reproduction du défaut 7.9b sans autres composantes dans le vrai producteur.
    fill('papEnduranceFrequency','3');fill('papEnduranceSteps','4000');click('papEnduranceSuspend');fill('papEnduranceSteps','')
    check(E('buildPrescription(buildClinicalModel())').startswith('Aucune prescription spécifique'),'7.9b : fallback réel sans ordonnance fantôme')
    check(not errs,'aucune exception JS dans le banc complet');browser.close()
print(f'{n} contrôles DOM complet OK.')
