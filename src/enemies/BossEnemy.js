class BossEnemy extends BaseEnemy {
  constructor(scene, x, y) {
    super(scene, x, y, 'boss');
    this.body.setSize(72, 80);
    this.body.setOffset(4, 8);
    this.setDepth(9);

    this.maxHP = CONFIG.BOSS_HP;
    this.hp = this.maxHP;
    this.speed = CONFIG.BOSS_SPEED;
    this.attackDamage = CONFIG.BOSS_DAMAGE;
    this.attackRange = 100;
    this.attackDelay = 1000;
    this.stunDuration = 300;  // Boss is harder to stun
    this.chaseRange = 800;

    this.phase = 1;
    this.throwCooldown = 0;
    this.throwInterval = 2800;
    this.rageModeActive = false;
    this._windingUp = false;

    // Phase announcement text
    this._phaseText = scene.add.text(x, y - 120, '', {
      fontSize: '22px', fill: '#FF2222', fontFamily: 'Arial Black',
      stroke: '#000000', strokeThickness: 4
    }).setOrigin(0.5).setDepth(50);
  }

  update(time, delta, players) {
    if (this.state === EnemyState.DEAD) return;

    super.update(time, delta, players);

    // Phase transitions
    const hpPct = this.hp / this.maxHP;
    if (this.phase === 1 && hpPct <= CONFIG.BOSS_PHASE2_THRESHOLD) {
      this._enterPhase2();
    } else if (this.phase === 2 && hpPct <= CONFIG.BOSS_PHASE3_THRESHOLD) {
      this._enterPhase3();
    }

    // Ball throwing (phase 2+)
    if (this.phase >= 2 && this.state !== EnemyState.STUNNED && this.state !== EnemyState.DEAD) {
      this.throwCooldown -= delta;

      // Wind-up telegraph 600ms before throw
      if (!this._windingUp && this.throwCooldown > 0 && this.throwCooldown <= 600) {
        this._startWindup();
      }

      if (this.throwCooldown <= 0) {
        this._throwBall();
        this.throwCooldown = this.throwInterval;
        this._windingUp = false;
        if (this.phase < 3) this.clearTint();
      }
    }

    // Phase text follows boss
    this._phaseText.setPosition(this.x, this.y - 120);
  }

  _enterPhase2() {
    this.phase = 2;
    this.throwCooldown = 1000;
    this.throwInterval = 2400;
    this._windingUp = false;
    this._announcePhase('PHASE 2: RAPID FIRE!');

    if (this.scene.cameras && this.scene.cameras.main) {
      this.scene.cameras.main.shake(300, 0.015);
    }
    this.setTint(0xFF6600);
    this.scene.time.delayedCall(200, () => this.clearTint());
  }

  _enterPhase3() {
    this.phase = 3;
    this.rageModeActive = true;
    this._windingUp = false;
    this.speed = CONFIG.BOSS_SPEED * 1.7;
    this.attackDamage = CONFIG.BOSS_DAMAGE * 1.4;
    this.attackDelay = 600;
    this.throwInterval = 1600;
    this._announcePhase('RAGE MODE!');

    if (this.scene.cameras && this.scene.cameras.main) {
      this.scene.cameras.main.shake(500, 0.025);
    }

    // Flicker red
    let flickers = 0;
    const flicker = () => {
      if (flickers++ > 10 || this.state === EnemyState.DEAD) return;
      this.setTint(0xFF0000);
      this.scene.time.delayedCall(80, () => {
        if (this.active) this.clearTint();
        this.scene.time.delayedCall(80, flicker);
      });
    };
    flicker();
  }

  _announcePhase(msg) {
    this._phaseText.setText(msg);
    this._phaseText.setAlpha(1);
    this.scene.tweens.add({
      targets: this._phaseText,
      alpha: 0,
      y: this._phaseText.y - 60,
      duration: 2000,
      ease: 'Power2',
      onComplete: () => {
        if (this._phaseText.active) {
          this._phaseText.setPosition(this.x, this.y - 120);
          this._phaseText.setText('');
          this._phaseText.setAlpha(1);
        }
      }
    });
  }

  _startWindup() {
    this._windingUp = true;
    if (this.phase < 3) this.setTint(0xFFDD00);
    if (this.scene.showHitText) {
      this.scene.showHitText(this.x, this.y - 90, 'INCOMING!', '#FFDD00', 14);
    }
  }

  _throwBall() {
    if (!this.target || !this.scene.spawnBossball) return;

    const angle = Phaser.Math.Angle.Between(
      this.x, this.y,
      this.target.sprite.x, this.target.sprite.y
    );

    const speed = this.phase === 3 ? 520 : 380;
    const vx = Math.cos(angle) * speed;
    const vy = Math.sin(angle) * speed;

    this.scene.spawnBossball(this.x, this.y - 20, vx, vy, this);
  }

  takeDamage(amount, knockbackX = 0, knockbackY = -80) {
    // Cancel wind-up when hit
    if (this._windingUp) {
      this._windingUp = false;
      if (this.phase < 3) this.clearTint();
    }
    // Boss takes reduced knockback
    super.takeDamage(amount, knockbackX * 0.4, knockbackY * 0.4);
  }

  die() {
    this.setState(EnemyState.DEAD);

    if (this._phaseText && this._phaseText.active) {
      this._phaseText.destroy();
    }
    if (this._hpBar && this._hpBar.active) {
      this._hpBar.destroy();
    }

    SoundEngine.bossDeath();

    // Grand death sequence
    if (this.scene && this.scene.cameras && this.scene.cameras.main) {
      this.scene.cameras.main.shake(600, 0.03);
    }

    for (let i = 0; i < 8; i++) {
      this.scene.time.delayedCall(i * 120, () => {
        if (this.scene && this.scene.spawnDeathParticles) {
          this.scene.spawnDeathParticles(
            this.x + Phaser.Math.Between(-40, 40),
            this.y + Phaser.Math.Between(-40, 20),
            0xFF4400
          );
        }
      });
    }

    this.scene.time.delayedCall(1200, () => {
      if (this.active) this.destroy();
      if (this.scene && this.scene.onBossDefeated) {
        this.scene.onBossDefeated();
      }
    });

    if (this.scene.waveManager) {
      this.scene.waveManager.onEnemyDied(this);
    }
  }
}
