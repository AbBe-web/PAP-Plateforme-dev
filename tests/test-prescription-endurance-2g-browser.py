"""7.10b-2g : activité bloc 1, replis et nouveau bloc sans type, DOM complet local."""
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
        click('#papEnduranceDetailToggle');check(L(S+'.pe-session-first [data-pe-activity]').input_value()=='Marche','continu intact')
        click(mode('fractionne'));top=S+'.pe-session-first [data-pe-field="activiteFractionnee"]';local=B+'[data-pe-field="activiteFractionnee"]'
        check(L(top).input_value()==L(local).input_value()=='Marche','premier bloc : activité visible et reprise du haut')
        check(L(F('organisation')).input_value()=='' and L(F('precisionRecup')).is_visible() and L(F('intensiteRecup')).is_visible() and L(T('recuperation')).is_visible(),'organisation vierge et champs de récupération accessibles')
        fill(local,'Vélo');check(L(top).input_value()=='Vélo' and E('prescriptionModel.endurance.seances[0].blocs[0].activiteFractionnee')=='Vélo','édition du bloc synchronisée vers haut')
        choose(top,'Marche');check(L(local).input_value()=='Marche','menu partagé : haut synchronisé vers bloc')
        fill(top,'Course à pied');check(L(local).input_value()=='Course à pied','saisie libre en haut synchronisée vers bloc')
        select(F('organisation'),'successifs');fill(F('series'),'1');fill(F('repetitions'),'2');fill(T('effort')+' input[data-pap-time-part="min"]','5');fill(T('recuperation')+' input[data-pap-time-part="min"]','0');check(calc()['total']==600,'dose premier bloc inchangée')
        check(L(S+'[data-pe-action="toggleBloc"]').count()==0 and L(S+'#papEnduranceHideContentBottom').count()==1 and L(S+'[data-pe-action="toggleContent"].pv-disclosure-mark').count()==1,'deux commandes de repli global, aucun repli individuel')
        if w==814:
            page.keyboard.press('Escape');E('document.activeElement?.blur()');L('#papEnduranceV1').screenshot(path='/mnt/data/Guide_PAP_2g_bloc1_814.png')
        click(S+'[data-pe-action="ajouterBloc"]');b2=L(S+'[data-pe-block-card]').last;bid=b2.get_attribute('data-pe-block-card');prefix=S+'[data-pe-block-card="'+bid+'"] '
        check(L(prefix+'[data-pe-field="format"]').input_value()=='' and L(prefix+'[data-pe-field="format"] option:checked').inner_text()=='À préciser','nouveau bloc : aucun type présélectionné')
        check(L(prefix+'[data-pe-field="activiteFractionnee"]').input_value()=='' and L(prefix+'[data-pe-pair="continu"]').count()==0 and L(prefix+'[data-pe-pair="effort"]').count()==0,'bloc vierge sans dosage implicite')
        check(not calc()['complete'] and calc()['hebdo'] is None and 'Type de bloc' in ' '.join(calc()['missing']),'type à préciser, durée incomplète')
        fill(prefix+'[data-pe-activity]','Vélo');check(L(top).input_value()=='Course à pied','activité bloc 2 indépendante')
        if w==814:
            page.keyboard.press('Escape');E('document.activeElement?.blur()');L('#papEnduranceV1').screenshot(path='/mnt/data/Guide_PAP_2g_bloc2_vierge_814.png')
        select(prefix+'[data-pe-field="format"]','continu');fill(prefix+'[data-pe-pair="continu"] input[data-pap-time-part="min"]','10');fill(S+'[data-pe-transition] input[data-pap-time-part="min"]','0');check(calc()['complete'] and calc()['hebdo']==2400,'calcul après choix explicite : 40 min/sem.')
        check(projection()['activites'][0]['type']=='Course à pied ; Vélo','deux modalités projetées une seule fois')
        click('#papEnduranceRetainSession');before=snap();click(S+'[data-pe-action="toggleContent"].pv-disclosure-mark');check(L('#papEnduranceBlockList').is_hidden() and snap()==before,'repli global sans mutation')
        click(S+'[data-pe-action="toggleContent"].pv-disclosure-mark');check(L('#papEnduranceBlockList').is_visible() and snap()==before,'réouverture globale sans mutation')
        click('#papEnduranceNormal');check(snap()==before and L('#papEnduranceActivity1').input_value()=='Course à pied' and L('#papEnduranceFrequency').is_visible() and L('#papEnduranceDuration').input_value()=='20','Synthétique 2f intact au retour')
        click('#papEnduranceDetailToggle');check(snap()==before and L(prefix+'[data-pe-field="format"]').input_value()=='continu','retour détaillée conserve type choisi et retenue')
        select(prefix+'[data-pe-field="format"]','fractionne');check(L(prefix+'[data-pe-field="organisation"]').input_value()=='' and L(prefix+'[data-pe-field="activiteFractionnee"]').input_value()=='Vélo','second bloc fractionné : activité conservée, organisation non choisie')
        check(L(prefix+'[data-pe-field="precisionRecup"]').is_visible(),'second bloc : récupérations visibles avant compteurs')
        click(mode('continu'));check(L(S+'.pe-content-card').count()==0 and calc()['hebdo']==2400 and projection()['activites'][0]['type']=='Marche','mode continu indépendant, données fractionnées suspendues')
        check(no_overflow(),'aucun débordement horizontal');check(E('JSON.stringify(prescriptionModel.renforcement)')==renfo,'Renforcement intact');check(not errors,'aucune exception JS');check(not dialogs,'aucun popup ajouté');page.close()
    browser.close();print(n,'contrôles 2g OK')
