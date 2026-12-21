"""7.10c-3b-1: bloc supérieur, DOM complet local, données fictives."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import re,os
root=Path(__file__).resolve().parents[1];p=root/'medecin/generateur-crc/index.html';html=p.read_text()
html=re.sub(r'<script src="([^"]+)"></script>',lambda m:'' if m[1].startswith('https://') else '<script>'+(p.parent/m[1]).read_text()+'</script>',html)
html=re.sub(r'<link[^>]*href="../../css/style-global.css"[^>]*>',lambda m:'<style>'+(root/'css/style-global.css').read_text()+'</style>',html)
caps=Path(os.environ.get('PAP_CAPTURE_DIR','/tmp/smproof'));caps.mkdir(parents=True,exist_ok=True)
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
        def sm(id):return L('#papSouplesse'+id)
        def click(id):sm(id).click()
        def dose(key):return L(f'#papSouplesseV1 [data-pap-sm-dose="{key}"]')
        def fill(el,v):
            el.scroll_into_view_if_needed()
            if el.evaluate('e=>e.readOnly'):
                el.click();L('#papRenfoSuggestionPortal [data-pap-manual]').click()
            el.fill(str(v));el.blur()
        def snap():return E('JSON.stringify(prescriptionModel.souplesse)')
        def ds():return E('papSouplesseState().seances[0].dosage')
        def compact_dose(label):
            gap=E("document.querySelector('label[for=papSouplesseNotes]').getBoundingClientRect().top-document.getElementById('papSouplesseApplyCommon').getBoundingClientRect().bottom")
            if sm('DoseStatus').inner_text():
                check(abs(gap-2)<0.2,'écart réel bouton/adaptations 2 px avec statut : '+label)
            elif w>=650:
                a=sm('NotesLabel').bounding_box();b=sm('ApplyCommon').bounding_box();t=sm('Notes').bounding_box()
                check(a['x']+a['width']<=b['x']+1 and a['y']<b['y']+b['height'] and a['y']+a['height']>b['y'] and t['y']>=max(a['y']+a['height'],b['y']+b['height'])-0.1 and abs(t['y']-(b['y']+b['height'])-(b['y']-(sm('DoseWarmup').bounding_box()['y']+sm('DoseWarmup').bounding_box()['height'])))<0.2,'titre et bouton sur même ligne et espaces symétriques sans statut : '+label)
            else:
                a=sm('NotesLabel').bounding_box();b=sm('ApplyCommon').bounding_box();t=sm('Notes').bounding_box()
                check(t['y']>=a['y']+a['height']-0.1 and abs(a['y']-(b['y']+b['height'])-(b['y']-(sm('DoseWarmup').bounding_box()['y']+sm('DoseWarmup').bounding_box()['height'])))<0.2,'repli sans chevauchement et espaces symétriques : '+label)
            check(E("getComputedStyle(document.getElementById('papSouplesseDoseTitle')).fontSize===getComputedStyle(document.querySelector('#papRenfoSessionCard .pv-dose-section-title')).fontSize && getComputedStyle(document.getElementById('papSouplesseApplyCommon')).fontSize==='11px' && !document.getElementById('papSouplesseApplyCommon').classList.contains('pv-dosage-applied')"),'typographie de référence et absence de faux vert : '+label)
        box=sm('V1');card=sm('SessionCard');base=snap();others=E('JSON.stringify([prescriptionModel.endurance,prescriptionModel.renforcement,prescriptionModel.sedentarite])')
        click('DetailToggle');check(snap()==base and sm('SessionTitlebar').is_visible() and sm('ResetDose').is_visible() and sm('RemoveSession').is_visible(),'cadre et commandes, navigation sans mutation')
        check(sm('RemoveSession').is_disabled() and sm('ZonesToggle').is_hidden() and sm('Zones').is_visible(),'zones directes et dernière séance protégée')
        check(sm('Location').count()==0 and sm('Habits').count()==0 and sm('NameWrap').locator('label').inner_text()=='Nom de la séance','pas de champs superflus')
        check(sm('ApplyCommon').is_disabled() and sm('ToursWrap').is_hidden() and sm('RestToursWrap').is_hidden(),'état vierge sans circuit ni faux dosage appliqué')
        check(sm('WeeklyDetail').locator('#papSouplesseWeekly').count()==1 and sm('Weekly').bounding_box()['y']>sm('Notes').bounding_box()['y'],'bilan en bas du cadre')
        if w>=650:
            vals=[sm(x).bounding_box() for x in ['ObjectivesToggle','Practice','Equipment']];check(max(v['y'] for v in vals)-min(v['y'] for v in vals)<1,'première ligne alignée')
            if w>=740:
                vals=[sm(x).bounding_box() for x in ['Name','Frequency','Duration','Tolerance']];check(max(v['y'] for v in vals)-min(v['y'] for v in vals)<1,'quatre paramètres sur une ligne')
        compact_dose('vierge')
        if w==686:card.screenshot(path=str(caps/'SM_D_bloc_vierge_686.png'))
        sm('Zones').locator('label').filter(has_text='Membres inférieurs').click();check(E('papSouplesseState().seances[0].zones')==['MI'],'bouton zone canonique')
        click('AllZones');check(E('papSouplesseState().seances[0].zones')==['MI','MS','Tronc'],'tout sélectionner');click('AllZones');check(E('papSouplesseState().seances[0].zones')==[],'tout désélectionner')
        fill(sm('Frequency'),2);fill(sm('Duration'),15);fill(sm('Notes'),'Précision épaule droite')
        dose('Format').select_option('circuit');check(sm('ToursWrap').is_visible() and sm('RestToursWrap').is_hidden() and sm('SeriesLabel').inner_text()=='Séries / tour','circuit conditionnel, repos masqué à un tour ou sans valeur')
        fill(dose('Tours'),3);check(sm('RestToursWrap').is_visible(),'repos entre tours visible à partir de deux tours')
        for k,v in [('Series',2),('Reps',5),('Time',30),('RestToursMin',1),('RestSeriesSec',0),('TransitionSec',15),('RestRepsSec',5),('Warmup',4),('Cooldown',2)]:fill(dose(k),v)
        check(ds()['Time']=='30' and ds()['Reps']=='5' and ds()['RestSeriesSec']=='0' and sm('Weekly').inner_text()=='30 min','coexistence et zéro explicite ; durée prévue non modifiée')
        compact_dose('renseigné sans message')
        dose('Basis').select_option('per_rep');click('ApplyCommon');check(ds()['prepare'] and 'Dosage préparé' in sm('ApplyCommon').inner_text() and 'Aucun exercice dosé' in sm('DoseStatus').inner_text(),'préparation volontaire, pas de fausse application')
        compact_dose('préparé')
        check(E('papSouplesseProjeterPrescription(papSouplesseState()).activites.length')==0,'aucune publication du brouillon')
        if w in [814,686,390,320]:card.screenshot(path=str(caps/f'SM_D_bloc_circuit_{w}.png'))
        if w>=740:
            vals=[dose(k).bounding_box() for k in ['Format','Tours','Series','Reps','Time','Basis']];check(max(v['y'] for v in vals)-min(v['y'] for v in vals)<2,'six champs circuit alignés')
        # Chaque contrôle visible reste dans son cadre ; pas de débordement horizontal.
        bb=card.bounding_box();fields=card.locator('input:visible:not([type=checkbox]),select:visible,textarea:visible,button:visible').all()
        check(all((r:=el.bounding_box()) is not None and r['x']>=bb['x']-1 and r['x']+r['width']<=bb['x']+bb['width']+1 for el in fields),'champs et commandes dans cadre')
        fill(dose('Series'),3);check(not ds()['prepare'] and sm('ApplyCommon').inner_text()=='Appliquer le dosage commun','modification annule préparation')
        compact_dose('préparation invalidée')
        dose('Format').select_option('successive');check(sm('ToursWrap').is_hidden() and sm('RestToursWrap').is_hidden() and ds()['Tours']=='3','masquage non destructif')
        click('RetainSession');click('ShowSummary');text=sm('SummaryText').inner_text();check('30 s/répétition' in text and 'échauffement : 4 min' in text and 'repos entre tours' not in text,'synthèse retenue explicite sans circuit masqué')
        before=snap();click('Normal');check(snap()==before and sm('ZonesToggle').is_visible() and sm('WeeklyHome').locator('#papSouplesseWeekly').count()==1,'retour S intact, bilan à sa place')
        click('DetailToggle');check(ds()['Series']=='3' and sm('Notes').input_value()=='Précision épaule droite','retour D conserve')
        click('ResetDose');check(ds()['Series']=='' and ds()['Warmup']=='' and sm('Frequency').input_value()=='2' and sm('Notes').input_value()=='Précision épaule droite','reset dosage ciblé')
        check(E('papSouplesseProjeterPrescription(papSouplesseState()).activites.length')==0,'reset invalide retenue')
        check(E('JSON.stringify([prescriptionModel.endurance,prescriptionModel.renforcement,prescriptionModel.sedentarite])')==others,'autres composantes intactes')
        click('Reset');check(snap()==base and not errors,'reset local intégral, aucune exception')
        page.close()
    browser.close();print(f'{n}/{n} contrôles bloc dosage Souplesse DOM OK')
