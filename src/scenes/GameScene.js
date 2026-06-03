class GameScene extends Phaser.Scene {
  constructor() {
    super({ key: 'GameScene' });
  }

  // ── Init ──────────────────────────────────────────────────────────────────

  init(data) {
    this.levelIndex       = (data && data.level      !== undefined) ? data.level      : 0;
    this.numPlayers       = (data && data.numPlayers !== undefined) ? data.numPlayers : 2;
    this.inheritedHP      = (data && data.playerHP)  ? data.playerHP  : null;
    this.inheritedDamage  = (data && data.totalDamage) ? data.totalDamage : 0;
    this.inheritedElapsed = (data && data.elapsed)   ? data.elapsed   : 0;

    this._paused           = false;
    this._gameEnded        = false;
    this._totalDamageDealt = 0;
    this._healthPickups    = [];
    this._bossGround       = null;
  }

  create() {
    // Apply level definition
    const def = LEVEL_DEFS[this.levelIndex];
    CONFIG.WORLD_WIDTH = def.worldWidth;

    // Hit pause state
    this.hitPauseActive = false;
    this.hitPauseRemaining = 0;

    // Combo state (shared between players)
    this.comboCount = 0;
    this.comboResetTimer = 0;

    // Camera lock — set per level
    this.cameraLockX = def.cameraLock;
    this.cameraUnlocked = false;

    // Follow target (invisible midpoint object)
    this._camTarget = { x: 640, y: CONFIG.HEIGHT / 2 };

    // Home run triggered
    this._homeRunActive = false;

    this._buildWorld();
    this._buildLevel();
    this._createPlayers();
    this._createPhysicsGroups();
    this._setupColliders();
    this._setupCamera();

    // Particle graphics layer
    this._particleGraphics = this.add.graphics().setDepth(30);
    this._trailGraphics = this.add.graphics().setDepth(14);
    this._particles = [];

    // Wave manager
    this.waveManager = new WaveManager(this, this.levelIndex);
    this.events.once('levelCleared', () => this._onLevelCleared());
    this.waveManager.start();

    // Launch UI overlay
    this.scene.launch('UIScene', { gameScene: this });

    // Event bindings for UIScene
    this.events.on('playerHPChanged', (player) => {
      this.scene.get('UIScene').onPlayerHPChanged(player);
    });
    this.events.on('playerDied', (player) => {
      this._checkGameOver();
    });

    // Controls hint (first level only)
    if (this.levelIndex === 0) this._showControlsHint();

    // Track run start time
    this._startTime = this.time.now;
  }

  // ── World building ─────────────────────────────────────────────────────────

  _buildWorld() {
    const W   = CONFIG.WORLD_WIDTH;
    const H   = CONFIG.HEIGHT;
    const lvl = this.levelIndex;

    // ── Sky ──────────────────────────────────────────────────────────────────
    const skyPalette = [
      [0x6AAED6, 0xA8D8F0],  // 0: afternoon
      [0x1E6EA8, 0x4AAAD4],  // 1: midday stadium
      [0xB05020, 0xE8803A],  // 2: dusk
      [0x06061A, 0x101030],  // 3: night
    ];
    const [skyTop, skyBot] = skyPalette[lvl];
    this.add.rectangle(W / 2, H * 0.3,  W, H * 0.6, skyTop).setScrollFactor(0.04).setDepth(0);
    this.add.rectangle(W / 2, H * 0.75, W, H * 0.5, skyBot).setScrollFactor(0.04).setDepth(0);

    // ── Stars (dusk / night) ─────────────────────────────────────────────────
    const starCount = [0, 0, 18, 90][lvl];
    for (let i = 0; i < starCount; i++) {
      const r  = Math.random() < 0.2 ? 2 : 1;
      const sf = Phaser.Math.FloatBetween(0.02, 0.06);
      this.add.circle(
        Phaser.Math.Between(0, W),
        Phaser.Math.Between(0, H * 0.6),
        r, 0xFFFFFF, Phaser.Math.FloatBetween(0.3, 1)
      ).setScrollFactor(sf).setDepth(0);
    }

    // ── Clouds (day levels) ──────────────────────────────────────────────────
    if (lvl < 2) {
      for (let i = 0; i < 10; i++) {
        this._drawCloud(
          Phaser.Math.Between(80, W - 80),
          Phaser.Math.Between(40, 170)
        );
      }
    }

    // ── Per-level background ─────────────────────────────────────────────────
    if      (lvl === 0) this._buildBgSandlot(W);
    else if (lvl === 1) this._buildBgDiamond(W);
    else if (lvl === 2) this._buildBgOutfield(W);
    else if (lvl === 3) this._buildBgNight(W);
  }

  _buildBgSandlot(W) {
    // Bleachers + chain-link fence (classic sandlot look)
    for (let bx = 0; bx < W; bx += 200) {
      this.add.image(bx, CONFIG.GROUND_Y - 100, 'bleacher')
        .setOrigin(0, 1).setScrollFactor(0.3).setDepth(1);
    }
    for (let fx = 0; fx < W; fx += 32) {
      this.add.image(fx, CONFIG.GROUND_Y - 20, 'fence')
        .setOrigin(0, 1).setScrollFactor(0.65).setDepth(2);
    }
  }

  _buildBgDiamond(W) {
    // Stadium bleachers with colorful crowd
    for (let bx = 0; bx < W; bx += 200) {
      this.add.image(bx, CONFIG.GROUND_Y - 80, 'bleacher')
        .setOrigin(0, 1).setScrollFactor(0.3).setDepth(1);
    }
    const crowdColors = [0xFF4444, 0x4488FF, 0xFFFF44, 0xFF8844, 0xFFFFFF, 0x44FF88];
    const cg = this.add.graphics().setScrollFactor(0.3).setDepth(1.5);
    for (let i = 0; i < 100; i++) {
      cg.fillStyle(Phaser.Utils.Array.GetRandom(crowdColors), 0.85);
      cg.fillCircle(Phaser.Math.Between(0, W), Phaser.Math.Between(CONFIG.GROUND_Y - 185, CONFIG.GROUND_Y - 92), 4);
    }
    // Scoreboard
    this._drawScoreboard(W * 0.55, CONFIG.GROUND_Y - 170, 0.3);
    // Stadium fence
    for (let fx = 0; fx < W; fx += 32) {
      this.add.image(fx, CONFIG.GROUND_Y - 20, 'fence')
        .setOrigin(0, 1).setScrollFactor(0.65).setDepth(2).setTint(0x999999);
    }
  }

  _buildBgOutfield(W) {
    // Bleachers tinted dusk
    for (let bx = 0; bx < W; bx += 200) {
      this.add.image(bx, CONFIG.GROUND_Y - 50, 'bleacher')
        .setOrigin(0, 1).setScrollFactor(0.25).setDepth(1).setTint(0xDD8844);
    }
    // Outfield wall — green panels with yellow home-run stripe
    const wallG = this.add.graphics().setScrollFactor(0.65).setDepth(2);
    for (let wx = 0; wx < W; wx += 72) {
      wallG.fillStyle(0x1A5E20, 1);
      wallG.fillRect(wx, CONFIG.GROUND_Y - 132, 70, 122);
      wallG.lineStyle(1, 0x2E7D32, 0.7);
      wallG.strokeRect(wx, CONFIG.GROUND_Y - 132, 70, 122);
      wallG.fillStyle(0xFFD700, 1);
      wallG.fillRect(wx, CONFIG.GROUND_Y - 132, 70, 7);
    }
    // Warning track (ochre strip below wall)
    const trackG = this.add.graphics().setScrollFactor(0.85).setDepth(2.5);
    trackG.fillStyle(0x9B6A3C, 0.75);
    trackG.fillRect(0, CONFIG.GROUND_Y - 32, W, 32);
  }

  _buildBgNight(W) {
    // Dark crowd silhouettes
    const silG = this.add.graphics().setScrollFactor(0.2).setDepth(1);
    silG.fillStyle(0x0D0D22, 1);
    for (let sx = 0; sx < W; sx += 14) {
      const sh = Phaser.Math.Between(28, 68);
      silG.fillRect(sx, CONFIG.GROUND_Y - 190 - sh, 11, sh + 8);
      silG.fillCircle(sx + 5, CONFIG.GROUND_Y - 192 - sh, 7);
    }
    // Stadium light poles
    const lightG = this.add.graphics().setScrollFactor(0.35).setDepth(2);
    for (let lx = 160; lx < W; lx += 380) {
      lightG.fillStyle(0x888888, 0.8);
      lightG.fillRect(lx - 5, CONFIG.GROUND_Y - 290, 10, 290);
      lightG.fillRect(lx - 55, CONFIG.GROUND_Y - 295, 110, 8);
      // Light banks
      lightG.fillStyle(0xFFFFCC, 1);
      lightG.fillRect(lx - 53, CONFIG.GROUND_Y - 308, 44, 12);
      lightG.fillRect(lx +  9, CONFIG.GROUND_Y - 308, 44, 12);
      // Glow
      lightG.fillStyle(0xFFFFAA, 0.08);
      lightG.fillCircle(lx - 31, CONFIG.GROUND_Y - 302, 34);
      lightG.fillCircle(lx + 31, CONFIG.GROUND_Y - 302, 34);
    }
  }

  _drawScoreboard(cx, cy, sf) {
    const sbW = 300, sbH = 90;
    const g = this.add.graphics().setScrollFactor(sf).setDepth(1.8);
    g.fillStyle(0x080808, 1);
    g.fillRect(cx - sbW / 2, cy - sbH, sbW, sbH);
    g.lineStyle(3, 0xFFD700, 1);
    g.strokeRect(cx - sbW / 2, cy - sbH, sbW, sbH);
    // Header
    g.fillStyle(0xFFD700, 1);
    g.fillRect(cx - sbW / 2, cy - sbH, sbW, 16);
    // Grid
    g.lineStyle(1, 0x2A2A2A, 1);
    for (let c = 1; c < 6; c++) {
      const gx = cx - sbW / 2 + c * (sbW / 6);
      g.beginPath(); g.moveTo(gx, cy - sbH + 16); g.lineTo(gx, cy); g.strokePath();
    }
    g.beginPath();
    g.moveTo(cx - sbW / 2, cy - sbH + 38);
    g.lineTo(cx + sbW / 2, cy - sbH + 38);
    g.strokePath();
    // Dots simulating LED score digits
    g.fillStyle(0xFF4400, 0.8);
    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < 5; c++) {
        g.fillCircle(cx - sbW / 2 + 22 + c * (sbW / 6), cy - sbH + 50 + r * 18, 4);
      }
    }
  }

  _drawCloud(cx, cy) {
    const g = this.add.graphics().setScrollFactor(0.15).setDepth(1);
    g.fillStyle(0xFFFFFF, 0.75);
    g.fillEllipse(cx, cy, 80, 30);
    g.fillEllipse(cx - 25, cy + 5, 50, 25);
    g.fillEllipse(cx + 25, cy + 5, 50, 25);
    g.fillEllipse(cx, cy - 10, 50, 30);
  }

  _buildLevel() {
    const W       = CONFIG.WORLD_WIDTH;
    // Match the physics world to the level width so ground tiles at any x work
    this.physics.world.setBounds(0, 0, W, CONFIG.HEIGHT + 500);
    const def     = LEVEL_DEFS[this.levelIndex];
    const tileKey = def.groundKey;
    const tileW   = 64, groundH = 32;

    // Ground tiles (static physics)
    this.ground = this.physics.add.staticGroup();
    for (let tx = 0; tx < W; tx += tileW) {
      const tile = this.ground.create(tx + tileW / 2, CONFIG.GROUND_Y + groundH / 2, tileKey);
      tile.setDepth(4);
      tile.refreshBody();
    }

    // Ground fill color below tiles per level
    const fillColors = [0x5A3D0A, 0x7A2E08, 0x1B5E20, 0x7A2E08];
    this.add.rectangle(W / 2, CONFIG.GROUND_Y + 60, W, 120, fillColors[this.levelIndex]).setDepth(3);

    // Level-specific ground decorations
    if      (this.levelIndex === 0) this._decorateSandlot();
    else if (this.levelIndex === 1) this._decorateDiamond();
    else if (this.levelIndex === 2) this._decorateOutfield();
    else if (this.levelIndex === 3) this._decorateMound();

    // Boss platform (level 3 only)
    if (this.levelIndex === 3) {
      this._bossGround = this.physics.add.staticGroup();
      const bossPlat = this._bossGround.create(W / 2, CONFIG.GROUND_Y - 8, tileKey);
      bossPlat.setScale(Math.ceil(W / tileW), 1).refreshBody();
      bossPlat.setDepth(4);
    }
  }

  _decorateSandlot() {
    const g = this.add.graphics().setDepth(3.5);
    g.lineStyle(2, 0xFFFFFF, 0.2);
    g.strokeRect(200, CONFIG.GROUND_Y - 150, 180, 150);
    g.beginPath(); g.moveTo(380, CONFIG.GROUND_Y); g.lineTo(560, CONFIG.GROUND_Y - 70); g.strokePath();
    g.beginPath(); g.moveTo(200, CONFIG.GROUND_Y); g.lineTo(40,  CONFIG.GROUND_Y - 60); g.strokePath();
  }

  _decorateDiamond() {
    const g  = this.add.graphics().setDepth(3.5);
    const hp = { x: 220, y: CONFIG.GROUND_Y - 5 };

    // Infield clay circle
    g.fillStyle(0xCC6633, 0.2);
    g.fillCircle(820, CONFIG.GROUND_Y, 320);

    // Foul lines
    g.lineStyle(3, 0xFFFFFF, 0.55);
    g.beginPath(); g.moveTo(hp.x, hp.y); g.lineTo(hp.x + 700, hp.y - 90); g.strokePath();
    g.beginPath(); g.moveTo(hp.x, hp.y); g.lineTo(hp.x - 180, hp.y - 70); g.strokePath();

    // Bases
    [
      { x: 820,  y: CONFIG.GROUND_Y - 90 },  // 2nd
      { x: 1150, y: CONFIG.GROUND_Y - 8  },  // 1st
      { x: 490,  y: CONFIG.GROUND_Y - 8  },  // 3rd
    ].forEach(b => {
      g.fillStyle(0xFFFFFF, 0.85);
      g.fillRect(b.x - 10, b.y - 10, 20, 20);
    });

    // Home plate
    g.fillStyle(0xFFFFFF, 0.9);
    g.fillRect(hp.x - 13, hp.y - 12, 26, 22);

    // Pitcher's mound
    const midX = (hp.x + 1150) / 2;
    g.fillStyle(0xCC6633, 0.45);
    g.fillEllipse(midX, CONFIG.GROUND_Y - 5, 100, 24);
    g.fillStyle(0xFFFFFF, 0.85);
    g.fillRect(midX - 13, CONFIG.GROUND_Y - 13, 26, 8);
  }

  _decorateOutfield() {
    const W = CONFIG.WORLD_WIDTH;
    const g = this.add.graphics().setDepth(3.5);
    // Mowing stripes
    for (let sx = 0; sx < W; sx += 80) {
      g.fillStyle(0x2E7D32, 0.25);
      g.fillRect(sx, CONFIG.GROUND_Y - 32, 40, 32);
      g.fillStyle(0x3A9040, 0.25);
      g.fillRect(sx + 40, CONFIG.GROUND_Y - 32, 40, 32);
    }
    // Warning track line at ground surface
    g.lineStyle(4, 0x9B6A3C, 0.6);
    g.beginPath(); g.moveTo(0, CONFIG.GROUND_Y - 28); g.lineTo(W, CONFIG.GROUND_Y - 28); g.strokePath();
  }

  _decorateMound() {
    const W  = CONFIG.WORLD_WIDTH;
    const cx = W * 0.5;
    const g  = this.add.graphics().setDepth(3.5);

    // Spotlight cones from light poles
    g.fillStyle(0xFFFFAA, 0.04);
    for (let lx = 160; lx < W; lx += 380) {
      g.fillTriangle(lx, CONFIG.GROUND_Y - 270, lx - 170, CONFIG.GROUND_Y, lx + 170, CONFIG.GROUND_Y);
    }

    // Pitcher's mound
    g.fillStyle(0xAA5522, 0.55);
    g.fillEllipse(cx, CONFIG.GROUND_Y - 6, 130, 28);
    g.fillStyle(0xFFFFFF, 0.9);
    g.fillRect(cx - 14, CONFIG.GROUND_Y - 15, 28, 8);

    // Home plate + batter's boxes
    const homeX = 220;
    g.fillStyle(0xFFFFFF, 0.9);
    g.fillRect(homeX - 13, CONFIG.GROUND_Y - 14, 26, 22);
    g.lineStyle(2, 0xFFFFFF, 0.45);
    g.strokeRect(homeX - 44, CONFIG.GROUND_Y - 34, 34, 38);
    g.strokeRect(homeX + 10, CONFIG.GROUND_Y - 34, 34, 38);
  }

  _createPlayers() {
    this.player1 = new Player(this, 160, CONFIG.GROUND_Y - 60, 0);
    this.player2 = this.numPlayers >= 2 ? new Player(this, 240, CONFIG.GROUND_Y - 40, 1) : null;
    // Cap fall speed so players can't tunnel through 32px-thick ground tiles at low FPS
    this.player1.sprite.body.setMaxVelocityY(900);
    if (this.player2) this.player2.sprite.body.setMaxVelocityY(900);
    this._players = this.player2 ? [this.player1, this.player2] : [this.player1];

    // Restore HP carried over from previous level
    if (this.inheritedHP) {
      this.player1.hp = Math.max(1, this.inheritedHP[0] ?? this.player1.maxHP);
      if (this.player2 && this.inheritedHP[1] !== undefined) {
        this.player2.hp = Math.max(1, this.inheritedHP[1]);
      }
    }
  }

  _createPhysicsGroups() {
    // Ball pool
    this.balls = this.physics.add.group({
      classType: Ball,
      maxSize: 20,
      runChildUpdate: false,
    });

    // Pre-populate pool
    for (let i = 0; i < 10; i++) {
      const b = new Ball(this, -200, -200);
      b.setActive(false).setVisible(false);
      this.balls.add(b, true);
    }

    // Enemies group
    this.enemies = this.physics.add.group();
  }

  _setupColliders() {
    // Players on ground
    this.physics.add.collider(this.player1.sprite, this.ground);
    if (this._bossGround) this.physics.add.collider(this.player1.sprite, this._bossGround);
    if (this.player2) {
      this.physics.add.collider(this.player2.sprite, this.ground);
      if (this._bossGround) this.physics.add.collider(this.player2.sprite, this._bossGround);
    }

    // Enemies on ground
    this.physics.add.collider(this.enemies, this.ground);
    if (this._bossGround) this.physics.add.collider(this.enemies, this._bossGround);

    // Balls vs enemies
    this.physics.add.overlap(
      this.balls, this.enemies,
      this._onBallHitEnemy, null, this
    );

    // Balls vs players (enemy balls hit players)
    this.physics.add.overlap(
      this.balls, this.player1.sprite,
      (ball, playerSprite) => this._onBallHitPlayer(ball, playerSprite),
      null, this
    );
    if (this.player2) {
      this.physics.add.overlap(
        this.balls, this.player2.sprite,
        (ball, playerSprite) => this._onBallHitPlayer(ball, playerSprite),
        null, this
      );
    }
  }

  _setupCamera() {
    const bgColors = [0x87CEEB, 0x2678B0, 0xB05020, 0x06061A];
    this.cameras.main.setBounds(0, 0, CONFIG.WORLD_WIDTH, CONFIG.HEIGHT);
    this.cameras.main.setBackgroundColor(bgColors[this.levelIndex] || 0x87CEEB);
    this.cameras.main.startFollow(this.player1.sprite, false, 0.08, 0.08);
    this._useCustomFollow = true;
  }

  // ── Update ────────────────────────────────────────────────────────────────

  update(time, delta) {
    // Pause
    if (this._paused) return;

    // Hit pause — freeze game logic
    if (this.hitPauseActive) {
      this.hitPauseRemaining -= delta;
      if (this.hitPauseRemaining <= 0) {
        this.hitPauseActive = false;
      }
      return;
    }

    // Update combo reset timer
    if (this.comboCount > 0) {
      this.comboResetTimer -= delta;
      if (this.comboResetTimer <= 0) {
        this.resetCombo();
      }
    }

    // Update players
    for (const p of this._players) {
      if (!p.isDead) p.update(time, delta);
    }

    // Update enemies
    this.enemies.children.each(enemy => {
      if (enemy.active) {
        enemy.update(time, delta, this._players);
      }
    });

    // Update balls
    this.balls.children.each(ball => {
      if (ball.active) ball.update(time, delta);
    });

    // Update particles
    this._updateParticles(delta);

    // Camera: follow midpoint of living players
    this._updateCamera(delta);

    // Health pickups
    this._updateHealthPickups();

    // Wave manager
    this.waveManager.update(time, delta);

    // Draw ball trails
    this._trailGraphics.clear();
    this.balls.children.each(ball => {
      if (ball.active) ball.drawTrail(this._trailGraphics);
    });
  }

  // ── Camera ────────────────────────────────────────────────────────────────

  _updateCamera(delta) {
    const livingPlayers = this._players.filter(p => !p.isDead);
    if (livingPlayers.length === 0) return;

    // Midpoint of all living players
    let mx = 0, my = 0;
    for (const p of livingPlayers) {
      mx += p.sprite.x;
      my += p.sprite.y;
    }
    mx /= livingPlayers.length;
    my /= livingPlayers.length;

    // Clamp so neither player goes off screen
    if (this.player2 && livingPlayers.length === 2) {
      const dx = Math.abs(this.player1.sprite.x - this.player2.sprite.x);
      // If players drift far apart, zoom out slightly
      const targetZoom = dx > 500 ? 0.75 : (dx > 300 ? 0.85 : 1.0);
      const curZoom = this.cameras.main.zoom;
      this.cameras.main.setZoom(Phaser.Math.Linear(curZoom, targetZoom, 0.03));
    }

    // Camera lock: don't scroll past lockX until zone is cleared
    const clampedX = Math.min(mx, this.cameraLockX);
    this._camTarget.x = clampedX;
    this._camTarget.y = my;

    this.cameras.main.stopFollow();
    this.cameras.main.pan(
      this._camTarget.x,
      Phaser.Math.Clamp(this._camTarget.y, CONFIG.HEIGHT * 0.4, CONFIG.HEIGHT * 0.6),
      0,  // Instant pan (lerp handled above)
      'Linear'
    );

    // Soft lerp via scrollX
    const targetScrollX = Phaser.Math.Clamp(
      this._camTarget.x - this.cameras.main.width / 2,
      0,
      CONFIG.WORLD_WIDTH - this.cameras.main.width
    );
    this.cameras.main.scrollX = Phaser.Math.Linear(
      this.cameras.main.scrollX, targetScrollX, 0.06
    );
    this.cameras.main.scrollY = Phaser.Math.Linear(
      this.cameras.main.scrollY,
      Phaser.Math.Clamp(this._camTarget.y - CONFIG.HEIGHT / 2, 0, 0),
      0.05
    );
  }

  unlockCamera(newLockX) {
    this.cameraLockX = newLockX;
  }

  // ── Pause ─────────────────────────────────────────────────────────────────

  // ── Level transition ──────────────────────────────────────────────────────

  _onLevelCleared() {
    if (this._gameEnded) return;

    // Spawn health pickup reward
    const def  = LEVEL_DEFS[this.levelIndex];
    const midX = def.spawnX[Math.floor(def.spawnX.length / 2)];
    this.spawnHealthPickup(midX, CONFIG.GROUND_Y - 30);

    // Unlock camera so player can reach pickup
    this.unlockCamera(CONFIG.WORLD_WIDTH);
    this.showZoneTitle('LEVEL CLEAR!');

    this.time.delayedCall(1000, () => {
      if (this._gameEnded) return;
      this._gameEnded = true;
      this.cameras.main.fade(600, 0, 0, 0);
      this.time.delayedCall(600, () => {
        const playerHP = [this.player1.hp];
        if (this.player2) playerHP.push(this.player2.hp);
        if (this.scene.isActive('UIScene')) this.scene.stop('UIScene');
        this.scene.start('LevelTransitionScene', {
          levelIndex:  this.levelIndex,
          numPlayers:  this.numPlayers,
          playerHP,
          totalDamage: this._totalDamageDealt + this.inheritedDamage,
          elapsed:     (this.time.now - this._startTime) + this.inheritedElapsed,
        });
      });
    });
  }

  _togglePause() {
    if (this._gameEnded) return;
    this._paused = !this._paused;
    if (this._paused) {
      this.physics.pause();
      this.tweens.pauseAll();
    } else {
      this.physics.resume();
      this.tweens.resumeAll();
    }
    this.events.emit('pauseToggled', this._paused);
  }

  // ── Health pickups ────────────────────────────────────────────────────────

  spawnHealthPickup(x, y) {
    const g = this.add.graphics().setDepth(12);
    const s = 14;
    g.fillStyle(0xFF3333, 1);
    g.fillRect(-s / 2, -4, s, 8);
    g.fillRect(-4, -s / 2, 8, s);
    g.fillStyle(0xFF8888, 0.25);
    g.fillCircle(0, 0, s + 2);
    g.setPosition(x, y - 15);

    this.tweens.add({
      targets: g,
      y: y - 25,
      duration: 700,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });

    this._healthPickups.push({ g, x, y: y - 15, alive: true });
  }

  _updateHealthPickups() {
    if (!this._healthPickups.length) return;
    for (let i = this._healthPickups.length - 1; i >= 0; i--) {
      const pickup = this._healthPickups[i];
      if (!pickup.alive) { this._healthPickups.splice(i, 1); continue; }
      for (const p of this._players) {
        if (p.isDead) continue;
        if (Math.abs(p.sprite.x - pickup.x) < 32 && Math.abs(p.sprite.y - pickup.y) < 44) {
          this._collectHealth(pickup);
          break;
        }
      }
    }
  }

  _collectHealth(pickup) {
    pickup.alive = false;
    const px = pickup.x, py = pickup.y;
    pickup.g.destroy();
    for (const p of this._players) {
      if (!p.isDead) {
        p.hp = Math.min(p.maxHP, p.hp + 30);
        this.events.emit('playerHPChanged', p);
      }
    }
    this.showHitText(px, py - 20, '+30 HP', '#44FF88', 18);
    SoundEngine.milestone(0);
  }

  // ── Ball spawning ─────────────────────────────────────────────────────────

  spawnBall(owner, x, y, vx, vy) {
    let ball = this.balls.getFirstDead(false);
    if (!ball) {
      ball = new Ball(this, x, y);
      this.balls.add(ball, true);
    }
    ball.setPosition(x, y);
    ball.launch(owner, vx, vy, CONFIG.BAT_HIT_DAMAGE);
    ball.setActive(true).setVisible(true);
    return ball;
  }

  spawnBossball(x, y, vx, vy, boss) {
    let ball = this.balls.getFirstDead(false);
    if (!ball) {
      ball = new Ball(this, x, y);
      this.balls.add(ball, true);
    }
    ball.setPosition(x, y);
    ball.launch(boss, vx, vy, CONFIG.BOSS_DAMAGE * 0.8);
    ball.setTint(0xFF4400);
    ball.setActive(true).setVisible(true);
    return ball;
  }

  // ── Collision callbacks ────────────────────────────────────────────────────

  _onBallHitEnemy(ball, enemy) {
    if (!ball.active || !enemy.active) return;
    if (enemy.state === EnemyState.DEAD) return;
    if (ball.hitEnemies.has(enemy)) return;

    // Only player-owned balls damage enemies
    // Boss balls are owned by boss — skip
    if (ball.owner instanceof BaseEnemy || ball.owner instanceof BossEnemy) return;

    ball.hitEnemies.add(enemy);

    const knockDir = ball.body.velocity.x > 0 ? 1 : -1;
    enemy.takeDamage(ball.damage, knockDir * CONFIG.KNOCKBACK_HEAVY, -200);

    if (enemy instanceof BossEnemy) SoundEngine.bossHit();
    else if (ball.isCoop || ball.isPerfectHit) SoundEngine.perfectHit();
    else SoundEngine.heavyHit();

    const comboBonus = ball.isCoop ? 5 : (ball.isPerfectHit ? 3 : 2);
    this.addCombo(comboBonus);

    this.triggerHitPause(ball.isCoop ? CONFIG.HIT_PAUSE_PERFECT : CONFIG.HIT_PAUSE_NORMAL);
    this.spawnHitParticles(ball.x, ball.y, true);
    this.cameras.main.shake(ball.isCoop ? 140 : 70, ball.isCoop ? 0.012 : 0.006);

    const dmgColor = ball.isCoop ? '#FF8800' : (ball.isPerfectHit ? '#FFD700' : '#88CCFF');
    this.showDamageNumber(ball.x, ball.y - 20, ball.damage, dmgColor);
    this._totalDamageDealt += ball.damage;

    if (ball.isPerfectHit) {
      this.showHitText(ball.x, ball.y - 30, 'SMASH!', '#FFD700');
    }

    // Ball dies on enemy hit (unless it has been reflected multiple times)
    if (ball.reflectCount < 2) {
      ball.die();
    }
  }

  _onBallHitPlayer(ball, playerSprite) {
    if (!ball.active) return;
    const player = playerSprite.playerRef;
    if (!player || player.isDead) return;

    // Don't hit the player who owns it or during reflect window
    if (ball.owner === player) return;
    if (ball.thrower === player && ball.reflectCount === 0) return; // Own un-reflected throw

    // Only boss-thrown or enemy balls damage players
    const ownerIsEnemy = (ball.owner instanceof BaseEnemy || ball.owner instanceof BossEnemy);
    if (!ownerIsEnemy) return;

    player.takeDamage(ball.damage, ball.body.velocity.x > 0 ? 200 : -200);
    ball.die();
  }

  // ── Helper queries ─────────────────────────────────────────────────────────

  getNearestEnemy(px, py) {
    let nearest = null;
    let nearestDist = Infinity;
    this.enemies.children.each(enemy => {
      if (!enemy.active || enemy.state === EnemyState.DEAD) return;
      const d = Phaser.Math.Distance.Between(px, py, enemy.x, enemy.y);
      if (d < nearestDist) {
        nearestDist = d;
        nearest = enemy;
      }
    });
    return nearest;
  }

  // ── Combo system ──────────────────────────────────────────────────────────

  addCombo(amount) {
    const wasAt = this.comboCount;
    this.comboCount += amount;
    this.comboResetTimer = CONFIG.COMBO_RESET_TIME;

    // Home run effect
    if (wasAt < CONFIG.HOME_RUN && this.comboCount >= CONFIG.HOME_RUN && !this._homeRunActive) {
      this._triggerHomeRun();
    }

    this.events.emit('comboChanged', this.comboCount);
  }

  resetCombo() {
    this.comboCount = 0;
    this.comboResetTimer = 0;
    this._homeRunActive = false;
    this.events.emit('comboChanged', 0);
  }

  _triggerHomeRun() {
    this._homeRunActive = true;
    this.cameras.main.shake(400, 0.02);

    // Damage all enemies
    this.enemies.children.each(enemy => {
      if (enemy.active && enemy.state !== EnemyState.DEAD) {
        enemy.takeDamage(30, 0, -300);
      }
    });

    this.showHitText(
      this.cameras.main.scrollX + CONFIG.WIDTH / 2,
      CONFIG.HEIGHT / 2 - 50,
      '⚾ HOME RUN! ⚾',
      '#FF8800',
      32
    );
  }

  // ── Hit pause ─────────────────────────────────────────────────────────────

  triggerHitPause(duration) {
    if (this.hitPauseActive && this.hitPauseRemaining > duration) return;
    this.hitPauseActive = true;
    this.hitPauseRemaining = duration;
  }

  // ── Particles ─────────────────────────────────────────────────────────────

  spawnHitParticles(x, y, isHeavy) {
    const count = isHeavy ? 12 : 6;
    const colors = isHeavy ? [0xFFFF44, 0xFF8800, 0xFFFFFF] : [0xFFFFFF, 0xFFFF88];
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2;
      const speed = isHeavy ? Phaser.Math.Between(80, 200) : Phaser.Math.Between(40, 120);
      this._particles.push({
        x, y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - (isHeavy ? 60 : 20),
        life: 1,
        maxLife: isHeavy ? 0.5 : 0.3,
        color: Phaser.Utils.Array.GetRandom(colors),
        size: isHeavy ? Phaser.Math.Between(3, 7) : Phaser.Math.Between(2, 4),
      });
    }

    // Dust cloud on ground hits
    if (isHeavy) {
      for (let i = 0; i < 6; i++) {
        this._particles.push({
          x: x + Phaser.Math.Between(-20, 20),
          y: CONFIG.GROUND_Y - 5,
          vx: Phaser.Math.Between(-40, 40),
          vy: Phaser.Math.Between(-60, -20),
          life: 1,
          maxLife: 0.6,
          color: 0xBBA060,
          size: Phaser.Math.Between(4, 10),
        });
      }
    }

    // Cap particle count — remove oldest first
    if (this._particles.length > CONFIG.MAX_PARTICLES) {
      this._particles.splice(0, this._particles.length - CONFIG.MAX_PARTICLES);
    }
  }

  spawnDeathParticles(x, y, color) {
    for (let i = 0; i < 16; i++) {
      const angle = (i / 16) * Math.PI * 2;
      const speed = Phaser.Math.Between(60, 180);
      this._particles.push({
        x, y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 40,
        life: 1,
        maxLife: 0.8,
        color,
        size: Phaser.Math.Between(4, 9),
      });
    }
  }

  _updateParticles(delta) {
    this._particleGraphics.clear();
    const dt = delta / 1000;

    for (let i = this._particles.length - 1; i >= 0; i--) {
      const p = this._particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 200 * dt;  // Gravity
      p.life -= dt / p.maxLife;

      if (p.life <= 0) {
        this._particles.splice(i, 1);
        continue;
      }

      this._particleGraphics.fillStyle(p.color, p.life * 0.9);
      this._particleGraphics.fillCircle(p.x, p.y, p.size * p.life);
    }
  }

  // ── UI helpers ────────────────────────────────────────────────────────────

  showHitText(x, y, text, color = '#FFFFFF', size = 20) {
    const t = this.add.text(x, y, text, {
      fontSize: `${size}px`,
      fill: color,
      fontFamily: 'Arial Black',
      stroke: '#000000',
      strokeThickness: 4,
    }).setOrigin(0.5).setDepth(50);

    this.tweens.add({
      targets: t,
      y: y - 60,
      alpha: 0,
      scaleX: 1.3,
      scaleY: 1.3,
      duration: 900,
      ease: 'Power2',
      onComplete: () => t.destroy(),
    });
  }

  showDamageNumber(x, y, amount, color = '#FFFFFF') {
    const t = this.add.text(x + Phaser.Math.Between(-10, 10), y, `+${Math.ceil(amount)}`, {
      fontSize: '15px',
      fill: color,
      fontFamily: 'Arial Black',
      stroke: '#000000',
      strokeThickness: 3,
    }).setOrigin(0.5).setDepth(50);

    this.tweens.add({
      targets: t,
      y: y - 38,
      alpha: 0,
      duration: 650,
      ease: 'Power1',
      onComplete: () => t.destroy(),
    });
  }

  showZoneTitle(name) {
    const t = this.add.text(CONFIG.WIDTH / 2, CONFIG.HEIGHT / 2 - 80, name, {
      fontSize: '28px',
      fill: '#FFFFFF',
      fontFamily: 'Arial Black',
      stroke: '#000000',
      strokeThickness: 5,
    }).setOrigin(0.5).setDepth(60).setScrollFactor(0);

    this.tweens.add({
      targets: t,
      alpha: 0,
      y: t.y - 50,
      duration: 2000,
      delay: 1200,
      ease: 'Power2',
      onComplete: () => t.destroy(),
    });
  }

  showBossIntro() {
    this.cameras.main.shake(400, 0.02);

    const t1 = this.add.text(CONFIG.WIDTH / 2, CONFIG.HEIGHT / 2 - 60, 'RIVAL CAPTAIN', {
      fontSize: '36px', fill: '#FF2200', fontFamily: 'Arial Black',
      stroke: '#000000', strokeThickness: 6,
    }).setOrigin(0.5).setDepth(60).setScrollFactor(0);

    const t2 = this.add.text(CONFIG.WIDTH / 2, CONFIG.HEIGHT / 2, 'THE BOSS', {
      fontSize: '20px', fill: '#FF8800', fontFamily: 'Arial Black',
      stroke: '#000000', strokeThickness: 4,
    }).setOrigin(0.5).setDepth(60).setScrollFactor(0);

    [t1, t2].forEach((t, i) => {
      this.tweens.add({
        targets: t,
        alpha: 0,
        duration: 1000,
        delay: 2000 + i * 200,
        onComplete: () => t.destroy(),
      });
    });
  }

  _showControlsHint() {
    const hints = this.numPlayers >= 2
      ? [
          'P1: WASD=Move  Q=Dash  J=Light  K=Heavy  L=Throw',
          'P2: Arrows=Move  /=Dash  U=Light  I=Heavy  O=Throw',
          'Reflect enemy balls with your swing!',
        ]
      : [
          'WASD=Move  Q=Dash  J=Light  K=Heavy  L=Throw',
          'Reflect enemy balls with your swing!',
        ];
    hints.forEach((hint, i) => {
      const t = this.add.text(CONFIG.WIDTH / 2, 82 + i * 20, hint, {
        fontSize: '12px', fill: '#FFFFCC', fontFamily: 'monospace',
        stroke: '#000', strokeThickness: 2,
      }).setOrigin(0.5).setScrollFactor(0).setDepth(200);

      this.time.delayedCall(5000, () => {
        this.tweens.add({
          targets: t, alpha: 0, duration: 1000,
          onComplete: () => t.destroy(),
        });
      });
    });
  }

  // ── Win / lose ────────────────────────────────────────────────────────────

  _getElapsedTime() {
    const totalMs = (this.time.now - this._startTime) + this.inheritedElapsed;
    const elapsed = Math.floor(totalMs / 1000);
    const mins    = Math.floor(elapsed / 60);
    const secs    = elapsed % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  }

  onBossDefeated() {
    this.waveManager.gameWon = true;
    this._gameEnded = true;

    this.time.delayedCall(800, () => {
      this.cameras.main.shake(300, 0.015);
    });

    this.time.delayedCall(1500, () => {
      this.add.text(CONFIG.WIDTH / 2, CONFIG.HEIGHT / 2 - 70, 'YOU WIN!', {
        fontSize: '56px', fill: '#FFD700', fontFamily: 'Arial Black',
        stroke: '#000000', strokeThickness: 8,
      }).setOrigin(0.5).setDepth(100).setScrollFactor(0);

      this.add.text(CONFIG.WIDTH / 2, CONFIG.HEIGHT / 2, 'The Sandlot is yours.', {
        fontSize: '22px', fill: '#FFFFFF', fontFamily: 'Arial',
        stroke: '#000000', strokeThickness: 3,
      }).setOrigin(0.5).setDepth(100).setScrollFactor(0);

      this.add.text(CONFIG.WIDTH / 2, CONFIG.HEIGHT / 2 + 40, `Total Damage: ${Math.ceil(this._totalDamageDealt + this.inheritedDamage)}   Combo: ${this.comboCount}   Time: ${this._getElapsedTime()}`, {
        fontSize: '16px', fill: '#88FFFF', fontFamily: 'Arial',
      }).setOrigin(0.5).setDepth(100).setScrollFactor(0);

      this.time.delayedCall(4500, () => {
        if (this.scene.isActive('UIScene')) this.scene.stop('UIScene');
        this.scene.start('TitleScene');
      });
    });
  }

  _checkGameOver() {
    const allDead = this._players.every(p => p.isDead);
    if (!allDead) return;
    this._gameEnded = true;

    this.time.delayedCall(1200, () => {
      this.add.text(CONFIG.WIDTH / 2, CONFIG.HEIGHT / 2 - 50, 'GAME OVER', {
        fontSize: '56px', fill: '#FF2200', fontFamily: 'Arial Black',
        stroke: '#000000', strokeThickness: 8,
      }).setOrigin(0.5).setDepth(100).setScrollFactor(0);

      this.add.text(CONFIG.WIDTH / 2, CONFIG.HEIGHT / 2 + 10, `Damage: ${Math.ceil(this._totalDamageDealt + this.inheritedDamage)}   Time: ${this._getElapsedTime()}`, {
        fontSize: '16px', fill: '#FFAAAA', fontFamily: 'Arial',
      }).setOrigin(0.5).setDepth(100).setScrollFactor(0);

      this.time.delayedCall(3500, () => {
        if (this.scene.isActive('UIScene')) this.scene.stop('UIScene');
        this.scene.start('TitleScene');
      });
    });
  }
}
