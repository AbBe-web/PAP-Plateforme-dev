"""7.10d-5b : contrôle géométrique de chaque champ, parcours D/P et liens réels. Données fictives."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import re,os,json
root=Path(__file__).resolve().parents[1];p=root/'medecin/generateur-crc/index.html';html=p.read_text()
html=re.sub(r'<script src="([^"]+)"></script>',lambda m:'' if m[1].startswith('https://') else '<script>'+(p.parent/m[1]).read_text()+'</script>',html)
html=re.sub(r'<link[^>]*href="../../css/style-global.css"[^>]*>',lambda m:'<style>'+(root/'css/style-global.css').read_text()+'</style>',html)
caps=Path(os.environ.get('PAP_CAPTURE_DIR','/tmp/pap5b_caps'));caps.mkdir(parents=True,exist_ok=True)
n=0; measures=[]
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox'])
    for w in [1180,1054,814,740,686,650,390,320]:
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
        def geo(ed,label):
            g=ed.evaluate('''e=>{const b=e.getBoundingClientRect(),cs=getComputedStyle(e),left=b.left+parseFloat(cs.paddingLeft)+parseFloat(cs.borderLeftWidth),right=b.right-parseFloat(cs.paddingRight)-parseFloat(cs.borderRightWidth),rows=[];let all=true;for(const f of e.querySelectorAll(':scope>.pv-field:not(details):not(.pv-variant-initial)')){if(!f.getClientRects().length)continue;const r=f.getBoundingClientRect(),c=f.querySelector(':scope>input,:scope>select,:scope>textarea,:scope>.pv-dose-time');if(!c)continue;const cr=c.getBoundingClientRect();const within=(a,z)=>a.left>=z.left-1&&a.right<=z.right+1&&a.top>=z.top-1&&a.bottom<=z.bottom+1;all&&=within(r,b)&&within(cr,r)&&[...c.querySelectorAll('input,label,span')].filter(x=>x.getClientRects().length).every(x=>within(x.getBoundingClientRect(),cr));let row=rows.find(x=>Math.abs(x.y-r.y)<1);if(!row){row={y:r.y,left:r.left,right:r.right,ends:[],starts:[],heights:[]};rows.push(row);}row.left=Math.min(row.left,r.left);row.right=Math.max(row.right,r.right);row.ends.push(cr.bottom);row.starts.push(cr.top);row.heights.push(cr.height);}return {width:b.width,height:b.height,rows,all,overflow:e.scrollWidth>e.clientWidth+1,left,right};}''')
            measures.append({'width':w,'label':label,'g':g});print('GEOM',w,label,'rows',len(g['rows']),'height',g['height'],flush=True)
            check(g['all'] and not g['overflow'],label+' : aucun champ ni sous-champ hors cadre')
            check(all(abs(r['left']-g['left'])<2 and abs(r['right']-g['right'])<2 for r in g['rows']),label+' : toute la largeur sur chaque ligne')
            check(all(max(r['ends'])-min(r['ends'])<2 and all(abs(h-36)<1 for h in r['heights']) for r in g['rows']),label+' : alignement et hauteur 36 px')
            if w>=1054 and label in ['SM','EQ']:check(len(g['rows'])<=2,label+' : deux lignes de champs sur écran large')
            if w in [1054,686,320]:ed.screenshot(path=str(caps/f'{label}_{w}.png'))
        r=lambda suffix:L('#papRenfo'+suffix)
        E("""()=>{const r=prescriptionModel.renforcement,s=r.seances[0],v=x=>({source:'seance',valeur:String(x)});papRenfoModifierSeance(r,s.id,{frequence:v(2),organisation:{format:'classique',restEx:'0'},exercices:['RM-01','RM-02'].map(id=>({id,dosage:{mode:'dyn',reps:'3',repDuration:'10',rest:'0',restReps:'0'}}))});}""")
        r('DetailToggle').click();r('SessionTabs').locator('[data-pap-session-id]').first.click();r('ToggleSelected').click() if r('SelectedList').is_hidden() else None;r('ExpandAll').click();ed=r('SelectedList').locator('.pv-dose-editor').first
        geo(ed,'R_dyn')
        fill(r('CommonSeries'),2);link=r('DurationReport').get_by_role('button',name='Séries — dosage commun (puis appliquer)');check(link.is_visible(),'R : lien même si commun prérempli non appliqué');before=E('JSON.stringify(prescriptionModel.renforcement)');link.click();check(E('JSON.stringify(prescriptionModel.renforcement)')==before and r('CommonSeries').evaluate('e=>document.activeElement===e'),'R : lien sans mutation');r('ApplyCommon').click();check(E('prescriptionModel.renforcement.seances[0].exercices.every(e=>String(e.dosage.series)==="2")'),'R : application volontaire')
        for prefix,kind,ids in [('papSouplesse','SM',['SM-02','SM-03']),('papEquilibre','EQ',['EQ-1-1','EQ-1-2'])]:
            sm=lambda suffix:L('#'+prefix+suffix);state=prefix+'State()';host=sm('V1');dose=lambda k:host.locator(f'[data-pap-sm-dose="{k}"]')
            E('''([prefix,ids])=>{const r=window[prefix+'State'](),s=r.seances[0];window[prefix+'Modifier'](r,'frequence','2',s.id);for(const id of ids){const e=window[prefix+'AjouterExercice'](r,s.id,id);for(const [k,v] of Object.entries({reps:'4',timedDuration:'15',durationBasis:'per_rep',rest:'0',restReps:'0'}))papSouplesseModifierExercice(r,s.id,e.occurrenceId,k,v);}papSouplesseModifierDosage(r,s.id,'TransitionSec','0');}''',[prefix,ids])
            sm('DetailToggle').click();sm('ToggleSelected').click() if sm('SelectedList').is_hidden() else None;sm('ExpandAll').click();ed=sm('SelectedList').locator('.pv-dose-editor').first;geo(ed,kind)
            # Both-sides and split preserve all fields and layout.
            ed.locator('[data-pap-sm-individual="side"]').select_option('separate');geo(ed,kind+'_DG');ed.locator('[data-pap-sm-individual="side"]').select_option('')
            sm('HideSelectedBottom').click();check(sm('SelectedList').is_hidden() and sm('HideSelectedBottom').is_hidden(),kind+' : bouton bas repli D');sm('HideExerciseChoiceBottom').click();check(sm('ExerciseChoiceBody').is_hidden(),kind+' : bouton bas catalogue')
            fill(dose('Series'),2);link=sm('DurationReport').get_by_role('button',name='Séries — dosage commun (puis appliquer)');check(link.is_visible(),kind+' : lien commun même si non appliqué');before=E('JSON.stringify('+state+')');link.click();check(dose('Series').evaluate('e=>e===document.activeElement') and E('JSON.stringify('+state+')')==before,kind+' : lien commun sans mutation');check(dose('Series').get_attribute('data-sm-duration-mark') is None,kind+' : champ renseigné non marqué comme manquant')
            # Reproduce exact P failure: missing tours AND series. Link from DurationReport in P must operate.
            sm('DoseFormat').select_option('circuit');fill(dose('RestToursSec'),0);sm('ProgressionToggle').click();check(sm('ProgressionQuick').is_visible() and sm('SelectedList').is_visible() and sm('SelectedList').locator('.pv-dose-editor:visible').count()==0,kind+' : entrée P compacte')
            before=E('JSON.stringify('+state+')');jump=sm('DurationReport').get_by_role('button',name='Nombre de tours',exact=True);check(jump.is_visible() and jump.is_enabled(),kind+' : lien tours P actif');jump.click();check(sm('ProgressionQuick').is_hidden() and sm('CorrectionReturn').is_visible() and sm('DoseTours').get_attribute('data-sm-correction') is not None,kind+' : accès exact tours en D');check(E('JSON.stringify('+state+')')==before,kind+' : aller correction sans mutation');fill(dose('Tours'),2);check(sm('ProgressionQuick').is_hidden(),kind+' : pas de retour avant retenue');sm('RetainSession').click();check(sm('ProgressionQuick').is_hidden(),kind+' : garde si séries encore absentes');
            # Correction commune puis retenue explicite, retour P sans recalcul.
            link.click();sm('ApplyCommon').click();check(E(state+'.seances[0].exercices.every(e=>e.dosage.series==="2")'),kind+' : application explicite séries');sm('RetainSession').click();check(sm('ProgressionQuick').is_visible() and sm('CorrectionReturn').is_hidden(),kind+' : retour P effectif après retenue');check(sm('ProgressionPreview').is_hidden(),kind+' : aucun recalcul implicite');check(sm('SelectedList').locator('.pv-dose-editor:visible').count()==0,kind+' : pas d’ouverture individuelle forcée après correction');
            sm('ExpandAll').click();check(sm('SelectedList').locator('.pv-dose-editor:visible').count()==2 and host.locator('[data-sm-p-target="exercice.reps"]:visible').count()==2,kind+' : développement volontaire et cibles actives');before=E('JSON.stringify('+state+')');check(sm('HideSelectedBottom').is_visible() and sm('HideSelectedBottom').is_enabled(),kind+' : masquer bas en P');sm('HideSelectedBottom').click();check(sm('SelectedList').is_hidden() and E('JSON.stringify('+state+')')==before,kind+' : repli P sans mutation');sm('BottomDetail').click();check(sm('SelectedList').is_hidden() and E('JSON.stringify('+state+')')==before,kind+' : état D replié restauré');
        check(not errors,'aucune exception JS');page.close()
    browser.close()
(caps/'geometry.json').write_text(json.dumps(measures,ensure_ascii=False,indent=2));print(f'{n}/{n} contrôles 7.10d-5b OK')
