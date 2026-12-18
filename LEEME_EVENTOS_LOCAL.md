# Probar Kombax Events en Windows
1. Descomprime todo el ZIP en una carpeta nueva. No lo copies al repositorio de producción.
2. Abre ABRIR_EVENTOS_LOCAL.cmd. Requiere Node.js 22 o superior y no necesita instalar módulos ni conectar con Netlify o Supabase.
3. En Edge elige Organización, pulsa «Usar esta cuenta» y abre Mensajería o la ficha de prueba. En el grupo Organización puedes generar un enlace para nueva@example.test. En una segunda ventana InPrivate, abre ese enlace, selecciona «Invitado sin perfil público», vuelve a la pestaña de invitación y acepta.
4. Si necesitas empezar otra vez, cierra la ventana de terminal «Kombax Events local» y vuelve a arrancar. La base de datos ficticia es temporal y no conserva mensajes.
5. En este paquete de validación el chat de texto forma parte del código compilado. Los adjuntos en servidor y la prueba de correo real siguen pendientes; la demo no envía correos ni conecta con las tablas de los clubes.
