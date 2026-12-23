"""Recette navigateur : lot transversal médicaments + objectifs, données fictives."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import re, os

root=Path(__file__).resolve().parents[1]
p=root/'medecin/generateur-crc/index.html'
html=p.read_text()
html=re.sub(r'<script src="([^"]+)"></script>',lambda m:'' if m[1].startswith('https://') else '<script>'+(p.parent/m[1].split('?',1)[0]).read_text()+'</script>', html)
html=re.sub(r'<link[^>]*href="../../css/style-global.css"[^>]*>',lambda m:'<style>'+(root/'css/style-global.css').read_text()+'</style>',html)

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox'])
    for width in [1100,686,390]:
        page=browser.new_page(viewport={'width':width,'height':1000})
        errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.route('**/*',lambda r:r.abort())
        page.set_content(html,wait_until='domcontentloaded')
        L=lambda id:page.locator('#'+id)
        row=lambda id:page.locator('.medication-vigilance-class-checkbox[value="'+id+'"]')
        panel=L('medicationApaBlock')
        rem=L('papMedicationPrescriptionReminder')
        toggle=L('papMedicationClassesToggle')
        summary=L('papMedicationClassesSummary')
        project=L('engagement_patient_goal')
        analysis=L('objectif_functional_analysis')
        level=L('papObjectiveFunctionalLevel')
        title=L('papObjectiveRetainedTitle')
        assert panel.is_hidden() and toggle.is_visible() and rem.is_hidden()
        back=L('papMedicationReturnPrescription')
        assert back.is_hidden()
        toggle.click();assert panel.is_visible() and row('statines').is_visible() and back.is_hidden()
        assert panel.locator('details').count()==0
        toggle.click();assert panel.is_hidden()
        toggle.click();assert row('statines').is_visible() and back.is_hidden()
        toggle.click();assert panel.is_hidden()
        assert level.is_hidden() and title.inner_text().strip()=='2 — Objectifs retenus'
        assert L('traitementsActuels').evaluate('(e)=>Boolean(e.compareDocumentPosition(document.getElementById("papMedicationClassesPanel")) & Node.DOCUMENT_POSITION_FOLLOWING)')
        L('traitementsActuels').fill('Metformine 850 mg')
        assert panel.is_hidden() and rem.is_hidden()
        L('traitementsActuels').fill('Bisoprolol 2,5 mg')
        assert panel.is_visible() and rem.is_visible() and back.is_hidden()
        assert not row('bradycardisants').is_checked()
        assert 'À confirmer' in summary.inner_text()
        assert page.evaluate('getConfirmedMedicationVigilanceClasses().length')==0
        row('bradycardisants').check()
        assert 'Confirmées' in summary.inner_text()
        toggle.click();assert panel.is_hidden() and summary.is_visible() and rem.is_visible()
        L('papMedicationPrescriptionLink').click();assert panel.is_visible()
        assert row('statines').is_visible() and back.is_visible()
        assert L('papMedicationClassesPanel').evaluate('e=>getComputedStyle(e).borderTopWidth')=='1px'
        assert panel.evaluate('e=>getComputedStyle(e).borderLeftWidth')=='0px'
        L('papDirectModeBtn').click()
        mode_row=L('papDirectModeNotice').locator('.pap-consultation-mode-toggle')
        assert abs(rem.bounding_box()['y']-(mode_row.bounding_box()['y']+mode_row.bounding_box()['height'])-float(mode_row.evaluate('e=>parseFloat(getComputedStyle(e).marginTop)')))<2
        L('papMedicationPrescriptionLink').click()
        assert row('statines').is_visible() and back.is_visible()
        L('papMedicationReturnPrescription').click()
        assert L('papMedicationPrescriptionLink').evaluate('e=>e===document.activeElement') and back.is_hidden()
        assert row('bradycardisants').is_checked()
        L('papFullModeBtn').click()
        L('traitementsActuels').fill('')
        assert row('bradycardisants').is_checked()
        L('papQuickModeBtn').click();assert row('bradycardisants').is_checked()
        assert rem.is_visible() and toggle.is_visible()
        L('papFullModeBtn').click()
        row('bradycardisants').uncheck();assert rem.is_hidden()
        row('statines').check()
        assert rem.is_visible()
        L('medication_vigilance_autre').check()
        L('medication_vigilance_autre_text').fill('Classe fictive')
        assert 'Classe fictive' in summary.inner_text()
        # Projet et analyse, sans dépendance de la présence des aides cliniques.
        project.fill('Randonnée')
        assert level.is_visible() and title.inner_text().strip()=='3 — Objectifs retenus'
        analysis.fill('Dénivelé')
        project.fill('')
        assert level.is_visible() and analysis.input_value()=='Dénivelé'
        analysis.fill('')
        assert level.is_hidden() and title.inner_text().strip()=='2 — Objectifs retenus'
        for id in ['objectiveEngagementContextV2','clinicalObjectiveGuidanceV2','clinicalCognitiveObjectiveDiscussionV2']:
            assert L(id).evaluate('(e)=>!e.closest("#papObjectiveFunctionalLevel")')
        L('papQuickModeBtn').click()
        project.fill('Marcher')
        assert level.is_visible()
        L('papQuickObjectiveFunctionalToggle').click()
        analysis.fill('Distance')
        L('papFullModeBtn').click()
        assert analysis.input_value()=='Distance'
        # Vérifier les dimensions horizontales des deux rappels et le vrai reset.
        for el in [L('papMedicationClassesPanel'),rem,level]:
            if el.is_visible():
                box=el.bounding_box()
                assert box['x']>=-1 and box['x']+box['width']<=width+1,(width,box)
        L('resetConsultationBtnTop').click()
        L('confirmResetBtn').click()
        assert panel.is_hidden() and rem.is_hidden() and level.is_hidden() and back.is_hidden()
        assert title.inner_text().strip()=='2 — Objectifs retenus'
        assert page.evaluate('getConfirmedMedicationVigilanceClasses().length')==0
        assert not errors,errors
        print('OK',width,flush=True)
        page.close()
    browser.close()
