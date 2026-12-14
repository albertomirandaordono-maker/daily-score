# Daily Score

App personal (PWA para iPhone) que da un score diario, semanal y mensual con comidas y calorías, pasos, hábitos, peso y estudio, y lleva las curvas de crecimiento de los niños con los patrones de la OMS. El perfil (fecha de nacimiento, estatura, peso objetivo, niños) está en los datos privados, no aquí.

- Código: este repo (público), servido con GitHub Pages.
- Datos: repo privado `daily-score-datos` (`data/score.json`), con una clave (token de GitHub) guardada solo en el móvil.
- `score.js`: cálculo del score (lo usan la app y el aviso diario).
- `foods.js`: alimentos básicos (valores aproximados por 100 g).
- `who.js`: patrones de crecimiento de la OMS (niños, 0–60 meses).
- `lib/`: lector de códigos de barras ([barcode-detector](https://github.com/Sec-ant/barcode-detector) y [zxing-wasm](https://github.com/Sec-ant/zxing-wasm), licencia MIT).
- Productos envasados: [Open Food Facts](https://world.openfoodfacts.org) (datos abiertos, ODbL).

Al cambiar algo, sube el número de `V` en `sw.js` para que el móvil coja la versión nueva.
