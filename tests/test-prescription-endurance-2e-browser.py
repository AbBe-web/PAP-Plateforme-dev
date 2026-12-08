"""7.10b-2e : répartition quotidienne et contrôles fractionnés vierges, DOM complet local."""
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
            el=L(s);el.scroll_into_view_if_needed();opts=el.locator('option').evaluate_all('(xs)=>xs.map(x=>x.value)')
            for _ in opts:
                current=el.input_value()
                if current==v:break
                el.focus()
                if v==opts[0]:el.press('Home')
                elif v==opts[-1]:el.press('End')
                else:el.press('ArrowDown' if opts.index(current)<opts.index(v) else 'ArrowUp')
            assert el.input_value()==v,(s,v,el.input_value())
            el.press('Tab')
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
        fill('#papEnduranceActivity1','Marche');fill('#papEnduranceFrequency','2');fill('#papEnduranceDuration','20');select('#papEnduranceIntensity','moderee');fill('#papEnduranceSteps','7000')
        click('#papEnduranceDetailToggle');click(S+'[data-pe-field="repartition"]');choose('#pe-session-foisJour','2')
        check(calc()['hebdo']==2400 and calc()['total']==1200,'2 jours x 20 min quotidiennes = 40 min/sem')
        check(L(S+'[data-pe-wrap="duree"]>label').inner_text()=='Durée (min/jour)','durée quotidienne explicitement libellée')
        click('#papEnduranceRetainSession');click('#papEnduranceRetain');click('#papEnduranceShowSummary')
        # The global retain may open summary: ensure it is visible without toggling it twice.
        if L('#papEnduranceSummary').is_hidden():click('#papEnduranceShowSummary')
        text=L('#papEnduranceSummaryText').inner_text()
        check(all(x in text for x in ['2 jours/semaine, 2 fois/jour','20 min/jour','40 min/sem.']) and '80 min' not in text,'synthèse quotidienne cohérente')
        if w==814:L('#papEnduranceV1').screenshot(path='/mnt/data/Guide_PAP_2e_continu_814.png')
        if w==1360:
            for doc in ['long','paragraph','medical','patient','ordonnance','apa']:
                E('mode=>displayGeneratedDocument(mode,prepareDocumentData())',doc);page.wait_for_timeout(80)
                h=L('#outputContainer').inner_text();text=E('renderedOutput.text');check(all('20 min/jour' in x and '2 jours/semaine, 2 fois/jour' in x and '20 min/séance' not in x for x in [h,text]),'sortie quotidienne '+doc)
        choose('#pe-session-foisJour','3');check(calc()['hebdo']==2400 and projection()['activites'][0]['duree']['secondes']==400,'autre nombre de périodes, même volume')
        click(mode('fractionne'));check(L(F('organisation')).input_value()=='successifs' and not calc()['complete'],'successif par défaut, compteurs encore manquants')
        visible_keys=lambda:E("""()=>[...document.querySelectorAll('#papEnduranceDetailBody .pe-dose-flow>.pv-field')].filter(e=>e.getClientRects().length).map(e=>e.dataset.peWrap)""")
        common=['format','activiteFractionnee','organisation','series','repetitions','effort','intensiteBloc','recuperation','intensiteRecup','precisionRecup','reposSeries']
        check(visible_keys()==common and L(F('terminale')).is_visible(),'tous les champs communs visibles à vide, ordre correct')
        check(L(F('series')).input_value()=='' and L(F('repetitions')).input_value()=='','compteurs non imposés')
        select(F('organisation'),'successifs');check(visible_keys()==common,'successif vierge, champs complets sans tours')
        if w==814:
            page.keyboard.press('Escape'); E('document.activeElement?.blur()'); L('#papEnduranceV1').screenshot(path='/mnt/data/Guide_PAP_2e_successif_vierge_814.png')
        select(F('organisation'),'circuit');expected=common[:3]+['tours']+common[3:]+['reposTours'];check(visible_keys()==expected,'circuit vierge, champs complets avec tours et repos')
        if w==814:
            page.keyboard.press('Escape'); E('document.activeElement?.blur()'); L('#papEnduranceV1').screenshot(path='/mnt/data/Guide_PAP_2e_circuit_vierge_814.png')
        fill(T('recuperation')+' input[data-pap-time-part="min"]','1');select(F('intensiteRecup'),'faible');fill(F('precisionRecup'),'Marche lente');fill(T('reposSeries')+' input[data-pap-time-part="min"]','2');fill(T('reposTours')+' input[data-pap-time-part="min"]','3')
        b=E('prescriptionModel.endurance.seances[0].blocs[0]');check(b['recuperation']['min']=='1' and b['reposSeries']['min']=='2' and b['reposTours']['min']=='3' and b['intensiteRecup']=='faible' and b['precisionRecup']=='Marche lente','récupérations enregistrées AVANT compteurs')
        fill(F('tours'),'1');fill(F('series'),'1');fill(F('repetitions'),'1');fill(T('effort')+' input[data-pap-time-part="min"]','2');check(calc()['total']==120,'temps inapplicables conservés mais exclus du calcul')
        check(L(T('reposSeries')).is_hidden() and L(T('reposTours')).is_hidden() and L(T('recuperation')).is_hidden(),'masquage uniquement quand compteurs explicitement à 1')
        fill(F('repetitions'),'3');fill(F('series'),'2');fill(F('tours'),'2');check(L(T('reposSeries')+' input[data-pap-time-part="min"]').input_value()=='2' and L(T('reposTours')+' input[data-pap-time-part="min"]').input_value()=='3' and L(F('precisionRecup')).input_value()=='Marche lente','valeurs réapparaissent sans perte')
        select(F('organisation'),'');check(not calc()['complete'] and 'Organisation' in ' '.join(calc()['missing']),'effacer organisation avec données de circuit : ambiguïté préservée')
        check(no_overflow(),'aucun débordement horizontal');check(E('JSON.stringify(prescriptionModel.renforcement)')==renfo,'Renforcement intact');check(not errors,'aucune exception JS');check(not dialogs,'aucun popup ajouté');page.close()
    browser.close();print(n,'contrôles 2e OK')
