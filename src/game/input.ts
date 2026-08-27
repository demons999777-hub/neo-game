/**
 * Unified tight input: keyboard (arrows / WASD / space) + pointer drag & tap for touch.
 * - Drag horizontally to steer (relative to touch start).
 * - Quick tap (small, short press) to jump.
 * - Jump has a buffer so presses just before landing still register.
 */

export class GameInput {
  /** -1..1 steering axis, smoothed by the engine. */
  axis = 0;

  private keys = new Set<string>();
  private jumpStamp = -Infinity; // performance.now() of last jump press
  private pointerId: number | null = null;
  private startX = 0;
  private startT = 0;
  private moved = false;
  private dead = false;

  private onKeyDown = (e: KeyboardEvent) => {
    const k = e.key.toLowerCase();
    if (["arrowleft", "arrowright", "arrowup", "arrowdown", " "].includes(k)) e.preventDefault();
    if (e.repeat) return;
    this.keys.add(k);
    if (k === " " || k === "arrowup" || k === "w") this.pressJump();
    this.recomputeAxis();
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.key.toLowerCase());
    this.recomputeAxis();
  };

  private onPointerDown = (e: PointerEvent) => {
    if (this.dead || this.pointerId !== null || !e.isPrimary) return;
    this.pointerId = e.pointerId;
    this.startX = e.clientX;
    this.startT = performance.now();
    this.moved = false;
  };

  private onPointerMove = (e: PointerEvent) => {
    if (e.pointerId !== this.pointerId) return;
    const dx = e.clientX - this.startX;
    if (Math.abs(dx) > 10) this.moved = true;
    this.axis = Math.max(-1, Math.min(1, dx / 72));
  };

  private onPointerUp = (e: PointerEvent) => {
    if (e.pointerId !== this.pointerId) return;
    this.pointerId = null;
    const dt = performance.now() - this.startT;
    const dx = Math.abs(e.clientX - this.startX);
    if (this.moved === false && dx < 14 && dt < 260) this.pressJump();
    this.axis = 0;
  };

  private recomputeAxis() {
    const left = this.keys.has("arrowleft") || this.keys.has("a");
    const right = this.keys.has("arrowright") || this.keys.has("d");
    // touch steering wins while a pointer is down
    if (this.pointerId === null) this.axis = (right ? 1 : 0) - (left ? 1 : 0);
  }

  attach(el: HTMLElement) {
    window.addEventListener("keydown", this.onKeyDown, { passive: false });
    window.addEventListener("keyup", this.onKeyUp);
    el.addEventListener("pointerdown", this.onPointerDown);
    window.addEventListener("pointermove", this.onPointerMove, { passive: true });
    window.addEventListener("pointerup", this.onPointerUp);
    window.addEventListener("pointercancel", this.onPointerUp);
  }

  detach(el: HTMLElement) {
    window.removeEventListener("keydown", this.onKeyDown);
    window.removeEventListener("keyup", this.onKeyUp);
    el.removeEventListener("pointerdown", this.onPointerDown);
    window.removeEventListener("pointermove", this.onPointerMove);
    window.removeEventListener("pointerup", this.onPointerUp);
    window.removeEventListener("pointercancel", this.onPointerUp);
  }

  pressJump() {
    this.jumpStamp = performance.now();
  }

  /** Consumes a buffered jump if pressed within `windowMs`. */
  consumeJump(windowMs: number): boolean {
    if (performance.now() - this.jumpStamp <= windowMs) {
      this.jumpStamp = -Infinity;
      return true;
    }
    return false;
  }

  reset() {
    this.axis = 0;
    this.jumpStamp = -Infinity;
    this.keys.clear();
    this.pointerId = null;
  }

  setDead(d: boolean) {
    this.dead = d;
    if (d) {
      this.axis = 0;
      this.pointerId = null;
    }
  }
}
