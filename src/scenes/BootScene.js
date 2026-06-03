class BootScene extends Phaser.Scene {
  constructor() {
    super({ key: 'BootScene' });
  }

  preload() {
    this.load.image('moose_raw', 'src/playable_character_moose_assets.png');
  }

  create() {
    // ── Moose sprite sheet (P1) ───────────────────────────────────────────────
    this._processMooseSprite();

    // ── Player 2 texture (Bear Catcher) ──────────────────────────────────────
    this._makeBearCatcher('player2');

    // ── Enemy textures ────────────────────────────────────────────────────────
    this._makeBenchWarmer('enemy');
    this._makeSlugger('enemy_z2');
    this._makeCleanupHitter('enemy_z3');

    // ── Boss texture ──────────────────────────────────────────────────────────
    this._makeBoss('boss');

    // ── Ball texture ──────────────────────────────────────────────────────────
    this._makeBall('ball');

    // ── Ground / platform tiles ───────────────────────────────────────────────
    this._makeGround('ground');

    // ── Background elements ───────────────────────────────────────────────────
    this._makeBleacher('bleacher');
    this._makeFence('fence');

    // ── Level-specific ground tiles ───────────────────────────────────────────
    this._makeGroundClay('ground_clay');
    this._makeGroundGrass('ground_grass');

    // Keep legacy player1 texture for any fallback references
    this._makeLegacyPlayer1('player1');

    this.scene.start('TitleScene');
  }

  // ── Moose sprite sheet processing ─────────────────────────────────────────

  _processMooseSprite() {
    const rawTex = this.textures.get('moose_raw');
    const srcImg = rawTex.getSourceImage();

    const W = srcImg.width, H = srcImg.height;
    const canvas = document.createElement('canvas');
    canvas.width  = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(srcImg, 0, 0);

    const imageData = ctx.getImageData(0, 0, W, H);
    const data = imageData.data;

    // Sample background color from a spot known to be solid BG (skip dark navy header)
    const sampleIdx = (70 * W + 10) * 4;
    const bgR = data[sampleIdx], bgG = data[sampleIdx + 1], bgB = data[sampleIdx + 2];
    console.log('[Moose] BG sample (70,10):', bgR, bgG, bgB);

    // Flood-fill chromakey from all image edges — only removes connected background,
    // preserving any interior pixels that happen to match the BG color
    const TOLERANCE = 32;
    const visited = new Uint8Array(W * H);
    const queue = new Int32Array(W * H);
    let qHead = 0, qTail = 0;

    const isBG = (pi) => {
      const i = pi * 4;
      return data[i + 3] > 10 &&
             Math.abs(data[i]     - bgR) <= TOLERANCE &&
             Math.abs(data[i + 1] - bgG) <= TOLERANCE &&
             Math.abs(data[i + 2] - bgB) <= TOLERANCE;
    };

    const enqueue = (pi) => {
      if (!visited[pi] && isBG(pi)) { visited[pi] = 1; queue[qTail++] = pi; }
    };

    for (let x = 0; x < W; x++) { enqueue(x); enqueue((H - 1) * W + x); }
    for (let y = 0; y < H; y++) { enqueue(y * W); enqueue(y * W + W - 1); }

    while (qHead < qTail) {
      const pi = queue[qHead++];
      data[pi * 4 + 3] = 0;
      const x = pi % W, y = (pi / W) | 0;
      if (x > 0)     enqueue(pi - 1);
      if (x < W - 1) enqueue(pi + 1);
      if (y > 0)     enqueue(pi - W);
      if (y < H - 1) enqueue(pi + W);
    }

    // Always erase the dark navy header (y < 65)
    for (let y = 0; y < 65; y++)
      for (let x = 0; x < W; x++)
        data[(y * W + x) * 4 + 3] = 0;

    ctx.putImageData(imageData, 0, 0);
    this.textures.addCanvas('moose', canvas);

    // Frame layout (from pixel-density analysis of the sheet)
    const tex = this.textures.get('moose');
    const FW  = 106;

    for (let i = 0; i < 4; i++) tex.add(`idle_${i}`,   0, 300 + i * FW, 62,  FW, 186);
    for (let i = 0; i < 8; i++) tex.add(`walk_${i}`,   0, 137 + i * FW, 260, FW, 194);
    for (let i = 0; i < 4; i++) tex.add(`attack_${i}`, 0, 137 + i * FW, 535, FW, 178);
    for (let i = 0; i < 3; i++) tex.add(`block_${i}`,  0, 650 + i * FW, 535, FW, 178);

    // Count opaque pixels per frame to verify coordinates
    const countOpaque = (fx, fy, fw, fh) => {
      let n = 0;
      for (let py = fy; py < fy + fh; py++)
        for (let px = fx; px < fx + fw; px++)
          if (data[(py * W + px) * 4 + 3] > 64) n++;
      return n;
    };
    console.log('[Moose] idle_0  opaque px:', countOpaque(300, 62,  FW, 186));
    console.log('[Moose] walk_0  opaque px:', countOpaque(137, 260, FW, 194));
    console.log('[Moose] atk_0   opaque px:', countOpaque(137, 535, FW, 178));
    console.log('[Moose] block_0 opaque px:', countOpaque(650, 535, FW, 178));

    // Diagnostic overlay — shows processed sheet with frame outlines
    // Click to dismiss. Remove _addMooseDebugOverlay call once coords look right.
    this._addMooseDebugOverlay(canvas, FW);

    const buildFrames = (prefix, count) =>
      Array.from({ length: count }, (_, i) => ({ key: 'moose', frame: `${prefix}${i}` }));

    this.anims.create({ key: 'moose-idle',   frames: buildFrames('idle_',   4), frameRate: 4,  repeat: -1 });
    this.anims.create({ key: 'moose-walk',   frames: buildFrames('walk_',   8), frameRate: 9,  repeat: -1 });
    this.anims.create({ key: 'moose-attack', frames: buildFrames('attack_', 4), frameRate: 12, repeat: 0  });
    this.anims.create({ key: 'moose-block',  frames: buildFrames('block_',  3), frameRate: 8,  repeat: 0  });
  }

  _addMooseDebugOverlay(canvas, FW) {
    const sc = 512 / 1024;
    const dbg = document.createElement('canvas');
    dbg.width = 512; dbg.height = 512;
    dbg.style.cssText = 'position:fixed;top:0;right:0;z-index:9999;border:2px solid red;' +
      'background:#333;cursor:pointer;opacity:0.92;';
    dbg.title = 'Moose texture debug — click to hide';
    dbg.onclick = () => dbg.remove();
    const dc = dbg.getContext('2d');
    // Draw the processed sheet (transparent parts show as #333)
    dc.drawImage(canvas, 0, 0, canvas.width, canvas.height, 0, 0, 512, 512);
    // Frame outlines
    const frames = [
      { label: 'IDLE', color: '#FFFF00', x: 300, y: 62,  w: FW, h: 186, count: 4 },
      { label: 'WALK', color: '#00FFFF', x: 137, y: 260, w: FW, h: 194, count: 8 },
      { label: 'ATK',  color: '#00FF00', x: 137, y: 535, w: FW, h: 178, count: 4 },
      { label: 'BLK',  color: '#FF8800', x: 650, y: 535, w: FW, h: 178, count: 3 },
    ];
    dc.font = '8px monospace';
    for (const fr of frames) {
      dc.strokeStyle = fr.color; dc.lineWidth = 1.5;
      dc.fillStyle = fr.color;
      for (let i = 0; i < fr.count; i++) {
        dc.strokeRect((fr.x + i * fr.w) * sc, fr.y * sc, fr.w * sc, fr.h * sc);
        dc.fillText(`${fr.label}${i}`, (fr.x + i * fr.w + 2) * sc, (fr.y + 10) * sc);
      }
    }
    dc.fillStyle = '#FFF'; dc.font = '9px monospace';
    dc.fillText('IDLE=ylw WALK=cyn ATK=grn BLK=org  [click to close]', 3, 508);
    document.body.appendChild(dbg);
  }


  _makeBearCatcher(key) {
    const W = 52, H = 72;
    const g = this.make.graphics({ x: 0, y: 0, add: false });

    // Shadow
    g.fillStyle(0x000000, 0.25);
    g.fillEllipse(W / 2, H - 2, 42, 10);

    // Cleats / shoes
    g.fillStyle(0x111111);
    g.fillRect(6, 60, 16, 10);
    g.fillRect(30, 60, 16, 10);
    // Cleat spikes
    g.fillStyle(0x333333);
    for (let cx = 8; cx <= 20; cx += 4) g.fillRect(cx, 68, 2, 4);
    for (let cx = 32; cx <= 44; cx += 4) g.fillRect(cx, 68, 2, 4);

    // Legs / pants (gray pinstripe)
    g.fillStyle(0xCCCCCC);
    g.fillRect(9, 44, 14, 20);
    g.fillRect(29, 44, 14, 20);
    // Pinstripes
    g.fillStyle(0xAAAAAA);
    for (let s = 0; s < 3; s++) {
      g.fillRect(11 + s * 4, 44, 1, 20);
      g.fillRect(31 + s * 4, 44, 1, 20);
    }

    // Chest protector (dark gray, padded look)
    g.fillStyle(0x444455);
    g.fillRoundedRect(7, 22, 38, 26, 5);
    // Padding ridges
    g.fillStyle(0x555566);
    g.fillRoundedRect(9, 24, 34, 8, 3);
    g.fillRoundedRect(9, 33, 34, 8, 3);

    // Arms
    g.fillStyle(0xCC2222);
    g.fillRect(0, 24, 8, 22);  // left arm
    g.fillRect(44, 24, 8, 22); // right arm

    // Shin guards (on legs)
    g.fillStyle(0x555566);
    g.fillRect(7, 50, 6, 14);
    g.fillRect(39, 50, 6, 14);

    // Bear head (round, slightly larger)
    g.fillStyle(0xBB8855);
    g.fillCircle(W / 2, 12, 14);
    // Bear ears (round)
    g.fillCircle(13, 4, 6);
    g.fillCircle(39, 4, 6);
    g.fillStyle(0xCC9966);
    g.fillCircle(13, 4, 3);
    g.fillCircle(39, 4, 3);

    // Catcher mask (face guard)
    g.fillStyle(0x333344);
    g.fillRoundedRect(13, 8, 26, 18, 4);
    // Mask bars
    g.fillStyle(0x222233);
    for (let bar = 0; bar < 4; bar++) {
      g.fillRect(13, 10 + bar * 4, 26, 2);
    }
    // Mask side clips
    g.fillStyle(0x444455);
    g.fillRect(10, 10, 4, 14);
    g.fillRect(38, 10, 4, 14);

    // Bear eyes (visible through mask bars)
    g.fillStyle(0xFFAA00);
    g.fillRect(18, 13, 5, 4);
    g.fillRect(29, 13, 5, 4);
    g.fillStyle(0x000000);
    g.fillRect(20, 14, 3, 3);
    g.fillRect(31, 14, 3, 3);

    // Jersey number on arm
    g.fillStyle(0xFFFFFF, 0.9);
    g.fillRect(1, 27, 6, 8);

    g.generateTexture(key, W, H);
    g.destroy();
  }

  // ── Enemy textures ─────────────────────────────────────────────────────────

  _makeBenchWarmer(key) {
    // Zone 1 — scrawny green-uniformed rookie
    const W = 46, H = 68;
    const g = this.make.graphics({ x: 0, y: 0, add: false });

    // Shadow
    g.fillStyle(0x000000, 0.2);
    g.fillEllipse(W / 2, H - 2, 36, 8);

    // Shoes
    g.fillStyle(0x222211);
    g.fillRect(6, 58, 14, 9);
    g.fillRect(26, 58, 14, 9);

    // Pants (gray with green stripe)
    g.fillStyle(0xBBBBAA);
    g.fillRect(8, 42, 13, 20);
    g.fillRect(25, 42, 13, 20);
    g.fillStyle(0x336633);
    g.fillRect(8, 42, 3, 20);
    g.fillRect(25, 42, 3, 20);

    // Jersey (worn green, number)
    g.fillStyle(0x335533);
    g.fillRoundedRect(7, 20, 32, 26, 3);
    g.fillStyle(0x224422);
    g.fillRect(7, 20, 32, 4); // collar
    g.fillStyle(0xCCDDCC, 0.7);
    g.fillRect(16, 26, 14, 12); // number area
    g.fillStyle(0x335533);
    g.fillRect(18, 27, 10, 10); // number background
    // Worn number "27"
    g.fillStyle(0xCCDDCC, 0.8);
    g.fillRect(19, 28, 3, 8);
    g.fillRect(22, 28, 3, 3);
    g.fillRect(22, 33, 3, 3);

    // Skinny arms
    g.fillStyle(0x335533);
    g.fillRect(1, 22, 7, 18);
    g.fillRect(38, 22, 7, 18);

    // Gloves (worn brown)
    g.fillStyle(0x775533);
    g.fillRect(0, 36, 8, 8);
    g.fillRect(38, 36, 8, 8);

    // Head (slightly small, nervous look)
    g.fillStyle(0xCCBB88);
    g.fillRoundedRect(11, 2, 24, 20, 7);

    // Cap (green, tilted)
    g.fillStyle(0x224422);
    g.fillRect(9, 2, 28, 9);
    g.fillRect(9, 9, 6, 4);   // brim
    // Cap button
    g.fillStyle(0xFFFFFF, 0.5);
    g.fillRect(21, 2, 4, 3);

    // Nervous eyes (wide)
    g.fillStyle(0xFFFFFF, 0.9);
    g.fillRect(14, 10, 6, 5);
    g.fillRect(26, 10, 6, 5);
    g.fillStyle(0x2244AA);
    g.fillRect(16, 11, 3, 3);
    g.fillRect(28, 11, 3, 3);
    // Pupils
    g.fillStyle(0x000000);
    g.fillRect(17, 12, 2, 2);
    g.fillRect(29, 12, 2, 2);
    // Nervous sweat drop
    g.fillStyle(0x88BBDD, 0.7);
    g.fillRect(35, 8, 3, 5);

    g.generateTexture(key, W, H);
    g.destroy();
  }

  _makeSlugger(key) {
    // Zone 2 — muscular purple slugger
    const W = 50, H = 70;
    const g = this.make.graphics({ x: 0, y: 0, add: false });

    // Shadow
    g.fillStyle(0x000000, 0.25);
    g.fillEllipse(W / 2, H - 2, 40, 10);

    // Spikes / shoes
    g.fillStyle(0x1A0030);
    g.fillRect(6, 59, 16, 10);
    g.fillRect(28, 59, 16, 10);

    // Pants (dark gray, muscular legs)
    g.fillStyle(0x444444);
    g.fillRect(7, 42, 16, 22);
    g.fillRect(27, 42, 16, 22);
    // Muscle lines
    g.lineStyle(1, 0x555555, 0.6);
    g.beginPath(); g.moveTo(13, 44); g.lineTo(10, 62); g.strokePath();
    g.beginPath(); g.moveTo(37, 44); g.lineTo(40, 62); g.strokePath();

    // Jersey (dark purple pinstripe)
    g.fillStyle(0x442255);
    g.fillRoundedRect(6, 19, 38, 27, 4);
    // Pinstripes
    g.fillStyle(0x553366, 0.7);
    for (let s = 0; s < 4; s++) g.fillRect(9 + s * 8, 19, 2, 27);
    // "S" on jersey
    g.fillStyle(0xFFDD44, 0.9);
    g.fillRect(20, 24, 10, 2);
    g.fillRect(20, 28, 10, 2);
    g.fillRect(20, 32, 10, 2);
    g.fillRect(20, 24, 2, 6);
    g.fillRect(28, 28, 2, 6);

    // Thick arms
    g.fillStyle(0x442255);
    g.fillRect(0, 21, 8, 24);
    g.fillRect(42, 21, 8, 24);
    // Forearm wraps
    g.lineStyle(2, 0x7755AA, 0.8);
    for (let y = 28; y < 42; y += 4) {
      g.beginPath(); g.moveTo(0, y); g.lineTo(8, y); g.strokePath();
      g.beginPath(); g.moveTo(42, y); g.lineTo(50, y); g.strokePath();
    }

    // Big head
    g.fillStyle(0x995533);
    g.fillRoundedRect(10, 2, 30, 22, 8);
    // Jawline (heavy)
    g.fillStyle(0x884422);
    g.fillRect(10, 18, 30, 6);

    // War paint / stripe
    g.fillStyle(0x220088, 0.6);
    g.fillRect(11, 8, 28, 5);

    // Angry eyes (slanted)
    g.fillStyle(0xFF3300);
    g.fillRect(13, 9, 8, 5);
    g.fillRect(29, 9, 8, 5);
    g.fillStyle(0x000000);
    g.fillRect(16, 10, 4, 4);
    g.fillRect(31, 10, 4, 4);
    // Eye gleam
    g.fillStyle(0xFFFFFF, 0.8);
    g.fillRect(16, 10, 1, 2);
    g.fillRect(31, 10, 1, 2);
    // Heavy brow
    g.fillStyle(0x331100);
    g.fillRect(12, 7, 10, 3);
    g.fillRect(28, 7, 10, 3);

    // Batting helmet
    g.fillStyle(0x220044);
    g.fillRect(8, 1, 34, 11);
    g.fillRect(8, 10, 8, 5);  // ear flap
    // Helmet ridge
    g.fillStyle(0x331155);
    g.fillRect(8, 1, 34, 4);

    g.generateTexture(key, W, H);
    g.destroy();
  }

  _makeCleanupHitter(key) {
    // Zone 3 — massive orange cleanup hitter with forearm wraps and batting helmet
    const W = 56, H = 72;
    const g = this.make.graphics({ x: 0, y: 0, add: false });

    // Shadow
    g.fillStyle(0x000000, 0.3);
    g.fillEllipse(W / 2, H - 2, 50, 12);

    // Heavy boots
    g.fillStyle(0x221100);
    g.fillRect(5, 60, 18, 12);
    g.fillRect(33, 60, 18, 12);
    g.fillStyle(0x332200);
    g.fillRect(5, 60, 18, 5);
    g.fillRect(33, 60, 18, 5);

    // Wide legs / pants
    g.fillStyle(0x553300);
    g.fillRect(6, 44, 18, 22);
    g.fillRect(32, 44, 18, 22);

    // Barrel chest / jersey
    g.fillStyle(0x884400);
    g.fillRoundedRect(4, 20, 48, 30, 4);
    // Belly bulge
    g.fillStyle(0x995511);
    g.fillRoundedRect(8, 28, 40, 16, 6);
    // Jersey details
    g.lineStyle(2, 0x773300, 0.5);
    g.beginPath(); g.moveTo(4, 30); g.lineTo(52, 30); g.strokePath();
    g.beginPath(); g.moveTo(4, 38); g.lineTo(52, 38); g.strokePath();

    // Massive arms
    g.fillStyle(0x884400);
    g.fillRect(0, 22, 6, 28);
    g.fillRect(50, 22, 6, 28);
    // Forearm wraps (intimidating)
    g.lineStyle(3, 0xDDAA55, 0.9);
    for (let y = 26; y < 48; y += 5) {
      g.beginPath(); g.moveTo(0, y); g.lineTo(6, y); g.strokePath();
      g.beginPath(); g.moveTo(50, y); g.lineTo(56, y); g.strokePath();
    }
    // Fists
    g.fillStyle(0x995522);
    g.fillCircle(3, 50, 5);
    g.fillCircle(53, 50, 5);

    // Neck (thick, no-neck look)
    g.fillStyle(0xCCBB88);
    g.fillRect(20, 14, 16, 8);

    // Massive head
    g.fillStyle(0xCCBB88);
    g.fillRoundedRect(12, 2, 32, 16, 5);

    // Mean eyes (very angry)
    g.fillStyle(0xFF4400);
    g.fillRect(15, 7, 8, 6);
    g.fillRect(33, 7, 8, 6);
    g.fillStyle(0x000000);
    g.fillRect(17, 8, 5, 4);
    g.fillRect(35, 8, 5, 4);
    // Gleam
    g.fillStyle(0xFFFFFF, 0.6);
    g.fillRect(17, 8, 1, 2);
    g.fillRect(35, 8, 1, 2);
    // Ridge brow (huge)
    g.fillStyle(0x553300);
    g.fillRect(13, 5, 12, 4);
    g.fillRect(31, 5, 12, 4);
    // Nose (flat, wide)
    g.fillStyle(0xBBAA77);
    g.fillRect(24, 10, 8, 4);

    // Intimidating helmet (no brim, scratched)
    g.fillStyle(0x331100);
    g.fillRect(10, 1, 36, 8);
    g.fillStyle(0x441500);
    g.fillRect(10, 1, 36, 4);
    // Scratch marks on helmet
    g.lineStyle(1, 0x221000, 0.6);
    g.beginPath(); g.moveTo(15, 2); g.lineTo(20, 6); g.strokePath();
    g.beginPath(); g.moveTo(36, 3); g.lineTo(40, 7); g.strokePath();

    g.generateTexture(key, W, H);
    g.destroy();
  }

  _makeBoss(key) {
    const W = 80, H = 96;
    const g = this.make.graphics({ x: 0, y: 0, add: false });

    // Shadow
    g.fillStyle(0x000000, 0.35);
    g.fillEllipse(W / 2, H - 2, 70, 16);

    // Heavy boots
    g.fillStyle(0x110011);
    g.fillRect(8, 80, 22, 14);
    g.fillRect(50, 80, 22, 14);
    // Boot buckles
    g.fillStyle(0x886600);
    g.fillRect(12, 82, 8, 4);
    g.fillRect(54, 82, 8, 4);

    // Legs (thick)
    g.fillStyle(0x660000);
    g.fillRect(10, 62, 20, 22);
    g.fillRect(50, 62, 20, 22);
    // Knee guards
    g.fillStyle(0x440000);
    g.fillRect(9, 70, 22, 10);
    g.fillRect(49, 70, 22, 10);

    // Massive body
    g.fillStyle(0x881111);
    g.fillRoundedRect(8, 26, 64, 42, 6);
    // Chest plate
    g.fillStyle(0x660000);
    g.fillRoundedRect(12, 28, 56, 26, 4);
    // Plate ridges
    g.fillStyle(0x770000);
    g.fillRect(12, 34, 56, 4);
    g.fillRect(12, 42, 56, 4);
    // "BOSS" lettering
    g.fillStyle(0xFF4400, 0.9);
    g.fillRect(22, 30, 36, 2);
    g.fillRect(22, 50, 36, 2);

    // Huge arms
    g.fillStyle(0x881111);
    g.fillRect(0, 28, 10, 34);
    g.fillRect(70, 28, 10, 34);
    // Shoulder pads
    g.fillStyle(0xAA1111);
    g.fillRoundedRect(0, 26, 14, 16, 3);
    g.fillRoundedRect(66, 26, 14, 16, 3);
    // Forearm wraps
    g.lineStyle(3, 0xFF6600, 0.7);
    for (let y = 42; y < 60; y += 5) {
      g.beginPath(); g.moveTo(0, y); g.lineTo(10, y); g.strokePath();
      g.beginPath(); g.moveTo(70, y); g.lineTo(80, y); g.strokePath();
    }
    // Spiked fists
    g.fillStyle(0xCC2222);
    g.fillCircle(5, 62, 10);
    g.fillCircle(75, 62, 10);
    // Spikes
    g.fillStyle(0x886600);
    g.fillTriangle(0, 55, -5, 48, 5, 48);
    g.fillTriangle(0, 68, -5, 75, 5, 75);
    g.fillTriangle(75, 55, 70, 48, 80, 48);
    g.fillTriangle(75, 68, 70, 75, 80, 75);

    // Thick neck
    g.fillStyle(0xCC9977);
    g.fillRect(30, 16, 20, 12);

    // Boss head
    g.fillStyle(0xCC9977);
    g.fillRoundedRect(16, 2, 48, 26, 10);
    // Jaw (heavy)
    g.fillStyle(0xBB8866);
    g.fillRect(16, 20, 48, 8);

    // Scar
    g.lineStyle(2, 0x663311, 1);
    g.beginPath(); g.moveTo(30, 6); g.lineTo(38, 22); g.strokePath();

    // Angry eyes (glowing)
    g.fillStyle(0xFF0000);
    g.fillRect(20, 10, 12, 8);
    g.fillRect(48, 10, 12, 8);
    g.fillStyle(0x000000);
    g.fillRect(22, 11, 7, 6);
    g.fillRect(50, 11, 7, 6);
    // Gleam
    g.fillStyle(0xFFFF00, 0.8);
    g.fillRect(23, 12, 2, 2);
    g.fillRect(51, 12, 2, 2);
    // Heavy brows
    g.fillStyle(0x440000);
    g.fillRect(18, 8, 16, 4);
    g.fillRect(46, 8, 16, 4);
    // Menacing nose
    g.fillStyle(0xBB8866);
    g.fillRect(34, 16, 12, 5);

    // Crown with spikes (boss indicator)
    g.fillStyle(0xFFCC00);
    g.fillRect(18, 2, 44, 6);
    g.fillTriangle(22, 2, 26, -8, 30, 2);
    g.fillTriangle(36, 2, 40, -10, 44, 2);
    g.fillTriangle(50, 2, 54, -8, 58, 2);
    // Crown jewels
    g.fillStyle(0xFF2200);
    g.fillCircle(28, 2, 3);
    g.fillStyle(0x0044FF);
    g.fillCircle(40, 2, 4);
    g.fillStyle(0xFF2200);
    g.fillCircle(52, 2, 3);

    g.generateTexture(key, W, H);
    g.destroy();
  }

  _makeBall(key) {
    const size = 24;
    const g = this.make.graphics({ x: 0, y: 0, add: false });
    // Shadow
    g.fillStyle(0x000000, 0.2);
    g.fillEllipse(size / 2 + 2, size / 2 + 3, 18, 10);
    // Ball
    g.fillStyle(0xF5F5DC);
    g.fillCircle(size / 2, size / 2, size / 2 - 1);
    // Shading
    g.fillStyle(0xDDDDB8, 0.5);
    g.fillCircle(size / 2 + 2, size / 2 + 2, size / 2 - 4);
    // Highlight
    g.fillStyle(0xFFFFFF, 0.7);
    g.fillCircle(size / 2 - 3, size / 2 - 3, 3);
    // Stitches
    g.lineStyle(1.5, 0xFF3333, 0.9);
    g.beginPath(); g.arc(size / 2, size / 2, 4, -0.8, 0.8); g.strokePath();
    g.beginPath(); g.arc(size / 2, size / 2, 4, Math.PI - 0.8, Math.PI + 0.8); g.strokePath();
    g.lineStyle(1, 0xFF3333, 0.6);
    for (let i = -0.6; i <= 0.6; i += 0.3) {
      g.beginPath(); g.arc(size / 2, size / 2, 3, i - 0.1, i + 0.1); g.strokePath();
    }
    g.generateTexture(key, size, size);
    g.destroy();
  }

  _makeGround(key) {
    const W = 64, H = 32;
    const g = this.make.graphics({ x: 0, y: 0, add: false });
    // Grass
    g.fillStyle(0x4A8C20); g.fillRect(0, 0, W, 5);
    g.fillStyle(0x3D7B18); g.fillRect(0, 0, W, 2);
    // Grass blades
    g.fillStyle(0x56A028);
    for (let x = 0; x < W; x += 6) g.fillRect(x, 1, 2, 3);
    // Dirt
    g.fillStyle(0x8B6914); g.fillRect(0, 5, W, H - 5);
    g.fillStyle(0x7A5C10); g.fillRect(0, 9, W, H - 9);
    // Texture lines
    g.lineStyle(1, 0x6B4E0E, 0.5);
    for (let y = 13; y < H; y += 8) {
      g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.strokePath();
    }
    // Pebbles
    g.fillStyle(0x6B4E0E, 0.6);
    for (let i = 0; i < 8; i++) g.fillCircle(4 + i * 8, 18, 1.5);
    g.generateTexture(key, W, H);
    g.destroy();
  }

  _makeGroundClay(key) {
    const W = 64, H = 32;
    const g = this.make.graphics({ x: 0, y: 0, add: false });
    g.fillStyle(0xB5490A); g.fillRect(0, 0, W, H);
    g.fillStyle(0xCC5C1E); g.fillRect(0, 0, W, 5);
    g.fillStyle(0xC45518); g.fillRect(0, 2, W, 2);
    // Texture lines
    g.lineStyle(1, 0x8B3308, 0.4);
    for (let y = 9; y < H; y += 8) {
      g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.strokePath();
    }
    // Gravel
    g.fillStyle(0xAA4400, 0.5);
    for (let i = 0; i < 10; i++) g.fillCircle(4 + i * 6, 18, 1.5);
    g.fillStyle(0xCC6622, 0.3);
    for (let i = 0; i < 6; i++) g.fillCircle(6 + i * 10, 24, 2);
    g.generateTexture(key, W, H);
    g.destroy();
  }

  _makeGroundGrass(key) {
    const W = 64, H = 32;
    const g = this.make.graphics({ x: 0, y: 0, add: false });
    g.fillStyle(0x2E7D32); g.fillRect(0, 0, W, H);
    // Mowing stripes
    for (let s = 0; s < W; s += 16) {
      g.fillStyle(0x388E3C); g.fillRect(s, 0, 8, H);
    }
    g.fillStyle(0x1B5E20); g.fillRect(0, 0, W, 3);
    // Grass detail blades
    g.fillStyle(0x4CAF50, 0.4);
    for (let x = 2; x < W; x += 5) g.fillRect(x, 0, 1, 4);
    g.generateTexture(key, W, H);
    g.destroy();
  }

  _makeBleacher(key) {
    const W = 200, H = 120;
    const g = this.make.graphics({ x: 0, y: 0, add: false });
    // Rows
    for (let row = 0; row < 5; row++) {
      g.fillStyle(row % 2 === 0 ? 0x999999 : 0x777777);
      g.fillRect(0, row * 24, W, 20);
      // Row edge
      g.fillStyle(0x555555);
      g.fillRect(0, row * 24 + 20, W, 4);
    }
    // Support beams
    g.fillStyle(0x555555);
    for (let col = 0; col < W; col += 40) g.fillRect(col, 0, 5, H);
    // Spectators (dots)
    g.fillStyle(0xFF6655, 0.4);
    for (let r = 0; r < 5; r++) for (let c = 8; c < W; c += 18) g.fillCircle(c, r * 24 + 10, 5);
    g.generateTexture(key, W, H);
    g.destroy();
  }

  _makeFence(key) {
    const W = 32, H = 80;
    const g = this.make.graphics({ x: 0, y: 0, add: false });
    // Post
    g.fillStyle(0x888888); g.fillRect(12, 0, 8, H);
    g.fillStyle(0xAAAAAA); g.fillRect(13, 0, 3, H);
    // Chain-link
    g.lineStyle(1, 0x999999, 0.8);
    for (let y = 0; y < H; y += 16) {
      g.beginPath(); g.moveTo(0, y); g.lineTo(32, y + 8); g.lineTo(0, y + 16); g.strokePath();
      g.beginPath(); g.moveTo(32, y); g.lineTo(0, y + 8); g.lineTo(32, y + 16); g.strokePath();
    }
    // Top wire
    g.fillStyle(0xAAAAAA); g.fillRect(0, 0, W, 3);
    g.generateTexture(key, W, H);
    g.destroy();
  }

  _makeLegacyPlayer1(key) {
    // Kept for any potential fallback reference
    const W = 48, H = 66;
    const g = this.make.graphics({ x: 0, y: 0, add: false });
    g.fillStyle(0x2255DD); g.fillRoundedRect(8, 20, 32, 28, 4);
    g.fillStyle(0x1133AA); g.fillRect(10, 42, 12, 22); g.fillRect(26, 42, 12, 22);
    g.fillStyle(0x222222); g.fillRect(8, 58, 14, 8); g.fillRect(26, 58, 14, 8);
    g.fillStyle(0xFFCCAA); g.fillRoundedRect(12, 2, 24, 22, 8);
    g.fillStyle(0x222222); g.fillRect(16, 8, 4, 4); g.fillRect(28, 8, 4, 4);
    g.fillStyle(0x1133AA); g.fillRect(10, 2, 28, 10); g.fillRect(10, 10, 6, 4);
    g.generateTexture(key, W, H);
    g.destroy();
  }
}
