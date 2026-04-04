// Defines the structure of each zone in Sandlot level
const ZONE_DEFS = [
  {
    id: 0,
    name: 'Sandlot Entrance',
    lockX: 900,
    spawnX: [300, 500, 700],
    enemies: ['benchwarmer', 'benchwarmer', 'benchwarmer'],
  },
  {
    id: 1,
    name: 'Diamond Center',
    lockX: 2200,
    spawnX: [1400, 1600, 1800, 2000, 2100],
    enemies: ['slugger', 'slugger', 'slugger', 'slugger', 'slugger'],
  },
  {
    id: 2,
    name: 'Outfield',
    lockX: 3600,
    spawnX: [2800, 2950, 3100, 3200, 3350, 3450, 3550],
    enemies: ['cleanup', 'cleanup', 'cleanup',
              'cleanup', 'cleanup', 'cleanup', 'cleanup'],
  },
  {
    id: 3,
    name: 'Rival Captain',
    lockX: 5200,
    spawnX: [4600],
    enemies: ['boss'],
  },
];

class WaveManager {
  constructor(scene) {
    this.scene = scene;
    this.currentZone = 0;
    this.aliveEnemies = 0;
    this.zoneCleared = false;
    this.bossSpawned = false;
    this.gameWon = false;

    this._spawnQueue = [];
    this._spawnTimer = 0;
    this._spawnDelay = 400;  // Stagger spawns by 400ms
  }

  startZone(zoneIndex) {
    const def = ZONE_DEFS[zoneIndex];
    if (!def) return;

    this.currentZone = zoneIndex;
    this.aliveEnemies = def.enemies.length;
    this.zoneCleared = false;
    this._spawnQueue = [];
    this._spawnTimer = 0;

    // Queue up spawns
    for (let i = 0; i < def.enemies.length; i++) {
      this._spawnQueue.push({
        type: def.enemies[i],
        x: def.spawnX[i],
        delay: i * this._spawnDelay,
      });
    }

    // Show zone name
    this.scene.showZoneTitle(def.name);
    console.log(`[WaveManager] Starting zone: ${def.name} (${def.enemies.length} enemies)`);
  }

  update(time, delta) {
    if (this.gameWon) return;

    // Process spawn queue
    if (this._spawnQueue.length > 0) {
      this._spawnTimer += delta;
      while (this._spawnQueue.length > 0 && this._spawnTimer >= this._spawnQueue[0].delay) {
        const entry = this._spawnQueue.shift();
        this._doSpawn(entry.type, entry.x);
      }
    }

    // Check if zone is cleared to advance camera
    if (!this.zoneCleared && this.aliveEnemies <= 0 && this._spawnQueue.length === 0) {
      this._onZoneCleared();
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
      // Zone 2 — slower but tankier and hits harder
      enemy = new BaseEnemy(this.scene, x, groundY, 'enemy_z2');
      enemy.maxHP = Math.round(CONFIG.ENEMY_HP * 1.6);
      enemy.hp    = enemy.maxHP;
      enemy.speed = Math.round(CONFIG.ENEMY_SPEED * 0.9);
      enemy.attackDamage = Math.round(CONFIG.ENEMY_ATTACK_DAMAGE * 1.4);
      enemy.attackRange  = 80;
    } else if (type === 'cleanup') {
      // Zone 3 — fast, hard-hitting, slightly less HP than slugger
      enemy = new BaseEnemy(this.scene, x, groundY, 'enemy_z3');
      enemy.maxHP = Math.round(CONFIG.ENEMY_HP * 1.3);
      enemy.hp    = enemy.maxHP;
      enemy.speed = Math.round(CONFIG.ENEMY_SPEED * 1.5);
      enemy.attackDamage = Math.round(CONFIG.ENEMY_ATTACK_DAMAGE * 1.7);
      enemy.attackDelay  = 1000;
      enemy.setScale(1.15);
      enemy.body.setSize(48, 64);
    } else {
      // benchwarmer — default stats
      enemy = new BaseEnemy(this.scene, x, groundY);
    }

    this.scene.enemies.add(enemy, true);
    this.scene.physics.add.collider(enemy, this.scene.ground);
  }

  onEnemyDied(enemy) {
    this.aliveEnemies = Math.max(0, this.aliveEnemies - 1);
  }

  _onZoneCleared() {
    this.zoneCleared = true;
    const nextZone = this.currentZone + 1;

    if (nextZone >= ZONE_DEFS.length) {
      return;
    }

    // Tell player why the camera is about to move
    this.scene.showZoneTitle('ZONE CLEAR!  →  ADVANCE');

    // Spawn health pickup for clearing the zone (not boss zone)
    if (this.currentZone < 3 && this.scene.spawnHealthPickup) {
      const def = ZONE_DEFS[this.currentZone];
      const midX = def.spawnX[Math.floor(def.spawnX.length / 2)];
      this.scene.spawnHealthPickup(midX, CONFIG.GROUND_Y - 30);
    }

    this.scene.time.delayedCall(1200, () => {
      this.scene.unlockCamera(ZONE_DEFS[nextZone].lockX);
      this.scene.time.delayedCall(2000, () => {
        this.startZone(nextZone);
      });
    });
  }
}
