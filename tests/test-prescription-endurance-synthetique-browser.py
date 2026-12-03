"""Chromium isolé, vrais HTML/CSS/contrôleur/modèle PAP. Pas de navigation site ni PWA."""
from pathlib import Path
from bs4 import BeautifulSoup
from playwright.sync_api import sync_playwright
import os
ROOT=Path(__file__).resolve().parents[1]
html=(ROOT/'medecin/generateur-crc/index.html').read_text(); soup=BeautifulSoup(html,'html.parser')
host=soup.select_one('#papEnduranceV1'); js=html[html.index('function initPapEnduranceSynthese()'):html.index('function renderFunctionalLimitationDimensions()')]
form=html[html.index('const consultationForm ='):html.index('/* =====================================\n3. INITIALISATION UI',html.index('const consultationForm ='))]
base='<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><style>'+ (ROOT/'css/style-global.css').read_text()+'</style>'+''.join(str(x) for x in soup.find_all('style'))+'<body class="crc-page"><form id="consultationForm">'+str(host)+'</form></body>'
n=0
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox'])
    for width in [1180,740,390,320]:
        page=browser.new_page(viewport={'width':width,'height':900},has_touch=width<500,is_mobile=width<500)
        errors=[];page.on('pageerror',lambda e: errors.append(str(e)));page.on('dialog',lambda d:d.accept())
        page.set_content(base)
        for f in ['prescriptionModel.js','prescriptionUtils.js','prescriptionRenderer.js']: page.add_script_tag(content=(ROOT/'core'/f).read_text())
        page.add_script_tag(content='let prescriptionModel=createPrescriptionModel();let dirty=0,report=0,orientation=0;function markPrescriptionDirty(){dirty++}function handleFormModification(){report++}function updateOrientationHelp(){orientation++}')
        page.add_script_tag(content=js+'\n'+form+'\ninitPapEnduranceSynthese();initPapEnduranceSynthese();')
        L=page.locator; E=page.evaluate
        def check(cond,label):
            global n
            assert cond,f'{width}px {label} : {errors}';n+=1;print(f'OK {width}px {label}',flush=True)
        def fill(id,v):L('#'+id).fill(v)
        def click(id):L('#'+id).click()
        p=lambda:E('papEnduranceProjeterPrescription(prescriptionModel.endurance)')
        check(p()['activites']==[] and L('#papEnduranceRetain').is_enabled() and E('dirty===0&&report===0'),'initialisation vierge sans dirty')
        fill('papEnduranceActivity1','Marche');fill('papEnduranceFrequency','3');fill('papEnduranceDuration','30');L('#papEnduranceIntensity').focus(); L('#papEnduranceIntensity').press('Home'); L('#papEnduranceIntensity').press('ArrowDown'); L('#papEnduranceIntensity').press('ArrowDown')
        check(p()['frequenceClinique']=='3' and p()['intensiteClinique']=='moderee' and '90 min/sem.' in L('#papEnduranceWeekly').inner_text(),'FITT et calcul 90 min')
        fill('papEnduranceSteps','6000');fill('papEnduranceNotes','Test fictif');check(len(p()['activites'])==2 and p()['activites'][0]['adaptations']=='Test fictif','cumul FITT + pas')
        click('papEnduranceRetain');check('prise en compte' in L('#papEnduranceRetain').inner_text() and L('#papEnduranceSummary').is_visible(),'retenue explicite non obligatoire')
        click('papEnduranceAdd');L('#papEnduranceActivities input').nth(1).fill('Vélo')
        check(L('#papEnduranceRelation').is_visible() and 'À préciser' in L('#papEnduranceWeekly').inner_text(),'relation inconnue et total suspendu')
        L('#papEnduranceRelation').focus(); L('#papEnduranceRelation').press('End');check('90 min/sem.' in L('#papEnduranceWeekly').inner_text() and len(p()['activites'])==2,'relation explicite, dose non dupliquée')
        click('papEnduranceSuspend');check(L('#papEnduranceFrequency').is_disabled() and len(p()['activites'])==1 and p()['activites'][0]['mode']=='pas' and p()['frequenceClinique'] is None,'FITT suspendu, pas conservés')
        fill('papEnduranceSteps','');check(p()['activites']==[] and L('#papEnduranceFrequency').input_value()=='3','7.9b aucune projection résiduelle')
        click('papEnduranceSuspend');check(p()['frequenceClinique']=='3' and L('#papEnduranceActivities input').nth(1).input_value()=='Vélo','réactivation intégrale')
        L('#papEnduranceActivities button[data-remove-activity]').last.click();check(not L('#papEnduranceRelation').is_visible() and p()['activites'][0]['type']=='Marche','relation masquée non projetée')
        # Un événement programmatique ne change ni source ni dirty. Restaurer l'affichage.
        snap=E('[dirty,report,JSON.stringify(prescriptionModel.endurance)]');E("document.getElementById('papEnduranceFrequency').dispatchEvent(new Event('input',{bubbles:true}))")
        check(E('[dirty,report,JSON.stringify(prescriptionModel.endurance)]')==snap,'événement programmatique sans mutation')
        click('papEnduranceExclude');check(p()['activites']==[] and L('#papEnduranceFrequency').is_disabled(),'exclusion non destructive')
        click('papEnduranceExclude');check(p()['frequenceClinique']=='3','réactivation composante')
        check(E("(()=>{const h=document.getElementById('papEnduranceV1');return h.scrollWidth<=h.clientWidth+1&&document.documentElement.scrollWidth<=innerWidth+1})()"),'pas de débordement horizontal')
        if width==1180:page.screenshot(path='/tmp/pap-endurance-preview.png',full_page=True)
        click('papEnduranceReset');check(p()['activites']==[] and L('#papEnduranceActivity1').input_value()=='' and L('#papEnduranceSteps').input_value()=='','reset local')
        fill('papEnduranceFrequency','2');fill('papEnduranceSteps','4000');snap=E('[dirty,report]');E('window.papResetEnduranceSynthese()');check(p()['activites']==[] and E('[dirty,report]')==snap,'reset global via hook sans dirty')
        check(not errors,'aucune exception JS');page.close()
    browser.close()
print(f'{n} contrôles Chromium isolé OK.')
