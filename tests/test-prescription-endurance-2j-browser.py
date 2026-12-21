"""7.10b-2j : convention des champs temporels Renforcement, DOM complet local."""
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
        synth=L('#papEnduranceDuration').get_attribute('placeholder')
        check(synth=='À préciser','Synthétique validé inchangé')
        click('#papEnduranceDetailToggle')
        for key in ['duree','echauffement','rac']:
            a=L('#pe-session-'+key)
            check(a.get_attribute('placeholder')=='—' and a.input_value()=='' and a.evaluate('e=>getComputedStyle(e).appearance')=='textfield','durée vierge '+key)
        check(L('#pe-session-frequence').get_attribute('placeholder')=='—','fréquence : convention numérique 2k')
        check(L('#pe-session-frequence').evaluate('e=>getComputedStyle(e).appearance')=='textfield','fréquence sans flèches')
        choose('#pe-session-frequence','2');check(L('#pe-session-frequence').input_value()=='2','menu fréquence conservé')
        click(S+'[data-pe-field="repartition"]');a=L('#pe-session-foisJour');check(a.get_attribute('placeholder')=='—' and a.input_value()=='' and a.evaluate('e=>getComputedStyle(e).appearance')=='textfield','fois/jour vierge')
        choose('#pe-session-foisJour','3');check(L('#pe-session-foisJour').input_value()=='3','menu fois/jour conservé')
        click(S+'[data-pe-field="repartition"]')
        click(mode('fractionne'));select(F('organisation'),'circuit')
        for key,ref in [('tours','#papRenfoDoseRounds'),('series','#papRenfoCircuitSeries'),('repetitions','#papRenfoCommonReps')]:
            a=L(F(key)); r=L(ref)
            check(a.input_value()=='' and a.get_attribute('placeholder')==r.get_attribute('placeholder')=='—' and a.evaluate('e=>getComputedStyle(e).appearance')==r.evaluate('e=>getComputedStyle(e).appearance')=='textfield','champ numérique vierge conforme Renfo '+key)
        if w==814: L(S+'.pe-content-card').screenshot(path='/mnt/data/Guide_PAP_2k_nombres_814.png')
        for key in ['tours','series','repetitions']:
            choose(F(key),'2');check(L(F(key)).input_value()=='2','menu numérique conservé '+key)
        check(calc()['frequence']==2,'fréquence canonique conservée')
        def pair_check(scope):
            el=L(scope);check(el.count()==1 and el.is_visible(),'paire visible '+scope)
            for part,unit in [('min','min'),('sec','s')]:
                inp=el.locator('[data-pap-time-part="'+part+'"]')
                check(inp.input_value()=='' and inp.get_attribute('placeholder')=='—' and inp.evaluate('e=>getComputedStyle(e).appearance')==L('#papStrengthV19 .pv-dose-time [data-pap-time-part="'+part+'"]').first.evaluate('e=>getComputedStyle(e).appearance')=='textfield','convention Renfo '+part+' '+scope)
                check(inp.locator('..').locator('span').inner_text()==unit and inp.bounding_box()['width']>0,'unité et espace de saisie '+part)
        for key in ['effort','recuperation','reposSeries','reposTours']:pair_check(T(key))
        before=snap();click('#papEnduranceHideContentBottom');click(S+'[data-pe-action="toggleContent"].pv-disclosure-mark');check(snap()==before,'repli sans mutation')
        choose(T('effort')+' [data-pap-time-part="min"]','2');choose(T('effort')+' [data-pap-time-part="sec"]','30');check(L(T('effort')+' [data-pap-time-part="min"]').input_value()=='2' and L(T('effort')+' [data-pap-time-part="sec"]').input_value()=='30','menus min/s conservés')
        choose(T('recuperation')+' [data-pap-time-part="min"]','0');check(L(T('recuperation')+' [data-pap-time-part="min"]').input_value()=='0','zéro explicite distinct du vide')
        click(S+'[data-pe-action="ajouterBloc"]');pair_check(S+'[data-pe-transition]')
        cards=L(S+'[data-pe-block-card]');bid=cards.last.get_attribute('data-pe-block-card');prefix=S+'[data-pe-block-card="'+bid+'"] '
        select(prefix+'[data-pe-field="format"]','continu');pair_check(prefix+'[data-pe-pair="continu"]')
        check(no_overflow(),'pas de débordement')
        if w==814:page.keyboard.press('Escape')
        before=snap();click('#papEnduranceNormal');check(snap()==before and L('#papEnduranceDuration').get_attribute('placeholder')==synth,'retour Synthétique inchangé')
        check(E('JSON.stringify(prescriptionModel.renforcement)')==renfo,'Renforcement intact');check(not errors,'aucune exception JS');check(not dialogs,'aucun popup ajouté');page.close()
    browser.close();print(n,'contrôles 2j/2k OK')
