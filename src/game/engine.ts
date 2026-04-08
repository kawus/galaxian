import {
  GAME_WIDTH, GAME_HEIGHT, SCALE,
  PLAYER_SPEED, PLAYER_BULLET_SPEED, ENEMY_BULLET_SPEED,
  FORMATION_COLS, FORMATION_ROWS, FORMATION_X_SPACING, FORMATION_Y_SPACING,
  FORMATION_TOP_Y, FORMATION_SWAY_SPEED, FORMATION_SWAY_AMOUNT,
  STAR_COUNT, EnemyType, ENEMY_COLORS, GameState,
  SCORE_BLUE_FORMATION, SCORE_BLUE_DIVING,
  SCORE_PURPLE_FORMATION, SCORE_PURPLE_DIVING,
  SCORE_RED_FORMATION, SCORE_RED_DIVING,
  SCORE_FLAGSHIP_FORMATION, SCORE_FLAGSHIP_SOLO,
  SCORE_FLAGSHIP_ONE_ESCORT, SCORE_FLAGSHIP_TWO_ESCORTS,
} from './constants';
import {
  PLAYER_SPRITE, BLUE_ENEMY_SPRITE, PURPLE_ENEMY_SPRITE,
  RED_ENEMY_SPRITE, FLAGSHIP_SPRITE, EXPLOSION_FRAMES,
  PLAYER_COLORS, EXPLOSION_COLORS,
} from './sprites';
import * as Sound from './sound';

// --- Types ---
interface Star {
  x: number;
  y: number;
  speed: number;
  brightness: number;
}

interface Bullet {
  x: number;
  y: number;
  dy: number;
  isPlayer: boolean;
}

interface Enemy {
  type: EnemyType;
  row: number;
  col: number;
  alive: boolean;
  inFormation: boolean;
  x: number;
  y: number;
  divePhase: number;
  diveTimer: number;
  divePath: { x: number; y: number }[];
  diveIndex: number;
  diveSpeed: number;
  animFrame: number;
  escortOf: Enemy | null; // if this red is escorting a flagship
  escorts: Enemy[];       // if flagship, list of escorts
}

interface Explosion {
  x: number;
  y: number;
  frame: number;
  timer: number;
}

interface Player {
  x: number;
  y: number;
  alive: boolean;
  respawnTimer: number;
}

// --- Game State ---
let canvas: HTMLCanvasElement;
let ctx: CanvasRenderingContext2D;
let gameState: GameState = GameState.TITLE;
let score = 0;
let highScore = 0;
let lives = 3;
let stage = 1;
let stageIntroTimer = 0;
let gameOverTimer = 0;

let player: Player;
let playerBullet: Bullet | null = null;
let enemyBullets: Bullet[] = [];
let enemies: Enemy[] = [];
let explosions: Explosion[] = [];
let stars: Star[] = [];

let formationX = 0;
let formationDirection = 1;
let formationSwayTimer = 0;

let diveTimer = 0;
let diveInterval = 120; // frames between dives

let keys: Record<string, boolean> = {};
let frameCount = 0;

const ENEMY_SPRITES = {
  [EnemyType.BLUE]: BLUE_ENEMY_SPRITE,
  [EnemyType.PURPLE]: PURPLE_ENEMY_SPRITE,
  [EnemyType.RED]: RED_ENEMY_SPRITE,
  [EnemyType.FLAGSHIP]: FLAGSHIP_SPRITE,
};

// --- Initialization ---
export function initGame(canvasEl: HTMLCanvasElement) {
  canvas = canvasEl;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('No 2d context');
  ctx = context;
  ctx.imageSmoothingEnabled = false;

  // Load high score
  try {
    highScore = parseInt(localStorage.getItem('galaxian_highscore') || '0', 10);
  } catch { highScore = 0; }

  initStars();
  initPlayer();
  setupInput();
  gameState = GameState.TITLE;
  requestAnimationFrame(gameLoop);
}

