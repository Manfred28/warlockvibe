import { ARENA_INITIAL_RADIUS, FELHOUND_ARENA_RADIUS } from './constants';
import { WarlockEngine } from './engine';
import { FelhoundEntity, HotPotatoBall, PlayerState, Projectile } from './types';

const BASALT_FLOOR_SRC = `${import.meta.env.BASE_URL}src/assets/images/basalt_arena_floor_1795950261072.jpg`;

export class WarlockRenderer {
  private floorImg: HTMLImageElement | null = null;
  private floorLoaded = false;
  private lavaEmbers: Array<{ x: number; y: number; r: number; speed: number; phase: number }> = [];

  constructor() {
    if (typeof Image !== 'undefined') {
      const img = new Image();
      img.onload = () => {
        this.floorLoaded = true;
      };
      img.src = BASALT_FLOOR_SRC;
      this.floorImg = img;
    }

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

  public getWorldScale(width: number, height: number, isFelhound = false): number {
    const minDim = Math.min(width, height);
    // Fit the 435-radius lava arena or the wider 510-radius Felhound kiting arena cleanly inside viewport
    return Math.max(0.38, Math.min(1.18, minDim / (isFelhound ? 1140 : 1040)));
  }

  public screenToWorld(
    screenX: number,
    screenY: number,
    canvasWidth: number,
    canvasHeight: number,
    isFelhound = false
  ): { x: number; y: number } {
    const scale = this.getWorldScale(canvasWidth, canvasHeight, isFelhound);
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
    const scale = this.getWorldScale(width, height, isFelhound);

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

    // 3. Stalker Sightline from Felhound to Ball/Holder
    if (isFelhound && engine.felhound && engine.ball) {
      this.drawFelhoundSightline(ctx, engine.felhound, engine.ball, timeSec);
    }

    // 4. Shockwaves
    for (const sw of engine.shockwaves) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, sw.radius, 0, Math.PI * 2);
      ctx.strokeStyle = sw.color;
      ctx.globalAlpha = Math.max(0, sw.alpha);
      ctx.lineWidth = sw.lineWidth;
      ctx.stroke();
      ctx.restore();
    }

