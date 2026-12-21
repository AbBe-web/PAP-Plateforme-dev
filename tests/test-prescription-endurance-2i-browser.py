"""7.10b-2i : repli global bas et alignements, DOM complet local."""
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
        fill('#papEnduranceActivity1','Marche');fill('#papEnduranceFrequency','2');fill('#papEnduranceDuration','20')
        click('#papEnduranceDetailToggle');click(mode('fractionne'))
        top=S+'[data-pe-action="toggleContent"].pv-disclosure-mark'; title=S+'.pe-content-card .pv-heading-toggle'; add=S+'[data-pe-action="ajouterBloc"]'; bottom='#papEnduranceHideContentBottom'
        check(L(bottom).is_visible() and L(S+'[data-pe-action="toggleBloc"]').count()==0,'bouton bas global sans repli individuel')
        if w>=740:check(max(mid(x) for x in [top,title,add])-min(mid(x) for x in [top,title,add])<1.5,'alignement bandeau haut')
        check(no_overflow(),'pas de débordement')
        before=snap();before_projection=projection();click(bottom)
        check(L('#papEnduranceBlockList').is_hidden() and L(bottom).is_hidden() and L(top).get_attribute('aria-expanded')=='false','repli bas synchronisé')
        check(snap()==before and projection()==before_projection,'repli sans mutation ni projection')
        check(L(top).evaluate('e=>document.activeElement===e'),'focus sur bouton haut')
        click(top);check(L('#papEnduranceBlockList').is_visible() and L(bottom).is_visible() and snap()==before,'réouverture par haut')
        click(add);cards=L(S+'[data-pe-block-card]');check(cards.count()==2,'ajout bloc conservé')
        for card in cards.all():
            a=card.locator('h4').bounding_box();b=card.locator('[data-pe-action="retirerBloc"]').bounding_box();check(abs(a['y']+a['height']/2-b['y']-b['height']/2)<1.5,'alignement titre Retirer')
        check(L(S+'[data-pe-action="toggleBloc"]').count()==0 and L(bottom).count()==1,'un seul repli bas pour deux blocs')
        a=box(S+'.pe-content-card');b=box(bottom);check(0<=a['x']+a['width']-b['x']-b['width']<=12,'bouton bas à droite')
        if w==814:page.keyboard.press('Escape');L(S+'.pe-content-card').screenshot(path='/mnt/data/Guide_PAP_2i_repli_814.png')
        before=snap();click(top);check(L(bottom).is_hidden(),'repli haut masque aussi commande basse');click(title);check(L(bottom).is_visible() and snap()==before,'réouverture titre sans perte')
        click(bottom);click('#papEnduranceRetainSession');check(L(bottom).is_visible() and L('#papEnduranceBlockList').is_visible(),'repères manquants rouvrent contenu et commande basse')
        check(E('JSON.stringify(prescriptionModel.renforcement)')==renfo,'Renforcement intact');check(not errors,'aucune exception JS');check(not dialogs,'aucun popup ajouté');page.close()
    browser.close();print(n,'contrôles 2i OK')
