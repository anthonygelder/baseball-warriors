class Ball extends Phaser.Physics.Arcade.Sprite {
  constructor(scene, x, y) {
    super(scene, x, y, 'ball');
    scene.add.existing(this);
    scene.physics.add.existing(this);
    this.body.setCircle(10, 2, 2);
    this.body.setAllowGravity(false);
    this.setDepth(15);

    // Ball state
    this.owner = null;         // Player who last threw/reflected
    this.thrower = null;       // Player who originally threw
    this.reflectCount = 0;
    this.damage = 0;
    this.isPerfectHit = false;
    this.isCoop = false;       // P1 throw, P2 reflect (or vice versa)
    this.hitEnemies = new Set();  // Enemies hit this flight (prevent multi-hit)
    this.lifetime = 0;
    this.maxLifetime = 4000;   // ms before auto-destroy

    // Trail
    this._trail = [];
    this._trailTimer = 0;
  }

  launch(owner, vx, vy, damage) {
    this.owner = owner;
    this.thrower = owner;
    this.reflectCount = 0;
    this.damage = damage;
    this.isPerfectHit = false;
    this.isCoop = false;
    this.hitEnemies.clear();
    this.lifetime = 0;
    this.body.setVelocity(vx, vy);
    this.setActive(true);
    this.setVisible(true);
    this._trail = [];
  }

  reflect(newOwner, vx, vy, damage, isPerfect, isCoop) {
    this.owner = newOwner;
    this.reflectCount++;
    this.damage = damage;
    this.isPerfectHit = isPerfect;
    this.isCoop = isCoop;
    this.hitEnemies.clear(); // Can hit same enemies again after reflect
    this.body.setVelocity(vx, vy);
    this._trail = [];
  }

  update(time, delta) {
    this.lifetime += delta;

    // Auto-destroy if out of bounds or too old
    if (this.lifetime > this.maxLifetime ||
        this.x < -100 || this.x > CONFIG.WORLD_WIDTH + 100 ||
        this.y > CONFIG.HEIGHT + 100) {
      this.die();
      return;
    }

    // Trail
    this._trailTimer += delta;
    if (this._trailTimer > 20) {
      this._trailTimer = 0;
      this._trail.push({ x: this.x, y: this.y, alpha: 1 });
      if (this._trail.length > 6) this._trail.shift();
    }

    // Rotate ball visually
    this.angle += 12;
  }

  drawTrail(graphics) {
    for (let i = 0; i < this._trail.length; i++) {
      const t = this._trail[i];
      const alpha = (i / this._trail.length) * 0.5;
      const r = 8 - i;
      const color = this.isCoop ? 0xFF8800 : (this.isPerfectHit ? 0xFFFF00 : 0xFFFFFF);
      graphics.fillStyle(color, alpha);
      graphics.fillCircle(t.x, t.y, Math.max(r, 2));
    }
  }

  die() {
    this.setActive(false);
    this.setVisible(false);
    this.body.setVelocity(0, 0);
    this.owner = null;
    this.thrower = null;
    this.hitEnemies.clear();
    this._trail = [];
  }
}
