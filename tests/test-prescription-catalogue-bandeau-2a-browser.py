"""7.10c-3b-2a : bandeau commun Renfo/Souplesse, gestes réels et géométrie."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import re,os,json
root=Path(__file__).resolve().parents[1];p=root/'medecin/generateur-crc/index.html';html=p.read_text()
html=re.sub(r'<script src="([^"]+)"></script>',lambda m:'' if m[1].startswith('https://') else '<script>'+(p.parent/m[1]).read_text()+'</script>',html)
html=re.sub(r'<link[^>]*href="../../css/style-global.css"[^>]*>',lambda m:'<style>'+(root/'css/style-global.css').read_text()+'</style>',html)
caps=Path(os.environ.get('PAP_CAPTURE_DIR','/tmp/pap-catalogue-2a'));caps.mkdir(parents=True,exist_ok=True)
n=0
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox'])
    for w in [814,740,686,650,390,320]:
        page=browser.new_page(viewport={'width':w,'height':1000},has_touch=w<=390,is_mobile=w<=390);errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)));page.on('dialog',lambda d:d.accept());page.route('**/*',lambda r:r.abort());page.set_content(html,wait_until='domcontentloaded',timeout=20000);page.wait_for_timeout(120);page.set_default_timeout(5000)
        L=page.locator;E=page.evaluate
        def check(cond,label):
            global n
            assert cond,f'{w}: {label}; JS {errors}';n+=1;print('OK',w,label,flush=True)
        def fill(el,v):
            if el.evaluate('e=>e.readOnly'):
                el.click();L('#papRenfoSuggestionPortal [data-pap-manual]').click()
            el.fill(str(v));el.blur()
        for prefix,kind in [('papRenfo','renforcement'),('papSouplesse','souplesse')]:
            def el(id):return L('#'+prefix+id)
            def click(id):el(id).click()
            def snap():return E('k=>JSON.stringify(prescriptionModel[k])',kind)
            def count():return E('k=>prescriptionModel[k].seances[0].exercices.length',kind)
            click('DetailToggle')
            panel=el('ExercisePanel');head=panel.locator('.pv-catalog-commandbar');info=panel.locator('.pv-catalog-context');help_btn=info.locator('button');hint=el('ExerciseHint')
            controls=[el(i) for i in ['ExerciseHeadingToggle','ToggleExerciseChoice','PresetCatalogue','ToggleCatalog','ResetExercises']]
            check(all(x.is_visible() for x in controls) and help_btn.is_visible(),kind+' : commandes visibles')
            check(el('PresetCatalogue').inner_text()=='Ajouter un programme type' and el('ToggleCatalog').inner_text()=='Afficher le catalogue',kind+' : libellés validés')
            def boxes():return [x.bounding_box() for x in controls]
            def same_line(bs):return max(b['y'] for b in bs)<min(b['y']+b['height'] for b in bs)
            bs=boxes();hb=help_btn.bounding_box();ib=hint.bounding_box();pb=panel.bounding_box()
            if w>=740:check(same_line(bs),kind+' : 5 commandes sur une ligne')
            check(same_line(bs[:2]),kind+' : titre et Masquer ensemble')
            check(all(b['x']>=pb['x']-1 and b['x']+b['width']<=pb['x']+pb['width']+1 for b in bs+[hb,ib]),kind+' : aucun débordement')
            check(abs(hb['y']-ib['y'])<2 and hb['x']+hb['width']<=ib['x']+1 and hb['y']>=max(b['y']+b['height'] for b in bs),kind+' : i à côté du texte explicatif, sous les commandes')
            print('GEOMETRIE',w,kind,json.dumps({'ligne_unique':same_line(bs),'hauteur_bandeau':head.bounding_box()['height'],'hauteur_contexte':info.bounding_box()['height'],'largeur_cadre':pb['width']}),flush=True)
            if w in [814,740,686,390,320]:
                panel.screenshot(path=str(caps/f'{kind}_{w}.png'))
            initial=snap();help_btn.click();check(el('HelpCatalogue').is_visible() and help_btn.get_attribute('aria-expanded')=='true',kind+' : ouverture aide existante')
            page.keyboard.press('Escape');check(help_btn.get_attribute('aria-expanded')=='false' and snap()==initial,kind+' : fermeture aide, données intactes')
            click('ToggleExerciseChoice');check(el('ExerciseChoiceBody').is_hidden() and all(x.is_hidden() for x in controls[2:]) and help_btn.is_hidden() and snap()==initial,kind+' : repli sans mutation ni action orpheline')
            click('ExerciseHeadingToggle');check(all(x.is_visible() for x in controls) and snap()==initial,kind+' : réouverture')
            old=el('ExerciseLibrary').locator('input').count();click('ToggleCatalog');check(el('ToggleCatalog').inner_text()=='Afficher les principaux' and el('ExerciseLibrary').locator('input').count()>old and snap()==initial,kind+' : catalogue complet sans mutation')
            click('ToggleCatalog');check(el('ToggleCatalog').inner_text()=='Afficher le catalogue' and el('ExerciseLibrary').locator('input').count()==old,kind+' : retour catalogue principal')
            if kind=='renforcement':
                click('PresetCatalogue');check(count()==0,kind+' : garde zone non renseignée préservée')
                el('Zones').locator('label:has(input[value=MI])').click()
            click('PresetCatalogue');check(count()>0,kind+' : ajout effectif et volontaire')
            if kind=='souplesse':
                button=el('ApplyCommon');warm=el('DoseWarmup');notes=el('Notes');label=el('NotesLabel')
                def gap_no_status():
                    a=warm.bounding_box();b=button.bounding_box();c=(notes if w>=650 else label).bounding_box()
                    return [round(b['y']-a['y']-a['height'],2),round(c['y']-b['y']-b['height'],2)]
                check(not el('DoseStatus').inner_text() and all(abs(v-8)<0.2 for v in gap_no_status()),'SM : symétrie réelle sans message '+str(gap_no_status()))
                if w in [686,390]:el('SessionCard').screenshot(path=str(caps/f'SM_sans_statut_{w}.png'))
                fill(el('DoseSeries'),2);fill(el('DoseReps'),4);click('ApplyCommon');page.mouse.move(0,0)
                check(button.inner_text()=='✓ Dosage appliqué' and el('ApplyCommonNear').inner_text()=='✓ Dosage appliqué' and button.evaluate('e=>getComputedStyle(e).backgroundColor')=='rgb(233, 245, 235)','SM : application réelle, deux verts')
                check(el('DoseStatus').inner_text() and abs(label.bounding_box()['y']-button.bounding_box()['y']-button.bounding_box()['height']-2)<0.2,'SM : espacement avec statut préservé')
                if w in [686,390]:el('SessionCard').screenshot(path=str(caps/f'SM_avec_statut_{w}.png'))
                fill(el('DoseReps'),5);check(button.inner_text()=='Appliquer le dosage commun' and not button.evaluate('e=>e.classList.contains("pv-dosage-applied")'),'SM : retour bleu après modification')
                check(all(abs(v-8)<0.2 for v in gap_no_status()),'SM : symétrie après retour bleu')
            click('ResetExercises');check(count()==0,kind+' : réinitialisation fonctionnelle')
        check(not errors,'aucune exception JS');page.close()
    browser.close();print(f'{n}/{n} contrôles bandeaux catalogue 2a OK')
