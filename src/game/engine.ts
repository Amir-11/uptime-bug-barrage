export type GamePhase = "idle" | "playing" | "paused" | "gameover";
export type BugKind = "404" | "SSL Expired" | "502 Gateway" | "Memory Leak";

export interface BugSpec {
  hp: number;
  speed: number;
  damage: number;
  points: number;
  radius: number;
}

export interface Bug {
  id: number;
  kind: BugKind;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  age: number;
  hitFlash: number;
}

export interface Projectile {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
}

export interface Barrier {
  id: number;
  x: number;
  y: number;
  hp: number;
  life: number;
  angle: number;
}

export interface Particle {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
}

export interface GameSnapshot {
  phase: GamePhase;
  uptime: number;
  requests: number;
  wave: number;
  firewallCharges: number;
  threatsRemaining: number;
  intermission: number;
  combo: number;
  multiplier: number;
  shots: number;
  hits: number;
}

export const BUG_SPECS: Record<BugKind, BugSpec> = {
  "404": { hp: 2, speed: 42, damage: 7, points: 100, radius: 23 },
  "SSL Expired": { hp: 1, speed: 72, damage: 5, points: 150, radius: 21 },
  "502 Gateway": { hp: 6, speed: 27, damage: 14, points: 300, radius: 27 },
  "Memory Leak": { hp: 3, speed: 34, damage: 10, points: 250, radius: 24 },
};

export const MAX_UPTIME = 100;
export const MAX_FIREWALLS = 3;
export const CORE_RADIUS = 54;

export function damageUptime(current: number, kind: BugKind): number {
  return Math.max(0, Number((current - BUG_SPECS[kind].damage).toFixed(1)));
}

export function getWaveQueue(wave: number): BugKind[] {
  const safeWave = Math.max(1, Math.floor(wave));
  const count = Math.min(30, 6 + safeWave * 2);
  const rotation: BugKind[] = [
    "404",
    "SSL Expired",
    "404",
    "502 Gateway",
    "Memory Leak",
    "SSL Expired",
    "404",
    "Memory Leak",
  ];

  return Array.from({ length: count }, (_, index) => {
    if (safeWave === 1 && index < 4) {
      return (["404", "SSL Expired", "502 Gateway", "Memory Leak"] as BugKind[])[index]!;
    }
    const offset = safeWave > 3 && index % 5 === 0 ? 3 : 0;
    return rotation[(index + safeWave + offset) % rotation.length]!;
  });
}

export function canPlaceFirewall(
  x: number,
  y: number,
  width: number,
  height: number,
  charges: number,
): boolean {
  if (charges <= 0) return false;
  const margin = 46;
  if (x < margin || x > width - margin || y < margin || y > height - margin) return false;
  return Math.hypot(x - width / 2, y - height / 2) > 104;
}

function makeInitialSnapshot(): GameSnapshot {
  return {
    phase: "idle",
    uptime: MAX_UPTIME,
    requests: 0,
    wave: 1,
    firewallCharges: MAX_FIREWALLS,
    threatsRemaining: 0,
    intermission: 0,
    combo: 0,
    multiplier: 1,
    shots: 0,
    hits: 0,
  };
}

export class GameEngine {
  width = 1000;
  height = 600;
  phase: GamePhase = "idle";
  uptime = MAX_UPTIME;
  requests = 0;
  wave = 1;
  firewallCharges = MAX_FIREWALLS;
  intermission = 0;
  combo = 0;
  comboTimer = 0;
  shots = 0;
  hits = 0;
  coreFlash = 0;
  bugs: Bug[] = [];
  projectiles: Projectile[] = [];
  barriers: Barrier[] = [];
  particles: Particle[] = [];

  private queue: BugKind[] = [];
  private spawnTimer = 0;
  private shotCooldown = 0;
  private nextId = 1;

  get center() {
    return { x: this.width / 2, y: this.height / 2 };
  }

  setSize(width: number, height: number) {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
  }

  start() {
    this.phase = "playing";
    this.uptime = MAX_UPTIME;
    this.requests = 0;
    this.wave = 1;
    this.firewallCharges = MAX_FIREWALLS;
    this.intermission = 0;
    this.combo = 0;
    this.comboTimer = 0;
    this.shots = 0;
    this.hits = 0;
    this.coreFlash = 0;
    this.bugs = [];
    this.projectiles = [];
    this.barriers = [];
    this.particles = [];
    this.queue = getWaveQueue(1);
    this.spawnTimer = 0.45;
    this.shotCooldown = 0;
  }

