"""7.10c-2 : DOM complet, scripts/CSS locaux, données fictives. Pas HTTP/PWA."""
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
        page.on('pageerror',lambda e:errors.append(str(e)));page.on('dialog',lambda d:d.accept());page.route('**/*',lambda r:r.abort());page.set_content(html,wait_until='domcontentloaded',timeout=20000);page.wait_for_timeout(150);page.set_default_timeout(5000)
        L=page.locator;E=page.evaluate
        def check(cond,label):
            global n
            assert cond,f'{w}: {label}; JS {errors}';n+=1;print('OK',w,label,flush=True)
        def sm(id):return L('#papSouplesse'+id)
        def click(id):sm(id).click()
        def fill(id,v):
            el=sm(id);el.scroll_into_view_if_needed()
            if el.evaluate('e=>e.readOnly'):
                el.click();L('#papRenfoSuggestionPortal [data-pap-manual]').click()
            el.fill(str(v));el.blur()
        def snap():return E('JSON.stringify(prescriptionModel.souplesse)')
        def others():return E('JSON.stringify([prescriptionModel.endurance,prescriptionModel.renforcement,prescriptionModel.sedentarite])')
        def select_choice(prefix,v):sm(prefix+'Menu').locator('button').filter(has_text=v).click()
        base=snap();other=others();box=L('#papSouplesseV1');renfo=L('#papStrengthV19')
        check(sm('Detail').is_hidden() and sm('ZonesToggle').is_visible() and sm('ObjectivesToggle').is_hidden(),'S vierge : trois champs, objectifs uniquement en D')
        check(E('papSouplesseProjeterPrescription(papSouplesseState()).activites.length')==0,'aucun choix fictif')
        fields=[sm(x).bounding_box() for x in ['Frequency','Duration','ZonesToggle']]
        check(all(abs(x['height']-36)<1 for x in fields),'hauteurs 36 px')
        check(max(x['width'] for x in fields)-min(x['width'] for x in fields)<1,'3 champs de même largeur')
        if w>=650:check(max(x['y'] for x in fields)-min(x['y'] for x in fields)<1,'3 champs sur même ligne')
        if w<=390:check(fields[2]['y']>fields[1]['y']>fields[0]['y'],'repli étroit sur une colonne')
        b=box.bounding_box();check(all(x['x']>=b['x'] and x['x']+x['width']<=b['x']+b['width']+1 for x in fields),'champs sans débordement')
        title=box.locator('.pv-head strong').bounding_box();rtitle=renfo.locator('.pv-head strong').bounding_box();check(abs((title['x']-b['x'])-(rtitle['x']-renfo.bounding_box()['x']))<1,'titre même alignement gauche que Renfo')
        vol=box.locator('.pv-volume:visible').bounding_box();actions=box.locator('.pv-actions').bounding_box();check(abs(actions['y']-vol['y']-vol['height']-8)<1,'espacement UX-S4 8 px')
        if w in [814,686,390,320]:box.screenshot(path=str(caps/f'SM_vierge_{w}.png'))
        click('ZonesToggle');check(sm('ZonesMenu').is_visible() and snap()==base,'ouverture sans mutation')
        mb=sm('ZonesMenu').bounding_box();check(mb['x']>=0 and mb['x']+mb['width']<=E('document.documentElement.clientWidth')+1,'menu zones dans écran')
        select_choice('Zones','Membres inférieurs');select_choice('Zones','Membres supérieurs');check(E('papSouplesseState().seances[0].zones')==['MI','MS'],'zones cumulables')
        select_choice('Zones','Ensemble du corps');check(E('papSouplesseState().seances[0].zones')==['MI','MS','Tronc'] and sm('ZonesToggle').get_attribute('title')=='Ensemble du corps','ensemble corps exact')
        select_choice('Zones','Ensemble du corps');check(E('papSouplesseState().seances[0].zones')==[],'tout désélectionner')
        select_choice('Zones','Membres inférieurs');select_choice('Zones','Tronc');sm('ZonesMenu').locator('[data-pap-sm-clear]').click();check(E('papSouplesseState().seances[0].zones')==[] and sm('ZonesMenu').is_hidden() and sm('ZonesToggle').get_attribute('title')=='—','effacement de toutes les zones par commande dédiée')
        click('ZonesToggle');select_choice('Zones','Membres inférieurs');page.keyboard.press('Escape');check(sm('ZonesMenu').is_hidden() and sm('ZonesToggle').evaluate('e=>e===document.activeElement'),'fermeture clavier')
        before=snap();click('DetailToggle');check(sm('ObjectivesToggle').is_visible() and snap()==before,'objectifs visibles uniquement en D, navigation pure')
        click('ObjectivesToggle');check(sm('ObjectivesMenu').evaluate('e=>[...e.querySelectorAll("button")].every(b=>b.getBoundingClientRect().height<=32&&getComputedStyle(b.firstElementChild).visibility==="hidden")'),'menu objectifs compact sans cases visibles');select_choice('Objectives','Mobilité active');select_choice('Objectives','Mobilité fonctionnelle');check(E('papSouplesseState().general.objectifs')==['Mobilité active','Mobilité fonctionnelle'],'objectifs cumulables')
        sm('ObjectivesMenu').locator('[data-pap-sm-clear]').click();check(E('papSouplesseState().general.objectifs')==[] and sm('ObjectivesMenu').is_hidden() and sm('ObjectivesToggle').get_attribute('title')=='—','effacement global des objectifs')
        click('ObjectivesToggle');select_choice('Objectives','Mobilité active');select_choice('Objectives','Mobilité fonctionnelle');page.keyboard.press('Escape');before=snap();click('Normal');check(sm('ObjectivesToggle').is_hidden() and snap()==before,'objectifs conservés au retour S')
        click('DetailToggle');check(sm('ObjectivesToggle').get_attribute('title')=='Mobilité active, Mobilité fonctionnelle','objectifs restitués au retour D');click('ObjectivesToggle')
        if w in [686,390]:box.screenshot(path=str(caps/f'SM_menu_{w}.png'))
        page.keyboard.press('Escape');click('Normal');before=snap();L('[data-pv-help="papSouplesseHelpZones"]:visible').click();check(sm('HelpZones').is_visible() and snap()==before,'aide sans mutation');page.keyboard.press('Escape')
        # Même portail numérique que Renfo : choix rapide, puis saisie libre.
        click('Frequency');L('#papRenfoSuggestionPortal').get_by_role('button',name='2',exact=True).click();check(E('papSouplesseState().seances[0].frequence.valeur')=='2','portail fréquence réel')
        fill('Duration',23);check(sm('Weekly').inner_text()=='46 min','saisie libre et bilan exact')
        click('ShowSummary');check('Aperçu non retenu' in sm('Summary').inner_text() and E('papSouplesseProjeterPrescription(papSouplesseState()).activites.length')==0,'aperçu distinct retenue')
        click('Retain');check('retenue' in sm('Retain').inner_text() and E('papSouplesseProjeterPrescription(papSouplesseState()).activites.length')==1,'retenue explicite')
        click('Frequency');L('#papRenfoSuggestionPortal').get_by_role('button',name='— Non renseigné',exact=True).click();check(sm('Frequency').input_value()=='' and sm('Duration').input_value()=='23' and sm('Weekly').inner_text()=='À préciser' and E('papSouplesseState().seances[0].frequence.valeur')=='' and E('papSouplesseProjeterPrescription(papSouplesseState()).activites.length')==0 and '46 min' not in sm('Summary').inner_text(),'effacement fréquence : vide, autre champ préservé, bilan et retenue invalidés')
        click('Frequency');L('#papRenfoSuggestionPortal').get_by_role('button',name='2',exact=True).click();click('Retain');click('Duration');L('#papRenfoSuggestionPortal').get_by_role('button',name='— Non renseigné',exact=True).click();check(sm('Duration').input_value()=='' and sm('Frequency').input_value()=='2' and sm('Weekly').inner_text()=='À préciser' and E('papSouplesseState().seances[0].duree.valeur')=='' and E('papSouplesseProjeterPrescription(papSouplesseState()).activites.length')==0,'effacement durée : vide, fréquence conservée, retenue invalidée')
        fill('Duration',23);click('Retain');click('ZonesToggle');sm('ZonesMenu').locator('[data-pap-sm-clear]').click();check(E('papSouplesseState().seances[0].zones')==[] and E('papSouplesseProjeterPrescription(papSouplesseState()).activites.length')==0 and sm('Weekly').inner_text()=='46 min','effacement zones retenues sans perte du dosage')
        click('ZonesToggle');select_choice('Zones','Membres inférieurs');page.keyboard.press('Escape');click('Retain');check('Mobilité active' in sm('Summary').inner_text(),'objectifs D restent dans synthèse S')
        before=snap();click('DetailToggle');check(sm('Detail').is_visible() and snap()==before,'D paramètres communs, navigation pure')
        fill('Practice','Yoga fictif');fill('Notes','Adaptation épaule droite <img src=x onerror=alert(1)>');L('#papSouplesseV1 [data-pap-sm-day="lun"]').click();L('#papSouplesseV1 [data-pap-sm-day="mer"]').click()
        check(E('papSouplesseProjeterPrescription(papSouplesseState()).activites.length')==0,'modification invalide retenue')
        before=snap();click('BottomNormal');check(sm('Detail').is_hidden() and snap()==before and 'épaule droite' in sm('Summary').inner_text(),'retour S conserve D')
        click('Retain');check('✓ Prescription retenue' in sm('Retain').inner_text() and not sm('SummaryText').locator('img').count(),'retenue et texte libre échappé')
        if w in [686,390]:box.screenshot(path=str(caps/f'SM_retenue_{w}.png'))
        E("Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async t=>{window.smCopie=t;}}})")
        btn=sm('CopySummary');rect=btn.bounding_box();btn.click();btn.locator('xpath=self::*[contains(@class,"pv-copy-success")]').wait_for();check('✓ Copié' in btn.inner_text() and '46 min' in E('window.smCopie') and abs(btn.bounding_box()['width']-rect['width'])<1,'feedback copie réel et stable')
        click('Exclude');check(sm('Fields').is_hidden() and E('papSouplesseProjeterPrescription(papSouplesseState()).activites.length')==0,'exclusion non destructive')
        click('Exclude');check(sm('Frequency').input_value()=='2' and sm('Duration').input_value()=='23' and E('papSouplesseState().seances[0].notes').startswith('Adaptation'),'réactivation conserve saisies')
        check(others()==other,'aucune mutation E/R/F-SED')
        if w==814:
            for mode in ['long','paragraph','medical','patient','ordonnance','apa']:
                E('mode=>displayGeneratedDocument(mode,prepareDocumentData())',mode);page.wait_for_timeout(100)
                text=L('#outputContainer').inner_text();check('souplesse' in text.lower() and 'yoga fictif' in text.lower() and 'épaule droite' in text and not L('#outputContainer img[onerror]').count(),mode+' : sortie réelle et échappement')
        click('Reset');check(snap()==base and sm('ObjectivesToggle').get_attribute('title')=='—' and sm('ZonesToggle').get_attribute('title')=='—','reset local intégral')
        if w==814:
            fill('Frequency','2');click('Retain');L('#resetConsultationBtnTop').click();L('#confirmResetBtn').click();page.wait_for_timeout(150);check(snap()==base and E('[prescriptionState.dirty,consultationState.reportDirty]')==[False,False],'reset global réel')
        check(not errors,'aucune exception JS');page.close()
    browser.close();print(f'{n}/{n} contrôles Souplesse DOM OK')
