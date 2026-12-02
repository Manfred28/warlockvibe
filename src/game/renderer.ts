import { avatarSpriteCache } from './avatar';
import {
  ARENA_INITIAL_RADIUS,
  BUSH_PROXIMITY_REVEAL,
  FELHOUND_BITE_LUNGE_DURATION,
  FELHOUND_BITE_LUNGE_SPEED,
  FELHOUND_BITE_WINDUP,
  FELHOUND_HOLD_ESCALATION_DELAY,
  FELHOUND_RETARGET_PAUSE,
  hasBountyForViewer,
  ICE_BLOCK_DURATION,
  POWERUP_META,
  STEALTH_DURATION,
} from './constants';
import { WarlockEngine } from './engine';
import {
  BushSegment,
  FelhoundEntity,
  HotPotatoBall,
  LavaBallEntity,
  LavaPatch,
  MeteorStrike,
  PlayerState,
  PowerupPickup,
  Projectile,
  RootZone,
} from './types';

const BASALT_FLOOR_SRC = `${import.meta.env.BASE_URL}src/assets/images/basalt_arena_floor_1795950261072.jpg`;

function createGlowSprite(
  size: number,
  stops: Array<[number, string]>
): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const gctx = c.getContext('2d');
  if (!gctx) return null;
  const half = size * 0.5;
  const grad = gctx.createRadialGradient(half, half, 0, half, half, half);
  for (const [offset, color] of stops) {
    grad.addColorStop(offset, color);
  }
  gctx.fillStyle = grad;
  gctx.fillRect(0, 0, size, size);
  return c;
}

export class WarlockRenderer {
  public lowFxMode = false;

  private floorImg: HTMLImageElement | null = null;
  private floorLoaded = false;
  private lavaEmbers: Array<{ x: number; y: number; r: number; speed: number; phase: number }> = [];

  // Cached static backdrop canvas (rebuilt only on resize or mode change)
  private backdropCanvas: HTMLCanvasElement | null = null;
  private backdropW = 0;
  private backdropH = 0;
  private backdropIsFelhound: boolean | null = null;

  // Pre-rendered offscreen radial glow sprites (replaces dozens of per-frame createRadialGradient calls)
  private magmaSprite: HTMLCanvasElement | null = null;
  private fireGlowSprite: HTMLCanvasElement | null = null;
  private superGlowSprite: HTMLCanvasElement | null = null;
  private lavaBoostGlowSprite: HTMLCanvasElement | null = null;
  private rootGlowSprite: HTMLCanvasElement | null = null;
  private ballGlowSprite: HTMLCanvasElement | null = null;
  private lavaBallAuraSprite: HTMLCanvasElement | null = null;
  private lavaPatchSprite: HTMLCanvasElement | null = null;
  private felAuraSprite: HTMLCanvasElement | null = null;
  private healGlowSprite: HTMLCanvasElement | null = null;
  private giantGlowSprite: HTMLCanvasElement | null = null;
  private dwarfGlowSprite: HTMLCanvasElement | null = null;
  private bountyGlowSprite: HTMLCanvasElement | null = null;

  constructor() {
    if (typeof Image !== 'undefined') {
      const img = new Image();
      img.onload = () => {
        this.floorLoaded = true;
      };
      img.src = BASALT_FLOOR_SRC;
      this.floorImg = img;
    }

    this.magmaSprite = createGlowSprite(128, [
      [0, 'rgba(251, 146, 60, 0.36)'],
      [0.45, 'rgba(234, 88, 12, 0.18)'],
      [1, 'rgba(124, 45, 18, 0)'],
    ]);
    this.fireGlowSprite = createGlowSprite(96, [
      [0, 'rgba(254, 249, 195, 0.95)'],
      [0.45, 'rgba(249, 115, 22, 0.65)'],
      [1, 'rgba(220, 38, 38, 0)'],
    ]);
    this.superGlowSprite = createGlowSprite(96, [
      [0, 'rgba(255, 255, 255, 0.98)'],
      [0.35, 'rgba(254, 240, 138, 0.82)'],
      [0.65, 'rgba(251, 146, 60, 0.45)'],
      [1, 'rgba(251, 146, 60, 0)'],
    ]);
    this.lavaBoostGlowSprite = createGlowSprite(96, [
      [0, 'rgba(255, 255, 255, 1)'],
      [0.32, 'rgba(253, 224, 71, 0.92)'],
      [0.62, 'rgba(234, 88, 12, 0.62)'],
      [1, 'rgba(220, 38, 38, 0)'],
    ]);
    this.rootGlowSprite = createGlowSprite(96, [
      [0, 'rgba(209, 250, 229, 0.95)'],
      [0.45, 'rgba(52, 211, 153, 0.72)'],
      [1, 'rgba(16, 185, 129, 0)'],
    ]);
    this.ballGlowSprite = createGlowSprite(96, [
      [0, 'rgba(255, 255, 255, 0.98)'],
      [0.35, 'rgba(250, 204, 21, 0.85)'],
      [0.7, 'rgba(249, 115, 22, 0.35)'],
      [1, 'rgba(249, 115, 22, 0)'],
    ]);
    this.lavaBallAuraSprite = createGlowSprite(96, [
      [0, 'rgba(254, 240, 138, 0.95)'],
      [0.45, 'rgba(249, 115, 22, 0.72)'],
      [0.8, 'rgba(220, 38, 38, 0.28)'],
      [1, 'rgba(220, 38, 38, 0)'],
    ]);
    this.lavaPatchSprite = createGlowSprite(128, [
      [0, 'rgba(254, 240, 138, 0.92)'],
      [0.45, 'rgba(249, 115, 22, 0.88)'],
      [0.82, 'rgba(185, 28, 28, 0.82)'],
      [1, 'rgba(124, 45, 18, 0)'],
    ]);
    this.felAuraSprite = createGlowSprite(128, [
      [0, 'rgba(244, 63, 94, 0.52)'],
      [0.55, 'rgba(168, 85, 247, 0.34)'],
      [1, 'rgba(168, 85, 247, 0)'],
    ]);
    this.healGlowSprite = createGlowSprite(96, [
      [0, 'rgba(110, 231, 183, 0.72)'],
      [0.5, 'rgba(52, 211, 153, 0.32)'],
      [1, 'rgba(16, 185, 129, 0)'],
    ]);
    this.giantGlowSprite = createGlowSprite(96, [
      [0, 'rgba(253, 186, 116, 0.75)'],
      [0.5, 'rgba(251, 146, 60, 0.34)'],
      [1, 'rgba(234, 88, 12, 0)'],
    ]);
    this.dwarfGlowSprite = createGlowSprite(96, [
      [0, 'rgba(125, 211, 252, 0.75)'],
      [0.5, 'rgba(56, 189, 248, 0.34)'],
      [1, 'rgba(2, 132, 199, 0)'],
    ]);
    this.bountyGlowSprite = createGlowSprite(128, [
      [0, 'rgba(250, 204, 21, 0.36)'],
      [0.55, 'rgba(245, 158, 11, 0.16)'],
      [1, 'rgba(245, 158, 11, 0)'],
    ]);

    for (let i = 0; i < 65; i++) {
      this.lavaEmbers.push({
        x: (Math.random() - 0.5) * 1400,
        y: (Math.random() - 0.5) * 1000,
        r: 1.4 + Math.random() * 2.6,
        speed: 14 + Math.random() * 26,
        phase: Math.random() * Math.PI * 2,
      });
    }
  }

  private ensureBackdropCache(width: number, height: number, isFelhound: boolean): HTMLCanvasElement | null {
    if (typeof document === 'undefined') return null;
    const w = Math.max(1, Math.round(width));
    const h = Math.max(1, Math.round(height));
    if (
      this.backdropCanvas &&
      this.backdropW === w &&
      this.backdropH === h &&
      this.backdropIsFelhound === isFelhound
    ) {
      return this.backdropCanvas;
    }
    const c = this.backdropCanvas ?? document.createElement('canvas');
    c.width = w;
    c.height = h;
    const bctx = c.getContext('2d');
    if (!bctx) return null;

    const bgGrad = bctx.createRadialGradient(
      w * 0.5,
      h * 0.5,
      40,
      w * 0.5,
      h * 0.5,
      Math.max(w, h) * 0.72
    );
    if (isFelhound) {
      bgGrad.addColorStop(0, '#1e1330');
      bgGrad.addColorStop(0.55, '#110b1c');
      bgGrad.addColorStop(1, '#08050d');
    } else {
      bgGrad.addColorStop(0, '#7c2d12');
      bgGrad.addColorStop(0.45, '#59160a');
      bgGrad.addColorStop(0.8, '#2b0906');
      bgGrad.addColorStop(1, '#140505');
    }
    bctx.fillStyle = bgGrad;
    bctx.fillRect(0, 0, w, h);

    this.backdropCanvas = c;
    this.backdropW = w;
    this.backdropH = h;
    this.backdropIsFelhound = isFelhound;
    return c;
  }

  public getWorldScale(
    width: number,
    height: number,
    arenaMaxRadius = ARENA_INITIAL_RADIUS
  ): number {
    const minDim = Math.min(width, height);
    // Fit 4P (435), 6P (520), 8P (600), and Felhound (510–650) arenas cleanly inside viewport
    return Math.max(0.32, Math.min(1.18, minDim / (Math.max(360, arenaMaxRadius) * 2.36)));
  }

