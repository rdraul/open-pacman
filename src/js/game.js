// game.js
// Estado y reglas. Depende de globals de maze.js: MAZE, TUNNEL_ROW,
// PACMAN_START, GHOST_STARTS.

const DIRS = {
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
};
const PACMAN_SPEED = 0.125; // 1/8 celda/frame -> alinea cada 8 frames
const GHOST_SPEED = 0.1;    // 1/10 celda/frame

const PINKY_AHEAD = 4;
const INKY_AHEAD = 2;
const CLYDE_CHASE_DISTANCE = 8;
const CLYDE_SCATTER = { x: 1, y: 29 }; // esquina inferior izquierda transitable
const PEN_FIRST_RELEASE_MS = 5000;
const PEN_RELEASE_INTERVAL_MS = 2000;

// Crea una partida nueva. Copia MAZE (pristino) a game.grid para poder comer
// dots sin destruir el original, y reiniciar.
function createGame() {
  const grid = MAZE.map( ( row ) => row.slice() );
  // La celda de inicio de Pacman arranca sin dot.
  grid[ PACMAN_START.y ][ PACMAN_START.x ] = 0;

  let dots = 0;
  for ( const row of grid ) for ( const v of row ) if ( v === 2 ) dots++;

  return {
    state: 'start',
    score: 0,
    lives: 3,
    dotsRemaining: dots,
    elapsed: 0, // ms desde el inicio o el ultimo reset
    grid,
    pacman: {
      x: PACMAN_START.x,
      y: PACMAN_START.y,
      dir: 'left',
      nextDir: null,
      speed: PACMAN_SPEED,
    },
    ghosts: GHOST_STARTS.map( ( g ) => ( {
      x: g.x,
      y: g.y,
      dir: 'up',
      speed: GHOST_SPEED,
      kind: g.kind,
    } ) ),
  };
}

function aligned( v ) {
  return Math.abs( v - Math.round( v ) ) < 1e-3;
}

// Una celda es muro para el actor dado?
//   pacman: bloqueado por pared (1) y puerta (3)
//   ghost:  bloqueado solo por pared (1)
function isWall( grid, x, y, actor ) {
  if ( y < 0 || y >= grid.length ) return true;
  if ( x < 0 || x >= grid[ 0 ].length ) return true;
  const v = grid[ y ][ x ];
  if ( v === 1 ) return true;
  if ( v === 3 && actor === 'pacman' ) return true;
  return false;
}

// Puede el actor avanzar desde (x,y) en la direccion dir?
function canMove( grid, x, y, dir, actor ) {
  const d = DIRS[ dir ];
  if ( !d ) return false;
  const tx = x + d.x;
  const ty = y + d.y;
  // Tunel: salir por un borde en la fila del tunel siempre es valido.
  if ( ty === TUNNEL_ROW && ( tx < 0 || tx >= grid[ 0 ].length ) ) return true;
  return !isWall( grid, tx, ty, actor );
}

function wrapTunnel( a, width ) {
  if ( Math.round( a.y ) === TUNNEL_ROW ) {
    if ( a.x < 0 ) a.x += width;
    else if ( a.x >= width ) a.x -= width;
  }
}

function movePacman( game ) {
  const p = game.pacman;
  const grid = game.grid;
  const width = grid[ 0 ].length;

  if ( aligned( p.x ) && aligned( p.y ) ) {
    p.x = Math.round( p.x );
    p.y = Math.round( p.y );

    // Aplicar giro pendiente si es posible.
    if ( p.nextDir && canMove( grid, p.x, p.y, p.nextDir, 'pacman' ) ) {
      p.dir = p.nextDir;
      p.nextDir = null;
    }
    // Comer dot.
    if ( grid[ p.y ][ p.x ] === 2 ) {
      grid[ p.y ][ p.x ] = 0;
      game.score += 10;
      game.dotsRemaining--;
    }
    // Si no puede seguir, se detiene en la celda.
    if ( !canMove( grid, p.x, p.y, p.dir, 'pacman' ) ) return;
  }

  const d = DIRS[ p.dir ];
  p.x += d.x * p.speed;
  p.y += d.y * p.speed;
  wrapTunnel( p, width );
}

