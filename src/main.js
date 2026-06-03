console.log('[Game] main.js loaded — v2');

const gameConfig = {
  type: Phaser.AUTO,
  width: CONFIG.WIDTH,
  height: CONFIG.HEIGHT,
  backgroundColor: '#87CEEB',
  physics: {
    default: 'arcade',
    arcade: {
      gravity: { y: 0 },  // Per-body gravity used instead
      debug: false,
    },
  },
  scene: [BootScene, TitleScene, GameScene, UIScene, LevelTransitionScene],
  parent: 'game-container',
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
  render: {
    antialias: false,
    pixelArt: false,
    roundPixels: true,
  },
};

const game = new Phaser.Game(gameConfig);