function initStars() {
  stars = [];
  for (let i = 0; i < STAR_COUNT; i++) {
    stars.push({
      x: Math.random() * GAME_WIDTH,
      y: Math.random() * GAME_HEIGHT,
      speed: 0.2 + Math.random() * 0.8,
      brightness: 0.3 + Math.random() * 0.7,
    });
  }
}

function initPlayer() {
  player = {
    x: GAME_WIDTH / 2,
    y: GAME_HEIGHT - 20,
    alive: true,
    respawnTimer: 0,
  };
}

function initFormation() {
  enemies = [];
  formationX = 0;
  formationDirection = 1;
  formationSwayTimer = 0;
  diveTimer = 60;
  diveInterval = Math.max(40, 120 - stage * 10);

  // Row layout (from top to bottom):
  // Row 0: 2 Flagships (cols 4-5)
  // Row 1: 6 Red guards
  // Row 2: 8 Purple
  // Row 3: 8 Purple
  // Row 4: 10 Blue
  // Row 5: 10 Blue

  for (let row = 0; row < FORMATION_ROWS; row++) {
    let type: EnemyType;
    let startCol: number;
    let endCol: number;

    if (row === 0) {
      type = EnemyType.FLAGSHIP;
      startCol = 3; endCol = 6; // 2 flagships centered
    } else if (row === 1) {
      type = EnemyType.RED;
      startCol = 2; endCol = 8;
    } else if (row <= 3) {
      type = EnemyType.PURPLE;
      startCol = 1; endCol = 9;
    } else {
      type = EnemyType.BLUE;
      startCol = 0; endCol = 10;
    }

    for (let col = startCol; col < endCol; col++) {
      const baseX = (GAME_WIDTH - FORMATION_COLS * FORMATION_X_SPACING) / 2 + col * FORMATION_X_SPACING + FORMATION_X_SPACING / 2;
      const baseY = FORMATION_TOP_Y + row * FORMATION_Y_SPACING;
      enemies.push({
        type, row, col,
        alive: true,
        inFormation: true,
        x: baseX,
        y: baseY,
        divePhase: 0,
        diveTimer: 0,
        divePath: [],
        diveIndex: 0,
        diveSpeed: 1 + stage * 0.1,
        animFrame: 0,
        escortOf: null,
        escorts: [],
      });
    }
  }
}

function setupInput() {
  const handleKeyDown = (e: KeyboardEvent) => {
    keys[e.key] = true;
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', ' '].includes(e.key)) {
      e.preventDefault();
    }
    // Start game on any key from title
    if (gameState === GameState.TITLE) {
      startGame();
    }
    if (gameState === GameState.GAME_OVER && gameOverTimer <= 0) {
      gameState = GameState.TITLE;
    }
  };
  const handleKeyUp = (e: KeyboardEvent) => { keys[e.key] = false; };

  window.addEventListener('keydown', handleKeyDown);
  window.addEventListener('keyup', handleKeyUp);
}

function startGame() {
  score = 0;
  lives = 3;
  stage = 1;
  initPlayer();
  initFormation();
  playerBullet = null;
  enemyBullets = [];
  explosions = [];
  gameState = GameState.STAGE_INTRO;
  stageIntroTimer = 120;
  Sound.playStageStart();
  Sound.startBackgroundHum();
}

