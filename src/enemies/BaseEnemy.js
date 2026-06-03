const EnemyState = {
  IDLE:    'idle',
  CHASE:   'chase',
  ATTACK:  'attack',
  STUNNED: 'stunned',
  RECOVER: 'recover',
  DEAD:    'dead',
};

class BaseEnemy extends Phaser.Physics.Arcade.Sprite {
  constructor(scene, x, y, textureKey = 'enemy') {
    super(scene, x, y, textureKey);
    scene.add.existing(this);
    scene.physics.add.existing(this);

    this.body.setSize(44, 60);
    this.body.setOffset(2, 4);
    this.body.setGravityY(CONFIG.GRAVITY);
    this.body.setMaxVelocityY(900);
    this.setDepth(8);

    this.maxHP = CONFIG.ENEMY_HP;
    this.hp = this.maxHP;
    this.speed = CONFIG.ENEMY_SPEED;
    this.attackDamage = CONFIG.ENEMY_ATTACK_DAMAGE;
    this.attackRange = CONFIG.ENEMY_ATTACK_RANGE;
    this.attackDelay = CONFIG.ENEMY_ATTACK_DELAY;
    this.stunDuration = CONFIG.ENEMY_STUN_DURATION;
    this.chaseRange = CONFIG.ENEMY_CHASE_RANGE;

    this.state = EnemyState.IDLE;
    this.stateTimer = 0;
    this.attackCooldown = 0;
    this.facing = -1;  // -1 = left, 1 = right
    this.target = null;

    // HP bar
    this._hpBar = scene.add.graphics();
    this._hpBar.setDepth(20);

    // Damage flash
    this._flashTimer = 0;

    // Attack telegraph "!" indicator
    this._alertText = scene.add.text(x, y - 60, '!', {
      fontSize: '20px', fill: '#FF2200', fontFamily: 'Arial Black',
      stroke: '#000000', strokeThickness: 3,
    }).setOrigin(0.5).setDepth(25).setAlpha(0);
  }

  setState(newState) {
    if (newState === EnemyState.ATTACK && this.state !== EnemyState.ATTACK) {
      this._alertText.setAlpha(1).setScale(1);
      this.scene.tweens.add({
        targets: this._alertText,
        scaleX: 1.5, scaleY: 1.5,
        duration: 120,
        yoyo: true,
        ease: 'Back.Out',
        onComplete: () => { if (this._alertText && this._alertText.active) this._alertText.setAlpha(0); },
      });
    }
    this.state = newState;
    this.stateTimer = 0;
  }

  findTarget(players) {
    let closest = null;
    let closestDist = Infinity;
    for (const p of players) {
      if (!p || p.isDead) continue;
      const d = Phaser.Math.Distance.Between(this.x, this.y, p.sprite.x, p.sprite.y);
      if (d < closestDist) {
        closestDist = d;
        closest = p;
      }
    }
    this.target = closest;
    return closest;
  }

  update(time, delta, players) {
    if (this.state === EnemyState.DEAD) return;

    this.stateTimer += delta;
    this.attackCooldown = Math.max(0, this.attackCooldown - delta);

    // Flash effect
    if (this._flashTimer > 0) {
      this._flashTimer -= delta;
      this.setTint(0xFF4444);
    } else {
      this.clearTint();
    }

    this.findTarget(players);

    switch (this.state) {
      case EnemyState.IDLE:    this._updateIdle(delta); break;
      case EnemyState.CHASE:   this._updateChase(delta); break;
      case EnemyState.ATTACK:  this._updateAttack(delta); break;
      case EnemyState.STUNNED: this._updateStunned(delta); break;
      case EnemyState.RECOVER: this._updateRecover(delta); break;
    }

    this._updateSpriteAnim();

    // Clamp to world
    this.x = Phaser.Math.Clamp(this.x, 20, CONFIG.WORLD_WIDTH - 20);

    // Draw HP bar
    this._drawHPBar();

    // Sync alert text position
    if (this._alertText && this._alertText.active) {
      this._alertText.setPosition(this.x, this.y - 60);
    }
  }

  _updateIdle(delta) {
    this.body.setVelocityX(0);
    if (this.stateTimer > 400) {
      this.setState(EnemyState.CHASE);
    }
  }

  _updateChase(delta) {
    if (!this.target) {
      this.body.setVelocityX(0);
      return;
    }

    const tx = this.target.sprite.x;
    const dist = Math.abs(this.x - tx);

    if (dist < this.attackRange) {
      this.body.setVelocityX(0);
      if (this.attackCooldown <= 0) {
        this.setState(EnemyState.ATTACK);
      }
      return;
    }

    if (dist > this.chaseRange) {
      this.body.setVelocityX(0);
      this.setState(EnemyState.IDLE);
      return;
    }

    // Move toward target
    this.facing = tx > this.x ? 1 : -1;
    this.body.setVelocityX(this.facing * this.speed);
    this.setFlipX(this.facing === -1);
  }