  togglePause() {
    if (this.phase === "playing") this.phase = "paused";
    else if (this.phase === "paused") this.phase = "playing";
  }

  fire(targetX: number, targetY: number): boolean {
    if (this.phase !== "playing" || this.shotCooldown > 0 || this.intermission > 0) return false;
    const { x, y } = this.center;
    const dx = targetX - x;
    const dy = targetY - y;
    const length = Math.hypot(dx, dy);
    if (length < 20) return false;

    const speed = 650;
    this.projectiles.push({
      id: this.nextId++,
      x,
      y,
      vx: (dx / length) * speed,
      vy: (dy / length) * speed,
      life: 1.4,
    });
    this.shotCooldown = 0.13;
    this.shots += 1;
    this.burst(x + (dx / length) * 58, y + (dy / length) * 58, "patch", 3, 80);
    return true;
  }

  placeFirewall(x: number, y: number): boolean {
    if (
      this.phase !== "playing" ||
      !canPlaceFirewall(x, y, this.width, this.height, this.firewallCharges)
    ) {
      return false;
    }

    const { x: cx, y: cy } = this.center;
    this.barriers.push({
      id: this.nextId++,
      x,
      y,
      hp: 100,
      life: 16,
      angle: Math.atan2(y - cy, x - cx) + Math.PI / 2,
    });
    this.firewallCharges -= 1;
    this.burst(x, y, "firewall", 14, 130);
    return true;
  }

  getSnapshot(): GameSnapshot {
    return {
      ...makeInitialSnapshot(),
      phase: this.phase,
      uptime: this.uptime,
      requests: this.requests,
      wave: this.wave,
      firewallCharges: this.firewallCharges,
      threatsRemaining: this.queue.length + this.bugs.length,
      intermission: this.intermission,
      combo: this.combo,
      multiplier: Math.min(5, 1 + Math.floor(this.combo / 3)),
      shots: this.shots,
      hits: this.hits,
    };
  }

  update(rawDelta: number) {
    const dt = Math.min(rawDelta, 0.04);
    if (this.phase !== "playing") return;

    this.shotCooldown = Math.max(0, this.shotCooldown - dt);
    this.coreFlash = Math.max(0, this.coreFlash - dt * 2.5);
    this.comboTimer -= dt;
    if (this.comboTimer <= 0) this.combo = 0;

    if (this.intermission > 0) {
      this.intermission -= dt;
      if (this.intermission <= 0) {
        this.wave += 1;
        this.queue = getWaveQueue(this.wave);
        this.spawnTimer = 0.5;
        this.intermission = 0;
      }
    } else {
      this.spawnTimer -= dt;
      if (this.queue.length > 0 && this.spawnTimer <= 0) {
        this.spawnBug(this.queue.shift()!);
        this.spawnTimer = Math.max(0.3, 0.9 - this.wave * 0.045);
      }
    }

    this.updateProjectiles(dt);
    this.updateBarriers(dt);
    this.updateBugs(dt);
    this.updateParticles(dt);

    if (
      this.phase === "playing" &&
      this.intermission === 0 &&
      this.queue.length === 0 &&
      this.bugs.length === 0
    ) {
      this.intermission = 3;
      this.firewallCharges = Math.min(MAX_FIREWALLS, this.firewallCharges + 1);
      this.requests += this.wave * 250;
    }
  }

  private spawnBug(kind: BugKind) {
    const spec = BUG_SPECS[kind];
    const edge = Math.floor(Math.random() * 4);
    const pad = 70;
    let x = pad;
    let y = pad;
    if (edge === 0) {
      x = pad + Math.random() * (this.width - pad * 2);
    } else if (edge === 1) {
      x = this.width - pad;
      y = pad + Math.random() * (this.height - pad * 2);
    } else if (edge === 2) {
      x = pad + Math.random() * (this.width - pad * 2);
      y = this.height - pad;
    } else {
      y = pad + Math.random() * (this.height - pad * 2);
    }
    this.bugs.push({
      id: this.nextId++,
      kind,
      x,
      y,
      hp: spec.hp,
      maxHp: spec.hp,
      age: 0,
      hitFlash: 0,
    });
  }

