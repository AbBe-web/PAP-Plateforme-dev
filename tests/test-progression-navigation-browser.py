"""7.7d-P0 : test ciblé Chromium isolé de l’ergonomie Rapide, HTML et init réels Renforcement, styles internes,
modules réels. Pas de CSS externe, ni consultation complète, ni Safari/PWA.
Dépendances locales Python : bs4, playwright, Chromium.
"""
from pathlib import Path
from bs4 import BeautifulSoup
from playwright.sync_api import sync_playwright
import os
ROOT=Path(__file__).resolve().parents[1]
CAPTURES=Path(os.environ.get('PAP_CAPTURE_DIR','/tmp'))
CAPTURES.mkdir(parents=True,exist_ok=True)
html=(ROOT/'medecin/generateur-crc/index.html').read_text()
soup=BeautifulSoup(html,'html.parser')
host=soup.select_one('#papStrengthV19')
js=html[html.index('const PAP_RENFO_V19_EXERCISES'):html.index('            function toggleSubgroup',html.index('function initPapRenfoSynthesis()'))]
mods=['prescriptionModel.js','prescriptionProgressionModel.js','prescriptionProgressionEngine.js','prescriptionProgressionProjection.js','prescriptionProgressionRapideUI.js']
# Les états documentaires sont simulés ; les événements généraux sont ceux de l'index.
form=html[html.index('const consultationForm ='):html.index('/* =====================================\n3. INITIALISATION UI',html.index('const consultationForm ='))]
base='<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1">'+''.join(str(s) for s in soup.find_all('style'))+'<form id="consultationForm">'+str(host)+'</form>'
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox'])
    n=0
    for width in [1180,390,320]:
        page=browser.new_page(viewport={'width':width,'height':850},has_touch=width<500,is_mobile=width<500)
        errs=[]; page.on('pageerror',lambda e:errs.append(str(e)))
        page.set_content(base)
        for m in mods: page.add_script_tag(content=(ROOT/'core'/m).read_text())
        page.add_script_tag(content='let prescriptionModel=createPrescriptionModel();let dirty=0,report=0,orientation=0;function markPrescriptionDirty(){dirty++}function handleFormModification(){report++}function updateOrientationHelp(){orientation++}')
        page.add_script_tag(content=js+'\n'+form+'\ninitPapRenfoSynthesis();')
        def check(cond,name):
            global n
            assert cond, f'{width}px : {name} — JS {errs}'
            n+=1;print(f'OK {width}px {name}',flush=True)
        def val(expr): return page.evaluate(expr)
        def click(sel): page.locator(sel).click(timeout=3000)
        def fill(sel,v):
            # Utiliser les événements réels de saisie ; pour les inputs numériques
            # tactiles readonly, sélectionner Autre valeur via le menu.
            el=page.locator(sel)
            if el.evaluate('(e)=>e.readOnly'):
                el.click();page.locator('#papRenfoSuggestionPortal [data-pap-manual]').click()
            el.fill(v)
        def mode(which):
            if not page.locator('#papRenfoProgressionMode'+which).is_visible():click('#papRenfoProgressionToggle')
            click('#papRenfoProgressionMode'+which)
        def field(source):return page.locator(source).locator('xpath=preceding-sibling::button[contains(@class,"pv-progression-trigger")][1]')
        def slot(trigger):return page.locator('#'+trigger.get_attribute('aria-controls'))
        def target(trigger):return slot(trigger).locator('.pv-progression-target-row :is(input,select)')
        def edit(trigger,v):
            el=target(trigger)
            if el.evaluate('(e)=>e.tagName')=='SELECT':el.select_option(v)
            else:fill('#'+el.get_attribute('id'),v)
        def action(trigger,which):slot(trigger).locator('[data-pap-progression-action="'+which+'"]').click(timeout=3000)
        def open_field(trigger):trigger.click(timeout=3000)
        def plan():return val('papProgressionPlan(papRenfoState())')
        fill('#papRenfoFrequency','2');page.locator('#papRenfoFrequency').blur()
        fill('#papRenfoDuration','20');page.locator('#papRenfoDuration').blur()
        detail=page.locator('#papRenfoDetailPanel')
        tabs=['#papRenfoProgressionModeNormal','#papRenfoDetailToggle','#papRenfoProgressionToggle']
        labels=['Synthétique','Détaillée','Progressif']
        def verify_tabs(selected):
            check(all(page.locator(t).is_visible() for t in tabs),'trois vues visibles')
            check([page.locator(t).inner_text() for t in tabs]==labels,'libellés permanents')
            check([page.locator(t).get_attribute('aria-pressed') for t in tabs]==['true' if i==selected else 'false' for i in range(3)],'une seule vue active')
            check(val("""Array.from(document.querySelectorAll('.pv-main-views .pv-view-progressif')).every(e=>{const s=getComputedStyle(e);return s.borderTopColor==="""+ ("'rgb(187, 106, 24)'" if selected==2 else "'rgb(180, 207, 232)'")+"""&&s.color==="""+("'rgb(139, 72, 11)'" if selected==2 else "'rgb(36, 85, 133)'")+"""&&Array.from(e.children).every(b=>getComputedStyle(b).color===s.color)})"""),'orange réservé au Progressif actif, haut et bas')
            check(all(page.locator(t).is_visible() for t in ['#papRenfoDeactivate','#papRenfoResetTop']),'actions à droite accessibles')
            check(page.locator('#papRenfoReset').is_hidden() and page.locator('#papRenfoCollapseDetails').is_hidden(),'doublons retirés')
            check(val('document.querySelector("#papStrengthV19").scrollWidth<=document.querySelector("#papStrengthV19").clientWidth+1'),'pas de débordement horizontal')
        verify_tabs(0)
        check(not detail.evaluate('e=>e.open'),'départ synthétique')
        click(tabs[2]);verify_tabs(2)
        check(detail.evaluate('e=>e.open'),'Rapide ouvre temporairement les détails')
        freq=field('#papRenfoFrequency');open_field(freq);edit(freq,'3');action(freq,'save')
        before=val('JSON.stringify(papRenfoState())');doc=val('[dirty,report]')
        click(tabs[0]);verify_tabs(0)
        check(not detail.evaluate('e=>e.open') and page.locator('#papRenfoProgressionModes').is_hidden(),'sortie explicite vers Synthétique')
        click(tabs[1]);verify_tabs(1)
        check(detail.evaluate('e=>e.open') and page.locator('#papRenfoGoalsRow').is_visible(),'accès initial détaillé')
        click(tabs[1]);check(detail.evaluate('e=>e.open'),'onglet actif ne replie pas')
        click(tabs[2]);verify_tabs(2)
        check('3' in freq.inner_text(),'cible conservée au retour')
        click('#papRenfoProgressionModeDetaille');verify_tabs(2)
        check(page.locator('#papRenfoProgressionAdvanced').is_visible(),'Progressif détaillé')
        click(tabs[1]);verify_tabs(1)
        check(detail.evaluate('e=>e.open') and page.locator('#papRenfoFrequency').is_visible(),'sortie directe vers Détaillée')
        click(tabs[2]);check(page.locator('#papRenfoProgressionAdvanced').is_visible(),'restauration du dernier sous-mode')
        click(tabs[0]);verify_tabs(0)
        check(not detail.evaluate('e=>e.open'),'retour synthétique depuis Progressif détaillé')
        check(val('JSON.stringify(papRenfoState())')==before and val('[dirty,report]')==doc,'navigation sans mutation métier ni documentaire')
        click(tabs[1]);click(tabs[0]);check(not detail.evaluate('e=>e.open'),'alternance initiale directe')
        # P1a bis : deux barres synchronisées, chevrons indépendants.
        bottom=['#papRenfoBottomNormal','#papRenfoBottomDetail','#papRenfoBottomProgression']
        chevs=['#papRenfoDetailChevron','#papRenfoProgressionChevron','#papRenfoBottomDetailChevron','#papRenfoBottomProgressionChevron']
        def verify_chevrons(selected):
            check([page.locator(c).get_attribute('aria-expanded') for c in chevs]==['true' if selected==i%2+1 else 'false' for i in range(4)],'chevrons synchronisés sur vue réelle')
            check([page.locator(c).inner_text() for c in chevs]==['▾' if selected==i%2+1 else '▸' for i in range(4)],'orientation chevrons correcte')
            check(page.locator('#papRenfoBottomViews').is_visible()==(selected!=0),'barre basse seulement vues longues')
            check([page.locator(t).get_attribute('aria-pressed') for t in bottom]==['true' if i==selected else 'false' for i in range(3)],'sélection basse synchronisée')
        verify_chevrons(0)
        click(chevs[0]);verify_chevrons(1)
        click(chevs[0]);verify_chevrons(0)
        click(chevs[1]);verify_chevrons(2)
        check(page.locator('#papRenfoProgressionAdvanced').is_visible(),'chevron Progressif retrouve dernier sous-mode')
        check(page.locator(tabs[1]).get_attribute('aria-expanded')=='false','détail initial annoncé replié en Progressif')
        click(chevs[1]);verify_chevrons(0)
        click(tabs[1]);click(bottom[2]);verify_chevrons(2)
        check(page.locator(bottom[2]).evaluate('e=>document.activeElement===e'),'navigation basse focus barre basse')
        click(bottom[1]);verify_chevrons(1)
        click(chevs[3]);verify_chevrons(2)
        click(chevs[3]);verify_chevrons(0)
        click(tabs[2]);click(chevs[2]);verify_chevrons(1)
        click(chevs[2]);verify_chevrons(0)
        click(tabs[1]);click(bottom[0]);verify_chevrons(0)
        check(page.locator('#papRenfoShowSummary').evaluate('e=>document.activeElement===e'),'repli bas focus fin Synthétique')
        check(val('JSON.stringify(papRenfoState())')==before and val('[dirty,report]')==doc,'replis et navigation basse préservent données et cibles')
        check(page.locator('#papRenfoDeactivate').inner_text()=='Exclure de la prescription' and page.locator('#papRenfoResetTop').inner_text()=='Réinitialiser' and page.locator('#papRenfoResetTop').get_attribute('aria-label')=='Réinitialiser le renforcement','libellés actions explicites')
        check(val('getComputedStyle(document.querySelector("#papRenfoDetailToggle"),"::before").content')=='none','ancien chevron décoratif supprimé')
        check(val('document.querySelector("#papStrengthV19").scrollWidth<=document.querySelector("#papStrengthV19").clientWidth+1'),'pas de débordement final')
        # Contrôle de visibilité et largeur dans la vue longue après changement.
        click(tabs[2]);check(val('document.querySelector("#papStrengthV19").scrollWidth<=document.querySelector("#papStrengthV19").clientWidth+1'),'pas de débordement Progressif et barre basse')
        click('#papRenfoProgressionModeRapide');check('3' in freq.inner_text(),'cible toujours accessible après replis')
        # P1a ter : géométrie du contour commun, champs temporels initiaux.
        check(page.locator('.pv-dose-temporal').is_hidden(),'temps initiaux masqués en Rapide')
        click(tabs[1])
        check(val("""Array.from(document.querySelectorAll('.pv-main-views .pv-view-pair')).every(e=>getComputedStyle(e).borderTopWidth==='1px'&&Array.from(e.children).every(b=>getComputedStyle(b).borderTopWidth==='0px'&&getComputedStyle(b).backgroundColor==='rgba(0, 0, 0, 0)'))"""),'contour extérieur unique haut et bas')
        check(val("""Array.from(document.querySelectorAll('.pv-main-views .pv-view-chevron')).every(e=>getComputedStyle(e,'::before').width==='7px'&&getComputedStyle(e,'::after').width==='1px')"""),'chevrons visibles et séparateur discret')
        if width<500:
            check(val("""Array.from(document.querySelectorAll('.pv-main-views .pv-view-chevron')).every(e=>e.getBoundingClientRect().width>=40&&e.getBoundingClientRect().height>=40)"""),'cibles tactiles préservées')
        def geometry():
            return val("""Array.from(document.querySelectorAll('.pv-dose-temporal .pv-field:not([hidden])')).map(e=>{const l=e.firstElementChild.getBoundingClientRect(),i=e.children[1].getBoundingClientRect();return {label:l.width,input:i.width,y:i.y}})""")
        def full_rows():
            return val("""(()=>{const c=document.querySelector('.pv-dose-temporal'),r=c.getBoundingClientRect(),rows=new Map();for(const e of c.querySelectorAll('.pv-field:not([hidden])')){const b=e.getBoundingClientRect();const k=Math.round(b.bottom);rows.set(k,Math.max(rows.get(k)||0,b.right))}return rows.size>0&&Array.from(rows.values()).every(x=>Math.abs(x-r.right)<=1.5)})()""")
        g=geometry()
        check(full_rows(),'groupes temporels répartis sur toute la ligne')
        check(len(g)==4 and all(abs(e['label']-e['input'])<=1 for e in g),'largeur des champs égale aux titres')
        if width==1180:check(len({e['y'] for e in g})==1,'quatre groupes sur une ligne')
        check(page.locator('#papRenfoRestRoundsWrap').is_hidden(),'repos tours masqué hors circuit')
        click('[data-pv-help="papRenfoHelpRestSeries"]');check(page.locator('#papRenfoHelpRestSeries').is_visible() and 'facultatif' in page.locator('#papRenfoHelpRestSeries').inner_text(),'aide facultatif accessible');page.keyboard.press('Escape')
        check('aérobie' in page.locator('#papRenfoHelpWarmup').text_content(),'précision aérobie dans aide')
        for sel,v in [('[data-pap-time="rest"] [data-pap-time-part="min"]','1'),('[data-pap-time="rest"] [data-pap-time-part="sec"]','15'),('[data-pap-time="restEx"] [data-pap-time-part="min"]','2'),('#papRenfoDoseWarmup','5'),('#papRenfoDoseCooldown','3')]:
            fill(sel,v);page.locator(sel).blur()
        check(val('papRenfoState().seances[0].dosageCommun.rest')=='75','minutes et secondes enregistrées')
        check(val('papRenfoState().seances[0].organisation.restEx')=='120','repos exercices enregistré')
        check(val('papRenfoState().seances[0].organisation.warmup')=='5' and val('papRenfoState().seances[0].organisation.cooldown')=='3','préparation et retour enregistrés')
        page.locator('#papRenfoDoseFormat').select_option('circuit')
        check(page.locator('#papRenfoRestRoundsWrap').is_visible() and len(geometry())==5,'repos tours visible en circuit')
        check(full_rows(),'circuit réparti sur toute la ligne')
        if width==1180:check(len({e['y'] for e in geometry()})==1,'cinq groupes circuit sur une ligne')
        fill('[data-pap-time="restRounds"] [data-pap-time-part="sec"]','30');page.locator('[data-pap-time="restRounds"] [data-pap-time-part="sec"]').blur()
        check(val('papRenfoState().seances[0].organisation.restRounds')=='30','repos tours enregistré')
        check(val('document.querySelector("#papStrengthV19").scrollWidth<=document.querySelector("#papStrengthV19").clientWidth+1'),'pas de débordement temporel en circuit')
        page.locator('#papRenfoDoseFormat').select_option('classique')
        check(page.locator('#papRenfoRestRoundsWrap').is_hidden(),'retour hors circuit')
        page.locator('.pv-dose-temporal').scroll_into_view_if_needed();page.screenshot(path=str(CAPTURES/f'P1a-ter-{width}.png'))
        click(tabs[2]);check(page.locator('.pv-dose-temporal').is_hidden(),'groupe temporel non ajouté au Progressif')
        click('#papRenfoProgressionModeDetaille');check(page.locator('.pv-dose-temporal').is_hidden(),'temps initiaux masqués en Détaillé progressif')
        click(tabs[1]);check(page.locator('#papRenfoDoseWarmup').input_value()=='5','saisie conservée après navigation')
        # Durée du plan : même convention que les autres cibles.
        click(tabs[2]);click('#papRenfoProgressionModeRapide')
        hi='#papRenfoProgressionHorizon';ha='#papRenfoHorizonActions';ok='#papRenfoProgressionSetHorizon';feedback='#papRenfoHorizonFeedback'
        check(page.locator(ha).is_hidden(),'commandes durée repliées au départ')
        before=val('JSON.stringify(papRenfoState())')
        fill(hi,'6');check(page.locator(ha).is_visible(),'OK Effacer Fermer à proximité')
        check(val('JSON.stringify(papRenfoState())')==before,'saisie durée pure avant OK')
        check(val('getComputedStyle(document.querySelector("'+hi+'")).borderTopColor')=='rgb(196, 119, 36)','durée orange')
        click(ok);check(plan()['horizon']=={'valeur':6,'unite':'semaines'},'durée enregistrée')
        check('enregistrée' in page.locator(feedback).inner_text() and page.locator(ha).is_hidden(),'feedback positif après OK')
        before=val('JSON.stringify(papRenfoState())');fill(hi,'9');click('#papRenfoHorizonCancel')
        check(page.locator(hi).input_value()=='6' and val('JSON.stringify(papRenfoState())')==before,'Fermer restaure durée sans mutation')
        fill(hi,'0');click(ok);check('positif' in page.locator('#papRenfoProgressionHorizonError').inner_text() and val('JSON.stringify(papRenfoState())')==before,'durée invalide refusée avec message')
        page.locator(hi).press('Escape');check(page.locator(hi).input_value()=='6','Échap restaure durée')
        fill(hi,'2');page.locator('#papRenfoProgressionUnit').select_option('mois');page.locator(hi).press('Enter');check(plan()['horizon']=={'valeur':2,'unite':'mois'},'Entrée confirme mois')
        targets=plan()['seances'][0]['cibles'];click(hi);click('#papRenfoHorizonClear')
        check(plan()['horizon'] is None and plan()['seances'][0]['cibles']==targets and page.locator(hi).input_value()=='','Effacer durée seule conserve cibles')
        check('effacée' in page.locator(feedback).inner_text(),'feedback effacement')
        fill(hi,'6');click(ok);check(plan()['horizon']['valeur']==6,'durée rééditable')
        click('#papRenfoProgressionModeDetaille');check(page.locator(hi).input_value()=='6','horizon partagé deux sous-modes')
        click('#papRenfoProgressionModeRapide')
        # Tester le cas de largeur intermédiaire montré par les captures Safari.
        if width==1180:page.set_viewport_size({'width':900,'height':850})
        dur=field('#papRenfoDuration');open_field(dur);inp=target(dur);actions=slot(dur).locator('.pv-progression-actions')
        geo=inp.evaluate('e=>({width:e.getBoundingClientRect().width,padding:getComputedStyle(e).paddingRight,y:e.getBoundingClientRect().y})')
        check(geo['width']<=65 and geo['padding']=='8px','champ numérique compact et espacement chevrons')
        if width==1180:check(abs(geo['y']+15-(actions.bounding_box()['y']+actions.bounding_box()['height']/2))<=3,'OK Effacer Fermer sur même ligne à 900px')
        action(dur,'cancel')
        if width==1180:page.set_viewport_size({'width':1180,'height':850})
        # Le clic bas ne doit pas renvoyer à la barre haute.
        click(bottom[1]);check(page.locator(bottom[1]).evaluate('e=>document.activeElement===e'),'focus conservé en bas Détaillée')
        check(val('(()=>{const r=document.querySelector("#papRenfoBottomViews").getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight+2})()'),'barre basse visible après changement')
        click(bottom[2]);check(page.locator(bottom[2]).evaluate('e=>document.activeElement===e'),'focus conservé en bas Progressif')
        click(bottom[0]);check(page.locator('#papRenfoShowSummary').evaluate('e=>document.activeElement===e'),'repli vers fin Synthétique')
        check(not errs,'aucune exception JS')
        page.close()
    browser.close();print(f'{n} contrôles OK',flush=True)
