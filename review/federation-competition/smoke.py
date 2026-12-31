import os
from pathlib import Path
from playwright.sync_api import sync_playwright
here=Path(__file__).resolve().parent
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.environ.get('KX_CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox'])
 for w,h in [(360,800),(390,844),(844,390),(768,1024),(1280,800)]:
  p=b.new_page(viewport={'width':w,'height':h});errors=[];p.on('pageerror',lambda e: errors.append(str(e)))
  p.goto((here/'KOMBAX-Competiciones-Federacion-MUESTRA.html').as_uri())
  assert p.evaluate('document.documentElement.scrollWidth <= innerWidth')
  data=p.evaluate('''() => [...document.querySelectorAll('button,select')].filter(e=>e.getBoundingClientRect().width && e.getBoundingClientRect().height).map(e=>[e.textContent,e.getBoundingClientRect().height])''')
  assert all(height >= 24 for _,height in data),data
  p.keyboard.press('Tab');assert p.evaluate("document.activeElement.matches('button:focus-visible,select:focus-visible')")
  assert p.locator('.metric strong').all_text_contents()==['3','95','39','25']
  p.get_by_role('button',name='Avalados').click()
  assert p.get_by_role('button',name='Mesa de combate').count()==0
  assert p.locator('.metric strong').all_text_contents()==['1','25','8','5']
  p.get_by_role('button',name='Organizados').click();assert p.get_by_role('button',name='Mesa de combate').count()==2
  p.get_by_role('button',name='Mesa de combate').first.click()
  assert 'Título en juego' in p.locator('#deskPreview').inner_text() and p.locator('#deskPreview').is_visible()
  if w==390:p.screenshot(path=str(here/'fed-desk-390.png'),full_page=False)
  p.get_by_role('dialog').get_by_role('button',name='Cerrar').click()
  p.get_by_role('button',name='Todos').click()
  p.get_by_role('button',name='Calendario',exact=True).click();assert '3 eventos · 2 campeonatos' in p.locator('#calendar').inner_text();assert p.locator('.months article').count()==12;assert p.evaluate('document.documentElement.scrollWidth <= innerWidth')
  p.get_by_role('button',name='Historial',exact=True).click();assert p.get_by_text('No hay eventos con estos filtros.').is_visible()
  p.get_by_role('button',name='Resultados',exact=True).click();assert not p.locator('#eventPanel').is_visible()
  p.get_by_role('button',name='Resumen',exact=True).click();assert p.locator('#eventPanel').is_visible()
  p.get_by_role('button',name='Abrir agenda y coordinación').click();p.get_by_role('dialog').get_by_role('button',name='Cerrar').click()
  if w in [390,1280]:p.screenshot(path=str(here/f'fed-comp-{w}.png'),full_page=True)
  p.get_by_role('button',name='Ver vista de club vinculado').click()
  assert p.get_by_role('button',name='Mesa de combate').count()==0
  assert p.locator('.metric strong').all_text_contents()==['3','13','0','0']
  p.get_by_label('Temporada').select_option('2026')
  assert p.locator('.metric strong').all_text_contents()==['1','6','3','2']
  p.get_by_role('button',name='Consultar / solicitar revisión').click();assert 'Solo consulta' in p.get_by_role('dialog').inner_text();p.get_by_role('dialog').get_by_role('button',name='Cerrar').click()
  p.get_by_role('button',name='Historial',exact=True).click()
  p.locator('#awards summary').click()
  assert 'Título de temporada' in p.locator('#awardList').inner_text() and 'trofeo de equipo' not in p.locator('#awardList').inner_text().lower()
  assert p.locator('[data-award]').count()==0
  if w==390:p.screenshot(path=str(here/'fed-club-awards-390.png'),full_page=True)
  p.get_by_role('button',name='Volver a vista federación').click()
  p.get_by_role('button',name='Historial',exact=True).click()
  if p.locator('#awards').get_attribute('open') is None:p.locator('#awards summary').click()
  assert 'trofeo de equipo' in p.locator('#awardList').inner_text().lower()
  assert p.get_by_role('button',name='Revisar evidencia').count()==2
  if w==390:p.screenshot(path=str(here/'fed-awards-390.png'),full_page=True)
  p.get_by_role('button',name='Revisar evidencia').first.click();assert 'La muestra no valida' in p.get_by_role('dialog').inner_text();p.get_by_role('dialog').get_by_role('button',name='Cerrar').click()
  p.get_by_role('button',name='Ver vista de club vinculado').click()
  p.get_by_role('button',name='Vista del informe').click();assert '1 eventos · 6 inscripciones · 3 resultados oficiales' in p.get_by_role('dialog').inner_text();p.get_by_role('dialog').get_by_role('button',name='Cerrar').click()
  assert p.evaluate('document.documentElement.scrollWidth <= innerWidth') and not errors
  if w==390:p.screenshot(path=str(here/'fed-club-390.png'),full_page=True)
  p.close();print(f'PASS {w}×{h}: organización, aval sin Mesa, vista club separada, filtros y resumen.')
 b.close()

