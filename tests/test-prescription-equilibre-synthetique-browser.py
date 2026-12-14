"""7.10d-2 : DOM complet, scripts/CSS locaux, données fictives. Pas HTTP/PWA."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import re,os
root=Path(__file__).resolve().parents[1];p=root/'medecin/generateur-crc/index.html';html=p.read_text()
html=re.sub(r'<script src="([^"]+)"></script>',lambda m:'' if m[1].startswith('https://') else '<script>'+(p.parent/m[1]).read_text()+'</script>',html)
html=re.sub(r'<link[^>]*href="../../css/style-global.css"[^>]*>',lambda m:'<style>'+(root/'css/style-global.css').read_text()+'</style>',html)
caps=Path(os.environ.get('PAP_CAPTURE_DIR','/tmp/eqproof'));caps.mkdir(parents=True,exist_ok=True)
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
        def eq(id):return L('#papEquilibre'+id)
        def click(id):eq(id).click()
        def fill(id,v):
            el=eq(id);el.scroll_into_view_if_needed()
            if el.evaluate('e=>e.readOnly'):
                el.click();L('#papRenfoSuggestionPortal [data-pap-manual]').click()
            el.fill(str(v));el.blur()
        def snap():return E('JSON.stringify(prescriptionModel.equilibre)')
        def others():return E('JSON.stringify([prescriptionModel.endurance,prescriptionModel.renforcement,prescriptionModel.souplesse,prescriptionModel.sedentarite])')
        def choose(v):eq('ObjectivesMenu').locator('[data-pap-eq-choice]').filter(has_text=v).click()
        base=snap();other=others();box=L('#papEquilibreV1');sm=L('#papSouplesseV1')
        check(eq('ObjectivesToggle').is_visible() and eq('DetailToggle').is_enabled() and eq('ProgressionToggle').is_enabled(),'S, D et P disponibles')
        check(E('papEquilibreProjeterPrescription(papEquilibreState()).activites.length')==0,'aucun choix fictif')
        fields=[eq(x).bounding_box() for x in ['ObjectivesToggle','Frequency','Duration']]
        ref=[L('#papSouplesse'+x).bounding_box() for x in ['Frequency','Duration','ZonesToggle']]
        check(all(abs(x['height']-36)<1 for x in fields) and max(x['width'] for x in fields)-min(x['width'] for x in fields)<1,'trois champs égaux de 36 px')
        check(all(abs(a['width']-b['width'])<1 and abs(a['height']-b['height'])<1 for a,b in zip(fields,ref)),'dimensions réelles identiques Souplesse')
        if abs(fields[0]['y']-fields[1]['y'])<1:check(fields[0]['x']<fields[1]['x']<fields[2]['x'],'ordre et alignement sur une ligne')
        else:check(fields[0]['y']<fields[1]['y']<fields[2]['y'],'repli étroit naturel')
        b=box.bounding_box();check(all(x['x']>=b['x'] and x['x']+x['width']<=b['x']+b['width']+1 for x in fields),'champs sans débordement')
        title=box.locator('.pv-head strong').bounding_box();st=sm.locator('.pv-head strong').bounding_box();check(abs((title['x']-b['x'])-(st['x']-sm.bounding_box()['x']))<1,'titre même alignement gauche que Souplesse')
        vol=box.locator('.pv-volume:visible').bounding_box();actions=box.locator('.pv-actions').bounding_box();check(abs(actions['y']-vol['y']-vol['height']-8)<1,'espacement UX 8 px')
        if w in [814,686,390,320]:box.screenshot(path=str(caps/f'EQ_vierge_{w}.png'))
        click('ObjectivesToggle');check(eq('ObjectivesMenu').is_visible() and snap()==base,'ouverture sans mutation')
        mb=eq('ObjectivesMenu').bounding_box();check(mb['x']>=0 and mb['x']+mb['width']<=E('document.documentElement.clientWidth')+1,'menu dans écran')
        choose('Équilibre fonctionnel / marche');choose('Coordination / agilité');check(E('papEquilibreState().general.objectifs')==['Équilibre fonctionnel / marche','Coordination / agilité'],'objectifs cumulables')
        if w in [686,390]:box.screenshot(path=str(caps/f'EQ_menu_{w}.png'))
        eq('ObjectivesMenu').locator('[data-pap-eq-clear]').click();check(E('papEquilibreState().general.objectifs')==[] and eq('ObjectivesMenu').is_hidden(),'effacement global')
        click('ObjectivesToggle');choose('Coordination / agilité');choose('Prévention des chutes');page.keyboard.press('Escape');check(eq('ObjectivesMenu').is_hidden() and eq('ObjectivesToggle').evaluate('e=>e===document.activeElement'),'fermeture clavier')
        click('Frequency');L('#papRenfoSuggestionPortal').get_by_role('button',name='2',exact=True).click();check(E('papEquilibreState().seances[0].frequence.valeur')=='2','portail fréquence réel')
        fill('Duration',23);check(eq('Weekly').inner_text()=='46 min','saisie libre et bilan exact')
        click('ShowSummary');check('Aperçu non retenu' in eq('Summary').inner_text() and E('papEquilibreProjeterPrescription(papEquilibreState()).activites.length')==0,'aperçu distinct retenue')
        # Grille de synthèse Endurance selon la largeur réelle du conteneur.
        e=E("()=>{const h=document.getElementById('papEquilibreV1'),s=document.getElementById('papEquilibreSummary'),t=document.getElementById('papEquilibreSummaryText'),a=s.querySelector('.pv-summary-actions'),b=s.getBoundingClientRect(),r=t.getBoundingClientRect(),q=a.getBoundingClientRect();return {grid:getComputedStyle(s).display,wide:parseFloat(getComputedStyle(h).width)-2>=640,textRight:r.right,textBottom:r.bottom,actionsLeft:q.left,actionsTop:q.top,actionsBottom:q.bottom,summaryRight:b.right,summaryBottom:b.bottom};}")
        if e['grid']=='grid':check(e['actionsLeft']>=e['textRight']-1 and abs(e['actionsBottom']-e['textBottom'])<1,'synthèse : boutons à droite, même ligne basse que le texte')
        else:check(e['actionsTop']>=e['textBottom']-1 and e['actionsLeft']>=0 and e['actionsBottom']<=e['summaryBottom']+1,'synthèse : repli étroit naturel')
        if w in [814,740,686,650,390]:box.screenshot(path=str(caps/f'EQ_synthese_corrigee_{w}.png'))
        click('Retain');check('✓ Prescription retenue' in eq('Retain').inner_text() and E('papEquilibreProjeterPrescription(papEquilibreState()).activites.length')==1,'retenue explicite')
        click('Frequency');L('#papRenfoSuggestionPortal').get_by_role('button',name='— Non renseigné',exact=True).click();check(eq('Frequency').input_value()=='' and eq('Duration').input_value()=='23' and eq('Weekly').inner_text()=='À préciser' and E('papEquilibreProjeterPrescription(papEquilibreState()).activites.length')==0,'effacement fréquence et invalidation retenue')
        click('Frequency');L('#papRenfoSuggestionPortal').get_by_role('button',name='2',exact=True).click();click('Retain');click('Duration');L('#papRenfoSuggestionPortal').get_by_role('button',name='— Non renseigné',exact=True).click();check(eq('Duration').input_value()=='' and eq('Frequency').input_value()=='2' and E('papEquilibreProjeterPrescription(papEquilibreState()).activites.length')==0,'effacement durée et conservation fréquence')
        fill('Duration',23);click('Retain')
        if w in [686,390]:box.screenshot(path=str(caps/f'EQ_retenue_{w}.png'))
        E("Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async t=>{window.eqCopie=t;}}})")
        btn=eq('CopySummary');rect=btn.bounding_box();btn.click();btn.locator('xpath=self::*[contains(@class,"pv-copy-success")]').wait_for();check('✓ Copié' in btn.inner_text() and '46 min' in E('window.eqCopie') and abs(btn.bounding_box()['width']-rect['width'])<1,'feedback copie réelle dans banc et dimensions stables')
        click('Exclude');check(eq('Fields').is_hidden() and E('papEquilibreProjeterPrescription(papEquilibreState()).activites.length')==0,'exclusion non destructive')
        click('Exclude');check(eq('Frequency').input_value()=='2' and eq('Duration').input_value()=='23' and E('papEquilibreState().general.objectifs')==['Coordination / agilité','Prévention des chutes'],'réactivation conserve saisies')
        check(others()==other,'aucune mutation E/R/SM/F-SED')
        if w==814:
            for mode in ['long','paragraph','medical','patient','ordonnance','apa']:
                E('mode=>displayGeneratedDocument(mode,prepareDocumentData())',mode);page.wait_for_timeout(100)
                text=L('#outputContainer').inner_text();copy=E('renderedOutput.text');check(all('coordination / agilité' in x.lower() and 'prévention des chutes' in x.lower() and '23 min/séance' in x for x in [text,copy]),mode+' : sortie réelle et texte préparé')
            click('Exclude');E('buildClinicalModel()');check(E('prescriptionModel.activites.every(a=>a.categorie!=="equilibre")'),'collecte réelle exclue');click('Exclude')
        click('Reset');check(snap()==base and eq('ObjectivesToggle').get_attribute('title')=='—','reset local intégral')
        if w==814:
            fill('Frequency','2');click('Retain');L('#resetConsultationBtnTop').click();L('#confirmResetBtn').click();page.wait_for_timeout(150);check(snap()==base and E('[prescriptionState.dirty,consultationState.reportDirty]')==[False,False],'reset global réel')
        check(not errors,'aucune exception JS');page.close()
    browser.close();print(f'{n}/{n} contrôles Équilibre DOM OK')
