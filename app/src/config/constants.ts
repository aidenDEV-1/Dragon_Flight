export const GAME_TITLE = 'SKY ADVENTURE';
// 720x768 world shown with Scale.FIT (canvas 2x: see logic/artScale.ts)
export const GAME_WIDTH = 720;
export const GAME_HEIGHT = 768;
export const FONT_FAMILY = '"Apple SD Gothic Neo", "Malgun Gothic", "Noto Sans KR", sans-serif';
export const TITLE_FONT_FAMILY = '"Cinzel", Georgia, serif';
export const HOF_FONT_FAMILY = '"Nanum Myeongjo", "AppleMyungjo", serif';
/** the only text drawn in HOF_FONT_FAMILY: its glyph chunks are loaded before the title opens */
export const HOF_FONT_TEXT = '명예의 전당';

export const COLORS = {
  background: 0x0b1020,
  player: 0x4dd0e1,
  playerBullet: 0x80d8ff,
  pet: 0x80deea,
  leaf: 0x86efac,
  coin: 0xffca28,
  enemyBullet: 0xff7043,
  defenderCore: 0xff1744,
  powerup: 0xffc107,
  shield: 0x4fc3f7,
  heal: 0xf06292,
  text: '#ffffff',
  accent: '#ffd54f',
  ultCharge: '#b388ff',
  danger: '#ff5252',
  muted: '#90a4ae',
} as const;
