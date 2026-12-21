"""7.10d-3d: geometry and actual computed style for visible missing fields, no model changes."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import re,os
root=Path(__file__).resolve().parents[1];p=root/'medecin/generateur-crc/index.html';html=p.read_text()
html=re.sub(r'<script src="([^"]+)"></script>',lambda m:'' if m[1].startswith('https://') else '<script>'+(p.parent/m[1]).read_text()+'</script>',html)
html=re.sub(r'<link[^>]*href="../../css/style-global.css"[^>]*>',lambda m:'<style>'+(root/'css/style-global.css').read_text()+'</style>',html)
caps=Path(os.environ.get('PAP_CAPTURE_DIR','/tmp/eq3dlogs/new'));caps.mkdir(parents=True,exist_ok=True)
n=0
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox'])
    for w in [1180,1054,814,740,686,650,390,320]:
        page=browser.new_page(viewport={'width':w,'height':1000},has_touch=w<=390,is_mobile=w<=390);errors=[];page.on('pageerror',lambda e:errors.append(str(e)));page.on('dialog',lambda d:d.accept());page.route('**/*',lambda r:r.abort());page.set_content(html,wait_until='domcontentloaded',timeout=20000);page.wait_for_timeout(120);page.set_default_timeout(5000)
        L=page.locator;E=page.evaluate
        def check(cond,label):
            global n
            assert cond,f'{w}: {label}; JS {errors}';n+=1;print('OK',w,label,flush=True)
        for prefix,exid,model in [('papSouplesse','SM-02','souplesse'),('papEquilibre','EQ-1-1','equilibre')]:
            def g(suffix):return L('#'+prefix+suffix)
            def state():return E('k=>JSON.stringify(prescriptionModel[k])',model)
            def fill(el,v):
                el.scroll_into_view_if_needed()
                if el.evaluate('e=>e.readOnly'):
                    el.click();L('#papRenfoSuggestionPortal [data-pap-manual]').click()
                el.fill(str(v));el.blur()
            def geometry():
                return g('V1').evaluate('''h=>{const fields=[...h.querySelectorAll('.pv-sm-temporal .pv-field')].filter(e=>e.getClientRects().length);const rs=fields.map(e=>{const x=e.querySelector('.pv-dose-time,input').getBoundingClientRect();return {x:x.x,y:x.y,w:x.width,h:x.height,right:x.right,bottom:x.bottom};});const host=h.getBoundingClientRect();return {rs,rows:new Set(rs.map(x=>Math.round(x.y))).size,within:rs.every(x=>x.x>=host.x-1&&x.right<=host.right+1&&x.w>0),heights:rs.every(x=>Math.abs(x.h-36)<1),overlap:rs.some((a,i)=>rs.slice(i+1).some(b=>a.x<b.right-.5&&a.right>b.x+.5&&a.y<b.bottom-.5&&a.bottom>b.y+.5))};}''')
            def orange(el):return el.evaluate('''e=>{const s=getComputedStyle(e.matches('.pv-dose-time>label>input')?e.parentElement:e);return s.backgroundColor==='rgb(255, 237, 207)'&&s.borderColor==='rgb(184, 91, 8)'&&s.boxShadow.includes('inset');}''')
            before=state();g('DetailToggle').click();check(before==state(),prefix+' D sans mutation');q=geometry();print('GEOM',w,prefix,q,flush=True)
            check(len(q['rs'])==5 and q['within'] and q['heights'] and not q['overlap'],prefix+' cinq groupes, hauteur 36 et sans débordement')
            if w>=1054:check(q['rows']==1,prefix+' cinq groupes sur même ligne large')
            elif w<=390:check(q['rows']>1,prefix+' repli naturel étroit')
            if w==1054:g('SessionCard').screenshot(path=str(caps/f'{prefix}_temporal_{w}.png'))
            g('DoseFormat').select_option('circuit');q=geometry();check(len(q['rs'])==6 and q['within'] and q['heights'] and not q['overlap'],prefix+' six groupes avec repos tours, pas de débordement')
            if w==1180:check(q['rows']==1,prefix+' circuit sur une ligne si place')
            # Selected exercise, per-rep without count or duration. Circuit with missing tours.
            g('ExerciseLibrary').locator(f'[data-pap-exercise-id="{exid}"]').check()
            check(g('SelectedList').is_hidden(),prefix+' pas de dépliage imposé')
            check(orange(g('DoseTours')),prefix+' tours réellement orange avant clic')
            check(not orange(g('DoseWarmup')) and not orange(g('DoseCooldown')),prefix+' champs facultatifs vides non marqués')
            before=state();g('ToggleSelected').click();g('ExpandAll').click();check(before==state(),prefix+' ouverture volontaire sans mutation')
            editor=g('SelectedList').locator('.pv-dose-editor').first
            editor.locator('[data-pap-sm-individual="durationBasis"]').select_option('per_rep')
            fields=[editor.locator('[data-pap-sm-individual="'+k+'"]') for k in ['series','reps','timedDuration']]
            check(all(orange(f) for f in fields),prefix+' séries, reps, durée simultanément orange')
            before=state();g('DurationReport').locator('[data-sm-duration-jump]').filter(has_text='Nombre de tours').click();check(state()==before and all(orange(f) for f in fields),prefix+' clic cible conserve les autres marques')
            if w==1054:
                g('DoseTours').screenshot(path=str(caps/f'{prefix}_tours.png'))
                editor.screenshot(path=str(caps/f'{prefix}_missing.png'))
            fill(fields[1],3);check(not orange(fields[1]) and orange(fields[0]) and orange(fields[2]),prefix+' disparition ciblée après saisie, autres marques conservées')
            g('CollapseAll').click();g('ExpandAll').click();check(orange(fields[0]) and orange(fields[2]) and not orange(fields[1]),prefix+' surlignage restauré après repli')
            fill(g('DoseTours'),2);check(not orange(g('DoseTours')) and orange(fields[0]),prefix+' correction tours n’efface pas autres manques')
            rest=g('RestToursWrap').locator('input');check(rest.count()==2 and all(orange(rest.nth(i)) for i in range(2)),prefix+' paire min/s orange jusqu’à la vraie bordure')
            fill(rest.nth(1),0);check(all(not orange(rest.nth(i)) for i in range(2)),prefix+' zéro explicite lève les deux marques de la paire')
            before=state();g('Normal').click();check(state()==before and g('V1').locator('[data-sm-duration-mark]').count()==0,prefix+' S sans marque résiduelle ni mutation')
            g('DetailToggle').click();check(orange(fields[0]) and orange(fields[2]),prefix+' retour D conserve les vraies lacunes')
            g('ResetTop').click() if g('ResetTop').count() else g('Reset').click();check(g('V1').locator('[data-sm-duration-mark]').count()==0,prefix+' reset efface les marques')
        check(not errors,'aucune exception JS');page.close()
    browser.close()
print(f'{n}/{n} contrôles 7.10d-3d OK')
