"""7.10b-3d : compacité calendrier, intensités centrées et séances indépendantes."""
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
    for w in [int(x) for x in os.environ.get('PAP_WIDTHS','814,1360,740,390,320').split(',')]:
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
        click('#papEnduranceDetailToggle');fill('#pe-session-nom','Marche');fill('#pe-session-frequence',2);fill('#pe-session-duree',20);fill('#papEnduranceSteps',7000);select('#pe-session-intensite','moderee');click('#papEnduranceRetainSession')
        click('#papEnduranceProgressionToggle');horizon(4);target('duree',32)
        click('[data-pe-progression="intensite"]');slot='#papEnduranceProgressif .pv-editor-active';sel=L(slot+' .pv-progression-target-row select')
        check(sel.evaluate("e=>getComputedStyle(e).textAlign==='center' && getComputedStyle(e).textAlignLast==='center' && getComputedStyle(e.options[1]).textAlign==='center'"),'intensité centrée dans éditeur cible')
        L(slot).get_by_role('button',name='Fermer',exact=True).click();before=initial();click('#papEnduranceValidateSimple');page.wait_for_timeout(100)
        head=L('#papEnduranceCalendarBody .pe-calendar-week-head').first
        check('Marche' in head.inner_text() and '40 min/sem.' in head.inner_text(),'nom et bilan dans bandeau S1')
        check(head.locator('[data-pe-calendar-parameter="objectifPas"]').inner_text().replace('\n',' ').strip()=='Objectif pas/jour 7000','pas conservés et lisibles')
        check(head.locator('[data-pe-calendar-parameter="objectifPas"] small').evaluate("e=>getComputedStyle(e).whiteSpace==='nowrap'"),'libellé pas sans coupure')
        check(head.locator('[data-pe-calendar-parameter="objectifPas"] span').evaluate("e=>getComputedStyle(e).whiteSpace==='nowrap' && e.scrollWidth<=e.clientWidth+1"),'7000 non coupé en S1')
        if w>=740:
            check(head.evaluate("e=>{let a=e.querySelector('.pe-calendar-identity strong').getBoundingClientRect(),b=e.querySelector('[data-pe-calendar-parameter=objectifPas]').getBoundingClientRect();return a.top<b.bottom&&b.top<a.bottom}"),'bandeau et pas sur même ligne')
        check(initial()==before and week(4)['hebdo']==3840,'durée initiale protégée et calcul exact')
        click('#papEnduranceCalendarBody [data-calendar-edit="intensite"][data-calendar-week="2"]');check(L('#papEnduranceCalendarEdit select').evaluate("e=>getComputedStyle(e).textAlign==='center'"),'intensité centrée dans retouche');L('#papEnduranceCalendarEdit').get_by_role('button',name='Fermer la retouche',exact=True).click()
        if w==814:L('#papEnduranceAdvancedCalendar').screenshot(path='/tmp/3d_single.png')
        # Deux séances : ajout réel, puis calcul de la seule cible de la première.
        click('#papEnduranceDetailToggle');click('[data-pe-action="createMenu"]');click('[data-pe-action="ajouterSeance"]');check(E('prescriptionModel.endurance.seances.length')==2,'ajout réel du deuxième type')
        fill('#pe-session-nom','Vélo');fill('#pe-session-frequence',3);fill('#pe-session-duree',10);click('#papEnduranceRetainSession');click('#papEnduranceProgressionToggle');before=initial();click('#papEnduranceValidateSimple');click('#papEnduranceCalendarGenerate');page.wait_for_timeout(100)
        check(week(4)['seances'][0]['calcul']['total']==1920 and week(4)['seances'][1]['calcul']['total']==600,'seule première séance progresse');check(week(4)['hebdo']==5640,'total exact deux séances')
        check(L('#papEnduranceCalendarBody .pe-calendar-session-name').count()==0,'multi séances : titres distincts hors bandeau')
        check(initial()==before,'S1 des deux séances inchangée')
        target('duree',20);click('#papEnduranceValidateSimple');page.wait_for_timeout(100);check(week(4)['seances'][1]['calcul']['total']==1200,'deux cibles indépendantes')
        L('#papEnduranceCalendarChoices label').filter(has_text='Faire progresser Vélo').locator('input').uncheck();click('#papEnduranceCalendarGenerate');page.wait_for_timeout(100)
        check(week(4)['seances'][1]['calcul']['total']==600 and week(4)['hebdo']==5640,'exclusion de progression conserve dose et volume')
        check(E("(()=>{let e=prescriptionModel.endurance;return papEnduranceProgressionCible(e,{seanceId:e.seances[1].id,parametre:'duree'}).cible})()") ==20,'cible de séance exclue conservée')
        if w==814:L('#papEnduranceAdvancedCalendar').screenshot(path='/tmp/3d_multi.png')
        click('#papEnduranceReset');click('#papEnduranceDetailToggle');click('[data-pe-action="modeEffort"][data-pe-value="fractionne"]');fill('#pe-session-nom','Course');fill('#pe-session-frequence',2);fill('#papEnduranceSteps',7000);bid=L('[data-pe-block-card]').first.get_attribute('data-pe-block-card');prefix=f'[data-pe-block-card="{bid}"]'
        select(prefix+' [data-pe-field="organisation"]','circuit');fill(prefix+' [data-pe-field="tours"]',2);fill(prefix+' [data-pe-field="series"]',2);fill(prefix+' [data-pe-field="repetitions"]',3)
        for k,v in [('effort',30),('recuperation',30),('reposSeries',60),('reposTours',60)]:
            fill(prefix+f' [data-pe-pair="{k}"] [data-pap-time-part="min"]',v//60);fill(prefix+f' [data-pe-pair="{k}"] [data-pap-time-part="sec"]',v%60)
        click('#papEnduranceProgressionToggle');horizon(3);target('repetitions',5,bid);click('#papEnduranceValidateSimple');page.wait_for_timeout(100)
        fields=L('#papEnduranceCalendarBody tr[data-calendar-week="1"]')
        for k,txt in [('tours','Tours'),('repetitions','Répét.'),('intensiteBloc','Intensité effort'),('intensiteRecup','Intensité récup.')]:check(fields.locator(f'[data-pe-calendar-parameter="{k}"] small').inner_text().rstrip(' :')==txt,'titre compact '+k)
        check(all(fields.locator(f'[data-pe-calendar-parameter="{k}"]').count()==1 for k in ['tours','series','repetitions','effort','intensiteBloc','recuperation','intensiteRecup','reposSeries','reposTours']),'neuf champs du circuit conservés')
        if w==814:L('#papEnduranceAdvancedCalendar').screenshot(path='/tmp/3d_circuit.png')
        check(E("(()=>{let h=document.getElementById('papEnduranceV1');return h.scrollWidth<=h.clientWidth+1})()"),'pas de débordement')
        check(E('JSON.stringify(prescriptionModel.renforcement)')==renfo,'Renforcement intact');check(not errors,'aucune exception JS');page.close()
    browser.close();print(f'{n}/{n} contrôles 3d OK')