// --- Dive Paths ---
function generateDivePath(enemy: Enemy): { x: number; y: number }[] {
  const path: { x: number; y: number }[] = [];
  const startX = enemy.x;
  const startY = enemy.y;
  const targetX = player.x;
  const steps = 120;

  // Swooping S-curve dive
  const curveDirection = startX > GAME_WIDTH / 2 ? -1 : 1;

  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const x = startX + Math.sin(t * Math.PI * 2) * 40 * curveDirection + (targetX - startX) * t * 0.3;
    const y = startY + t * (GAME_HEIGHT + 40 - startY);
    path.push({ x, y });
  }

  // Return path (loop back to formation from top)
  const formBaseX = (GAME_WIDTH - FORMATION_COLS * FORMATION_X_SPACING) / 2 + enemy.col * FORMATION_X_SPACING + FORMATION_X_SPACING / 2;
  const formBaseY = FORMATION_TOP_Y + enemy.row * FORMATION_Y_SPACING;
  const returnSteps = 80;
  for (let i = 0; i <= returnSteps; i++) {
    const t = i / returnSteps;
    const x = path[steps].x + (formBaseX + formationX - path[steps].x) * t;
    const y = -20 + (formBaseY - (-20)) * t;
    path.push({ x, y });
  }

  return path;
}

function generateFlagshipDivePath(flagship: Enemy): { x: number; y: number }[] {
  const path: { x: number; y: number }[] = [];
  const startX = flagship.x;
  const startY = flagship.y;
  const steps = 150;
  const loopRadius = 35;
  const direction = startX > GAME_WIDTH / 2 ? -1 : 1;

  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    let x: number, y: number;
    if (t < 0.3) {
      // Swoop out
      const lt = t / 0.3;
      x = startX + direction * loopRadius * Math.sin(lt * Math.PI);
      y = startY + lt * 60;
    } else if (t < 0.6) {
      // Loop
      const lt = (t - 0.3) / 0.3;
      x = startX + direction * loopRadius * Math.sin(lt * Math.PI * 2 + Math.PI);
      y = startY + 60 + loopRadius * Math.cos(lt * Math.PI * 2) - loopRadius;
    } else {
      // Dive down
      const lt = (t - 0.6) / 0.4;
      x = startX + direction * 20 * Math.sin(lt * Math.PI) + (player.x - startX) * lt * 0.2;
      y = startY + 60 + lt * (GAME_HEIGHT + 20 - startY - 60);
    }
    path.push({ x, y });
  }

  // Return
  const formBaseX = (GAME_WIDTH - FORMATION_COLS * FORMATION_X_SPACING) / 2 + flagship.col * FORMATION_X_SPACING + FORMATION_X_SPACING / 2;
  const formBaseY = FORMATION_TOP_Y + flagship.row * FORMATION_Y_SPACING;
  const returnSteps = 80;
  const lastPoint = path[path.length - 1];
  for (let i = 0; i <= returnSteps; i++) {
    const t = i / returnSteps;
    path.push({
      x: lastPoint.x + (formBaseX + formationX - lastPoint.x) * t,
      y: -20 + (formBaseY - (-20)) * t,
    });
  }

  return path;
}

function triggerDive() {
  const inFormation = enemies.filter(e => e.alive && e.inFormation);
  if (inFormation.length === 0) return;

  // Occasionally send a flagship with escorts
  const flagships = inFormation.filter(e => e.type === EnemyType.FLAGSHIP);
  const reds = inFormation.filter(e => e.type === EnemyType.RED);

  if (flagships.length > 0 && Math.random() < 0.25) {
    const flagship = flagships[Math.floor(Math.random() * flagships.length)];
    flagship.inFormation = false;
    flagship.divePath = generateFlagshipDivePath(flagship);
    flagship.diveIndex = 0;
    flagship.escorts = [];

    // Try to grab 1-2 red escorts
    const numEscorts = Math.min(reds.length, Math.random() < 0.5 ? 1 : 2);
    for (let i = 0; i < numEscorts; i++) {
      const escort = reds[i];
      escort.inFormation = false;
      escort.escortOf = flagship;
      flagship.escorts.push(escort);
      // Escorts get offset paths
      const basePath = flagship.divePath;
      escort.divePath = basePath.map((p, idx) => ({
        x: p.x + (i === 0 ? -14 : 14),
        y: p.y + 10,
      }));
      escort.diveIndex = 0;
    }
    Sound.playEnemyDive();
  } else {
    // Regular enemy dive
    const enemy = inFormation[Math.floor(Math.random() * inFormation.length)];
    enemy.inFormation = false;
    enemy.divePath = generateDivePath(enemy);
    enemy.diveIndex = 0;
    Sound.playEnemyDive();
  }
}

