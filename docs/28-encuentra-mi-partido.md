# Paquete 19 — Encuentra mi partido

Responsable: Joy. Fecha: 27/11/2026. Rama: feat/encuentra-partido.
Base: main después del merge de fix/sonido-clics con el ajuste 18c.
El instalador verifica las huellas de los archivos existentes antes de escribir.

## Cierre del punto 2: sonido

Joy confirma en la versión publicada que se cumplen todos los puntos de revisión
en ordenador y móvil: avisos solo al activar/desactivar, hover desde Perfil y otras
páginas, escritura, clics móviles y apagado persistente. Confirmación recibida
el 27/11/2026. El punto 2 queda aceptado. No se modifica el sonido en este paquete.

## Siguiente punto de Joy: primer efecto WOW

La opción Encuentra de la navegación abre /encuentra-partido, pública.
El usuario elige deportes, día, franja y presupuesto. Puede buscar partidos
abiertos con plazas, horas libres para organizar uno o ambas alternativas.
Cada resultado explica su encaje, conserva los datos al continuar y se sitúa en
el mapa. La búsqueda es determinista sobre datos de la base, sin un servicio de IA
externo ni resultados inventados.

Pádel o tenis significa OR: puede recomendar dos clubes distintos, aunque ninguno
ofrezca los dos deportes. Esto no cambia el filtro AND del mapa de clubes existente.

## Reglas

- Día entre hoy y los próximos 90 días. Horas enteras, desde 00 hasta 24, con final
  posterior al inicio. Los intervalos propuestos caben por completo en la franja.
- Uno a 32 deportes existentes. Un deporte repetido, desconocido o una estructura
  de filtro incorrecta produce validación en español, sin consultas ambiguas.
- Presupuesto total de la pista de 0 a 9999,99 €, con punto o coma y dos decimales
  como máximo. Se transforma en céntimos enteros, sin redondeos de coma flotante.
- Las pistas ofrecen intervalos de una hora dentro de su horario. No se proponen
  horas iniciadas, reservas confirmadas ni retenciones de pago activas. Se usa la
  misma consulta UNION de reservas y retenciones que protege la disponibilidad.
- Las reservas canceladas y retenciones caducadas no ocupan horas. Buscar no cambia
  su estado, no crea reservas ni retiene plazas.
- Los partidos deben estar confirmados, abiertos, futuros, dentro de la franja y
  tener plazas reales según la capacidad del deporte. Se usa su precio histórico,
  aunque haya cambiado la tarifa actual de la pista.
- Se excluyen partidos propios y aquellos en los que ya participa el usuario.
  Los restringidos requieren nivel real compatible en su perfil; a un visitante
  solo se le ofrecen partidos sin restricción de nivel.
- Orden: primero partidos con plaza; después precio, hora e identidad estable.
  Se muestran hasta 24 opciones y se indica cuándo hay más; no se afirma que la
  lista visible sea completa. El mapa representa esas opciones visibles.
- Se muestra el importe total de la reserva, no un precio por participante. Unirse
  a un partido no añade un pago en la demo actual.

La lectura informa de lo que había disponible al consultar; no garantiza un hueco
hasta confirmarlo. Los controladores de reserva y participación siguen aplicando
sus validaciones y bloqueos al continuar. No se modifica el pago ni sus permisos.

## Interfaz

- Formulario por GET, seleccionable también sin JavaScript. Mantiene la selección
  y muestra errores 422 en la misma página, sin bucles de redirección.
- Acceso rápido a mañana, 18–22 h, con fecha generada por el servidor.
- Tarjetas con ilustración identificada, tipo de opción, día de la búsqueda,
  horario, club/pista, precio y razones concretas.
- Mapa con un marcador por club; Ver en mapa destaca sus tarjetas. Se respetan
  las preferencias de movimiento reducido. Los nombres siempre son nodos de texto.
- Si faltan Leaflet, teselas o coordenadas válidas, la lista conserva sus enlaces.
  Sin JavaScript se puede buscar y continuar; solo se pierde la mejora del mapa.
