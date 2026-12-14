"""7.10b-2h : repères de retenue et arrondi de présentation, DOM complet local."""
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
        marker='[data-pap-correction-manquante]'
        M=lambda sel:L(sel).evaluate("e=>e.hasAttribute('data-pap-correction-manquante')")
        N=lambda:L(S+marker).count()
        fill('#papEnduranceActivity1','Marche');fill('#papEnduranceDuration','20')
        click('#papEnduranceDetailToggle');click(mode('fractionne'))
        check(N()==0,'pas de surlignage avant clic')
        before=snap();click('#papEnduranceRetainSession');check(snap()==before,'échec retenue sans mutation')
        check(M('#pe-session-frequence') and M(F('organisation')) and M(F('series')) and M(F('repetitions')),'fréquence et compteurs nécessaires surlignés')
        check(L(T('effort')+' '+marker).count()==2,'paire effort surlignée')
        check(not M(F('intensiteBloc')) and not M('#pe-session-duree') and not M('#pe-session-echauffement'),'champs facultatifs non surlignés')
        check(L(F('series')).evaluate('e=>{const s=getComputedStyle(e);return s.backgroundColor==="rgb(255, 237, 207)"&&s.borderColor==="rgb(184, 91, 8)"&&s.boxShadow.includes("inset")}'),'orange renforcé : fond et bordure communs')
        fill('#pe-session-frequence','2');check(not M('#pe-session-frequence') and M(F('series')),'correction individuelle enlève son repère uniquement')
        select(F('organisation'),'circuit');check(M(F('tours')) and not M(F('organisation')),'choix circuit révèle manque tours')
        fill(F('tours'),'2');fill(F('series'),'2');fill(F('repetitions'),'2');check(all(L(T(k)+' '+marker).count()==2 for k in ['effort','recuperation','reposSeries','reposTours']),'toutes les paires temporelles applicables')
        if w==814:
            page.keyboard.press('Escape');L('#papEnduranceV1').screenshot(path='/mnt/data/Guide_PAP_2h_champs_manquants_814.png')
        select(F('organisation'),'successifs');fill(F('series'),'1');check(L(T('reposSeries')).is_hidden() and L(T('reposTours')).is_hidden() and L(T('reposSeries')+' '+marker).count()==0,'repos inapplicables non surlignés')
        fill(T('effort')+' input[data-pap-time-part="min"]','27');fill(T('effort')+' input[data-pap-time-part="sec"]','10');fill(T('recuperation')+' input[data-pap-time-part="min"]','0');check(N()==0 and calc()['total']==3260 and calc()['arbitrageRequis'],'zéro explicite, repères levés, durée exacte et arbitrage')
        click('[data-pe-action="arbitrerDuree"]');click('#papEnduranceRetainSession');before=snap();p0=projection();click('#papEnduranceNormal')
        check(L('#papEnduranceDuration').input_value()=='54' and snap()==before and projection()==p0,'arrondi 54 uniquement à l’affichage')
        check(calc()['total']==3260 and calc()['hebdo']==6520,'temps exact non arrondi dans calcul')
        if w==814:page.keyboard.press('Escape');L('#papEnduranceV1').screenshot(path='/mnt/data/Guide_PAP_2h_arrondi_814.png')
        click('#papEnduranceDetailToggle');check(L('#pe-session-duree').input_value()=='20' and N()==0,'durée saisie initiale et absence de repères conservées')
        click(S+'[data-pe-action="ajouterBloc"]');b2=L(S+'[data-pe-block-card]').last;bid=b2.get_attribute('data-pe-block-card');prefix=S+'[data-pe-block-card="'+bid+'"] '
        click(S+'[data-pe-action="toggleContent"].pv-disclosure-mark');check(L('#papEnduranceBlockList').is_hidden(),'repli volontaire')
        click('#papEnduranceRetainSession');check(L('#papEnduranceBlockList').is_visible() and M(prefix+'[data-pe-field="format"]'),'retenue réouvre le bloc en défaut')
        check(L(S+'[data-pe-transition] '+marker).count()==2,'transition manquante surlignée')
        select(prefix+'[data-pe-field="format"]','continu');check(L(prefix+'[data-pe-pair="continu"] '+marker).count()==2,'durée bloc continu nécessaire')
        click('#papEnduranceNormal');check(N()==0 or L('#papEnduranceDetail').is_hidden(),'repères hors Synthétique');click('#papEnduranceDetailToggle');check(N()==0,'navigation sans repères nouveaux')
        click(mode('continu'));click(S+'[data-pe-field="repartition"]');click('#papEnduranceRetainSession');check(M('#pe-session-foisJour') and not M('#pe-session-duree'),'fois/jour requis, durée déjà renseignée')
        choose('#pe-session-foisJour','2');check(N()==0 and calc()['hebdo']==2400,'répartition 40 min/semaine inchangée')
        click('#papEnduranceRetainSession');check(L('#papEnduranceRetainSession').get_attribute('aria-pressed')=='true','retenue réussie')
        check(E('JSON.stringify(prescriptionModel.renforcement)')==renfo,'Renforcement intact');check(not errors,'aucune exception JS');check(not dialogs,'aucun popup ajouté');page.close()
    browser.close();print(n,'contrôles 2h OK')