// --- Update ---
function update() {
  frameCount++;
  updateStars();

  if (gameState === GameState.STAGE_INTRO) {
    stageIntroTimer--;
    if (stageIntroTimer <= 0) {
      gameState = GameState.PLAYING;
    }
    return;
  }

  if (gameState === GameState.GAME_OVER) {
    gameOverTimer--;
    return;
  }

  if (gameState === GameState.RESPAWNING) {
    player.respawnTimer--;
    if (player.respawnTimer <= 0) {
      player.alive = true;
      player.x = GAME_WIDTH / 2;
      gameState = GameState.PLAYING;
    }
    return;
  }

  if (gameState !== GameState.PLAYING) return;

  updatePlayer();
  updateBullets();
  updateFormation();
  updateEnemies();
  updateExplosions();
  checkCollisions();
  handleDiveTimer();
  handleEnemyShooting();
  checkStageComplete();
}

function updateStars() {
  for (const star of stars) {
    star.y += star.speed;
    if (star.y > GAME_HEIGHT) {
      star.y = 0;
      star.x = Math.random() * GAME_WIDTH;
    }
  }
}

function updatePlayer() {
  if (!player.alive) return;
  if (keys['ArrowLeft'] || keys['a']) {
    player.x -= PLAYER_SPEED;
  }
  if (keys['ArrowRight'] || keys['d']) {
    player.x += PLAYER_SPEED;
  }
  player.x = Math.max(8, Math.min(GAME_WIDTH - 8, player.x));

  // Fire — single bullet only (authentic Galaxian behavior)
  if ((keys[' '] || keys['ArrowUp']) && !playerBullet) {
    playerBullet = {
      x: player.x,
      y: player.y - 6,
      dy: -PLAYER_BULLET_SPEED,
      isPlayer: true,
    };
    Sound.playShoot();
  }
}

function updateBullets() {
  if (playerBullet) {
    playerBullet.y += playerBullet.dy;
    if (playerBullet.y < -5) {
      playerBullet = null;
    }
  }

  for (let i = enemyBullets.length - 1; i >= 0; i--) {
    enemyBullets[i].y += enemyBullets[i].dy;
    if (enemyBullets[i].y > GAME_HEIGHT + 5) {
      enemyBullets.splice(i, 1);
    }
  }
}

function updateFormation() {
  formationSwayTimer += FORMATION_SWAY_SPEED;
  formationX = Math.sin(formationSwayTimer * 0.02) * FORMATION_SWAY_AMOUNT;
}

function updateEnemies() {
  for (const enemy of enemies) {
    if (!enemy.alive) continue;

    enemy.animFrame = Math.floor(frameCount / 15) % 2;

    if (enemy.inFormation) {
      // Follow formation position
      const baseX = (GAME_WIDTH - FORMATION_COLS * FORMATION_X_SPACING) / 2 + enemy.col * FORMATION_X_SPACING + FORMATION_X_SPACING / 2;
      const baseY = FORMATION_TOP_Y + enemy.row * FORMATION_Y_SPACING;
      enemy.x = baseX + formationX;
      enemy.y = baseY;
    } else {
      // Follow dive path
      if (enemy.divePath.length > 0 && enemy.diveIndex < enemy.divePath.length) {
        const target = enemy.divePath[enemy.diveIndex];
        enemy.x = target.x;
        enemy.y = target.y;
        enemy.diveIndex += Math.ceil(enemy.diveSpeed);

        // If past bottom of screen and returning
        if (enemy.diveIndex >= enemy.divePath.length) {
          enemy.inFormation = true;
          enemy.escortOf = null;
          enemy.escorts = [];
          enemy.divePath = [];
          enemy.diveIndex = 0;
        }
      }
    }
  }
}

