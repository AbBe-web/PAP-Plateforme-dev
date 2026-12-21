"""7.10b-3e : raccourci arbitrage et retour après correction explicite."""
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
        setup();target('objectifPas',7000);jump();check(L('#papEnduranceSteps').get_attribute('data-pe-progression-missing') is not None,'départ manquant repéré');click('[data-pe-action="arbitrerDuree"]');check(L('#papEnduranceDetail').is_visible(),'arbitrage seul ne fait pas revenir si départ manquant');fill('#papEnduranceSteps',4000);returned();check(noCalendar(),'aucun calcul automatique');check(not E('papEnduranceProgressionObjectifs(prescriptionModel.endurance,prescriptionModel.endurance.seances[0].id).retenus'),'aucune retenue automatique');check(E('papEnduranceCalculSeance(prescriptionModel.endurance.seances[0]).arbitrageRequis')==False,'arbitrage maintenu après saisie pas indépendante')
        click('#papEnduranceReset');setup();target('echauffement',5);jump();fill('#pe-session-echauffement',1);check(L('#papEnduranceDetail').is_visible(),'départ complété mais arbitrage encore requis');click('[data-pe-action="arbitrerDuree"]');returned();check(noCalendar(),'calcul toujours volontaire')
        click('#papEnduranceReset');bid=setup();jump();click('[data-pe-action="corrigerDuree"]');prefix=f'[data-pe-block-card="{bid}"]';fill(prefix+' [data-pe-pair="effort"] [data-pap-time-part="sec"]','');check(L('#papEnduranceDetail').is_visible(),'dose effacée : correction non terminée');check(L(prefix+' [data-pe-pair="effort"] [data-pe-progression-missing]').count()==2,'dose devenue manquante surlignée');fill(prefix+' [data-pe-pair="effort"] [data-pap-time-part="sec"]',30);check(L('#papEnduranceDetail').is_visible(),'arbitrage de nouveau nécessaire');click('[data-pe-action="corrigerDuree"]');fill('#pe-session-duree',2.5);returned();check(noCalendar(),'correction de durée sans calcul automatique')
        click('#papEnduranceReset');setup();jump();click('[data-pe-action="retourContinu"]');returned();check(E("papEnduranceModeEffort(prescriptionModel.endurance.seances[0])==='continu'"),'choix explicite retour Continu');check(noCalendar(),'retour Continu ne calcule pas')
        click('#papEnduranceReset');setup();check(L('#papEnduranceValidateSimple').is_disabled(),'calcul bloqué avant arbitrage');check(noCalendar(),'aucun calendrier produit');jump();click('[data-pe-action="arbitrerDuree"]');returned();check(noCalendar(),'aucun recalcul automatique');check(not retained(),'étapes non retenues');check(E('JSON.stringify(prescriptionModel.renforcement)')==renfo,'Renforcement intact');check(not errors,'aucune exception JS');page.close()
    browser.close();print(f'{n}/{n} contrôles 3e OK')
