// One entry per level — each GameScene run plays exactly one level
const LEVEL_DEFS = [
  {
    id: 0,
    name: 'Sandlot Entrance',
    worldWidth: 1400,
    cameraLock: 1200,
    groundKey: 'ground',
    spawnX: [400, 600, 800],
    enemies: ['benchwarmer', 'benchwarmer', 'benchwarmer'],
  },
  {
    id: 1,
    name: 'The Diamond',
    worldWidth: 1900,
    cameraLock: 1600,
    groundKey: 'ground_clay',
    spawnX: [450, 700, 950, 1200, 1450],
    enemies: ['slugger', 'slugger', 'slugger', 'slugger', 'slugger'],
  },
  {
    id: 2,
    name: 'The Outfield',
    worldWidth: 2300,
    cameraLock: 1950,
    groundKey: 'ground_grass',
    spawnX: [450, 700, 950, 1250, 1500, 1750, 1950],
    enemies: ['cleanup', 'cleanup', 'cleanup', 'cleanup', 'cleanup', 'cleanup', 'cleanup'],
  },
  {
    id: 3,
    name: 'Rival Captain',
    worldWidth: 1400,
    cameraLock: 1400,
    groundKey: 'ground_clay',
    spawnX: [850],
    enemies: ['boss'],
  },
];

class WaveManager {
  constructor(scene, levelIndex) {
    this.scene      = scene;
    this.levelIndex = levelIndex;

    this.aliveEnemies = 0;
    this.zoneCleared  = false;
    this.bossSpawned  = false;
    this.gameWon      = false;

    this._spawnQueue = [];
    this._spawnTimer = 0;
    this._spawnDelay = 400;
  }

  start() {
    const def = LEVEL_DEFS[this.levelIndex];
    if (!def) return;

    this.aliveEnemies = def.enemies.length;
    this.zoneCleared  = false;
    this._spawnQueue  = [];
    this._spawnTimer  = 0;

    for (let i = 0; i < def.enemies.length; i++) {
      this._spawnQueue.push({
        type:  def.enemies[i],
        x:     def.spawnX[i],
        delay: i * this._spawnDelay,
      });
    }

    this.scene.showZoneTitle(def.name);
  }

  update(time, delta) {
    if (this.gameWon) return;

    if (this._spawnQueue.length > 0) {
      this._spawnTimer += delta;
      while (this._spawnQueue.length > 0 && this._spawnTimer >= this._spawnQueue[0].delay) {
        const entry = this._spawnQueue.shift();
        this._doSpawn(entry.type, entry.x);
      }
    }

    if (!this.zoneCleared && this.aliveEnemies <= 0 && this._spawnQueue.length === 0) {
      console.log('[WaveManager] Level cleared! Emitting event.');
      this._onLevelCleared();
    }
  }

  _doSpawn(type, x) {
    const groundY = CONFIG.GROUND_Y - 35;

    if (type === 'boss') {
      const boss = new BossEnemy(this.scene, x, groundY);
      this.scene.enemies.add(boss, true);
      this.bossSpawned = true;
      this.scene.showBossIntro();
      return;
    }

    let enemy;
    if (type === 'slugger') {
      enemy = new BaseEnemy(this.scene, x, groundY, 'enemy_z2');
      enemy.maxHP        = Math.round(CONFIG.ENEMY_HP * 1.6);
      enemy.hp           = enemy.maxHP;
      enemy.speed        = Math.round(CONFIG.ENEMY_SPEED * 0.9);
      enemy.attackDamage = Math.round(CONFIG.ENEMY_ATTACK_DAMAGE * 1.4);
      enemy.attackRange  = 80;
    } else if (type === 'cleanup') {
      enemy = new BaseEnemy(this.scene, x, groundY, 'enemy_z3');
      enemy.maxHP        = Math.round(CONFIG.ENEMY_HP * 1.3);
      enemy.hp           = enemy.maxHP;
      enemy.speed        = Math.round(CONFIG.ENEMY_SPEED * 1.5);
      enemy.attackDamage = Math.round(CONFIG.ENEMY_ATTACK_DAMAGE * 1.7);
      enemy.attackDelay  = 1000;
      enemy.setScale(1.15);
      // Recalculate body to match scaled sprite so feet sit on the ground
      enemy.body.setSize(48, 64);
      enemy.body.setOffset(4, 18);
      enemy.body.setMaxVelocityY(900);
    } else {
      enemy = new BaseEnemy(this.scene, x, groundY);
    }

    this.scene.enemies.add(enemy, true);
    // Group collider (set up in GameScene._setupColliders) handles ground collision
  }

  onEnemyDied(enemy) {
    this.aliveEnemies = Math.max(0, this.aliveEnemies - 1);
  }

  _onLevelCleared() {
    this.zoneCleared = true;
    // Boss level (3) win is handled by BossEnemy → scene.onBossDefeated()
    if (this.levelIndex === 3) return;
    this.scene.events.emit('levelCleared');
  }
}
