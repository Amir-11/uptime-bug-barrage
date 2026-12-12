import { BUG_SPECS, CORE_RADIUS, type BugKind, type GameEngine } from "./engine";

export interface ArenaPointer {
  x: number;
  y: number;
  visible: boolean;
}

export interface GamePalette {
  grid: string;
  line: string;
  core: string;
  patch: string;
  firewall: string;
  text: string;
  muted: string;
  panel: string;
  danger: string;
  threats: Record<BugKind, string>;
}

export function readPalette(element: HTMLElement): GamePalette {
  const styles = getComputedStyle(element);
  const read = (name: string) => styles.getPropertyValue(name).trim();
  return {
    grid: read("--arena-grid"),
    line: read("--arena-line"),
    core: read("--signal-core"),
    patch: read("--signal-patch"),
    firewall: read("--signal-firewall"),
    text: read("--foreground"),
    muted: read("--muted-foreground"),
    panel: read("--arena-panel"),
    danger: read("--destructive"),
    threats: {
      "404": read("--threat-404"),
      "SSL Expired": read("--threat-ssl"),
      "502 Gateway": read("--threat-502"),
      "Memory Leak": read("--threat-memory"),
    },
  };
}

function particleColor(key: string, palette: GamePalette) {
  if (key === "patch") return palette.patch;
  if (key === "firewall") return palette.firewall;
  if (key === "core") return palette.danger;
  return palette.threats[key as BugKind] ?? palette.patch;
}