- Elegir una pista lleva al deporte, día, pista y hora concretos. La ficha nunca
  marca una hora ocupada como seleccionada. Los partidos enlazan con su tarjeta.

## Archivos

- MatchFinderController: validación y respuestas HTML/JSON.
- MatchFinder: lectura y razones; sin operaciones de escritura.
- routes/web.php: dos rutas de lectura con auth.session, compatible con visitantes.
- ClubController y ficha del club: preselección opcional validada; conserva old().
- Tarjetas de partidos: anclas estables. Navegación compartida: acceso Encuentra.
- Vista finder/index, match-finder.css y match-finder.js: formulario, tarjetas y mapa.
- MatchFinderTest: 17 casos PHP. match-finder.test.mjs: 13 casos JavaScript.

El JSON no contiene nombres, correos ni identificadores de participantes, propietarios
ni pagos. La respuesta, que puede variar por el nivel de la cuenta, usa private,
no-store. El script de datos escapa etiquetas; el módulo rechaza enlaces externos,
ejecutables o con credenciales. No se guarda el criterio en almacenamiento local.

## Validación de preparación

- JavaScript: 170 pruebas correctas, incluidas las 13 del nuevo módulo.
- Probados fallback, URL segura, JSON incorrecto, agrupación, selección, limpieza,
  acceso rápido y renderizado de texto sin HTML.
- Instalador comprobado con CRLF, backup, reinstalación, rechazo de cambios locales
  y paquetes corruptos, y restauración ante un fallo de copia.
- git diff --cached --check sin errores en una copia de verificación.
- PHP no está disponible en el entorno de preparación: sus 17 casos nuevos y la
  batería completa deben ejecutarse en el equipo de Joy antes del commit.
- Pendientes las comprobaciones visuales y funcionales en navegador real y móvil.

No se consideran realizadas pruebas PHP ni pruebas de concurrencia PostgreSQL.

## Instalación y comprobación local

No necesita migraciones, seeders, npm run build ni cambios dentro de Render.
No ejecutar migrate:fresh ni recrear el catálogo para revisar esta función.

```powershell
php artisan config:clear
if ($LASTEXITCODE -eq 0) {
    php artisan view:clear
    if ($LASTEXITCODE -eq 0) { php artisan test }
}
```

```powershell
$pruebas19 = @(Get-ChildItem -LiteralPath 'tests/Frontend' -Filter '*.test.mjs' -File | Select-Object -ExpandProperty FullName)
node --test $pruebas19
```

Revisar antes de publicar:

1. Abrir Encuentra desde la navegación, como visitante y con sesión. Elegir pádel
   y tenis, mañana, 18–22 y hasta 15 €. Verificar los tipos de opción disponibles
   en los datos locales, los precios y las explicaciones.
2. Seleccionar solo pistas, abrir una propuesta y comprobar fecha, pista y hora
   elegidas. No se ha creado una reserva hasta continuar con el recorrido habitual.
3. Reservar o retener una hora con el recorrido normal. Buscarla de nuevo: no debe
   aparecer libre. Cancelar o dejar caducar y actualizar la búsqueda para recuperarla.
4. Con un partido abierto y con plazas, comprobar su propuesta y que Ver partido
   lleva a la tarjeta correcta. Unirse con otra cuenta y volver a buscar: esa cuenta
   ya no debe recibirlo como nueva propuesta.
5. Comprobar un partido con rango de nivel: una cuenta compatible lo ve; una sin
   nivel, incompatible o visitante no lo recibe como opción restringida.
6. Reducir el presupuesto, cambiar deportes o buscar una franja sin pistas: estado
   vacío honesto. Probar hora final anterior a inicial y presupuesto inválido.
7. Móvil: formulario sin desbordamiento, tarjetas legibles, selector circular y Ver
   en mapa utilizable. Comprobar también que el mapa de clubes conserva su filtro AND.

El despliegue sigue siendo automático al hacer merge. Registrar solo resultados
observados. Después de aceptar el punto 4 seguirá el punto 5, Cancha viva.
