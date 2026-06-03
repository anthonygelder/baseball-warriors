const PlayerState = {
  IDLE:      'idle',
  WALK:      'walk',
  JUMP:      'jump',
  DASH:      'dash',
  ATTACK:    'attack',
  ATTACK2:   'attack2',
  ATTACK3:   'attack3',
  HEAVY:     'heavy',
  THROW:     'throw',
  STUNNED:   'stunned',
  DEAD:      'dead',
};

class Player {
  constructor(scene, x, y, playerIndex) {
    this.scene = scene;
    this.playerIndex = playerIndex;
    this.isSlugger = playerIndex === 0;  // P1 = Slugger, P2 = Pitcher

    // Stats
    this.maxHP = 100;
    this.hp = this.maxHP;
    this.facing = 1; // 1 = right, -1 = left
    this.isDead = false;

    // State machine
    this.state = PlayerState.IDLE;
    this.stateTimer = 0;

    // Attack tracking
    this.lightComboStep = 0;
    this.comboWindowTimer = 0;
    this.attackHitboxActive = false;
    this.attackDamage = 0;
    this.attackKnockback = 0;
    this.attackHitEnemies = new Set();

    // Dash
    this.dashCooldown = 0;
    this.dashTimer = 0;

    // Throw
    this.throwCooldown = 0;

    // Invulnerability (after getting hit)
    this.invulTimer = 0;
    this.INVUL_DURATION = 800;

    // Stun
    this.stunTimer = 0;

    // Ball reflect state
    this.inSwingWindow = false;
    this.swingWindowTimer = 0;

    // Animation helpers
    this._wasGrounded = false;
    this._landSquash  = 0;
    this._lastAnimKey = '';

    // Create physics sprite
    if (playerIndex === 0) {
      // P1 — The Moose (individual RGBA frames, scale 0.5 → ~60×96px displayed)
      this.sprite = scene.physics.add.sprite(x, y, 'moose_idle_1');
      this.sprite.setScale(0.5);
      // body.bottom = sprite.y + scaleY*(sourceH*0.5 + offsetY)
      // With sourceH=96, offsetY=48 at scale 0.5: body.bottom = sprite.y + 48 (sprite feet)
      this.sprite.body.setSize(100, 96);
      this.sprite.body.setOffset(0, 48);
    } else {
      // P2 — Bear Catcher (procedural)
      this.sprite = scene.physics.add.sprite(x, y, 'player2');
      this.sprite.body.setSize(44, 66);
      this.sprite.body.setOffset(4, 4);
    }
    this.sprite.body.setGravityY(CONFIG.GRAVITY);
    this.sprite.setCollideWorldBounds(false);
    this.sprite.setDepth(10);
    this.sprite.playerRef = this;

    // Visual overlays
    this._batGraphic = scene.add.graphics().setDepth(11);
    this._dashTrail = [];
    this._dashTrailTimer = 0;
    this._dashTrailGraphic = scene.add.graphics().setDepth(9);
    this._swingArc = scene.add.graphics().setDepth(12);

    // Input
    this.input = new InputHandler(scene, playerIndex);

    // Label
    const label = playerIndex === 0 ? 'P1' : 'P2';
    const labelColor = playerIndex === 0 ? '#4488FF' : '#FF4444';
    this._label = scene.add.text(x, y - 48, label, {
      fontSize: '14px', fill: labelColor,
      fontFamily: 'Arial Black', stroke: '#000', strokeThickness: 3
    }).setOrigin(0.5).setDepth(20);
  }

  // ── State helpers ──────────────────────────────────────────────────────────

  setState(newState) {
    this.state = newState;
    this.stateTimer = 0;
  }

  isGrounded() {
    return this.sprite.body.blocked.down;
  }

  canAct() {
    return this.state !== PlayerState.STUNNED &&
           this.state !== PlayerState.DEAD &&
           this.state !== PlayerState.DASH;
  }

  // ── Main update ────────────────────────────────────────────────────────────

