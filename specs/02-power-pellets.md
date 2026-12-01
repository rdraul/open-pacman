# SPEC 02 — Power pellets y modo miedo

> **Estado:** Implementado
> **Depende de:** SPEC 01
> **Fecha:** 2026-11-30
> **Objetivo:** Añadir power pellets que activan un modo miedo temporal en el que Pac-Man puede comer fantasmas y obtener puntos.

## Scope

**In:**

- Cuatro power pellets en las esquinas clásicas del laberinto: `(1,3)`, `(26,3)`, `(1,23)`, `(26,23)`.
- Representación del power pellet en `MAZE_STR` con el carácter `o` y en `game.grid` con el valor `4`; al comerlo suma 50 puntos y cuenta en la condición de victoria.
- Modo miedo de 10 000 ms al comer un power pellet; si se come otro durante el modo miedo, se reinicia el temporizador y el combo de puntuación.
- Fantasmas asustados: invierten dirección al activarse (en la siguiente celda alineada), se mueven a `1/20` celda/frame y eligen dirección aleatoria válida en intersecciones, sin giro de 180° salvo callejón sin salida.
- Comer un fantasma asustado otorga 200/400/800/1600 puntos según el orden dentro del mismo efecto de miedo.
- Fantasma comido: teletransporte inmediato a su celda de `GHOST_STARTS`, invisible y sin colisión durante 3 000 ms; al terminar reaparece en esa celda con `dir: 'up'` y comportamiento normal.
- Visual: power pellet como círculo grande pulsante; fantasma asustado azul, con parpadeo azul/blanco en los últimos 2 000 ms del modo miedo.
- Verificación manual en navegador y consola.

**Out of scope (para specs futuras):**

- Sonido, música o efectos de audio.
- Puntaje flotante temporal al comer un fantasma.
- Animación de “ojos” viajando a la pen.
- Cambios de HUD más allá del score ya existente.
- Cambios en el laberinto distintos a colocar los 4 power pellets.
- Nuevos archivos, módulos ES o cambios en el orden de carga de `src/index.html`.

## Data model

```js
// src/js/maze.js
// MAZE_STR usa 'o' en (1,3), (26,3), (1,23), (26,23).
function parseTile(ch) {
  if (ch === '#') return 1;
  if (ch === '.') return 2;
  if (ch === '-') return 3;
  if (ch === 'o') return 4; // power pellet
  return 0;
}
```

```js
// src/js/game.js
const POWER_PELLET_SCORE = 50;
const FRIGHT_DURATION_MS = 10000;
const FRIGHT_FLASH_MS = 2000;
const FRIGHT_SPEED = 1 / 20;
const GHOST_EAT_SCORES = [200, 400, 800, 1600];
const GHOST_REGEN_MS = 3000;

// game (añadidos)
{
  frightUntil: 0,      // ms en game.elapsed hasta que termina el miedo
  frightCombo: 0,      // índice en GHOST_EAT_SCORES para el efecto actual
}

// ghost (añadidos)
{
  mode: 'normal',      // 'normal' | 'frightened' | 'eaten'
  regenUntil: 0,       // ms en game.elapsed; usado cuando mode === 'eaten'
  reversePending: false,
}
```

Convenciones: coordenadas de celda con origen arriba-izquierda; `4` es power pellet transitable y comestible; `dotsRemaining` cuenta celdas con valor `2` o `4`; el modo miedo se evalúa contra `game.elapsed`.

## Implementation plan

1. **Power pellets en datos.** En `src/js/maze.js`, cambiar `parseTile` para mapear `'o'` a `4` y reemplazar por `o` los dots en `(1,3)`, `(26,3)`, `(1,23)`, `(26,23)` dentro de `MAZE_STR`. En `src/js/game.js`, hacer que `createGame()` cuente `dotsRemaining` incluyendo `v === 2 || v === 4`. Comprobación: la consola muestra `game.dotsRemaining` con 4 unidades más que antes y la partida arranca sin errores.
2. **Render de power pellets.** En `src/js/render.js`, dibujar valor `4` como círculo grande pulsante (radio ~6 px, pulso suave con `frame`) con `DOT_COLOR` o color dedicado; mantener dots `2` como hasta ahora. Comprobación: se ven 4 pellets grandes en las esquinas y pulsan.
3. **Comer power pellet y activar miedo.** En `src/js/game.js`, al mover Pac-Man: si la celda es `4`, ponerla en `0`, sumar `POWER_PELLET_SCORE`, decrementar `dotsRemaining`, fijar `frightUntil = game.elapsed + FRIGHT_DURATION_MS`, resetear `frightCombo = 0`, y marcar `reversePending = true` en fantasmas cuyo `mode` sea `normal` o `frightened`. Añadir `frightUntil` y `frightCombo` al estado inicial/reset necesario. Comprobación: comer un pellet suma 50, reduce el contador y los fantasmas cambian de comportamiento.
4. **Movimiento y decisión en modo miedo.** En `src/js/game.js`, dar a los fantasmas velocidad efectiva según modo (`FRIGHT_SPEED` si `frightened`, `GHOST_SPEED` si `normal`). En decisión alineada: si `reversePending` y la dirección opuesta es válida, invertir y limpiar `reversePending`; si `mode === 'frightened'`, elegir dirección aleatoria válida entre las que no sean reversa salvo callejón. Al expirar `frightUntil`, pasar fantasmas `frightened` a `normal`. Comprobación: al activar miedo, los fantasmas invierten/ralentizan y se mueven aleatoriamente; al pasar 10 s vuelven a la normalidad.
5. **Colisión, comer fantasma y regeneración.** En `src/js/game.js`, en colisión Pac-Man/fantasma: si fantasma está `frightened`, sumar `GHOST_EAT_SCORES[frightCombo]`, incrementar `frightCombo` hasta el máximo, poner fantasma en `mode: 'eaten'`, `regenUntil = game.elapsed + GHOST_REGEN_MS`, moverlo a su `GHOST_STARTS`, y no quitar vida; si está `normal`, mantener lógica actual de vida/reset; si está `eaten`, ignorar colisión. Al pasar `regenUntil`, el fantasma vuelve a `mode: 'normal'`, `dir: 'up'`, en su celda inicial. Comprobación: comer fantasmas da 200/400/800/1600, no quita vidas, y reaparecen tras 3 s.
6. **Render de miedo y regeneración.** En `src/js/render.js`, no dibujar fantasmas con `mode === 'eaten'`. Para `frightened`, usar azul; si faltan <= `FRIGHT_FLASH_MS` para `frightUntil`, alternar azul/blanco por frame. Comprobación visual: fantasmas azules, parpadean al final, desaparecen al ser comidos y reaparecen normales.

