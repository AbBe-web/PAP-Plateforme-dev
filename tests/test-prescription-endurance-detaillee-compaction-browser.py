"""Détaillée : compacité et gardes, DOM complet local (pas de serveur/PWA)."""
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
        S='#papEnduranceDetailBody '; B=S+'[data-pe-block-card] '; C=S+'[data-pe-distribution] '
        F=lambda key:B+'[data-pe-field="'+key+'"]'
        T=lambda key:B+'[data-pe-pair="'+key+'"]'
        snap=lambda:E('JSON.stringify(prescriptionModel.endurance)')
        calc=lambda:E('papEnduranceCalculSeance(prescriptionModel.endurance.seances[0])')
        click('#papEnduranceDetailToggle');fill('#pe-session-frequence','2');fill('#pe-session-duree','20')
        d=S+'[data-pe-action="jour"][data-pe-value="dim"]'; checkbox=C+'input[data-pe-field="repartition"]'
        check(L('#pe-session-foisJour').is_hidden(),'fois/jour masqué sans répartition')
        if w>=740:check(abs(mid(d)-mid(checkbox))<2,'case Répartir centrée sur Dim (inactive)')
        before=len(dialogs);click(checkbox);check(L('#pe-session-foisJour').is_visible(),'fois/jour visible immédiatement')
        check(len(dialogs)==before and L(checkbox).is_checked() and L(S+'[data-pe-wrap="frequence"]>label').inner_text()=='Jour(s)/semaine','choix explicite sans confirmation')
        fill('#pe-session-foisJour','3');check(calc()['hebdo']==2400,'2 jours de 20 min réparties en 3 fois')
        if w>=740:
            check(abs(mid(d)-mid(checkbox))<2 and abs(mid(d)-mid('#pe-session-foisJour'))<2,'Dim, case et fois/jour alignés')
            check(box(d)['width']>=30,'largeur jours lisible')
        check(no_overflow(),'pas de débordement répartition')
        print('MESURE',w,'séance répartie',round(box(S+'.pe-session-card')['height'],1),flush=True)
        if w==814 and not measure_only:L(S+'.pe-session-card').screenshot(path='/tmp/end-compaction-repartition-814.png')
        click(checkbox);check(L('#pe-session-foisJour').is_hidden() and E('prescriptionModel.endurance.seances[0].foisJour')=='3','désactivation sans effacement')
        check(calc()['hebdo']==2400,'retour séance/semaine, pas de multiplication résiduelle')
        click(S+'[data-pe-action="modeEffort"][data-pe-value="fractionne"]');select(F('format'),'continu')
        if w>=740:check(same_top(F('format'),F('intensiteBloc'),T('continu')),'bloc continu sur une ligne')
        print('MESURE',w,'bloc continu',round(box(S+'.pe-block')['height'],1),flush=True)
        select(F('format'),'fractionne');select(F('organisation'),'circuit');fill(F('tours'),'2');fill(F('series'),'4');fill(F('repetitions'),'10');fill(T('effort')+' input[data-pap-time-part="min"]','1');fill(T('recuperation')+' input[data-pap-time-part="min"]','1');fill(T('reposSeries')+' input[data-pap-time-part="min"]','2');fill(T('reposTours')+' input[data-pap-time-part="min"]','3');select(F('intensiteRecup'),'faible');fill(F('precisionRecup'),'Marche lente')
        check(calc()['total']==(80+72+12+3)*60 and calc()['complete'],'calcul complet circuit préservé')
        # Nouveau contrat : ordre sémantique, repli adaptatif, plus de trois lignes imposées.
        keys=E("""()=>[...document.querySelectorAll('#papEnduranceDetailBody .pe-dose-flow>.pv-field')].filter(e=>e.getClientRects().length).map(e=>e.dataset.peWrap)""")
        check(keys==['format','activiteFractionnee','organisation','tours','series','repetitions','effort','intensiteBloc','recuperation','intensiteRecup','precisionRecup','reposSeries','reposTours'],'ordre des champs validé')
        if w==1360:
            rows=E("""()=>new Set([...document.querySelectorAll('#papEnduranceDetailBody .pe-dose-flow>.pv-field')].filter(e=>e.getClientRects().length).map(e=>Math.round(e.getBoundingClientRect().top))).size""")
            check(rows<=2,'circuit sur deux lignes à largeur suffisante')
        check(L(B+'[data-pe-wrap="reposSeries"] > label').inner_text()=='Repos entre séries' and L(B+'[data-pe-wrap="reposTours"] > label').inner_text()=='Repos entre tours' and 'inter-séries' not in L(S+'.pe-block').inner_text() and 'inter-tours' not in L(S+'.pe-block').inner_text(),'terminologie entre, durée et modalité distinguées')
        check(L(F('modaliteSeries')).count()==0 and L(F('modaliteTours')).count()==0,'menus active/passive supprimés')
        print('MESURE',w,'bloc fractionné',round(box(S+'.pe-block')['height'],1),flush=True)
        if w==814 and not measure_only:L(S+'.pe-content-card').screenshot(path='/tmp/end-compaction-fractionne-814.png')
        check(L(F('precisionRecup')).input_value()=='Marche lente' and L(F('intensiteRecup')).input_value()=='faible','type et intensité indépendants')
        click(F('terminale'));check(calc()['total']==175*60,'récupération terminale explicite (8 min supplémentaires)');click(F('terminale'))
        fill(F('series'),'1');check(L(T('reposSeries')).is_hidden(),'repos séries inapplicable masqué')
        fill(F('series'),'4');check(L(T('reposSeries')+' input[data-pap-time-part="min"]').input_value()=='2','repos séries restauré')
        before=snap();click(S+'[data-pe-action="toggleContent"].pv-heading-toggle');check(snap()==before and L('#papEnduranceBlockList').is_hidden(),'repli sans mutation');click(S+'[data-pe-action="toggleContent"].pv-heading-toggle')
        click(S+'[data-pe-action="ajouterBloc"]');last=L(S+'[data-pe-block-card]').last
        check(not calc()['complete'] and calc()['hebdo'] is None,'pas de durée globale présentée utilisable pour deuxième bloc')
        if w>=740:
            t=S+'.pe-transition';check(abs(mid(t+' .pv-field>label')-mid(t+' .pv-dose-time'))<2,'transition libellé et min/s sur même ligne')
        print('MESURE',w,'transition',round(box(S+'.pe-transition')['height'],1),flush=True)
        check(no_overflow(),'pas de débordement après deux blocs')
        check(not errors,'aucune exception JS');page.close()
    browser.close();print(n,'contrôles compaction OK')
