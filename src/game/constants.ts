// Original Galaxian resolution: 224x256, we scale up
export const GAME_WIDTH = 224;
export const GAME_HEIGHT = 256;
export const SCALE = 3;
export const CANVAS_WIDTH = GAME_WIDTH * SCALE;
export const CANVAS_HEIGHT = GAME_HEIGHT * SCALE;

export const PLAYER_SPEED = 1.5;
export const PLAYER_BULLET_SPEED = 4;
export const ENEMY_BULLET_SPEED = 2;

export const FORMATION_COLS = 10;
export const FORMATION_ROWS = 6;
export const FORMATION_X_SPACING = 16;
export const FORMATION_Y_SPACING = 16;
export const FORMATION_TOP_Y = 40;
export const FORMATION_SWAY_SPEED = 0.3;
export const FORMATION_SWAY_AMOUNT = 12;

export const STAR_COUNT = 60;

// Scoring
export const SCORE_BLUE_FORMATION = 30;
export const SCORE_BLUE_DIVING = 60;
export const SCORE_PURPLE_FORMATION = 60;
export const SCORE_PURPLE_DIVING = 120;
export const SCORE_RED_FORMATION = 80;
export const SCORE_RED_DIVING = 160;
export const SCORE_FLAGSHIP_FORMATION = 150;
export const SCORE_FLAGSHIP_SOLO = 300;
export const SCORE_FLAGSHIP_ONE_ESCORT = 800;
export const SCORE_FLAGSHIP_TWO_ESCORTS = 1600;

export enum EnemyType {
  BLUE = 0,
  PURPLE = 1,
  RED = 2,
  FLAGSHIP = 3,
}

export const ENEMY_COLORS: Record<EnemyType, string[]> = {
  [EnemyType.BLUE]: ['#00bfff', '#0077cc'],
  [EnemyType.PURPLE]: ['#cc44ff', '#8800aa'],
  [EnemyType.RED]: ['#ff4444', '#cc0000'],
  [EnemyType.FLAGSHIP]: ['#ffff00', '#ff8800'],
};

export enum GameState {
  TITLE = 0,
  PLAYING = 1,
  STAGE_INTRO = 2,
  GAME_OVER = 3,
  RESPAWNING = 4,
}
