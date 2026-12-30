# BNXYUNG7 Voice Lab

Extensión gratuita para Brave, Chrome y Edge que transforma tu micrófono en las llamadas de Discord, mezcla música desde tu equipo y sube el volumen de YouTube Music, Spotify y más. 100% local y sin servidores.

> **Beta 1.3.0**: nuevo **Cajón de Música** con carro y bocina: volumen extra hasta **2000% sin límite**, EQ de 3 bandas (graves, medios, agudos), **Saturación / Duro**, **Chip / 8-bit**, **Doble tono** y presets duros (**Duro**, **Saturado**, **Chip**, **Doble tono**, **Fiesta**). Además, voz con volumen de salida hasta **800%**, **Entrada / Input Boost** hasta 400%, **Saturación / Duro**, **Graves**, **Agudos / Aire**, **Nivel automático (AGC)**, **Puerta de ruido** y potencia/compresión con maximizador para que se escuche **duro** de verdad. Presets **Dura Beta** y **Loud Max** más fuertes, monitor hasta 500%, música al micro hasta 300% y **pestaña Música** para YouTube, YouTube Music, Spotify y más.

## Funciones

- **Voz femenina 100%**: sube el tono y ajusta los **formantes** en tiempo real para que suene femenina de verdad, no solo más aguda.
- **Presets de voz**: **Mujer 100%**, **Mujer Full**, **Mujer Dura**, **Dura Max**, **Dura Beta**, **Loud Max**, **Suave**, **Chica** y **Natural**. También puedes ajustar tono (0 a 12 semitonos), formantes (85% a 150%), dureza (0% a 100%), brillo, cuerpo y voz doble.
- **Sistema de voz**: **Volumen de voz** (50% a 800%), **Potencia / compresión** (0% a 100%), **Entrada / Input Boost** (100% a 400%), **Saturación / Duro** (0% a 100%), **Graves** y **Agudos / Aire** (-6 a +12 dB), **Nivel automático (AGC)** y **Puerta de ruido**. Incluye maximizador suave para que la voz suene densa y fuerte sin cortes bruscos. Se aplica al micrófono y al monitor.
- **Escucharme duro**: monitor de tu propia voz con ganancia (50% a 500%) y compresión. Usa auriculares para evitar acople.
- **Música en el micro**: sube un audio (MP3, WAV, OGG, M4A…) y se mezcla en tu micrófono para que los demás lo escuchen en la llamada. Incluye play/pausa, repetir y volumen (0% a 300%).
- **Cajón de Música (Volumen música)**: nueva **pestaña Música** al pulsar el icono de la extensión (y botón **VOL** flotante en la web). Funciona en YouTube, YouTube Music, Spotify, Apple Music, SoundCloud y Deezer. Carro con bocina animado, volumen hasta **2000% sin límite de volumen**, **graves**, **medios** y **agudos** (-6 a +18 dB/±12 dB), **Saturación / Duro**, **Chip / 8-bit**, **Doble tono**, maximizador suave y presets (Normal, Fuerte, Máximo, Ultra, Sistema, Bass, Voz, Duro, Saturado, Chip, Doble tono, Fiesta). Incluye botón para abrir la pestaña Música en tamaño completo.
- Medidor de micrófono, panel negro/blanco animado y ajustes guardados localmente.
- Sin cuentas, sin permisos de historial y sin conexiones externas.

## Instalar

### Instalador Windows (Beta)

- **Instalador**: `dist/BNXYUNG7-Voice-Lab-1.3.0-Beta-Setup.exe`. Instala la extensión solo para tu usuario en `%LOCALAPPDATA%\Programs\BNXYUNG7 Voice Lab`, crea accesos directos en Inicio y Escritorio (guía, carpeta de la extensión y página de extensiones de Edge/Chrome/Brave), añade desinstalador y abre la guía al terminar.
- **Portable**: `dist/BNXYUNG7-Voice-Lab-1.3.0-Beta-Portable.exe`. Descomprime la extensión y la guía en la carpeta que elijas, sin instalar nada en el sistema.
- Si Windows muestra SmartScreen, pulsa **Más información → Ejecutar de todas formas** (el instalador beta no está firmado).
- Después sigue la guía: abrir extensiones del navegador → **Modo desarrollador** → **Cargar descomprimida** → elegir la carpeta `extension`.

Para compilar los instaladores: `py -3 installer/build.py` (requiere NSIS y Pillow).

### Instalar manualmente

1. Descarga o clona este repositorio.
2. En Brave/Chrome/Edge abre `chrome://extensions` (Brave: `brave://extensions`, Edge: `edge://extensions`).
3. Activa **Modo desarrollador**.
4. Pulsa **Cargar descomprimida** y elige la carpeta de la extensión (la que contiene `manifest.json`).
5. Entra a Discord y abre el botón flotante **B7** (esquina inferior derecha).
6. Para el volumen musical, pulsa el icono de la extensión y abre la pestaña **Música**, o entra a YouTube/YouTube Music/Spotify y pulsa el botón flotante **VOL**.

## Uso

- Entra en una llamada de voz; Discord pedirá permiso de micrófono y el procesamiento se aplica al instante.
- Elige un preset de voz o ajusta **Tono**, **Formantes**, **Dureza**, **Brillo** y **Voz doble**. Para más potencia usa **Sistema de voz**: sube **Volumen de voz** y **Potencia / compresión**.
- Activa **Escucharme duro** solo con auriculares y regula el volumen del monitor (hasta 500%).
- En **Música en el micro**, pulsa **Elegir audio**, selecciona tu archivo y pulsa **Play** para que se escuche en la llamada. El volumen se controla aparte (hasta 300%).
- En la **pestaña Música** (icono de la extensión) o en las webs de música con el botón **VOL**, usa el **Cajón de Música**: elige un preset (incluidos **Duro**, **Saturado**, **Chip**, **Doble tono** y **Fiesta**) o mueve **Volumen** (hasta 2000%), **Graves**, **Medios**, **Agudos**, **Saturación**, **Chip 8-bit** y **Doble tono**. Los cambios se aplican al instante en YouTube, YouTube Music, Spotify y el resto de webs compatibles.
- Los cambios se guardan en tu navegador y el audio nunca sale de tu equipo.

## Notas

- La voz femenina es un efecto de tono y formantes en tiempo real, no clonación de voz.
- El volumen alto con compresión puede distorsionar si el micrófono ya satura; baja **Volumen de voz** o **Potencia** si pasa.
- La música solo se envía si tú subes el archivo; usa audio que tengas derecho a reproducir.
- El volumen extra puede no aplicarse en reproductores con audio protegido por el sitio.
- Requiere Chrome 111 o superior (Brave y Edge compatibles).
- Discord puede cambiar su interfaz; si algo falla, abre un issue.

Hecho por **BNXYUNG7** · gratis