  update(time, delta) {
    if (this.state === PlayerState.DEAD) return;

    this.stateTimer += delta;
    this.invulTimer    = Math.max(0, this.invulTimer    - delta);
    this.dashCooldown  = Math.max(0, this.dashCooldown  - delta);
    this.throwCooldown = Math.max(0, this.throwCooldown - delta);
    this.comboWindowTimer = Math.max(0, this.comboWindowTimer - delta);

    this.input.update();

    // Invulnerability flicker
    if (this.invulTimer > 0) {
      this.sprite.setAlpha(Math.floor(this.stateTimer / 80) % 2 === 0 ? 0.4 : 1);
    } else {
      this.sprite.setAlpha(1);
    }

    switch (this.state) {
      case PlayerState.IDLE:    this._updateIdle(delta); break;
      case PlayerState.WALK:    this._updateWalk(delta); break;
      case PlayerState.JUMP:    this._updateJump(delta); break;
      case PlayerState.DASH:    this._updateDash(delta); break;
      case PlayerState.ATTACK:
      case PlayerState.ATTACK2:
      case PlayerState.ATTACK3: this._updateLightAttack(delta); break;
      case PlayerState.HEAVY:   this._updateHeavyAttack(delta); break;
      case PlayerState.THROW:   this._updateThrow(delta); break;
      case PlayerState.STUNNED: this._updateStunned(delta); break;
    }

    // Combo reset
    if (this.lightComboStep > 0 && this.comboWindowTimer <= 0) {
      this.lightComboStep = 0;
    }

    // Ball reflect check during swing window
    if (this.attackHitboxActive) {
      this._checkBallReflect();
    }

    // Landing squash detection
    const nowGrounded = this.isGrounded();
    if (nowGrounded && !this._wasGrounded && this.state !== PlayerState.DEAD) {
      this._landSquash = 1.0;
    }
    this._wasGrounded = nowGrounded;

    // Sync visuals
    this._updateVisuals(delta);
    this._label.setPosition(this.sprite.x, this.sprite.y - 48);

    // Clamp within world
    this.sprite.x = Phaser.Math.Clamp(this.sprite.x, 20, CONFIG.WORLD_WIDTH - 20);
  }

  // ── State updates ──────────────────────────────────────────────────────────

  _updateIdle(delta) {
    this.sprite.body.setVelocityX(0);
    this._handleMovementInput();
    this._handleActionInput();
  }

  _updateWalk(delta) {
    this._handleMovementInput();
    this._handleActionInput();

    if (!this.input.left && !this.input.right) {
      this.setState(PlayerState.IDLE);
    }
  }

  _updateJump(delta) {
    this._handleMovementInput();

    if (this.input.lightAttack && this.stateTimer > 80) {
      this._startLightAttack();
      return;
    }

    if (this.isGrounded() && this.stateTimer > 200) {
      this.setState(PlayerState.IDLE);
    }
  }

  _updateDash(delta) {
    this.dashTimer -= delta;
    if (this.dashTimer <= 0) {
      this.sprite.body.setVelocityX(0);
      this.setState(PlayerState.IDLE);
    }

    // Dash trail
    this._dashTrailTimer += delta;
    if (this._dashTrailTimer > 25) {
      this._dashTrailTimer = 0;
      this._dashTrail.push({ x: this.sprite.x, y: this.sprite.y, alpha: 0.6 });
      if (this._dashTrail.length > 5) this._dashTrail.shift();
    }
  }

  _updateLightAttack(delta) {
    const duration = 280;

    // Hit window: 80ms–200ms into attack
    this.attackHitboxActive = this.stateTimer > 80 && this.stateTimer < 200;
    this.inSwingWindow      = this.stateTimer > CONFIG.PERFECT_HIT_WINDOW_START &&
                              this.stateTimer < CONFIG.PERFECT_HIT_WINDOW_END;

    // Apply damage to enemies in range
    if (this.attackHitboxActive) {
      this._checkMeleeHits(this.attackDamage, this.attackKnockback, false);
    }

    if (this.stateTimer >= duration) {
      this.attackHitboxActive = false;
      this.attackHitEnemies.clear();

      // Check for combo continuation
      if (this.input.lightAttack && this.state !== PlayerState.ATTACK3) {
        this._advanceLightCombo();
        return;
      }

      this.lightComboStep = 0;
      this.comboWindowTimer = 0;
      this.setState(this.isGrounded() ? PlayerState.IDLE : PlayerState.JUMP);
    }
  }

