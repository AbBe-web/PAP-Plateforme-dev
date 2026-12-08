"""7.10b-3p : pagination basse et pied commun, sur parcours horizons indépendants."""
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
        def horizon(n):
            click('#papEnduranceProgressionHorizon');L('#papRenfoSuggestionPortal').get_by_role('button',name=str(n),exact=True).click();click('#papEnduranceProgressionSetHorizon')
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
        click('[data-pe-action="createMenu"]');click('[data-pe-action="ajouterSeance"]');fill('#pe-session-frequence',5);fill('#pe-session-duree',20)
        click('#papEnduranceRetain');check(E('prescriptionModel.endurance.seances.every(papEnduranceEstRetenue)'),'initiales retenues')
        before=initial();click('#papEnduranceProgressionToggle');
        field='#papEnduranceProgressionHorizon'
        def tab(i):click(f'[data-pe-progress-session="{sid(i)}"]')
        def local_weeks():return E('prescriptionModel.endurance.seances.map(s=>papEnduranceProgressionHorizonSaisie(prescriptionModel.endurance,s.id)?.valeur??null)')
        def global_weeks():return E('papProgressionSemaines(papEnduranceProgressionPlan(prescriptionModel.endurance)?.horizon).semaines??null')
        tab(1);check(L(field).input_value()=='','séance 2 vierge')
        horizon(6);check(local_weeks()==[None,6],'OK séance 2 à 6 ne renseigne PAS séance 1');check(global_weeks()==6,'calendrier commun 6')
        tab(0);check(L(field).input_value()=='','séance 1 encore vierge');horizon(8)
        check(local_weeks()==[8,6] and global_weeks()==8,'OK séance 1 à 8 conserve séance 2 à 6')
        tab(1);check(L(field).input_value()=='6','retour séance 2 : 6');tab(0);check(L(field).input_value()=='8','retour séance 1 : 8')
        horizon(6);tab(1);horizon(8);check(local_weeks()==[6,8],'ordre inverse : 6/8 indépendants')
        tab(0);check(L(field).input_value()=='6','retour séance 1 : 6');check('Séance 1 : 6 sem.' in L('#papEnduranceProgressionQuick').inner_text(),'résumé local visible');check('Séance 2 : 8 sem.' in L('#papEnduranceProgressionQuick').inner_text(),'résumé autre séance visible')
        # Pas de nouvelle capture du bandeau des horizons.
        fill(field,7);tab(1);check(L(field).input_value()=='8','brouillon séance 1 sans effet sur séance 2');tab(0);check(L(field).input_value()=='7' and local_weeks()==[6,8],'brouillon propre non enregistré');click('#papEnduranceHorizonCancel');check(L(field).input_value()=='6','annuler restaure 6')
        target('duree',30);tab(1);target('duree',34)
        click('#papEnduranceValidateSimple');check(selected(0),'retour première séance');check(L(field).input_value()=='6','échéance conservée');click('#papEnduranceValidateSimple')
        check(L('#papEnduranceCalendarBody table').is_visible(),'calendrier visible');check([week(i)['seances'][0]['calcul']['total']//60 for i in range(1,9)]==[20,22,24,26,28,30,30,30],'première progression 6/8');check([week(i)['seances'][1]['calcul']['total']//60 for i in range(1,9)]==[20,22,24,26,28,30,32,34],'seconde progression 8/8');check(week(8)['hebdo']==(2*30+5*34)*60,'total S8');check(initial()==before,'S1 intacte');
        row=L(f'#papEnduranceCalendarBody tr[data-calendar-week="2"][data-calendar-session="{sid(0)}"] .pe-calendar-compact-session');check(row.count()==1,'rendu compact unique');check(row.locator('[data-calendar-edit="duree"]').count()==1,'éditeur unique')
        g=row.evaluate('e=>[...e.children].map(c=>({y:c.getBoundingClientRect().y,h:c.getBoundingClientRect().height,w:c.getBoundingClientRect().width}))');print('GEOM',w,g,flush=True)
        if w>=650:check(max(x['y'] for x in g)-min(x['y']+x['h'] for x in g)<=1,'même ligne titre champs bilan')
        check(E('document.documentElement.scrollWidth<=window.innerWidth+2'),'pas de débordement page')
        top=L('[data-pe-calendar-page=top]');bottom=L('[data-pe-calendar-page=bottom]');footer=L('#papEnduranceAdvancedCalendar > .pv-calendar-footer')
        def page_state(text,prev_disabled,next_disabled):
            for nav in [top,bottom]:
                check(nav.locator('span').inner_text()==text,'pagination synchronisée '+text)
                check(nav.get_by_role('button',name='← Précédentes').is_disabled()==prev_disabled,'état Précédentes')
                check(nav.get_by_role('button',name='Suivantes →').is_disabled()==next_disabled,'état Suivantes')
        page_state('S1–S6 / 8',True,False)
        check(footer.locator('#papEnduranceRetainSteps').count()==1,'retenue unique dans pied')
        check(footer.get_by_role('button',name='Effacer le calendrier',exact=True).count()==1,'effacement unique dans pied')
        g=footer.evaluate('e=>[...e.children].map(c=>({y:c.getBoundingClientRect().y,h:c.getBoundingClientRect().height}))')
        if w>=650:check(max(x['y'] for x in g)-min(x['y']+x['h'] for x in g)<=1,'actions et Masquer même ligne')
        snap=E('JSON.stringify(prescriptionModel.endurance)')
        bottom.get_by_role('button',name='Suivantes →').click();page_state('S7–S8 / 8',False,True)
        check(abs(L('#papEnduranceAdvancedCalendar').bounding_box()['y'])<=2,'pagination basse suivante : titre du calendrier en haut de la fenetre');check(L('#papEnduranceCalendarBody tr.pv-calendar-week-row').first.bounding_box()['y']>=0,'premiere semaine visible')
        check(L('#papEnduranceCalendarBody tr.pv-calendar-week-row').count()==2,'dernière page')
        check('maintien après échéance' in L('#papEnduranceCalendarBody').inner_text(),'maintien après échéance')
        bottom.get_by_role('button',name='← Précédentes').click();page_state('S1–S6 / 8',True,False)
        check(abs(L('#papEnduranceAdvancedCalendar').bounding_box()['y'])<=2,'pagination basse precedente : titre du calendrier en haut de la fenetre')
        top.get_by_role('button',name='Suivantes →').click();page_state('S7–S8 / 8',False,True)
        bottom.get_by_role('button',name='← Précédentes').click();check(E('JSON.stringify(prescriptionModel.endurance)')==snap,'navigation sans mutation')
        if w==814:L('#papEnduranceAdvancedCalendar').screenshot(path='/tmp/3q_calendrier_814.png')
        click('#papEnduranceCalendarTableToggle');check(not bottom.is_visible() and not footer.locator('#papEnduranceRetainSteps').is_visible(),'repli du tableau masque actions et pagination');click('#papEnduranceCalendarTableToggle');check(bottom.is_visible() and footer.locator('#papEnduranceRetainSteps').is_visible(),'réouverture')
        footer.get_by_role('button',name='▴ Masquer').click();check(not bottom.is_visible(),'repli global');L('#papEnduranceAdvancedCalendar > summary').click();check(bottom.is_visible(),'réouverture globale')
        check(L('#papEnduranceRetainSteps').inner_text()=='Valider le calendrier','libellé validation');click('#papEnduranceRetainSteps');check(retained(),'validation effective en un seul clic');check(not L('#papEnduranceAdvancedCalendar .pv-calendar-review').is_visible(),'aucune seconde confirmation');check(L('#papEnduranceRetainSteps').inner_text()=='✓ Calendrier validé' and L('#papEnduranceRetainSteps').is_disabled(),'état validé explicite');check(retained(),'retenue explicite depuis pied')
        footer.get_by_role('button',name='Effacer le calendrier',exact=True).click();L('#papEnduranceAdvancedCalendar .pv-calendar-review').get_by_role('button',name='Annuler',exact=True).click();check(retained(),'annulation effacement conserve retenue')
        footer.get_by_role('button',name='Effacer le calendrier',exact=True).click();L('#papEnduranceAdvancedCalendar .pv-calendar-review').get_by_role('button',name='Confirmer l’effacement',exact=True).click();check(not bottom.is_visible() and not footer.locator('#papEnduranceRetainSteps').is_visible(),'effacement supprime commandes périmées')
        check(initial()==before,'S1 inchangée');check(E('JSON.stringify(prescriptionModel.renforcement)')==renfo,'Renforcement intact');check(not errors,'aucune exception JS');page.close()
    browser.close();print(f'{n}/{n} contrôles 3q OK')
