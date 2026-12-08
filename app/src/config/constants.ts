export const GAME_TITLE = 'SKY ADVENTURE';
// 576x768 world shown with Scale.FIT: the same as a 720x960 board with everything at 1.25x
export const GAME_WIDTH = 576;
export const GAME_HEIGHT = 768;
export const FONT_FAMILY = '"Apple SD Gothic Neo", "Malgun Gothic", "Noto Sans KR", sans-serif';

export const COLORS = {
  background: 0x0b1020,
  player: 0x4dd0e1,
  playerBullet: 0x80d8ff,
  pet: 0x80deea,
  beam: 0x40c4ff,
  leaf: 0x86efac,
  coin: 0xffca28,
  enemy: 0xef5350,
  enemyCore: 0xffcdd2,
  enemyBullet: 0xff7043,
  charger: 0xffa726,
  defender: 0x607d8b,
  defenderCore: 0xff1744,
  defenderShield: 0x90a4ae,
  powerup: 0xffc107,
  shield: 0x4fc3f7,
  heal: 0xf06292,
  text: '#ffffff',
  accent: '#ffd54f',
  ultCharge: '#b388ff',
  danger: '#ff5252',
  muted: '#90a4ae',
} as const;