  _updateAttack(delta) {
    this.body.setVelocityX(0);

    if (this.stateTimer > 300 && this.stateTimer < 400) {
      // Hit window - deal damage to target
      if (this.target && !this._attackLanded) {
        const dist = Phaser.Math.Distance.Between(
          this.x, this.y, this.target.sprite.x, this.target.sprite.y
        );
        if (dist < this.attackRange * 1.2) {
          this._attackLanded = true;
          this.target.takeDamage(this.attackDamage, this.facing * CONFIG.KNOCKBACK_LIGHT);
        }
      }
    }

    if (this.stateTimer > 700) {
      this._attackLanded = false;
      this.attackCooldown = this.attackDelay;
      this.setState(EnemyState.CHASE);
    }
  }

  _updateStunned(delta) {
    this.body.setVelocityX(this.body.velocity.x * 0.85);
    if (this.stateTimer > this.stunDuration) {
      this.setState(EnemyState.RECOVER);
    }
  }

  _updateRecover(delta) {
    this.body.setVelocityX(this.body.velocity.x * 0.9);
    if (this.stateTimer > 300) {
      this.setState(EnemyState.CHASE);
    }
  }

  takeDamage(amount, knockbackX = 0, knockbackY = -150) {
    if (this.state === EnemyState.DEAD) return;

    this.hp -= amount;
    console.log('[Enemy] takeDamage', amount, '→ hp:', this.hp);
    this._flashTimer = 80;

    this.body.setVelocity(knockbackX, knockbackY);

    if (this.hp <= 0) {
      this.die();
      return;
    }

    this.setState(EnemyState.STUNNED);
  }

  die() {
    console.log('[Enemy] die() called');
    this.setState(EnemyState.DEAD);
    this.body.setVelocity(0, 0);
    this.body.enable = false;
    if (this._hpBar && this._hpBar.active) this._hpBar.destroy();
    if (this._alertText && this._alertText.active) this._alertText.destroy();

    SoundEngine.enemyDeath();

    if (this.scene && this.scene.spawnDeathParticles) {
      this.scene.spawnDeathParticles(this.x, this.y, 0x445522);
    }

    // Fall-over tween, then destroy
    this.scene.tweens.add({
      targets: this,
      angle: this.facing * 90,
      scaleY: 0.35,
      alpha: 0,
      y: this.y + 18,
      duration: 280,
      ease: 'Power2',
      onComplete: () => { if (this.active) this.destroy(); },
    });

    if (this.scene.waveManager) {
      this.scene.waveManager.onEnemyDied(this);
      console.log('[Enemy] died, aliveEnemies now:', this.scene.waveManager.aliveEnemies);
    }
  }

  _updateSpriteAnim() {
    let sx = 1, sy = 1, ang = 0;
    switch (this.state) {
      case EnemyState.IDLE:
        ang = Math.sin(this.stateTimer * 0.003) * 4;
        break;
      case EnemyState.CHASE:
        ang = this.facing * 8;
        break;
      case EnemyState.ATTACK:
        if (this.stateTimer > 250 && this.stateTimer < 420) {
          sx = 1.15; sy = 0.86; ang = this.facing * 18;
        } else {
          ang = this.facing * 5;
        }
        break;
      case EnemyState.STUNNED:
        ang = Math.sin(this.stateTimer * 0.06) * 24;
        sx = 0.92; sy = 1.08;
        break;
      case EnemyState.RECOVER:
        ang = Math.sin(this.stateTimer * 0.02) * 8;
        break;
    }
    this.setScale(sx, sy);
    this.setAngle(ang);
  }

  _drawHPBar() {
    if (!this.active) return;
    const bw = 40;
    const bh = 5;
    const bx = this.x - bw / 2;
    const by = this.y - 42;
    const pct = this.hp / this.maxHP;

    this._hpBar.clear();
    this._hpBar.fillStyle(0x333333, 0.8);
    this._hpBar.fillRect(bx, by, bw, bh);
    const barColor = pct > 0.5 ? 0x44CC44 : (pct > 0.25 ? 0xFFAA00 : 0xFF2222);
    this._hpBar.fillStyle(barColor, 1);
    this._hpBar.fillRect(bx, by, bw * pct, bh);
  }

  destroy() {
    if (this._hpBar && this._hpBar.active) this._hpBar.destroy();
    if (this._alertText && this._alertText.active) this._alertText.destroy();
    super.destroy();
  }
}