## Acceptance criteria

- [x] La página carga sin errores en consola.
- [x] Se ven 4 power pellets grandes y pulsantes en `(1,3)`, `(26,3)`, `(1,23)`, `(26,23)`.
- [x] Comer un power pellet suma 50 puntos, elimina el pellet de la grilla y reduce `dotsRemaining`.
- [x] Comer un power pellet activa modo miedo por 10 s; comer otro durante el miedo reinicia el temporizador a 10 s y reinicia el combo a 200.
- [x] En modo miedo los fantasmas normales se vuelven azules, invierten dirección en la siguiente celda alineada, se mueven a `1/20` celda/frame y eligen aleatoriamente en intersecciones sin retroceso salvo callejón.
- [x] En los últimos 2 s del modo miedo, los fantasmas asustados parpadean entre azul y blanco.
- [x] Comer fantasmas asustados da 200, 400, 800 y 1600 puntos en el mismo efecto de miedo, sin perder vidas.
- [x] Un fantasma comido se teletransporta a su `GHOST_STARTS`, queda invisible y sin colisión por 3 s, y luego reaparece normal con `dir: 'up'`.
- [x] Un fantasma en regeneración no colisiona con Pac-Man.
- [x] Al expirar el modo miedo, los fantasmas no comidos vuelven a color/comportamiento normal.
- [x] La partida se gana al comer todos los dots y power pellets (`dotsRemaining === 0`).
- [x] No se agregan sonidos, puntaje flotante, ojos viajando ni archivos nuevos.

## Decisions

- **Sí:** 4 power pellets en las esquinas clásicas `(1,3),(26,3),(1,23),(26,23)`. Distribución reconocible y celdas ya transitables con dot.
- **Sí:** valor `4` en grilla y carácter `o` en `MAZE_STR`. Mantiene el parser simple y distingue pellets de dots.
- **Sí:** +50 puntos por power pellet y cuenta para victoria. Coherente con dots existentes y condición de `dotsRemaining`.
- **Sí:** modo miedo de 10 s. Da margen de juego sin hacerlo dominante.
- **Sí:** reactivar pellet reinicia timer y combo. Regla clásica y fácil de razonar.
- **Sí:** fantasma asustado aleatorio, lento (`1/20`) y con reversa inicial. Comportamiento clásico y compatible con el movimiento por celdas alineadas.
- **Sí:** fantasma comido se teletransporta y regenera 3 s invisible/sin colisión. Cubre “vuelve a la pen y regenera” con baja complejidad.
- **Sí:** combo 200/400/800/1600 por efecto de miedo. Recompensa clásica.
- **Sí:** azul con parpadeo en últimos 2 s. Feedback visual claro.
- **No:** ojos viajando a la pen. Requiere ruta/estado/render extra; queda para otra spec.
- **No:** sonido y puntaje flotante. Fuera del alcance pedido.

## Risks

| Riesgo | Mitigación |
| --- | --- |
| El modo miedo usa `game.elapsed` y la regeneración también; resets pueden dejar timers colgados | Al perder vida, `resetPositions` debe limpiar/reinicializar estado de miedo o definir regla explícita; la implementación debe dejar timers consistentes tras reset. |
| Reversa al activarse puede causar giro inválido si no está alineado | Aplicar `reversePending` solo en la siguiente celda alineada donde la dirección opuesta sea válida. |
| Fantasma regenerado reaparece mientras Pac-Man está encima | Al reaparecer, comprobar colisión en el mismo ciclo o dar invulnerabilidad solo por no colisionar en `eaten`; el criterio exige no colisión en regeneración. |
| `dotsRemaining` mezclaba solo dots | Contar `2` y `4` en `createGame()` y decrementar en ambos consumos. |

## Qué **no** incluye esta spec

- Sonido, música o efectos de audio.
- Puntaje flotante temporal al comer fantasmas.
- Animación de ojos viajando a la pen.
- Cambios de HUD más allá del score existente.
- Nuevos archivos o cambios en el orden de carga de scripts.

Cada uno de esos puntos, si se implementa, va en su propia spec.
