# Android (Capacitor)

El juego se empaqueta como app de Android con [Capacitor](https://capacitorjs.com/) 9: la app es una vista web a
pantalla completa que carga la compilación de `packages/game` (`dist/`). El proyecto nativo está en
`packages/game/android/` y se versiona; lo que Capacitor copia en cada sincronización (`assets/public`, configuración
generada) está en su `.gitignore`.

- Identificador: `com.arenaabeliana.juego` (en `packages/game/capacitor.config.json`). **No se puede cambiar una vez
  publicada la app en Google Play**: decídelo antes de la primera subida.
- Orientación vertical fija (`android:screenOrientation="portrait"` en `AndroidManifest.xml`) y permiso `VIBRATE` para
  la vibración de los golpes.
- Requisitos: Node 24 (la CLI de Capacitor 9 lo exige), pnpm y Android Studio reciente (trae el JDK y el SDK; el
  proyecto compila contra la API 37).

## Probar en tu celular

1. Instala Android Studio y ábrelo una vez para que descargue el SDK.
2. En la raíz del repositorio: `pnpm install` (instala Capacitor).
3. `pnpm --filter @pila/game android:sync`: compila el juego y lo copia al proyecto Android.
4. `pnpm --filter @pila/game android:abrir` (o abre `packages/game/android` en Android Studio).
5. En el celular: Ajustes → Acerca del teléfono → toca 7 veces «Número de compilación»; luego, en Opciones de
   desarrollador, activa «Depuración por USB». Conéctalo por USB y acepta el aviso.
6. En Android Studio, elige tu celular arriba y pulsa ▶ (Run).

Cada vez que cambie el juego, repite el paso 3 y vuelve a pulsar ▶.

## Preparar la publicación (resumen)

- Versión: `versionCode` (entero que sube en cada subida) y `versionName` en `packages/game/android/app/build.gradle`.
- Icono: en Android Studio, clic derecho en `app/src/main/res` → New → Image Asset.
- Paquete firmado: Build → Generate Signed App Bundle → Android App Bundle (`.aab`). Crea la llave (keystore) y
  **guárdala con su contraseña fuera del repositorio**: sin ella no se pueden publicar actualizaciones.
- En Google Play Console: cuenta de desarrollador, ficha de la tienda, política de privacidad y la prueba cerrada que
  pida Google para cuentas personales. Revisa los requisitos vigentes al publicar: cambian a menudo.
