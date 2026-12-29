# Uno por ciento

App Android para construir buenos hábitos y romper los malos. Los datos se quedan en el teléfono.

- Hoy: hacer lo mínimo o completo, anotar recaídas, plan de cada hábito y revisión semanal
- Hábitos: identidad, señal, encadenado, recompensa y las cuatro leyes (también al revés)
- Diagnóstico: inventario de hábitos, entorno físico y social, tiempo y cambios de vida
- Progreso: calendario, cumplimiento a 30 días y revisión semanal
- Contrato de hábito, recordatorios, respaldo y restauración

Textos propios, inspirados en el método de James Clear. No es una app oficial ni está afiliada al autor.

## Instalar
Descargar [Uno-por-ciento.apk](Uno-por-ciento.apk) (Android 8 o superior).

La app avisa cuando hay una versión nueva (compara con `version.json`). Al publicar: subir `versionCode`, firmar con la misma llave y actualizar el APK y `version.json`.

## Compilar
`gradle assembleRelease` con Android SDK 35 y JDK 17+. Para firmar: variables `UNO_KEYSTORE` y `UNO_KEYSTORE_PASS`.
