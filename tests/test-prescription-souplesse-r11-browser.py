from pathlib import Path
from playwright.sync_api import sync_playwright
import re,os
root=Path(__file__).resolve().parents[1];p=root/'medecin/generateur-crc/index.html';html=p.read_text()
html=re.sub(r'<script src="([^"]+)"></script>',lambda m:'' if m[1].startswith('https://') else '<script>'+(p.parent/m[1]).read_text()+'</script>',html)
html=re.sub(r'<link[^>]*href="../../css/style-global.css"[^>]*>',lambda m:'<style>'+(root/'css/style-global.css').read_text()+'</style>',html)
with sync_playwright() as pw:
 browser=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
 for w in [1100,740,390,320]:
  page=browser.new_page(viewport={'width':w,'height':1000});errors=[];page.on('pageerror',lambda e:errors.append(str(e)));page.on('dialog',lambda d:d.accept());page.route('**/*',lambda r:r.abort());page.set_content(html,wait_until='domcontentloaded',timeout=20000);page.set_default_timeout(5000)
  L=page.locator;E=page.evaluate
  def sm(id):return L('#papSouplesse'+id)
  def dose(k):return L(f'#papSouplesseV1 [data-pap-sm-dose="{k}"]')
  def fill(el,v):
   if el.evaluate('e=>e.readOnly'):
    el.click();L('#papRenfoSuggestionPortal [data-pap-manual]').click()
   el.fill(str(v));el.blur()
  def state():return E('papSouplesseState().seances[0]')
  sm('DetailToggle').click()
  assert sm('ToursWrap').is_visible() and dose('Tours').is_disabled()
  assert sm('ToursLabel').inner_text()=='Tours / cycles'
  assert sm('SeriesLabel').inner_text()=='Séries'
  assert sm('DynamicBasisWrap').is_visible() and dose('DynamicBasis').is_disabled()
  def check_width():
   for id in ['CommonGrid','RestGrid']:
    row=sm(id);r=row.bounding_box()
    v=[x.bounding_box() for x in row.locator(':scope > .pv-field:visible, :scope > .pv-sm-prep-pair > .pv-field:visible').all()]
    assert abs(max(x['x']+x['width'] for x in v)-(r['x']+r['width']))<3,(w,id,r,v)
    assert abs(min(x['x'] for x in v)-r['x'])<3,(w,id,r,v)
    for x in v:assert x['x']>=r['x']-1 and x['x']+x['width']<=r['x']+r['width']+1,(w,id,x,r)
   for k in ['Warmup','Cooldown']:
    inp=dose(k);a=inp.bounding_box();b=inp.locator('..').bounding_box();assert abs(a['width']-b['width'])<3,(w,k,a,b)
  check_width()
  dose('Format').select_option('successive');assert sm('CyclesWrap').is_visible()
  fill(dose('Cycles'),2);assert sm('RestCyclesWrap').is_visible()
  assert sm('SeriesLabel').inner_text()=='Séries / exercice';check_width()
  fill(dose('RestCyclesSec'),20)
  fill(dose('Series'),8);fill(dose('Time'),20);fill(dose('Reps'),4)
  assert sm('ApplyCommon').is_disabled()
  dose('DynamicBasis').select_option('reps')
  assert sm('RepDurationWrap').is_visible() and sm('RestRepsWrap').is_visible()
  dose('RepDuration').select_option('5');fill(dose('RestRepsSec'),5)
  check_width()
  sm('SessionCard').screenshot(path=f'/tmp/r12-common-{w}.png')
  ex=L('#papSouplesseExerciseLibrary [data-pap-exercise-id="SM-09"]');ex.check()
  sm('ApplyCommon').click()
  assert state()['exercices'][0]['dosage']['dynamicBasis']=='reps',state()
  assert state()['exercices'][0]['dosage']['reps']=='4'
  if sm('SelectedList').is_hidden():sm('ToggleSelected').click()
  sm('ExpandAll').click()
  row=sm('SelectedList').locator('[data-sm-occurrence]').first
  field=lambda k:row.locator(f'[data-pap-sm-individual="{k}"]:visible').last
  assert field('repDuration').is_visible() and field('restRepsSec').is_visible()
  field('dynamicBasis').select_option('duration_reps')
  assert not field('repDuration').count()
  fill(field('timedDuration'),20)
  assert state()['exercices'][0]['dosage']['reps']=='4'
  assert not field('restRepsSec').count()
  field('dynamicBasis').select_option('reps')
  assert field('repDuration').input_value()=='5'
  row.screenshot(path=f'/tmp/r12-details-{w}.png')
  dose('Format').select_option('circuit');assert sm('CyclesWrap').is_hidden() and sm('ToursWrap').is_visible()
  assert sm('ToursLabel').inner_text()=='Tours de circuit' and sm('SeriesLabel').inner_text()=='Séries / tour';check_width()
  dose('Format').select_option('successive');assert dose('Cycles').input_value()=='2'
  assert not errors,errors
  print('OK',w,'cycles, largeur, arbitrage, application, détails, rétention, aucune erreur JS',flush=True)
  page.close()
 browser.close()
