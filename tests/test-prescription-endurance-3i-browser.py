"""7.10b-3i : état visuel du plan et suppression de l’ajout en Progressif."""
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
        click('#papEnduranceDetailToggle');fill('#pe-session-frequence',2);fill('#pe-session-duree',20)
        click('[data-pe-action="modeEffort"][data-pe-value="fractionne"]');bid=L('[data-pe-block-card]').first.get_attribute('data-pe-block-card');prefix=f'[data-pe-block-card="{bid}"]'
        select(prefix+' [data-pe-field="organisation"]','circuit');fill(prefix+' [data-pe-field="tours"]',2);fill(prefix+' [data-pe-field="series"]',2);fill(prefix+' [data-pe-field="repetitions"]',2)
        for k,v in [('effort',60),('recuperation',60),('reposSeries',120),('reposTours',120)]:
            fill(prefix+f' [data-pe-pair="{k}"] [data-pap-time-part="min"]',v//60);fill(prefix+f' [data-pe-pair="{k}"] [data-pap-time-part="sec"]',v%60)
        check(E('papEnduranceCalculSeance(prescriptionModel.endurance.seances[0]).arbitrageRequis'),'conflit initial')
        check(L('[data-pe-action="createMenu"]').inner_text()=='+ Ajouter une séance','libellé Détaillée')
        first=E('JSON.stringify(prescriptionModel.endurance.seances[0])');click('[data-pe-action="createMenu"]');click('[data-pe-action="ajouterSeance"]');check(E('prescriptionModel.endurance.seances.length')==2,'ajout avant arbitrage')
        check(E('JSON.stringify(prescriptionModel.endurance.seances[0])')==first,'dose précédente intégralement conservée');fill('#pe-session-frequence',4);fill('#pe-session-duree',10)
        before=initial();click('#papEnduranceRetain');check(initial()==before,'refus global atomique');check(L('[data-pe-action="arbitrerDuree"]').is_visible(),'accès arbitrage');click('[data-pe-action="arbitrerDuree"]');click('#papEnduranceRetain');check(E('prescriptionModel.endurance.seances.every(papEnduranceEstRetenue)'),'retenue globale explicite de toutes les séances')
        click('#papEnduranceProgressionToggle');check(L('#papEnduranceProgressionTabs .pv-session-action').count()==0,'ajout réservé à Détaillée');fill('#papEnduranceProgressionHorizon',6);target('frequence',3);target('tours',3,bid);target('series',3,bid);target('repetitions',4,bid)
        check(L('#papEnduranceValidateSimple').is_disabled(),'durée non validée bloque le calcul');check('Durée du plan non validée' in L('#papEndurancePlanBlock').inner_text(),'raison au bouton');click('#papEndurancePlanBlock button');check(L('#papEnduranceProgressionHorizon').evaluate('e=>e.classList.contains("pe-horizon-correction")'),'horizon orange');check(L('#papEnduranceHorizonActions').is_visible(),'OK accessible');click('#papEnduranceProgressionSetHorizon');check(E('document.activeElement.id')=='papEnduranceValidateSimple','retour au bouton');check(E('!papEnduranceCalendrierLire(prescriptionModel.endurance)'),'pas de calcul implicite')
        click(f'[data-pe-progress-session="{sid(1)}"]');check(selected(1),'sélection volontaire séance 2');check(L('#papEnduranceValidateSimple').inner_text()=='Retenir l’absence de progression','maintien proposé');click('#papEnduranceValidateSimple');check(selected(0),'retour automatique première séance non retenue');check(E('papEnduranceProgressionMaintien(prescriptionModel.endurance,prescriptionModel.endurance.seances[1].id)'),'maintien explicite conservé');check(L(f'[data-pe-progress-session="{sid(1)}"] .pe-tab-state').inner_text().strip()=='✓','onglet retenu identifiable');check(E('!papEnduranceCalendrierLire(prescriptionModel.endurance)'),'pas de calcul lors du maintien');click('#papEnduranceValidateSimple');check(L('#papEnduranceCalendarBody table').is_visible(),'calcul explicite');choices=L('#papEnduranceCalendarChoices');check(choices.locator('.pe-calendar-maintained').inner_text()=='✓ Séance 2 maintenue','maintien textuel');check(choices.locator('input').count()==1,'aucune case redondante');check('Faire progresser Séance 1' in choices.inner_text(),'inclusion explicite');check(week(6)['seances'][1]['calcul']['hebdo']==2400,'maintien du volume initial');row=L(f'#papEnduranceCalendarBody tr[data-calendar-week="2"][data-calendar-session="{sid(1)}"]');check(row.locator('strong').filter(has_text='Continu').count()==1,'titre Continu de même style que Circuit');check(row.locator('[data-pe-calendar-edit]').count()==0,'maintien sans édition')
        check(L('#papEnduranceValidateSimple').inner_text()=='✓ Plan progressif retenu','plan calculé et retenu visible en vert');check(L('#papEnduranceValidateSimple').evaluate('e=>e.classList.contains("pv-retained")'),'style vert réutilisé');check(L('#papEnduranceValidateSimple').is_disabled(),'pas de recalcul redondant par bouton retenu');check(not retained(),'étapes toujours non retenues');check('étapes à retenir séparément' in L('#papEnduranceValidateSimple').get_attribute('title'),'portée explicite')
        if w==814:L('#papEnduranceProgressif').screenshot(path='/tmp/3i_plan.png')
        target('frequence',4);check(L('#papEnduranceValidateSimple').inner_text()=='Retenir le plan et calculer' and L('#papEnduranceValidateSimple').is_enabled(),'nouvelle cible révoque le statut vert');click('#papEnduranceValidateSimple');check(L('#papEnduranceValidateSimple').inner_text()=='✓ Plan progressif retenu','nouveau calcul volontaire restaure le statut')
        click(f'[data-pe-progress-session="{sid(1)}"]');horizon(6);target('duree',15);check(L('#papEnduranceValidateSimple').inner_text()=='Retenir le plan et calculer','réactivation explicite par cible');click('#papEnduranceValidateSimple');check(week(6)['seances'][1]['calcul']['hebdo']==3600,'nouvelle cible indépendante');check(E('JSON.stringify(prescriptionModel.renforcement)')==renfo,'Renforcement intact');check(not errors,'aucune exception JS');page.close()
    browser.close();print(f'{n}/{n} contrôles 3i OK')
