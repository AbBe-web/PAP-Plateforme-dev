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
n=0
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox'])
    for w in [1360,814,740,390,320]:
        page=browser.new_page(viewport={'width':w,'height':1000},has_touch=w<500,is_mobile=w<500);errs=[]; page.on('pageerror',lambda e:errs.append(str(e)));page.on('dialog',lambda d:d.accept());page.route('**/*',lambda r:r.abort());page.set_content(html,wait_until='domcontentloaded',timeout=20000);page.wait_for_timeout(300);page.set_default_timeout(5000)
        E=page.evaluate; L=page.locator
        def check(cond,label):
            global n
            assert cond,f'{w}: {label} ; JS {errs}';n+=1;print('OK',w,label,flush=True)
        def fill(sel,v):
            el=L(sel);el.scroll_into_view_if_needed()
            if el.evaluate('e=>e.readOnly'):
                page.keyboard.press('Escape');el.click();L('#papRenfoSuggestionPortal [data-pap-manual]').click()
            el.fill(v);el.blur()
        def click(sel):L(sel).click()
        def choose(sel,v):
            el=L(sel);el.scroll_into_view_if_needed();el.click();L('#papRenfoSuggestionPortal button').filter(has_text=re.compile('^'+re.escape(v)+'$')).click()
        def select(sel,v):
            el=L(sel);el.focus();opts=el.locator('option');index=next(i for i in range(opts.count()) if opts.nth(i).get_attribute('value')==v);el.press('Home');[el.press('ArrowDown') for _ in range(index)];el.press('Tab')
        S='#papEnduranceDetailBody '; B=S+'[data-pe-block-card] '; snapshot=lambda:E('JSON.stringify(prescriptionModel.endurance)')
        calc=lambda:E('papEnduranceCalculSeance(prescriptionModel.endurance.seances[0])')
        projection=lambda:E('papEnduranceProjeterPrescription(prescriptionModel.endurance)')
        renfo=E('JSON.stringify(prescriptionModel.renforcement)')
        choose('#papEnduranceActivity1','Marche');choose('#papEnduranceFrequency','3');choose('#papEnduranceDuration','30');choose('#papEnduranceSteps','6000');snap=snapshot()
        click('#papEnduranceDetailToggle');check(snapshot()==snap,'ouverture sans mutation canonique')
        check(L('#pe-session-frequence').input_value()=='3' and L('#pe-session-duree').input_value()=='30' and L(S+'[data-pe-activity]').input_value()=='Marche','reprise des valeurs R5')
        check(calc()['hebdo']==5400,'durée souhaitée seule, 90 min/sem.')
        check(L('#papEnduranceSteps').is_visible(),'pas hors carte séance')
        for a,b in [('#papEnduranceDetailToggle','#papRenfoDetailToggle'),('#papEnduranceDetailTabs .pv-session-action','#papRenfoProgressionModeNormal')]:
            check(E('s=>getComputedStyle(document.querySelector(s)).fontSize',a)==E('s=>getComputedStyle(document.querySelector(s)).fontSize',b),'parité police '+a)
        fill('#pe-session-nom','Marche test');choose('#pe-session-echauffement','5');choose('#pe-session-rac','5')
        click(S+'[data-pe-action="modeEffort"][data-pe-value="fractionne"]');select(B+'[data-pe-field="format"]','continu')
        fill(B+'[data-pe-pair="continu"] input[data-pap-time-part="min"]','20');check(calc()['total']==1800 and calc()['hebdo']==5400,'continu 20 + 5 + 5, préparation une fois')
        select(B+'[data-pe-field="format"]','fractionne');check(calc()['complete']==False and projection()['activites'][0]['duree']['valeur']=='','fractionné incomplet sans faux total')
        select(B+'[data-pe-field="organisation"]','circuit');choose(B+'[data-pe-field="tours"]','2');choose(B+'[data-pe-field="series"]','1');choose(B+'[data-pe-field="repetitions"]','3')
        fill(B+'[data-pe-pair="effort"] input[data-pap-time-part="min"]','3');fill(B+'[data-pe-pair="recuperation"] input[data-pap-time-part="min"]','2');fill(B+'[data-pe-pair="reposTours"] input[data-pap-time-part="min"]','5')
        check(calc()['total']==2460 and calc()['complete'] and calc()['arbitrageRequis'] and calc()['hebdo'] is None,'31 min bloc + 10 min préparation = 41 min')
        select(B+'[data-pe-field="intensiteRecup"]','faible');fill(B+'[data-pe-field="precisionRecup"]','Marche lente')
        click(B+'[data-pe-field="terminale"]');check(calc()['total']==2700,'récupération terminale explicite +4 min')
        click(B+'[data-pe-field="terminale"]');check(calc()['total']==2460,'aucune récupération terminale par défaut')
        check(L(B+'[data-pe-wrap="reposSeries"]').is_hidden(),'repos séries inapplicable masqué')
        click('[data-pe-action="arbitrerDuree"]');check(calc()['hebdo']==7380,'durée calculée arbitrée')
        if w==1360:
            for mode in ['long','paragraph','medical','patient','ordonnance','apa']:
                E('mode=>displayGeneratedDocument(mode,prepareDocumentData())',mode);page.wait_for_timeout(120)
                h=L('#outputContainer').inner_text(); text=E('renderedOutput.text');check(all('41 min/séance' in x and '6000' in x for x in [h,text]),'projection durée calculée + pas : '+mode)
        if w==814:L('#papEnduranceV1').screenshot(path='/tmp/end-detail-814.png')
        snap=snapshot();click('#papEnduranceNormal');check(snapshot()==snap and L('#papEnduranceCompactNotice').is_visible(),'retour Synthétique sans perte et garde complexité')
        click('#papEnduranceDetailToggle');check(snapshot()==snap,'réouverture sans perte')
        check(L(B+'[data-pe-field="precisionRecup"]').input_value()=='Marche lente','type de récupération conservé')
        click('#papEnduranceRetain');check(E('papEnduranceEstRetenue(prescriptionModel.endurance.seances[0])'),'retenue volontaire')
        click('#papEnduranceDetailTabs [data-pe-action="createMenu"]');click('#papEnduranceDetailTabs [data-pe-action="ajouterSeance"]');check(E('prescriptionModel.endurance.seances.length')==2,'nouvelle séance vierge')
        check(len(projection()['activites'])==2,'première séance et pas préservés, nouvelle brouillon exclue')
        choose('#pe-session-frequence','2');choose('#pe-session-duree','20');choose(S+'[data-pe-activity]','Vélo');check(len(projection()['activites'])==2,'seconde séance non retenue exclue')
        click('#papEnduranceRetainSession');check(len(projection()['activites'])==3,'seconde séance retenue explicitement')
        fill('#pe-session-duree','25');check(len(projection()['activites'])==2,'modification invalide retenue seconde séance')
        L('#papEnduranceDetailTabs [data-pe-action="tab"]').first.click();check(calc()['total']==2460,'première séance conservée')
        # Ajout d'un deuxième bloc, transition distincte et suppression protégée.
        click(S+'[data-pe-action="ajouterBloc"]');check(E('prescriptionModel.endurance.seances[0].blocs.length')==2,'ajout bloc sans copie')
        last=L(S+'[data-pe-block-card]').last;bid=last.get_attribute('data-pe-block-card')
        select(S+'[data-pe-block-card="'+bid+'"] [data-pe-field="format"]','continu')
        fill(S+'[data-pe-block-card="'+bid+'"] [data-pe-pair="continu"] input[data-pap-time-part="min"]','10')
        check(not calc()['complete'],'transition absente : total incomplet')
        fill(S+'[data-pe-transition] input[data-pap-time-part="min"]','0');check(calc()['complete'] and calc()['total']==3060,'transition zéro explicite, deux blocs et préparation unique')
        last.locator('[data-pe-action="retirerBloc"]').click();check(not calc()['complete'],'transition suspendue à réexaminer')
        click(S+'[data-pe-action="effacerTransitionsSuspendues"]');check(calc()['complete'] and calc()['total']==2460,'effacement volontaire de transition inactive')
        snap=snapshot();click(S+'[data-pe-action="toggleContent"].pv-heading-toggle');check(L('#papEnduranceBlockList').is_hidden() and snapshot()==snap,'repli titre sans mutation')
        click(S+'[data-pe-action="toggleContent"].pv-heading-toggle');check(L('#papEnduranceBlockList').is_visible(),'réouverture contenu')
        click('#papEnduranceSuspend');check(E('papEnduranceProjeterPrescription(prescriptionModel.endurance).activites.length')==1 and L('#pe-session-frequence').is_disabled(),'suspension toutes séances, pas seuls')
        click('#papEnduranceSuspend');check(not L('#pe-session-frequence').is_disabled(),'réactivation données conservées')
        check(E("(()=>{let h=document.getElementById('papEnduranceV1');return h.scrollWidth<=h.clientWidth+1})()"),'absence débordement horizontal carte')
        check(E('JSON.stringify(prescriptionModel.renforcement)')==renfo,'Renforcement intact')
        click('#papEnduranceReset');check(L('#papEnduranceActivity1').is_visible() and E('JSON.stringify(prescriptionModel.endurance)===JSON.stringify(papEnduranceCreerEtatCanonique())'),'reset local complet')
        click('#papEnduranceDetailToggle');choose('#pe-session-frequence','5');choose('#pe-session-duree','10');click(S+'[data-pe-field="repartition"]');choose('#pe-session-foisJour','3');check(calc()['hebdo']==3000 and projection()['activites'][0]['frequence']['valeur']=='15','répartition volontaire 5 jours de 10 min réparties en 3 fois')
        check(L('#pe-session-frequence').get_attribute('max')=='7','fréquence jours bornée à sept')
        check(L(S+'[data-pe-action="ajouterBloc"]').count()==0 and E("papEnduranceModifierDetail(prescriptionModel.endurance,prescriptionModel.endurance.seances[0].id,'ajouterBloc')") is False,'garde ajout bloc si répartition active')
        click(S+'[data-pe-field="repartition"]');check(E('prescriptionModel.endurance.seances[0].foisJour')=='3' and calc()['hebdo']==3000,'répartition désactivée explicitement, valeurs préservées')
        fill('#pe-session-nom','Nom test');click('#resetConsultationBtnTop');click('#confirmResetBtn');page.wait_for_timeout(100)
        check(E('JSON.stringify(prescriptionModel.endurance)===JSON.stringify(papEnduranceCreerEtatCanonique())') and E('[prescriptionState.dirty,consultationState.reportDirty]')==[False,False],'reset global depuis Détaillée sans dirty')
        check(not errs,'aucune exception JS');page.close()
    browser.close();print(n,'contrôles Détaillée OK')
