# SPEC 01 — Cuatro fantasmas con comportamientos propios

> **Estado:** Aprobado
> **Depende de:** ninguna
> **Fecha:** 2026-11-29
> **Objetivo:** Dotar al juego de cuatro fantasmas con personalidades distintas, uno de los cuales persigue a Pac-Man por la ruta más corta.

## Por qué existe esta spec

El juego tiene solo dos fantasmas: `hunter` usa distancia Manhattan, que se bloquea ante los muros, y `random` elige al azar. Queremos cuatro comportamientos reconocibles y una persecución agresiva real.

## Scope

**In:**

- Cuatro fantasmas en `GHOST_STARTS`: `blinky`, `pinky`, `inky` y `clyde`.
- Un helper BFS compartido en `src/js/game.js` que devuelve el primer paso hacia un objetivo.
- Objetivos distintos por personalidad, con fallback a la celda de Pac-Man si el objetivo no es transitable.
- Colores clásicos rojo, rosa, cian y naranja, en el mismo orden que `GHOST_STARTS`.
- Misma velocidad (`0.1`) y salida inmediata de la pen, sin temporizadores.
- Verificación manual en navegador y consola.

**Out of scope (para specs futuras):**

- Power pellets, modo miedo y puntuación por comerse fantasmas.
- Salida escalonada de la pen o cualquier temporizador de aparición.
- Velocidades distintas por fantasma o ajustes de dificultad por nivel.
- Cambios en el laberinto, Pac-Man, colisiones, vidas ni HUD.
- Nuevos archivos, módulos ES o cambios en el orden de carga de `src/index.html`.

## Data model

```js
// src/js/maze.js — orden emparejado con GHOST_COLORS
const GHOST_STARTS = [
  { x: 13, y: 14, kind: 'blinky' }, // rojo
  { x: 14, y: 14, kind: 'pinky' },  // rosa
  { x: 12, y: 14, kind: 'inky' },   // cian
  { x: 15, y: 14, kind: 'clyde' },  // naranja
];
```

```js
// src/js/render.js
const GHOST_COLORS = [ '#ff0000', '#ffb8ff', '#00ffff', '#ffb852' ];
```

```js
// src/js/game.js — constantes y firma del helper
const PINKY_AHEAD = 4;
const INKY_AHEAD = 2;
const CLYDE_CHASE_DISTANCE = 8;
const CLYDE_SCATTER = { x: 1, y: 29 }; // esquina inferior izquierda transitable

// nextStepToward(game, g, target) -> 'left' | 'right' | 'up' | 'down'
```

Convenciones: coordenadas de celda con origen arriba-izquierda; `1` es muro, `3` es puerta transitable para fantasmas, `0` y `2` son transitables; la fila 14 es el túnel con envoltura horizontal.

## Implementation plan

1. Ampliar `GHOST_STARTS` en `src/js/maze.js` a las cuatro entradas indicadas, con `kind` clásicos. Comprobación: la consola devuelve `GHOST_STARTS.length === 4` y la partida sigue arrancando sin errores.
2. Reordenar `GHOST_COLORS` en `src/js/render.js` a rojo, rosa, cian y naranja. Comprobación: el pen muestra cuatro fantasmas de colores distintos en el orden acordado.
3. Añadir `nextStepToward(game, g, target)` en `src/js/game.js`: BFS desde la celda alineada del fantasma hasta la celda objetivo, con muros bloqueantes, puerta transitable, vecinos del túnel, orden fijo de empate y retroceso permitido. Conectarlo primero solo a `blinky`. Comprobación: Blinky rodea los muros en lugar de quedarse atascado.
4. Sustituir `decideGhost` para calcular el objetivo según `g.kind` y delegar en el helper: Blinky → celda de Pac-Man; Pinky → cuatro celdas delante; Inky → reflejo de Blinky respecto al punto dos celdas delante de Pac-Man; Clyde → Pac-Man si la distancia Manhattan es mayor que 8, si no `(1,29)`. Aplicar el fallback a Pac-Man cuando el objetivo no sea transitable. Comprobación: `resetPositions` devuelve los cuatro fantasmas a `GHOST_STARTS` tras perder una vida.

