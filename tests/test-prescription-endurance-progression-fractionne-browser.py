"""7.10b-3a : vrai générateur, cibles Continu, sans calendrier."""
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
    for w in [814,1360,740,390,320]:
        page=browser.new_page(viewport={'width':w,'height':1000},has_touch=w<500,is_mobile=w<500);errors=[];dialogs=[]
        page.on('pageerror',lambda e:errors.append(str(e)));page.on('dialog',lambda d:(dialogs.append(d.message),d.accept()));page.route('**/*',lambda r:r.abort());page.set_content(html,wait_until='domcontentloaded',timeout=20000);page.wait_for_timeout(200);page.set_default_timeout(4000)
        L=page.locator;E=page.evaluate
        def check(cond,label):
            global n
            assert cond,f'{w}: {label}; JS {errors}';n+=1;print('OK',w,label,flush=True)
        def click(s):L(s).click()
        def fill(s,v):
            e=L(s);e.scroll_into_view_if_needed()
            if e.evaluate('e=>e.readOnly'):
                e.click();
                L('#papRenfoSuggestionPortal [data-pap-manual]').click()
            e.fill(str(v));e.blur()
        snap=lambda:E('JSON.stringify(prescriptionModel.endurance)')
        initial=lambda:E('(()=>{const {progression,...initial}=prescriptionModel.endurance;return JSON.stringify(initial)})()')
        proj=lambda:E('JSON.stringify(papEnduranceProjeterPrescription(prescriptionModel.endurance))')
        plan=lambda:E('JSON.parse(JSON.stringify(prescriptionModel.endurance.progression||null))')
        renfo=E('JSON.stringify(prescriptionModel.renforcement)');s0=snap()
        click('#papEnduranceDetailToggle');click('[data-pe-action="modeEffort"][data-pe-value="fractionne"]')
        block=L('[data-pe-block-card]').first;bid=block.get_attribute('data-pe-block-card');prefix=f'[data-pe-block-card="{bid}"]'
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
        def anchor_click(s):
            el=L(s);el.evaluate('(e)=>{e.scrollIntoView({block:"center",behavior:"instant"})}');page.wait_for_timeout(120)
            b=el.bounding_box();x=b['x']+b['width']/2;y=b['y']+b['height']/2
            page.mouse.click(x,y);page.wait_for_timeout(150);after=el.bounding_box()
            check(abs(after['y']-b['y'])<=1.5,'ancrage du bouton '+s+f' ({after["y"]-b["y"]:.1f} px)')
        before=initial();anchor_click('#papEnduranceProgressionToggle')
        check(initial()==before,'navigation sans mutation initiale')
        check(L('#papEnduranceProgressif').is_visible(),'progressif ouvert')
        check(L('[data-pe-progression="series"]').is_visible() and L('[data-pe-progression="effort"]').is_visible(),'séries et effort avant compteurs')
        check(L('[data-pe-progression="recuperation"]').is_visible() and L('[data-pe-progression="intensiteRecup"]').is_visible() and L('[data-pe-progression="reposSeries"]').is_visible(),'récupérations accessibles à vide')
        check(L('[data-pe-progression="tours"]').count()==0 and 'Successif' in L('#papEnduranceProgressionBody').inner_text(),'successif par défaut')
        check(L('[data-pe-progression="duree"]').count()==0,'durée dérivée non éditable')
        if w>=740:
            label=L('#papEnduranceProgressionTop .pe-progress-steps label').bounding_box();field=L('[data-pe-progression="objectifPas"]').bounding_box();check(label['x']<field['x'] and abs((label['y']+label['height']/2)-(field['y']+field['height']/2))<=2,'pas : libellé à gauche')
        anchor_click('#papEnduranceDetailToggle');select(prefix+' [data-pe-field="organisation"]','circuit')
        fill('#pe-session-frequence',2);fill(prefix+' [data-pe-field="series"]',2);fill(prefix+' [data-pe-field="tours"]',2);fill(prefix+' [data-pe-field="repetitions"]',3)
        fill(prefix+' [data-pe-pair="effort"] [data-pap-time-part="sec"]',30)
        fill(prefix+' [data-pe-pair="recuperation"] [data-pap-time-part="sec"]',30)
        fill(prefix+' [data-pe-pair="reposSeries"] [data-pap-time-part="min"]',1)
        fill(prefix+' [data-pe-pair="reposTours"] [data-pap-time-part="min"]',2)
        click('[data-pe-action="ajouterBloc"]');b2=L('[data-pe-block-card]').nth(1).get_attribute('data-pe-block-card');prefix2=f'[data-pe-block-card="{b2}"]'
        select(prefix2+' [data-pe-field="format"]','fractionne');select(prefix2+' [data-pe-field="organisation"]','successifs')
        before=initial();projection=proj();anchor_click('#papEnduranceProgressionToggle')
        check(L('[data-pe-progression="effort"]').count()==2 and L('[data-pe-progression="tours"]').count()==1,'deux blocs et tours seulement circuit')
        check(L('[data-pe-progression="transition"]').count()==1,'transition évolutive')
        fill('#papEnduranceProgressionHorizon',6);click('#papEnduranceProgressionSetHorizon')
        def edit(k,bid=None,v=None,begin=None,parts=None):
            ref=(f'[data-pe-progression-bloc="{bid}"] ' if bid else '')+f'[data-pe-progression="{k}"]';click(ref);slot='#papEnduranceProgressif .pv-editor-active'
            if parts is not None:
                check(L(slot+' .pv-dose-time input').count()==2 and L(slot+' .pv-dose-time [data-pap-time-part="sec"]').get_attribute('placeholder')=='—','paires min/s dans éditeur')
                for part,num in zip(['min','sec'],parts):fill(slot+f' [data-pap-time-part="{part}"]',num)
            elif k in ['intensiteBloc','intensiteRecup']:L(slot+' .pv-progression-target-row select').select_option(v)
            else:fill(slot+' .pv-progression-target-row input',v)
            if begin:L(slot+' [data-pap-progression-debut]').select_option(str(begin))
            click(slot+' button[aria-label="Enregistrer la cible"]')
        edit('effort',bid,parts=(1,15),begin=3);edit('effort',b2,parts=(2,0));edit('intensiteBloc',bid,v='elevee',begin=4);edit('transition',parts=(0,30))
        cibles=plan()['seances'][0]['cibles'];check(len(cibles)==4,'quatre cibles indépendantes');check(cibles[0]['cible']==75 and cibles[0]['fenetre']=={'debut':3,'fin':6} and cibles[1]['cible']==120,'cibles temporelles et dates exactes');check(cibles[2]['semaineChangement']==4 and cibles[3]['cible']==30,'qualitatif daté et transition')
        check(initial()==before and proj()==projection,'S1 et projection initiale inchangées')
        check('Bloc 2 : Effort / rép.' in L('#papEnduranceProgressionStatus').inner_text(),'alerte bloc précisément identifié')
        click('#papEnduranceObjectifsSeuls');check('Objectifs retenus' in L('#papEnduranceProgressionStatus').inner_text(),'retenue objectifs seule')
        # Trois manques : intensité du premier bloc, effort du deuxième et transition.
        jump=L('#papEnduranceProgressionStatus div').filter(has_text='Bloc 2 : Effort / rép.').locator('button');jump.click()
        check(L('#papEnduranceDetail').is_visible(),'correction dans Détaillée')
        check(L(prefix2+' [data-pe-pair="effort"] [data-pe-progression-missing]').count()==2,'paire locale orange')
        fill(prefix2+' [data-pe-pair="effort"] [data-pap-time-part="sec"]',20);check(L('#papEnduranceDetail').is_visible(),'reste en Détaillée si autres manques')
        select(prefix+' [data-pe-field="intensiteBloc"]','moderee');fill('[data-pe-transition] [data-pap-time-part="sec"]',0)
        check(L('#papEnduranceProgressif').is_visible(),'retour à la dernière correction');check('À retenir' in L('#papEnduranceProgressionInfo').inner_text(),'retenue invalidée par correction de S1')
        check(L('[data-pe-progression="effort"]').count()==2,'cibles locales conservées')
        if w==814:L('#papEnduranceV1').screenshot(path='/tmp/3b_fractionne.png')
        check(E("(()=>{let h=document.getElementById('papEnduranceV1');return h.scrollWidth<=h.clientWidth+1})()"),'pas de débordement')
        check(L('#papEnduranceValidateSimple').is_enabled(),'calcul désormais disponible après correction des départs ciblés')
        check(E('JSON.stringify(prescriptionModel.renforcement)')==renfo,'Renforcement intact');check(not errors,'aucune exception JS');page.close()
    browser.close();print(f'{n}/{n} contrôles 3b OK')
