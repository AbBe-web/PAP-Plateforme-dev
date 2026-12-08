"""7.10b-3g : surlignage du conflit, constantes dans titre, maintien explicite."""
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
        if w==814:L('#papEnduranceDetail').screenshot(path='/tmp/3g_orange.png')
        fill('#pe-session-echauffement',5);fill('#pe-session-rac',5);check(L('#pe-session-duree[data-pe-progression-missing]').count()==1,'durée reste orange après autres corrections');click('[data-pe-action="arbitrerDuree"]');returned();check(noCalendar(),'aucun calcul automatique');click('#papEnduranceValidateSimple');check(L('#papEnduranceCalendarBody table').is_visible(),'calcul possible')
        # Le scénario exact de l'écran utilisateur : circuit, activité non renseignée, constantes et plusieurs évolutifs.
        click('#papEnduranceReset');click('#papEnduranceDetailToggle');fill('#pe-session-frequence',2);fill('#pe-session-duree',15);fill('#pe-session-echauffement',5);fill('#pe-session-rac',5);click('[data-pe-action="modeEffort"][data-pe-value="fractionne"]');bid=L('[data-pe-block-card]').first.get_attribute('data-pe-block-card');prefix=f'[data-pe-block-card="{bid}"]'
        select(prefix+' [data-pe-field="organisation"]','circuit');fill(prefix+' [data-pe-field="tours"]',2);fill(prefix+' [data-pe-field="series"]',2);fill(prefix+' [data-pe-field="repetitions"]',4)
        for k,v in [('effort',30),('recuperation',30),('reposSeries',60),('reposTours',120)]:
            fill(prefix+f' [data-pe-pair="{k}"] [data-pap-time-part="min"]',v//60);fill(prefix+f' [data-pe-pair="{k}"] [data-pap-time-part="sec"]',v%60)
        click('[data-pe-action="arbitrerDuree"]');click('#papEnduranceRetainSession');click('#papEnduranceProgressionToggle');horizon(6);target('frequence',4);target('tours',3,bid);target('series',3,bid);target('repetitions',6,bid);click('#papEnduranceValidateSimple')
        cal=L('#papEnduranceCalendarBody');head=cal.locator('tr.pv-calendar-week-row').nth(1);identity=head.locator('.pe-calendar-identity');check('Activité à préciser' not in cal.inner_text(),'aucun faux titre activité');check(all(identity.locator(f'[data-pe-calendar-parameter="{k}"]').count()==1 for k in ['effort','recuperation','reposSeries','reposTours','intensite','echauffement','rac']),'constantes rattachées au titre S2')
        check(all(cal.locator(f'tr[data-calendar-week="2"] [data-pe-calendar-parameter="{k}"]').count()==1 for k in ['frequence','tours','series','repetitions','effort','recuperation','reposSeries','reposTours','intensite','echauffement','rac']),'aucun paramètre dupliqué ou perdu')
        if w>=814:check(identity.evaluate("e=>{let a=e.querySelector('strong').getBoundingClientRect(),b=e.querySelector('[data-pe-calendar-parameter=effort]').getBoundingClientRect();return Math.abs(a.y-b.y)<8}"),'effort sur même ligne que titre')
        if w>=650:check(cal.locator('tr[data-calendar-week="2"] .pv-unified-session-fields').evaluate("e=>{let a=[...e.children].map(x=>x.getBoundingClientRect().top);return a.length===4&&Math.max(...a)-Math.min(...a)<3}"),'quatre évolutifs sur une seule ligne')
        check(E("(()=>{let h=document.getElementById('papEnduranceV1');return h.scrollWidth<=h.clientWidth+1})()"),'pas de débordement calendrier')
        check(identity.locator('[data-calendar-edit="effort"]').count()==1,'retouche constante conservée');check(week(1)['hebdo']==3360,'départ 28 min x 2 préservé')
        if w in [814,650]:L('#papEnduranceAdvancedCalendar').screenshot(path=f'/tmp/3g_circuit_{w}.png')
        # Séance 2 sans cible : maintien explicite sans retenue d'étapes ni suppression des cibles de la séance 1.
        click('#papEnduranceDetailToggle');click('[data-pe-action="createMenu"]');click('[data-pe-action="ajouterSeance"]');fill('#pe-session-nom','Vélo');fill('#pe-session-frequence',4);fill('#pe-session-duree',10);click('#papEnduranceRetainSession');click('#papEnduranceProgressionToggle');button=L('#papEnduranceValidateSimple');check(button.inner_text()=='Retenir l’absence de progression','libellé séance constante');check(button.is_enabled(),'maintien accessible');before=initial();click('#papEnduranceValidateSimple');check(button.inner_text()=='✓ Séance maintenue','maintien confirmé explicitement');check(initial()==before and not retained(),'S1 et retenues étapes préservées');check(E('papEnduranceProgressionMaintien(prescriptionModel.endurance,prescriptionModel.endurance.seances[1].id)'),'maintien propre à séance 2');check(E('papEnduranceProgressionEvolue(prescriptionModel.endurance,prescriptionModel.endurance.seances[0].id)'),'séance 1 conserve ses cibles')
        if w==814:L('#papEnduranceProgressionBody').screenshot(path='/tmp/3g_maintien.png')
        click('#papEnduranceCalendarGenerate');second=E('prescriptionModel.endurance.seances[1].id');row=cal.locator(f'tr[data-calendar-week="2"][data-calendar-session="{second}"]');check(row.locator('button[data-pe-calendar-edit]').count()==0,'séance maintenue sans cases éditables');check(week(6)['seances'][1]['calcul']['hebdo']==2400,'volume initial maintenu')
        if w==814:L('#papEnduranceAdvancedCalendar').screenshot(path='/tmp/3g_multi.png')
        target('duree',15);check(button.inner_text()=='Retenir le plan et calculer' and button.is_enabled(),'cible nouvelle réactive progression');click('#papEnduranceValidateSimple');check(week(6)['seances'][1]['calcul']['hebdo']==3600,'nouvelle cible appliquée après calcul volontaire');check(initial()==before,'aucune mutation S1')
        check(E('JSON.stringify(prescriptionModel.renforcement)')==renfo,'Renforcement intact');check(not errors,'aucune exception JS');page.close()
    browser.close();print(f'{n}/{n} contrôles 3g OK')