## Acceptance criteria

- [ ] La página carga sin errores en consola y `GHOST_STARTS` tiene cuatro entradas con los `kind` indicados.
- [ ] En el canvas se ven cuatro fantasmas rojo, rosa, cian y naranja, en ese orden.
- [ ] Los cuatro salen de la pen cruzando la puerta sin temporizadores y se mueven a `0.1` celda/frame.
- [ ] Blinky toma en cada celda alineada el primer paso de la ruta BFS más corta hacia Pac-Man, respetando muros y túnel.
- [ ] Pinky apunta cuatro celdas por delante de Pac-Man y usa a Pac-Man como objetivo si esa celda es pared o está fuera del laberinto.
- [ ] Inky apunta al reflejo de la celda de Blinky respecto al punto dos celdas por delante de Pac-Man, con el mismo fallback.
- [ ] Clyde apunta a Pac-Man con distancia Manhattan mayor que 8 y a `(1,29)` con distancia menor o igual que 8.
- [ ] Si la ruta BFS empieza por la dirección opuesta, el fantasma gira 180° y continúa por la ruta.
- [ ] Tras una colisión, los cuatro fantasmas vuelven a sus posiciones y personalidades iniciales.
- [ ] No aparecen power pellets, modo miedo, temporizadores ni globals nuevos.

## Decisions

- **Sí:** personalidades clásicas adaptadas. El usuario quiere cuatro formas de actuar diferenciadas y el original ya define cuatro arquetipos conocidos.
- **Sí:** BFS compartido para los cuatro. Cambia el objetivo, no el mecanismo de navegación; evita cuatro implementaciones de movimiento.
- **Sí:** Blinky como cazador agresivo mediante la ruta más corta real, no la distancia Manhattan actual.
- **Sí:** retroceso permitido cuando lo exige la ruta BFS. Mantener la prohibición actual rompería la persecución.
- **Sí:** fallback a la celda de Pac-Man para objetivos inválidos de Pinky e Inky. Es una regla única y verificable.
- **Sí:** `(1,29)` como esquina de dispersión de Clyde. `(0,30)` es pared en este laberinto y activaría el fallback, convirtiendo a Clyde en otro cazador.
- **Sí:** reordenar `GHOST_COLORS` en lugar de mapear colores por `kind`. Es el cambio mínimo y mantiene `drawGhost` indexado por posición.
- **Sí:** orden fijo de vecinos en el BFS (`left`, `right`, `up`, `down`). Evita empates aleatorios y vaivenes.
- **No:** power pellets y modo miedo. No están en la petición; merecen su propia spec.
- **No:** salida escalonada y velocidades distintas. Las diferencias deben venir de la lógica, no del timing.
- **No:** módulos ES ni bundler. Se conservan los globals y el orden `maze.js` → `game.js` → `render.js` → `main.js`.

## Risks

| Riesgo | Mitigación |
| --- | --- |
| BFS recalculado para cuatro fantasmas | Solo se calcula cuando el fantasma está alineado, como `decideGhost` hoy; el laberinto tiene 28×31 celdas. |
| Objetivos de Inky fuera del laberinto | Fallback acordado a la celda de Pac-Man antes de buscar la ruta. |
| Vaivén al cambiar Pac-Man de dirección | Orden de empate determinista en el BFS y permitir retroceso solo cuando la ruta lo exige. |
| Desalineación entre posición de `GHOST_STARTS` y color | El orden de `GHOST_STARTS` y `GHOST_COLORS` queda fijado en el data model y se comprueba en la acceptance criteria. |

## Qué **no** incluye esta spec

- Power pellets, modo miedo ni puntuación por fantasmas.
- Temporizadores de salida, velocidades distintas ni dificultad por nivel.
- Cambios en laberinto, Pac-Man, HUD, colisiones ni carga de scripts.

Cada uno de esos puntos, si se implementa, va en su propia spec.
