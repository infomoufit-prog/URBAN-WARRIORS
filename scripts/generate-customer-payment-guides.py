"""Public customer guides. Historical file paths remain stable for installed clients."""
from pathlib import Path
from reportlab.pdfgen import canvas
from reportlab.lib.colors import HexColor
from reportlab.lib.pagesizes import A4
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfbase import pdfmetrics
from reportlab.lib.utils import ImageReader
from reportlab.pdfbase.pdfmetrics import stringWidth

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'web/assets/docs'
LOGO = ROOT / 'web/assets/brand/kombax-symbol-white.png'
pdfmetrics.registerFont(TTFont('Kx', '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'))
pdfmetrics.registerFont(TTFont('KxB', '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'))
W,H=A4
BG=HexColor('#090B0E'); PANEL=HexColor('#171B20'); LINE=HexColor('#30343B'); TEXT=HexColor('#F4F5F7'); MUTED=HexColor('#B4BCC7'); RED=HexColor('#F14552'); GREEN=HexColor('#71E0AC')
def text(c,s,x,y,n=11,font='Kx',color=TEXT):
    c.setFillColor(color); c.setFont(font,n); c.drawString(x,y,s)
def wrap(c,s,x,y,w,n=10.4,font='Kx',color=MUTED):
    lines=[]; line=''
    for word in s.split():
        trial=(line+' '+word).strip()
        if stringWidth(trial,font,n)>w and line:
            lines.append(line);line=word
        else: line=trial
    if line: lines.append(line)
    for line in lines:
        text(c,line,x,y,n,font,color);y-=n*1.48
    return y
def box(c,x,y,w,h):
    c.setFillColor(PANEL);c.setStrokeColor(LINE);c.roundRect(x,y,w,h,12,fill=1,stroke=1)
def base(c,title,kicker,number):
    c.setFillColor(BG);c.rect(0,0,W,H,fill=1,stroke=0)
    c.setFillColor(RED);c.rect(0,H-8,W,8,fill=1,stroke=0)
    c.drawImage(ImageReader(str(LOGO)),42,H-91,46,46,mask='auto')
    text(c,'KOMBAX',102,H-62,19,'KxB')
    text(c,kicker.upper(),42,H-117,10,'KxB',RED)
    text(c,title,42,H-151,23,'KxB')
    c.setStrokeColor(LINE);c.line(42,H-178,W-42,H-178)
    text(c,'KOMBAX  ·  GUÍA DE COBROS',42,31,9,'KxB',MUTED)
    text(c,str(number).zfill(2),W-66,31,9,'KxB',MUTED)
def page(c,title,kicker,number,intro,items):
    base(c,title,kicker,number)
    y=wrap(c,intro,42,H-204,W-84,11.1)+(-20)
    for heading,body in items:
        # Measure the exact same wrapped lines in advance. If a box would run off page, fail the build.
        words=body.split();line='';count=1
        for word in words:
            trial=(line+' '+word).strip()
            if stringWidth(trial,'Kx',10.4)>W-116 and line: count+=1;line=word
            else: line=trial
        h=47+count*15.4
        if y-h<57: raise ValueError(f'Contenido fuera de página: {title}')
        box(c,42,y-h,W-84,h)
        text(c,heading,58,y-25,12,'KxB')
        wrap(c,body,58,y-45,W-116)
        y-=h+13
    c.showPage()
def cover(c,title,subtitle):
    c.setFillColor(BG);c.rect(0,0,W,H,fill=1,stroke=0)
    c.setFillColor(RED);c.rect(0,H-9,W,9,fill=1,stroke=0)
    c.drawImage(ImageReader(str(LOGO)),42,H-180,116,116,mask='auto')
    text(c,'KOMBAX',42,H-222,25,'KxB')
    text(c,'GESTIÓN PROFESIONAL',42,H-293,11,'KxB',RED)
    text(c,title,42,H-337,28,'KxB')
    wrap(c,subtitle,42,H-369,W-84,13)
    box(c,42,H-540,W-84,108)
    text(c,'Tu dinero, en tu cuenta',58,H-461,14,'KxB')
    wrap(c,'Stripe procesa los pagos y los abonos en la cuenta vinculada del negocio. KOMBAX organiza la gestión y refleja el estado que recibe.',58,H-489,W-116,11)
    text(c,'Club · Federación · Marca · Organizador',42,80,11,'KxB',MUTED)
    c.showPage()