export function drawArena(
  canvas: HTMLCanvasElement,
  engine: GameEngine,
  time: number,
  pointer: ArenaPointer,
  palette: GamePalette,
) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const { width, height } = engine;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, width, height);

  const { x: cx, y: cy } = engine.center;

  ctx.save();
  ctx.strokeStyle = palette.line;
  ctx.lineWidth = 1;
  ctx.globalAlpha = 0.3;
  ctx.setLineDash([3, 9]);
  for (const radius of [118, 205, 295]) {
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.setLineDash([]);

  ctx.globalAlpha = 0.2;
  for (let i = 0; i < 12; i += 1) {
    const angle = (i / 12) * Math.PI * 2 + time * 0.015;
    const inner = 84;
    const outer = Math.min(width, height) * 0.44;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(angle) * inner, cy + Math.sin(angle) * inner);
    ctx.lineTo(cx + Math.cos(angle) * outer, cy + Math.sin(angle) * outer);
    ctx.stroke();
  }

  ctx.fillStyle = palette.patch;
  for (let i = 0; i < 8; i += 1) {
    const angle = (i / 8) * Math.PI * 2 + time * 0.015;
    const progress = (time * 0.08 + i * 0.137) % 1;
    const radius = 92 + progress * Math.min(width, height) * 0.33;
    ctx.globalAlpha = (1 - progress) * 0.35;
    ctx.beginPath();
    ctx.arc(cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius, 1.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  for (const barrier of engine.barriers) {
    ctx.save();
    ctx.translate(barrier.x, barrier.y);
    ctx.rotate(barrier.angle);
    const alpha = Math.min(1, barrier.life / 1.5);
    ctx.globalAlpha = alpha;
    ctx.shadowColor = palette.firewall;
    ctx.shadowBlur = 16;
    ctx.fillStyle = palette.firewall;
    ctx.globalAlpha = alpha * 0.16;
    ctx.beginPath();
    ctx.roundRect(-48, -14, 96, 28, 7);
    ctx.fill();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = palette.firewall;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.shadowBlur = 0;
    for (let x = -38; x <= 38; x += 19) {
      ctx.beginPath();
      ctx.moveTo(x, -8);
      ctx.lineTo(x + 8, 8);
      ctx.stroke();
    }
    ctx.fillStyle = palette.firewall;
    ctx.globalAlpha = alpha * 0.25;
    ctx.fillRect(-44, 18, 88, 3);
    ctx.globalAlpha = alpha;
    ctx.fillRect(-44, 18, 88 * Math.max(0, barrier.hp / 100), 3);
    ctx.restore();
  }

  for (const bug of engine.bugs) {
    const spec = BUG_SPECS[bug.kind];
    const color = palette.threats[bug.kind];
    const widths: Record<BugKind, number> = {
      "404": 74,
      "SSL Expired": 122,
      "502 Gateway": 126,
      "Memory Leak": 126,
    };
    const w = widths[bug.kind];
    const h = 36;

    ctx.save();
    ctx.translate(bug.x, bug.y);
    ctx.globalAlpha = 0.18;
    ctx.strokeStyle = color;
    ctx.setLineDash([2, 6]);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(cx - bug.x, cy - bug.y);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.globalAlpha = 1;
    ctx.shadowColor = color;
    ctx.shadowBlur = bug.hitFlash > 0 ? 24 : 10;
    ctx.fillStyle = palette.panel;
    ctx.strokeStyle = color;
    ctx.lineWidth = bug.hitFlash > 0 ? 2 : 1;
    ctx.beginPath();
    ctx.roundRect(-w / 2, -h / 2, w, h, 8);
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;

    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(-w / 2 + 13, 0, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = "600 11px 'IBM Plex Mono', monospace";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(bug.kind, -w / 2 + 23, 0);

    if (bug.maxHp > 1) {
      ctx.globalAlpha = 0.22;
      ctx.fillRect(-w / 2, h / 2 + 5, w, 2);
      ctx.globalAlpha = 1;
      ctx.fillRect(-w / 2, h / 2 + 5, w * (bug.hp / bug.maxHp), 2);
    }
    ctx.restore();
  }

  for (const projectile of engine.projectiles) {
    ctx.save();
    ctx.strokeStyle = palette.patch;
    ctx.fillStyle = palette.patch;
    ctx.shadowColor = palette.patch;
    ctx.shadowBlur = 15;
    ctx.lineWidth = 2;
    ctx.globalAlpha = 0.45;
    ctx.beginPath();
    ctx.moveTo(projectile.x, projectile.y);
    ctx.lineTo(projectile.x - projectile.vx * 0.025, projectile.y - projectile.vy * 0.025);
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.beginPath();
    ctx.arc(projectile.x, projectile.y, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  for (const particle of engine.particles) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, particle.life / particle.maxLife);
    ctx.fillStyle = particleColor(particle.color, palette);
    ctx.fillRect(particle.x, particle.y, particle.size, particle.size);
    ctx.restore();
  }

  drawCore(ctx, engine, time, palette);

  if (pointer.visible && engine.phase === "playing") {
    ctx.save();
    ctx.translate(pointer.x, pointer.y);
    ctx.strokeStyle = palette.patch;
    ctx.fillStyle = palette.patch;
    ctx.globalAlpha = 0.85;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(0, 0, 11 + Math.sin(time * 5) * 1.5, 0, Math.PI * 2);
    ctx.stroke();
    for (const [x, y] of [
      [0, -17],
      [0, 17],
      [-17, 0],
      [17, 0],
    ] as const) {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x * 0.65, y * 0.65);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(0, 0, 1.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function drawCore(
  ctx: CanvasRenderingContext2D,
  engine: GameEngine,
  time: number,
  palette: GamePalette,
) {
  const { x, y } = engine.center;
  const pulse = 1 + Math.sin(time * 2.2) * 0.035;
  const danger = engine.uptime < 35;
  const color = danger || engine.coreFlash > 0 ? palette.danger : palette.core;

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(pulse, pulse);
  ctx.strokeStyle = color;
  ctx.shadowColor = color;
  ctx.shadowBlur = 28;
  ctx.globalAlpha = 0.14;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(0, 0, CORE_RADIUS + 13, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 0.16;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 0, CORE_RADIUS + 10, 0, Math.PI * 2);
  ctx.stroke();
  ctx.globalAlpha = 0.9;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(0, 0, CORE_RADIUS + 10, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (engine.uptime / 100));
  ctx.stroke();
  ctx.globalAlpha = 0.55;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(0, 0, CORE_RADIUS + 17, time * 0.35, time * 0.35 + Math.PI * 0.35);
  ctx.stroke();
  ctx.shadowBlur = 0;

  ctx.globalAlpha = 0.28;
  ctx.setLineDash([4, 7]);
  ctx.beginPath();
  ctx.arc(0, 0, CORE_RADIUS + 24, -time * 0.2, -time * 0.2 + Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.globalAlpha = 1;
  ctx.fillStyle = palette.panel;
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(0, 0, CORE_RADIUS, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.shadowColor = color;
  ctx.shadowBlur = 10;
  ctx.fillStyle = color;
  for (let i = 0; i < 3; i += 1) {
    ctx.globalAlpha = 0.9 - i * 0.18;
    ctx.beginPath();
    ctx.roundRect(-17, -22 + i * 12, 34, 8, 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.fillStyle = palette.panel;
    ctx.fillRect(9, -20 + i * 12, 4, 4);
    ctx.fillStyle = color;
  }
  ctx.shadowBlur = 0;
  ctx.fillStyle = palette.text;
  ctx.textAlign = "center";
  ctx.font = "600 9px 'IBM Plex Mono', monospace";
  ctx.fillText("PRODUCTION", 0, 25);
  ctx.globalAlpha = 0.65;
  ctx.font = "500 7px 'IBM Plex Mono', monospace";
  ctx.fillText(danger ? "CRITICAL" : "SERVER · LIVE", 0, 36);
  ctx.restore();
}