function updateExplosions() {
  for (let i = explosions.length - 1; i >= 0; i--) {
    explosions[i].timer++;
    if (explosions[i].timer % 6 === 0) {
      explosions[i].frame++;
    }
    if (explosions[i].frame >= EXPLOSION_FRAMES.length) {
      explosions.splice(i, 1);
    }
  }
}

function getScore(enemy: Enemy): number {
  const diving = !enemy.inFormation;
  switch (enemy.type) {
    case EnemyType.BLUE: return diving ? SCORE_BLUE_DIVING : SCORE_BLUE_FORMATION;
    case EnemyType.PURPLE: return diving ? SCORE_PURPLE_DIVING : SCORE_PURPLE_FORMATION;
    case EnemyType.RED: return diving ? SCORE_RED_DIVING : SCORE_RED_FORMATION;
    case EnemyType.FLAGSHIP:
      if (!diving) return SCORE_FLAGSHIP_FORMATION;
      const liveEscorts = enemy.escorts.filter(e => !e.alive).length === 0 ? enemy.escorts.length : enemy.escorts.filter(e => e.alive).length;
      if (liveEscorts >= 2) return SCORE_FLAGSHIP_TWO_ESCORTS;
      if (liveEscorts === 1) return SCORE_FLAGSHIP_ONE_ESCORT;
      return SCORE_FLAGSHIP_SOLO;
  }
}

function checkCollisions() {
  // Player bullet vs enemies
  if (playerBullet) {
    for (const enemy of enemies) {
      if (!enemy.alive) continue;
      const sprite = ENEMY_SPRITES[enemy.type];
      const halfW = (sprite[0]?.length ?? 10) / 2;
      const halfH = (sprite.length ?? 8) / 2;
      if (
        Math.abs(playerBullet.x - enemy.x) < halfW + 1 &&
        Math.abs(playerBullet.y - enemy.y) < halfH + 1
      ) {
        enemy.alive = false;
        const pts = getScore(enemy);
        score += pts;
        if (score > highScore) {
          highScore = score;
          try { localStorage.setItem('galaxian_highscore', String(highScore)); } catch {}
        }
        explosions.push({ x: enemy.x, y: enemy.y, frame: 0, timer: 0 });
        Sound.playExplosion();
        playerBullet = null;
        break;
      }
    }
  }

  // Enemy bullets vs player
  if (player.alive) {
    for (let i = enemyBullets.length - 1; i >= 0; i--) {
      const b = enemyBullets[i];
      if (Math.abs(b.x - player.x) < 6 && Math.abs(b.y - player.y) < 5) {
        killPlayer();
        enemyBullets.splice(i, 1);
        break;
      }
    }

    // Enemy collision with player
    for (const enemy of enemies) {
      if (!enemy.alive || enemy.inFormation) continue;
      if (Math.abs(enemy.x - player.x) < 8 && Math.abs(enemy.y - player.y) < 8) {
        enemy.alive = false;
        explosions.push({ x: enemy.x, y: enemy.y, frame: 0, timer: 0 });
        killPlayer();
        break;
      }
    }
  }
}

function killPlayer() {
  player.alive = false;
  explosions.push({ x: player.x, y: player.y, frame: 0, timer: 0 });
  Sound.playPlayerDeath();
  lives--;
  if (lives <= 0) {
    gameState = GameState.GAME_OVER;
    gameOverTimer = 180;
    Sound.stopBackgroundHum();
    Sound.playGameOver();
  } else {
    gameState = GameState.RESPAWNING;
    player.respawnTimer = 120;
    playerBullet = null;
    enemyBullets = [];
  }
}

function handleDiveTimer() {
  diveTimer--;
  if (diveTimer <= 0) {
    triggerDive();
    diveTimer = diveInterval + Math.floor(Math.random() * 40);
  }
}

