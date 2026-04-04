class BootScene extends Phaser.Scene {
  constructor() {
    super({ key: 'BootScene' });
  }

  preload() {
    // No external assets — everything is generated in create()
  }

  create() {
    // ── Player textures ──────────────────────────────────────────────────────
    this._makePlayer('player1', 0x2255DD, 0x1133AA, 0xFFCCAA);  // Blue slugger
    this._makePlayer('player2', 0xDD2222, 0xAA1111, 0xFFCCAA);  // Red pitcher

    // ── Enemy textures (one per zone tier) ───────────────────────────────────
    this._makeEnemy('enemy',    0x335533, 0x224422, 0xCCBB88);  // Zone 1 benchwarmer (green)
    this._makeEnemy('enemy_z2', 0x442255, 0x331144, 0xCCBB99);  // Zone 2 slugger (purple)
    this._makeEnemyZ3('enemy_z3');                               // Zone 3 cleanup hitter (stocky, orange)

    // ── Boss texture ─────────────────────────────────────────────────────────
    this._makeBoss('boss');

    // ── Ball texture ─────────────────────────────────────────────────────────
    this._makeBall('ball');

    // ── Ground / platform tiles ──────────────────────────────────────────────
    this._makeGround('ground');

    // ── Background elements ──────────────────────────────────────────────────
    this._makeBleacher('bleacher');
    this._makeFence('fence');

    // ── Level-specific ground tiles ──────────────────────────────────────────
    this._makeGroundClay('ground_clay');
    this._makeGroundGrass('ground_grass');

    this.scene.start('TitleScene');
  }

  _makePlayer(key, bodyColor, darkColor, skinColor) {
    const w = 48, h = 66;
    const g = this.make.graphics({ x: 0, y: 0, add: false });

    // Shadow
    g.fillStyle(0x000000, 0.3);
    g.fillEllipse(w / 2, h - 2, 38, 10);

    // Legs
    g.fillStyle(darkColor);
    g.fillRect(10, 42, 12, 22);
    g.fillRect(26, 42, 12, 22);

    // Shoes
    g.fillStyle(0x222222);
    g.fillRect(8, 58, 14, 8);
    g.fillRect(26, 58, 14, 8);

    // Body
    g.fillStyle(bodyColor);
    g.fillRoundedRect(8, 20, 32, 28, 4);

    // Number on jersey
    g.fillStyle(0xFFFFFF, 0.8);
    g.fillRect(16, 28, 16, 12);
    g.fillStyle(bodyColor);
    g.fillRect(18, 29, 12, 10);

    // Arms
    g.fillStyle(bodyColor);
    g.fillRect(2, 22, 8, 20);   // Left arm
    g.fillRect(38, 22, 8, 20);  // Right arm

    // Head
    g.fillStyle(skinColor);
    g.fillRoundedRect(12, 2, 24, 22, 8);

    // Eyes
    g.fillStyle(0x222222);
    g.fillRect(16, 8, 4, 4);
    g.fillRect(28, 8, 4, 4);

    // Cap
    g.fillStyle(darkColor);
    g.fillRect(10, 2, 28, 10);
    g.fillRect(10, 10, 6, 4);  // Brim

    g.generateTexture(key, w, h);
    g.destroy();
  }

  _makeEnemy(key, bodyColor, darkColor, skinColor) {
    const w = 48, h = 66;
    const g = this.make.graphics({ x: 0, y: 0, add: false });

    // Body (hunched look)
    g.fillStyle(bodyColor);
    g.fillRoundedRect(8, 22, 32, 26, 3);

    // Legs
    g.fillStyle(darkColor);
    g.fillRect(10, 44, 12, 20);
    g.fillRect(26, 44, 12, 20);

    // Shoes
    g.fillStyle(0x111111);
    g.fillRect(8, 58, 14, 8);
    g.fillRect(26, 58, 14, 8);

    // Arms (longer, menacing)
    g.fillStyle(bodyColor);
    g.fillRect(0, 24, 10, 24);
    g.fillRect(38, 24, 10, 24);

    // Head
    g.fillStyle(skinColor);
    g.fillRoundedRect(12, 4, 24, 20, 6);

    // Angry eyes
    g.fillStyle(0xFF2200);
    g.fillRect(14, 10, 5, 4);
    g.fillRect(29, 10, 5, 4);
    g.fillStyle(0x000000);
    g.fillRect(16, 11, 3, 3);
    g.fillRect(31, 11, 3, 3);

    // Eyebrows (angry)
    g.fillStyle(darkColor);
    g.fillRect(13, 8, 7, 3);
    g.fillRect(28, 8, 7, 3);

    // Cap
    g.fillStyle(0x111111);
    g.fillRect(10, 2, 28, 10);

    g.generateTexture(key, w, h);
    g.destroy();
  }

  _makeEnemyZ3(key) {
    // Stocky orange cleanup hitter — wider body, no neck, forearm wraps
    const w = 52, h = 66;
    const g = this.make.graphics({ x: 0, y: 0, add: false });

    // Wide body
    g.fillStyle(0x884400);
    g.fillRoundedRect(6, 20, 40, 30, 3);

    // Legs (short, wide)
    g.fillStyle(0x553300);
    g.fillRect(8, 46, 14, 18);
    g.fillRect(30, 46, 14, 18);

    // Shoes
    g.fillStyle(0x111111);
    g.fillRect(6, 58, 16, 8);
    g.fillRect(30, 58, 16, 8);

    // Arms (thick)
    g.fillStyle(0x884400);
    g.fillRect(0, 22, 8, 26);
    g.fillRect(44, 22, 8, 26);

    // Forearm wraps
    g.lineStyle(2, 0xDDAA55, 0.9);
    for (let y = 26; y < 46; y += 5) {
      g.beginPath(); g.moveTo(0, y); g.lineTo(8, y); g.strokePath();
      g.beginPath(); g.moveTo(44, y); g.lineTo(52, y); g.strokePath();
    }

    // Head (no neck — sits right on body)
    g.fillStyle(0xCCBB88);
    g.fillRoundedRect(13, 4, 26, 20, 5);

    // Mean eyes
    g.fillStyle(0xFF4400);
    g.fillRect(15, 9, 6, 4);
    g.fillRect(31, 9, 6, 4);
    g.fillStyle(0x000000);
    g.fillRect(17, 10, 3, 3);
    g.fillRect(33, 10, 3, 3);

    // Brow ridge (extra angry)
    g.fillStyle(0x553300);
    g.fillRect(14, 7, 9, 3);
    g.fillRect(29, 7, 9, 3);

    // Helmet (no brim — intimidating)
    g.fillStyle(0x331100);
    g.fillRect(11, 2, 30, 9);

    g.generateTexture(key, w, h);
    g.destroy();
  }

  _makeBoss(key) {
    const w = 80, h = 90;
    const g = this.make.graphics({ x: 0, y: 0, add: false });

    // Body (large)
    g.fillStyle(0x881111);
    g.fillRoundedRect(10, 28, 60, 44, 5);

    // Legs
    g.fillStyle(0x660000);
    g.fillRect(14, 62, 18, 26);
    g.fillRect(48, 62, 18, 26);

    // Shoes
    g.fillStyle(0x111111);
    g.fillRect(10, 80, 22, 10);
    g.fillRect(48, 80, 22, 10);

    // Arms (huge)
    g.fillStyle(0x881111);
    g.fillRect(0, 30, 14, 30);
    g.fillRect(66, 30, 14, 30);

    // Fists
    g.fillStyle(0x993333);
    g.fillCircle(7, 60, 10);
    g.fillCircle(73, 60, 10);

    // Head
    g.fillStyle(0xCC9977);
    g.fillRoundedRect(18, 4, 44, 30, 10);

    // Scar
    g.lineStyle(2, 0x663311, 1);
    g.beginPath();
    g.moveTo(32, 10);
    g.lineTo(38, 22);
    g.strokePath();

    // Angry eyes
    g.fillStyle(0xFF0000);
    g.fillRect(22, 14, 8, 6);
    g.fillRect(50, 14, 8, 6);
    g.fillStyle(0x000000);
    g.fillRect(24, 15, 4, 4);
    g.fillRect(52, 15, 4, 4);

    // Crown (boss indicator)
    g.fillStyle(0xFFCC00);
    g.fillTriangle(20, 4, 28, -8, 36, 4);
    g.fillTriangle(36, 4, 44, -8, 52, 4);
    g.fillTriangle(52, 4, 60, -8, 68, 4);

    g.generateTexture(key, w, h);
    g.destroy();
  }

  _makeBall(key) {
    const size = 24;
    const g = this.make.graphics({ x: 0, y: 0, add: false });

    // Ball
    g.fillStyle(0xF5F5DC);
    g.fillCircle(size / 2, size / 2, size / 2 - 1);

    // Stitches
    g.lineStyle(1.5, 0xFF3333, 0.9);
    g.beginPath();
    g.arc(size / 2, size / 2, 4, -0.8, 0.8);
    g.strokePath();
    g.beginPath();
    g.arc(size / 2, size / 2, 4, Math.PI - 0.8, Math.PI + 0.8);
    g.strokePath();

    g.generateTexture(key, size, size);
    g.destroy();
  }

  _makeGround(key) {
    const w = 64, h = 32;
    const g = this.make.graphics({ x: 0, y: 0, add: false });
    // Dirt top
    g.fillStyle(0x8B6914);
    g.fillRect(0, 0, w, 8);
    // Grass overlay
    g.fillStyle(0x4A8C20);
    g.fillRect(0, 0, w, 4);
    // Dirt body
    g.fillStyle(0x7A5C10);
    g.fillRect(0, 8, w, h - 8);
    // Texture lines
    g.lineStyle(1, 0x6B4E0E, 0.5);
    for (let y = 12; y < h; y += 8) {
      g.beginPath();
      g.moveTo(0, y);
      g.lineTo(w, y);
      g.strokePath();
    }
    g.generateTexture(key, w, h);
    g.destroy();
  }

  _makeGroundClay(key) {
    // Red clay — baseball infield
    const w = 64, h = 32;
    const g = this.make.graphics({ x: 0, y: 0, add: false });
    g.fillStyle(0xB5490A, 1);
    g.fillRect(0, 0, w, h);
    // Lighter top layer
    g.fillStyle(0xCC5C1E, 1);
    g.fillRect(0, 0, w, 6);
    // Texture lines
    g.lineStyle(1, 0x8B3308, 0.45);
    for (let y = 10; y < h; y += 8) {
      g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.strokePath();
    }
    // Gravel dots
    g.fillStyle(0xAA4400, 0.5);
    for (let i = 0; i < 10; i++) {
      g.fillCircle(4 + i * 6, 18, 1.5);
    }
    g.generateTexture(key, w, h);
    g.destroy();
  }

  _makeGroundGrass(key) {
    // Mowed outfield grass with alternating stripe pattern
    const w = 64, h = 32;
    const g = this.make.graphics({ x: 0, y: 0, add: false });
    g.fillStyle(0x2E7D32, 1);
    g.fillRect(0, 0, w, h);
    // Alternating lighter stripes (mowing lines)
    for (let s = 0; s < w; s += 16) {
      g.fillStyle(0x388E3C, 1);
      g.fillRect(s, 0, 8, h);
    }
    // Dark top edge
    g.fillStyle(0x1B5E20, 1);
    g.fillRect(0, 0, w, 4);
    g.generateTexture(key, w, h);
    g.destroy();
  }

  _makeBleacher(key) {
    const w = 200, h = 120;
    const g = this.make.graphics({ x: 0, y: 0, add: false });
    // Bleacher structure
    g.fillStyle(0x888888);
    for (let row = 0; row < 5; row++) {
      g.fillStyle(row % 2 === 0 ? 0x999999 : 0x777777);
      g.fillRect(0, row * 24, w, 20);
    }
    // Support beams
    g.fillStyle(0x555555);
    for (let col = 0; col < w; col += 40) {
      g.fillRect(col, 0, 5, h);
    }
    g.generateTexture(key, w, h);
    g.destroy();
  }

  _makeFence(key) {
    const w = 32, h = 80;
    const g = this.make.graphics({ x: 0, y: 0, add: false });
    // Fence post
    g.fillStyle(0x888888);
    g.fillRect(12, 0, 8, h);
    // Chain-link pattern
    g.lineStyle(1, 0x999999, 0.8);
    for (let y = 0; y < h; y += 16) {
      g.beginPath();
      g.moveTo(0, y);
      g.lineTo(32, y + 8);
      g.lineTo(0, y + 16);
      g.strokePath();
      g.beginPath();
      g.moveTo(32, y);
      g.lineTo(0, y + 8);
      g.lineTo(32, y + 16);
      g.strokePath();
    }
    g.generateTexture(key, w, h);
    g.destroy();
  }
}