  private updateProjectiles(dt: number) {
    for (const projectile of this.projectiles) {
      projectile.x += projectile.vx * dt;
      projectile.y += projectile.vy * dt;
      projectile.life -= dt;

      for (const bug of this.bugs) {
        if (bug.hp <= 0 || projectile.life <= 0) continue;
        const spec = BUG_SPECS[bug.kind];
        if (Math.hypot(projectile.x - bug.x, projectile.y - bug.y) < spec.radius + 6) {
          projectile.life = 0;
          bug.hp -= 1;
          bug.hitFlash = 1;
          this.hits += 1;
          this.burst(projectile.x, projectile.y, bug.kind, 6, 120);
          if (bug.hp <= 0) this.resolveKill(bug);
        }
      }
    }
    this.projectiles = this.projectiles.filter(
      (p) =>
        p.life > 0 && p.x > -30 && p.x < this.width + 30 && p.y > -30 && p.y < this.height + 30,
    );
    this.bugs = this.bugs.filter((bug) => bug.hp > 0);
  }

  private resolveKill(bug: Bug) {
    this.combo += 1;
    this.comboTimer = 2.5;
    const multiplier = Math.min(5, 1 + Math.floor((this.combo - 1) / 3));
    this.requests += BUG_SPECS[bug.kind].points * multiplier;
    this.burst(bug.x, bug.y, bug.kind, 16, 190);
  }

  private updateBarriers(dt: number) {
    for (const barrier of this.barriers) {
      barrier.life -= dt;
      if (barrier.life <= 0) barrier.hp = 0;
      if (barrier.hp <= 0) this.burst(barrier.x, barrier.y, "firewall", 8, 100);
    }
    this.barriers = this.barriers.filter((barrier) => barrier.hp > 0);
  }

  private updateBugs(dt: number) {
    const { x: cx, y: cy } = this.center;
    for (const bug of this.bugs) {
      bug.age += dt;
      bug.hitFlash = Math.max(0, bug.hitFlash - dt * 5);
      const spec = BUG_SPECS[bug.kind];
      const dx = cx - bug.x;
      const dy = cy - bug.y;
      const distance = Math.hypot(dx, dy);

      if (distance < CORE_RADIUS + spec.radius - 4) {
        bug.hp = 0;
        this.uptime = damageUptime(this.uptime, bug.kind);
        this.combo = 0;
        this.coreFlash = 1;
        this.burst(bug.x, bug.y, bug.kind, 20, 220);
        if (this.uptime <= 0) {
          this.phase = "gameover";
          this.burst(cx, cy, "core", 42, 260);
        }
        continue;
      }

      let blockedBy: Barrier | undefined;
      for (const barrier of this.barriers) {
        if (Math.hypot(bug.x - barrier.x, bug.y - barrier.y) < 44 + spec.radius * 0.35) {
          blockedBy = barrier;
          break;
        }
      }

      if (blockedBy) {
        blockedBy.hp -= (7 + spec.damage * 0.5) * dt;
        bug.x += Math.sin(bug.age * 12) * 0.12;
      } else {
        const waveSpeed = 1 + Math.min(0.5, (this.wave - 1) * 0.035);
        const leakBoost = bug.kind === "Memory Leak" ? 1 + Math.min(0.7, bug.age * 0.045) : 1;
        const speed = spec.speed * waveSpeed * leakBoost;
        bug.x += (dx / distance) * speed * dt;
        bug.y += (dy / distance) * speed * dt;
      }
    }
    this.bugs = this.bugs.filter((bug) => bug.hp > 0);
  }

  private burst(x: number, y: number, color: string, count: number, speed: number) {
    for (let i = 0; i < count; i += 1) {
      const angle = Math.random() * Math.PI * 2;
      const velocity = speed * (0.3 + Math.random() * 0.7);
      const life = 0.25 + Math.random() * 0.45;
      this.particles.push({
        id: this.nextId++,
        x,
        y,
        vx: Math.cos(angle) * velocity,
        vy: Math.sin(angle) * velocity,
        life,
        maxLife: life,
        color,
        size: 1 + Math.random() * 2.5,
      });
    }
  }

  private updateParticles(dt: number) {
    for (const particle of this.particles) {
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      particle.vx *= 0.96;
      particle.vy *= 0.96;
      particle.life -= dt;
    }
    this.particles = this.particles.filter((particle) => particle.life > 0);
  }
}
