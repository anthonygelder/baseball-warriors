class GameScene extends Phaser.Scene {
  constructor() {
    super({ key: 'GameScene' });
  }

  // ── Init ──────────────────────────────────────────────────────────────────

  init(data) {
    this.numPlayers = (data && data.numPlayers) ? data.numPlayers : 2;
    this._paused = false;
    this._gameEnded = false;
    this._totalDamageDealt = 0;
    this._healthPickups = [];
  }

  create() {
    // Hit pause state
    this.hitPauseActive = false;
    this.hitPauseRemaining = 0;

    // Combo state (shared between players)
    this.comboCount = 0;
    this.comboResetTimer = 0;

    // Camera lock
    this.cameraLockX = 900;  // First zone lock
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
    this.waveManager = new WaveManager(this);
    this.waveManager.startZone(0);

    // Launch UI overlay
    this.scene.launch('UIScene', { gameScene: this });

    // Event bindings for UIScene
    this.events.on('playerHPChanged', (player) => {
      this.scene.get('UIScene').onPlayerHPChanged(player);
    });
    this.events.on('playerDied', (player) => {
      this._checkGameOver();
    });

    // Controls hint
    this._showControlsHint();

    // Track run start time
    this._startTime = this.time.now;
  }

  // ── World building ─────────────────────────────────────────────────────────

  _buildWorld() {
    const W = CONFIG.WORLD_WIDTH;
    const H = CONFIG.HEIGHT;

    // Sky gradient (layered rectangles)
    this.add.rectangle(W / 2, H / 2, W, H, 0x87CEEB).setScrollFactor(0.05).setDepth(0);
    // Distant clouds (parallax)
    for (let i = 0; i < 12; i++) {
      const cx = Phaser.Math.Between(100, W - 100);
      const cy = Phaser.Math.Between(60, 180);
      this._drawCloud(cx, cy);
    }

    // Bleachers (background)
    for (let bx = 0; bx < W; bx += 200) {
      const bl = this.add.image(bx, CONFIG.GROUND_Y - 100, 'bleacher')
        .setOrigin(0, 1).setScrollFactor(0.3).setDepth(1);
    }

    // Fences (mid-ground)
    for (let fx = 0; fx < W; fx += 32) {
      this.add.image(fx, CONFIG.GROUND_Y - 20, 'fence')
        .setOrigin(0, 1).setScrollFactor(0.65).setDepth(2);
    }

    // Zone divider banners
    const zoneNames = ['ZONE 1', 'ZONE 2', 'ZONE 3', 'BOSS LAIR'];
    const zoneX = [0, 1200, 2800, 4200];
    zoneX.forEach((x, i) => {
      if (i === 0) return;
      this.add.text(x + 10, CONFIG.GROUND_Y - 160, zoneNames[i], {
        fontSize: '14px', fill: '#FFFF88', fontFamily: 'Arial',
        stroke: '#000', strokeThickness: 2, alpha: 0.6,
      }).setDepth(3);
    });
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
    // Ground (static physics)
    this.ground = this.physics.add.staticGroup();
    const groundH = 32;
    const tileW = 64;

    for (let tx = 0; tx < CONFIG.WORLD_WIDTH; tx += tileW) {
      const tile = this.ground.create(tx + tileW / 2, CONFIG.GROUND_Y + groundH / 2, 'ground');
      tile.setDepth(4);
      tile.refreshBody();
    }

    // Visual ground fill below tiles
    const groundFill = this.add.rectangle(
      CONFIG.WORLD_WIDTH / 2,
      CONFIG.GROUND_Y + 60,
      CONFIG.WORLD_WIDTH,
      120,
      0x5A3D0A
    ).setDepth(3);

    // Baseball diamond markings (decorative)
    const diamondG = this.add.graphics().setDepth(3);
    diamondG.lineStyle(2, 0xFFFFFF, 0.25);
    // Home plate area ~x=400
    diamondG.strokeRect(300, CONFIG.GROUND_Y - 160, 200, 160);
    // Lines
    diamondG.beginPath();
    diamondG.moveTo(500, CONFIG.GROUND_Y);
    diamondG.lineTo(700, CONFIG.GROUND_Y - 80);
    diamondG.strokePath();
    diamondG.beginPath();
    diamondG.moveTo(300, CONFIG.GROUND_Y);
    diamondG.lineTo(100, CONFIG.GROUND_Y - 80);
    diamondG.strokePath();

    // "Boss arena" platform raises slightly
    const bossGround = this.physics.add.staticGroup();
    const bossPlat = bossGround.create(4600, CONFIG.GROUND_Y - 8, 'ground');
    bossPlat.setScale(20, 1).refreshBody();
    bossPlat.setDepth(4);
    this._bossGround = bossGround;
  }

  _createPlayers() {
    this.player1 = new Player(this, 180, CONFIG.GROUND_Y - 40, 0);
    this.player2 = this.numPlayers >= 2 ? new Player(this, 260, CONFIG.GROUND_Y - 40, 1) : null;
    this._players = this.player2 ? [this.player1, this.player2] : [this.player1];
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
    this.physics.add.collider(this.player1.sprite, this._bossGround);
    if (this.player2) {
      this.physics.add.collider(this.player2.sprite, this.ground);
      this.physics.add.collider(this.player2.sprite, this._bossGround);
    }

    // Enemies on ground
    this.physics.add.collider(this.enemies, this.ground);
    this.physics.add.collider(this.enemies, this._bossGround);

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
    this.cameras.main.setBounds(0, 0, CONFIG.WORLD_WIDTH, CONFIG.HEIGHT);
    this.cameras.main.setBackgroundColor(0x87CEEB);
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
    const x = this.cameras.main.scrollX + CONFIG.WIDTH / 2;
    const t = this.add.text(x, CONFIG.HEIGHT / 2 - 80, name, {
      fontSize: '28px',
      fill: '#FFFFFF',
      fontFamily: 'Arial Black',
      stroke: '#000000',
      strokeThickness: 5,
    }).setOrigin(0.5).setDepth(60);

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
    const x = this.cameras.main.scrollX + CONFIG.WIDTH / 2;

    const t1 = this.add.text(x, CONFIG.HEIGHT / 2 - 60, 'RIVAL CAPTAIN', {
      fontSize: '36px', fill: '#FF2200', fontFamily: 'Arial Black',
      stroke: '#000000', strokeThickness: 6,
    }).setOrigin(0.5).setDepth(60);

    const t2 = this.add.text(x, CONFIG.HEIGHT / 2, 'THE BOSS', {
      fontSize: '20px', fill: '#FF8800', fontFamily: 'Arial Black',
      stroke: '#000000', strokeThickness: 4,
    }).setOrigin(0.5).setDepth(60);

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
    const elapsed = Math.floor((this.time.now - this._startTime) / 1000);
    const mins = Math.floor(elapsed / 60);
    const secs = elapsed % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  }

  onBossDefeated() {
    this.waveManager.gameWon = true;
    this._gameEnded = true;

    this.time.delayedCall(800, () => {
      this.cameras.main.shake(300, 0.015);
    });

    this.time.delayedCall(1500, () => {
      const x = this.cameras.main.scrollX + CONFIG.WIDTH / 2;
      this.add.text(x, CONFIG.HEIGHT / 2 - 70, 'YOU WIN!', {
        fontSize: '56px', fill: '#FFD700', fontFamily: 'Arial Black',
        stroke: '#000000', strokeThickness: 8,
      }).setOrigin(0.5).setDepth(100);

      this.add.text(x, CONFIG.HEIGHT / 2, 'The Sandlot is yours.', {
        fontSize: '22px', fill: '#FFFFFF', fontFamily: 'Arial',
        stroke: '#000000', strokeThickness: 3,
      }).setOrigin(0.5).setDepth(100);

      this.add.text(x, CONFIG.HEIGHT / 2 + 40, `Damage: ${Math.ceil(this._totalDamageDealt)}   Combo: ${this.comboCount}   Time: ${this._getElapsedTime()}`, {
        fontSize: '16px', fill: '#88FFFF', fontFamily: 'Arial',
      }).setOrigin(0.5).setDepth(100);

      this.time.delayedCall(4000, () => {
        this.scene.start('TitleScene');
      });
    });
  }

  _checkGameOver() {
    const allDead = this._players.every(p => p.isDead);
    if (!allDead) return;
    this._gameEnded = true;

    this.time.delayedCall(1200, () => {
      const x = this.cameras.main.scrollX + CONFIG.WIDTH / 2;
      this.add.text(x, CONFIG.HEIGHT / 2 - 50, 'GAME OVER', {
        fontSize: '56px', fill: '#FF2200', fontFamily: 'Arial Black',
        stroke: '#000000', strokeThickness: 8,
      }).setOrigin(0.5).setDepth(100);

      this.add.text(x, CONFIG.HEIGHT / 2 + 10, `Damage: ${Math.ceil(this._totalDamageDealt)}   Time: ${this._getElapsedTime()}`, {
        fontSize: '16px', fill: '#FFAAAA', fontFamily: 'Arial',
      }).setOrigin(0.5).setDepth(100);

      this.time.delayedCall(3500, () => {
        this.scene.start('TitleScene');
      });
    });
  }
}
