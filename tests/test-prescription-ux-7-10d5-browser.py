"""7.10d-5 : menus, compaction D, correction commune et visibilité calendrier. Scénarios fictifs.
PAP_MEASURE_ROOT permet une mesure en lecture seule sur le candidat précédent.
"""
from pathlib import Path
from playwright.sync_api import sync_playwright
import re,os,json
root=Path(os.environ.get('PAP_MEASURE_ROOT',Path(__file__).resolve().parents[1]));p=root/'medecin/generateur-crc/index.html';html=p.read_text()
html=re.sub(r'<script src="([^"]+)"></script>',lambda m:'' if m[1].startswith('https://') else '<script>'+(p.parent/m[1]).read_text()+'</script>',html)
html=re.sub(r'<link[^>]*href="../../css/style-global.css"[^>]*>',lambda m:'<style>'+(root/'css/style-global.css').read_text()+'</style>',html)
caps=Path(os.environ.get('PAP_CAPTURE_DIR','/tmp/pap5captures'));caps.mkdir(parents=True,exist_ok=True)
baseline=bool(os.environ.get('PAP_MEASURE_ROOT'));n=0;measures=[]
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox'])
    for w in [1054,814,686,390,320]:
        page=browser.new_page(viewport={'width':w,'height':1000},has_touch=w<=390,is_mobile=w<=390);errors=[];page.on('pageerror',lambda e:errors.append(str(e)));page.on('dialog',lambda d:d.accept());page.route('**/*',lambda r:r.abort());page.set_content(html,wait_until='domcontentloaded',timeout=20000);page.set_default_timeout(6000)
        L=page.locator;E=page.evaluate
        def check(cond,label):
            global n
            if baseline:return
            assert cond,f'{w}: {label}; JS {errors}';n+=1;print('OK',w,label,flush=True)
        def pick(el,v):
            el.scroll_into_view_if_needed();el.click();L('#papRenfoSuggestionPortal').get_by_role('button',name=str(v),exact=True).click()
        def geo(ed):return ed.evaluate('''e=>{let b=e.getBoundingClientRect();const fields=[...e.querySelectorAll(':scope>.pv-field:not(.pv-dose-wide)')].filter(x=>x.getClientRects().length).map(f=>{let r=f.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height,right:r.right};});return {width:b.width,height:b.height,rows:[...new Set(fields.map(f=>Math.round(f.y)))].length,overflow:e.scrollWidth>e.clientWidth+1,fields};}''')
        # Renforcement zones S, même composant de choix multiples, sans case vide visible.
        r=lambda suffix:L('#papRenfo'+suffix)
        r('ZonesToggle').click();b=r('ZonesMenu').locator('[data-pap-zone-compact="MI"]');check(b.locator('span').evaluate('e=>getComputedStyle(e).visibility')=='hidden','Renfo zone non choisie sans case visible');b.click();check(b.get_attribute('aria-pressed')=='true' and b.locator('span').evaluate('e=>getComputedStyle(e).visibility')=='visible','Renfo choix toujours visible');page.keyboard.press('Escape')
        # Fixtures métier explicites : deux exercices, séries volontairement non renseignées.
        E("""()=>{const r=prescriptionModel.renforcement,s=r.seances[0],v=x=>({source:'seance',valeur:String(x)});papRenfoModifierSeance(r,s.id,{frequence:v(2),organisation:{format:'classique',restEx:'0'},exercices:['RM-01','RM-02'].map(id=>({id,dosage:{mode:'dyn_duree',timedDuration:'20',rest:'0'}}))});}""")
        r('DetailToggle').click();r('SessionTabs').locator('[data-pap-session-id]').first.click();r('ToggleSelected').click() if r('SelectedList').is_hidden() else None;r('ExpandAll').click();ed=r('SelectedList').locator('.pv-dose-editor').first;g=geo(ed);measures.append({'width':w,'component':'R','geometry':g});print('GEOM',w,'R',g['height'],g['rows'],flush=True);check(not g['overflow'],'Renfo détails sans débordement')
        if w in [1054,686]:ed.screenshot(path=str(caps/f'R_D_{w}.png'))
        if not baseline:
            link=r('DurationReport').get_by_role('button',name='Séries — dosage commun (puis appliquer)');check(link.is_visible(),'Renfo lien séries commun');before=E('JSON.stringify(prescriptionModel.renforcement)');link.click();check(r('CommonSeries').evaluate('e=>document.activeElement===e') and E('JSON.stringify(prescriptionModel.renforcement)')==before,'Renfo lien sans mutation');check(r('CommonSeries').get_attribute('data-sm-duration-mark') is not None,'Renfo marque commun');pick(r('CommonSeries'),2);check(r('CommonSeries').get_attribute('data-sm-duration-mark') is None,'Renfo marque retirée après saisie');r('ApplyCommon').click();check(E('prescriptionModel.renforcement.seances[0].exercices.every(e=>String(e.dosage.series)==="2")'),'Renfo séries appliquées explicitement')
        for prefix,kind,ids in [('papSouplesse','SM',['SM-02','SM-03']),('papEquilibre','EQ',['EQ-1-1','EQ-1-2'])]:
            sm=lambda suffix:L('#'+prefix+suffix);state=prefix+'State()';host=sm('V1')
            E('''([prefix,ids])=>{const r=window[prefix+'State'](),s=r.seances[0];window[prefix+'Modifier'](r,'frequence','2',s.id);for(const id of ids){const e=window[prefix+'AjouterExercice'](r,s.id,id);for(const [k,v] of Object.entries({reps:'4',timedDuration:'15',durationBasis:'per_rep',rest:'0',restReps:'0'}))papSouplesseModifierExercice(r,s.id,e.occurrenceId,k,v);}papSouplesseModifierDosage(r,s.id,'TransitionSec','0');}''',[prefix,ids])
            sm('DetailToggle').click();sm('ToggleSelected').click() if sm('SelectedList').is_hidden() else None;sm('ExpandAll').click();ed=sm('SelectedList').locator('.pv-dose-editor').first;g=geo(ed);measures.append({'width':w,'component':kind,'geometry':g});print('GEOM',w,kind,g['height'],g['rows'],flush=True);check(not g['overflow'],kind+' détails sans débordement')
            if kind=='EQ' and w>=686:check(all(max(f['right'] for f in g['fields'] if abs(f['y']-y)<1)-min(f['x'] for f in g['fields'] if abs(f['y']-y)<1)>g['width']-20 for y in set(f['y'] for f in g['fields'])),'EQ toutes les lignes utilisent la largeur')
            if w in [1054,686]:ed.screenshot(path=str(caps/f'{kind}_D_{w}.png'))
            if baseline:continue
            link=sm('DurationReport').get_by_role('button',name='Séries — dosage commun (puis appliquer)');check(link.is_visible(),kind+' lien commun proposé pour deux séries manquantes');check(sm('DurationReport').locator('[data-sm-duration-jump]').count()>=3,kind+' liens individuels conservés');before=E('JSON.stringify('+state+')');link.click();common=host.locator('[data-pap-sm-dose="Series"]');check(common.evaluate('e=>e===document.activeElement') and E('JSON.stringify('+state+')')==before,kind+' accès direct sans mutation');check(common.get_attribute('data-sm-duration-mark') is not None,kind+' marque commune orange');pick(common,2);check(common.get_attribute('data-sm-duration-mark') is None,kind+' retrait ciblé du marquage');sm('ApplyCommon').click();check(E(state+'.seances[0].exercices.every(e=>e.dosage.series==="2")'),kind+' dosage commun explicite');check(not link.is_visible(),kind+' lien inutile retiré après correction')
            # Progression réelle avec deux exercices, source calculée, cibles quantitatives.
            sm('RetainSession').click();check(E(state+'.seances[0].statut')=='retenue',kind+' source retenue')
            sm('ProgressionToggle').click();pick(sm('ProgressionHorizon'),6);sm('ProgressionSetHorizon').click();sm('ExpandAll').click();target=host.locator('[data-sm-p-target="exercice.reps"]:visible').last;target.click();slot=L('#'+target.get_attribute('aria-controls'));inp=slot.locator('input[type=number]').first;portal=L('#papRenfoSuggestionPortal');check(portal.is_visible(),kind+' menu cible visible')
            def proximity():return E('''([id])=>{const a=document.querySelector('#'+id+' input[type=number]').getBoundingClientRect(),b=document.querySelector('#papRenfoSuggestionPortal').getBoundingClientRect();return {gap:Math.min(Math.abs(a.bottom-b.top),Math.abs(a.top-b.bottom),Math.abs(a.right-b.left),Math.abs(a.left-b.right)),inside:b.top>=-1&&b.bottom<=innerHeight+1&&b.left>=-1&&b.right<=innerWidth+1,a:{top:a.top,bottom:a.bottom,left:a.left,right:a.right},b:{top:b.top,bottom:b.bottom,left:b.left,right:b.right}};}''',[target.get_attribute('aria-controls')])
            for pos in [220,760]:
                inp.evaluate('(e,y)=>window.scrollBy(0,e.getBoundingClientRect().top-y)',pos);page.wait_for_timeout(70)
                if not portal.is_visible():inp.click()
                g2=proximity();print('MENU',w,kind,pos,g2,flush=True);check(g2['inside'] and g2['gap']<=14,kind+' menu proche et dans écran '+str(pos))
            if w==686:page.screenshot(path=str(caps/f'{kind}_menu_proche.png'))
            portal.get_by_role('button',name='6',exact=True).click();slot.get_by_role('button',name='Enregistrer la cible').click();sm('ProgressionCalculate').click();prev=sm('ProgressionPreview');show=sm('ProgressionShowCalendar');check(prev.is_visible() and show.is_hidden(),kind+' calendrier visible sans bouton Afficher');before=E('JSON.stringify('+state+')');prev.get_by_role('button',name='▴ Masquer',exact=True).click();check(prev.is_hidden() and show.is_visible() and E('JSON.stringify('+state+')')==before,kind+' masquer sans mutation, commande restaurée');show.click();check(prev.is_visible() and show.is_hidden() and E('JSON.stringify('+state+')')==before,kind+' réafficher sans recalcul');prev.locator('[data-sm-calendar-retain]').click();check(show.is_hidden() and prev.is_visible(),kind+' retenue ne restaure pas bouton Afficher');check(prev.locator('tr.pv-calendar-week-row').count()==6,kind+' six semaines continues');
            if w==686:prev.screenshot(path=str(caps/f'{kind}_calendrier.png'))
            sm('BottomDetail').click();sm('ProgressionToggle').click();check(show.is_visible() and prev.is_hidden(),kind+' retour P, commande disponible');show.click();check(show.is_hidden() and prev.is_visible(),kind+' réaffichage retenu');sm('BottomDetail').click()
        check(not errors,'aucune exception JS');page.close()
    browser.close()
(caps/'geometry.json').write_text(json.dumps(measures,ensure_ascii=False,indent=2));print(f'{n}/{n} contrôles 7.10d-5 OK' if not baseline else 'Mesures base uniquement')
