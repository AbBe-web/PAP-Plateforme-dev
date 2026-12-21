"""7.10d-5c: actual vs common doses, compact read-only rows and review UX."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import re, os
root=Path(__file__).resolve().parents[1];p=root/'medecin/generateur-crc/index.html';html=p.read_text()
html=re.sub(r'<script src="([^"]+)"></script>',lambda m:'' if m[1].startswith('https://') else '<script>'+(p.parent/m[1]).read_text()+'</script>',html)
html=re.sub(r'<link[^>]*href="../../css/style-global.css"[^>]*>',lambda m:'<style>'+(root/'css/style-global.css').read_text()+'</style>',html)
caps=Path(os.environ.get('PAP_CAPTURE_DIR','/tmp/pap5c_caps'));caps.mkdir(parents=True,exist_ok=True)
n=0
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox'])
    for w in map(int,os.getenv('PAP_TEST_WIDTHS','1180,1054,814,740,686,650,390,320').split(',')):
        page=browser.new_page(viewport={'width':w,'height':1000},has_touch=w<=390,is_mobile=w<=390);errors=[];page.on('pageerror',lambda e:errors.append(str(e)));page.on('dialog',lambda d:d.accept());page.route('**/*',lambda r:r.abort());page.set_content(html,wait_until='domcontentloaded',timeout=20000);page.set_default_timeout(5000)
        L=page.locator;E=page.evaluate
        def check(cond,label):
            global n
            assert cond,f'{w}: {label}; JS {errors}';n+=1;print('OK',w,label,flush=True)
        def fill(el,v):
            el.scroll_into_view_if_needed()
            if el.evaluate('e=>e.readOnly'):
                el.click();L('#papRenfoSuggestionPortal [data-pap-manual]').click()
            el.fill(str(v));el.blur()
        for prefix,kind,ids in [('papSouplesse','SM',['SM-02','SM-03']),('papEquilibre','EQ',['EQ-1-1','EQ-1-2'])]:
            sm=lambda suffix:L('#'+prefix+suffix);state=prefix+'State()';host=sm('V1');dose=lambda k:host.locator(f'[data-pap-sm-dose="{k}"]')
            E('''([prefix,ids])=>{const r=window[prefix+'State'](),s=r.seances[0];window[prefix+'Modifier'](r,'frequence','2',s.id);for(let i=0;i<ids.length;i++){const e=window[prefix+'AjouterExercice'](r,s.id,ids[i]);for(const [k,v] of Object.entries({series:String(i+2),reps:String(i+3),timedDuration:'15',durationBasis:'per_rep',rest:'0',restReps:'0'}))papSouplesseModifierExercice(r,s.id,e.occurrenceId,k,v);}papSouplesseModifierDosage(r,s.id,'TransitionSec','0');}''',[prefix,ids])
            sm('DetailToggle').click();fill(dose('Series'),2);fill(dose('Reps'),2);sm('ApplyCommon').click();check(E(state+'.seances[0].exercices.map(e=>e.dosage.series+"/"+e.dosage.reps).join(",")')=='2/3,3/4',kind+' : valeurs personnalisées protégées')
            check('Aucune valeur modifiée.' in sm('DoseStatus').inner_text() and 'protégée' in sm('DoseStatus').inner_text(),kind+' : retour explicite sur valeurs individuelles protégées');check(not sm('ApplyCommon').evaluate('e=>e.classList.contains("pv-dosage-applied")'),kind+' : pas de faux vert sans application effective')
            fill(sm('Duration'),10)
            before=E('JSON.stringify('+state+'.seances)');sm('ProgressionToggle').click();check('10 min' in sm('ProgressionSource').inner_text() and 'arbitrer en Détaillée' in sm('ProgressionSource').inner_text(),kind+' : durée saisie et calculée distinguées avant arbitrage');series=host.locator('[data-sm-p-group="series"]');reps=host.locator('[data-sm-p-group="reps"]')
            check(series.locator('.pv-progression-start').inner_text()=='2 / 3' and reps.locator('.pv-progression-start').inner_text()=='3 / 4',kind+' : valeurs réelles distinctes affichées')
            check('pas le gabarit commun' in host.locator('.pv-sm-collective-explanation').inner_text(),kind+' : distinction visible')
            summaries=sm('SelectedList').locator('[data-sm-p-quick-summary]');check(summaries.count()==2 and summaries.nth(0).is_visible() and 'Sér. 2 · Rép. 3' in summaries.nth(0).inner_text() and 'Sér. 3 · Rép. 4' in summaries.nth(1).inner_text(),kind+' : résumés visibles repliés')
            check(sm('SelectedList').locator('.pv-dose-editor:visible').count()==0,kind+' : détails repliés')
            check(E('JSON.stringify('+state+'.seances)')==before,kind+' : aucune mutation D/P')
            series.click();slot=L('#'+series.get_attribute('aria-controls'));check(' : 2' in slot.locator('.pv-sm-collective-picks').inner_text() and ' : 3' in slot.locator('.pv-sm-collective-picks').inner_text(),kind+' : départ par exercice dans éditeur');page.keyboard.press('Escape')
            if slot.is_visible():slot.get_by_role('button',name='Fermer').click()
            sm('BottomDetail').click();sm('ToggleSelected').click() if sm('SelectedList').is_hidden() else None;sm('ExpandAll').click();ed=sm('SelectedList').locator('.pv-dose-editor').nth(1);fill(ed.locator('[data-pap-sm-individual="series"]'),'');sm('ProgressionToggle').click();check(series.locator('.pv-progression-start').inner_text()=='2 · incomplet',kind+' : manque distinct des valeurs différentes');check('10 min' in sm('ProgressionSource').inner_text() and 'retenir la séance' in sm('ProgressionSource').inner_text(),kind+' : durée saisie non retenue explicitée')
            check('Sér. —' in summaries.nth(1).inner_text(),kind+' : exercice manquant identifiable');check(sm('HideSelectedBottom').evaluate('e=>{const c=getComputedStyle(e);return c.fontSize==="11px"&&c.borderTopLeftRadius==="7px"&&c.backgroundColor==="rgb(248, 250, 252)"}'),kind+' : style Masquer bas')
            review=sm('ProgressionReview');check(review.is_visible() and review.locator('.pv-sm-review-line').count()>0,kind+' : revue visible');check(review.locator('.pv-sm-review-actions button').first.evaluate('e=>getComputedStyle(e).borderTopLeftRadius==="4px"'),kind+' : boutons compacts')
            if w in [1054,390]:sm('SelectedPanel').screenshot(path=str(caps/f'{kind}_P_{w}.png'));review.screenshot(path=str(caps/f'{kind}_review_{w}.png'))
            sm('HideSelectedBottom').click();check(sm('SelectedList').is_hidden(),kind+' : Masquer bas fonctionnel');sm('BottomDetail').click()
        r=lambda suffix:L('#papRenfo'+suffix)
        E("""()=>{const r=prescriptionModel.renforcement,s=r.seances[0],v=x=>({source:'seance',valeur:String(x)});papRenfoModifierSeance(r,s.id,{frequence:v(2),organisation:{format:'classique',restEx:'0'},exercices:[{id:'RM-04',dosage:{mode:'dyn',series:'2',reps:'3',repDuration:'3',rest:'20',restReps:'15',side:'Les deux'}}]});}""")
        r('DetailToggle').click();r('SessionTabs').locator('[data-pap-session-id]').first.click();r('ToggleSelected').click() if r('SelectedList').is_hidden() else None;r('ExpandAll').click();ed=r('SelectedList').locator('.pv-dose-editor').first
        note=ed.locator('.pv-renfo-variant-note');actions=ed.locator('.pv-renfo-exercise-actions');check(note.is_visible() and 'Marche basse' in note.inner_text() and actions.is_visible(), 'R : texte variantes et commandes conservés')
        g=ed.evaluate('''e=>{const a=e.querySelector('.pv-renfo-variant-note').getBoundingClientRect(),b=e.querySelector('.pv-renfo-exercise-actions').getBoundingClientRect(),r=e.getBoundingClientRect();return {same:Math.min(a.bottom,b.bottom)>Math.max(a.top,b.top),inside:a.left>=r.left&&a.right<=r.right+1&&b.right<=r.right+1,overflow:e.scrollWidth>e.clientWidth+1}}''');check(g['inside'] and not g['overflow'],'R : pied sans débordement')
        if w>=1054:check(g['same'],'R : variantes et commandes même ligne')
        if w in [1054,390]:ed.screenshot(path=str(caps/f'R_{w}.png'))
        check(not errors,'aucune exception JS');page.close()
    browser.close()
print(f'{n}/{n} contrôles 7.10d-5c OK')
