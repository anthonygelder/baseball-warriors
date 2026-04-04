class TitleScene extends Phaser.Scene {
  constructor() {
    super({ key: 'TitleScene' });
  }

  create() {
    const W = CONFIG.WIDTH;
    const H = CONFIG.HEIGHT;

    // Sky background
    this.add.rectangle(W / 2, H / 2, W, H, 0x1a3a5c);

    // Stars
    for (let i = 0; i < 60; i++) {
      const x = Phaser.Math.Between(0, W);
      const y = Phaser.Math.Between(0, H * 0.6);
      const r = Math.random() < 0.2 ? 2 : 1;
      this.add.circle(x, y, r, 0xFFFFFF, Phaser.Math.FloatBetween(0.4, 1));
    }

    // Ground strip
    this.add.rectangle(W / 2, H - 60, W, 120, 0x2d6a1f);
    this.add.rectangle(W / 2, H - 110, W, 8, 0x4A8C20);

    // Title
    this.add.text(W / 2, 130, 'BASEBALL', {
      fontSize: '72px',
      fill: '#FFD700',
      fontFamily: 'Arial Black',
      stroke: '#000000',
      strokeThickness: 8,
    }).setOrigin(0.5);

    this.add.text(W / 2, 210, 'WARRIORS', {
      fontSize: '72px',
      fill: '#FF4400',
      fontFamily: 'Arial Black',
      stroke: '#000000',
      strokeThickness: 8,
    }).setOrigin(0.5);

    this.add.text(W / 2, 275, '⚾  Beat \'em Up  ⚾', {
      fontSize: '18px',
      fill: '#AADDFF',
      fontFamily: 'Arial',
      stroke: '#000000',
      strokeThickness: 3,
    }).setOrigin(0.5);

    // Controls panel — P1 always visible; P2 column ghosted until 2P button hovered
    const panelX = W / 2;
    const panelY = 390;

    // Separate background rects so P2 side can fade independently
    this.add.rectangle(panelX - 170, panelY, 380, 160, 0x000000, 0.55).setOrigin(0.5);
    const p2PanelBg = this.add.rectangle(panelX + 200, panelY, 380, 160, 0x000000, 0.55)
      .setOrigin(0.5).setAlpha(0.3);

    const col1 = panelX - 220;
    const col2 = panelX + 80;

    this.add.text(col1, panelY - 60, 'P1 — SLUGGER', {
      fontSize: '16px', fill: '#4488FF', fontFamily: 'Arial Black',
    }).setOrigin(0.5);
    const p2Header = this.add.text(col2, panelY - 60, 'P2 — PITCHER', {
      fontSize: '16px', fill: '#FF4444', fontFamily: 'Arial Black',
    }).setOrigin(0.5).setAlpha(0.3);

    const p1controls = [
      'WASD — Move / Jump',
      'Q — Dash',
      'J — Light Attack  (3-hit combo)',
      'K — Heavy Attack',
      'L — Throw Ball',
    ];
    const p2controls = [
      'Arrows — Move / Jump',
      '/ — Dash',
      'U — Light Attack  (3-hit combo)',
      'I — Heavy Attack',
      'O — Throw Ball',
    ];

    p1controls.forEach((line, i) => {
      this.add.text(col1, panelY - 30 + i * 22, line, {
        fontSize: '13px', fill: '#CCDDFF', fontFamily: 'monospace',
      }).setOrigin(0.5);
    });
    const _p2Lines = p2controls.map((line, i) =>
      this.add.text(col2, panelY - 30 + i * 22, line, {
        fontSize: '13px', fill: '#FFCCCC', fontFamily: 'monospace',
      }).setOrigin(0.5).setAlpha(0.3)
    );

    // Co-op tip (ghosted by default)
    const coopTip = this.add.text(W / 2, panelY + 100, '2P TIP: P1 throws → P2 swings = CO-OP BLAST  (massive damage!)', {
      fontSize: '13px', fill: '#FFFF88', fontFamily: 'Arial',
      stroke: '#000', strokeThickness: 2,
    }).setOrigin(0.5).setAlpha(0.3);

    // All P2 elements — toggled on 2P button hover
    const _p2Els = [p2PanelBg, p2Header, coopTip, ..._p2Lines];

    // Mode selection label
    this.add.text(W / 2, H - 130, 'SELECT MODE', {
      fontSize: '16px', fill: '#AADDFF', fontFamily: 'Arial',
      stroke: '#000', strokeThickness: 2,
    }).setOrigin(0.5);

    // 1 Player button
    const btn1 = this.add.rectangle(W / 2 - 130, H - 90, 220, 52, 0x004488)
      .setInteractive({ cursor: 'pointer' });
    const txt1 = this.add.text(W / 2 - 130, H - 90, '1 PLAYER', {
      fontSize: '24px', fill: '#FFFFFF', fontFamily: 'Arial Black',
      stroke: '#000000', strokeThickness: 4,
    }).setOrigin(0.5);

    // 2 Players button
    const btn2 = this.add.rectangle(W / 2 + 130, H - 90, 220, 52, 0x882200)
      .setInteractive({ cursor: 'pointer' });
    const txt2 = this.add.text(W / 2 + 130, H - 90, '2 PLAYERS', {
      fontSize: '24px', fill: '#FFFFFF', fontFamily: 'Arial Black',
      stroke: '#000000', strokeThickness: 4,
    }).setOrigin(0.5);

    btn1.on('pointerover', () => { btn1.setFillStyle(0x0066BB); txt1.setStyle({ fill: '#FFD700' }); });
    btn1.on('pointerout',  () => { btn1.setFillStyle(0x004488); txt1.setStyle({ fill: '#FFFFFF' }); });
    btn1.on('pointerdown', () => this._startGame(1));

    btn2.on('pointerover', () => {
      btn2.setFillStyle(0xAA3300); txt2.setStyle({ fill: '#FFD700' });
      _p2Els.forEach(e => e.setAlpha(1));
    });
    btn2.on('pointerout',  () => {
      btn2.setFillStyle(0x882200); txt2.setStyle({ fill: '#FFFFFF' });
      _p2Els.forEach(e => e.setAlpha(0.3));
    });
    btn2.on('pointerdown', () => this._startGame(2));

    // Keyboard shortcuts
    this.add.text(W / 2, H - 48, 'Press  1  or  2  to select', {
      fontSize: '14px', fill: '#888888', fontFamily: 'Arial',
    }).setOrigin(0.5);

    const key1 = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.ONE);
    const key2 = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.TWO);
    key1.on('down', () => this._startGame(1));
    key2.on('down', () => this._startGame(2));

    // Decorative players (static sprites using generated textures)
    this.add.image(280, H - 80, 'player1').setScale(2.5).setOrigin(0.5, 1);
    this.add.image(W - 280, H - 80, 'player2').setScale(2.5).setOrigin(0.5, 1).setFlipX(true);

    // Floating ball animation
    const ball = this.add.image(W / 2, 320, 'ball').setScale(1.8);
    this.tweens.add({
      targets: ball,
      y: 300,
      duration: 900,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
    this.tweens.add({
      targets: ball,
      angle: 360,
      duration: 2000,
      repeat: -1,
      ease: 'Linear',
    });
  }

  _startGame(numPlayers) {
    this.cameras.main.fade(400, 0, 0, 0);
    this.time.delayedCall(400, () => {
      this.scene.start('GameScene', { numPlayers, level: 0 });
    });
  }
}
