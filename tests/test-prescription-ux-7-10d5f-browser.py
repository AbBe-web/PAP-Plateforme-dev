"""5f — contrôle de l'arbitrage réel, correction dirigée, préflight transactionnel."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import re,os
root=Path(__file__).resolve().parents[1];p=root/'medecin/generateur-crc/index.html';html=p.read_text()
html=re.sub(r'<script src="([^"]+)"></script>',lambda m:'' if m[1].startswith('https://') else '<script>'+(p.parent/m[1]).read_text()+'</script>',html)
html=re.sub(r'<link[^>]*href="../../css/style-global.css"[^>]*>',lambda m:'<style>'+(root/'css/style-global.css').read_text()+'</style>',html)
n=0;caps=Path(os.environ.get('PAP_CAPTURE_DIR','/tmp/pap5f/caps'));caps.mkdir(parents=True,exist_ok=True)
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox'])
    for w in map(int,os.getenv('PAP_WIDTHS','1054,390,320').split(',')):
        page=browser.new_page(viewport={'width':w,'height':1000});errors=[];page.on('pageerror',lambda e:errors.append(str(e)));page.on('dialog',lambda d:d.accept());page.route('**/*',lambda r:r.abort());page.set_content(html,wait_until='domcontentloaded',timeout=20000);page.set_default_timeout(4000)
        L=page.locator;E=page.evaluate
        def check(cond,label):
            global n
            assert cond,f'{w}: {label}; JS {errors}';n+=1;print('OK',w,label,flush=True)
        def click(s):L(s).click()
        E("""(()=>{const r=prescriptionModel.renforcement,s=r.seances[0],v=x=>({source:'seance',valeur:String(x)}),ids=['RM-01','RM-04','RM-06','RM-15','RM-17','RM-20','RM-24','RM-32','RM-33','RM-35'];papRenfoModifierSeance(r,s.id,{frequence:v(2),duree:v(20),organisation:{format:'classique',restEx:'20',warmup:'5',cooldown:'5'},exercices:ids.map((id,i)=>({id,dosage:{mode:['RM-32','RM-35'].includes(id)?'iso_repete':'dyn',series:'2',reps:'2',hold:['RM-32','RM-35'].includes(id)?'10':'',repDuration:'',rest:i?'60':'120',restReps:''}}))});})()""")
        click('#papRenfoDetailToggle');click('#papRenfoSessionTabs [data-pap-session-id]');report=L('#papRenfoDurationReport');check('27 min 36 s' in L('#papRenfoDurationValues').inner_text() and '24 min' in report.inner_text(),'R : exemple réel et minimum');check(report.locator('[data-renfo-arbitrage="accepter"]').is_visible() and 'estimée' in report.locator('[data-renfo-arbitrage="accepter"]').inner_text(),'R : choix estimatif explicite');check(report.locator('[data-renfo-arbitrage="souhaitee"]').count()==0,'R : ne pas retenir durée impossible');snap=E('JSON.stringify(prescriptionModel.renforcement)');report.locator('[data-renfo-arbitrage="corriger"]').click();check(E('document.activeElement.id')=='papRenfoCommonSeries','R : correction dirigée');check(E('JSON.stringify(prescriptionModel.renforcement)')==snap,'R : lien sans mutation');
        if w==1054:L('#papRenfoDurationPanel').screenshot(path=str(caps/'R_arbitrage.png'))
        report.locator('[data-renfo-arbitrage="accepter"]').click();check(E('prescriptionModel.renforcement.seances[0].statut')!='retenue','R : choix distinct de retenue');click('#papRenfoRetainSession');check(E('papRenfoDureeRetenue(prescriptionModel.renforcement,prescriptionModel.renforcement.seances[0].id)')==1656,'R : estimation retenue');check('≈' in L('#papRenfoVolume').inner_text(),'R : volume qualifié');
        E("""(()=>{const r=prescriptionModel.renforcement,s=r.seances[0];papProgressionHorizon(r,{valeur:6,unite:'semaines'});papProgressionModifierCibles(r,s.exercices.map(e=>({reference:{seanceId:s.id,parametre:'exercice.reps',occurrenceId:e.occurrenceId},choix:{methode:'cible',cible:4}})));})()""")
        click('#papRenfoProgressionToggle');before=E('JSON.stringify(prescriptionModel.renforcement.seances)');click('#papRenfoValidateSimple');summary=L('#papRenfoProgressionSummary');check(summary.is_visible() and summary.evaluate('e=>e.open') and L('#papRenfoCalendarBody table').is_hidden(),'R : progression estimative, synthèse repliée du calendrier');check('≈' in summary.inner_text() and 'Synthèse du plan calculé' in summary.inner_text(),'R : projection dérivée qualifiée');check(E('JSON.stringify(prescriptionModel.renforcement.seances)')==before,'R : S1 non modifiée');check(E('''(()=>{const r=prescriptionModel.renforcement,s=r.seances[0],x=papRenfoProgressionProjeterSemaine(r,s.id,6);return x.ok&&x.bilan.estimee&&x.bilan.dureeSecondes===x.calcul.total&&x.bilan.dureeSecondes>1656})()'''),'R : volume dérivé réel');L('#papRenfoPlanFrame .pv-calendar-retain').click();check('Synthèse du plan retenu' in summary.inner_text(),'R : validation explicite');
        if w==1054:summary.screenshot(path=str(caps/'R_estimation_progressive.png'))
        # Souplesse and Equilibre: a feasible initial budget, then a target causing an impossible projection.
        for prefix,kind,ids in [('papSouplesse','SM',['SM-02','SM-03']),('papEquilibre','EQ',['EQ-2-1','EQ-3-3'])]:
            sm=lambda suffix:L('#'+prefix+suffix);state=prefix+'State()'
            E('''([prefix,ids])=>{const r=window[prefix+'State'](),s=r.seances[0];window[prefix+'Modifier'](r,'frequence','2',s.id);window[prefix+'Modifier'](r,'duree','5',s.id);for(const id of ids){const e=window[prefix+'AjouterExercice'](r,s.id,id);for(const [k,v] of Object.entries({series:'2',reps:'2',timedDuration:'15',durationBasis:'per_rep',rest:'60',restReps:'0'}))papSouplesseModifierExercice(r,s.id,e.occurrenceId,k,v);}papSouplesseModifierDosage(r,s.id,'TransitionSec','0');if(!papSouplesseArbitrerDuree(r,s.id,'souhaitee'))throw Error('arbitrage souhaitée');if(!window[prefix+'Retenir'](r,s.id).ok)throw Error('fixture initiale');papSouplesseProgressionEnregistrerHorizon(r,s.id,{valeur:6,unite:'semaines'});for(const e of s.exercices)papSouplesseProgressionModifierCible(r,{seanceId:s.id,parametre:'exercice.series',occurrenceId:e.occurrenceId},6,2);}''',[prefix,ids])
            sm('DetailToggle').click();sm('ProgressionToggle').click();snap=E('JSON.stringify('+state+')');sm('ProgressionCalculate').click();check(sm('ProgressionPreview').is_hidden(),kind+' : aucun calendrier affiché');check(E('JSON.stringify('+state+')')==snap,kind+' : préflight transactionnel, aucune cible ni dose modifiée');check(E('!papSouplesseProgressionLireCalendrier('+state+','+state+'.seances[0].id)'),kind+' : aucun calendrier publié');review=sm('ProgressionReview');b=review.get_by_role('button',name='Revoir la cible de durée');check(b.is_visible(),kind+' : lien de correction visible');
            if w==1054:review.screenshot(path=str(caps/f'{kind}_preflight.png'))
            b.click();check(sm('V1').get_by_text('Cible',exact=True).count()>0,kind+' : accès à éditeur de cible');# Close any open editor before leaving test component.
            page.keyboard.press('Escape')
        check(not errors,'aucune exception JS');page.close()
    browser.close()
print(f'{n}/{n} contrôles 5f (arbitrage et cohérence) OK')
