"""EQ harmonisé: gestes utilisateur et contrôle géométrique, données fictives."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import re, os
root=Path(__file__).resolve().parents[1]
p=root/'medecin/generateur-crc/index.html'
html=p.read_text()
html=re.sub(r'<script src="([^"]+)"></script>',lambda m:'' if m[1].startswith('https://') else '<script>'+(p.parent/m[1]).read_text()+'</script>',html)
html=re.sub(r'<link[^>]*href="../../css/style-global.css"[^>]*>',lambda m:'<style>'+(root/'css/style-global.css').read_text()+'</style>',html)
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox'])
    for w in [1100,814,686,390,320]:
        page=browser.new_page(viewport={'width':w,'height':1000})
        errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.route('**/*',lambda r:r.abort())
        page.set_content(html,wait_until='domcontentloaded')
        eq=lambda id:page.locator('#papEquilibre'+id)
        eq('DetailToggle').click()
        def fill(id,v):
            x=eq(id)
            x.fill(str(v))
            x.blur()
        assert eq('ToursWrap').is_visible() and eq('DoseTours').is_disabled()
        assert eq('DynamicBasisWrap').is_visible()
        assert eq('SeriesLabel').inner_text()=='Séries'
        assert eq('RepDurationWrap').is_hidden()
        eq('DoseFormat').select_option('successive')
        assert eq('CyclesWrap').is_visible()
        fill('DoseCycles',2)
        assert eq('RestCyclesWrap').is_visible()
        eq('DoseFormat').select_option('circuit')
        assert eq('SeriesLabel').inner_text()=='Séries / tour'
        fill('DoseTours',2)
        assert eq('RestToursWrap').is_visible()
        fill('DoseReps',4)
        fill('DoseTime',20)
        assert eq('DoseDynamicBasis').is_enabled()
        eq('DoseDynamicBasis').select_option('reps')
        assert eq('RepDurationWrap').is_visible() and eq('RestRepsWrap').is_visible()
        eq('DoseDynamicBasis').select_option('duration_reps')
        assert eq('RepDurationWrap').is_hidden() and eq('RestRepsWrap').is_hidden()
        assert page.evaluate("""()=>{const p=document.querySelector('#papEquilibreFieldsGrid'),r=p.getBoundingClientRect();const a=document.querySelector('#papEquilibreDoseWarmup').getBoundingClientRect(),b=document.querySelector('#papEquilibreDoseCooldown').getBoundingClientRect();return Math.abs(a.top-b.top)<1&&Math.abs(a.width-b.width)<1&&[...p.querySelectorAll('input,select')].filter(e=>e.getClientRects().length).every(e=>{const x=e.getBoundingClientRect();return x.left>=r.left-1&&x.right<=r.right+1})}"""),f'geometry {w}'
        eq('ExerciseLibrary').locator('[data-pap-exercise-id="EQ-2-1"]').check()
        eq('ApplyCommon').click()
        eq('ToggleSelected').click()
        eq('ExpandAll').click()
        editor=eq('SelectedList').locator('.pv-dose-editor').first
        assert editor.locator('[data-pap-sm-individual="dynamicBasis"]').is_visible()
        assert editor.locator('[data-pap-sm-individual="series"]').count()==0
        assert editor.locator('[data-pap-sm-individual="repDuration"]').count()==0
        editor.locator('[data-pap-sm-individual="dynamicBasis"]').select_option('reps')
        assert editor.locator('[data-pap-sm-individual="repDuration"]').is_visible()
        assert not errors,errors
        print('OK',w,flush=True)
        page.close()
    browser.close()