    // 5. Player Afterimages
    for (const p of engine.players) {
      for (const img of p.afterimages) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(img.x, img.y, p.radius * 0.9, 0, Math.PI * 2);
        ctx.fillStyle = p.color;
        ctx.globalAlpha = Math.max(0, img.alpha * 0.45);
        ctx.fill();
        ctx.restore();
      }
    }

    // 6. Warlocks (stay Warlocks in both Combat and Hungry Hungry Felhound!)
    for (const p of engine.players) {
      if (!p.alive) continue;
      const isLocal = p.id === localPlayerId;
      const holdsBall = isFelhound && engine.ball?.holderId === p.id;
      this.drawWarlock(ctx, p, isLocal, isFelhound, holdsBall, timeSec);
    }

    // 7. Giant Chasing Felhound NPC & Hot Potato Ball
    if (isFelhound && engine.felhound) {
      this.drawFelhoundBeast(ctx, engine.felhound, timeSec);
    }
    if (isFelhound && engine.ball) {
      this.drawHotPotatoBall(ctx, engine.ball, timeSec);
    }

    // 8. Fireball Projectiles
    for (const proj of engine.projectiles) {
      this.drawProjectile(ctx, proj, timeSec);
    }

    // 9. Particles
    for (const pt of engine.particles) {
      ctx.save();
      ctx.globalAlpha = pt.alpha;
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 10. Floating Combat Callouts
    for (const ft of engine.floatingTexts) {
      const alpha = Math.min(1, (ft.life / ft.maxLife) * 1.4);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = `700 ${Math.round(13 * ft.scale)}px "JetBrains Mono", monospace`;
      ctx.textAlign = 'center';
      ctx.fillStyle = '#09070a';
      ctx.fillText(ft.text, ft.x + 1.5, ft.y + 1.5);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
      ctx.restore();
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
    const bgGrad = ctx.createRadialGradient(
      width * 0.5,
      height * 0.5,
      40,
      width * 0.5,
      height * 0.5,
      Math.max(width, height) * 0.72
    );
    bgGrad.addColorStop(0, '#7c2d12');
    bgGrad.addColorStop(0.45, '#59160a');
    bgGrad.addColorStop(0.8, '#2b0906');
    bgGrad.addColorStop(1, '#140505');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, width, height);

    ctx.save();
    const cellCount = 14;
    for (let i = 0; i < cellCount; i++) {
      const angle = (i / cellCount) * Math.PI * 2 + t * 0.08;
      const dist = 140 + ((i * 73) % 340) + Math.sin(t * 0.6 + i) * 28;
      const cx = width * 0.5 + Math.cos(angle) * dist;
      const cy = height * 0.5 + Math.sin(angle) * dist * 0.72;
      const r = 90 + (i % 4) * 38 + Math.sin(t * 1.4 + i * 1.7) * 14;

      const magma = ctx.createRadialGradient(cx, cy, 4, cx, cy, r);
      magma.addColorStop(0, 'rgba(251, 146, 60, 0.36)');
      magma.addColorStop(0.45, 'rgba(234, 88, 12, 0.18)');
      magma.addColorStop(1, 'rgba(124, 45, 18, 0)');
      ctx.fillStyle = magma;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.strokeStyle = 'rgba(253, 186, 116, 0.16)';
    ctx.lineWidth = 2;
    for (let row = 0; row < 7; row++) {
      const baseY = (height / 7) * (row + 0.5);
      ctx.beginPath();
      for (let x = 0; x <= width; x += 64) {
        const y = baseY + Math.sin(x * 0.008 + t * 0.8 + row * 1.3) * 22;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }

    for (const e of this.lavaEmbers) {
      const ex = ((e.x + width * 0.5 + Math.sin(t * 0.7 + e.phase) * 26) % width + width) % width;
      const ey = ((e.y + height * 0.5 - t * e.speed) % height + height) % height;
      const alpha = 0.25 + 0.35 * Math.sin(t * 3 + e.phase);
      ctx.fillStyle = `rgba(253, 224, 71, ${alpha})`;
      ctx.beginPath();
      ctx.arc(ex, ey, e.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawFelhoundBackdrop(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    t: number
  ): void {
    const bgGrad = ctx.createRadialGradient(
      width * 0.5,
      height * 0.5,
      40,
      width * 0.5,
      height * 0.5,
      Math.max(width, height) * 0.72
    );
    bgGrad.addColorStop(0, '#1e1330');
    bgGrad.addColorStop(0.55, '#110b1c');
    bgGrad.addColorStop(1, '#08050d');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, width, height);

    for (const e of this.lavaEmbers) {
      const ex = ((e.x + width * 0.5 + Math.cos(t * 0.6 + e.phase) * 24) % width + width) % width;
      const ey = ((e.y + height * 0.5 - t * e.speed * 0.6) % height + height) % height;
      ctx.fillStyle = 'rgba(192, 132, 252, 0.22)';
      ctx.beginPath();
      ctx.arc(ex, ey, e.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private drawArenaPlatform(
    ctx: CanvasRenderingContext2D,
    engine: WarlockEngine,
    t: number,
    isFelhound: boolean
  ): void {
    const r = engine.arenaRadius;

    if (!isFelhound && r < ARENA_INITIAL_RADIUS - 4) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(0, 0, ARENA_INITIAL_RADIUS, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(251, 146, 60, 0.16)';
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
      const texSize = Math.max(ARENA_INITIAL_RADIUS, FELHOUND_ARENA_RADIUS) * 2.16;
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
    for (const ringR of [105, 215, 325, 430]) {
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
      ctx.arc(0, 0, FELHOUND_ARENA_RADIUS + 8, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(192, 132, 252, 0.25)';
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

  private drawWarlock(
    ctx: CanvasRenderingContext2D,
    p: PlayerState,
    isLocal: boolean,
    isFelhound: boolean,
    holdsBall: boolean,
    t: number
  ): void {
    const speed = Math.hypot(p.vx, p.vy);
    const stretch = p.dashTimer > 0 ? 1.22 : 1 + Math.min(0.1, speed / 3200);
    const squash = 1 / Math.sqrt(stretch);

    ctx.save();
    ctx.translate(p.x, p.y);

    if (p.invulnTimer > 0 && Math.floor(t * 16) % 2 === 0) {
      ctx.globalAlpha = 0.62;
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
      ctx.strokeStyle = 'rgba(254, 240, 138, 0.5)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    // Body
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
    ctx.globalAlpha = p.invulnTimer > 0 && Math.floor(t * 16) % 2 === 0 ? 0.62 : 1;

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

    const readyGlow = isFelhound ? holdsBall && p.fireballCd <= 0 : p.fireballCd <= 0;
    ctx.beginPath();
    ctx.arc(27 + recoilOffset, 6, readyGlow ? 4.5 : 2.6, 0, Math.PI * 2);
    ctx.fillStyle = readyGlow ? (isFelhound ? '#fde047' : '#fb923c') : '#713f12';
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

    // Overhead HUD: Ball indicator in Felhound, HP bar + lives in Combat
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

      if (p.livesRemaining > 0) {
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
    const rageRatio = Math.max(0, Math.min(1, (fel.speed - fel.baseSpeed) / (fel.maxSpeed - fel.baseSpeed)));
    const stride = Math.sin(fel.stridePhase) * 6;
    const chompBoost = fel.chompTimer > 0 ? 1.24 : 1.0;

    ctx.save();
    ctx.translate(fel.x, fel.y);

    // Threat aura that grows fiercer as the Felhound accelerates
    const auraR = fel.radius * (1.8 + rageRatio * 0.8);
    const aura = ctx.createRadialGradient(0, 0, 6, 0, 0, auraR);
    aura.addColorStop(0, `rgba(244, 63, 94, ${0.28 + rageRatio * 0.35})`);
    aura.addColorStop(0.55, `rgba(168, 85, 247, ${0.22 + rageRatio * 0.2})`);
    aura.addColorStop(1, 'rgba(168, 85, 247, 0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(0, 0, auraR, 0, Math.PI * 2);
    ctx.fill();

    // Ground shadow
    ctx.beginPath();
    ctx.ellipse(0, 8, fel.radius * 1.15, fel.radius * 0.8, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
    ctx.fill();

    ctx.save();
    ctx.rotate(fel.angle);
    ctx.scale(chompBoost, 1 / Math.sqrt(chompBoost));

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
    ctx.fillStyle = rageRatio > 0.55 ? '#9f1239' : '#6b21a8';
    ctx.beginPath();
    ctx.ellipse(0, 0, fel.radius * 1.08, fel.radius * 0.78, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 2.8;
    ctx.strokeStyle = '#14081c';
    ctx.stroke();

    // Spined dorsal ridge
    ctx.strokeStyle = rageRatio > 0.5 ? '#fda4af' : '#e879f9';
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
    const jawSpread = fel.chompTimer > 0 ? 11 : 4.5 + Math.abs(Math.sin(t * 10)) * 3.5;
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

    // Burning fel green/crimson eyes
    ctx.fillStyle = rageRatio > 0.65 ? '#fde047' : '#a3e635';
    ctx.beginPath();
    ctx.arc(13, -7.5, 3.2, 0, Math.PI * 2);
    ctx.arc(13, 7.5, 3.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();

    // Overhead speed readout (Current / Base)
    const label = `FELHOUND ${Math.round(fel.speed)} / ${Math.round(fel.baseSpeed)}`;
    ctx.font = '700 10px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#09070a';
    ctx.fillText(label, 1, -fel.radius - 11);
    ctx.fillStyle = rageRatio > 0.55 ? '#fda4af' : '#e879f9';
    ctx.fillText(label, 0, -fel.radius - 12);

    ctx.restore();
  }

  private drawHotPotatoBall(
    ctx: CanvasRenderingContext2D,
    ball: HotPotatoBall,
    t: number
  ): void {
    // Trail when thrown
    for (let i = 0; i < ball.trail.length; i++) {
      const tr = ball.trail[i];
      const frac = (i + 1) / ball.trail.length;
      ctx.save();
      ctx.globalAlpha = frac * 0.55;
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.arc(tr.x, tr.y, ball.radius * (0.35 + frac * 0.6), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    const pulse = 1 + Math.sin(t * 14) * 0.14;
    const r = ball.radius * pulse;

    ctx.save();
    ctx.translate(ball.x, ball.y);

    const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, r * 2.8);
    glow.addColorStop(0, 'rgba(255, 255, 255, 0.98)');
    glow.addColorStop(0.35, 'rgba(250, 204, 21, 0.85)');
    glow.addColorStop(0.7, 'rgba(249, 115, 22, 0.35)');
    glow.addColorStop(1, 'rgba(249, 115, 22, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, r * 2.8, 0, Math.PI * 2);
    ctx.fill();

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

  private drawProjectile(ctx: CanvasRenderingContext2D, proj: Projectile, t: number): void {
    for (let i = 0; i < proj.trail.length; i++) {
      const tr = proj.trail[i];
      const frac = (i + 1) / proj.trail.length;
      ctx.save();
      ctx.globalAlpha = frac * (proj.supercharged ? 0.65 : 0.44);
      ctx.fillStyle = proj.supercharged ? '#fef08a' : '#f97316';
      ctx.beginPath();
      ctx.arc(tr.x, tr.y, tr.r * (0.35 + frac * 0.65), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    const pulse = 1 + Math.sin(t * 28 + proj.id) * 0.06;
    const r = proj.radius * pulse;

    ctx.save();
    ctx.translate(proj.x, proj.y);

    const aura = ctx.createRadialGradient(0, 0, r * 0.2, 0, 0, r * (proj.supercharged ? 2.6 : 2.0));
    if (proj.supercharged) {
      aura.addColorStop(0, 'rgba(255, 255, 255, 0.98)');
      aura.addColorStop(0.35, 'rgba(254, 240, 138, 0.82)');
      aura.addColorStop(0.65, 'rgba(251, 146, 60, 0.45)');
      aura.addColorStop(1, 'rgba(251, 146, 60, 0)');
    } else {
      aura.addColorStop(0, 'rgba(254, 249, 195, 0.95)');
      aura.addColorStop(0.45, 'rgba(249, 115, 22, 0.65)');
      aura.addColorStop(1, 'rgba(220, 38, 38, 0)');
    }
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(0, 0, r * (proj.supercharged ? 2.6 : 2.0), 0, Math.PI * 2);
    ctx.fill();

    if (proj.hasSplash) {
      ctx.beginPath();
      ctx.arc(0, 0, r + 4.5, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(251, 146, 60, 0.65)';
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 5]);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fillStyle = proj.supercharged ? '#fde047' : '#f97316';
    ctx.fill();
    ctx.lineWidth = proj.supercharged ? 2.8 : 2;
    ctx.strokeStyle = proj.supercharged ? '#ffffff' : proj.hasHoming ? '#fef08a' : proj.color;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, 0, r * 0.52, 0, Math.PI * 2);
    ctx.fillStyle = '#fffbeb';
    ctx.fill();

    ctx.restore();
  }
}
