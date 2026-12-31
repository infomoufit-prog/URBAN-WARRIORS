"""Isolated browser acceptance. Requires Playwright/Chromium. Set KX_CHROMIUM when needed."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright
here=Path(__file__).resolve().parent
screens=os.environ.get('KX_SCREENSHOTS')
def run(page, width, height):
    errors=[]
    page.on('pageerror',lambda err:errors.append(str(err)))
    page.goto((here/'KOMBAX-Mesa-de-combate-MUESTRA.html').as_uri())
    page.get_by_role('button',name='Explorar eventos',exact=True).click()
    page.get_by_role('button',name='Ver evento').click()
    page.get_by_role('button',name='Abrir mesa',exact=True).wait_for()
    if screens:page.screenshot(path=str(Path(screens)/f'portada-{width}.png'),full_page=True)
    page.get_by_role('button',name='Abrir mesa',exact=True).click()
    page.get_by_role('heading',name='Mesa de combate').wait_for()
    def metrics():return page.locator('.metrics strong').all_text_contents()
    def fit():assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    assert metrics()==['2','1','1'];fit()
    if screens:page.screenshot(path=str(Path(screens)/f'mesa-{width}.png'),full_page=True)
    page.get_by_role('button',name='Pantalla de sala').click()
    display=page.locator('.screen');display.wait_for()
    assert not any(n in display.inner_text() for n in ['Alba','Coral','Delta','Norte','Sur','Jade','Sol','Atlas'])
    assert display.get_by_role('button').count()==1;fit()
    page.get_by_role('button',name='Volver a la mesa').click()
    page.get_by_role('button',name='Anotar resultado').click()
    page.get_by_label('Resultado',exact=True).select_option('3');page.get_by_role('button',name='Guardar',exact=True).click()
    assert metrics()==['2','0','2']
    page.get_by_role('button',name='Iniciar siguiente combate').click()
    assert metrics()==['1','1','2']
    page.get_by_role('button',name='+ Añadir',exact=True).click()
    page.get_by_label('Esquina roja').select_option('1');page.get_by_label('Esquina azul').select_option('1')
    page.get_by_role('button',name='Guardar',exact=True).click()
    assert 'Revisa' in page.get_by_role('alert').inner_text();assert metrics()==['1','1','2']
    page.get_by_label('Esquina azul').select_option('6');page.get_by_label('Categoría').select_option('3')
    page.get_by_role('button',name='Guardar',exact=True).click();assert metrics()==['2','1','2']
    page.get_by_role('button',name='Adelantar').click()
    page.get_by_role('button',name='Editar').first.click()
    page.get_by_label('Categoría').select_option('2');page.get_by_role('button',name='Guardar',exact=True).click()
    page.reload();assert metrics()==['2','1','2']; assert 'Coral / Sol' in page.locator('.row').nth(3).inner_text()
    page.get_by_role('button',name='‹ Volver').click()
    page.get_by_role('button',name='Abrir mesa del interclub').click()
    page.get_by_role('button',name='Abrir mesa',exact=True).click()
    assert metrics()==['2','1','1']; assert not errors,errors;fit()
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get('KX_CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox'])
    for w,h in [(360,800),(390,844),(844,390),(768,1024),(1280,800)]:
        page=browser.new_page(viewport={'width':w,'height':h});run(page,w,h);page.close();print(f'PASS {w}×{h}: dos entradas, estados, sala privada, guardar/editar/reordenar, reentrada y aislamiento.')
    browser.close()
