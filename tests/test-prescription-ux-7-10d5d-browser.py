"""7.10d-5d: group review after actual changes and explicit collective replacement."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import re, os
root=Path(__file__).resolve().parents[1];p=root/'medecin/generateur-crc/index.html';html=p.read_text()
html=re.sub(r'<script src="([^"]+)"></script>',lambda m:'' if m[1].startswith('https://') else '<script>'+(p.parent/m[1]).read_text()+'</script>',html)
html=re.sub(r'<link[^>]*href="../../css/style-global.css"[^>]*>',lambda m:'<style>'+(root/'css/style-global.css').read_text()+'</style>',html)
caps=Path(os.environ.get('PAP_CAPTURE_DIR','/tmp/pap5d_caps'));caps.mkdir(parents=True,exist_ok=True)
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
        for prefix,kind,ids in [('papSouplesse','SM',['SM-02','SM-03']),('papEquilibre','EQ',['EQ-2-1','EQ-3-3'])]:
            sm=lambda suffix:L('#'+prefix+suffix);state=prefix+'State()';host=sm('V1')
            E('''([prefix,ids])=>{const r=window[prefix+'State'](),s=r.seances[0];window[prefix+'Modifier'](r,'frequence','2',s.id);window[prefix+'Modifier'](r,'duree','10',s.id);for(const id of ids){const e=window[prefix+'AjouterExercice'](r,s.id,id);for(const [k,v] of Object.entries({series:'2',reps:'3',timedDuration:'15',durationBasis:'per_rep',rest:'0',restReps:'0'}))papSouplesseModifierExercice(r,s.id,e.occurrenceId,k,v);}papSouplesseModifierDosage(r,s.id,'TransitionSec','0');papSouplesseArbitrerDuree(r,s.id,'calculee');if(!window[prefix+'Retenir'](r,s.id).ok)throw Error('fixture initiale');papSouplesseProgressionEnregistrerHorizon(r,s.id,{valeur:6,unite:'semaines'});const refs=[{seanceId:s.id,parametre:'seance.frequence'},...['series','reps'].flatMap(k=>s.exercices.map(e=>({seanceId:s.id,occurrenceId:e.occurrenceId,parametre:'exercice.'+k})))];for(const [i,ref] of refs.entries())papSouplesseProgressionModifierCible(r,ref,i?5:3,i===1?3:2);if(!papSouplesseProgressionCalculerPlan(r).ok)throw Error('fixture plan');papSouplesseProgressionRetenirCalendrier(r,s.id); }''',[prefix,ids])
            sm('DetailToggle').click();sm('ProgressionToggle').click();series=host.locator('[data-sm-p-group="series"]');before=E('JSON.stringify('+state+')');series.click();slot=L('#'+series.get_attribute('aria-controls'));portal=L('#papRenfoSuggestionPortal')
            # Target already exists; explicitly allow replacing but select nothing yet.
            fill(slot.get_by_role('spinbutton',name='Cible collective'),4)
            replace=slot.get_by_text('Autoriser le remplacement des cibles existantes',exact=True).locator('..').locator('input');picks=slot.locator('.pv-sm-collective-picks');save=slot.get_by_role('button',name='Enregistrer les cibles collectives');allbox=slot.locator('[data-pap-collective-all]')
            check(save.is_disabled() and picks.locator('input:disabled').count()==2,kind+' : cibles existantes protégées par défaut')
            replace.check();check(save.is_disabled() and picks.locator('input:checked').count()==0 and 'Sélectionner les exercices concernés' in slot.inner_text(),kind+' : autorisation distincte de sélection, motif OK visible')
            check(E('JSON.stringify('+state+')')==before,kind+' : aucun changement sur autorisation')
            check(picks.evaluate('e=>e.scrollWidth<=e.clientWidth+1&&[...e.querySelectorAll("label>span")].every(x=>x.scrollWidth<=x.clientWidth+1)'),kind+' : noms longs sans défilement horizontal')
            allbox.check();check(picks.locator('input:checked').count()==2 and save.is_enabled() and '2 cible(s) existante(s)' in slot.inner_text(),kind+' : tout sélectionner, remplacement explicite')
            check(E('JSON.stringify('+state+')')==before,kind+' : sélection sans mutation')
            if w in [1054,390]:slot.screenshot(path=str(caps/f'{kind}_collectif_{w}.png'))
            picks.locator('input').nth(1).uncheck();check(allbox.evaluate('e=>e.indeterminate'),kind+' : sélection partielle visible');save.click()
            check(E('''prefix=>{const r=window[prefix+'State']();return papSouplesseProgressionQ(r,r.seances[0].id).cibles.filter(c=>c.reference.parametre==='exercice.series').map(c=>c.cible).join(',')}''',prefix)=='4,5',kind+' : seule cible sélectionnée modifiée')
            # Modify actual starting doses in Detailed, not targets or common template.
            sm('BottomDetail').click();fill(sm('Frequency'),3)
            if sm('SelectedList').is_hidden():sm('ToggleSelected').click()
            sm('ExpandAll').click();cards=sm('SelectedList').locator('.pv-dose-editor')
            for i in range(2):
                fill(cards.nth(i).locator('[data-pap-sm-individual="series"]'),3);fill(cards.nth(i).locator('[data-pap-sm-individual="reps"]'),4)
            b=sm('DurationReport').locator('[data-sm-arbitrage="accepter"]');
            if b.is_visible():b.click()
            sm('RetainSession').click();sm('ProgressionToggle').click();review=sm('ProgressionReview');group=review.locator('[data-sm-reexamen]');check(group.count()==1 and '5 cibles' in group.locator('summary').inner_text() and not group.evaluate('e=>e.open'),kind+' : cinq cibles regroupées et repliées')
            snap=E('JSON.stringify('+state+')');group.locator('summary').click();rows=group.locator('.pv-sm-reexamen-row');check(rows.count()==5 and 'Ancien départ' in group.inner_text() and 'Départ actuel' in group.inner_text() and 'Cible' in group.inner_text(),kind+' : comparaison cinq départs/cibles accessible')
            check(rows.first.locator('.pv-sm-reexamen-value strong').all_inner_texts()==['2','3','3'],kind+' : anciennes et nouvelles valeurs exactes')
            check(group.locator('[data-sm-reexamen-pick]:disabled').count()==0,kind+' : cinq cibles numériques compatibles')
            check(group.evaluate('e=>e.scrollWidth<=e.clientWidth+1'),kind+' : revue sans débordement')
            if w in [1054,390]:group.screenshot(path=str(caps/f'{kind}_revue_{w}.png'))
            confirm=group.get_by_role('button',name='Conserver les cibles sélectionnées');check(confirm.is_disabled(),kind+' : aucune conservation implicite');check(confirm.evaluate('e=>getComputedStyle(e).backgroundColor==="rgb(242, 243, 244)"'),kind+' : commande désactivée visuellement distincte');group.get_by_text('Tout sélectionner (compatibles)',exact=True).locator('..').locator('input').check();check(confirm.is_enabled(),kind+' : confirmation groupée disponible')
            check(E('JSON.stringify('+state+')')==snap,kind+' : réexamen en lecture seule avant confirmation')
            initial=E('JSON.stringify('+state+'.seances)');confirm.click();check(group.count()==0 and 'Calendrier à recalculer puis valider' in sm('ProgressionStatus').inner_text(),kind+' : cinq cibles conservées en une action')
            check(E('JSON.stringify('+state+'.seances)')==initial and not sm('ProgressionPreview').is_visible(),kind+' : départ intact, aucun calcul automatique')
            check(E('''prefix=>{const r=window[prefix+'State'](),id=r.seances[0].id;return papSouplesseProgressionQ(r,id).cibles.every(c=>papSouplesseProgressionCibleActuelle(r,c))&&!papSouplesseProgressionObjectifsActuels(r,id)}''',prefix),kind+' : signatures actuelles mais objectifs non retenus')
            sm('ProgressionCalculate').click();check(sm('ProgressionPreview').is_hidden(),kind+' : tableau replié après calcul');sm('ProgressionShowCalendar').click();check(sm('ProgressionPreview').is_visible() and sm('ProgressionPreview').locator('tr.pv-calendar-week-row').count()==6,kind+' : recalcul explicite possible')
            check(not E('''prefix=>{const r=window[prefix+'State']();return papSouplesseProgressionLireCalendrier(r,r.seances[0].id).retenu}''',prefix),kind+' : calendrier non validé implicitement')
            sm('ProgressionPreview').locator('[data-sm-calendar-retain]').click();check('Plan progressif validé' in sm('ProgressionCalculate').inner_text(),kind+' : validation explicite effective')
            sm('BottomDetail').click()
        check(not errors,'aucune exception JS');page.close()
    browser.close()
print(f'{n}/{n} contrôles 7.10d-5d OK')