  _updateHeavyAttack(delta) {
    const duration = 480;

    this.attackHitboxActive = this.stateTimer > 120 && this.stateTimer < 340;
    this.inSwingWindow      = this.stateTimer > CONFIG.PERFECT_HIT_WINDOW_START &&
                              this.stateTimer < CONFIG.PERFECT_HIT_WINDOW_END;

    if (this.attackHitboxActive) {
      this._checkMeleeHits(this.attackDamage, this.attackKnockback, true);
    }

    if (this.stateTimer >= duration) {
      this.attackHitboxActive = false;
      this.attackHitEnemies.clear();
      this.setState(this.isGrounded() ? PlayerState.IDLE : PlayerState.JUMP);
    }
  }

  _updateThrow(delta) {
    if (this.stateTimer > 220) {
      this.setState(this.isGrounded() ? PlayerState.IDLE : PlayerState.JUMP);
    }
  }

  _updateStunned(delta) {
    this.sprite.body.setVelocityX(this.sprite.body.velocity.x * 0.88);
    if (this.stateTimer > 500) {
      this.setState(PlayerState.IDLE);
    }
  }

  // ── Input processing ───────────────────────────────────────────────────────

  _handleMovementInput() {
    const onGround = this.isGrounded();

    if (this.input.left) {
      this.sprite.body.setVelocityX(-CONFIG.PLAYER_SPEED);
      this.facing = -1;
      this.sprite.setFlipX(true);
      if (onGround && this.state === PlayerState.IDLE) this.setState(PlayerState.WALK);
    } else if (this.input.right) {
      this.sprite.body.setVelocityX(CONFIG.PLAYER_SPEED);
      this.facing = 1;
      this.sprite.setFlipX(false);
      if (onGround && this.state === PlayerState.IDLE) this.setState(PlayerState.WALK);
    } else if (this.state !== PlayerState.DASH && this.state !== PlayerState.ATTACK &&
               this.state !== PlayerState.ATTACK2 && this.state !== PlayerState.ATTACK3 &&
               this.state !== PlayerState.HEAVY && this.state !== PlayerState.THROW) {
      this.sprite.body.setVelocityX(0);
    }

    // Jump
    if (this.input.jumpPressed && onGround) {
      this.sprite.body.setVelocityY(CONFIG.PLAYER_JUMP);
      this.setState(PlayerState.JUMP);
      SoundEngine.jump();
    }

    // Dash
    if (this.input.dashPressed && this.dashCooldown <= 0 && this.canAct()) {
      const dir = this.facing;
      this.sprite.body.setVelocityX(dir * CONFIG.DASH_SPEED);
      this.dashTimer = CONFIG.DASH_DURATION;
      this.dashCooldown = CONFIG.DASH_COOLDOWN;
      this._dashTrail = [];
      this.setState(PlayerState.DASH);
    }
  }

  _handleActionInput() {
    if (!this.canAct()) return;

    if (this.input.lightAttack) {
      this._startLightAttack();
    } else if (this.input.heavyAttack) {
      this._startHeavyAttack();
    } else if (this.input.throwBall && this.throwCooldown <= 0) {
      this._startThrow();
    }
  }

  _startLightAttack() {
    this.lightComboStep = 1;
    this.comboWindowTimer = 600;
    this.attackDamage = CONFIG.LIGHT_DAMAGE;
    this.attackKnockback = CONFIG.KNOCKBACK_LIGHT * this.facing;
    this.attackHitEnemies.clear();
    this.setState(PlayerState.ATTACK);
    this.scene.triggerHitPause(CONFIG.HIT_PAUSE_NORMAL * 0.5);
  }

  _advanceLightCombo() {
    this.lightComboStep++;
    this.comboWindowTimer = 600;
    this.attackHitEnemies.clear();

    if (this.lightComboStep === 2) {
      this.attackDamage = CONFIG.LIGHT_DAMAGE * 1.5;
      this.setState(PlayerState.ATTACK2);
    } else {
      this.attackDamage = CONFIG.LIGHT_DAMAGE * 2.5;
      this.attackKnockback = CONFIG.KNOCKBACK_LIGHT * 1.6 * this.facing;
      this.lightComboStep = 0;
      this.setState(PlayerState.ATTACK3);
    }
  }