function handleEnemyShooting() {
  // Diving enemies can shoot
  if (frameCount % 30 !== 0) return;
  const diving = enemies.filter(e => e.alive && !e.inFormation);
  for (const enemy of diving) {
    if (Math.random() < 0.3) {
      enemyBullets.push({
        x: enemy.x,
        y: enemy.y + 4,
        dy: ENEMY_BULLET_SPEED,
        isPlayer: false,
      });
      Sound.playEnemyShoot();
    }
  }
}

function checkStageComplete() {
  if (enemies.every(e => !e.alive)) {
    stage++;
    initFormation();
    playerBullet = null;
    enemyBullets = [];
    gameState = GameState.STAGE_INTRO;
    stageIntroTimer = 120;
    Sound.playStageStart();
  }
}

// --- Rendering ---
function draw() {
  ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);

  drawStars();

  if (gameState === GameState.TITLE) {
    drawTitle();
    return;
  }

  drawEnemies();
  drawBullets();
  if (player.alive) drawPlayer();
  drawExplosions();
  drawHUD();

  if (gameState === GameState.STAGE_INTRO) {
    drawStageIntro();
  }
  if (gameState === GameState.GAME_OVER) {
    drawGameOver();
  }
}

function drawStars() {
  for (const star of stars) {
    const flicker = Math.sin(frameCount * 0.1 + star.x * 10) * 0.2 + 0.8;
    const alpha = star.brightness * flicker;
    ctx.fillStyle = `rgba(255,255,255,${alpha})`;
    ctx.fillRect(Math.floor(star.x), Math.floor(star.y), 1, 1);
  }
}

function drawSprite(
  sprite: number[][],
  x: number, y: number,
  colors: string[],
  flip: boolean = false
) {
  const w = sprite[0].length;
  const h = sprite.length;
  const sx = Math.floor(x - w / 2);
  const sy = Math.floor(y - h / 2);
  for (let row = 0; row < h; row++) {
    for (let col = 0; col < w; col++) {
      const pixel = sprite[row][flip ? w - 1 - col : col];
      if (pixel === 0) continue;
      if (pixel === 1) ctx.fillStyle = colors[0];
      else if (pixel === 2) ctx.fillStyle = colors[1] || colors[0];
      else if (pixel === 3) ctx.fillStyle = '#ffffff';
      ctx.fillRect(sx + col, sy + row, 1, 1);
    }
  }
}

function drawPlayer() {
  drawSprite(PLAYER_SPRITE, player.x, player.y, PLAYER_COLORS);
}

function drawEnemies() {
  for (const enemy of enemies) {
    if (!enemy.alive) continue;
    const sprite = ENEMY_SPRITES[enemy.type];
    const colors = ENEMY_COLORS[enemy.type];
    // Wing flap animation — flip every other frame
    const flip = enemy.animFrame === 1;
    drawSprite(sprite, enemy.x, enemy.y, colors, flip);
  }
}

function drawBullets() {
  // Player bullet
  if (playerBullet) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(Math.floor(playerBullet.x) - 1, Math.floor(playerBullet.y) - 2, 2, 5);
  }
  // Enemy bullets
  for (const b of enemyBullets) {
    ctx.fillStyle = '#ffff00';
    ctx.fillRect(Math.floor(b.x) - 1, Math.floor(b.y) - 1, 2, 3);
  }
}

function drawExplosions() {
  for (const exp of explosions) {
    if (exp.frame < EXPLOSION_FRAMES.length) {
      drawSprite(EXPLOSION_FRAMES[exp.frame], exp.x, exp.y, EXPLOSION_COLORS);
    }
  }
}

