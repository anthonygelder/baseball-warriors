// Combo counter using Baseball "bases" as milestones
// BASE_MILESTONES is lazily accessed at runtime so CONFIG is guaranteed loaded
function getBaseMilestones() {
  return [
    { count: CONFIG.HOME_RUN,    label: 'HOME RUN!', color: '#FF4400', scale: 2.2 },
    { count: CONFIG.THIRD_BASE,  label: '3rd BASE',  color: '#FF8800', scale: 1.7 },
    { count: CONFIG.SECOND_BASE, label: '2nd BASE',  color: '#FFFF00', scale: 1.5 },
    { count: CONFIG.FIRST_BASE,  label: '1st BASE',  color: '#88FF44', scale: 1.3 },
  ];
}

class ComboCounter {
  constructor(scene, x, y) {
    this.scene = scene;
    this._x = x;
    this._y = y;
    this._combo = 0;
    this._lastMilestone = 0;

    this._label = scene.add.text(x, y, 'COMBO', {
      fontSize: '12px', fill: '#AAAAAA', fontFamily: 'Arial',
    }).setScrollFactor(0).setDepth(100).setOrigin(0.5, 1);

    this._countText = scene.add.text(x, y + 10, '0', {
      fontSize: '36px', fill: '#FFFFFF', fontFamily: 'Arial Black',
      stroke: '#000000', strokeThickness: 5,
    }).setScrollFactor(0).setDepth(100).setOrigin(0.5, 0);

    this._milestoneText = scene.add.text(x, y + 58, '', {
      fontSize: '18px', fill: '#FFD700', fontFamily: 'Arial Black',
      stroke: '#000000', strokeThickness: 4,
    }).setScrollFactor(0).setDepth(101).setOrigin(0.5, 0);

    // Base indicators
    this._bases = [];
    const baseColors = [0x888844, 0x888844, 0x888844, 0x888844];
    const baseLabels = ['1B', '2B', '3B', 'HR'];
    for (let i = 0; i < 4; i++) {
      const bx = x - 46 + i * 32;
      const g = scene.add.graphics().setScrollFactor(0).setDepth(100);
      const t = scene.add.text(bx, y + 88, baseLabels[i], {
        fontSize: '10px', fill: '#666666', fontFamily: 'Arial',
      }).setScrollFactor(0).setDepth(101).setOrigin(0.5, 0);
      this._bases.push({ g, t, lit: false, x: bx, y: y + 80 });
    }

    // Reset timer bar
    this._timerBar = scene.add.graphics().setScrollFactor(0).setDepth(100);
    this._timerBarW = 96;

    this.setCombo(0);
  }

  setCombo(value) {
    this._combo = value;
    this._countText.setText(value > 0 ? `x${value}` : '');

    // Color based on milestone
    let color = '#FFFFFF';
    let scale = 1;
    for (const ms of getBaseMilestones()) {
      if (value >= ms.count) {
        color = ms.color;
        scale = ms.scale;
        break;
      }
    }
    this._countText.setStyle({ fill: color });
    this._countText.setScale(scale);

    // Update base indicators
    const milestones = [CONFIG.FIRST_BASE, CONFIG.SECOND_BASE, CONFIG.THIRD_BASE, CONFIG.HOME_RUN];
    for (let i = 0; i < 4; i++) {
      const lit = value >= milestones[i];
      const b = this._bases[i];
      const baseColors = [0x88FF44, 0xFFFF00, 0xFF8800, 0xFF2200];
      b.g.clear();
      b.g.fillStyle(lit ? baseColors[i] : 0x333333, lit ? 1 : 0.5);
      b.g.fillRect(b.x - 12, b.y, 24, 8);
      b.t.setStyle({ fill: lit ? '#FFFFFF' : '#444444' });

      // Trigger milestone pop
      if (lit && !b.lit) {
        this._showMilestone(i);
        SoundEngine.milestone(i);
      }
      b.lit = lit;
    }

    if (value === 0) {
      this._milestoneText.setText('');
      this._bases.forEach(b => { b.lit = false; });
    }
  }

  _showMilestone(baseIndex) {
    const ms = getBaseMilestones()[3 - baseIndex];
    this._milestoneText.setText(ms.label);
    this._milestoneText.setStyle({ fill: ms.color });
    this._milestoneText.setAlpha(1).setScale(1);

    this.scene.tweens.add({
      targets: this._milestoneText,
      scaleX: ms.scale,
      scaleY: ms.scale,
      duration: 200,
      yoyo: true,
      ease: 'Back.Out',
    });

    this.scene.time.delayedCall(1800, () => {
      this.scene.tweens.add({
        targets: this._milestoneText,
        alpha: 0,
        duration: 400,
      });
    });
  }

  setResetTimer(ratio) {
    this._timerBar.clear();
    if (ratio <= 0 || this._combo === 0) return;

    const bw = this._timerBarW;
    const bh = 3;
    const bx = this._x - bw / 2;
    const by = this._y + 105;

    this._timerBar.fillStyle(0x333333, 0.5);
    this._timerBar.fillRect(bx, by, bw, bh);

    const color = ratio > 0.5 ? 0x44FFAA : (ratio > 0.25 ? 0xFFDD44 : 0xFF4444);
    this._timerBar.fillStyle(color, 0.9);
    this._timerBar.fillRect(bx, by, bw * ratio, bh);
  }

  // Called each frame to decay visibility when combo is 0
  update(delta) {
    if (this._combo === 0) {
      this._countText.setAlpha(Math.max(0, this._countText.alpha - delta * 0.002));
    } else {
      this._countText.setAlpha(1);
    }
  }
}

