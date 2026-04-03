class InputHandler {
  constructor(scene, playerIndex) {
    this.scene = scene;
    this.playerIndex = playerIndex;
    this._setupKeys();
    this._prevUp = false;
    this._prevDash = false;
    this._prevLight = false;
    this._prevHeavy = false;
    this._prevThrow = false;
  }

  _setupKeys() {
    const kb = this.scene.input.keyboard;
    const KC = Phaser.Input.Keyboard.KeyCodes;

    if (this.playerIndex === 0) {
      // Player 1: WASD + J (light) K (heavy) L (throw)
      this.keys = {
        left:   kb.addKey(KC.A),
        right:  kb.addKey(KC.D),
        up:     kb.addKey(KC.W),
        dash:   kb.addKey(KC.Q),
        light:  kb.addKey(KC.J),
        heavy:  kb.addKey(KC.K),
        throw:  kb.addKey(KC.L),
      };
    } else {
      // Player 2: Arrow keys + numpad 1/2/3 or U/I/O
      this.keys = {
        left:   kb.addKey(KC.LEFT),
        right:  kb.addKey(KC.RIGHT),
        up:     kb.addKey(KC.UP),
        dash:   kb.addKey(KC.FORWARD_SLASH),
        light:  kb.addKey(KC.U),
        heavy:  kb.addKey(KC.I),
        throw:  kb.addKey(KC.O),
      };
    }
  }

  update() {
    // Update edge-detection booleans
    const k = this.keys;
    this._justUp    = k.up.isDown    && !this._prevUp;
    this._justDash  = k.dash.isDown  && !this._prevDash;
    this._justLight = k.light.isDown && !this._prevLight;
    this._justHeavy = k.heavy.isDown && !this._prevHeavy;
    this._justThrow = k.throw.isDown && !this._prevThrow;

    this._prevUp    = k.up.isDown;
    this._prevDash  = k.dash.isDown;
    this._prevLight = k.light.isDown;
    this._prevHeavy = k.heavy.isDown;
    this._prevThrow = k.throw.isDown;
  }

  get left()       { return this.keys.left.isDown; }
  get right()      { return this.keys.right.isDown; }
  get jumpPressed(){ return this._justUp; }
  get dashPressed(){ return this._justDash; }
  get lightAttack(){ return this._justLight; }
  get heavyAttack(){ return this._justHeavy; }
  get throwBall()  { return this._justThrow; }
}
