"""RENFO-CLARIFICATION R3 : organisations explicites et UX conditionnelle."""

from pathlib import Path
from playwright.sync_api import sync_playwright
import os
import re

ROOT=Path(__file__).resolve().parents[1]
INDEX=ROOT/'medecin/generateur-crc/index.html'
html=INDEX.read_text()

def inline_script(match):
    src=match.group(1)
    if src.startswith('https://'):
        return ''
    return '<script>'+(INDEX.parent/src).read_text()+'</script>'

html=re.sub(r'<script src="([^"]+)"></script>',inline_script,html)
html=re.sub(
    r'<link[^>]*href="../../css/style-global.css"[^>]*>',
    lambda _match:'<style>'+(ROOT/'css/style-global.css').read_text()+'</style>',
    html
)

with sync_playwright() as pw:
    browser=pw.chromium.launch(
        executable_path=os.environ.get('CHROMIUM','/usr/bin/chromium'),
        args=['--no-sandbox']
    )
    checks=0
    for width in [1400,900,390,320]:
        page=browser.new_page(
            viewport={'width':width,'height':1000},
            has_touch=width<500,
            is_mobile=width<500
        )
        errors=[]
        page.on('pageerror',lambda error:errors.append(str(error)))
        page.on('console',lambda message:errors.append(message.text) if message.type=='error' else None)
        page.on('dialog',lambda dialog:dialog.accept())
        page.route('**/*',lambda route:route.abort())
        page.set_content(html,wait_until='domcontentloaded',timeout=20000)
        page.wait_for_timeout(200)
        page.set_default_timeout(5000)
        L=page.locator
        E=page.evaluate

        def check(value,label):
            global checks
            assert value,f'{width}px : {label} — JS {errors}'
            checks+=1
            print('OK',width,label,flush=True)

        L('#papRenfoDetailToggle').click()
        E("""(()=>{
          const r=papRenfoState(),s=r.seances[0];
          papRenfoModifierSeance(r,s.id,{
            organisation:{},
            exercices:[
              {id:'RM-01',dosage:{mode:'dyn_duree',baseDuration:'20',series:'8',rest:'20'}},
              {id:'RM-32',dosage:{mode:'iso',baseDuration:'20',series:'8',rest:'20'}}
            ]
          });
          renderPapRenfoSessionDose();renderExerciseLibrary();
        })()""")
        check(L('#papRenfoDoseFormat').input_value()=='','aucune organisation affichée par défaut')
        check(L('#papRenfoRoundsWrap').is_visible() and L('#papRenfoCommonSeriesWrap').is_visible(),
              'état initial : champs génériques tours/cycles et séries visibles')
        check(L('#papRenfoDoseRounds').is_disabled() and L('#papRenfoCommonSeries').is_disabled(),
              'état initial : champs structurels ambigus inactifs sans organisation')
        check(L('#papRenfoRoundsWrap label').inner_text().strip()=='Tours / cycles' and L('#papRenfoCommonSeriesWrap label').inner_text().strip()=='Séries',
              'état initial : libellés génériques explicites')
        check(L('#papRenfoRestExWrap').is_visible() and L('#papRenfoRestSeriesWrap').is_visible(),
              'état initial : transition et récupération post-exercice visibles')
        check(all(L(selector).is_hidden() for selector in [
            '#papRenfoCyclesWrap','#papRenfoCircuitSeriesWrap','#papRenfoRestRoundsWrap','#papRenfoRestCyclesWrap'
        ]),'état initial : seules les variantes conditionnelles restent masquées')
        result=E('papRenfoCalculDuree(papRenfoState(),papRenfoState().seances[0].id)')
        check(not result['complete'] and 'Organisation de la séance' in result['missing'],'aucun calcul successif implicite')
        L('#papRenfoDoseFormat').select_option('circuit_enchaine')
        check(L('#papRenfoDoseRounds').input_value()=='1' and E("papRenfoState().seances[0].organisation.rounds==='1'"),
              'choix explicite du circuit : un premier tour est initialisé')
        E("""(()=>{const r=papRenfoState(),s=r.seances[0];papRenfoModifierSeance(r,s.id,{organisation:{}});renderPapRenfoSessionDose();})()""")

        E("""(()=>{
          const r=papRenfoState(),s=r.seances[0];
          papRenfoModifierSeance(r,s.id,{dosageCommun:{
            baseDuration:'20',reps:'8',dynamicBasis:'reps',repDuration:'4',restReps:'20'
          }});
          renderPapRenfoSessionDose();
        })()""")
        check(L('#papRenfoDoseValuesRow > .pv-field:not([hidden])').evaluate_all('(xs)=>xs.map(x=>x.id||x.querySelector("input,select")?.id)')==[
            'papRenfoCommonBaseDuration','papRenfoCommonReps','papRenfoCommonDynamicBasisWrap',
            'papRenfoCommonRepDurationWrap','papRenfoCommonRestRepsWrap'
        ],'répétitions seules : ordre durée, répétitions, mode, durée/rép. et récupération/rép.')
        check(L('#papRenfoCommonRepDuration').locator('option').evaluate_all('(xs)=>xs.map(x=>x.value)')==[
            '','1','2','3','5','10','15','20','25','30','45','60'
        ],'durée par répétition : menu déroulant validé')
        E("""(()=>{
          const r=papRenfoState(),s=r.seances[0];
          papRenfoModifierSeance(r,s.id,{dosageCommun:{...s.dosageCommun,dynamicBasis:'duration_reps'}});
          renderPapRenfoSessionDose();
        })()""")
        check(L('#papRenfoCommonRepDurationWrap').is_hidden() and L('#papRenfoCommonRestRepsWrap').is_hidden(),'durée + répétitions : aucun repos entre répétitions affiché')
        check(E("""(()=>{const d=papRenfoState().seances[0].dosageCommun;return d.repDuration==='4'&&d.restReps==='20';})()"""),'valeurs communes masquées conservées')

        E("""(()=>{
          const r=papRenfoState(),s=r.seances[0];
          papRenfoModifierSeance(r,s.id,{organisation:{
            ...s.organisation,format:'circuit_enchaine',rounds:'1',series:'8',restRounds:'30',restSeries:'60',restEx:'20'
          }});
          renderPapRenfoSessionDose();renderExerciseLibrary();
        })()""")
        check(L('#papRenfoRoundsWrap').is_visible() and L('#papRenfoCircuitSeriesWrap').is_visible(),'circuit : tours et séries par tour visibles')
        check(L('#papRenfoRestCyclesWrap').is_hidden() and L('#papRenfoCommonSeriesWrap').is_hidden(),'circuit : paramètres successifs inactifs')
        check(L('#papRenfoRestRoundsWrap').is_hidden(),'circuit : repos entre tours masqué avec un seul tour')
        check(L('#papRenfoStructureRow > *:not([hidden])').evaluate_all('(xs)=>xs.map(x=>x.querySelector("select,input")?.id)')==[
            'papRenfoSessionEquipment','papRenfoDoseLevel','papRenfoDoseFormat','papRenfoDoseRounds','papRenfoCircuitSeries'
        ],'circuit : ordre matériel, modèle, organisation, tours et séries')
        check(L('#papRenfoRecoveryRow > :not([hidden])').evaluate_all('(xs)=>xs.map(x=>x.id||x.querySelector("input")?.id)')==[
            'papRenfoRestSeriesWrap','papRenfoRestExWrap','papRenfoPreparationPair'
        ],'circuit à un tour : ordre séries, transition, échauffement et retour au calme')
        result=E('papRenfoCalculDuree(papRenfoState(),papRenfoState().seances[0].id)')
        check(result['complete'] and result['total']==900,'circuit : calcul exact de 15 min')
        E("""(()=>{const r=papRenfoState(),s=r.seances[0];papRenfoModifierSeance(r,s.id,{organisation:{...s.organisation,rounds:'2'}});renderPapRenfoSessionDose();})()""")
        check(L('#papRenfoRestRoundsWrap').is_visible(),'circuit : repos entre tours visible à partir de deux tours')
        E("""(()=>{const r=papRenfoState(),s=r.seances[0];papRenfoModifierSeance(r,s.id,{organisation:{...s.organisation,rounds:'1'}});renderPapRenfoSessionDose();})()""")
        check(L('#papRenfoRestRoundsWrap').is_hidden() and E("papRenfoState().seances[0].organisation.restRounds==='30'"),'circuit : valeur masquée conservée et inactive')

        E("""(()=>{
          const r=papRenfoState(),s=r.seances[0];
          papRenfoModifierSeance(r,s.id,{organisation:{
            ...s.organisation,format:'classique',cycles:'1',restCycles:'120',restEx:'20'
          }});
          renderPapRenfoSessionDose();renderExerciseLibrary();
        })()""")
        check(L('#papRenfoCyclesWrap').is_visible() and L('#papRenfoCommonSeriesWrap').is_visible(),'successif : cycles et séries par exercice visibles')
        check(L('#papRenfoRestRoundsWrap').is_hidden() and L('#papRenfoCircuitSeriesWrap').is_hidden(),'successif : paramètres circuit inactifs')
        check(L('#papRenfoRestCyclesWrap').is_hidden(),'successif : récupération entre cycles masquée avec un seul cycle')
        check(L('#papRenfoStructureRow > *:not([hidden])').evaluate_all('(xs)=>xs.map(x=>x.querySelector("select,input")?.id)')==[
            'papRenfoSessionEquipment','papRenfoDoseLevel','papRenfoDoseFormat','papRenfoDoseCycles','papRenfoCommonSeries'
        ],'successif : ordre matériel, modèle, organisation, cycles et séries')
        check(L('#papRenfoRecoveryRow > :not([hidden])').evaluate_all('(xs)=>xs.map(x=>x.id||x.querySelector("input")?.id)')==[
            'papRenfoRestExWrap','papRenfoRestSeriesWrap','papRenfoPreparationPair'
        ],'successif à un cycle : ordre transition, post-exercice, échauffement et retour au calme')
        check(L('#papRenfoPreparationPair > .pv-field').evaluate_all('(xs)=>xs.map(x=>x.querySelector("input")?.id)')==[
            'papRenfoDoseWarmup','papRenfoDoseCooldown'
        ],'échauffement et retour au calme restent groupés dans cet ordre')
        check(L('#papRenfoRestSeriesLabel').inner_text().strip().startswith('Récup. entre séries'),'successif : libellé court validé')
        result=E('papRenfoCalculDuree(papRenfoState(),papRenfoState().seances[0].id)')
        check(result['complete'] and result['total']==620,'successif : calcul exact de 10 min 20 s')
        E("""(()=>{const r=papRenfoState(),s=r.seances[0];papRenfoModifierSeance(r,s.id,{organisation:{...s.organisation,cycles:'2'}});renderPapRenfoSessionDose();})()""")
        check(L('#papRenfoRestCyclesWrap').is_visible(),'successif : récupération entre cycles visible à partir de deux cycles')
        E("""(()=>{const r=papRenfoState(),s=r.seances[0];papRenfoModifierSeance(r,s.id,{organisation:{...s.organisation,cycles:'1'}});renderPapRenfoSessionDose();})()""")
        check(L('#papRenfoRestCyclesWrap').is_hidden() and E("papRenfoState().seances[0].organisation.restCycles==='120'"),'successif : valeur masquée conservée et inactive')

        E("""(()=>{const r=papRenfoState(),s=r.seances[0];papRenfoModifierSeance(r,s.id,{organisation:{...s.organisation,cycles:'2'},dosageCommun:{...s.dosageCommun,dynamicBasis:'reps'}});renderPapRenfoSessionDose();})()""")
        geometry=E("""(()=>{const grid=document.querySelector('#papRenfoFieldsGrid'),gr=grid.getBoundingClientRect(),fields=[...grid.querySelectorAll('.pv-field:not([hidden])')].filter(x=>x.offsetParent!==null),rows=new Map(),controlsFill=[];for(const field of fields){const control=field.querySelector(':scope > .pv-dose-time, :scope > input, :scope > select');if(!control)continue;const fr=field.getBoundingClientRect(),r=control.getBoundingClientRect(),key=Math.round(r.top);controlsFill.push(Math.abs(r.width-fr.width)<=2);if(!rows.has(key))rows.set(key,[]);rows.get(key).push(r);}const lines=[...rows.values()].map(row=>row.sort((a,b)=>a.left-b.left));return {rows:lines.length,filled:lines.every(row=>Math.abs(row[0].left-gr.left)<=2&&Math.abs(row.at(-1).right-gr.right)<=2),equalGaps:lines.every(row=>row.slice(1).every((r,i)=>Math.abs((r.left-row[i].right)-8)<=1.5)),controlsFill:controlsFill.every(Boolean)};})()""")
        if width==1400:
            check(geometry['rows']==2,'gabarit complet : deux lignes lorsque la largeur le permet')
        elif width==900:
            check(geometry['rows']==3,'gabarit complet : seuil stable à trois lignes sous la largeur requise')
        check(geometry['filled'],'chaque ligne visible occupe toute la largeur disponible')
        check(geometry['equalGaps'],'espacement identique de 8 px entre tous les champs d’une ligne')
        check(geometry['controlsFill'],'chaque contrôle occupe toute la largeur de son emplacement')

        if L('#papRenfoToggleSelected').get_attribute('aria-expanded')=='false':
            L('#papRenfoToggleSelected').click()
        rows=L('#papRenfoSelectedList [data-pap-occurrence-id]')
        if rows.nth(0).locator('[data-pap-dose-toggle]').get_attribute('aria-expanded')=='false':
            rows.nth(0).locator('[data-pap-dose-toggle]').click()
        check(L('#papRenfoDose-0-series').is_visible() and L('#papRenfoDose-0-rest').is_visible(),'Détails successifs : séries et récupération post-exercice')
        check(L('[data-pap-exercise-time="restAfter"]').first.is_visible(),'Détails successifs : transition spécifique')
        check(not errors and E('document.documentElement.scrollWidth<=window.innerWidth+2'),'aucune exception ni débordement global')
        page.close()
    browser.close()
    print(f'{checks} contrôles UX organisations R3 OK',flush=True)
