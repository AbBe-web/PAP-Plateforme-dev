"""7.10c-3b-3 : calcul de durée et arbitrage, DOM complet, valeurs fictives."""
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
        box=sm('V1');panel=sm('DurationPanel');report=sm('DurationReport')
        def arb(action):return report.locator(f'[data-sm-arbitrage="{action}"]')
        def c():return E('papSouplesseCalculDuree(papSouplesseState(),papSouplesseState().seances[0].id)')
        def pub():return E('papSouplesseProjeterPrescription(papSouplesseState()).activites')
        def widthcheck():return panel.evaluate('e=>e.scrollWidth<=e.clientWidth+1&&[...e.querySelectorAll("button")].filter(b=>b.getClientRects().length).every(b=>b.getBoundingClientRect().right<=e.getBoundingClientRect().right+1)')
        others=E('JSON.stringify([prescriptionModel.endurance,prescriptionModel.renforcement,prescriptionModel.sedentarite])')
        click('DetailToggle');check(panel.is_hidden(),'pas de bilan temporel à vide')
        fill(sm('Frequency'),2);fill(sm('Duration'),10);ex('SM-02').check();check(panel.is_visible() and 'partielle' in sm('DurationValues').inner_text() and not arb('accepter').count(),'données incomplètes sans arbitrage calculé')
        fill(dose('Series'),2);fill(dose('Reps'),4);fill(dose('Time'),15);fill(dose('RestSeriesSec'),10);fill(dose('RestRepsSec'),0)
        check(c()['parts']['work']==0,'dosage non appliqué ne compte pas')
        click('ApplyCommon');check(c()['complete'] and c()['total']==40 and '40 s' in sm('DurationValues').inner_text() and green(),'par série exact 40 s, dosage réellement appliqué')
        check(arb('accepter').is_visible() and arb('souhaitee').is_visible() and arb('corriger').is_visible() and sm('Weekly').inner_text()=='À préciser','trois choix, pas de faux bilan')
        check(widthcheck(),'bandeau arbitrage sans débordement')
        # Compare actual computed styling to Renfo reference in the same document.
        check(E("""()=>{const a=document.querySelector('#papSouplesseDurationValues').parentNode,b=document.querySelector('#papRenfoDurationValues').parentNode;return ['fontFamily','fontSize','lineHeight'].every(k=>getComputedStyle(a)[k]===getComputedStyle(b)[k]);}"""),'typographie identique Renfo')
        click('RetainSession');check(data()['statut']=='brouillon' and not pub() and E('document.activeElement.dataset.smArbitrage')=='accepter','retenue bloquée et focus arbitrage')
        if w in [686,390,814]:panel.screenshot(path=str(caps/f'arbitrage_{w}.png'))
        panel.locator('[data-pv-help]').click();check(L('#papSouplesseHelpDuration').evaluate('e=>e.classList.contains("pv-open")') and 'Aucun tempo' in L('#papSouplesseHelpDuration').inner_text(),'aide explicite sans tempo implicite');page.keyboard.press('Escape')
        arb('accepter').click();check(data()['statut']=='brouillon' and not pub() and 'acceptée' in report.inner_text(),'choix calculée distinct de la retenue')
        click('RetainSession');check(pub()[0]['duree']['secondes']==40 and data()['duree']['valeur']=='10' and sm('Weekly').inner_text()=='1 min 20 s' and 'retenue' in report.inner_text(),'calculée retenue et bilan exact 80 s')
        click('ShowSummary');check('40 s/séance' in sm('SummaryText').inner_text() and '1 min 20 s/sem.' in sm('SummaryText').inner_text(),'synthèse cohérente en min/s')
        if w==814:
            for mode in ['long','paragraph','medical','patient','ordonnance','apa']:
                E('mode=>displayGeneratedDocument(mode,prepareDocumentData())',mode);page.wait_for_timeout(70);t=L('#outputContainer').inner_text().lower();check('40 s/séance' in t and 'mollet' in t,mode+' : durée calculée projetée sans minutes décimales')
        if w in [686,390]:panel.screenshot(path=str(caps/f'retenue_{w}.png'))
        click('Normal');check(panel.is_hidden() and sm('Weekly').inner_text()=='1 min 20 s' and sm('WeeklyLabel').inner_text()=='Temps hebdomadaire prévu','S préserve durée retenue sans écraser saisie');click('DetailToggle')
        arb('souhaitee').click();check(not pub() and data()['statut']=='brouillon','changement de source volontaire et non publié');click('RetainSession');check(pub()[0]['duree']['valeur']=='10' and 'indicatif' in report.inner_text() and sm('Weekly').inner_text()=='20 min','souhaitée retenue sans effacer dose')
        if sm('SelectedList').is_hidden():click('ToggleSelected')
        row().locator('[data-sm-ex-action="adapt"]').click();check(field('side').locator('option[value="both"]').inner_text()=='Droit et gauche','libellé latéralité validé')
        field('durationBasis').select_option('per_rep');fill(field('restRepsSec'),5);check(c()['total']==160 and not pub() and arb('accepter').is_visible(),'répétitions et repos : 160 s, choix caduc')
        field('side').select_option('both');check(c()['estimated'] and not arb('accepter').count(),'latéralité indéterminée estimative');field('timeSides').select_option('each');check(c()['total']==310 and c()['complete'] and not c()['estimated'],'côtés successifs 310 s, pas de pause terminale')
        field('side').select_option('right');dose('Format').select_option('circuit');fill(dose('Tours'),3);fill(dose('RestToursSec'),20);check(c()['total']==520 and c()['complete'],'circuit 3 tours et 2 repos')
        fill(field('timedDuration'),'');check(not c()['complete'] and not c()['estimated'] and c()['parts']['work']==0 and not arb('accepter').count(),'répétitions seules : partiel sans tempo')
        check(widthcheck(),'bilan partiel sans débordement')
        report.locator('summary').click();check('À préciser' in report.inner_text() and 'durée par répétition' in report.inner_text(),'détail des valeurs manquantes')
        before=E('JSON.stringify(papSouplesseState())');report.locator('[data-sm-duration-jump]').filter(has_text='durée par répétition').click();check(before==E('JSON.stringify(papSouplesseState())') and field('timedDuration').get_attribute('data-sm-duration-mark') is not None,'lien exact de correction sans mutation, surlignage visible');fill(field('timedDuration'),15);check(field('timedDuration').get_attribute('data-sm-duration-mark') is None,'correction retire le surlignage')
        if w in [686,390]:panel.screenshot(path=str(caps/f'partiel_{w}.png'))
        check(E('JSON.stringify([prescriptionModel.endurance,prescriptionModel.renforcement,prescriptionModel.sedentarite])')==others and not errors,'autres composantes inchangées et aucune exception')
        page.close()
    browser.close()
print(f'{n}/{n} contrôles Souplesse durée DOM OK')
