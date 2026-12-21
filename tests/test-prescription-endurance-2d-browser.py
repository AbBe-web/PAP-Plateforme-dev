"""7.10b-2d : arbitrages et ergonomie, DOM complet local."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import os,re
root=Path(os.environ.get('PAP_COMPACT_ROOT',str(Path(__file__).resolve().parents[1])))
p=root/'medecin/generateur-crc/index.html'; html=p.read_text()
def replace(m):
    src=m.group(1)
    if src.startswith('https://'): return ''
    return '<script>'+(p.parent/src).read_text()+'</script>'
html=re.sub(r'<script src="([^"]+)"></script>',replace,html)
html=re.sub(r'<link[^>]*href="../../css/style-global.css"[^>]*>',lambda m:'<style>'+(root/'css/style-global.css').read_text()+'</style>',html)
measure_only=os.environ.get('PAP_MEASURE_ONLY')=='1'; n=0
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox'])
    for w in ([814] if measure_only else [1360,814,740,390,320]):
        page=browser.new_page(viewport={'width':w,'height':1000},has_touch=w<500,is_mobile=w<500); errors=[]; dialogs=[];accept=True
        page.on('pageerror',lambda e:errors.append(str(e)))
        def dialog(d):
            dialogs.append(d.message)
            if accept: d.accept()
            else: d.dismiss()
        page.on('dialog',dialog);page.route('**/*',lambda r:r.abort());page.set_content(html,wait_until='domcontentloaded',timeout=20000);page.wait_for_timeout(300);page.set_default_timeout(5000)
        L=page.locator; E=page.evaluate
        def check(cond,label):
            global n
            if not measure_only:
                assert cond,f'{w}: {label} ; JS {errors}';n+=1;print('OK',w,label,flush=True)
        def click(s):L(s).click()
        def box(s):return L(s).bounding_box()
        def fill(s,v):
            e=L(s);e.scroll_into_view_if_needed()
            if e.evaluate('e=>e.readOnly'):
                page.keyboard.press('Escape');e.click();L('#papRenfoSuggestionPortal [data-pap-manual]').click()
            e.fill(str(v));e.blur()
        def select(s,v):
            e=L(s);e.focus();opts=e.locator('option');index=next(i for i in range(opts.count()) if opts.nth(i).get_attribute('value')==v);e.press('Home');[e.press('ArrowDown') for _ in range(index)];e.press('Tab')
        def same_top(*selectors):
            ys=[box(s)['y'] for s in selectors];return max(ys)-min(ys)<2
        def mid(s):
            a=box(s);return a['y']+a['height']/2
        def no_overflow():
            return E("(()=>{let h=document.getElementById('papEnduranceV1');return h.scrollWidth<=h.clientWidth+1})()")
        S='#papEnduranceDetailBody '; B=S+'[data-pe-block-card] '
        F=lambda key:B+'[data-pe-field="'+key+'"]'
        T=lambda key:B+'[data-pe-pair="'+key+'"]'
        snap=lambda:E('JSON.stringify(prescriptionModel.endurance)')
        calc=lambda:E('papEnduranceCalculSeance(prescriptionModel.endurance.seances[0])')
        mode=lambda key:S+'[data-pe-action="modeEffort"][data-pe-value="'+key+'"]'
        projection=lambda:E('papEnduranceProjeterPrescription(prescriptionModel.endurance)')
        def choose(sel,v):
            el=L(sel);el.scroll_into_view_if_needed();el.click();L('#papRenfoSuggestionPortal button').filter(has_text=re.compile('^'+re.escape(v)+'$')).click()
        renfo=E('JSON.stringify(prescriptionModel.renforcement)')
        fill('#papEnduranceActivity1','Marche');fill('#papEnduranceFrequency','2');fill('#papEnduranceDuration','20');select('#papEnduranceIntensity','moderee');fill('#papEnduranceSteps','6000')
        click('#papEnduranceAdd');fill('#papEnduranceActivities .pe-activity:nth-child(2) input','Vélo')
        check(L('#papEnduranceRelation').is_hidden() and projection()['activites'][0]['type']=='Marche ou Vélo' and calc()['hebdo']==2400,'Synthétique : alternatives sans relation, volume unique')
        before=snap();click('#papEnduranceDetailToggle');check(snap()==before,'navigation pure')
        check(L(S+'[data-pe-activity]').count()==2 and L(S+'[data-pe-field="relation"]').count()==0,'deux activités en continu sans relation')
        if w>=740:
            a=L(S+'[data-pe-activity]').first.bounding_box();b=L(S+'[data-pe-activity]').last.bounding_box();check(abs(a['y']-b['y'])<2,'deux activités en ligne')
            check(same_top('#papEnduranceSteps','#papEnduranceSuspend'),'objectif de pas et suspension alignés')
        click(S+'[data-pe-action="retirerActivite"]'+ '[aria-label="Retirer activité 2"]');check(len(dialogs)==0 and L(S+'[data-pe-activity]').count()==1,'retrait activité sans popup')
        click(S+'[data-pe-action="ajouterActivite"]');fill(S+'[data-pe-activity] >> nth=1','Vélo')
        choose('#pe-session-objectif','Amélioration de l’endurance');check(L('#pe-session-objectif').input_value()=='Amélioration de l’endurance','menu objectif')
        fill('#pe-session-objectif','Objectif libre');check(E('prescriptionModel.endurance.seances[0].objectif')=='Objectif libre' and L('#pe-session-objectifAutre').count()==0,'objectif libre dans le même champ')
        click(S+'[data-pe-field="repartition"]');choose('#pe-session-foisJour','3');check(calc()['hebdo']==2400 and len(dialogs)==0,'fois/jour dans le bouton, menu, pas de popup')
        check(L('#pe-session-foisJour').evaluate('e=>!!e.closest(".pe-dist-inline")'),'nombre dans le cadre de répartition')
        if w>=740:check(abs(mid(mode('continu'))-mid(S+'[data-pe-action="jour"][data-pe-value="dim"]'))<2,'effort et jours en ligne')
        click(S+'[data-pe-field="repartition"]');check(calc()['hebdo']==2400,'désactivation répartition sans perte')
        check(L('#papEnduranceRetainSession').is_visible(),'retenue individuelle dès séance 1');
        keys=['backgroundColor','color','borderColor','borderRadius','minHeight','padding','fontSize','fontWeight','lineHeight']; style=lambda sel:E('([s,k])=>k.map(x=>getComputedStyle(document.querySelector(s))[x])',[sel,keys]);check(style('#papEnduranceRetainSession')==style('#papRenfoRetainSession'),'style de retenue individuelle identique au Renforcement')
        click('#papEnduranceRetainSession');check('retenue' in L('#papEnduranceRetainSession').inner_text() and L('#papEnduranceRetainSession').evaluate('e=>e.classList.contains("pv-retained")'),'retenue verte')
        if w==814:L('#papEnduranceV1').screenshot(path='/tmp/pap_2e_repeat_continu_814.png')
        click(mode('fractionne'));check(L(S+'.pe-session-first [data-pe-activity]').count()==1 and L(B+'[data-pe-activity]').count()==1 and L(S+'[data-pe-action="ajouterActivite"]').count()==0,'une activité en fractionné')
        check(L(B+' .pe-block-head').count()==0,'premier bloc sans bandeau redondant')
        check(L(F('intensiteBloc')).input_value()=='moderee','intensité héritée une fois')
        fill(B+'[data-pe-activity]','Vélo');select(F('organisation'),'successifs');fill(F('series'),'2');fill(F('repetitions'),'3');fill(T('effort')+' input[data-pap-time-part="min"]','3');fill(T('recuperation')+' input[data-pap-time-part="min"]','2');fill(T('reposSeries')+' input[data-pap-time-part="min"]','5')
        select(F('intensiteRecup'),'faible');fill(F('precisionRecup'),'Marche lente')
        check(L(F('modaliteRecup')).count()==0 and L(F('precisionRecup')).input_value()=='Marche lente','type libre + intensité, pas de modalité active/passive')
        check(L(F('tours')).is_hidden() and L(T('reposTours')).is_hidden(),'tours inapplicables masqués')
        check(calc()['total']==1860 and calc()['arbitrageRequis'] and calc()['hebdo'] is None,'31 min calculées vs 20 saisies, arbitrage requis')
        check(L('#papEnduranceRetainSession').is_disabled() and projection()['activites'][0]['mode']=='pas' and len(projection()['activites'])==1,'pas de retenue ni projection FITT contradictoire')
        click('#papEnduranceRetain');check('Arbitrer' in L('#papEnduranceFeedback').inner_text(),'retenue globale bloquée aussi')
        if w==1360:
            for doc in ['long','paragraph','medical','patient','ordonnance','apa']:
                E('mode=>displayGeneratedDocument(mode,prepareDocumentData())',doc);page.wait_for_timeout(80)
                h=L('#outputContainer').inner_text();text=E('renderedOutput.text');check(all('6000' in x and '31 min/séance' not in x and '20 min/séance' not in x and 'Vélo' not in x for x in [h,text]),'sortie avant arbitrage : '+doc)
        click('[data-pe-action="arbitrerDuree"]');check(calc()['hebdo']==3720 and not calc()['arbitrageRequis'] and projection()['activites'][0]['duree']['secondes']==1860,'arbitrage explicite : 31 min effectives, 62 min/sem')
        check(L('#pe-session-duree').input_value()=='20','durée saisie conservée')
        click('#papEnduranceRetainSession');check(L('#papEnduranceRetainSession').evaluate('e=>e.classList.contains("pv-retained")'),'retenue individuelle effective')
        if w==1360:
            for doc in ['long','paragraph','medical','patient','ordonnance','apa']:
                E('mode=>displayGeneratedDocument(mode,prepareDocumentData())',doc);page.wait_for_timeout(80)
                h=L('#outputContainer').inner_text();text=E('renderedOutput.text');check(all('31 min/séance' in x and '6000' in x and '20 min/séance' not in x for x in [h,text]),'sortie durée arbitrée : '+doc)
        if w>=814:
            rows=E("""()=>new Set([...document.querySelectorAll('#papEnduranceDetailBody .pe-dose-flow>.pv-field')].filter(e=>e.getClientRects().length).map(e=>Math.round(e.getBoundingClientRect().bottom))).size""");check(rows<=2,'successif : deux lignes de champs')
        if w==814:L('#papEnduranceV1').screenshot(path='/tmp/pap_2e_repeat_successif_814.png')
        select(F('organisation'),'circuit');fill(F('tours'),'2');fill(F('series'),'1');fill(T('reposTours')+' input[data-pap-time-part="min"]','5')
        check(calc()['total']==1860 and calc()['arbitrageRequis'] and not L('#papEnduranceRetainSession').evaluate('e=>e.classList.contains("pv-retained")'),'changement organisation réouvre arbitrage et retenue')
        check(len(dialogs)==0,'aucune confirmation organisation / format / retrait activité')
        fill('#pe-session-duree','31');check(not calc()['arbitrageRequis'] and calc()['hebdo']==3720,'durées concordantes sans choix supplémentaire')
        if w==814:L('#papEnduranceV1').screenshot(path='/tmp/pap_2e_repeat_circuit_814.png')
        # Nombre réel de lignes de champs (le terminal peut occuper une ligne propre).
        rows=E("""()=>[...new Set([...document.querySelectorAll('#papEnduranceDetailBody .pe-dose-flow>.pv-field')].filter(e=>e.getClientRects().length).map(e=>Math.round(e.getBoundingClientRect().top)))].length""");print('LIGNES CIRCUIT',w,rows,flush=True)
        before=E('JSON.stringify(prescriptionModel.endurance.seances[0].blocs)');click(mode('continu'));check(L(S+'[data-pe-activity]').count()==2 and projection()['activites'][0]['type']=='Marche ou Vélo','modalités du continu restaurées')
        click(mode('fractionne'));check(L(S+'.pe-session-first [data-pe-activity]').input_value()==L(B+'[data-pe-activity]').input_value()=='Vélo' and E('JSON.stringify(prescriptionModel.endurance.seances[0].blocs)')==before,'activité, récupérations et bloc fractionné restaurés')
        check(no_overflow(),'aucun débordement horizontal');check(E('JSON.stringify(prescriptionModel.renforcement)')==renfo,'Renforcement intact')
        click('#resetConsultationBtnTop');click('#confirmResetBtn');page.wait_for_timeout(100)
        check(E('JSON.stringify(prescriptionModel.endurance)===JSON.stringify(papEnduranceCreerEtatCanonique())') and E('[prescriptionState.dirty,consultationState.reportDirty]')==[False,False],'reset global sans état résiduel');check(not errors,'aucune exception JS');page.close()
    browser.close();print(n,'contrôles 2d OK')