pages=[
 ('Antes de cobrar','01 · Activación','La disponibilidad depende de los servicios contratados, los permisos, la cuenta de pago y los requisitos de Stripe. Una pantalla visible no significa que el cobro esté habilitado.',[
 ('1. Elige el espacio correcto','Entra en Finanzas de Mi Club, Mi Federación, Mi Showcase o Mis Eventos según corresponda. Cada entidad debe operar con su propia cuenta de cobro.'),
 ('2. Revisa los métodos de cobro','Consulta si la cuenta está vinculada y si permite cobrar con tarjeta o domiciliación. Los métodos pueden tener estados diferentes.'),
 ('3. Completa los requisitos','Si falta verificar la identidad o configurar la cuenta bancaria de abono, abre la gestión segura de Stripe. No compartas contraseñas ni datos bancarios en un chat.'),
 ('4. Haz una prueba','Comprueba el recorrido en modo de prueba: pago aceptado, rechazado y estado conciliado. Una prueba no mueve dinero real ni acredita que los pagos reales estén activos.')]),
 ('Tarjeta y domiciliación','02 · Métodos','Selecciona el método compatible con el servicio y revisa el estado antes de dar un pago por recibido.',[
 ('Tarjeta online','Permite cobrar inmediatamente por un medio seguro cuando el servicio y la cuenta comercial están habilitados. El cliente introduce sus datos en la pantalla de pago protegida.'),
 ('Domiciliación SEPA','En servicios compatibles, el titular de la cuenta autoriza el mandato y el cobro puede tardar varios días en confirmarse. Un mandato no es un pago realizado.'),
 ('Efectivo o transferencia','Si el espacio admite el registro manual, comunica el pago y espera la validación correspondiente. No se convierte en pago con tarjeta ni se da por cobrado automáticamente.'),
 ('Pagos pendientes','Consulta el estado antes de repetir una operación. No registres dos veces un ingreso que ya figure como confirmado.')]),
 ('Cobro presencial','03 · En el móvil','Si tu cuenta permite el cobro presencial, elige el canal que ofrezca la pantalla para tu dispositivo. No todos los móviles ni planes son compatibles.',[
 ('Móvil Android compatible','La opción de acercar una tarjeta requiere la aplicación compatible, la cuenta de cobro activada y que el dispositivo cumpla los requisitos de seguridad.'),
 ('iPhone o navegador','Si el cobro por proximidad no está habilitado, utiliza el enlace o el código QR de pago cuando aparezca disponible. El cliente abre el pago seguro desde su móvil.'),
 ('Importe y concepto','Indica el importe, el concepto y, si está disponible, la referencia a la cuota o servicio. Comprueba los datos antes de crear la solicitud de pago.'),
 ('Confirmación','Espera a que figure el resultado confirmado. Si no consta el pago, revisa su historial antes de emitir otra solicitud.')]),
 ('Control de ingresos','04 · Seguimiento','No confundas una solicitud de pago, un pago comunicado y un pago confirmado. El estado real determina el seguimiento.',[
 ('Pendiente','El pago aún no está confirmado. Consulta el historial o espera la respuesta del medio de pago.'),
 ('Confirmado','El pago está registrado como recibido. Consulta el ingreso, su referencia y el documento disponible según el servicio.'),
 ('Rechazado o devuelto','Revisa el motivo y el saldo pendiente antes de volver a cobrar. Una devolución puede modificar el estado de un ingreso anterior.'),
 ('Recibos e informes','Un recibo acredita lo que consta según el registro. Las facturas fiscales y obligaciones legales son distintas de un justificante interno; usa la documentación que corresponda.')]),
 ('Ejemplos por entidad','05 · Operación','Ejemplos ilustrativos, sujetos a los servicios y formas de cobro habilitados. No son operaciones reales.',[
 ('Club · 60 €','Cuota mensual. Comprueba el alumno, el mes y si ya se registró un pago antes de crear un cargo adicional.'),
 ('Federación · 35 €','Licencia o inscripción. Selecciona la organización que corresponde y revisa el concepto.'),
 ('Marca · 42 €','Producto. Comprueba el pedido, el importe y las condiciones de entrega antes de cobrar.'),
 ('Organizador · 25 €','Entrada. Consulta el pedido y las entradas emitidas después de la confirmación del pago.')]),
 ('Ayuda y seguridad','06 · Buenas prácticas','Assist puede orientarte sobre el recorrido de cobro. La disponibilidad de las gestiones depende de los permisos y funciones activas.',[
 ('Preguntas útiles','“¿Qué requisito me falta para cobrar?” · “¿Cómo consulto una domiciliación pendiente?” · “¿Dónde veo el recibo de una cuota?”'),
 ('Protege tus datos','No escribas números completos de tarjeta, códigos de seguridad, contraseñas ni credenciales bancarias en el chat. Completa las verificaciones en el espacio seguro del proveedor de pago.'),
 ('Si algo falla','No repitas un cobro sin comprobar su estado. Revisa la cuenta, el permiso y el historial de la operación. Si continúa bloqueado, contacta con soporte.'),
 ('Antes de recibir dinero real','Verifica que los métodos estén activados y realiza las comprobaciones necesarias. Una cuenta de prueba no permite certificar el cobro real.')]),
]
def generate(filename,title,subtitle,selected):
    c=canvas.Canvas(str(OUT/filename),pagesize=A4,invariant=1,pageCompression=1)
    c.setTitle(title+' · KOMBAX');c.setAuthor('KOMBAX');c.setSubject('Guía de uso para clientes')
    cover(c,title,subtitle)
    for i,index in enumerate(selected,2):
        page(c,*pages[index][:2],i,*pages[index][2:])
    c.save()
generate('GUIA_KOMBAX_COBROS_STRIPE_SEPA_R80.pdf','Guía de cobros','Tarjeta, domiciliación y control de ingresos de tu entidad.',[0,1,3,4,5])
generate('GUIA_KOMBAX_COBROS_TAP_TO_PAY_IPHONE_R81.pdf','Guía de métodos de cobro','Tarjeta, domiciliación y cobro presencial desde tu móvil.',[0,1,2,3,4,5])
