"""3jB : OK horizon et organisation par défaut, DOM complet local."""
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
    for w in [int(x) for x in os.environ.get('PAP_WIDTHS','814,390').split(',')]:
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
        def check_horizon(component):
            click(f'#pap{component}ProgressionToggle')
            h=f'#pap{component}ProgressionHorizon';b=f'#pap{component}ProgressionSetHorizon'
            fill(h,6)
            check(L(b).is_visible() and L(b).get_attribute('data-pap-ok-pret')=='true',component+' OK prêt')
            check(L(b).evaluate("e=>getComputedStyle(e).backgroundColor")=='rgb(197, 121, 32)',component+' OK orange')
            click(b)
            check(L(b).is_hidden() or L(b).get_attribute('data-pap-ok-pret')!='true',component+' OK validé')
            fill(h,8);check(L(b).is_visible() and L(b).evaluate("e=>getComputedStyle(e).backgroundColor")=='rgb(197, 121, 32)',component+' OK réactivé')
            click(b)
        click('#papEnduranceDetailToggle');fill('#pe-session-frequence',2)
        click('[data-pe-action="modeEffort"][data-pe-value="fractionne"]')
        p='[data-pe-block-card]';org=p+' [data-pe-field="organisation"]'
        check(L(org).input_value()=='','Endurance non précisée affichée')
        check(E("!prescriptionModel.endurance.seances[0].blocs[0].organisation"),'aucune mutation implicite')
        fill(p+' [data-pe-field="series"]',2);fill(p+' [data-pe-field="repetitions"]',2)
        for k in ['effort','recuperation','reposSeries']:
            fill(p+f' [data-pe-pair="{k}"] [data-pap-time-part="min"]',1)
        c=E('papEnduranceCalculSeance(prescriptionModel.endurance.seances[0])')
        check(c['complete'] and c['total']==420,'successif 7 min sans choix organisation')
        click('#papEnduranceRetainSession');check('retenue' in L('#papEnduranceRetainSession').inner_text(),'Endurance retenue')
        check_horizon('Endurance')
        check('Successif' in L('#papEnduranceProgressionBody').inner_text(),'Endurance mode effectif Progressif')
        E("""(()=>{const r=prescriptionModel.renforcement,s=r.seances[0],v=x=>({source:'seance',valeur:String(x)});papRenfoModifierSeance(r,s.id,{frequence:v(2),duree:v(20),organisation:{},exercices:[{id:'RM-01',dosage:{mode:'dyn',series:'2',reps:'8',repDuration:'3',rest:'30',restReps:'0'}}]});})()""")
        click('#papRenfoDetailToggle');click('#papRenfoSessionTabs [data-pap-session-id]')
        check(L('#papRenfoDoseFormat').input_value()=='','Renforcement non précisé affiché')
        check(E('!prescriptionModel.renforcement.seances[0].organisation.format'),'Renforcement sans mutation implicite')
        c=E('papRenfoCalculDuree(prescriptionModel.renforcement,prescriptionModel.renforcement.seances[0].id)')
        check(not c['complete'] and 'Organisation de la séance' in c['missing'],'Renforcement incomplet sans organisation explicite')
        L('#papRenfoDoseFormat').select_option('classique')
        fill('#papRenfoDoseCycles',1)
        c=E('papRenfoCalculDuree(prescriptionModel.renforcement,prescriptionModel.renforcement.seances[0].id)')
        check(c['complete'] and not c['estimated'] and c['total']==78,'Renforcement successif explicite : 78 s')
        click('[data-renfo-arbitrage="accepter"]')
        click('#papRenfoRetainSession')
        check('retenue' in L('#papRenfoRetainSession').inner_text(),'Renforcement retenue')
        check_horizon('Renfo')
        check(not errors,'aucune exception JS');page.close()
    browser.close();print(f'{n}/{n} contrôles 3jB OK')
