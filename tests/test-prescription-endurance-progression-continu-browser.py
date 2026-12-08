"""7.10b-3a : vrai générateur, cibles Continu, sans calendrier."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import re,os
root=Path(os.environ.get('PAP_COMPACT_ROOT',str(Path(__file__).resolve().parents[1])))
p=root/'medecin/generateur-crc/index.html';html=p.read_text()
def replace(m):
    src=m.group(1)
    if src.startswith('https://'):return ''
    return '<script>'+(p.parent/src).read_text()+'</script>'
html=re.sub(r'<script src="([^"]+)"></script>',replace,html)
html=re.sub(r'<link[^>]*href="../../css/style-global.css"[^>]*>',lambda m:'<style>'+(root/'css/style-global.css').read_text()+'</style>',html)
n=0
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox'])
    for w in [814,1360,740,390,320]:
        page=browser.new_page(viewport={'width':w,'height':1000},has_touch=w<500,is_mobile=w<500);errors=[];dialogs=[]
        page.on('pageerror',lambda e:errors.append(str(e)));page.on('dialog',lambda d:(dialogs.append(d.message),d.accept()));page.route('**/*',lambda r:r.abort());page.set_content(html,wait_until='domcontentloaded',timeout=20000);page.wait_for_timeout(200);page.set_default_timeout(4000)
        L=page.locator;E=page.evaluate
        def check(cond,label):
            global n
            assert cond,f'{w}: {label}; JS {errors}';n+=1;print('OK',w,label,flush=True)
        def click(s):L(s).click()
        def fill(s,v):
            e=L(s);e.scroll_into_view_if_needed()
            if e.evaluate('e=>e.readOnly'):
                e.click();
                L('#papRenfoSuggestionPortal [data-pap-manual]').click()
            e.fill(str(v));e.blur()
        snap=lambda:E('JSON.stringify(prescriptionModel.endurance)')
        initial=lambda:E('(()=>{const {progression,...initial}=prescriptionModel.endurance;return JSON.stringify(initial)})()')
        proj=lambda:E('JSON.stringify(papEnduranceProjeterPrescription(prescriptionModel.endurance))')
        plan=lambda:E('JSON.parse(JSON.stringify(prescriptionModel.endurance.progression||null))')
        renfo=E('JSON.stringify(prescriptionModel.renforcement)');s0=snap();click('#papEnduranceProgressionToggle')
        check(snap()==s0 and L('#papEnduranceProgressif').is_visible(),'navigation vierge sans mutation')
        check(L('#papEnduranceProgressif .pv-progression-trigger').count()==6,'cinq paramètres de séance et pas indépendants')
        check(L('#papEnduranceValidateSimple').is_disabled(),'calendrier pas encore implémenté')
        check(not L('#papEnduranceFitt').is_visible() and not L('#papEnduranceDetail').is_visible(),'S1 non éditable')
        check(L('#papEnduranceProgressionHorizon').get_attribute('placeholder')=='—' and L('label[for=papEnduranceProgressionHorizon]').is_visible(),'convention horizon et titre visible')
        fill('#papEnduranceProgressionHorizon',6);click('#papEnduranceProgressionSetHorizon');check(plan()['horizon']=={'valeur':6,'unite':'semaines'},'horizon enregistré explicitement')
        def edit(k,v,begin=None,qual=False):
            click(f'[data-pe-progression="{k}"]');slot='#papEnduranceProgressif .pv-editor-active';field=slot+(' .pv-progression-target-row select' if qual else ' .pv-progression-target-row input')
            if qual:L(field).select_option(v)
            else:fill(field,v)
            if begin:L(slot+' [data-pap-progression-debut]').select_option(str(begin))
            click(slot+' button[aria-label="Enregistrer la cible"]')
        edit('frequence',4,3);check(plan()['seances'][0]['cibles'][0]['fenetre']=={'debut':3,'fin':6},'cible différée enregistrée')
        check(initial()==s0,'cible ne modifie pas S1')
        edit('duree',30);edit('intensite','elevee',4,True);edit('objectifPas',7000)
        check(len(plan()['seances'])==2,'pas séparés de la séance')
        check('Départ non renseigné' in L('#papEnduranceProgressionStatus').inner_text(),'alerte départ manquant')
        click('#papEnduranceObjectifsSeuls');check('Objectifs retenus' in L('#papEnduranceProgressionStatus').inner_text(),'objectifs seuls malgré départs manquants')
        check(proj()=='{"activites":[],"frequenceClinique":null,"intensiteClinique":null}','aucune dose initiale fabriquée')
        click('#papEnduranceProgressionStatus .has-missing-jump >> nth=0');check(L('#papEnduranceDetail').is_visible(),'aller au champ en Détaillée')
        check(L('#pe-session-frequence').get_attribute('data-pe-progression-missing') is not None,'orange sur champ manquant')
        fill('#pe-session-frequence',2);check(L('#papEnduranceDetail').is_visible(),'reste en Détaillée si autres manques')
        fill('#pe-session-duree',20);L('#pe-session-intensite').focus();L('#pe-session-intensite').press('Home');L('#pe-session-intensite').press('ArrowDown');L('#pe-session-intensite').press('ArrowDown');L('#pe-session-intensite').press('Tab');fill('#papEnduranceSteps',4000)
        check(L('#papEnduranceProgressif').is_visible(),'retour après dernière correction')
        check('À retenir' in L('#papEnduranceProgressionInfo').inner_text(),'retenue invalidée par correction S1')
        check('2' in L('[data-pe-progression="frequence"]').inner_text() and '4' in L('[data-pe-progression="frequence"]').inner_text(),'départ/cible distincts')
        check('40 min/sem.' in L('#papEnduranceProgressionBody').inner_text(),'bilan initial exact')
        i0=initial();p0=proj();c0=plan();click('#papEnduranceNormal');check(L('#papEnduranceFitt').is_visible() and initial()==i0 and plan()==c0 and proj()==p0,'retour Synthétique intact')
        click('#papEnduranceDetailToggle');check(L('#pe-session-duree').input_value()=='20','Détaillée initiale intacte')
        click('#papEnduranceProgressionToggle');check(plan()==c0 and proj()==p0,'retour Progressif sans retenue ou calcul')
        edit('frequence',5);check(plan()['seances'][0]['cibles'][-1]['fenetre']=={'debut':3,'fin':6},'changer cible conserve date')
        click('#papEnduranceObjectifsSeuls');check('Objectifs retenus' in L('#papEnduranceProgressionStatus').inner_text(),'retenue explicite')
        if w==814:L('#papEnduranceV1').screenshot(path='/tmp/3a_continu.png')
        check(E("(()=>{let h=document.getElementById('papEnduranceV1');return h.scrollWidth<=h.clientWidth+1})()"),'pas de débordement')
        click('#papEnduranceReset');check(snap()==s0 and L('#papEnduranceFitt').is_visible(),'reset efface progression et départ')
        check(E('JSON.stringify(prescriptionModel.renforcement)')==renfo,'Renforcement intact');check(not errors,'aucune exception JS');page.close()
    browser.close();print(f'{n}/{n} contrôles 3a OK')