function drawHUD() {
  ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);

  // Score
  ctx.fillStyle = '#ff0000';
  ctx.font = '7px monospace';
  ctx.textAlign = 'left';
  ctx.fillText('1UP', 4, 8);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(String(score).padStart(6, ' '), 4, 16);

  // High score
  ctx.fillStyle = '#ff0000';
  ctx.textAlign = 'center';
  ctx.fillText('HIGH SCORE', GAME_WIDTH / 2, 8);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(String(highScore).padStart(6, ' '), GAME_WIDTH / 2, 16);

  // Lives
  for (let i = 0; i < lives - 1; i++) {
    drawSprite(PLAYER_SPRITE, 10 + i * 14, GAME_HEIGHT - 6, PLAYER_COLORS);
  }

  // Stage flags
  ctx.fillStyle = '#ffff00';
  for (let i = 0; i < Math.min(stage - 1, 10); i++) {
    ctx.fillRect(GAME_WIDTH - 10 - i * 8, GAME_HEIGHT - 10, 5, 6);
    ctx.fillRect(GAME_WIDTH - 12 - i * 8, GAME_HEIGHT - 10, 1, 3);
  }
}

function drawTitle() {
  ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
  ctx.textAlign = 'center';

  // Title
  ctx.fillStyle = '#ff0000';
  ctx.font = 'bold 14px monospace';
  ctx.fillText('GALAXIAN', GAME_WIDTH / 2, 80);

  // Subtitle
  ctx.fillStyle = '#00bfff';
  ctx.font = '6px monospace';
  ctx.fillText('NAMCO  1979', GAME_WIDTH / 2, 100);

  // Score table
  const tableY = 120;
  const types = [
    { sprite: FLAGSHIP_SPRITE, colors: ENEMY_COLORS[EnemyType.FLAGSHIP], text: '150', label: 'FLAGSHIP' },
    { sprite: RED_ENEMY_SPRITE, colors: ENEMY_COLORS[EnemyType.RED], text: ' 80', label: 'RED' },
    { sprite: PURPLE_ENEMY_SPRITE, colors: ENEMY_COLORS[EnemyType.PURPLE], text: ' 60', label: 'PURPLE' },
    { sprite: BLUE_ENEMY_SPRITE, colors: ENEMY_COLORS[EnemyType.BLUE], text: ' 30', label: 'BLUE' },
  ];

  ctx.font = '6px monospace';
  types.forEach((t, i) => {
    const y = tableY + i * 18;
    drawSprite(t.sprite, GAME_WIDTH / 2 - 30, y, t.colors);
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'left';
    ctx.fillText(`${t.text} PTS`, GAME_WIDTH / 2 - 15, y + 2);
  });

  // Blink "PRESS ANY KEY"
  if (Math.floor(frameCount / 30) % 2 === 0) {
    ctx.fillStyle = '#ffff00';
    ctx.textAlign = 'center';
    ctx.font = '7px monospace';
    ctx.fillText('PRESS ANY KEY', GAME_WIDTH / 2, 210);
  }

  // High score
  ctx.fillStyle = '#ff0000';
  ctx.font = '7px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('HIGH SCORE', GAME_WIDTH / 2, 8);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(String(highScore).padStart(6, ' '), GAME_WIDTH / 2, 16);
}

function drawStageIntro() {
  ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
  ctx.fillStyle = '#00ffff';
  ctx.font = '8px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(`STAGE ${stage}`, GAME_WIDTH / 2, GAME_HEIGHT / 2 - 10);
  ctx.fillStyle = '#ffffff';
  ctx.font = '6px monospace';
  ctx.fillText('READY', GAME_WIDTH / 2, GAME_HEIGHT / 2 + 5);
}

function drawGameOver() {
  ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
  ctx.fillStyle = '#ff0000';
  ctx.font = 'bold 10px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('GAME OVER', GAME_WIDTH / 2, GAME_HEIGHT / 2);
  if (gameOverTimer <= 0 && Math.floor(frameCount / 30) % 2 === 0) {
    ctx.fillStyle = '#ffff00';
    ctx.font = '6px monospace';
    ctx.fillText('PRESS ANY KEY', GAME_WIDTH / 2, GAME_HEIGHT / 2 + 20);
  }
}

// --- Game Loop ---
function gameLoop() {
  update();
  draw();
  requestAnimationFrame(gameLoop);
}

export function cleanup() {
  Sound.stopBackgroundHum();
}