  public screenToWorld(
    screenX: number,
    screenY: number,
    canvasWidth: number,
    canvasHeight: number,
    arenaMaxRadius = ARENA_INITIAL_RADIUS
  ): { x: number; y: number } {
    const scale = this.getWorldScale(canvasWidth, canvasHeight, arenaMaxRadius);
    return {
      x: (screenX - canvasWidth * 0.5) / scale,
      y: (screenY - canvasHeight * 0.5) / scale,
    };
  }

  public render(
    ctx: CanvasRenderingContext2D,
    engine: WarlockEngine,
    width: number,
    height: number,
    localPlayerId: string,
    timeSec: number
  ): void {
    const isFelhound = engine.phase === 'FELHOUND';
    const scale = this.getWorldScale(width, height, engine.arenaMaxRadius);

    ctx.save();
    ctx.clearRect(0, 0, width, height);

    // 1. Background
    if (isFelhound) {
      this.drawFelhoundBackdrop(ctx, width, height, timeSec);
    } else {
      this.drawMoltenLavaSea(ctx, width, height, timeSec);
    }

    // Transform into camera world space with shake
    ctx.translate(width * 0.5 + engine.shakeX, height * 0.5 + engine.shakeY);
    ctx.scale(scale, scale);

    // 2. Arena Stone Platform
    this.drawArenaPlatform(ctx, engine, timeSec, isFelhound);

    // 2b. Ground hazards: Meteor Lava Patches & Snare Root Zones
    for (const patch of engine.lavaPatches) {
      this.drawLavaPatch(ctx, patch, timeSec);
    }
    for (const rz of engine.rootZones) {
      this.drawRootZone(ctx, rz, timeSec);
    }

    // 2c. Telegraphed Meteor Strike Zones (ground markers)
    for (const m of engine.meteors) {
      this.drawMeteorTelegraph(ctx, m, timeSec);
    }

    // 2d. Burning & regrowing bush bases (underneath players)
    for (const b of engine.bushes) {
      if (b.state === 'burning' || b.state === 'regrowing') {
        this.drawBushUnderlay(ctx, b, timeSec);
      }
    }

    // 2e. Arena Powerups (Heal, Gigantism, Dwarfism)
    for (const pu of engine.powerups) {
      this.drawPowerupPickup(ctx, pu, timeSec);
    }

    // 3. Stalker Sightline from Felhound to Ball/Holder (both Felhound mode & Felhound Hunt modifier!)
    const hasFelhoundEntity = Boolean(engine.felhound && engine.ball);
    if (hasFelhoundEntity && engine.felhound && engine.ball) {
      this.drawFelhoundSightline(ctx, engine.felhound, engine.ball, timeSec);
    }

    // 4. Shockwaves (avoid save/restore per item)
    if (engine.shockwaves.length > 0) {
      for (const sw of engine.shockwaves) {
        ctx.beginPath();
        ctx.arc(sw.x, sw.y, sw.radius, 0, Math.PI * 2);
        ctx.strokeStyle = sw.color;
        ctx.globalAlpha = Math.max(0, sw.alpha);
        ctx.lineWidth = sw.lineWidth;
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }

    const localViewer = engine.players.find((p) => p.id === localPlayerId) ?? null;

    // 5. Player Afterimages (hidden if stealthed or bush-concealed to non-local viewer)
    for (const p of engine.players) {
      if (p.afterimages.length === 0) continue;
      if (p.id !== localPlayerId) {
        if (p.stealthTimer > 0) continue;
        if (
          p.inBush &&
          p.bushRevealTimer <= 0 &&
          p.hitFlashTimer <= 0 &&
          (!localViewer ||
            !localViewer.alive ||
            Math.hypot(p.x - localViewer.x, p.y - localViewer.y) > BUSH_PROXIMITY_REVEAL)
        ) {
          continue;
        }
      }
      ctx.fillStyle = p.color;
      for (const img of p.afterimages) {
        ctx.globalAlpha = Math.max(0, img.alpha * 0.45);
        ctx.beginPath();
        ctx.arc(img.x, img.y, p.radius * 0.9, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;

    // 6. Warlocks (stay Warlocks in both Combat and Hungry Hungry Felhound!)
    const hasFelhoundMod = engine.hasModifier('felhound_arena');
    const bountyActive = engine.underdogMode && !engine.isTiebreakerRound && !isFelhound;
    for (const p of engine.players) {
      if (!p.alive) continue;
      const isLocal = p.id === localPlayerId;
      const holdsBall = Boolean(engine.ball && engine.ball.holderId === p.id);
      const viewerDist =
        localViewer && localViewer.alive
          ? Math.hypot(p.x - localViewer.x, p.y - localViewer.y)
          : Infinity;
      const isBountyForLocal = hasBountyForViewer(p, localViewer, engine.players, bountyActive);
      this.drawWarlock(
        ctx,
        p,
        isLocal,
        isFelhound,
        hasFelhoundMod,
        holdsBall,
        viewerDist,
        isBountyForLocal,
        timeSec
      );
    }

    // 6b. Intact Rectangular Bush canopies drawn over hiding players (more translucent if local viewer is inside)
    for (const b of engine.bushes) {
      if (b.state === 'intact') {
        const localInside = Boolean(
          localViewer &&
            localViewer.alive &&
            Math.abs(localViewer.x - b.x) <= b.width * 0.5 + localViewer.radius * 0.45 &&
            Math.abs(localViewer.y - b.y) <= b.height * 0.5 + localViewer.radius * 0.45
        );
        this.drawBushCanopy(ctx, b, timeSec, localInside);
      }
    }

    // 7. Giant Chasing Felhound NPC & Hot Potato Ball
    if (engine.felhound) {
      this.drawFelhoundBeast(ctx, engine.felhound, timeSec);
    }
    if (engine.ball) {
      this.drawHotPotatoBall(ctx, engine.ball, timeSec);
    }

    // 7b. Rolling Lava Balls (modifier hazard)
    for (const lb of engine.lavaBalls) {
      this.drawLavaBall(ctx, lb, timeSec);
    }

    // 8. Fireball & Root Orb Projectiles
    for (const proj of engine.projectiles) {
      this.drawProjectile(ctx, proj, timeSec);
    }

    // 8b. Falling Meteor Sky Rocks (drawn above players/projectiles)
    for (const m of engine.meteors) {
      this.drawFallingMeteorRock(ctx, m, timeSec);
    }

    // 9. Particles (batched without per-particle save/restore)
    if (engine.particles.length > 0) {
      const step = this.lowFxMode ? 2 : 1;
      for (let i = 0; i < engine.particles.length; i += step) {
        const pt = engine.particles[i];
        ctx.globalAlpha = pt.alpha;
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.radius, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    // 10. Floating Combat Callouts
    if (engine.floatingTexts.length > 0) {
      ctx.textAlign = 'center';
      for (const ft of engine.floatingTexts) {
        const alpha = Math.min(1, (ft.life / ft.maxLife) * 1.4);
        ctx.globalAlpha = alpha;
        ctx.font = `700 ${Math.round(13 * ft.scale)}px "JetBrains Mono", monospace`;
        ctx.fillStyle = '#09070a';
        ctx.fillText(ft.text, ft.x + 1.5, ft.y + 1.5);
        ctx.fillStyle = ft.color;
        ctx.fillText(ft.text, ft.x, ft.y);
      }
      ctx.globalAlpha = 1;
    }

    ctx.restore();

    // 11. Local player lava scorch edge vignette
    const localPlayer = engine.players.find((p) => p.id === localPlayerId);
    if (!isFelhound && localPlayer && localPlayer.alive && localPlayer.inLava) {
      const pulse = 0.28 + Math.sin(timeSec * 18) * 0.1;
      const grad = ctx.createRadialGradient(
        width * 0.5,
        height * 0.5,
        Math.min(width, height) * 0.32,
        width * 0.5,
        height * 0.5,
        Math.max(width, height) * 0.65
      );
      grad.addColorStop(0, 'rgba(234, 88, 12, 0)');
      grad.addColorStop(1, `rgba(220, 38, 38, ${pulse})`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);
    }
  }

  private drawMoltenLavaSea(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    t: number
  ): void {
    const cachedBg = this.ensureBackdropCache(width, height, false);
    if (cachedBg) {
      ctx.drawImage(cachedBg, 0, 0, width, height);
    } else {
      ctx.fillStyle = '#2b0906';
      ctx.fillRect(0, 0, width, height);
    }

    if (this.lowFxMode) {
      // Lightweight magma ember dots only in Low-FX mode
      ctx.fillStyle = 'rgba(253, 224, 71, 0.35)';
      ctx.beginPath();
      for (let i = 0; i < this.lavaEmbers.length; i += 3) {
        const e = this.lavaEmbers[i];
        const ex = ((e.x + width * 0.5 + Math.sin(t * 0.7 + e.phase) * 26) % width + width) % width;
        const ey = ((e.y + height * 0.5 - t * e.speed) % height + height) % height;
        ctx.moveTo(ex + e.r, ey);
        ctx.arc(ex, ey, e.r, 0, Math.PI * 2);
      }
      ctx.fill();
      return;
    }

    // Stamp pre-rendered magma glow sprite instead of creating 14 radial gradients per frame
    if (this.magmaSprite) {
      const cellCount = 12;
      for (let i = 0; i < cellCount; i++) {
        const angle = (i / cellCount) * Math.PI * 2 + t * 0.08;
        const dist = 140 + ((i * 73) % 340) + Math.sin(t * 0.6 + i) * 28;
        const cx = width * 0.5 + Math.cos(angle) * dist;
        const cy = height * 0.5 + Math.sin(angle) * dist * 0.72;
        const r = 90 + (i % 4) * 38 + Math.sin(t * 1.4 + i * 1.7) * 14;
        ctx.drawImage(this.magmaSprite, cx - r, cy - r, r * 2, r * 2);
      }
    }

    ctx.strokeStyle = 'rgba(253, 186, 116, 0.16)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let row = 0; row < 6; row++) {
      const baseY = (height / 6) * (row + 0.5);
      for (let x = 0; x <= width; x += 80) {
        const y = baseY + Math.sin(x * 0.008 + t * 0.8 + row * 1.3) * 22;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
    }
    ctx.stroke();

    ctx.fillStyle = '#fde047';
    for (let i = 0; i < this.lavaEmbers.length; i += 2) {
      const e = this.lavaEmbers[i];
      const ex = ((e.x + width * 0.5 + Math.sin(t * 0.7 + e.phase) * 26) % width + width) % width;
      const ey = ((e.y + height * 0.5 - t * e.speed) % height + height) % height;
      ctx.globalAlpha = 0.25 + 0.35 * Math.sin(t * 3 + e.phase);
      ctx.beginPath();
      ctx.arc(ex, ey, e.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  private drawFelhoundBackdrop(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    t: number
  ): void {
    const cachedBg = this.ensureBackdropCache(width, height, true);
    if (cachedBg) {
      ctx.drawImage(cachedBg, 0, 0, width, height);
    } else {
      ctx.fillStyle = '#110b1c';
      ctx.fillRect(0, 0, width, height);
    }

    ctx.fillStyle = 'rgba(192, 132, 252, 0.22)';
    ctx.beginPath();
    const step = this.lowFxMode ? 3 : 2;
    for (let i = 0; i < this.lavaEmbers.length; i += step) {
      const e = this.lavaEmbers[i];
      const ex = ((e.x + width * 0.5 + Math.cos(t * 0.6 + e.phase) * 24) % width + width) % width;
      const ey = ((e.y + height * 0.5 - t * e.speed * 0.6) % height + height) % height;
      ctx.moveTo(ex + e.r, ey);
      ctx.arc(ex, ey, e.r, 0, Math.PI * 2);
    }
    ctx.fill();
  }

  private drawArenaPlatform(
    ctx: CanvasRenderingContext2D,
    engine: WarlockEngine,
    t: number,
    isFelhound: boolean
  ): void {
    const r = engine.arenaRadius;
    const maxR = engine.arenaMaxRadius;

    if (r < maxR - 4) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(0, 0, maxR, 0, Math.PI * 2);
      ctx.strokeStyle = isFelhound ? 'rgba(192, 132, 252, 0.22)' : 'rgba(251, 146, 60, 0.16)';
      ctx.setLineDash([8, 12]);
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
    }

    ctx.save();
    const glowGrad = ctx.createRadialGradient(0, 0, Math.max(10, r - 10), 0, 0, r + 40);
    if (isFelhound) {
      glowGrad.addColorStop(0, 'rgba(168, 85, 247, 0.55)');
      glowGrad.addColorStop(0.5, 'rgba(126, 34, 206, 0.22)');
      glowGrad.addColorStop(1, 'rgba(126, 34, 206, 0)');
    } else {
      const pulse = 0.62 + Math.sin(t * 4.5) * 0.12;
      glowGrad.addColorStop(0, `rgba(251, 146, 60, ${pulse})`);
      glowGrad.addColorStop(0.45, 'rgba(234, 88, 12, 0.36)');
      glowGrad.addColorStop(1, 'rgba(234, 88, 12, 0)');
    }
    ctx.fillStyle = glowGrad;
    ctx.beginPath();
    ctx.arc(0, 0, r + 40, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.clip();

    if (this.floorImg && this.floorLoaded) {
      const texSize = Math.max(maxR, ARENA_INITIAL_RADIUS) * 2.16;
      ctx.drawImage(this.floorImg, -texSize * 0.5, -texSize * 0.5, texSize, texSize);
      ctx.fillStyle = isFelhound ? 'rgba(24, 15, 38, 0.44)' : 'rgba(18, 15, 22, 0.34)';
      ctx.fillRect(-r, -r, r * 2, r * 2);
    } else {
      const stoneGrad = ctx.createRadialGradient(0, 0, 10, 0, 0, r);
      stoneGrad.addColorStop(0, '#2c2732');
      stoneGrad.addColorStop(1, '#1a1620');
      ctx.fillStyle = stoneGrad;
      ctx.fillRect(-r, -r, r * 2, r * 2);
    }

    ctx.strokeStyle = isFelhound ? 'rgba(192, 132, 252, 0.22)' : 'rgba(245, 158, 11, 0.14)';
    ctx.lineWidth = 1.5;
    for (const ringR of [105, 215, 325, 430, 535, 625]) {
      if (ringR < r - 8) {
        ctx.beginPath();
        ctx.arc(0, 0, ringR, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    const edgeGrad = ctx.createRadialGradient(0, 0, Math.max(8, r - 30), 0, 0, r);
    edgeGrad.addColorStop(0, 'rgba(0,0,0,0)');
    edgeGrad.addColorStop(1, isFelhound ? 'rgba(168, 85, 247, 0.35)' : 'rgba(234, 88, 12, 0.58)');
    ctx.fillStyle = edgeGrad;
    ctx.fillRect(-r, -r, r * 2, r * 2);
    ctx.restore();

    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.strokeStyle = isFelhound ? '#c084fc' : '#f97316';
    ctx.lineWidth = isFelhound ? 5 : 4;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, 0, r - 2.5, 0, Math.PI * 2);
    ctx.strokeStyle = isFelhound ? 'rgba(243, 232, 255, 0.65)' : 'rgba(254, 240, 138, 0.65)';
    ctx.lineWidth = 1.25;
    ctx.stroke();
    ctx.restore();

    if (isFelhound) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(0, 0, r + 8, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(192, 132, 252, 0.28)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawFelhoundSightline(
    ctx: CanvasRenderingContext2D,
    fel: FelhoundEntity,
    ball: HotPotatoBall,
    t: number
  ): void {
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(fel.x, fel.y);
    ctx.lineTo(ball.x, ball.y);
    ctx.setLineDash([7, 9]);
    ctx.lineDashOffset = -t * 70;
    ctx.strokeStyle = 'rgba(244, 63, 94, 0.35)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }

  private drawBushUnderlay(ctx: CanvasRenderingContext2D, b: BushSegment, t: number): void {
    const hw = b.width * 0.5;
    const hh = b.height * 0.5;

    ctx.save();
    ctx.translate(b.x, b.y);

    if (b.state === 'burning') {
      const pulse = 1 + Math.sin(t * 18 + b.id) * 0.04;
      ctx.save();
      ctx.scale(pulse, pulse);

      // Fiery rectangular glow
      ctx.beginPath();
      ctx.roundRect(-hw - 5, -hh - 5, b.width + 10, b.height + 10, 10);
      ctx.fillStyle = 'rgba(249, 115, 22, 0.36)';
      ctx.fill();

      // Charred rectangular hedge bed
      ctx.beginPath();
      ctx.roundRect(-hw + 2, -hh + 2, b.width - 4, b.height - 4, 8);
      ctx.fillStyle = 'rgba(46, 20, 14, 0.78)';
      ctx.fill();
      ctx.strokeStyle = '#fb923c';
      ctx.lineWidth = 2.4;
      ctx.stroke();

      // Inner flickering flame core
      ctx.beginPath();
      ctx.roundRect(-hw + 10, -hh + 10, b.width - 20, b.height - 20, 6);
      ctx.fillStyle = 'rgba(253, 224, 71, 0.35)';
      ctx.fill();
      ctx.restore();
    } else if (b.state === 'regrowing') {
      const progress = 1 - Math.max(0, Math.min(1, b.stateTimer / Math.max(0.1, b.maxTimer)));

      // Scorched rectangular soil footprint
      ctx.beginPath();
      ctx.roundRect(-hw + 3, -hh + 3, b.width - 6, b.height - 6, 8);
      ctx.fillStyle = 'rgba(18, 24, 19, 0.48)';
      ctx.fill();

      // Regrowing rectangular hedge sprouts expanding outward
      const sw = Math.max(16, (b.width - 8) * (0.3 + progress * 0.7));
      const sh = Math.max(16, (b.height - 8) * (0.3 + progress * 0.7));
      ctx.beginPath();
      ctx.roundRect(-sw * 0.5, -sh * 0.5, sw, sh, 7);
      ctx.fillStyle = 'rgba(34, 197, 94, 0.34)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(74, 222, 128, 0.6)';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([5, 4]);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    ctx.restore();
  }

  private drawBushCanopy(
    ctx: CanvasRenderingContext2D,
    b: BushSegment,
    t: number,
    localInside: boolean
  ): void {
    const hw = b.width * 0.5;
    const hh = b.height * 0.5;
    const swayX = Math.sin(t * 2.0 + b.id * 1.1) * 1.1;
    const swayY = Math.cos(t * 1.7 + b.id * 0.8) * 0.9;

    ctx.save();
    ctx.translate(b.x + swayX, b.y + swayY);

    // Rectangular ground shadow
    ctx.beginPath();
    ctx.roundRect(-hw + 1, -hh + 5, b.width, b.height, 10);
    ctx.fillStyle = 'rgba(4, 12, 8, 0.38)';
    ctx.fill();

    // Lush rectangular hedge body (slightly more see-through when local warlock is inside)
    ctx.globalAlpha = localInside ? 0.62 : 0.9;
    const baseGrad = ctx.createLinearGradient(-hw, -hh, hw, hh);
    baseGrad.addColorStop(0, '#16a34a');
    baseGrad.addColorStop(0.5, '#15803d');
    baseGrad.addColorStop(1, '#064e3b');
    ctx.fillStyle = baseGrad;
    ctx.beginPath();
    ctx.roundRect(-hw, -hh, b.width, b.height, 9);
    ctx.fill();

    // Layered inner rectangular foliage ridges for crisp hedge depth
    ctx.beginPath();
    ctx.roundRect(-hw + 8, -hh + 8, b.width - 16, b.height - 16, 6);
    ctx.fillStyle = 'rgba(34, 197, 94, 0.42)';
    ctx.fill();

    // Subtle organic leaf texture tufts distributed evenly inside the rectangle
    const cols = b.width >= b.height ? 3 : 2;
    const rows = b.height >= b.width ? 3 : 2;
    const cellW = (b.width - 20) / cols;
    const cellH = (b.height - 20) / rows;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const lx = -hw + 10 + cellW * (c + 0.5);
        const ly = -hh + 10 + cellH * (r + 0.5);
        ctx.beginPath();
        ctx.roundRect(lx - cellW * 0.38, ly - cellH * 0.36, cellW * 0.76, cellH * 0.72, 5);
        ctx.fillStyle =
          (r + c + b.id) % 2 === 0 ? 'rgba(74, 222, 128, 0.24)' : 'rgba(6, 78, 59, 0.32)';
        ctx.fill();
      }
    }

    // Crisp hedge rim highlight
    ctx.beginPath();
    ctx.roundRect(-hw + 1, -hh + 1, b.width - 2, b.height - 2, 9);
    ctx.strokeStyle = localInside ? 'rgba(134, 239, 172, 0.7)' : 'rgba(134, 239, 172, 0.42)';
    ctx.lineWidth = 1.8;
    ctx.stroke();

    ctx.restore();
  }

  private drawPowerupPickup(
    ctx: CanvasRenderingContext2D,
    pu: PowerupPickup,
    t: number
  ): void {
    const remaining = Math.max(0, pu.maxAge - pu.age);
    if (remaining < 3.5 && Math.floor(t * 10) % 2 === 0) {
      return;
    }

    const meta = POWERUP_META[pu.kind];
    const bob = Math.sin(t * 4.2 + pu.id) * 3.2;
    const pulse = 1 + Math.sin(t * 5.2 + pu.id) * 0.08;
    const glowSprite =
      pu.kind === 'heal'
        ? this.healGlowSprite
        : pu.kind === 'gigantism'
          ? this.giantGlowSprite
          : this.dwarfGlowSprite;

    ctx.save();
    ctx.translate(pu.x, pu.y + bob);

    if (glowSprite && !this.lowFxMode) {
      const gSize = pu.radius * 3.8 * pulse;
      ctx.drawImage(glowSprite, -gSize * 0.5, -gSize * 0.5, gSize, gSize);
    }

    // Ground shadow
    ctx.beginPath();
    ctx.ellipse(0, pu.radius + 5 - bob, pu.radius * 0.85, pu.radius * 0.34, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.38)';
    ctx.fill();

    // Obsidian rune disc
    ctx.beginPath();
    ctx.arc(0, 0, pu.radius, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(14, 11, 16, 0.92)';
    ctx.fill();
    ctx.lineWidth = 2.4;
    ctx.strokeStyle = meta.color;
    ctx.stroke();

    // Inner distinct geometric sigil
    ctx.fillStyle = meta.color;
    ctx.strokeStyle = meta.color;
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (pu.kind === 'heal') {
      // Crisp emerald cross
      ctx.fillRect(-3, -8.5, 6, 17);
      ctx.fillRect(-8.5, -3, 17, 6);
    } else if (pu.kind === 'gigantism') {
      // Outward expanding arrows
      ctx.beginPath();
      ctx.moveTo(-7, -7);
      ctx.lineTo(7, 7);
      ctx.moveTo(7, -7);
      ctx.lineTo(-7, 7);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, 4.2, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Swift twin chevrons for dwarfism
      ctx.beginPath();
      ctx.moveTo(-6, -5);
      ctx.lineTo(0, -9);
      ctx.lineTo(6, -5);
      ctx.moveTo(-6, 2);
      ctx.lineTo(0, -2);
      ctx.lineTo(6, 2);
      ctx.moveTo(-4, 7.5);
      ctx.lineTo(0, 4.5);
      ctx.lineTo(4, 7.5);
      ctx.stroke();
    }

    // Compact readable label beneath pickup
    ctx.font = '800 9px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(0,0,0,0.85)';
    ctx.fillText(meta.shortLabel, 0.8, pu.radius + 11.8);
    ctx.fillStyle = meta.color;
    ctx.fillText(meta.shortLabel, 0, pu.radius + 11);

    ctx.restore();
  }

  private drawWarlock(
    ctx: CanvasRenderingContext2D,
    p: PlayerState,
    isLocal: boolean,
    isFelhound: boolean,
    hasFelhoundMod: boolean,
    holdsBall: boolean,
    viewerDist: number,
    isBountyForLocal: boolean,
    t: number
  ): void {
    // Stealth: completely hidden from opponents unless briefly revealed by taking damage
    const isStealthed = p.stealthTimer > 0;
    if (isStealthed && !isLocal) {
      if (p.hitFlashTimer <= 0) return;
    }

    // Bush concealment: hidden from enemies unless revealed by casting, taking damage, or proximity
    const isBushConcealed =
      p.inBush &&
      p.bushRevealTimer <= 0 &&
      p.hitFlashTimer <= 0 &&
      viewerDist > BUSH_PROXIMITY_REVEAL;
    if (isBushConcealed && !isLocal) {
      return;
    }

    const speed = Math.hypot(p.vx, p.vy);
    const stretch = p.dashTimer > 0 ? 1.22 : 1 + Math.min(0.1, speed / 3200);
    const squash = 1 / Math.sqrt(stretch);

    ctx.save();
    ctx.translate(p.x, p.y);

    let baseAlpha = 1;
    if (isStealthed) {
      baseAlpha = isLocal ? 0.42 : 0.28;
    } else if (p.inBush && isLocal && p.bushRevealTimer <= 0) {
      baseAlpha = 0.65;
    } else if (p.invulnTimer > 0 && Math.floor(t * 16) % 2 === 0) {
      baseAlpha = 0.62;
    }
    ctx.globalAlpha = baseAlpha;

    // Client-only Underdog Bounty Target Reticle (rendered ONLY on the qualifying underdog's client)
    if (isBountyForLocal) {
      const bountyPulse = 1 + Math.sin(t * 7) * 0.08;
      if (this.bountyGlowSprite && !this.lowFxMode) {
        const gSize = (p.radius + 26) * 2 * bountyPulse;
        ctx.drawImage(this.bountyGlowSprite, -gSize * 0.5, -gSize * 0.5, gSize, gSize);
      }
      const reticleR = (p.radius + 11) * bountyPulse;
      ctx.save();
      ctx.rotate(t * 0.9);
      ctx.beginPath();
      ctx.arc(0, 0, reticleR, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.85)';
      ctx.lineWidth = 2;
      ctx.setLineDash([7, 5]);
      ctx.stroke();
      ctx.setLineDash([]);
      // 4 cardinal crosshair ticks
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 2.2;
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * (reticleR - 3), Math.sin(a) * (reticleR - 3));
        ctx.lineTo(Math.cos(a) * (reticleR + 5), Math.sin(a) * (reticleR + 5));
        ctx.stroke();
      }
      ctx.restore();
    }

    // Active Powerup Size Buff Ring (Gigantism / Dwarfism)
    if (p.sizeBuff !== 'none' && p.sizeBuffTimer > 0) {
      const buffColor = p.sizeBuff === 'gigantism' ? '#fb923c' : '#38bdf8';
      ctx.save();
      ctx.beginPath();
      ctx.arc(0, 0, p.radius + 4.5, 0, Math.PI * 2);
      ctx.strokeStyle = buffColor;
      ctx.lineWidth = 1.8;
      ctx.globalAlpha = baseAlpha * 0.82;
      if (p.sizeBuff === 'dwarfism') {
        ctx.setLineDash([4, 3]);
      }
      ctx.stroke();
      ctx.restore();
    }

    // Drop shadow
    ctx.beginPath();
    ctx.ellipse(0, 6, p.radius * 1.05, p.radius * 0.72, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
    ctx.fill();

    // Pulsing warning ring if holding the Hot Potato Ball!
    if (holdsBall) {
      const pulse = 1 + Math.sin(t * 14) * 0.14;
      ctx.beginPath();
      ctx.arc(0, 0, (p.radius + 11) * pulse, 0, Math.PI * 2);
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 2.6;
      ctx.stroke();
    } else if (isLocal) {
      ctx.beginPath();
      ctx.arc(0, 0, p.radius + 6, 0, Math.PI * 2);
      ctx.strokeStyle = p.inBush ? 'rgba(74, 222, 128, 0.7)' : 'rgba(254, 240, 138, 0.5)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    // Body: Custom uploaded image/GIF (always upright, cover-fit, with mandatory player color outline) OR default Warlock
    const customDrawable = p.avatarUrl
      ? avatarSpriteCache.getDrawable(p.avatarUrl, t * 1000)
      : null;

    if (customDrawable) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(0, 0, p.radius - 1.5, 0, Math.PI * 2);
      ctx.clip();

      // Cover-fit any aspect ratio cleanly inside the character circle
      const srcW = Math.max(1, customDrawable.width || 1);
      const srcH = Math.max(1, customDrawable.height || 1);
      const diam = (p.radius - 1.5) * 2;
      const scaleFit = Math.max(diam / srcW, diam / srcH);
      const dw = srcW * scaleFit;
      const dh = srcH * scaleFit;
      ctx.drawImage(customDrawable.source, -dw * 0.5, -dh * 0.5, dw, dh);

      if (p.hitFlashTimer > 0) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
        ctx.fillRect(-p.radius, -p.radius, p.radius * 2, p.radius * 2);
      }
      ctx.restore();

      // Mandatory player color outline so player identity is unmistakable
      ctx.beginPath();
      ctx.arc(0, 0, p.radius + 0.5, 0, Math.PI * 2);
      ctx.strokeStyle = '#0e0a10';
      ctx.lineWidth = 5.4;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(0, 0, p.radius, 0, Math.PI * 2);
      ctx.strokeStyle = p.hitFlashTimer > 0 ? '#ffffff' : p.color;
      ctx.lineWidth = 3.4;
      ctx.stroke();
    } else {
      ctx.save();
      const moveAngle = p.dashTimer > 0 ? Math.atan2(p.vy, p.vx) : p.aimAngle;
      ctx.rotate(moveAngle);
      ctx.scale(stretch, squash);

      ctx.beginPath();
      ctx.arc(0, 0, p.radius, 0, Math.PI * 2);
      ctx.fillStyle = p.hitFlashTimer > 0 ? '#ffffff' : p.color;
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = '#120d14';
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(0, 0, p.radius - 4.5, 0, Math.PI * 2);
      ctx.strokeStyle = p.accentColor;
      ctx.globalAlpha *= 0.65;
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.globalAlpha = baseAlpha;

      ctx.beginPath();
      ctx.arc(2, 0, p.radius * 0.62, 0, Math.PI * 2);
      ctx.fillStyle = '#151019';
      ctx.fill();

      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(7.5, -3.5, 2.2, 0, Math.PI * 2);
      ctx.arc(7.5, 3.5, 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Staff
    ctx.save();
    ctx.rotate(p.aimAngle);
    const recoilOffset = p.castRecoilTimer > 0 ? -5 * (p.castRecoilTimer / 0.14) : 0;
    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(6 + recoilOffset, 10);
    ctx.lineTo(26 + recoilOffset, 6);
    ctx.stroke();

    const passMode = isFelhound || hasFelhoundMod;
    const readyGlow = passMode ? holdsBall && p.fireballCd <= 0 : p.fireballCd <= 0;
    ctx.beginPath();
    ctx.arc(27 + recoilOffset, 6, readyGlow ? 4.5 : 2.6, 0, Math.PI * 2);
    ctx.fillStyle = readyGlow ? (passMode ? '#fde047' : '#fb923c') : '#713f12';
    ctx.fill();
    if (readyGlow) {
      ctx.beginPath();
      ctx.arc(27 + recoilOffset, 6, 2.2, 0, Math.PI * 2);
      ctx.fillStyle = '#fffbeb';
      ctx.fill();
    }
    ctx.restore();

    // Lv 3 Flame Step Phase-Dash Invuln Ring
    if (p.dashInvulnTimer > 0) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(0, 0, p.radius + 9, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(103, 232, 249, 0.18)';
      ctx.fill();
      ctx.strokeStyle = '#67e8f9';
      ctx.lineWidth = 2.6;
      ctx.setLineDash([6, 4]);
      ctx.stroke();
      ctx.restore();
    }

    // Reflect Shield Hex Dome
    if (p.shieldTimer > 0) {
      const ratio = p.shieldTimer / Math.max(0.01, p.shieldMaxDuration);
      const isDashing = p.dashTimer > 0;
      const domeR = p.radius + 14;
      ctx.save();
      ctx.rotate(t * 2.5);
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const hx = Math.cos(a) * domeR;
        const hy = Math.sin(a) * domeR;
        if (i === 0) ctx.moveTo(hx, hy);
        else ctx.lineTo(hx, hy);
      }
      ctx.closePath();
      ctx.fillStyle = isDashing ? 'rgba(254, 240, 138, 0.24)' : 'rgba(56, 189, 248, 0.22)';
      ctx.fill();
      ctx.strokeStyle = isDashing ? '#fde047' : '#38bdf8';
      ctx.lineWidth = isDashing ? 3.5 : 2.6;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(0, 0, domeR + 4, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ratio);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
    }

    // Shadow Veil local duration ring
    if (isStealthed && isLocal) {
      const ratio = Math.max(0, Math.min(1, p.stealthTimer / STEALTH_DURATION));
      ctx.save();
      ctx.globalAlpha = 0.85;
      ctx.beginPath();
      ctx.arc(0, 0, p.radius + 9, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ratio);
      ctx.strokeStyle = '#d8b4fe';
      ctx.lineWidth = 2.4;
      ctx.setLineDash([5, 4]);
      ctx.stroke();
      ctx.restore();
    }

    // Glacial Aegis (Ice Block) Crystalline Prism Encasement
    if (p.iceBlockTimer > 0) {
      const ratio = Math.max(0, Math.min(1, p.iceBlockTimer / ICE_BLOCK_DURATION));
      const prismR = p.radius + 14;
      ctx.save();
      ctx.globalAlpha = 0.96;
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 - Math.PI / 6;
        const hx = Math.cos(a) * prismR;
        const hy = Math.sin(a) * prismR;
        if (i === 0) ctx.moveTo(hx, hy);
        else ctx.lineTo(hx, hy);
      }
      ctx.closePath();
      const iceGrad = ctx.createRadialGradient(-4, -5, 4, 0, 0, prismR);
      iceGrad.addColorStop(0, 'rgba(224, 242, 254, 0.68)');
      iceGrad.addColorStop(0.55, 'rgba(56, 189, 248, 0.44)');
      iceGrad.addColorStop(1, 'rgba(14, 116, 144, 0.56)');
      ctx.fillStyle = iceGrad;
      ctx.fill();
      ctx.strokeStyle = '#bae6fd';
      ctx.lineWidth = 3;
      ctx.stroke();

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-prismR * 0.5, -prismR * 0.45);
      ctx.lineTo(prismR * 0.1, prismR * 0.15);
      ctx.lineTo(prismR * 0.55, -prismR * 0.25);
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(0, 0, prismR + 4.5, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ratio);
      ctx.strokeStyle = '#e0f2fe';
      ctx.lineWidth = 2.4;
      ctx.stroke();
      ctx.restore();
    }

    // Rooted Snare Vines around feet
    if (p.rootedTimer > 0) {
      ctx.save();
      ctx.globalAlpha = 0.95;
      ctx.strokeStyle = '#34d399';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(0, 0, p.radius + 5, 0, Math.PI * 2);
      ctx.stroke();
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + t * 1.6;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * (p.radius - 3), Math.sin(a) * (p.radius - 3));
        ctx.lineTo(Math.cos(a + 0.35) * (p.radius + 9), Math.sin(a + 0.35) * (p.radius + 9));
        ctx.stroke();
      }
      ctx.restore();
    }

    // Frostbite Chill Aura
    if (p.chillTimer > 0) {
      ctx.save();
      ctx.globalAlpha = 0.82;
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2.2;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.arc(0, 0, p.radius + 6.5, -t * 2, -t * 2 + Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(56, 189, 248, 0.16)';
      ctx.beginPath();
      ctx.arc(0, 0, p.radius + 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Overhead HUD: Ball indicator in Felhound (or Felhound Hunt), HP bar + lives in Combat
    if (isFelhound) {
      if (holdsBall) {
        ctx.font = '800 11px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#09070a';
        ctx.fillText('BALL', 1, -p.radius - 13);
        ctx.fillStyle = '#fde047';
        ctx.fillText('BALL', 0, -p.radius - 14);
      }
    } else {
      const barW = 42;
      const barH = 5;
      const barY = -p.radius - 16;
      const hpRatio = Math.max(0, Math.min(1, p.hp / p.maxHp));

      ctx.fillStyle = 'rgba(10, 8, 12, 0.82)';
      ctx.fillRect(-barW * 0.5 - 1, barY - 1, barW + 2, barH + 2);
      ctx.fillStyle = hpRatio > 0.45 ? '#22c55e' : hpRatio > 0.22 ? '#f59e0b' : '#ef4444';
      ctx.fillRect(-barW * 0.5, barY, barW * hpRatio, barH);

      if (holdsBall) {
        ctx.font = '800 10px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#09070a';
        ctx.fillText('BALL', 1, barY - 5);
        ctx.fillStyle = '#fde047';
        ctx.fillText('BALL', 0, barY - 6);
      } else if (p.livesRemaining > 0) {
        const pipSpacing = 9;
        const startX = -((p.livesRemaining - 1) * pipSpacing) * 0.5;
        for (let i = 0; i < p.livesRemaining; i++) {
          const px = startX + i * pipSpacing;
          const py = barY - 6;
          ctx.fillStyle = '#facc15';
          ctx.beginPath();
          ctx.moveTo(px, py - 3.5);
          ctx.lineTo(px + 3, py);
          ctx.lineTo(px, py + 3.5);
          ctx.lineTo(px - 3, py);
          ctx.closePath();
          ctx.fill();
        }
      }

      if (isBountyForLocal) {
        const bountyY = holdsBall || p.livesRemaining > 0 ? barY - 17 : barY - 7;
        ctx.font = '800 10px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#09070a';
        ctx.fillText('TOP-DOG', 1, bountyY + 1);
        ctx.fillStyle = '#facc15';
        ctx.fillText('TOP-DOG', 0, bountyY);
      }
    }

    ctx.font = '600 11px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(0,0,0,0.85)';
    ctx.fillText(p.name, 0.8, p.radius + 15.8);
    ctx.fillStyle = isLocal ? '#fef08a' : '#e7dfd5';
    ctx.fillText(p.name, 0, p.radius + 15);

    ctx.restore();
  }

  private drawFelhoundBeast(
    ctx: CanvasRenderingContext2D,
    fel: FelhoundEntity,
    t: number
  ): void {
    const rageRatio = Math.max(
      0,
      Math.min(1, (fel.speed - fel.baseSpeed) / Math.max(1, fel.maxSpeed - fel.baseSpeed))
    );
    const stride = Math.sin(fel.stridePhase) * 6;
    const isWindup = fel.biteState === 'windup';
    const isLunge = fel.biteState === 'lunge';
    const isRecover = fel.biteState === 'recover';
    const isRetargeting = fel.decayTimer > 0 && fel.biteState === 'chase';
    const windupProgress = isWindup
      ? 1 - Math.max(0, Math.min(1, fel.biteTimer / Math.max(0.05, FELHOUND_BITE_WINDUP)))
      : 0;

    let scaleX = fel.chompTimer > 0 ? 1.24 : 1.0;
    let scaleY = 1 / Math.sqrt(scaleX);
    if (isWindup) {
      scaleX = 1 - windupProgress * 0.16;
      scaleY = 1 + windupProgress * 0.14;
    } else if (isLunge) {
      scaleX = 1.28;
      scaleY = 0.84;
    } else if (isRecover) {
      scaleX = 0.94;
      scaleY = 1.05;
    }

    ctx.save();
    ctx.translate(fel.x, fel.y);

    // Directional fixed-angle charge telegraph during windup!
    if (isWindup) {
      const lungeLen = Math.round(FELHOUND_BITE_LUNGE_SPEED * FELHOUND_BITE_LUNGE_DURATION);
      const laneHalfW = 24;
      ctx.save();
      ctx.rotate(fel.biteAngle);

      // Outer lane outline
      ctx.beginPath();
      ctx.roundRect(12, -laneHalfW, lungeLen, laneHalfW * 2, 14);
      ctx.fillStyle = `rgba(244, 63, 94, ${0.14 + windupProgress * 0.22})`;
      ctx.fill();
      ctx.strokeStyle = `rgba(251, 113, 133, ${0.55 + windupProgress * 0.4})`;
      ctx.lineWidth = 2.2;
      ctx.setLineDash([7, 5]);
      ctx.stroke();
      ctx.setLineDash([]);

      // Sweeping fill bar showing charge release timing
      const fillLen = Math.max(14, lungeLen * windupProgress);
      ctx.beginPath();
      ctx.roundRect(12, -laneHalfW + 3, fillLen, (laneHalfW - 3) * 2, 11);
      ctx.fillStyle = `rgba(251, 113, 133, ${0.18 + windupProgress * 0.3})`;
      ctx.fill();

      // Forward directional chevron arrows along the charge lane
      ctx.strokeStyle = `rgba(254, 240, 138, ${0.55 + windupProgress * 0.45})`;
      ctx.lineWidth = 2.5;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (let i = 0; i < 3; i++) {
        const cx = 42 + i * 44 + windupProgress * 10;
        ctx.beginPath();
        ctx.moveTo(cx - 8, -10);
        ctx.lineTo(cx + 4, 0);
        ctx.lineTo(cx - 8, 10);
        ctx.stroke();
      }
      ctx.restore();
    } else if (isLunge) {
      // Snapping bite slash arc ahead of the snout during lunge
      ctx.save();
      ctx.rotate(fel.biteAngle);
      ctx.beginPath();
      ctx.arc(22, 0, 28, -0.95, 0.95);
      ctx.strokeStyle = 'rgba(253, 164, 175, 0.92)';
      ctx.lineWidth = 4.5;
      ctx.lineCap = 'round';
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(28, 0, 20, -0.8, 0.8);
      ctx.strokeStyle = 'rgba(255, 241, 242, 0.85)';
      ctx.lineWidth = 2.4;
      ctx.stroke();
      ctx.restore();
    }

    // Threat aura using cached glow sprite
    const auraR = fel.radius * (1.8 + rageRatio * 0.8 + (isWindup || isLunge ? 0.35 : 0));
    if (this.felAuraSprite) {
      ctx.globalAlpha = isRecover ? 0.32 : isRetargeting ? 0.42 : 0.6 + rageRatio * 0.4;
      ctx.drawImage(this.felAuraSprite, -auraR, -auraR, auraR * 2, auraR * 2);
      ctx.globalAlpha = 1;
    }

    // Ground shadow
    ctx.beginPath();
    ctx.ellipse(0, 8, fel.radius * 1.15, fel.radius * 0.8, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
    ctx.fill();

    ctx.save();
    ctx.rotate(fel.angle);
    if (isWindup) {
      const jitter = Math.sin(t * 68) * 1.6;
      ctx.translate(-windupProgress * 6, jitter);
    }
    ctx.scale(scaleX, scaleY);

    // Whipping demonic tail
    ctx.strokeStyle = '#9333ea';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-20, 0);
    ctx.quadraticCurveTo(-34, Math.sin(t * 14) * 14, -44, Math.sin(t * 14) * 7);
    ctx.stroke();

    // Bounding clawed legs
    ctx.fillStyle = '#3b0764';
    ctx.beginPath();
    ctx.ellipse(10 + stride, -17, 9, 5, 0.3, 0, Math.PI * 2);
    ctx.ellipse(10 - stride, 17, 9, 5, -0.3, 0, Math.PI * 2);
    ctx.ellipse(-12 - stride, -16, 9, 5, -0.3, 0, Math.PI * 2);
    ctx.ellipse(-12 + stride, 16, 9, 5, 0.3, 0, Math.PI * 2);
    ctx.fill();

    // Muscular hound torso
    ctx.fillStyle =
      isWindup || isLunge
        ? '#be123c'
        : isRecover
          ? '#581c87'
          : rageRatio > 0.55
            ? '#9f1239'
            : '#6b21a8';
    ctx.beginPath();
    ctx.ellipse(0, 0, fel.radius * 1.08, fel.radius * 0.78, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 2.8;
    ctx.strokeStyle = '#14081c';
    ctx.stroke();

    // Spined dorsal ridge
    ctx.strokeStyle = isWindup || isLunge ? '#fef08a' : rageRatio > 0.5 ? '#fda4af' : '#e879f9';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(-16, 0);
    ctx.lineTo(10, 0);
    ctx.stroke();

    // Swept mana-sensing tentacles / horns
    ctx.strokeStyle = '#f0abfc';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(6, -12);
    ctx.quadraticCurveTo(-12, -28, -26, -21);
    ctx.moveTo(6, 12);
    ctx.quadraticCurveTo(-12, 28, -26, 21);
    ctx.stroke();

    // Snapping jaws & teeth
    const jawSpread = isWindup
      ? 10 + windupProgress * 4.5
      : isLunge || fel.chompTimer > 0
        ? 11.5
        : isRecover
          ? 3.2
          : 4.5 + Math.abs(Math.sin(t * 10)) * 3.5;
    ctx.fillStyle = '#1b071e';
    ctx.beginPath();
    ctx.moveTo(15, -jawSpread);
    ctx.lineTo(34, -jawSpread - 3);
    ctx.lineTo(34, jawSpread + 3);
    ctx.lineTo(15, jawSpread);
    ctx.closePath();
    ctx.fill();

    // Fangs
    ctx.fillStyle = '#fff1f2';
    ctx.beginPath();
    ctx.moveTo(26, -jawSpread - 1);
    ctx.lineTo(31, -jawSpread + 4);
    ctx.lineTo(22, -jawSpread + 1);
    ctx.moveTo(26, jawSpread + 1);
    ctx.lineTo(31, jawSpread - 4);
    ctx.lineTo(22, jawSpread - 1);
    ctx.fill();

    // Burning fel green/crimson/gold eyes
    ctx.fillStyle = isWindup || isLunge ? '#fef08a' : rageRatio > 0.65 ? '#fde047' : '#a3e635';
    ctx.beginPath();
    ctx.arc(13, -7.5, isWindup ? 3.8 : 3.2, 0, Math.PI * 2);
    ctx.arc(13, 7.5, isWindup ? 3.8 : 3.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();

    // Status rings on Felhound: Retarget pause arc, Root slow vines, Rage aura, or Confused ? marks
    if (isRetargeting) {
      const retargetFrac = Math.max(0, Math.min(1, fel.decayTimer / Math.max(0.05, FELHOUND_RETARGET_PAUSE)));
      ctx.save();
      ctx.strokeStyle = 'rgba(253, 224, 71, 0.85)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, fel.radius + 9, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * retargetFrac);
      ctx.stroke();
      ctx.restore();
    }

    if (fel.rootedSlowTimer > 0) {
      ctx.save();
      ctx.strokeStyle = '#34d399';
      ctx.lineWidth = 2.6;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.arc(0, 0, fel.radius + 8, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Hot-potato hold-time escalation indicator (past 3s on same holder)
    const holdOvertime = Math.max(0, fel.focusTime - FELHOUND_HOLD_ESCALATION_DELAY);
    if (holdOvertime > 0 && !isRetargeting) {
      const heatAlpha = Math.min(0.88, 0.3 + holdOvertime * 0.08);
      ctx.save();
      ctx.strokeStyle = `rgba(244, 63, 94, ${heatAlpha})`;
      ctx.lineWidth = 2.4 + Math.min(2.2, holdOvertime * 0.25);
      ctx.beginPath();
      ctx.arc(0, 0, fel.radius + 7 + Math.sin(t * 16) * 2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    if (fel.angerLevel > 0.15) {
      ctx.save();
      ctx.strokeStyle = `rgba(239, 68, 68, ${Math.min(0.95, 0.4 + fel.angerLevel * 0.2)})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, fel.radius + 10 + Math.sin(t * 20) * 2.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    if (fel.confusedTimer > 0) {
      ctx.save();
      ctx.font = '800 16px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      const bob = Math.sin(t * 14) * 3;
      ctx.fillStyle = '#09070a';
      ctx.fillText('? ?', 1, -fel.radius - 23 + bob);
      ctx.fillStyle = '#e9d5ff';
      ctx.fillText('? ?', 0, -fel.radius - 24 + bob);
      ctx.restore();
    }

    // Overhead speed readout (Current / Base)
    const statusPrefix = isWindup
      ? 'BITING! '
      : isRecover
        ? 'WHIFFED '
        : isRetargeting
          ? 'RETARGET '
          : fel.angerLevel > 0.25
            ? 'ENRAGED '
            : holdOvertime >= 2.0
              ? 'LOCKED ON '
              : fel.rootedSlowTimer > 0
                ? 'SLOWED '
                : '';
    const label = `${statusPrefix}FELHOUND ${Math.round(fel.speed)} / ${Math.round(fel.baseSpeed)}`;
    ctx.font = '700 10px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#09070a';
    ctx.fillText(label, 1, -fel.radius - 11);
    ctx.fillStyle =
      isWindup || isLunge
        ? '#fef08a'
        : isRetargeting
          ? '#fde047'
          : isRecover
            ? '#c4b5fd'
            : fel.angerLevel > 0.25
              ? '#fca5a5'
              : rageRatio > 0.55
                ? '#fda4af'
                : '#e879f9';
    ctx.fillText(label, 0, -fel.radius - 12);

    ctx.restore();
  }

  private drawHotPotatoBall(
    ctx: CanvasRenderingContext2D,
    ball: HotPotatoBall,
    t: number
  ): void {
    // Trail when thrown (batched without per-segment save/restore)
    if (!this.lowFxMode && ball.trail.length > 0) {
      ctx.fillStyle = '#fde047';
      for (let i = 0; i < ball.trail.length; i++) {
        const tr = ball.trail[i];
        const frac = (i + 1) / ball.trail.length;
        ctx.globalAlpha = frac * 0.55;
        ctx.beginPath();
        ctx.arc(tr.x, tr.y, ball.radius * (0.35 + frac * 0.6), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    const pulse = 1 + Math.sin(t * 14) * 0.14;
    const r = ball.radius * pulse;

    ctx.save();
    ctx.translate(ball.x, ball.y);

    if (this.ballGlowSprite) {
      const gr = r * 2.8;
      ctx.drawImage(this.ballGlowSprite, -gr, -gr, gr * 2, gr * 2);
    }

    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fillStyle = '#facc15';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(-r * 0.22, -r * 0.22, r * 0.42, 0, Math.PI * 2);
    ctx.fillStyle = '#fffbeb';
    ctx.fill();

    ctx.restore();
  }

  private drawLavaPatch(ctx: CanvasRenderingContext2D, patch: LavaPatch, t: number): void {
    const fade = Math.min(1, patch.life / 1.8);
    const pulse = 1 + Math.sin(t * 7 + patch.id) * 0.04;
    const r = patch.radius * pulse;

    ctx.save();
    ctx.translate(patch.x, patch.y);
    ctx.globalAlpha = fade;

    if (this.lavaPatchSprite) {
      ctx.drawImage(this.lavaPatchSprite, -r, -r, r * 2, r * 2);
    } else {
      ctx.fillStyle = 'rgba(249, 115, 22, 0.82)';
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Jagged scorched rim
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.88, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(251, 146, 60, 0.72)';
    ctx.lineWidth = 2.2;
    ctx.setLineDash([6, 4]);
    ctx.stroke();
    ctx.restore();
  }

  private drawRootZone(ctx: CanvasRenderingContext2D, rz: RootZone, t: number): void {
    const fade = Math.min(1, rz.life / 0.55);
    const ratio = Math.max(0, Math.min(1, rz.life / rz.maxLife));

    ctx.save();
    ctx.translate(rz.x, rz.y);
    ctx.globalAlpha = fade;

    const grad = ctx.createRadialGradient(0, 0, 4, 0, 0, rz.radius);
    grad.addColorStop(0, 'rgba(52, 211, 153, 0.34)');
    grad.addColorStop(0.7, 'rgba(16, 185, 129, 0.22)');
    grad.addColorStop(1, 'rgba(6, 78, 59, 0.06)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, rz.radius, 0, Math.PI * 2);
    ctx.fill();

    // Rotating thorny rune ring
    ctx.save();
    ctx.rotate(t * 0.9);
    ctx.beginPath();
    ctx.arc(0, 0, rz.radius, 0, Math.PI * 2);
    ctx.strokeStyle = '#34d399';
    ctx.lineWidth = 2.2;
    ctx.setLineDash([8, 6]);
    ctx.stroke();
    ctx.setLineDash([]);

    // Grasping briar spikes pointing inward
    ctx.strokeStyle = 'rgba(110, 231, 183, 0.75)';
    ctx.lineWidth = 1.8;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const ox = Math.cos(a) * rz.radius;
      const oy = Math.sin(a) * rz.radius;
      const ix = Math.cos(a + 0.22) * (rz.radius * 0.62);
      const iy = Math.sin(a + 0.22) * (rz.radius * 0.62);
      ctx.beginPath();
      ctx.moveTo(ox, oy);
      ctx.lineTo(ix, iy);
      ctx.stroke();
    }
    ctx.restore();

    // Duration progress arc
    ctx.beginPath();
    ctx.arc(0, 0, rz.radius + 3.5, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ratio);
    ctx.strokeStyle = 'rgba(167, 243, 208, 0.8)';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.restore();
  }

  private drawMeteorTelegraph(ctx: CanvasRenderingContext2D, m: MeteorStrike, t: number): void {
    const progress = 1 - Math.max(0, Math.min(1, m.timer / m.maxTimer));
    const pulse = 0.55 + Math.sin(t * 22) * 0.2;

    ctx.save();
    ctx.translate(m.x, m.y);

    // Outer danger zone fill
    const isSkill = Boolean(m.isSkillMeteor);
    ctx.beginPath();
    ctx.arc(0, 0, m.radius, 0, Math.PI * 2);
    ctx.fillStyle = isSkill
      ? `rgba(217, 70, 239, ${0.14 + progress * 0.22})`
      : `rgba(239, 68, 68, ${0.14 + progress * 0.24})`;
    ctx.fill();
    ctx.strokeStyle = isSkill
      ? `rgba(249, 115, 22, ${0.72 + pulse * 0.25})`
      : `rgba(251, 146, 60, ${0.6 + pulse * 0.35})`;
    ctx.lineWidth = isSkill ? 3 : 2.5;
    ctx.stroke();

    // Expanding inner fill showing exact impact timing
    ctx.beginPath();
    ctx.arc(0, 0, m.radius * progress, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(249, 115, 22, ${0.24 + progress * 0.36})`;
    ctx.fill();
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 1.8;
    ctx.stroke();

    // Crosshair lines
    ctx.strokeStyle = isSkill ? 'rgba(240, 171, 252, 0.65)' : 'rgba(254, 240, 138, 0.45)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-m.radius * 0.45, 0);
    ctx.lineTo(m.radius * 0.45, 0);
    ctx.moveTo(0, -m.radius * 0.45);
    ctx.lineTo(0, m.radius * 0.45);
    ctx.stroke();

    ctx.restore();
  }

  private drawFallingMeteorRock(ctx: CanvasRenderingContext2D, m: MeteorStrike, _t: number): void {
    const remaining = Math.max(0, Math.min(1, m.timer / m.maxTimer));
    // Descend steeply from upper-right sky onto (m.x, m.y)
    const offsetX = remaining * 260;
    const offsetY = -remaining * 420;
    const rx = m.x + offsetX;
    const ry = m.y + offsetY;
    const rockR = Math.max(10, m.radius * 0.42) * (0.65 + (1 - remaining) * 0.45);

    ctx.save();
    // Blazing sky streak behind meteor
    const trailGrad = ctx.createLinearGradient(rx, ry, rx + 70, ry - 110);
    trailGrad.addColorStop(0, 'rgba(254, 240, 138, 0.9)');
    trailGrad.addColorStop(0.45, 'rgba(249, 115, 22, 0.55)');
    trailGrad.addColorStop(1, 'rgba(220, 38, 38, 0)');
    ctx.strokeStyle = trailGrad;
    ctx.lineWidth = rockR * 1.45;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(rx, ry);
    ctx.lineTo(rx + 68, ry - 108);
    ctx.stroke();

    // Molten rock core
    ctx.translate(rx, ry);
    ctx.beginPath();
    ctx.arc(0, 0, rockR, 0, Math.PI * 2);
    ctx.fillStyle = '#7c2d12';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#fb923c';
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(-rockR * 0.18, rockR * 0.18, rockR * 0.52, 0, Math.PI * 2);
    ctx.fillStyle = '#fef08a';
    ctx.fill();
    ctx.restore();
  }

  private drawLavaBall(ctx: CanvasRenderingContext2D, lb: LavaBallEntity, t: number): void {
    const pulse = 1 + Math.sin(t * 11 + lb.id) * 0.06;
    const r = lb.radius * pulse;

    ctx.save();
    ctx.translate(lb.x, lb.y);

    // Outer molten corona (cached glow sprite)
    if (this.lavaBallAuraSprite) {
      const ar = r * 1.9;
      ctx.drawImage(this.lavaBallAuraSprite, -ar, -ar, ar * 2, ar * 2);
    }

    // Rolling basalt-magma sphere
    ctx.rotate(t * 3.2 * (lb.id % 2 === 0 ? 1 : -1));
    ctx.fillStyle = '#ea580c';
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 2.6;
    ctx.strokeStyle = '#fef08a';
    ctx.stroke();

    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.arc(-r * 0.18, -r * 0.18, r * 0.56, 0, Math.PI * 2);
    ctx.fill();

    // Glowing magma veins
    ctx.strokeStyle = 'rgba(124, 45, 18, 0.55)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.62, 0.4, 2.3);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.58, 3.5, 5.4);
    ctx.stroke();

    ctx.restore();
  }

  private drawProjectile(ctx: CanvasRenderingContext2D, proj: Projectile, t: number): void {
    const isRootOrb = proj.kind === 'root_orb';
    const isSwapBolt = proj.kind === 'swap_bolt';
    const hasFrost = (proj.frostSlow ?? 0) > 0;
    const hasGravity = (proj.gravityRadius ?? 0) > 0;
    const hasRicochet = (proj.ricochetsLeft ?? 0) > 0;

    if (!this.lowFxMode && proj.trail.length > 0) {
      ctx.fillStyle = isSwapBolt
        ? '#e879f9'
        : isRootOrb
          ? '#34d399'
          : hasFrost
            ? '#38bdf8'
            : proj.lavaBoosted
              ? '#facc15'
              : proj.supercharged
                ? '#fef08a'
                : '#f97316';
      const maxAlpha = proj.supercharged || isSwapBolt ? 0.68 : 0.46;
      for (let i = 0; i < proj.trail.length; i++) {
        const tr = proj.trail[i];
        const frac = (i + 1) / proj.trail.length;
        ctx.globalAlpha = frac * maxAlpha;
        ctx.beginPath();
        ctx.arc(tr.x, tr.y, tr.r * (0.35 + frac * 0.65), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    const pulse = 1 + Math.sin(t * 28 + proj.id) * 0.06;
    const r = proj.radius * pulse;

    ctx.save();
    ctx.translate(proj.x, proj.y);

    if (isSwapBolt) {
      if (this.felAuraSprite) {
        const gr = r * 2.5;
        ctx.drawImage(this.felAuraSprite, -gr, -gr, gr * 2, gr * 2);
      }
      ctx.save();
      ctx.rotate(t * 11);
      ctx.strokeStyle = '#f0abfc';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(0, 0, r + 5, 0, Math.PI * 1.1);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, r + 5, Math.PI, Math.PI * 2.1);
      ctx.stroke();
      ctx.restore();

      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fillStyle = '#d946ef';
      ctx.fill();
      ctx.lineWidth = 2.2;
      ctx.strokeStyle = '#fdf4ff';
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(0, 0, r * 0.45, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.restore();
      return;
    }

    if (isRootOrb) {
      if (this.rootGlowSprite) {
        const gr = r * 2.4;
        ctx.drawImage(this.rootGlowSprite, -gr, -gr, gr * 2, gr * 2);
      }

      ctx.rotate(t * 6);
      ctx.beginPath();
      ctx.arc(0, 0, r + 4, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(110, 231, 183, 0.85)';
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 4]);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fillStyle = '#10b981';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#d1fae5';
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(0, 0, r * 0.48, 0, Math.PI * 2);
      ctx.fillStyle = '#ecfdf5';
      ctx.fill();
      ctx.restore();
      return;
    }

    // Gravity Well subtle swirling vortex ring
    if (hasGravity) {
      const vr = Math.max(r + 20, (proj.gravityRadius ?? 96) * 0.62);
      ctx.save();
      ctx.rotate(-t * 3.8);
      ctx.strokeStyle = 'rgba(192, 132, 252, 0.45)';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([7, 7]);
      ctx.beginPath();
      ctx.arc(0, 0, vr, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    const glowSprite = proj.lavaBoosted
      ? this.lavaBoostGlowSprite
      : proj.supercharged
        ? this.superGlowSprite
        : this.fireGlowSprite;
    if (glowSprite) {
      const gr = r * (proj.lavaBoosted ? 3.0 : proj.supercharged ? 2.6 : 2.0);
      ctx.drawImage(glowSprite, -gr, -gr, gr * 2, gr * 2);
    }

    // Boomerang spinning crescent blades
    if (proj.isBoomerang) {
      ctx.save();
      ctx.rotate(t * 14);
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(0, 0, r + 5, 0, Math.PI * 0.72);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, r + 5, Math.PI, Math.PI * 1.72);
      ctx.stroke();
      ctx.restore();
    }

    // Ricochet golden rim indicator
    if (hasRicochet) {
      ctx.beginPath();
      ctx.arc(0, 0, r + 3.5, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.75)';
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }

    if (proj.hasSplash || proj.lavaBoosted) {
      const fusePct = proj.hasSplash
        ? Math.max(0, Math.min(1, proj.age / Math.max(0.1, proj.maxAge)))
        : 0;
      if (proj.hasSplash && fusePct > 0.45) {
        const warnAlpha = ((fusePct - 0.45) / 0.55) * 0.45;
        const blastR = Math.max(88, r * 2.9);
        ctx.beginPath();
        ctx.arc(0, 0, blastR * (0.45 + fusePct * 0.55), 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(251, 146, 60, ${warnAlpha.toFixed(2)})`;
        ctx.lineWidth = 1.8;
        ctx.setLineDash([6, 6]);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      ctx.beginPath();
      ctx.arc(0, 0, r + 4.5 + fusePct * 3.5, 0, Math.PI * 2);
      ctx.strokeStyle =
        proj.lavaBoosted || fusePct > 0.72
          ? 'rgba(254, 240, 138, 0.92)'
          : 'rgba(251, 146, 60, 0.68)';
      ctx.lineWidth = proj.lavaBoosted || fusePct > 0.72 ? 2.8 : 2;
      ctx.setLineDash([5, 5]);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fillStyle = proj.lavaBoosted
      ? '#fef08a'
      : hasFrost
        ? '#38bdf8'
        : proj.supercharged
          ? '#fde047'
          : '#f97316';
    ctx.fill();
    ctx.lineWidth = proj.supercharged ? 2.8 : 2;
    ctx.strokeStyle = proj.supercharged
      ? '#ffffff'
      : hasFrost
        ? '#e0f2fe'
        : proj.hasHoming
          ? '#fef08a'
          : proj.color;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, 0, r * 0.52, 0, Math.PI * 2);
    ctx.fillStyle = hasFrost ? '#f0f9ff' : '#fffbeb';
    ctx.fill();

    ctx.restore();
  }
}