  _startHeavyAttack() {
    this.attackDamage = CONFIG.HEAVY_DAMAGE;
    this.attackKnockback = CONFIG.KNOCKBACK_HEAVY * this.facing;
    this.attackHitEnemies.clear();
    this.lightComboStep = 0;
    this.setState(PlayerState.HEAVY);
  }

  _startThrow() {
    this.setState(PlayerState.THROW);
    this.throwCooldown = 800;
    SoundEngine.ballThrow();

    // Spawn ball after brief windup
    this.scene.time.delayedCall(120, () => {
      if (this.isDead) return;
      this.scene.spawnBall(this, this.sprite.x + this.facing * 30, this.sprite.y - 10,
        this.facing * CONFIG.BALL_SPEED, -80);
    });
  }

  // ── Combat checks ──────────────────────────────────────────────────────────

  _checkMeleeHits(damage, knockbackX, isHeavy) {
    const hitRange = isHeavy ? 100 : 80;
    const hitHeight = isHeavy ? 80 : 70;
    const hx = this.sprite.x + this.facing * (hitRange / 2);
    const hy = this.sprite.y;

    this.scene.enemies.children.each(enemy => {
      if (!enemy.active || enemy.state === EnemyState.DEAD) return;
      if (this.attackHitEnemies.has(enemy)) return;

      const dx = Math.abs(enemy.x - hx);
      const dy = Math.abs(enemy.y - hy);
      if (dx < hitRange * 0.8 && dy < hitHeight) {
        this.attackHitEnemies.add(enemy);
        enemy.takeDamage(damage, knockbackX, isHeavy ? -220 : -150);

        if (isHeavy) SoundEngine.heavyHit(); else SoundEngine.lightHit();
        this.scene.addCombo(1);
        this.scene.triggerHitPause(isHeavy ? CONFIG.HIT_PAUSE_HEAVY : CONFIG.HIT_PAUSE_NORMAL);
        this.scene.spawnHitParticles(enemy.x, enemy.y - 20, isHeavy);
        this.scene.showDamageNumber(enemy.x, enemy.y - 30, damage, isHeavy ? '#FFD700' : '#FFFFFF');
        this.scene._totalDamageDealt += damage;
        if (isHeavy) this.scene.cameras.main.shake(80, 0.006);
      }
    });
  }

  _checkBallReflect() {
    this.scene.balls.children.each(ball => {
      if (!ball.active) return;
      if (ball.owner === this) return; // Don't reflect your own mid-flight ball

      const dx = Math.abs(ball.x - this.sprite.x);
      const dy = Math.abs(ball.y - this.sprite.y);

      if (dx < CONFIG.BALL_REFLECT_RANGE && dy < 60) {
        const isPerfect = this.inSwingWindow;
        const isCoop    = ball.thrower && ball.thrower !== this;
        this._reflectBall(ball, isPerfect, isCoop);
      }
    });
  }

