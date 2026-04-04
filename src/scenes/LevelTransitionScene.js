class LevelTransitionScene extends Phaser.Scene {
  constructor() {
    super({ key: 'LevelTransitionScene' });
  }

  init(data) {
    this.completedLevel = data.levelIndex || 0;
    this.numPlayers    = data.numPlayers  || 1;
    this.playerHP      = data.playerHP    || [100];
    this.totalDamage   = data.totalDamage || 0;
    this.elapsed       = data.elapsed     || 0;
    this._continuing   = false;
  }

  create() {
    const W = CONFIG.WIDTH, H = CONFIG.HEIGHT;
    const def     = LEVEL_DEFS[this.completedLevel];
    const nextDef = LEVEL_DEFS[this.completedLevel + 1];

    // ── Background ────────────────────────────────────────────────────────────
    this.add.rectangle(W / 2, H / 2, W, H, 0x050510);

    // Stars
    for (let i = 0; i < 80; i++) {
      this.add.circle(
        Phaser.Math.Between(0, W),
        Phaser.Math.Between(0, H),
        Math.random() < 0.25 ? 2 : 1,
        0xFFFFFF,
        Phaser.Math.FloatBetween(0.2, 0.8)
      );
    }

    // Top gold stripe
    this.add.rectangle(W / 2, 0, W, 6, 0xFFD700).setOrigin(0.5, 0);

    // ── Level complete heading ────────────────────────────────────────────────
    this.add.text(W / 2, 60, `LEVEL ${this.completedLevel + 1} COMPLETE!`, {
      fontSize: '52px', fill: '#FFD700', fontFamily: 'Arial Black',
      stroke: '#000000', strokeThickness: 8,
    }).setOrigin(0.5);

    this.add.text(W / 2, 126, def.name.toUpperCase(), {
      fontSize: '22px', fill: '#AADDFF', fontFamily: 'Arial Black',
      stroke: '#000000', strokeThickness: 4,
    }).setOrigin(0.5);

    // ── Stats panel ───────────────────────────────────────────────────────────
    const panelY = 190;
    const panelG = this.add.graphics();
    panelG.fillStyle(0x111122, 0.85);
    panelG.fillRoundedRect(W / 2 - 260, panelY, 520, 110, 8);
    panelG.lineStyle(1, 0x334466, 1);
    panelG.strokeRoundedRect(W / 2 - 260, panelY, 520, 110, 8);

    const elapsed = Math.floor(this.elapsed / 1000);
    const timeStr = `${Math.floor(elapsed / 60)}:${(elapsed % 60).toString().padStart(2, '0')}`;

    const col = (x, label, value, color) => {
      this.add.text(x, panelY + 18, label, {
        fontSize: '11px', fill: '#778899', fontFamily: 'Arial',
      }).setOrigin(0.5, 0);
      this.add.text(x, panelY + 36, value, {
        fontSize: '34px', fill: color, fontFamily: 'Arial Black',
        stroke: '#000000', strokeThickness: 4,
      }).setOrigin(0.5, 0);
    };

    col(W / 2 - 120, 'DAMAGE DEALT',   `${Math.ceil(this.totalDamage)}`, '#FF8844');
    col(W / 2 + 120, 'TIME',            timeStr,                          '#88CCFF');

    // Divider
    panelG.lineStyle(1, 0x334466, 0.7);
    panelG.beginPath();
    panelG.moveTo(W / 2, panelY + 10);
    panelG.lineTo(W / 2, panelY + 100);
    panelG.strokePath();

    // ── HP bars ───────────────────────────────────────────────────────────────
    this.add.text(W / 2, 318, 'HEALTH INTO NEXT LEVEL', {
      fontSize: '11px', fill: '#556677', fontFamily: 'Arial',
    }).setOrigin(0.5);

    const hpCount = this.numPlayers > 1 ? 2 : 1;
    const hpOffsets = hpCount === 2 ? [-130, 130] : [0];
    hpOffsets.forEach((off, i) => {
      const hp = this.playerHP[i] ?? 0;
      this._drawHPBar(W / 2 + off, 336, hp, i === 0 ? 'P1' : 'P2', i === 0 ? 0x4488FF : 0xFF4444);
    });

    // ── Next level preview ────────────────────────────────────────────────────
    if (nextDef) {
      const previewG = this.add.graphics();
      previewG.fillStyle(0x0A1A2A, 0.7);
      previewG.fillRoundedRect(W / 2 - 240, 420, 480, 90, 8);
      previewG.lineStyle(1, 0x224455, 1);
      previewG.strokeRoundedRect(W / 2 - 240, 420, 480, 90, 8);

      this.add.text(W / 2, 438, `NEXT UP`, {
        fontSize: '11px', fill: '#556677', fontFamily: 'Arial',
      }).setOrigin(0.5);
      this.add.text(W / 2, 456, `LEVEL ${this.completedLevel + 2}: ${nextDef.name.toUpperCase()}`, {
        fontSize: '24px', fill: '#FFFFFF', fontFamily: 'Arial Black',
        stroke: '#000000', strokeThickness: 4,
      }).setOrigin(0.5);
      this.add.text(W / 2, 490, `${nextDef.enemies.length} enemies`,  {
        fontSize: '13px', fill: '#556677', fontFamily: 'Arial',
      }).setOrigin(0.5);
    }

    // ── Continue button ───────────────────────────────────────────────────────
    const btnY = 575;
    const btnBg = this.add.rectangle(W / 2, btnY, 280, 56, 0x003366)
      .setInteractive({ cursor: 'pointer' });
    const btnTxt = this.add.text(W / 2, btnY, 'CONTINUE  \u2192', {
      fontSize: '26px', fill: '#FFFFFF', fontFamily: 'Arial Black',
      stroke: '#000000', strokeThickness: 4,
    }).setOrigin(0.5);

    btnBg.on('pointerover', () => { btnBg.setFillStyle(0x0055AA); btnTxt.setStyle({ fill: '#FFD700' }); });
    btnBg.on('pointerout',  () => { btnBg.setFillStyle(0x003366); btnTxt.setStyle({ fill: '#FFFFFF' }); });
    btnBg.on('pointerdown', () => this._continue());

    this.add.text(W / 2, 636, 'Press ENTER or SPACE to continue', {
      fontSize: '12px', fill: '#445566', fontFamily: 'Arial',
    }).setOrigin(0.5);

    const enter = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.ENTER);
    const space = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE);
    enter.on('down', () => this._continue());
    space.on('down', () => this._continue());

    // ── Animate in ───────────────────────────────────────────────────────────
    this.cameras.main.fadeIn(400, 0, 0, 0);
  }

  _drawHPBar(cx, y, hp, label, color) {
    const bw = 200, bh = 14;
    const pct   = Math.max(0, Math.min(1, hp / 100));
    const barColor = pct > 0.5 ? 0x44CC44 : (pct > 0.25 ? 0xFFAA00 : 0xFF2222);

    this.add.text(cx, y, label, {
      fontSize: '11px', fill: '#778899', fontFamily: 'Arial',
    }).setOrigin(0.5, 1);

    const g = this.add.graphics();
    g.fillStyle(0x222233, 0.9);
    g.fillRoundedRect(cx - bw / 2, y + 2, bw, bh, 3);
    g.fillStyle(barColor, 1);
    g.fillRoundedRect(cx - bw / 2, y + 2, bw * pct, bh, 3);

    this.add.text(cx, y + bh + 10, `${Math.ceil(hp)} / 100`, {
      fontSize: '11px', fill: '#778899', fontFamily: 'monospace',
    }).setOrigin(0.5, 0);
  }

  _continue() {
    if (this._continuing) return;
    this._continuing = true;

    this.cameras.main.fade(500, 0, 0, 0);
    this.time.delayedCall(500, () => {
      this.scene.start('GameScene', {
        level:       this.completedLevel + 1,
        numPlayers:  this.numPlayers,
        playerHP:    this.playerHP,
        totalDamage: this.totalDamage,
        elapsed:     this.elapsed,
      });
    });
  }
}
