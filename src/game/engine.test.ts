import { describe, expect, it } from "vitest";
import { BUG_SPECS, GameEngine, canPlaceFirewall, damageUptime, getWaveQueue } from "./engine";

describe("Uptime Arcade rules", () => {
  it("subtracts each bug's documented damage from uptime and never goes below zero", () => {
    expect(damageUptime(100, "404")).toBe(93);
    expect(damageUptime(100, "SSL Expired")).toBe(95);
    expect(damageUptime(100, "502 Gateway")).toBe(86);
    expect(damageUptime(100, "Memory Leak")).toBe(90);
    expect(damageUptime(5, "502 Gateway")).toBe(0);
  });

  it("includes every threat in the first wave", () => {
    const queue = getWaveQueue(1);
    expect(queue).toHaveLength(8);
    expect(new Set(queue)).toEqual(new Set(Object.keys(BUG_SPECS)));
  });

  it("adds two threats each wave up to the arena cap", () => {
    expect(getWaveQueue(2)).toHaveLength(10);
    expect(getWaveQueue(3)).toHaveLength(12);
    expect(getWaveQueue(30)).toHaveLength(30);
  });

  it("limits firewall placement to stocked charges, inside the arena, outside the core", () => {
    expect(canPlaceFirewall(200, 200, 1000, 600, 3)).toBe(true);
    expect(canPlaceFirewall(200, 200, 1000, 600, 0)).toBe(false);
    expect(canPlaceFirewall(20, 200, 1000, 600, 3)).toBe(false);
    expect(canPlaceFirewall(500, 300, 1000, 600, 3)).toBe(false);
  });

  it("uses a firewall charge only for a valid placement", () => {
    const engine = new GameEngine();
    engine.start();
    expect(engine.placeFirewall(500, 300)).toBe(false);
    expect(engine.firewallCharges).toBe(3);
    expect(engine.placeFirewall(200, 200)).toBe(true);
    expect(engine.firewallCharges).toBe(2);
  });

  it("awards the bug's request value when a patch resolves it", () => {
    const engine = new GameEngine();
    engine.start();
    engine.bugs = [
      {
        id: 1,
        kind: "404",
        x: 300,
        y: 200,
        hp: 1,
        maxHp: 2,
        age: 0,
        hitFlash: 0,
      },
    ];
    engine.projectiles = [{ id: 2, x: 300, y: 200, vx: 0, vy: 0, life: 1 }];
    engine.update(0.016);
    expect(engine.requests).toBe(100);
    expect(engine.bugs).toHaveLength(0);
  });

  it("ends the run when incoming bugs reduce uptime to zero", () => {
    const engine = new GameEngine();
    engine.start();
    engine.uptime = 5;
    engine.bugs = [
      {
        id: 1,
        kind: "502 Gateway",
        x: engine.center.x,
        y: engine.center.y + 60,
        hp: 6,
        maxHp: 6,
        age: 0,
        hitFlash: 0,
      },
    ];
    engine.update(0.016);
    expect(engine.uptime).toBe(0);
    expect(engine.phase).toBe("gameover");
  });
});
