"""7.10c-3a : DOM complet, scripts/CSS locaux, données fictives. Pas HTTP/PWA."""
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
    for w in [814,686,390,320]:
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
        base=snap();other=others();box=L('#papSouplesseV1')
        click('DetailToggle');check(sm('SessionTabs').is_visible() and sm('NameWrap').is_visible(),'D onglets et nom facultatif')
        fill('Name','Mobilité matin');fill('Frequency',2);fill('Duration',15);fill('Notes','Consigne A — épaule droite')
        L('[data-pap-sm-day="lun"]').click();sm('Zones').locator('label').filter(has_text='Membres inférieurs').click()
        click('RetainSession');check('✓ Séance retenue' in sm('RetainSession').inner_text() and sm('AddSessionBottom').is_visible(),'retenue individuelle et ajout bas')
        before=snap();click('AddSessionBottom');check(sm('CreateChoices').is_visible() and snap()==before,'même menu ajout bas sans mutation');page.keyboard.press('Escape');check(sm('CreateChoices').is_hidden() and snap()==before,'fermeture clavier non destructive')
        click('AddSessionBottom');sm('CreateChoices').locator('[data-pap-prefill-from="souplesse-seance-1"]').click()
        check(E('papSouplesseState().seances.length')==2 and sm('Name').input_value()=='' and sm('Frequency').input_value()=='' and sm('Duration').input_value()=='15' and sm('Notes').input_value()=='Consigne A — épaule droite','préremplissage ciblé sans fréquence ni nom')
        check(E('papSouplesseState().seances[1].jours')==[] and E('papSouplesseProjeterPrescription(papSouplesseState()).activites.length')==1,'jours non copiés, première retenue préservée')
        fill('Name','Mobilité soir');fill('Frequency',3);fill('Duration',20);fill('Notes','Consigne B');click('RetainSession')
        check(E('papSouplesseProjeterPrescription(papSouplesseState()).activites.length')==2 and sm('GlobalWeekly').inner_text()=='90 min','deux retenues et bilan global exact')
        click('ShowSummary');check('Mobilité matin' in sm('SummaryText').inner_text() and 'Mobilité soir' in sm('SummaryText').inner_text(),'synthèse multis séances')
        if w in [686,390]:box.screenshot(path=str(caps/f'SM_D_seances_{w}.png'))
        before=snap();click('BottomNormal');check(sm('Detail').is_hidden() and sm('SessionTabs').is_visible() and sm('AddSession').is_hidden() and snap()==before,'S multi : onglets conservés sans ajout ni perte')
        sm('SessionTabs').locator('[data-pap-session-id="souplesse-seance-1"]').click();check(sm('Frequency').input_value()=='2' and sm('Duration').input_value()=='15' and snap()==before,'navigation séance sans mutation')
        click('DetailToggle');check(sm('Notes').input_value()=='Consigne A — épaule droite','données propres première séance')
        click('AddSession');click('CreateBlank');check(E('papSouplesseState().seances.length')==3 and sm('Duration').input_value()=='' and sm('Notes').input_value()=='','ajout vierge sans héritage')
        before=snap();click('Retain');check(snap()==before and sm('Feedback').inner_text() and sm('GlobalWeekly').inner_text()=='À préciser','garde atomique globale, pas de faux total')
        check(E('papSouplesseProjeterPrescription(papSouplesseState()).activites.length')==2,'retenues valides conservées')
        click('RemoveSession');check(E('papSouplesseState().seances.length')==2 and sm('GlobalWeekly').inner_text()=='90 min','retrait ciblé restaure bilan valide')
        if w==814:
            for mode in ['long','paragraph','medical','patient','ordonnance','apa']:
                E('mode=>displayGeneratedDocument(mode,prepareDocumentData())',mode);page.wait_for_timeout(100)
                text=L('#outputContainer').inner_text().lower();check('mobilité matin' in text and 'mobilité soir' in text,mode+' : les deux séances retenues')
        click('ObjectivesToggle');select_choice('Objectives','Mobilité active');page.keyboard.press('Escape');check(E('papSouplesseProjeterPrescription(papSouplesseState()).activites.length')==0,'objectif commun modifié invalide les deux retenues')
        click('Retain');check(E('papSouplesseProjeterPrescription(papSouplesseState()).activites.length')==2,'retenue globale explicite')
        before=snap();click('Exclude');click('Exclude');check(snap()==before,'exclusion et réactivation préservent les deux séances')
        check(others()==other,'aucune mutation E/R/F-SED');click('Reset');check(snap()==base and sm('SessionTabs').is_hidden(),'reset local état vierge')
        check(not errors,'aucune exception JS');page.close()
    browser.close();print(f'{n}/{n} contrôles Souplesse séances DOM OK')
