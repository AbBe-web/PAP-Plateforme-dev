"""Recette P19-Lot1: navigateur réel, serveur local, consultation complète/rapide."""
import os
from playwright.sync_api import sync_playwright
BASE = os.environ.get("PAP_TEST_URL", "http://127.0.0.1:8765/medecin/generateur-crc/index.html")
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get("CHROMIUM", "/usr/bin/chromium"), args=["--no-sandbox"])
    for width in (1100, 686, 390):
        page = browser.new_page(viewport={"width":width,"height":1000}, service_workers="block")
        errors=[]
        page.on("pageerror", lambda e:errors.append(str(e)))
        page.goto(BASE, wait_until="load")
        L=page.locator
        for quick in (False, True):
            if quick:
                L("#papQuickModeBtn").click()
                if not L("#traitementsActuels").is_visible():
                    L("#papQuickTreatmentsToggle").click()
                if L("#physicalTestsToggleButton").is_hidden():
                    L("#papQuickApDetailsToggle").click()
            treatment=L("#traitementsActuels")
            treatment.fill("")
            short=treatment.bounding_box()["height"]
            assert treatment.evaluate("(e)=>e.rows") == 2
            contents="Metformine\n"+"\n".join("Traitement fictif "+str(i) for i in range(8))
            treatment.fill(contents)
            assert treatment.bounding_box()["height"]>short
            treatment.fill("")
            assert abs(treatment.bounding_box()["height"]-short)<2
            treatment.fill("Traitement fictif")
            # Les cinq domaines sont inchangés, indépendamment de la mise en page.
            toggle=L("#physicalTestsToggleButton")
            if toggle.get_attribute("aria-expanded")!="true": toggle.click()
            domains=L("#physical_tests_panel details.physical-test-domain")
            assert domains.count()==5
            for d in domains.all():
                if not d.evaluate("(e)=>e.open"): d.locator("summary").first.click()
            extra=L("#physical_tm6_cardioresp_details")
            if not extra.evaluate("(e)=>e.open"): extra.locator("summary").click()
            L("#physical_tm6_distance").fill("450")
            L("#physical_tm6_note").fill("Exemple fictif")
            L("#physical_handgrip_right").fill("21")
            L("#physical_flex_sitreach").fill("-4")
            def height(selector): return L(selector).bounding_box()["height"]
            selectors=["#physical_tests_panel","#papOrientationRetainedCard","#orientation_coordination_details","#orientation_ap_subgroup"]
            L('input[name="orientation_framework"][value="apa"]').check()
            if L("#orientation_ap_subgroup").is_hidden(): L("#orientationApaToggleButton").click()
            compact={s:height(s) for s in selectors if L(s).is_visible()}
            page.evaluate("()=>document.querySelector('#papConsultationP19Lot1UxStyles').sheet.disabled=true")
            previous={s:height(s) for s in compact}
            page.evaluate("()=>document.querySelector('#papConsultationP19Lot1UxStyles').sheet.disabled=false")
            for s in compact: assert compact[s]<previous[s], (width,quick,s,compact,previous)
            for s in ("#physical_tests_panel","#papOrientationRetainedCard","#orientation_coordination_details"):
                if L(s).is_visible():
                    assert L(s).evaluate("(e)=>e.scrollWidth<=e.clientWidth+2"),(width,quick,s)
            toggle.click(); toggle.click()
            assert L("#physical_tm6_distance").input_value()=="450"
            assert L("#physical_tm6_note").input_value()=="Exemple fictif"
            assert L("#physical_handgrip_right").input_value()=="21"
            assert L("#physical_flex_sitreach").input_value()=="-4"
            L("#orientationApaToggleButton").click()
            assert L('input[name="orientation_framework"][value="apa"]').is_checked()
            assert treatment.input_value()=="Traitement fictif"
            toggle.click()
        assert not errors,errors
        print("OK",width)
        page.close()
    browser.close()
