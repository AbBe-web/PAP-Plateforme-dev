"""P1c final : états OK et repère visuel, Chromium isolé. Données fictives, sources préparées via API métier."""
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
base='<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1">'+''.join(str(s) for s in soup.find_all('style'))+'<div style="height:950px"></div><form id="consultationForm">'+str(host)+'</form><div style="height:1100px"></div>'
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox'])
    n=0
    for width in [1180,900,390,320]:
        page=browser.new_page(viewport={'width':width,'height':850},has_touch=width<500,is_mobile=width<500)
        errs=[]; page.on('pageerror',lambda e:errs.append(str(e)));page.on('console',lambda m:errs.append(m.text) if m.type=='error' else None)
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
        def pure():return val('JSON.stringify(papRenfoState())')
        def color(b):return b.evaluate('e=>getComputedStyle(e).backgroundColor')
        def blue(b):return color(b)=='rgb(34, 97, 173)' and b.get_attribute('data-pap-ok-pret')=='true'
        def neutral(b):return color(b)=='rgb(242, 244, 247)' and b.get_attribute('data-pap-ok-pret')=='false'
        def fill(el,v):
            if el.evaluate('e=>e.readOnly'):
                el.click();page.locator('#papRenfoSuggestionPortal [data-pap-manual]').click()
            el.fill(v)
        def place(el,y):
            el.evaluate('(e,y)=>window.scrollBy({top:e.getBoundingClientRect().top-y,behavior:"instant"})',y);page.wait_for_timeout(80)
            return el.evaluate('e=>e.getBoundingClientRect().top')
        def pos(el):
            page.wait_for_timeout(120);return el.evaluate('e=>e.getBoundingClientRect().top')
        def stable(el,y):return abs(pos(el)-y)<=3
        val("""(()=>{const r=papRenfoState(),a=r.seances[0];const v=x=>({source:'seance',valeur:String(x)});papRenfoModifierSeance(r,a.id,{nom:'A',frequence:v(2),duree:v(20)});papRenfoRetenirSeance(r,a.id);window.aId=a.id;window.qa={seanceId:a.id,parametre:'seance.frequence'};})()""")
        click('#papRenfoProgressionToggle');h=page.locator('#papRenfoProgressionHorizon');ok=page.locator('#papRenfoProgressionSetHorizon');before=pure();h.click()
        check(neutral(ok),'horizon vide neutre')
        h.fill('0');check(neutral(ok) and pure()==before,'horizon invalide neutre sans mutation');ok.click();check('entier positif' in page.locator('#papRenfoProgressionHorizonError').inner_text(),'feedback invalide préservé')
        h.fill('6');check(blue(ok) and pure()==before,'horizon valide modifié bleu sans mutation')
        if width in [1180,320]:page.locator('.pv-progression-horizon').screenshot(path=str(CAPTURES/f'Guide_PAP_P1c_OK_{width}.png'))
        ok.click();h.click();check(neutral(ok) and val('papProgressionPlan(papRenfoState()).horizon.valeur')==6,'horizon enregistré neutre')
        page.locator('#papRenfoProgressionUnit').select_option('mois');check(blue(ok),'unité modifiée bleu');click('#papRenfoHorizonCancel');check(val('papProgressionPlan(papRenfoState()).horizon.unite')=='semaines','annulation unité')
        trigger=page.locator('#papRenfoFrequency').locator('xpath=preceding-sibling::button[contains(@class,"pv-progression-trigger")][1]');y=place(trigger,380);trigger.click();slot=page.locator('#'+trigger.get_attribute('aria-controls'));target=slot.locator('.pv-progression-target-row input');b=slot.locator('[data-pap-progression-action="save"]')
        check(stable(trigger,y) and neutral(b),'ouverture Rapide conserve repère et préremplissage neutre')
        before=pure();fill(target,'0');check(neutral(b) and pure()==before,'cible Rapide invalide neutre et pure')
        fill(target,'3');check(blue(b) and pure()==before,'cible Rapide valide bleu et pure')
        fill(target,'2');check(neutral(b),'retour au départ non modifié neutre');fill(target,'3');b.click()
        check(val('papProgressionPlan(papRenfoState()).seances[0].cibles[0].cible')==3,'cible enregistrée explicitement')
        trigger.click();check(neutral(b),'cible existante non modifiée neutre');fill(target,'4');check(blue(b),'réédition valide bleu');slot.locator('[data-pap-progression-action="cancel"]').click();check(val('papProgressionPlan(papRenfoState()).seances[0].cibles[0].cible')==3,'annulation préserve cible')
        # En bord de fenêtre : autoriser seulement le mouvement nécessaire à la ligne d'édition.
        place(trigger,805);trigger.click();line=slot.locator('.pv-progression-edit-line');check(line.evaluate('e=>{const r=e.getBoundingClientRect();return r.top>=-1&&r.bottom<=window.innerHeight+1}'),'ligne Rapide accessible même près du bas');slot.locator('[data-pap-progression-action="cancel"]').click()
        for y in [100,380,720]:
            old=page.locator('#papRenfoBottomDetail');prior=place(old,y);old.click();new=page.locator('#papRenfoBottomDetail');check(stable(new,prior),f'navigation Progressif → Détaillée à y={y} (avant {prior}, après {pos(new)})')
            old=page.locator('#papRenfoBottomProgression');place(old,y);old.click();head=page.locator('#papStrengthV19 .pv-head');check(head.evaluate('e=>{const r=e.getBoundingClientRect();return r.top>=-2&&r.bottom<=window.innerHeight+2}') and page.locator('#papRenfoProgressionToggle').evaluate('e=>document.activeElement===e'),f'navigation basse Détaillée → haut Progressif à y={y}')
        old=page.locator('#papRenfoBottomNormal');prior=place(old,380);old.click();new=page.locator('#papRenfoShowSummary');check(stable(new,prior),'repli Synthétique repère équivalent')
        click('#papRenfoProgressionToggle');click('#papRenfoProgressionModeDetaille')
        tr=page.locator('[data-advanced-ref="seance.frequence"] .pv-advanced-target');y=place(tr,380);tr.click();ed=page.locator('[data-advanced-editor]');b=ed.get_by_role('button',name='OK',exact=True);target=ed.locator('[data-advanced-field="cible"]');check(neutral(b) and stable(tr,y),'éditeur avancé inchangé neutre, repère conservé')
        before=pure();fill(target,'0');check(neutral(b) and pure()==before,'avancé invalide neutre sans mutation');fill(target,'4');check(blue(b),'avancé valide bleu');ed.get_by_role('button',name='Fermer',exact=True).click();check(pure()==before,'fermeture avancée sans mutation')
        before=pure();ex=page.locator('#papRenfoProgressionExamine');y=place(ex,380);ex.click();check(stable(ex,y) and pure()==before,'examen conserve repère sans mutation')
        val('papRenfoProgressionGenererCalendrier(papRenfoState(),aId)');click('#papRenfoProgressionModeRapide');click('#papRenfoProgressionModeDetaille');local=page.locator('#papRenfoAdvancedCalendar');local.locator('summary').click();cell=local.locator('[data-calendar-week="2"] [data-calendar-edit="seance.frequence"]').first;cell.click();ed=local.locator('#papRenfoCalendarEdit');b=ed.get_by_role('button',name='OK',exact=True);target=ed.locator('input');before=pure();check(neutral(b),'retouche identique neutre');fill(target,'0');check(neutral(b) and pure()==before,'retouche invalide neutre');fill(target,'5');check(blue(b) and pure()==before,'retouche modifiée valide bleu');b.click();check(val('papProgressionLireCalendrier(papRenfoState(),aId).retouches[0].valeur')==5,'retouche explicite enregistrée')
        # Un examen local ajouté au-dessus du tableau doit rester accessible.
        exlocal=local.get_by_role('button',name='Examiner le calendrier',exact=True);place(exlocal,100);exlocal.click();localreview=local.locator('#papRenfoCalendarReview');check(localreview.locator('strong').first.evaluate('e=>{const r=e.getBoundingClientRect();return r.top>=-1&&r.bottom<=window.innerHeight+1}'),'début de l’examen local rendu accessible si hors écran')
        # Cible directe du tableau et dosage collectif, avec deux occurrences fictives.
        click('#papRenfoProgressionModeNormal');val("""(()=>{const r=papRenfoState();papProgressionEffacer(r);papRenfoModifierSeance(r,aId,{exercices:[{id:'RM-18',dosage:{mode:'dyn',series:'2',reps:'8',repDuration:'3',rest:'30'}},{id:'RM-19',dosage:{mode:'dyn',series:'2',reps:'10',repDuration:'3',rest:'30'}}]});papProgressionHorizon(r,{valeur:6,unite:'semaines'});})()""");click('#papRenfoProgressionToggle');click('#papRenfoProgressionModeDetaille')
        row=page.locator('.pv-advanced-table-cell[data-advanced-ref="exercice.reps"]').first;target=row.locator('input');target.click();b=row.locator('[data-direct-save]');check(neutral(b),'direct tableau inchangé neutre');before=pure();fill(target,'-1');check(neutral(b) and pure()==before,'direct tableau invalide neutre');fill(target,'12');check(blue(b) and pure()==before,'direct tableau valide bleu sans mutation');b.click();check(val('papProgressionPlan(papRenfoState()).seances[0].cibles.some(c=>c.reference.parametre==="exercice.reps"&&c.cible===12)'),'direct tableau enregistré')
        click('[data-advanced-collective-toggle]');group=page.locator('[data-advanced-collective]');b=group.locator('[data-collective-apply]');target=group.locator('[data-collective-value]');check(neutral(b),'collectif avancé vide neutre');group.locator('input[type=checkbox]:not(:disabled)').first.check();fill(target,'0');check(neutral(b),'collectif avancé invalide neutre');fill(target,'3');check(blue(b),'collectif avancé valide et sélectionné bleu');b.click();check(val('papProgressionPlan(papRenfoState()).seances[0].cibles.some(c=>c.reference.parametre==="exercice.series"&&c.cible===3)'),'collectif avancé enregistré explicitement')
        check(val('document.documentElement.scrollWidth<=window.innerWidth+2'),'aucun débordement horizontal global');check(not errs,'aucune exception ou erreur console');page.close()
    browser.close()
print(f'{n} contrôles réussis')
