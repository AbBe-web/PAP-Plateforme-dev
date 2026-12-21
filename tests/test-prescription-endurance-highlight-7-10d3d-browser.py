"""7.10d-3d : contrôle ciblé des couleurs réelles dans les parcours Endurance D et P, dérivé du premier scénario 3g (suite historique conservée)."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import re,os
root=Path(os.environ.get('PAP_COMPACT_ROOT',str(Path(__file__).resolve().parents[1])))
p=root/'medecin/generateur-crc/index.html';html=p.read_text()
def replace(m):
    src=m.group(1)
    if src.startswith('https://'):return ''
    return '<script>'+(p.parent/src).read_text()+'</script>'
html=re.sub(r'<script src="([^"]+)"></script>',replace,html)
html=re.sub(r'<link[^>]*href="../../css/style-global.css"[^>]*>',lambda m:'<style>'+(root/'css/style-global.css').read_text()+'</style>',html)
n=0
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox'])
    for w in [int(x) for x in os.environ.get('PAP_WIDTHS','814,1360,650,390,320').split(',')]:
        page=browser.new_page(viewport={'width':w,'height':1000},has_touch=w<500,is_mobile=w<500);errors=[];dialogs=[]
        page.on('pageerror',lambda e:errors.append(e.stack));page.on('dialog',lambda d:(dialogs.append(d.message),d.accept()));page.route('**/*',lambda r:r.abort());page.set_content(html,wait_until='domcontentloaded',timeout=20000);page.wait_for_timeout(200);page.set_default_timeout(4000)
        L=page.locator;E=page.evaluate
        def check(cond,label):
            global n
            assert cond,f'{w}: {label}; JS {errors}';n+=1;print('OK',w,label,flush=True)
        def click(s):L(s).click()
        def fill(s,v):
            el=L(s);el.scroll_into_view_if_needed()
            if el.evaluate('e=>e.readOnly'):
                el.click();L('#papRenfoSuggestionPortal [data-pap-manual]').click()
            el.fill(str(v));el.blur()
        def select(s,v):
            el=L(s);el.scroll_into_view_if_needed();el.focus();opts=el.locator('option').evaluate_all('(xs)=>xs.map(x=>x.value)');el.press('Home');
            for i in range(opts.index(v)):el.press('ArrowDown')
            el.press('Tab')
        def target(k,v,bid=None,begin=None):
            click((f'[data-pe-progression-bloc="{bid}"] ' if bid else '')+f'[data-pe-progression="{k}"]');slot='#papEnduranceProgressif .pv-editor-active';fill(slot+' .pv-progression-target-row input',v)
            if begin:L(slot+' [data-pap-progression-debut]').select_option(str(begin))
            click(slot+' button[aria-label="Enregistrer la cible"]')
        def horizon(n):fill('#papEnduranceProgressionHorizon',n);click('#papEnduranceProgressionSetHorizon')
        def initial():return E('(()=>{const{progression,...s}=prescriptionModel.endurance;return JSON.stringify(s)})()')
        def projection():return E('JSON.stringify(papEnduranceProjeterPrescription(prescriptionModel.endurance))')
        def week(n):return E('(n)=>papEnduranceCalendrierSemaine(prescriptionModel.endurance,n)',n)
        def retained():return E('papEnduranceCalendrierRetenu(prescriptionModel.endurance)')
        def retouch(k,n,v,pair=None):
            loc=f'#papEnduranceCalendarBody [data-calendar-edit="{k}"][data-calendar-week="{n}"]';click(loc);edit='#papEnduranceCalendarEdit'
            if pair is not None:
                check(L(edit+' .pv-dose-time input').count()==2,'éditeur min/s séparé');fill(edit+' [data-pap-time-part="min"]',pair[0]);fill(edit+' [data-pap-time-part="sec"]',pair[1])
            else:fill(edit+' input',v)
            L(edit).get_by_role('button',name='OK',exact=True).click()
        renfo=E('JSON.stringify(prescriptionModel.renforcement)')
        def setup():
            click('#papEnduranceDetailToggle');fill('#pe-session-frequence',2);fill('#pe-session-duree',20);click('[data-pe-action="modeEffort"][data-pe-value="fractionne"]')
            bid=L('[data-pe-block-card]').first.get_attribute('data-pe-block-card');prefix=f'[data-pe-block-card="{bid}"]'
            select(prefix+' [data-pe-field="organisation"]','successifs');fill(prefix+' [data-pe-field="series"]',1);fill(prefix+' [data-pe-field="repetitions"]',3);fill(prefix+' [data-pe-pair="effort"] [data-pap-time-part="sec"]',30);fill(prefix+' [data-pe-pair="recuperation"] [data-pap-time-part="sec"]',30)
            check(E('papEnduranceCalculSeance(prescriptionModel.endurance.seances[0]).arbitrageRequis'),'conflit de durée réel')
            click('#papEnduranceProgressionToggle');horizon(3);target('frequence',3);return bid
        def noCalendar():return E('!papEnduranceCalendrierLire(prescriptionModel.endurance)')
        def returned():
            check(L('#papEnduranceProgressif').is_visible(),'retour Progressif après dernière correction')
            check(E("document.activeElement.id==='papEnduranceValidateSimple'"),'focus bouton Retenir le plan et calculer')
        def jump():
            before=initial();L('#papEnduranceProgressionBody').get_by_role('button',name='Arbitrer en Détaillée',exact=True).click();check(L('#papEnduranceDetail').is_visible(),'raccourci ouvre Détaillée');check(L('[data-pe-action="arbitrerDuree"]').is_visible(),'arbitrage visible');check(initial()==before,'navigation sans mutation');check(E("document.activeElement.dataset.peAction==='arbitrerDuree'"),'focus sur arbitrage')
        bid=setup();target('echauffement',10);target('rac',10)
        top=L('#papEnduranceProgressionArbitrages');check(top.is_visible(),'arbitrage visible avant tableau');jump()
        check(L('#pe-session-duree[data-pe-progression-missing]').count()==1,'durée initiale orange en arbitrage')
        check(L('#pe-session-echauffement[data-pe-progression-missing]').count()==1 and L('#pe-session-rac[data-pe-progression-missing]').count()==1,'départs orange simultanés')
        check(L('[data-pe-action="arbitrerDuree"][data-pe-progression-missing]').count()==1,'actions arbitrage orange')
        check(L('#papEnduranceDetail [data-pe-progression-missing]').evaluate_all('els=>els.filter(e=>e.getClientRects().length).every(e=>{const s=getComputedStyle(e.matches(".pv-dose-time>label>input")?e.parentElement:e);return s.backgroundColor==="rgb(255, 237, 207)"&&s.borderColor==="rgb(184, 91, 8)"&&s.boxShadow.includes("inset")})'),'couleur orange renforcee des champs et arbitrages visibles')
        if w==814:L('#papEnduranceDetail').screenshot(path='/tmp/eq3dlogs/endurance_orange.png')
        fill('#pe-session-echauffement',5);fill('#pe-session-rac',5);check(L('#pe-session-duree[data-pe-progression-missing]').count()==1,'durée reste orange après autres corrections');click('[data-pe-action="arbitrerDuree"]');returned();check(noCalendar(),'aucun calcul automatique');click('#papEnduranceValidateSimple');check(L('#papEnduranceCalendarBody table').is_visible(),'calcul possible')
        # Nouveau scénario ciblé : champs réellement signalés en D, sans imposer de format.
        click('#papEnduranceReset');click('#papEnduranceDetailToggle');fill('#pe-session-duree',20);click('[data-pe-action="modeEffort"][data-pe-value="fractionne"]')
        bid=L('[data-pe-block-card]').first.get_attribute('data-pe-block-card');prefix=f'[data-pe-block-card="{bid}"]'
        select(prefix+' [data-pe-field="organisation"]','successifs');fill(prefix+' [data-pe-field="series"]',1);fill(prefix+' [data-pe-field="repetitions"]',3)
        before=initial();click('#papEnduranceRetainSession');check(initial()==before,'retenue insuffisante sans mutation')
        marks=L('#papEnduranceDetailBody [data-pap-correction-manquante]:visible')
        check(marks.count()>0,'repères D présents')
        check(marks.evaluate_all('els=>els.every(e=>{const s=getComputedStyle(e.matches(".pv-dose-time>label>input")?e.parentElement:e);return s.backgroundColor==="rgb(255, 237, 207)"&&s.borderColor==="rgb(184, 91, 8)"&&s.boxShadow.includes("inset")})'),'repères D : couleur et bordure du vrai champ')
        check(E('JSON.stringify(prescriptionModel.renforcement)')==renfo and not errors,'Renforcement intact et aucune exception JS');page.close()
    browser.close();print(f'{n}/{n} contrôles ciblés Endurance 7.10d-3d OK')