// Primer paso de la ruta mas corta desde la celda alineada del fantasma
// hasta la celda objetivo. Recorrido BFS con orden de empate fijo
// (left, right, up, down), puerta transitable, tunel con envoltura y
// retroceso permitido cuando la ruta lo exige.
function nextStepToward( game, g, target ) {
  const grid = game.grid;
  const width = grid[ 0 ].length;
  const startX = Math.round( g.x );
  const startY = Math.round( g.y );
  const goalX = Math.round( target.x );
  const goalY = Math.round( target.y );

  // Cada celda de la cola guarda el primer paso de la ruta que la alcanzo.
  const queue = [ { x: startX, y: startY, first: null } ];
  const seen = new Set( [ startX + ',' + startY ] );

  for ( let head = 0; head < queue.length; head++ ) {
    const cell = queue[ head ];
    if ( cell.x === goalX && cell.y === goalY ) {
      if ( cell.first ) return cell.first;
      break;
    }
    for ( const dir of Object.keys( DIRS ) ) {
      if ( !canMove( grid, cell.x, cell.y, dir, 'ghost' ) ) continue;
      const d = DIRS[ dir ];
      let nx = cell.x + d.x;
      const ny = cell.y + d.y;
      if ( nx < 0 ) nx += width;
      else if ( nx >= width ) nx -= width;
      const key = nx + ',' + ny;
      if ( seen.has( key ) ) continue;
      seen.add( key );
      queue.push( { x: nx, y: ny, first: cell.first || dir } );
    }
  }

  // Objetivo inalcanzable: conservar la direccion actual si sigue siendo valida.
  if ( canMove( grid, startX, startY, g.dir, 'ghost' ) ) return g.dir;
  const fallback = Object.keys( DIRS ).find(
    ( dir ) => canMove( grid, startX, startY, dir, 'ghost' )
  );
  return fallback || g.dir;
}

// Objetivo de cada personalidad. Pinky y Inky se adelantan usando la
// direccion de Pac-Man; Clyde alterna persecucion y dispersion.
function ghostTarget( game, g ) {
  const grid = game.grid;
  const p = game.pacman;
  const px = Math.round( p.x );
  const py = Math.round( p.y );
  const pacman = { x: px, y: py };
  const dir = DIRS[ p.dir ] || DIRS.left;

  if ( g.kind === 'pinky' ) {
    const target = { x: px + dir.x * PINKY_AHEAD, y: py + dir.y * PINKY_AHEAD };
    return isWall( grid, target.x, target.y, 'ghost' ) ? pacman : target;
  }

  if ( g.kind === 'inky' ) {
    const blinky = game.ghosts.find( ( other ) => other.kind === 'blinky' );
    if ( blinky ) {
      const pivotX = px + dir.x * INKY_AHEAD;
      const pivotY = py + dir.y * INKY_AHEAD;
      const target = {
        x: 2 * pivotX - Math.round( blinky.x ),
        y: 2 * pivotY - Math.round( blinky.y ),
      };
      if ( !isWall( grid, target.x, target.y, 'ghost' ) ) return target;
    }
    return pacman;
  }

  if ( g.kind === 'clyde' ) {
    const dist = Math.abs( px - Math.round( g.x ) ) + Math.abs( py - Math.round( g.y ) );
    if ( dist <= CLYDE_CHASE_DISTANCE ) return CLYDE_SCATTER;
  }

  return pacman;
}

function decideGhost( game, g ) {
  g.dir = nextStepToward( game, g, ghostTarget( game, g ) );
}

function moveGhost( game, g, index = 0 ) {
  // La pen se vacia escalonadamente: 5 s el primero y 2 s entre fantasmas.
  if ( game.elapsed < PEN_FIRST_RELEASE_MS + index * PEN_RELEASE_INTERVAL_MS ) return;

  const grid = game.grid;
  const width = grid[ 0 ].length;

  if ( aligned( g.x ) && aligned( g.y ) ) {
    g.x = Math.round( g.x );
    g.y = Math.round( g.y );
    decideGhost( game, g );
    if ( !canMove( grid, g.x, g.y, g.dir, 'ghost' ) ) return;
  }

  const d = DIRS[ g.dir ];
  g.x += d.x * g.speed;
  g.y += d.y * g.speed;
  wrapTunnel( g, width );
}

function resetPositions( game ) {
  const p = game.pacman;
  game.elapsed = 0;
  p.x = PACMAN_START.x;
  p.y = PACMAN_START.y;
  p.dir = 'left';
  p.nextDir = null;
  game.ghosts.forEach( ( g, i ) => {
    g.x = GHOST_STARTS[ i ].x;
    g.y = GHOST_STARTS[ i ].y;
    g.dir = 'up';
  } );
}

function collides( a, b ) {
  return Math.abs( a.x - b.x ) < 0.5 && Math.abs( a.y - b.y ) < 0.5;
}

function update( game, dt = 1000 / 60 ) {
  game.elapsed += dt;
  movePacman( game );
  game.ghosts.forEach( ( g, i ) => moveGhost( game, g, i ) );

  for ( const g of game.ghosts ) {
    if ( collides( game.pacman, g ) ) {
      game.lives--;
      if ( game.lives <= 0 ) {
        game.state = 'lost';
        return;
      }
      resetPositions( game );
      break;
    }
  }

  if ( game.dotsRemaining <= 0 ) game.state = 'won';
}

window.createGame = createGame;
window.update = update;
window.DIRS = DIRS;
