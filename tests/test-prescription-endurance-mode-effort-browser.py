"""Modes d’effort, répartition, non-régression et ergonomie réelle : DOM complet local."""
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
        mode=lambda key:S+'[data-pe-action="modeEffort"][data-pe-value="'+key+'"]'
        d=S+'[data-pe-action="jour"][data-pe-value="dim"]'; checkbox=C+'input[data-pe-field="repartition"]'
        projection=lambda:E('papEnduranceProjeterPrescription(prescriptionModel.endurance)')
        renfo=E('JSON.stringify(prescriptionModel.renforcement)')
        click('#papEnduranceDetailToggle');check(L(mode('continu')).get_attribute('aria-pressed')=='false' and L(mode('fractionne')).get_attribute('aria-pressed')=='false','aucun choix imposé à vide')
        check(L(S+'.pe-content-card').count()==0,'contenu absent à vide')
        click('#papEnduranceNormal');fill('#papEnduranceActivity1','Marche');fill('#papEnduranceFrequency','2');fill('#papEnduranceDuration','20');fill('#papEnduranceSteps','6000');before=snap();click('#papEnduranceDetailToggle')
        check(snap()==before and L(mode('continu')).get_attribute('aria-pressed')=='true','continu présélectionné depuis Synthétique sans mutation')
        check(L(S+'.pe-content-card').count()==0,'continu : aucun cadre de blocs')
        check(L(S+'[data-pe-wrap="objectif"]>label').inner_text()=='Objectif' and L(S+'[data-pe-wrap="duree"]>label').inner_text()=='Durée (min)','libellés exacts')
        if w>=740:check(abs(mid(mode('continu'))-mid(d))<2 and abs(mid(d)-mid(checkbox))<2,'effort, répartition et jours sur une ligne')
        nDialogs=len(dialogs);click(checkbox);fill('#pe-session-foisJour','3');check(len(dialogs)==nDialogs,'aucune confirmation en cochant')
        check(calc()['hebdo']==2400 and projection()['activites'][0]['frequence']['valeur']=='6','2 jours de 20 min réparties en 3 fois')
        if w>=740:check(abs(mid(mode('continu'))-mid(d))<2 and abs(mid(d)-mid('#pe-session-foisJour'))<2 and abs(mid(d)-mid(checkbox))<2,'même ligne y compris fois/jour')
        if w==814:L('#papEnduranceV1').screenshot(path='/tmp/end-mode-continu-814.png')
        click(mode('fractionne'));check(len(dialogs)==nDialogs,'choix fractionné sans popup')
        check(L(S+'.pe-content-card').is_visible() and L(F('format')).input_value()=='fractionne','contenu ouvert avec bloc fractionné')
        check(L(C.strip()).is_hidden() and calc()['distribution']==False and E('prescriptionModel.endurance.seances[0].foisJour')=='3','répartition suspendue, valeur conservée')
        select(F('organisation'),'successifs');fill(F('series'),'1');fill(F('repetitions'),'3');fill(T('effort')+' input[data-pap-time-part="min"]','2');fill(T('recuperation')+' input[data-pap-time-part="min"]','1');select(F('intensiteBloc'),'elevee')
        check(calc()['total']==480 and calc()['hebdo'] is None and calc()['arbitrageRequis'],'fractionné : 8 min, sans multiplicateur, durée à arbitrer')
        click(S+'[data-pe-action="ajouterBloc"]');last=L(S+'[data-pe-block-card]').last;bid=last.get_attribute('data-pe-block-card');prefix=S+'[data-pe-block-card="'+bid+'"] '
        select(prefix+'[data-pe-field="format"]','continu');fill(prefix+'[data-pe-activity]','Vélo');fill(prefix+'[data-pe-pair="continu"] input[data-pap-time-part="min"]','10');fill(S+'[data-pe-transition] input[data-pap-time-part="min"]','2')
        check(calc()['total']==1200 and calc()['complete'],'deux blocs et transition calculés')
        blockSnap=E('JSON.stringify(prescriptionModel.endurance.seances[0].blocs)');transSnap=E('JSON.stringify(prescriptionModel.endurance.seances[0].transitions)')
        click('#papEnduranceRetain');click(mode('continu'))
        check(len(dialogs)==nDialogs and L(S+'.pe-content-card').count()==0,'continu suspend sans popup')
        check(calc()['source']=='souhaitee' and calc()['hebdo']==2400 and calc()['parts']['effort']==0,'doses détaillées hors calcul, distribution restaurée')
        check(projection()['activites'][0]['type']=='Marche' and projection()['activites'][0]['intensite']=='','aucune activité ni intensité locale masquée projetée')
        check(E('JSON.stringify(prescriptionModel.endurance.seances[0].blocs)')==blockSnap and E('JSON.stringify(prescriptionModel.endurance.seances[0].transitions)')==transSnap,'blocs et transitions conservés octet JSON')
        check(not E('papEnduranceEstRetenue(prescriptionModel.endurance.seances[0])'),'retenue précédente non réutilisée')
        if w==1360:
            for doc in ['long','paragraph','medical','patient','ordonnance','apa']:
                E('mode=>displayGeneratedDocument(mode,prepareDocumentData())',doc);page.wait_for_timeout(100)
                content=L('#outputContainer').inner_text();text=E('renderedOutput.text');check(all('marche' in x.casefold() and '6000' in x and 'vélo' not in x.casefold() for x in [content,text]),'sortie sans bloc suspendu : '+doc)
        click(mode('fractionne'));check(L(S+'[data-pe-block-card]').count()==2 and calc()['total']==1200 and calc()['hebdo']==2400,'retour fractionné restauré sans duplication')
        check(E('JSON.stringify(prescriptionModel.endurance.seances[0].blocs)')==blockSnap and E('JSON.stringify(prescriptionModel.endurance.seances[0].transitions)')==transSnap,'identités et doses restaurées')
        fill('#pe-session-duree','25');check(L(mode('fractionne')).get_attribute('aria-pressed')=='true' and calc()['total']==1200,'édition de durée ne remplace pas choix explicite')
        if w==814:L('#papEnduranceV1').screenshot(path='/tmp/end-mode-fractionne-814.png')
        click(mode('continu'));before=len(dialogs);click(checkbox);check(len(dialogs)==before and calc()['hebdo']==3000 and E('prescriptionModel.endurance.seances[0].foisJour')=='3','désactivation sans popup ni perte des fois/jour')
        check(no_overflow(),'aucun débordement horizontal');check(E('JSON.stringify(prescriptionModel.renforcement)')==renfo,'Renforcement intact')
        click('#resetConsultationBtnTop');click('#confirmResetBtn');page.wait_for_timeout(100)
        check(E('JSON.stringify(prescriptionModel.endurance)===JSON.stringify(papEnduranceCreerEtatCanonique())') and E('[prescriptionState.dirty,consultationState.reportDirty]')==[False,False],'reset global sans état résiduel')
        check(not errors,'aucune exception JS');page.close()
    browser.close();print(n,'contrôles modes d’effort OK')
