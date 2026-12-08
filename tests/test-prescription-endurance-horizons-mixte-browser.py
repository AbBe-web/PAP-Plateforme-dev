"""7.10b-3h : ajout libre, retenue globale, horizon, parcours des séances et calendrier."""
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
        def sid(i):return E(f'prescriptionModel.endurance.seances[{i}].id')
        def selected(i):return L(f'[data-pe-progress-session="{sid(i)}"]').get_attribute('aria-pressed')=='true'
        click('#papEnduranceDetailToggle');fill('#pe-session-frequence',2)
        click('[data-pe-action="modeEffort"][data-pe-value="fractionne"]');bid=L('[data-pe-block-card]').first.get_attribute('data-pe-block-card');prefix=f'[data-pe-block-card="{bid}"]'
        select(prefix+' [data-pe-field="organisation"]','successifs');fill(prefix+' [data-pe-field="series"]',2);fill(prefix+' [data-pe-field="repetitions"]',2)
        for k,v in [('effort',60),('recuperation',60),('reposSeries',120)]:
            fill(prefix+f' [data-pe-pair="{k}"] [data-pap-time-part="min"]',v//60);fill(prefix+f' [data-pe-pair="{k}"] [data-pap-time-part="sec"]',v%60)
        click('[data-pe-action="createMenu"]');click('[data-pe-action="ajouterSeance"]');fill('#pe-session-frequence',5);fill('#pe-session-duree',10)
        click('#papEnduranceRetain');check(E('prescriptionModel.endurance.seances.every(papEnduranceEstRetenue)'),'initiales retenues')
        before=initial();click('#papEnduranceProgressionToggle')
        click(f'[data-pe-progress-session="{sid(0)}"]');horizon(6);target('series',4,bid);target('repetitions',4,bid)
        click(f'[data-pe-progress-session="{sid(1)}"]');horizon(8);target('duree',24);click('#papEnduranceValidateSimple');click('#papEnduranceValidateSimple')
        check(week(1)['seances'][0]['calcul']['total']==480,'S1 fractionné 8 min');check(week(6)['seances'][0]['calcul']['total']==2040,'S6 fractionné 34 min');check(week(8)['seances'][0]['calcul']['total']==2040,'S8 fractionné maintien');check(week(8)['hebdo']==2*2040+5*24*60,'total S8');check(initial()==before,'S1 intacte')
        row=L(f'#papEnduranceCalendarBody tr[data-calendar-week="2"][data-calendar-session="{sid(0)}"] .pe-calendar-compact-session');check(row.count()==1,'rendu compact successif');check(row.locator('[data-calendar-edit="series"]').count()==1 and row.locator('[data-calendar-edit="repetitions"]').count()==1,'deux éditeurs uniques')
        g=row.evaluate('e=>[...e.children].map(c=>({y:c.getBoundingClientRect().y,h:c.getBoundingClientRect().height,w:c.getBoundingClientRect().width}))');print('GEOM',w,g,flush=True)
        if w>=650:check(max(x['y'] for x in g)-min(x['y']+x['h'] for x in g)<=1,'même ligne titre champs bilan')
        if w==814:L('#papEnduranceAdvancedCalendar').screenshot(path='/tmp/3l_mix_814.png')
        toggle=L('#papEnduranceAdvancedCalendar').get_by_label('Afficher les paramètres constants (et les personnaliser si autorisés)');check(not toggle.is_checked(),'constantes masquées par défaut');toggle.check();check(L(f'#papEnduranceCalendarBody tr[data-calendar-week="2"][data-calendar-session="{sid(0)}"] [data-calendar-edit="effort"]').count()==1,'constantes accessibles');toggle.uncheck();check(row.count()==1,'retour compact');check(E('document.documentElement.scrollWidth<=window.innerWidth+2'),'pas de débordement page');check(E('JSON.stringify(prescriptionModel.renforcement)')==renfo,'Renforcement intact');check(not errors,'aucune exception JS');page.close()
    browser.close();print(f'{n}/{n} contrôles mixte continu/fractionné OK')
