// Renders a player health bar in the UI scene (fixed to camera / screen space)
class HealthBar {
  constructor(scene, x, y, playerIndex) {
    this.scene = scene;
    this.playerIndex = playerIndex;

    const label = playerIndex === 0 ? 'P1 SLUGGER' : 'P2 PITCHER';
    const accentColor = playerIndex === 0 ? '#4488FF' : '#FF4444';

    // Background panel
    this._bg = scene.add.graphics();
    this._bar = scene.add.graphics();
    this._x = x;
    this._y = y;
    this._width = 220;
    this._height = 18;

    // Player name label
    this._nameText = scene.add.text(x, y - 20, label, {
      fontSize: '13px',
      fill: accentColor,
      fontFamily: 'Arial Black',
      stroke: '#000000',
      strokeThickness: 3,
    }).setScrollFactor(0).setDepth(100);

    this._bg.setScrollFactor(0).setDepth(100);
    this._bar.setScrollFactor(0).setDepth(101);

    // HP text
    this._hpText = scene.add.text(x + this._width + 6, y, '100', {
      fontSize: '12px', fill: '#FFFFFF', fontFamily: 'monospace',
    }).setScrollFactor(0).setDepth(101).setOrigin(0, 0.5);

    this.draw(100, 100);
  }

  draw(currentHP, maxHP) {
    const pct = Math.max(0, currentHP / maxHP);
    const bx = this._x;
    const by = this._y - this._height / 2;
    const bw = this._width;
    const bh = this._height;

    this._bg.clear();
    this._bg.fillStyle(0x111111, 0.85);
    this._bg.fillRoundedRect(bx - 2, by - 2, bw + 4, bh + 4, 4);
    this._bg.lineStyle(1, 0x555555, 0.6);
    this._bg.strokeRoundedRect(bx - 2, by - 2, bw + 4, bh + 4, 4);

    this._bar.clear();
    // Dead zone (gray)
    this._bar.fillStyle(0x333333, 1);
    this._bar.fillRect(bx, by, bw, bh);

    // HP fill
    if (pct > 0) {
      const barColor = pct > 0.5 ? 0x44EE44 : (pct > 0.25 ? 0xFFCC00 : 0xFF2222);
      this._bar.fillStyle(barColor, 1);
      this._bar.fillRect(bx, by, Math.ceil(bw * pct), bh);

      // Shine
      this._bar.fillStyle(0xFFFFFF, 0.15);
      this._bar.fillRect(bx, by, Math.ceil(bw * pct), Math.floor(bh / 2));
    }

    this._hpText.setText(Math.ceil(currentHP));
  }
}
