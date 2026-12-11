"""7.10c-3b-2b — géométrie et préservation de l'éditeur individuel."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import re, os, json
root=Path(__file__).resolve().parents[1]
p=root/'medecin/generateur-crc/index.html'; html=p.read_text()
html=re.sub(r'<script src="([^"]+)"></script>',lambda m:'' if m[1].startswith('https://') else '<script>'+(p.parent/m[1]).read_text()+'</script>',html)
html=re.sub(r'<link[^>]*href="../../css/style-global.css"[^>]*>',lambda m:'<style>'+(root/'css/style-global.css').read_text()+'</style>',html)
caps=Path(os.environ.get('PAP_CAPTURE_DIR','/tmp/sm2bcomp'));caps.mkdir(parents=True,exist_ok=True)
baseline=os.environ.get('PAP_MEASURE_BASE')=='1';n=0;measure=[]
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox'])
    for w in [814,740,686,650,390,320]:
        page=browser.new_page(viewport={'width':w,'height':1000},has_touch=w<=390,is_mobile=w<=390);errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)));page.on('dialog',lambda d:d.accept());page.route('**/*',lambda r:r.abort());page.set_content(html,wait_until='domcontentloaded',timeout=20000);page.set_default_timeout(5000)
        L=page.locator;E=page.evaluate
        def check(cond,label):
            global n
            assert cond,f'{w}: {label}; JS {errors}';n+=1;print('OK',w,label,flush=True)
        def sm(id):return L('#papSouplesse'+id)
        def click(id):sm(id).click()
        def field(k):return ed.locator(f'[data-pap-sm-individual="{k}"]')
        def fill(el,v):
            el.scroll_into_view_if_needed()
            if el.evaluate('e=>e.readOnly'):
                el.click();L('#papRenfoSuggestionPortal [data-pap-manual]').click()
            el.fill(str(v));el.blur()
        def state():return E('papSouplesseState().seances[0].exercices[0].dosage')
        def geo():return ed.evaluate('''e=>{const b=e.getBoundingClientRect();const fields=[...e.querySelectorAll(':scope>.pv-field')].map(f=>{const r=f.getBoundingClientRect(),l=f.querySelector(':scope>label'),c=f.querySelector(':scope>input,:scope>select,:scope>textarea,:scope>.pv-dose-time');const cr=c.getBoundingClientRect();return {key:f.querySelector('[data-pap-sm-individual]').dataset.papSmIndividual,x:r.x,y:r.y,w:r.width,h:r.height,controlY:cr.y,controlH:cr.height,controlW:cr.width,label:l.textContent};});return {width:b.width,height:b.height,rows:[...new Set(fields.map(f=>Math.round(f.y)))].length,fields,overflow:e.scrollWidth>e.clientWidth+1,notes:fields.find(f=>f.key==='note').controlH}}''')
        click('DetailToggle');L('#papSouplesseExerciseLibrary [data-pap-exercise-id="SM-02"]').check();click('ToggleSelected');row=sm('SelectedList').locator('[data-sm-occurrence]').first;row.locator('[data-sm-ex-action="adapt"]').click();ed=row.locator('.pv-dose-editor')
        g=geo();measure.append({'width':w,'normal':g})
        print('GEOMETRY',w,g['width'],g['height'],g['rows'],g['notes'],flush=True)
        if w in [814,686,390,320]:row.screenshot(path=str(caps/f'normal_{w}.png'))
        if baseline:page.close();continue
        check(field('effort').count()==0,'aucun champ de tolérance individuel')
        check(sm('Tolerance').is_visible(),'tolérance séance conservée')
        check(g['rows']==3 if w>=650 else g['rows']>=3,'3 lignes bureau, repli mobile')
        check(g['notes']==36,'notes compactes 36 px')
        check(not g['overflow'] and all(f['controlW']>0 and f['controlW']<=f['w']+1 for f in g['fields']),'aucun débordement des champs')
        check(all(f['controlH']==36 for f in g['fields']),'hauteurs de champs homogènes')
        check(ed.locator('.pv-dose-toolbar [data-sm-use-common]').is_visible() and ed.locator('[data-sm-overwrite]').is_visible(),'barre application et remplacement distincte')
        # Saisie effective et conservation après repli, passage D/G et retour.
        text='Consigne fictive longue : adapter le mouvement.\nDeuxième ligne intégralement conservée.'
        fill(field('note'),text);fill(field('variant'),'Variante fictive');fill(field('series'),2);fill(field('reps'),5);fill(field('timedDuration'),25);field('durationBasis').select_option('per_rep');fill(field('restSec'),0);fill(field('restRepsSec'),10)
        check(state()['note']==text and state()['rest']=='0' and state()['restReps']=='10','texte multiligne, zéro et dose conservés')
        field('side').select_option('both');check(field('timeSides').is_visible(),'bilatéral : organisation des côtés disponible')
        check(geo()['rows']==3 if w>=650 else not geo()['overflow'],'bilatéral compact ou repli naturel')
        field('side').select_option('separate');fill(field('rightReps'),3);fill(field('rightDuration'),12);fill(field('leftReps'),4);fill(field('leftDuration'),18);field('timeSides').select_option('each');split=geo();measure[-1]['split']=split
        check(split['rows']==4 if w>=650 else not split['overflow'],'D/G : ligne supplémentaire, sans perte de champs')
        check(state()['leftDuration']=='18' and state()['rightDuration']=='12' and state()['note']==text,'dosages D/G et notes indépendants')
        if w in [686,390]:row.screenshot(path=str(caps/f'split_{w}.png'))
        field('side').select_option('');check(field('reps').input_value()=='5' and field('timedDuration').input_value()=='25' and field('note').input_value()==text,'retour dose initiale et texte intacts')
        before=E('JSON.stringify(papSouplesseState())');row.locator('[data-sm-ex-action="adapt"]').click();row.locator('[data-sm-ex-action="adapt"]').click();check(E('JSON.stringify(papSouplesseState())')==before and field('note').input_value()==text,'repli/réouverture sans mutation')
        # Injection explicite d'une donnée historique fictive via l'API métier, pas de nouveau champ UI.
        E("()=>{const r=papSouplesseState(),s=r.seances[0];papSouplesseModifierExercice(r,s.id,s.exercices[0].occurrenceId,'effort','Tolérance fictive héritée');}")
        row.locator('[data-sm-ex-action="adapt"]').click();row.locator('[data-sm-ex-action="adapt"]').click()
        check(field('effort').count()==0 and 'Tolérance fictive héritée' in ed.locator('.pv-sm-ex-help').inner_text() and state()['effort']=='Tolérance fictive héritée','ancienne tolérance visible en lecture seule et préservée')
        fill(sm('Frequency'),2);fill(sm('Duration'),10);click('RetainSession');click('ShowSummary');t=sm('SummaryText').inner_text();check('Tolérance fictive héritée' in t and 'Deuxième ligne' in t,'projection historique et adaptations conservées')
        check(not errors,'aucune exception JS');page.close()
    browser.close()
(caps/'geometry.json').write_text(json.dumps(measure,ensure_ascii=False,indent=2));print(f'{n}/{n} contrôles 2b OK' if not baseline else 'Mesures base uniquement')
