"""7.10b-3c : vrai DOM du générateur, calendrier Endurance et retenues."""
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
        renfo=E('JSON.stringify(prescriptionModel.renforcement)');s0=initial()
        click('#papEnduranceDetailToggle');fill('#pe-session-frequence',2);fill('#pe-session-duree',20);click('[data-pe-field="repartition"]');fill('#pe-session-foisJour',2);fill('#papEnduranceSteps',4000)
        click('#papEnduranceProgressionToggle');horizon(8);target('duree',34);target('foisJour',4);target('objectifPas',7000)
        i0=initial();p0=projection();check(L('#papEnduranceValidateSimple').is_enabled(),'calcul disponible');click('#papEnduranceValidateSimple');page.wait_for_timeout(100)
        check(L('#papEnduranceAdvancedCalendar').is_visible() and L('#papEnduranceCalendarBody table').is_visible(),'tableau affiché au clic explicite')
        check(initial()==i0 and projection()==p0,'S1 et projection initiale inchangées');check(week(1)['hebdo']==2400 and week(8)['hebdo']==4080 and week(8)['pas']==7000,'total quotidien exact et pas indépendants')
        check(L('#papEnduranceCalendarBody [data-calendar-week="1"] [data-pe-calendar-edit]').count()==0,'S1 protégée');check(not retained(),'calcul non retenu')
        check(L('#papEnduranceCalendarBody tr.pv-calendar-week-row').count()==6,'pagination six semaines');click('[data-pe-calendar-page=top] button:has-text("Suivantes")');check(L('#papEnduranceCalendarBody tr.pv-calendar-week-row').count()==2,'dernière page');click('[data-pe-calendar-page=top] button:has-text("Précédentes")')
        const=L('#papEnduranceAdvancedCalendar .pv-calendar-constants input');check(not const.is_checked(),'constantes masquées par défaut');check(L('#papEnduranceCalendarBody [data-calendar-edit="frequence"]').count()==0,'fréquence constante masquée');snap=E('JSON.stringify(prescriptionModel.endurance)');const.check();check(E('JSON.stringify(prescriptionModel.endurance)')==snap,'affichage sans mutation');
        retouch('frequence',2,3);check(week(2)['seances'][0]['calcul']['frequence']==3 and week(3)['seances'][0]['calcul']['frequence']==2,'retouche locale sur constante');check(initial()==i0,'retouche ne modifie pas S1')
        check(L('#papEnduranceRetainSteps').inner_text()=='Valider le calendrier','libellé validation');click('#papEnduranceRetainSteps');check(retained(),'validation effective en un seul clic');check(not L('#papEnduranceAdvancedCalendar .pv-calendar-review').is_visible(),'aucune seconde confirmation');check(L('#papEnduranceRetainSteps').inner_text()=='✓ Calendrier validé' and L('#papEnduranceRetainSteps').is_disabled(),'état validé explicite');check(retained(),'retenue distincte explicite');check(projection()==p0,'pas de publication de brouillon ou calendrier dans anciennes sorties')
        click('#papEnduranceObjectifsSeuls');check(not retained() and week(2)['seances'][0]['calcul']['frequence']==3,'objectifs seuls annule retenue sans effacer')
        click('#papEnduranceNormal');click('#papEnduranceProgressionToggle');check(initial()==i0 and week(2)['seances'][0]['calcul']['frequence']==3,'navigation conserve calendrier et initiale')
        click('#papEnduranceCalendarTableToggle');check(not L('#papEnduranceCalendarBody').is_visible(),'chevron replie tableau seul');click('#papEnduranceCalendarTableToggle');check(L('#papEnduranceCalendarBody').is_visible(),'réouverture du tableau')
        if w==814:L('#papEnduranceAdvancedCalendar').screenshot(path='/tmp/ep3c_continu814.png')
        click('#papEnduranceReset');check(initial()==s0,'reset initiale');check(E('prescriptionModel.endurance.progression===undefined'),'reset efface calendrier');
        # Fractionné : nouvelle récupération en S2, non inventée en S1.
        click('#papEnduranceDetailToggle');click('[data-pe-action="modeEffort"][data-pe-value="fractionne"]');fill('#pe-session-frequence',2);bid=L('[data-pe-block-card]').first.get_attribute('data-pe-block-card');prefix=f'[data-pe-block-card="{bid}"]'
        select(prefix+' [data-pe-field="organisation"]','successifs');fill(prefix+' [data-pe-field="series"]',1);fill(prefix+' [data-pe-field="repetitions"]',3);fill(prefix+' [data-pe-pair="effort"] [data-pap-time-part="sec"]',30);fill(prefix+' [data-pe-pair="recuperation"] [data-pap-time-part="sec"]',30)
        click('#papEnduranceProgressionToggle');horizon(3);target('series',3,bid);i0=initial();click('#papEnduranceValidateSimple');page.wait_for_timeout(100)
        check(L('[data-pe-calendar-page]').count()==0,'pas de pagination pour trois semaines');check(week(1)['hebdo']==300 and week(2)['hebdo'] is None,'dépendance nouvelle non comptée comme zéro');check(L('#papEnduranceRetainSteps').is_disabled(),'retenue impossible si repos manquant')
        check(L('#papEnduranceCalendarBody [data-calendar-edit="reposSeries"][data-calendar-week="2"]').inner_text()=='À préciser','repos futur visible orange')
        if w==814:L('#papEnduranceAdvancedCalendar').screenshot(path='/tmp/ep3c_fractionne_manques814.png')
        retouch('reposSeries',2,None,pair=(0,0));check(week(2)['hebdo'] is not None,'zéro explicite pris en compte');retouch('reposSeries',3,None,pair=(1,0));check(L('#papEnduranceRetainSteps').is_enabled(),'retenue possible après correction de toutes les semaines');check(initial()==i0,'repos futurs non inscrits en S1')
        if w==814:L('#papEnduranceAdvancedCalendar').screenshot(path='/tmp/ep3c_fractionne814.png')
        check(E("(()=>{let h=document.getElementById('papEnduranceV1');return h.scrollWidth<=h.clientWidth+1})()"),'pas de débordement')
        check(E('JSON.stringify(prescriptionModel.renforcement)')==renfo,'Renforcement intact');check(not errors,'aucune exception JS');page.close()
    browser.close();print(f'{n}/{n} contrôles 3c OK')
