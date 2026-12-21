"""3j : garde initiale Endurance et raccourci avant calendrier."""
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
            el=L(s);el.scroll_into_view_if_needed();opts=el.locator('option').evaluate_all('(xs)=>xs.map(x=>x.value)')
            for _ in opts:
                current=el.input_value()
                if current==v:break
                el.focus()
                if v==opts[0]:el.press('Home')
                elif v==opts[-1]:el.press('End')
                else:el.press('ArrowDown' if opts.index(current)<opts.index(v) else 'ArrowUp')
            assert el.input_value()==v,(s,v,el.input_value())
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
        click('#papEnduranceDetailToggle');fill('#pe-session-frequence',2);fill('#pe-session-duree',20);click('#papEnduranceRetainSession')
        click('[data-pe-action="createMenu"]');click('[data-pe-action="ajouterSeance"]');fill('#pe-session-frequence',5)
        click('[data-pe-action="modeEffort"][data-pe-value="fractionne"]');bid=L('[data-pe-block-card]').first.get_attribute('data-pe-block-card');prefix=f'[data-pe-block-card="{bid}"]'
        fill(prefix+' [data-pe-field="series"]',2);fill(prefix+' [data-pe-field="repetitions"]',4)
        check(L(prefix+' [data-pe-field="organisation"]').input_value()=='successifs','successif par défaut');select(prefix+' [data-pe-field="organisation"]','circuit');fill(prefix+' [data-pe-field="tours"]',2);select(prefix+' [data-pe-field="organisation"]','')
        for k,v in [('effort',120),('recuperation',120),('reposSeries',60)]:
            fill(prefix+f' [data-pe-pair="{k}"] [data-pap-time-part="min"]',v//60);fill(prefix+f' [data-pe-pair="{k}"] [data-pap-time-part="sec"]',v%60)
        click('#papEnduranceProgressionToggle');horizon(6);target('frequence',7);target('series',3,bid);target('repetitions',6,bid)
        check(L('#papEnduranceValidateSimple').is_disabled(),'calcul interdit avant données initiales')
        check('Séance 2 : données initiales à compléter' in L('#papEndurancePlanBlock').inner_text(),'motif avant calcul')
        check(E("(()=>{let e=prescriptionModel.endurance,b=JSON.stringify(e);try{papEnduranceCalendrierCalculer(e,'conserver');return false}catch(x){return /initiale/.test(x.message)&&JSON.stringify(e)===b}})()"),'garde métier atomique')
        check(E('!papEnduranceCalendrierLire(prescriptionModel.endurance)'),'aucun calendrier créé')
        if w==814:L('#papEnduranceProgressif').screenshot(path='/tmp/3j_endurance_blocage.png')
        click('#papEndurancePlanBlock button');check(L('#papEnduranceDetail').is_visible(),'raccourci détaillée')
        check(L(prefix+' [data-pe-field="organisation"]').get_attribute('data-pe-progression-missing') is not None,'organisation orange')
        select(prefix+' [data-pe-field="organisation"]','successifs');check(L('#papEnduranceDetail').is_visible(),'pas de retour avant retenue initiale')
        check(L('#papEnduranceRetainSession').get_attribute('data-pe-progression-missing') is not None,'retenue à effectuer orange')
        click('#papEnduranceRetainSession');check(L('#papEnduranceProgressif').is_visible(),'retour après dernière correction')
        check(E('!papEnduranceCalendrierLire(prescriptionModel.endurance)'),'aucun calcul automatique')
        click(f'[data-pe-progress-session="{sid(0)}"]');click('#papEnduranceValidateSimple');check(selected(1),'maintien première séance puis retour deuxième')
        click('#papEnduranceValidateSimple');check(L('#papEnduranceCalendarBody table').is_visible(),'calcul volontaire après correction')
        check(L('#papEnduranceCalendarBody').get_by_text('Vérifier la séance en Détaillée',exact=True).count()==0,'aucun bouton S1')
        check(L('#papEnduranceValidateSimple').inner_text()=='✓ Plan progressif retenu','vert après calcul')
        check(week(1)['seances'][1]['prescriptible'],'S1 effectivement prescriptible')
        check(not errors,'aucune exception JS');check(E('JSON.stringify(prescriptionModel.renforcement)')==renfo,'Renfo intact');page.close()
    browser.close();print(f'{n}/{n} contrôles 3j Endurance OK')
