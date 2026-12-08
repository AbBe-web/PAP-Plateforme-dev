"""7.10b-2f : retour Synthétique sans disparition des champs, DOM complet local."""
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
        ids=['#papEnduranceActivity1','#papEnduranceFrequency','#papEnduranceDuration','#papEnduranceIntensity','#papEnduranceAdd']
        def visible():return all(L(x).is_visible() for x in ids)
        def labels():return [L('label[for="'+i[1:]+'"]').inner_text() for i in ids[:4]]
        check(visible(),'Synthétique vierge complet');original=labels()
        fill('#papEnduranceActivity1','Marche');fill('#papEnduranceFrequency','2');fill('#papEnduranceDuration','20');select('#papEnduranceIntensity','moderee');fill('#papEnduranceSteps','6000')
        before=snap();click('#papEnduranceDetailToggle');click('#papEnduranceNormal');check(visible() and snap()==before and labels()==original,'aller-retour simple sans mutation ni changement des champs')
        check(not L('#papEnduranceFrequency').is_disabled(),'continu simple éditable')
        click('#papEnduranceDetailToggle');click(S+'[data-pe-field="repartition"]');choose('#pe-session-foisJour','2');click('#papEnduranceRetainSession');click('#papEnduranceRetain');before=snap();p0=projection()
        click('#papEnduranceNormal');check(visible() and snap()==before and projection()==p0,'retour réparti : champs visibles et aucune mutation')
        check([L(x).input_value() for x in ids[:4]]==['Marche','2','20','moderee'],'reprise quatre valeurs')
        check(labels()[1:3]==['Jour(s)/semaine','Durée (min/jour)'],'unités sans ambiguïté')
        check(L('#papEnduranceFrequency').is_disabled() and L('#papEnduranceSteps').is_enabled(),'protection détaillée, pas modifiables')
        check('40 min/sem.' in L('#papEnduranceWeekly').inner_text() and '2 fois/jour' in L('#papEnduranceCompactNotice').inner_text(),'volume et répartition visibles')
        check('20 min/jour' in L('#papEnduranceSummaryText').inner_text(),'synthèse conservée')
        if w==814:page.keyboard.press('Escape');L('#papEnduranceV1').screenshot(path='/mnt/data/Guide_PAP_2f_retour_synthetique_814.png')
        click('#papEnduranceDetailToggle');check(snap()==before and L('#pe-session-foisJour').input_value()=='2','réouverture détaillée intacte')
        click(mode('fractionne'));check(L(F('organisation')).input_value()=='','organisation non imposée')
        select(F('organisation'),'successifs');check(all(L(F(k)).is_visible() for k in ['intensiteRecup','precisionRecup','series','repetitions','intensiteBloc']) and L(T('recuperation')).is_visible() and L(T('reposSeries')).is_visible(),'fractionné vierge 2e préservé')
        fill(F('series'),'1');fill(F('repetitions'),'2');fill(T('effort')+' input[data-pap-time-part="min"]','3');fill(T('recuperation')+' input[data-pap-time-part="min"]','2');fill(B+'[data-pe-field="activiteFractionnee"]','Vélo')
        before=snap();p0=projection();click('#papEnduranceNormal');check(visible() and snap()==before and projection()==p0 and L('#papEnduranceActivity1').input_value()=='Vélo','fractionné : champs visibles et activité active')
        check(L('#papEnduranceDuration').input_value()=='20' and labels()[2]=='Durée saisie (min)' and L('#papEnduranceFrequency').is_disabled(),'écart non arbitré sans fausse durée effective')
        click('#papEnduranceDetailToggle');click('[data-pe-action="arbitrerDuree"]');before=snap();p0=projection();click('#papEnduranceNormal');check(snap()==before and projection()==p0 and L('#papEnduranceDuration').input_value()=='8' and '16 min/sem.' in L('#papEnduranceWeekly').inner_text(),'durée arbitrée visible sans écraser saisie 20')
        click('#papEnduranceDetailToggle');check(L('#pe-session-duree').input_value()=='20','saisie initiale intacte')
        click('#papEnduranceRetainSession');click('#papEnduranceDetailTabs [data-pe-action="createMenu"]');click('#papEnduranceDetailTabs [data-pe-action="ajouterSeance"]');before=snap();p0=projection();click('#papEnduranceNormal');check(visible() and snap()==before and projection()==p0 and 'Séance 1' in L('#papEnduranceCompactNotice').inner_text(),'multi-séances : première identifiée et protégée')
        click('#papEnduranceReset');check(visible() and labels()==original and L('#papEnduranceFrequency').input_value()=='' and not L('#papEnduranceFrequency').is_disabled(),'reset restaure la vue vierge')
        check(no_overflow(),'aucun débordement horizontal');check(E('JSON.stringify(prescriptionModel.renforcement)')==renfo,'Renforcement intact');check(not errors,'aucune exception JS');check(len(dialogs)==1,'seule confirmation reset');page.close()
    browser.close();print(n,'contrôles 2f OK')
