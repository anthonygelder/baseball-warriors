class UIScene extends Phaser.Scene {
  constructor() {
    super({ key: 'UIScene' });
  }

  init(data) {
    this.gameScene = data.gameScene;
  }

  create() {
    const gs = this.gameScene;

    // ── Health bars ──────────────────────────────────────────────────────────
    this._hpBar1 = new HealthBar(this, 20, 50, 0);
    this._hpBar2 = gs.player2 ? new HealthBar(this, CONFIG.WIDTH - 242, 50, 1) : null;

    // ── Combo counter (center top) ────────────────────────────────────────────
    this._combo = new ComboCounter(this, CONFIG.WIDTH / 2, 26);

    // ── Boss HP bar (bottom center, hidden until boss) ────────────────────────
    this._bossBarBg = this.add.graphics().setScrollFactor(0).setDepth(100);
    this._bossBar   = this.add.graphics().setScrollFactor(0).setDepth(101);
    this._bossLabel = this.add.text(CONFIG.WIDTH / 2, CONFIG.HEIGHT - 38, '', {
      fontSize: '14px', fill: '#FF4400', fontFamily: 'Arial Black',
      stroke: '#000000', strokeThickness: 3,
    }).setScrollFactor(0).setDepth(101).setOrigin(0.5);
    this._bossHPText = this.add.text(CONFIG.WIDTH / 2, CONFIG.HEIGHT - 20, '', {
      fontSize: '11px', fill: '#FFFFFF', fontFamily: 'monospace',
    }).setScrollFactor(0).setDepth(101).setOrigin(0.5);
    this._bossBarVisible = false;

    // ── Throw/dash cooldown indicators ───────────────────────────────────────
    this._cooldownG = this.add.graphics().setScrollFactor(0).setDepth(100);

    // ── Level indicator (bottom left) ────────────────────────────────────────
    const lvlDef = LEVEL_DEFS[gs.levelIndex] || LEVEL_DEFS[0];
    this.add.text(8, CONFIG.HEIGHT - 10, `LVL ${gs.levelIndex + 1}  ${lvlDef.name.toUpperCase()}`, {
      fontSize: '11px', fill: '#556677', fontFamily: 'Arial',
      stroke: '#000000', strokeThickness: 2,
    }).setScrollFactor(0).setDepth(100).setOrigin(0, 1);

    // ── Mute button (top right) ───────────────────────────────────────────────
    this._muteBtn = this.add.text(CONFIG.WIDTH - 12, 12, 'SFX: ON', {
      fontSize: '12px', fill: '#AAAAAA', fontFamily: 'Arial',
      stroke: '#000000', strokeThickness: 2,
    }).setScrollFactor(0).setDepth(110).setOrigin(1, 0)
      .setInteractive({ cursor: 'pointer' });

    this._muteBtn.on('pointerover', () => this._muteBtn.setStyle({ fill: '#FFFFFF' }));
    this._muteBtn.on('pointerout',  () => this._muteBtn.setStyle({ fill: '#AAAAAA' }));
    this._muteBtn.on('pointerdown', () => {
      const muted = SoundEngine.toggleMute();
      this._muteBtn.setText(muted ? 'SFX: OFF' : 'SFX: ON');
    });

    // ── Pause overlay (hidden by default) ────────────────────────────────────
    this._pauseOverlay = null;
    gs.events.on('pauseToggled', (paused) => {
      if (paused) this._showPause();
      else this._hidePause();
    });

    // ── ESC key to toggle pause ───────────────────────────────────────────────
    this.input.keyboard.on('keydown-ESC', () => {
      if (gs && gs._togglePause) gs._togglePause();
    });

    // ── Listen to game scene events ──────────────────────────────────────────
    gs.events.on('comboChanged', (val) => {
      this._combo.setCombo(val);
    });

    // Initial draw
    this._hpBar1.draw(gs.player1.hp, gs.player1.maxHP);
    if (gs.player2) {
      this._hpBar2.draw(gs.player2.hp, gs.player2.maxHP);
    }
  }

  _showPause() {
    if (this._pauseOverlay) return;
    const W = CONFIG.WIDTH, H = CONFIG.HEIGHT;
    this._pauseOverlay = this.add.container(0, 0).setDepth(200).setScrollFactor(0);

    const bg       = this.add.rectangle(W / 2, H / 2, W, H, 0x000000, 0.65);
    const title    = this.add.text(W / 2, H / 2 - 70, 'PAUSED', {
      fontSize: '52px', fill: '#FFFFFF', fontFamily: 'Arial Black',
      stroke: '#000000', strokeThickness: 7,
    }).setOrigin(0.5);
    const hint     = this.add.text(W / 2, H / 2 - 20, 'Press ESC to resume', {
      fontSize: '14px', fill: '#888888', fontFamily: 'Arial',
    }).setOrigin(0.5);

    const resumeBg  = this.add.rectangle(W / 2, H / 2 + 40, 220, 52, 0x224400).setInteractive({ cursor: 'pointer' });
    const resumeTxt = this.add.text(W / 2, H / 2 + 40, 'RESUME', {
      fontSize: '24px', fill: '#88FF44', fontFamily: 'Arial Black',
      stroke: '#000000', strokeThickness: 4,
    }).setOrigin(0.5);

    const quitBg  = this.add.rectangle(W / 2, H / 2 + 110, 220, 52, 0x440000).setInteractive({ cursor: 'pointer' });
    const quitTxt = this.add.text(W / 2, H / 2 + 110, 'QUIT TO TITLE', {
      fontSize: '20px', fill: '#FF8888', fontFamily: 'Arial Black',
      stroke: '#000000', strokeThickness: 4,
    }).setOrigin(0.5);

    resumeBg.on('pointerover', () => resumeBg.setFillStyle(0x336600));
    resumeBg.on('pointerout',  () => resumeBg.setFillStyle(0x224400));
    resumeBg.on('pointerdown', () => this.gameScene._togglePause());

    quitBg.on('pointerover', () => quitBg.setFillStyle(0x660000));
    quitBg.on('pointerout',  () => quitBg.setFillStyle(0x440000));
    quitBg.on('pointerdown', () => {
      this.gameScene._paused = false;
      this.gameScene._gameEnded = true;
      this.gameScene.physics.resume();
      this.gameScene.tweens.resumeAll();
      this.scene.stop('UIScene');
      this.gameScene.scene.start('TitleScene');
    });

    this._pauseOverlay.add([bg, title, hint, resumeBg, resumeTxt, quitBg, quitTxt]);
  }

  _hidePause() {
    if (this._pauseOverlay) {
      this._pauseOverlay.destroy();
      this._pauseOverlay = null;
    }
  }

  onPlayerHPChanged(player) {
    if (player.playerIndex === 0) {
      this._hpBar1.draw(player.hp, player.maxHP);
    } else if (this._hpBar2) {
      this._hpBar2.draw(player.hp, player.maxHP);
    }
  }

  update(time, delta) {
    const gs = this.gameScene;
    if (!gs || !gs.scene.isActive()) return;

    this._combo.update(delta);

    // Combo reset timer bar
    const timerRatio = gs.comboCount > 0
      ? gs.comboResetTimer / CONFIG.COMBO_RESET_TIME
      : 0;
    this._combo.setResetTimer(timerRatio);

    // Update cooldown pips
    this._drawCooldowns(gs);

    // Boss HP
    this._updateBossBar(gs);
  }

  _drawCooldowns(gs) {
    this._cooldownG.clear();
    this._drawPlayerCooldowns(gs.player1, 20, CONFIG.HEIGHT - 28);
    if (gs.player2) {
      this._drawPlayerCooldowns(gs.player2, CONFIG.WIDTH - 120, CONFIG.HEIGHT - 28);
    }
  }

  _drawPlayerCooldowns(player, baseX, baseY) {
    if (!player || player.isDead) return;
    const g = this._cooldownG;

    // Dash cooldown
    const dashPct = 1 - (player.dashCooldown / CONFIG.DASH_COOLDOWN);
    const throwPct = 1 - (player.throwCooldown / 800);
    const barW = 80, barH = 6;

    // Dash bar
    g.fillStyle(0x222222, 0.7);
    g.fillRect(baseX, baseY, barW, barH);
    g.fillStyle(dashPct >= 1 ? 0x44CCFF : 0x226688, 1);
    g.fillRect(baseX, baseY, Math.ceil(barW * Math.min(1, dashPct)), barH);
    if (dashPct >= 1) {
      g.fillStyle(0x44CCFF, 0.3);
      g.fillRect(baseX, baseY, barW, barH);
    }

    // Throw bar
    g.fillStyle(0x222222, 0.7);
    g.fillRect(baseX, baseY + 9, barW, barH);
    g.fillStyle(throwPct >= 1 ? 0xFF8844 : 0x884422, 1);
    g.fillRect(baseX, baseY + 9, Math.ceil(barW * Math.min(1, throwPct)), barH);
  }

  _updateBossBar(gs) {
    const boss = gs.enemies.children.entries.find(
      e => e instanceof BossEnemy && e.active && e.state !== EnemyState.DEAD
    );

    if (!boss) {
      if (this._bossBarVisible) {
        this._bossBarBg.clear();
        this._bossBar.clear();
        this._bossLabel.setText('');
        this._bossHPText.setText('');
        this._bossBarVisible = false;
      }
      return;
    }

    this._bossBarVisible = true;
    const bw = 500, bh = 20;
    const bx = (CONFIG.WIDTH - bw) / 2;
    const by = CONFIG.HEIGHT - 55;
    const pct = Math.max(0, boss.hp / boss.maxHP);

    this._bossBarBg.clear();
    this._bossBarBg.fillStyle(0x111111, 0.9);
    this._bossBarBg.fillRoundedRect(bx - 3, by - 3, bw + 6, bh + 6, 4);

    this._bossBar.clear();
    this._bossBar.fillStyle(0x333333, 1);
    this._bossBar.fillRect(bx, by, bw, bh);

    const phaseColors = [0xFF2200, 0xFF6600, 0xFF0000];
    this._bossBar.fillStyle(phaseColors[boss.phase - 1], 1);
    this._bossBar.fillRect(bx, by, Math.ceil(bw * pct), bh);

    // Shine
    this._bossBar.fillStyle(0xFFFFFF, 0.12);
    this._bossBar.fillRect(bx, by, Math.ceil(bw * pct), bh / 2);

    // Phase dividers
    this._bossBar.lineStyle(1, 0x888888, 0.6);
    [CONFIG.BOSS_PHASE2_THRESHOLD, CONFIG.BOSS_PHASE3_THRESHOLD].forEach(threshold => {
      const px = bx + bw * threshold;
      this._bossBar.beginPath();
      this._bossBar.moveTo(px, by);
      this._bossBar.lineTo(px, by + bh);
      this._bossBar.strokePath();
    });

    this._bossLabel.setText(`RIVAL CAPTAIN  [PHASE ${boss.phase}]`);
    this._bossHPText.setText(`${Math.ceil(boss.hp)} / ${boss.maxHP}`);
  }
}