  _reflectBall(ball, isPerfect, isCoop) {
    let targetAngle;
    const baseSpeed = isCoop ? CONFIG.BALL_COOP_SPEED :
                     (isPerfect ? CONFIG.BALL_REFLECT_SPEED * 1.4 : CONFIG.BALL_REFLECT_SPEED);
    const baseDamage = isCoop ? CONFIG.BAT_HIT_DAMAGE * CONFIG.PERFECT_BONUS_MULT * 1.3 :
                      (isPerfect ? CONFIG.BAT_HIT_DAMAGE * CONFIG.PERFECT_BONUS_MULT : CONFIG.BAT_HIT_DAMAGE);

    if (isPerfect || isCoop) {
      // Auto-aim toward nearest enemy
      const nearest = this.scene.getNearestEnemy(this.sprite.x, this.sprite.y);
      if (nearest) {
        targetAngle = Phaser.Math.Angle.Between(ball.x, ball.y, nearest.x, nearest.y);
      } else {
        targetAngle = this.facing > 0 ? 0 : Math.PI;
      }
    } else {
      targetAngle = this.facing > 0 ? 0 : Math.PI;
    }

    const vx = Math.cos(targetAngle) * baseSpeed;
    const vy = Math.sin(targetAngle) * baseSpeed;

    ball.reflect(this, vx, vy, baseDamage, isPerfect, isCoop);

    // Feedback
    if (isCoop) {
      SoundEngine.coopBlast();
      this.scene.addCombo(5);
      this.scene.triggerHitPause(CONFIG.HIT_PAUSE_PERFECT);
      this.scene.cameras.main.shake(120, 0.012);
      this.scene.showHitText(ball.x, ball.y - 20, 'CO-OP BLAST!', '#FF8800');
    } else if (isPerfect) {
      SoundEngine.perfectHit();
      this.scene.addCombo(3);
      this.scene.triggerHitPause(CONFIG.HIT_PAUSE_PERFECT);
      this.scene.cameras.main.shake(100, 0.009);
      this.scene.showHitText(ball.x, ball.y - 20, 'PERFECT!', '#FFD700');
    } else {
      SoundEngine.ballReflect();
      this.scene.addCombo(1);
      this.scene.triggerHitPause(CONFIG.HIT_PAUSE_NORMAL);
      this.scene.cameras.main.shake(60, 0.005);
    }

    this.scene.spawnHitParticles(ball.x, ball.y, true);
  }

  // ── Damage / death ─────────────────────────────────────────────────────────

  takeDamage(amount, knockbackX = 0) {
    if (this.isDead || this.invulTimer > 0 || this.state === PlayerState.DASH) return;

    this.hp = Math.max(0, this.hp - amount);
    this.invulTimer = this.INVUL_DURATION;
    SoundEngine.playerHurt();
    this.scene.resetCombo();

    this.sprite.body.setVelocity(knockbackX, -200);
    this.setState(PlayerState.STUNNED);

    this.scene.cameras.main.shake(120, 0.01);
    this.scene.spawnHitParticles(this.sprite.x, this.sprite.y, false);

    if (this.hp <= 0) {
      this._die();
    }

    // UI update
    this.scene.events.emit('playerHPChanged', this);
  }

  _die() {
    this.isDead = true;
    this.setState(PlayerState.DEAD);
    this.sprite.setTint(0x888888);
    this._label.setAlpha(0.4);

    // Fall-over tween
    this.scene.tweens.add({
      targets: this.sprite,
      angle:   this.facing * 90,
      alpha:   0.45,
      y:       this.sprite.y + 12,
      duration: 380,
      ease: 'Power2',
    });

    this.scene.cameras.main.shake(300, 0.02);
    this.scene.events.emit('playerDied', this);
  }

  // ── Visuals ────────────────────────────────────────────────────────────────

  // ── Moose animation ──────────────────────────────────────────────────────

  _updateMooseAnimation() {
    let animKey;
    let loop = true;

    switch (this.state) {
      case PlayerState.WALK:
      case PlayerState.DASH:
        animKey = 'moose-walk'; break;
      case PlayerState.ATTACK:
      case PlayerState.ATTACK2:
      case PlayerState.ATTACK3:
      case PlayerState.HEAVY:
      case PlayerState.THROW:
        animKey = 'moose-attack'; loop = false; break;
      case PlayerState.STUNNED:
        animKey = 'moose-block'; loop = false; break;
      case PlayerState.DEAD:
        // Hold last frame — don't restart
        return;
      default:
        animKey = 'moose-idle'; break;
    }

    if (loop) {
      this.sprite.play(animKey, true);
    } else if (this._lastAnimKey !== animKey) {
      this.sprite.play(animKey, false);
    }
    this._lastAnimKey = animKey;
  }

