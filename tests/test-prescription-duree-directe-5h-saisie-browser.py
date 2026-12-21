"""5h : vrais événements clavier/menu sur DOM local complet ; aucune injection de prescription pour le scénario de durée."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import os,re
root=Path(__file__).resolve().parents[1]
p=root/'medecin/generateur-crc/index.html';html=p.read_text()
html=re.sub(r'<script src="([^"]+)"></script>',lambda m:'' if m[1].startswith('https://') else '<script>'+(p.parent/m[1]).read_text()+'</script>',html)
html=re.sub(r'<link[^>]*href="../../css/style-global.css"[^>]*>',lambda m:'<style>'+(root/'css/style-global.css').read_text()+'</style>',html)
count=0
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox'])
    for w in map(int,os.getenv('PAP_WIDTHS','1054,390').split(',')):
      page=browser.new_page(viewport={'width':w,'height':1000},has_touch=w<500,is_mobile=w<500)
      errors=[];page.on('pageerror',lambda e:errors.append(str(e)));page.on('dialog',lambda d:d.accept())
      page.route('**/*',lambda r:r.abort())
      page.set_content(html,wait_until='domcontentloaded',timeout=20000);page.set_default_timeout(5000)
      L=page.locator;E=page.evaluate
      def check(ok,label):
        global count
        assert ok,f'{w}: {label}; JS {errors}';count+=1;print('OK',w,label,flush=True)
      def fill(s,v):
        el=L(s) if isinstance(s,str) else s
        if el.evaluate('e=>e.readOnly'):
          el.click();L('#papRenfoSuggestionPortal [data-pap-manual]').click()
        el.fill(str(v))
        dose=el.evaluate('e=>e.type==="number"&&(e.matches("[data-pap-common],[data-pap-organisation],[data-pap-dose-field],[data-pap-sm-dose],[data-pap-sm-individual]")||!!e.closest("#papRenfoDosePanel,#papRenfoSelectedList"))')
        if dose:
          page.keyboard.press('Enter');check(el.evaluate('e=>document.activeElement!==e'),'Entrée termine la saisie '+str(s));check(L('#papRenfoSuggestionPortal').is_hidden(),'Entrée ferme les suggestions')
        else:page.keyboard.press('Escape')
      def choose(s,v):
        L(s).click();L('#papRenfoSuggestionPortal').get_by_role('button',name=str(v),exact=True).click()
      def verify_model(prefix, state, old):
        live=L('#'+prefix+'LiveDuration');check(live.is_visible() and old!=live.inner_text() and 'Après application' in live.inner_text(),prefix+' : texte évolue sans application')
        check(E(state+'()')==snap,prefix+' : exercices effectifs inchangés')
      # Choisir deux exercices du catalogue avec leurs cases réelles.
      for prefix,kind,ids in [('papRenfo','R',['RM-01','RM-06']),('papSouplesse','SM',['SM-02','SM-03']),('papEquilibre','EQ',['EQ-2-1','EQ-3-3'])]:
        L('#'+prefix+'DetailToggle').click()
        library=L('#'+prefix+'ExerciseLibrary')
        # Le catalogue peut être initialement replié selon le mode.
        first=library.locator('[data-pap-exercise-id="'+ids[0]+'"]')
        if not library.is_visible():L('#'+prefix+'ToggleExerciseChoice').click()
        if not first.count():L('#'+prefix+'ToggleCatalog').click()
        for id in ids:
          option=library.locator('[data-pap-exercise-id="'+id+'"]')
          if not option.count():L('#'+prefix+'ToggleCatalog').click()
          option.check()
        live=L('#'+prefix+'LiveDuration')
        desired='#'+prefix+'Duration';freq='#'+prefix+'Frequency';fill(desired,20);fill(freq,2)
        if kind=='R':
          series='#papRenfoCommonSeries';reps='#papRenfoCommonReps';warm='#papRenfoDoseWarmup'
          E_state='JSON.stringify(prescriptionModel.renforcement.seances[0].exercices)'
          for sel,v in [(series,2),(reps,2),('#papRenfoDosePanel [data-pap-time="rest"] [data-pap-time-part="sec"]',10),('#papRenfoDosePanel [data-pap-time="restReps"] [data-pap-time-part="sec"]',0),('#papRenfoDosePanel [data-pap-time="restEx"] [data-pap-time-part="sec"]',5),(warm,1),('#papRenfoDoseCooldown',1)]:fill(sel,v)
        else:
          series='#'+prefix+'DoseSeries';reps='#'+prefix+'DoseReps';warm='#'+prefix+'DoseWarmup';E_state='JSON.stringify('+prefix+'State().seances[0].exercices)'
          L('#'+prefix+'DoseBasis').select_option('per_rep')
          for sel,v in [(series,2),(reps,2),('#'+prefix+'DoseTime',15),('#'+prefix+'V1 [data-pap-sm-dose="RestSeriesSec"]',10),('#'+prefix+'V1 [data-pap-sm-dose="RestRepsSec"]',0),('#'+prefix+'V1 [data-pap-sm-dose="TransitionSec"]',5),(warm,1),('#'+prefix+'DoseCooldown',1)]:fill(sel,v)
        check(live.is_visible(),kind+' : indicateur visible après saisie réelle')
        L('#'+prefix+'ApplyCommon').click();snap=E(E_state);old=live.inner_text();check('Calcul incomplet' not in old,kind+' : calcul complet '+old);check(('Estimée' in old if kind=='R' else 'Calculée' in old),kind+' : qualification réelle de la durée')
        # Saisie directe, deux valeurs successives et choix par menu numérique.
        for method,sel,value in [(fill,reps,3),(fill,reps,4),(choose,series,3),(choose,series,4)]:
          method(sel,value);new=live.inner_text();check(new!=old and 'Après application' in new,kind+' : actualisation avant clic '+sel+'='+str(value));check(E(E_state)==snap,kind+' : aucune mutation des exercices');old=new
        fill(warm,3);check(live.inner_text()!=old,kind+' : échauffement actualisé immédiatement');check(E(E_state)==snap,kind+' : échauffement ne change pas les doses individuelles')
        # Concordance de la prévision avec l'application réelle.
        projected=live.inner_text().split('Après application : ')[1].split(' (dosages individuels protégés)')[0];L('#'+prefix+'ApplyCommon').click();check(projected in live.inner_text(),kind+' : prévision rejoint la durée effective')
        # Retour clavier natif à partir d'une saisie non appliquée.
        old=live.inner_text();choose(reps,5);check(live.inner_text()!=old and 'Après application' in live.inner_text(),kind+' : suggestion numérique réelle')
        if w==1054:
          live.locator('..').screenshot(path=f'/tmp/pap5h_caps/{kind}_saisie_live.png')
        # Application sans écrasement puis deux personnalisation(s) explicites.
        L('#'+prefix+'ApplyCommon').click()
        selected=L('#'+prefix+'SelectedList')
        if not selected.is_visible():L('#'+prefix+'ToggleSelected').click()
        selector='.pv-dose-quick input['+('data-pap-dose-field' if kind=='R' else 'data-pap-sm-individual')+'="reps"]'
        quick=selected.locator(selector);check(quick.count()==2,kind+' : deux doses rapides accessibles')
        old=live.inner_text();fill(quick.nth(0),6);check(live.inner_text()!=old,kind+' : durée effective évolue après adaptation individuelle')
        fill(quick.nth(1),7);snap=E(E_state);choose(reps,8);check(E(E_state)==snap,kind+' : personnalisations protégées avant application');check('protégés' in live.inner_text() and 'Après application' not in live.inner_text(),kind+' : absence de variation expliquée')
        L('#'+prefix+'ApplyCommon').click();check(E(E_state)==snap,kind+' : aucun écrasement après application')
      check(not errors,'aucune exception JS sur DOM local');page.close()
    browser.close()
print(f'{count}/{count} contrôles 5h saisie réelle OK')
