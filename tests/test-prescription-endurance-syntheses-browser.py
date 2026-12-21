"""7.10b-3k : synthèses compactes, états de retenue et six producteurs réels."""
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
        renfo=E('JSON.stringify(prescriptionModel.renforcement)')
        def sid(i):return E(f'prescriptionModel.endurance.seances[{i}].id')
        def selected(i):return L(f'[data-pe-progress-session="{sid(i)}"]').get_attribute('aria-pressed')=='true'
        # First use the actual Synthétique, then build two retained initial sessions.
        fill('#papEnduranceActivity1','Marche');fill('#papEnduranceFrequency',3);fill('#papEnduranceDuration',20);fill('#papEnduranceSteps',6000);click('#papEnduranceNotesToggle');fill('#papEnduranceNotes','Adaptation commune fictive');
        click('#papEnduranceShowSummary')
        main=L('#papEnduranceSummaryText [data-pe-summary-main]')
        text=lambda:main.inner_text()
        check(main.locator(':scope > div').count()==1,'synthétique en un seul paragraphe')
        check('60 min' in text() and '6000 pas/jour' in text(),'bilan synthétique et pas indépendants')
        click('#papEnduranceDetailToggle');fill('#pe-session-nom','Marche continue')
        click('[data-pe-action="createMenu"]');click('[data-pe-action="ajouterSeance"]');fill('#pe-session-frequence',2);fill('#pe-session-nom','Vélo fractionné');
        click('[data-pe-action="modeEffort"][data-pe-value="fractionne"]');bid=L('[data-pe-block-card]').first.get_attribute('data-pe-block-card');prefix=f'[data-pe-block-card="{bid}"]'
        fill(prefix+' [data-pe-field="series"]',2);fill(prefix+' [data-pe-field="repetitions"]',4)
        for k,v in [('effort',60),('recuperation',60),('reposSeries',60)]:
            fill(prefix+f' [data-pe-pair="{k}"] [data-pap-time-part="min"]',v//60);fill(prefix+f' [data-pe-pair="{k}"] [data-pap-time-part="sec"]',v%60)
        fill('#pe-session-echauffement',5);fill('#pe-session-rac',5)
        click('#papEnduranceRetain');check(E('prescriptionModel.endurance.seances.every(papEnduranceEstRetenue)'),'initiales retenues')
        check(main.locator(':scope > div').count()==3,'détaillée : une ligne générale et une par séance')
        check('5 séances · 110 min' in text() and '6000 pas/jour' in text().splitlines()[0],'bilan et pas en tête')
        check('Successif' in text() and 'Effort : 1 min' in text() and 'Repos entre séries : 1 min' in text(),'dosage fractionné et organisation effective')
        if w==814:L('#papEnduranceSummary').screenshot(path='/tmp/3k_initial_814.png')
        before=initial();click('#papEnduranceProgressionToggle')
        click(f'[data-pe-progress-session="{sid(0)}"]');horizon(6);target('duree',30)
        check('30 min/séance' not in text(),'cible brouillon exclue de la synthèse')
        click(f'[data-pe-progress-session="{sid(1)}"]');horizon(8);target('series',4,bid)
        # Same actual UI actions as the validated multiple-session workflow.
        click('#papEnduranceValidateSimple');click('#papEnduranceValidateSimple')
        check(L('#papEnduranceCalendarBody table').is_visible(),'calendrier calculé')
        check('6 semaines, maintien ensuite' in text() and '8 semaines' in text(),'deux échéances visibles')
        check('20 min → 30 min/séance' in text() and '2 → 4 séries' in text(),'deux progressions dans la même synthèse')
        check(main.locator('.pap-summary-target').count()>=2,'cibles orange en fragments séparés')
        check('Calendrier à valider' in text(),'état non retenu explicite')
        check(L('[data-pe-summary="etapes"]').count()==0,'pas de copie de calendrier non retenu')
        check(initial()==before,'S1 intacte')
        # Actual retouch before and after retention, not a reconstruction of DOM doses.
        retouch('duree',6,35);check(L('#papEnduranceCalendarBody details.pv-calendar-warning').filter(has_text='repère(s) à examiner').evaluate('e=>e.open'),'avertissement visible avant validation')
        check('35 min' not in text(),'retouche non retenue exclue')
        check(L('#papEnduranceRetainSteps').inner_text()=='Valider le calendrier','libellé validation');click('#papEnduranceRetainSteps');check(retained(),'validation effective en un seul clic');check(not L('#papEnduranceAdvancedCalendar .pv-calendar-review').is_visible(),'aucune seconde confirmation');check(L('#papEnduranceRetainSteps').inner_text()=='✓ Calendrier validé' and L('#papEnduranceRetainSteps').is_disabled(),'état validé explicite')
        check(retained(),'retenue étapes effective');check('Calendrier validé' in text() and 'Calendrier à valider' not in text(),'synthèse actualisée immédiatement')
        check('valeur finale retenue : 35 min' in text() and 'retouche retenue' in text(),'vraies retouches dans synthèse')
        d=L('[data-pe-summary="etapes"]');check(d.count()==1 and not d.evaluate('e=>e.open'),'étapes accessibles repliées')
        check(main.locator(':scope > div').count()==3,'progressif compact sans ligne par paramètre')
        if w==814:L('#papEnduranceSummary').screenshot(path='/tmp/3kb_progressif_814.png')
        click('[data-pe-summary="etapes"] > summary');check('S8 —' in d.inner_text() and '35 min/séance' in d.inner_text(),'étapes complètes jusqu’à S8 et maintien de dernière retouche')
        click('[data-pe-copy-summary="etapes"]');page.wait_for_timeout(150);check((L('[data-pe-copy-summary="etapes"]').inner_text()=='✓ Copié' or 'Copie non disponible' in L('#papEnduranceCopyStatus').inner_text()),'copie étapes ou repli explicite')
        click('[data-pe-summary="etapes"] > summary');click('[data-pe-summary="autre"] > summary');check('20 min/séance' in L('[data-pe-summary="autre"]').inner_text(),'synthèse initiale distincte')
        click('[data-pe-summary="autre"] > summary')
        # Test all six real destinations once, with preparedDocumentData and actual renderers.
        if w==814:
            for mode in ['long','paragraph','medical','patient','ordonnance','apa']:
                E('mode=>displayGeneratedDocument(mode,prepareDocumentData())',mode);page.wait_for_timeout(120)
                htmlout=L('#outputContainer').inner_text();plain=E('renderedOutput.text');
                check(all('6000' in x and '35 min' in x and '8 semaines' in x and x.count('Adaptation commune fictive')==1 for x in [htmlout,plain]),mode+' : progression retenue, échéance et adaptation uniques (aperçu et texte)')
            # Back to editing without relying on an output UI navigation.
            E("document.getElementById('reportOutput').classList.add('hidden')")
        # Return to first session, change target: no stale retained calendar in summary or outputs.
        click(f'[data-pe-progress-session="{sid(0)}"]');target('duree',40)
        check(not retained() and L('[data-pe-summary="etapes"]').count()==0,'caducité des étapes')
        check('35 min' not in text() and '40 min/séance' not in text(),'ancien calendrier et nouveau brouillon exclus')
        if w==814:check(E('consultationState.reportDirty'),'publication modifiée invalide documents générés')
        check(initial()==before,'aucune modification S1 par synthèse/plan');check(E('JSON.stringify(prescriptionModel.renforcement)')==renfo,'Renforcement intact');check(not errors,'aucune exception JS');page.close()
    browser.close();print(f'{n}/{n} contrôles synthèses Endurance OK')
