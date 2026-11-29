# Paquete 22 · integración de la presentación 3D

## Base y alcance

Base confirmada: main 25f5fc8, PR #40. Rama de Denys: feat/intro-cinematica.
Archivo recibido: Reserva-Pistes-3D.zip, con escena procedimental, bundle
Three.js r165 y licencia MIT. Se integra esa escena en la portada del proyecto.
La geometría del jugador y del entorno, las poses y la trayectoria son las del
archivo recibido. La reproducción dura cinco segundos, con negro al final.
Es una escena WebGL animada en tiempo real; no utiliza MP4 ni genera vídeo.
La valoración estética de la figura sigue pendiente de la revisión de Denys.

La pantalla de disponibilidad ya aceptada se mantiene separada: no cambian
loading.js, loading.css, navigation-shell.html, el worker ni la entrada estática.
Primero termina la carga de la página y después puede comenzar la presentación.
Login, registro, perfil, reservas y pagos no incorporan el motor 3D.

## Comportamiento

- Una presentación por sesión de pestaña y origen, marcada con
  rp-cinematic-3d-v1. Refrescar o cambiar de ruta no la repite.
- Botón Saltar intro y Escape. El contenido de fondo se vuelve inert durante
  la presentación y se restaura al terminar, omitir o fallar.
- Sin JavaScript, la portada queda visible y la sección 3D permanece hidden.
- Movimiento reducido, ahorro de datos indicado por el navegador y bloqueo
  de sessionStorage omiten la presentación antes de importar el motor.
- La escena y Three.js se importan de archivos locales, solo cuando van a
  utilizarse. No hay CDN, petición a generadores de vídeo ni recursos remotos.
- Si el motor no dibuja en 2500 ms, se omite. Desde el primer fotograma existe
  un margen de seis segundos para recibir el final. Un límite global de
  8500 ms cubre carga y ejecución; el head añade un respaldo de 24 segundos
  que también permite terminar el cargador anterior, limitado a 15 segundos.
- Fallo de WebGL, pérdida de contexto, cambio de pestaña o pagehide cancelan
  la escena y abren la página. Una importación tardía no inicia otro renderer.
- El vídeo anterior del paquete 21 no se usa. El instalador admite el estado
  base y, en archivos coincidentes, las huellas conocidas de aquel paquete.
  No borra otros archivos ni cambios locales desconocidos.

## Archivos y sustitución posterior del modelo

- public/brand/cinematic.js: montaje, sesión visual, foco, errores y salida.
- resources/views/partials/cinematic-head.blade.php: marca y respaldo.
- resources/views/partials/cinematic.blade.php: capa y controles en español.
- public/brand/cinematic.css: presentación adaptable.
- public/brand/serve3d/scene.js: escena editable y animación del archivo recibido.
- public/brand/serve3d/three-r165.*.js: motor local derivado del bundle recibido.
- public/brand/serve3d/THREE-LICENSE: licencia MIT preservada.
- public/brand/cinematic-preview.html: revisión repetible con servidor local.

Para encargar otra figura o movimiento a otro modelo, entregar scene.js y este
contrato. No es necesario modificar la reserva, el pago ni el cargador.

```text
export function createServePlayer(Three) -> playServe
playServe(host, onDone, {env, onError, onFrame}) -> cancel
```

El jugador crea su canvas dentro de host; onFrame(t) se llama después de dibujar
el primer fotograma y los siguientes. onDone() comunica una única terminación
normal. onError(error) comunica la imposibilidad de continuar. cancel() es
síncrono e idempotente y retira RAF, canvas y recursos de GPU sin navegar.
La escena nunca cambia window.location ni vuelve a enviar formularios.
El motor local expone las clases utilizadas por la escena original; si una
sustitución necesita otros cargadores o clases, también hay que adaptar el motor.

Las URL de la escena y del motor llevan sus respectivas versiones de contenido
mediante FrontendAsset. Editar scene.js cambia su URL sin un paso nuevo de build.

## Cambios de integración en la escena

Se conserva el diseño recibido. Los cambios de infraestructura son:

- Redimensionar solo cuando varía el contenedor, no en cada fotograma.
- Límite de pixel ratio de 1,5 y resolución lógica máxima de 1600 × 1000,
  conservando la proporción del contenedor.
- Campo vertical de visión de 86 grados en vertical y 66 en horizontal.
- Liberación única de geometrías compartidas, materiales, sombras y renderer.
- Retirada del listener de pérdida de contexto y liberación del contexto WebGL.
- Cancelación idempotente, errores comunicados y rechazo de callbacks tardíos.

El resto de la secuencia conserva sus cinco segundos y la curva del archivo.
Una comprobación de preparación verificó que siete posiciones y orientaciones
horizontales de cámara coinciden exactamente con el código recibido.

## Instalación y pruebas

El ZIP incluye VISTA-PREVIA.html, autónomo: abrirlo con doble clic para revisar
la escena antes de instalar. Todo el código necesario está incorporado en ese
archivo; necesita un navegador con WebGL, sin servidor ni conexión para renderizar.
Este HTML no se copia al repositorio mediante el instalador.

Instalar con install.mjs. Comprueba todas las huellas antes de escribir, guarda
una copia fuera del repositorio y restaura los archivos si una copia falla.
No cambia .env, package.json, package-lock.json, Dockerfile ni datos de usuarios.

```powershell
php artisan view:clear
php artisan test
$pruebas22 = @(Get-ChildItem -LiteralPath 'tests/Frontend' -Filter '*.test.mjs' -File | Select-Object -ExpandProperty FullName)
node --test $pruebas22
node scripts/build-navigation-shell.mjs
node scripts/build-loading-site.mjs
git diff --check
```

Preparación: 234 pruebas Node correctas, incluidas 19 de montaje y 10 de escena.
Las pruebas de escena utilizan las geometrías y matemáticas reales de Three.js
con un renderer simulado: verifican ciclo de vida, cancelación, contexto perdido,
resize y coordenadas; no equivalen a una comprobación visual de WebGL.
Tres casos PHP añadidos comprueban portada, autenticación y perfil. PHP y la
revisión visual de GPU no se han ejecutado en la preparación. El navegador
local no está disponible y su descarga de preparación no pudo completarse.
No se ha ejecutado una construcción Docker completa en esta preparación.

Antes de publicar, comprobar en el navegador de Denys:

1. VISTA-PREVIA.html: escena completa, botón de salto y repetición.
2. Con artisan serve: /brand/cinematic-preview.html y la portada normal.
3. Tras ver la portada, cambiar de ruta y refrescar: la escena no se repite.
4. En móvil vertical, Saltar sigue visible y se puede usar el mapa al salir.
5. Con movimiento reducido o WebGL no disponible, se abre la página sin bloqueo.
6. En una pestaña con el backend dormido, el cargador de disponibilidad anterior
   conserva su comportamiento; la escena 3D no aparece en cada navegación.

Tras merge, Render continúa desplegando automáticamente desde main. No hay
migraciones, nuevos secrets, servicios ni configuraciones de pago.

## Validación local — Denys — 29/11/2026
- Instalados los 13 archivos del paquete.
- PHP: 222 pruebas y 1774 aserciones correctas, en 14,35 s.
- JavaScript: 234 pruebas correctas, sin fallos.
- Escena pública de 37318 bytes y entrada estática construidas.
- git diff --check sin errores.
- Pendiente: revisión visual de WebGL en ordenador y móvil.