  _updateVisuals(delta) {
    const x = this.sprite.x;
    const y = this.sprite.y;

    this._batGraphic.clear();
    this._swingArc.clear();
    this._dashTrailGraphic.clear();

    // ── Moose animations (P1) ────────────────────────────────────────────────
    if (this.playerIndex === 0) {
      this._updateMooseAnimation();
    }

    // ── Sprite scale / angle animation ──────────────────────────────────────
    const BASE = this.playerIndex === 0 ? 0.5 : 1.0;

    if (this._landSquash > 0) {
      this._landSquash = Math.max(0, this._landSquash - delta / 130);
      const t = this._landSquash;
      this.sprite.setScale(BASE * (1 + t * 0.35), BASE * (1 - t * 0.32));
      this.sprite.setAngle(0);
    } else {
      let sx = 1, sy = 1, ang = 0;
      switch (this.state) {
        case PlayerState.WALK:
          // For moose the sprite animation handles the walk; just a subtle bob
          if (this.playerIndex !== 0) {
            sy  = 1 + Math.abs(Math.sin(this.stateTimer * 0.017)) * 0.09;
            sx  = 2 - sy;
          }
          break;
        case PlayerState.JUMP:
          sx = 0.88; sy = 1.14;
          break;
        case PlayerState.DASH:
          sx = 1.18; sy = 0.82;
          ang = this.facing * 10;
          break;
        case PlayerState.ATTACK:
        case PlayerState.ATTACK2:
        case PlayerState.ATTACK3:
          ang = this.facing * 9;
          sy  = 0.91;
          break;
        case PlayerState.HEAVY:
          ang = this.facing * 15;
          sy  = 0.82;
          sx  = 1.12;
          break;
        case PlayerState.STUNNED:
          ang = Math.sin(this.stateTimer * 0.05) * 22;
          sx  = 0.9; sy = 1.1;
          break;
        case PlayerState.DEAD:
          ang = this.facing * 90;
          break;
      }
      this.sprite.setScale(BASE * sx, BASE * sy);
      this.sprite.setAngle(ang);
    }

    // Bat / swing arc during attack
    if (this.state === PlayerState.ATTACK  ||
        this.state === PlayerState.ATTACK2 ||
        this.state === PlayerState.ATTACK3 ||
        this.state === PlayerState.HEAVY) {

      const progress = this.stateTimer / (this.state === PlayerState.HEAVY ? 480 : 280);
      const sweepAngle = this.facing > 0
        ? Phaser.Math.DegToRad(-60 + progress * 150)
        : Phaser.Math.DegToRad(240 - progress * 150);

      const batLen = this.state === PlayerState.HEAVY ? 55 : 45;
      const bx2 = x + Math.cos(sweepAngle) * batLen;
      const by2 = y - 10 + Math.sin(sweepAngle) * batLen;

      const batColor = this.playerIndex === 0 ? 0xCC8844 : 0xCC4444;
      this._batGraphic.lineStyle(6, batColor, 1);
      this._batGraphic.beginPath();
      this._batGraphic.moveTo(x + this.facing * 8, y - 10);
      this._batGraphic.lineTo(bx2, by2);
      this._batGraphic.strokePath();

      // Ball on bat tip
      this._batGraphic.fillStyle(0xFFFFFF, 0.9);
      this._batGraphic.fillCircle(bx2, by2, 5);

      // Swing arc (during active hitbox)
      if (this.attackHitboxActive) {
        this._swingArc.lineStyle(3, 0xFFFF88, 0.5);
        this._swingArc.beginPath();
        this._swingArc.arc(x, y - 10, batLen, sweepAngle - 0.4, sweepAngle, false);
        this._swingArc.strokePath();
      }
    }

    // Dash trail
    if (this._dashTrail.length > 0) {
      const playerColor = this.playerIndex === 0 ? 0x4488FF : 0xFF4444;
      const trailW = this.playerIndex === 0 ? 28 : 22;
      const trailH = this.playerIndex === 0 ? 51 : 34;
      for (let i = 0; i < this._dashTrail.length; i++) {
        const t = this._dashTrail[i];
        const alpha = (i / this._dashTrail.length) * 0.35;
        this._dashTrailGraphic.fillStyle(playerColor, alpha);
        this._dashTrailGraphic.fillRect(t.x - trailW / 2, t.y - trailH / 2, trailW, trailH);
      }
    }

    if (this.state !== PlayerState.DASH) {
      this._dashTrail = [];
    }
  }

  destroy() {
    this._batGraphic.destroy();
    this._dashTrailGraphic.destroy();
    this._swingArc.destroy();
    this._label.destroy();
    this.sprite.destroy();
  }
}
