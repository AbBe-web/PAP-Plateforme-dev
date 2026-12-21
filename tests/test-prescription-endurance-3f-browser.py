"""7.10b-3f : arbitrage avant calcul, ajout et constantes compactes."""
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
        bid=setup();target('objectifPas',7000)
        top=L('#papEnduranceProgressionArbitrages');check(top.is_visible() and top.get_by_role('button',name='Arbitrer en Détaillée').is_visible(),'raccourci visible AVANT calcul');check(L('#papEnduranceValidateSimple').is_disabled() and noCalendar(),'aucun tableau avec conflit')
        if w==814:L('#papEnduranceProgressionBody').screenshot(path='/tmp/3f_arbitrage.png')
        jump();fill('#papEnduranceSteps',4000);check(L('#papEnduranceDetail').is_visible(),'reste en correction tant que conflit actif');click('[data-pe-action="arbitrerDuree"]');returned();check(noCalendar(),'retour sans calcul implicite');click('#papEnduranceValidateSimple');check(L('#papEnduranceCalendarBody table').is_visible(),'calcul possible après arbitrage')
        # Retour Détaillée après calcul : ajout libre, retenue globale atomique.
        click('#papEnduranceDetailToggle');firstDose=E('JSON.stringify(prescriptionModel.endurance.seances[0])');click('[data-pe-action="createMenu"]');click('[data-pe-action="ajouterSeance"]');check(E('prescriptionModel.endurance.seances.length')==2,'ajout avant retenue possible');check(E('JSON.stringify(prescriptionModel.endurance.seances[0])')==firstDose,'S1 inchangée');fill('#pe-session-nom','Vélo');fill('#pe-session-frequence',5);fill('#pe-session-duree',15);click('#papEnduranceRetain');check(E('prescriptionModel.endurance.seances.every(papEnduranceEstRetenue)'),'retenue globale des deux séances');click('#papEnduranceProgressionToggle');click('#papEnduranceValidateSimple');
        if L('#papEnduranceValidateSimple').inner_text()=='Retenir le plan et calculer':click('#papEnduranceValidateSimple')
        else:click('#papEnduranceCalendarGenerate')
        check(week(3)['seances'][0]['calcul']['frequence']==3 and week(3)['seances'][1]['calcul']['frequence']==5,'progression indépendante conservée');check(week(3)['hebdo']==3*150+5*900,'bilan exact');head=L('#papEnduranceCalendarBody .pe-calendar-week-head').first;check('Toutes séances :' in head.inner_text(),'total global dans Sx');
        second=E('prescriptionModel.endurance.seances[1].id');first=E('prescriptionModel.endurance.seances[0].id');row=L(f'#papEnduranceCalendarBody tr[data-calendar-week="2"][data-calendar-session="{second}"]');check(row.locator('.pe-calendar-inline').count()==1 and row.locator('.pv-unified-session-fields').count()==0,'séance constante en texte, sans rangée de cases');check(row.locator('.pe-calendar-inline').inner_text().find('Vélo')>=0,'nom et données sur titre');check(row.locator('button.pe-calendar-text-edit').count()==0,'maintien explicite sans édition');
        block=L(f'#papEnduranceCalendarBody tr.pe-calendar-block[data-calendar-week="2"][data-calendar-session="{first}"]');check('Bloc 1' not in L(f'#papEnduranceCalendarBody tr[data-calendar-week="2"][data-calendar-session="{first}"]').first.inner_text(),'bloc unique sans titre redondant');check('Effort :' in L(f'#papEnduranceCalendarBody tr[data-calendar-week="2"][data-calendar-session="{first}"]').first.locator('.pe-calendar-inline').inner_text() and 'Récup. :' in L(f'#papEnduranceCalendarBody tr[data-calendar-week="2"][data-calendar-session="{first}"]').first.locator('.pe-calendar-inline').inner_text(),'constantes locales dans titre');check(L(f'#papEnduranceCalendarBody tr[data-calendar-week="2"][data-calendar-session="{first}"]').first.locator('.pe-calendar-text-edit').count()>0,'retouche constante toujours accessible');
        check('Intensité max.' in L(f'#papEnduranceCalendarBody tr[data-calendar-week="2"][data-calendar-session="{first}"]').first.inner_text(),'intensité max. en fractionné');
        if w==814:L('#papEnduranceAdvancedCalendar').screenshot(path='/tmp/3f_multi.png')
        # Le recalcul est également interdit si un ancien calendrier existe.
        click('#papEnduranceDetailToggle');click(f'[data-pe-action="tab"][data-pe-value="{first}"]');fill('#pe-session-duree',10);click('#papEnduranceProgressionToggle');check(top.is_visible() and L('#papEnduranceValidateSimple').is_disabled(),'conflit réouvert avant recalcul');check(L('#papEnduranceCalendarGenerate').is_disabled() and L('#papEnduranceCalendarBody table').count()==0,'ancien tableau masqué et recalcul bloqué');check(E('!!papEnduranceCalendrierLire(prescriptionModel.endurance)'),'ancien calendrier conservé');check(E("(()=>{let e=prescriptionModel.endurance,b=JSON.stringify(e);try{papEnduranceCalendrierCalculer(e,'conserver');return false}catch(x){return /arbitrer/.test(x.message)&&JSON.stringify(e)===b}})()"),'garde métier sans mutation');
        # Séance unique en conflit : ajouter une deuxième, arbitrage à la retenue globale.
        click('#papEnduranceReset');setup();click('#papEnduranceDetailToggle');click('[data-pe-action="createMenu"]');click('[data-pe-action="ajouterSeance"]');check(E('prescriptionModel.endurance.seances.length')==2,'ajout libre avec conflit');before=initial();click('#papEnduranceRetain');check(initial()==before,'retenue globale refusée sans mutation');check(E("document.activeElement.dataset.peAction==='arbitrerDuree'"),'focus arbitrage avant retenue globale');check('Arbitrer la durée' in L('#papEnduranceDetailFeedback').inner_text(),'raison visible');click('[data-pe-action="arbitrerDuree"]');click('#papEnduranceRetainSession');click('[data-pe-action="createMenu"]');L('[data-pe-action="copierSeance"]').first.click();check(E('prescriptionModel.endurance.seances.length')==3,'préremplissage possible');
        check(E('JSON.stringify(prescriptionModel.renforcement)')==renfo,'Renforcement intact');check(not errors,'aucune exception JS');page.close()
    browser.close();print(f'{n}/{n} contrôles 3f OK')
