import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import {
  Activity,
  Bug,
  ChevronRight,
  CircleHelp,
  Crosshair,
  Gauge,
  MousePointer2,
  Pause,
  Play,
  RotateCcw,
  Server,
  Shield,
  Sparkles,
  Terminal,
  Trophy,
  X,
  Zap,
} from "lucide-react";
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";

import {
  canPlaceFirewall,
  GameEngine,
  getWaveQueue,
  type BugKind,
  type GameSnapshot,
} from "@/game/engine";
import { drawArena, readPalette, type ArenaPointer, type GamePalette } from "@/game/renderer";

const threatDetails: { kind: BugKind; label: string; behavior: string }[] = [
  { kind: "404", label: "Not found", behavior: "Standard inbound bug" },
  { kind: "SSL Expired", label: "Fast & fragile", behavior: "One patch resolves it" },
  { kind: "502 Gateway", label: "Heavy payload", behavior: "Armored, high damage" },
  { kind: "Memory Leak", label: "Accelerating", behavior: "Gets faster over time" },
];

function DropPreview({ x, y, valid }: { x: number; y: number; valid: boolean }) {
  return (
    <motion.div
      className={`drag-ghost ${valid ? "is-valid" : "is-invalid"}`}
      style={{ x: x - 68, y: y - 30 }}
      initial={{ opacity: 0, scale: 0.8 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.8 }}
    >
      <Shield size={17} />
      <span>{valid ? "DEPLOY FIREWALL" : "INVALID ZONE"}</span>
    </motion.div>
  );
}

function MetricCard({
  label,
  value,
  detail,
  icon,
  tone = "default",
  progress,
}: {
  label: string;
  value: string;
  detail: string;
  icon: React.ReactNode;
  tone?: "default" | "core" | "danger";
  progress?: number;
}) {
  return (
    <motion.div
      className={`metric-card metric-${tone}`}
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45 }}
    >
      <div className="metric-topline">
        <span className="metric-icon">{icon}</span>
        <span>{label}</span>
        <span className="metric-detail">{detail}</span>
      </div>
      <div className="metric-value">{value}</div>
      {progress !== undefined && (
        <div className="uptime-track" aria-hidden="true">
          <motion.div
            className="uptime-fill"
            animate={{ width: `${progress}%` }}
            transition={{ type: "spring", stiffness: 120, damping: 22 }}
          />
        </div>
      )}
    </motion.div>
  );
}

export function UptimeArcade() {
  const engineRef = useRef<GameEngine | null>(null);
  if (!engineRef.current) engineRef.current = new GameEngine();
  const engine = engineRef.current;

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const arenaRef = useRef<HTMLDivElement>(null);
  const pointerRef = useRef<ArenaPointer>({ x: 0, y: 0, visible: false });
  const firingRef = useRef(false);
  const firewallDragStart = useRef<{ x: number; y: number } | null>(null);
  const paletteRef = useRef<GamePalette | null>(null);
  const [snapshot, setSnapshot] = useState<GameSnapshot>(() => engine.getSnapshot());
  const [showHelp, setShowHelp] = useState(false);
  const [firewallArmed, setFirewallArmed] = useState(false);
  const [drag, setDrag] = useState<{
    x: number;
    y: number;
    valid: boolean;
    inside: boolean;
    arenaX: number;
    arenaY: number;
  } | null>(null);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    const arena = arenaRef.current;
    const canvas = canvasRef.current;
    if (!arena || !canvas) return;
    paletteRef.current = readPalette(arena);

    const resize = () => {
      const rect = arena.getBoundingClientRect();
      engine.setSize(rect.width, rect.height);
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(arena);

    let frame = 0;
    let previous = performance.now();
    let snapshotTimer = 0;
    const loop = (now: number) => {
      const delta = Math.min((now - previous) / 1000, 0.1);
      previous = now;
      engine.update(delta);
      if (firingRef.current && pointerRef.current.visible) {
        engine.fire(pointerRef.current.x, pointerRef.current.y);
      }
      snapshotTimer += delta;
      if (snapshotTimer > 0.08) {
        setSnapshot(engine.getSnapshot());
        snapshotTimer = 0;
      }
      if (paletteRef.current) {
        drawArena(canvas, engine, now / 1000, pointerRef.current, paletteRef.current);
      }
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    const stopFiring = () => {
      firingRef.current = false;
    };
    window.addEventListener("pointerup", stopFiring);
    window.addEventListener("blur", stopFiring);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      window.removeEventListener("pointerup", stopFiring);
      window.removeEventListener("blur", stopFiring);
    };
  }, [engine]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.code === "Space" && !showHelp) {
        event.preventDefault();
        engine.togglePause();
        setSnapshot(engine.getSnapshot());
      }
      if (event.code === "KeyR" && engine.phase !== "idle") {
        engine.start();
        setShowHelp(false);
        setSnapshot(engine.getSnapshot());
      }
      if (event.code === "Escape") {
        setShowHelp(false);
        setFirewallArmed(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [engine, showHelp]);

  useEffect(() => {
    if (!notice) return;
    const timeout = window.setTimeout(() => setNotice(""), 1800);
    return () => window.clearTimeout(timeout);
  }, [notice]);

  const syncSnapshot = () => setSnapshot(engine.getSnapshot());
  const startGame = () => {
    engine.start();
    firingRef.current = false;
    setFirewallArmed(false);
    setDrag(null);
    setShowHelp(false);
    syncSnapshot();
  };
  const togglePause = () => {
    engine.togglePause();
    syncSnapshot();
  };
  const openHelp = () => {
    if (engine.phase === "playing") engine.togglePause();
    firingRef.current = false;
    setFirewallArmed(false);
    setShowHelp(true);
    syncSnapshot();
  };

  const arenaPoint = (clientX: number, clientY: number) => {
    const rect = arenaRef.current?.getBoundingClientRect();
    if (!rect) return null;
    return { x: clientX - rect.left, y: clientY - rect.top, rect };
  };

  const handleArenaPointerDown = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (event.button !== 0) return;
    const point = arenaPoint(event.clientX, event.clientY);
    if (!point) return;
    pointerRef.current = { x: point.x, y: point.y, visible: true };

    if (firewallArmed) {
      if (engine.placeFirewall(point.x, point.y)) {
        setNotice("Firewall deployed");
        setFirewallArmed(false);
      } else {
        setNotice("Choose a clear zone away from the core");
      }
      syncSnapshot();
      return;
    }

    firingRef.current = true;
    engine.fire(point.x, point.y);
    syncSnapshot();
  };

  const getDrop = (clientX: number, clientY: number) => {
    const point = arenaPoint(clientX, clientY);
    if (!point) return null;
    const inside =
      point.x >= 0 && point.x <= point.rect.width && point.y >= 0 && point.y <= point.rect.height;
    return {
      ...point,
      inside,
      valid:
        inside &&
        canPlaceFirewall(
          point.x,
          point.y,
          point.rect.width,
          point.rect.height,
          engine.firewallCharges,
        ),
    };
  };

  const handleFirewallMove = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (!drag) return;
    const drop = getDrop(event.clientX, event.clientY);
    setDrag({
      x: event.clientX,
      y: event.clientY,
      valid: drop?.valid ?? false,
      inside: drop?.inside ?? false,
      arenaX: drop?.x ?? 0,
      arenaY: drop?.y ?? 0,
    });
  };

  const handleFirewallDrop = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (!drag) return;
    const start = firewallDragStart.current;
    const moved = start ? Math.hypot(event.clientX - start.x, event.clientY - start.y) : 0;
    const drop = getDrop(event.clientX, event.clientY);

    if (moved < 8) {
      setFirewallArmed(true);
      setNotice("Tap a clear arena zone to place the firewall");
    } else if (drop?.valid && engine.placeFirewall(drop.x, drop.y)) {
      setNotice("Firewall deployed");
      setFirewallArmed(false);
    } else {
      setNotice("Drop inside the arena, away from the core");
    }
    firewallDragStart.current = null;
    setDrag(null);
    syncSnapshot();
  };

  const accuracy = snapshot.shots ? Math.round((snapshot.hits / snapshot.shots) * 100) : 0;
  const critical = snapshot.uptime < 35;
  const overlay = showHelp || snapshot.phase !== "playing";
  const waveTotal = getWaveQueue(snapshot.wave).length;
  const waveProgress = Math.max(
    0,
    Math.min(100, ((waveTotal - snapshot.threatsRemaining) / waveTotal) * 100),
  );

  return (
    <MotionConfig reducedMotion="user">
      <div className="site-shell">
        <header className="site-header">
          <a className="site-brand" href="#top" aria-label="Uptime Arcade home">
            <span className="brand-mark">
              <Terminal size={19} />
            </span>
            <span>
              UPTIME<span>//</span>ARCADE
            </span>
          </a>
          <nav className="site-nav" aria-label="Main navigation">
            <a href="#guide">Field guide</a>
            <a href="#threats">Threat library</a>
            <a href="#play">Live console</a>
          </nav>
          <a className="site-play-button" href="#play">
            <Play size={14} fill="currentColor" /> Play now
          </a>
        </header>

        <main className="site-main" id="top">
          <section className="site-hero">
            <motion.div
              className="hero-copy"
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55 }}
            >
              <div className="hero-eyebrow">
                <span className="status-dot" /> THE PRODUCTION SURVIVAL MANUAL
              </div>
              <h1>
                Keep calm.
                <br />
                <em>Ship on.</em>
              </h1>
              <p>
                A hands-on field guide to the internet’s worst day. Learn the threats, master your
                tools, then keep the core online.
              </p>
              <div className="hero-actions">
                <a className="hero-primary" href="#guide">
                  Learn the controls <ChevronRight size={16} />
                </a>
                <a className="hero-secondary" href="#play">
                  Skip to the game
                </a>
              </div>
              <div className="hero-proof">
                <span>
                  <Zap size={13} /> Endless waves
                </span>
                <span>
                  <MousePointer2 size={13} /> Instant play
                </span>
                <span>
                  <Trophy size={13} /> High scores
                </span>
              </div>
            </motion.div>

            <motion.div
              className="hero-diagram"
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.55, delay: 0.1 }}
            >
              <div className="diagram-topline">
                <span>INCIDENT MAP / 001</span>
                <strong>
                  <i /> LIVE
                </strong>
              </div>
              <div className="diagram-stage">
                <div className="diagram-orbit orbit-one" />
                <div className="diagram-orbit orbit-two" />
                <span className="diagram-threat node-404">404</span>
                <span className="diagram-threat node-ssl">SSL Expired</span>
                <span className="diagram-threat node-502">502 Gateway</span>
                <span className="diagram-threat node-memory">Memory Leak</span>
                <div className="diagram-core">
                  <Server size={28} />
                  <strong>PRODUCTION</strong>
                  <small>100% UPTIME</small>
                </div>
              </div>
              <div className="diagram-caption">
                <Crosshair size={14} /> YOU ARE THE LAST LINE OF DEFENSE
              </div>
            </motion.div>
          </section>

          <motion.section
            className="guide-section"
            id="guide"
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
          >
            <div className="section-heading">
              <div>
                <span className="section-kicker">FIELD GUIDE / 01</span>
                <h2>Three moves. Zero downtime.</h2>
              </div>
              <p>Everything you need before your first shift.</p>
            </div>
            <div className="guide-grid">
              <article className="guide-card">
                <div className="guide-card-top">
                  <span>01</span>
                  <MousePointer2 size={22} />
                </div>
                <h3>Patch the problem</h3>
                <p>
                  Click to fire at a bug. Hold the pointer to auto-fire, and aim slightly ahead of
                  fast-moving threats.
                </p>
                <span className="guide-tip">CLICK + HOLD</span>
              </article>
              <article className="guide-card">
                <div className="guide-card-top">
                  <span>02</span>
                  <Shield size={22} />
                </div>
                <h3>Build a perimeter</h3>
                <p>
                  Drag a firewall into the arena, or tap the tool and then tap a clear zone.
                  Barriers slow the attack.
                </p>
                <span className="guide-tip">DRAG OR TAP</span>
              </article>
              <article className="guide-card">
                <div className="guide-card-top">
                  <span>03</span>
                  <Activity size={22} />
                </div>
                <h3>Protect your uptime</h3>
                <p>
                  Every breach lowers uptime. Clear waves for bonuses, chain quick resolves, and
                  never let it reach zero.
                </p>
                <span className="guide-tip">STAY ABOVE 0%</span>
              </article>
            </div>
          </motion.section>

          <section className="threat-guide" id="threats">
            <div className="threat-guide-title">
              <span className="section-kicker">THREAT LIBRARY / 04</span>
              <strong>Know what’s inbound.</strong>
            </div>
            {threatDetails.map((threat, index) => (
              <div className={`threat-guide-item threat-${index}`} key={threat.kind}>
                <i />
                <div>
                  <strong>{threat.kind}</strong>
                  <span>{threat.label}</span>
                </div>
              </div>
            ))}
          </section>

          <div className="game-shell" id="play">
            <header className="game-header">
              <div className="brand-lockup">
                <div className="brand-mark">
                  <Terminal size={20} strokeWidth={2.2} />
                </div>
                <div>
                  <div className="brand-name">
                    DEFENSE<span>//</span>CONSOLE
                  </div>
                  <div className="brand-subtitle">Live production simulation</div>
                </div>
              </div>
              <div className="header-actions">
                <div className={`system-status ${critical ? "status-critical" : ""}`}>
                  <span className="status-dot" />
                  {snapshot.phase === "gameover"
                    ? "CORE OFFLINE"
                    : critical
                      ? "CORE CRITICAL"
                      : "CORE ONLINE"}
                </div>
                <button
                  className="icon-button"
                  onClick={openHelp}
                  aria-label="How to play"
                  title="How to play"
                >
                  <CircleHelp size={18} />
                </button>
                <button
                  className="icon-button"
                  onClick={togglePause}
                  disabled={snapshot.phase === "idle" || snapshot.phase === "gameover"}
                  aria-label={snapshot.phase === "paused" ? "Resume game" : "Pause game"}
                  title="Pause / resume (Space)"
                >
                  {snapshot.phase === "paused" ? <Play size={17} /> : <Pause size={17} />}
                </button>
                <button
                  className="icon-button"
                  onClick={startGame}
                  disabled={snapshot.phase === "idle"}
                  aria-label="Restart game"
                  title="Restart (R)"
                >
                  <RotateCcw size={17} />
                </button>
              </div>
            </header>

            <section className="game-main">
              <section className="metrics-grid" aria-label="Live production metrics">
                <MetricCard
                  label="Uptime"
                  value={`${snapshot.uptime.toFixed(1)}%`}
                  detail={critical ? "CRITICAL" : "SERVICE HEALTH"}
                  icon={<Activity size={15} />}
                  tone={critical ? "danger" : "core"}
                  progress={snapshot.uptime}
                />
                <MetricCard
                  label="Requests Served"
                  value={snapshot.requests.toLocaleString("en-US")}
                  detail={snapshot.multiplier > 1 ? `${snapshot.multiplier}× COMBO` : "TOTAL SCORE"}
                  icon={<Zap size={15} />}
                />
                <MetricCard
                  label="Current Wave"
                  value={String(snapshot.wave).padStart(2, "0")}
                  detail={`${snapshot.threatsRemaining} THREATS INBOUND`}
                  icon={<Bug size={15} />}
                />
              </section>

              <div className="game-layout">
                <section className="arena-column" aria-label="Production defense arena">
                  <div className="arena-frame">
                    <div className="arena-topbar">
                      <div className="arena-title">
                        <Crosshair size={14} /> LIVE TRAFFIC MAP
                      </div>
                      <div
                        className="wave-progress"
                        aria-label={`${Math.round(waveProgress)}% of wave cleared`}
                      >
                        <span>WAVE {String(snapshot.wave).padStart(2, "0")}</span>
                        <div className="wave-progress-track">
                          <motion.div animate={{ width: `${waveProgress}%` }} />
                        </div>
                        <strong>{snapshot.threatsRemaining} LEFT</strong>
                      </div>
                      <div className="arena-coordinates">
                        REGION: PROD-01 <span>·</span> TLS: ACTIVE
                      </div>
                    </div>
                    <div
                      ref={arenaRef}
                      className={`game-arena ${critical ? "is-critical" : ""} ${firewallArmed ? "is-placing" : ""}`}
                    >
                      <canvas
                        ref={canvasRef}
                        className="game-canvas"
                        aria-label="Game arena. Click or tap to fire patches at incoming bugs."
                        onPointerDown={handleArenaPointerDown}
                        onPointerMove={(event) => {
                          const point = arenaPoint(event.clientX, event.clientY);
                          if (point) pointerRef.current = { x: point.x, y: point.y, visible: true };
                        }}
                        onPointerUp={() => {
                          firingRef.current = false;
                        }}
                        onPointerLeave={() => {
                          pointerRef.current.visible = false;
                          firingRef.current = false;
                        }}
                      />

                      {drag?.inside && (
                        <div
                          className={`placement-preview ${drag.valid ? "is-valid" : "is-invalid"}`}
                          style={{ left: drag.arenaX, top: drag.arenaY }}
                        >
                          <Shield size={20} />
                        </div>
                      )}

                      <div className="arena-corner corner-tl" />
                      <div className="arena-corner corner-tr" />
                      <div className="arena-corner corner-bl" />
                      <div className="arena-corner corner-br" />
                      <div className="edge-label edge-top">INGRESS / PUBLIC</div>
                      <div className="edge-label edge-bottom">INTERNAL NETWORK / SECURE</div>

                      <AnimatePresence>
                        {firewallArmed && (
                          <motion.div
                            className="placement-banner"
                            initial={{ opacity: 0, y: -8 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -8 }}
                          >
                            <Shield size={14} /> TAP A CLEAR ZONE TO DEPLOY
                            <button
                              onClick={() => setFirewallArmed(false)}
                              aria-label="Cancel firewall placement"
                            >
                              <X size={13} />
                            </button>
                          </motion.div>
                        )}
                      </AnimatePresence>

                      <AnimatePresence>
                        {snapshot.multiplier > 1 && snapshot.phase === "playing" && (
                          <motion.div
                            className="combo-badge"
                            initial={{ opacity: 0, scale: 0.75, x: 12 }}
                            animate={{ opacity: 1, scale: 1, x: 0 }}
                            exit={{ opacity: 0, scale: 0.8 }}
                            key={snapshot.multiplier}
                          >
                            <Sparkles size={14} /> {snapshot.multiplier}× REQUEST STREAK
                          </motion.div>
                        )}
                      </AnimatePresence>

                      <AnimatePresence>
                        {snapshot.intermission > 0 && snapshot.phase === "playing" && (
                          <motion.div
                            className="wave-clear"
                            initial={{ opacity: 0, y: 12, scale: 0.96 }}
                            animate={{ opacity: 1, y: 0, scale: 1 }}
                            exit={{ opacity: 0, y: -10 }}
                          >
                            <span>WAVE {String(snapshot.wave).padStart(2, "0")} CLEARED</span>
                            <strong>+{(snapshot.wave * 250).toLocaleString()} BONUS</strong>
                            <small>
                              NEXT WAVE IN {Math.max(1, Math.ceil(snapshot.intermission))}
                            </small>
                          </motion.div>
                        )}
                      </AnimatePresence>

                      <AnimatePresence mode="wait">
                        {overlay && (
                          <motion.div
                            className="game-overlay"
                            key={showHelp ? "help" : snapshot.phase}
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            transition={{ duration: 0.2 }}
                          >
                            {showHelp ? (
                              <motion.div
                                className="overlay-panel help-panel"
                                initial={{ opacity: 0, y: 18, scale: 0.98 }}
                                animate={{ opacity: 1, y: 0, scale: 1 }}
                              >
                                <button
                                  className="panel-close"
                                  onClick={() => setShowHelp(false)}
                                  aria-label="Close help"
                                >
                                  <X size={18} />
                                </button>
                                <div className="eyebrow">
                                  <CircleHelp size={14} /> FIELD MANUAL
                                </div>
                                <h2>Protect the core.</h2>
                                <p>
                                  Patches resolve bugs. Firewalls hold them back. Nothing should
                                  reach production.
                                </p>
                                <div className="help-steps">
                                  <div>
                                    <MousePointer2 size={20} />
                                    <span>
                                      <strong>Click to patch</strong>
                                      <small>Click or hold to fire toward any point.</small>
                                    </span>
                                  </div>
                                  <div>
                                    <Shield size={20} />
                                    <span>
                                      <strong>Drag a firewall</strong>
                                      <small>Drag it into the arena, or tap then place.</small>
                                    </span>
                                  </div>
                                  <div>
                                    <Gauge size={20} />
                                    <span>
                                      <strong>Protect uptime</strong>
                                      <small>Each breach causes damage. At 0%, the run ends.</small>
                                    </span>
                                  </div>
                                </div>
                                <button
                                  className="primary-game-button"
                                  onClick={() => setShowHelp(false)}
                                >
                                  Got it <ChevronRight size={16} />
                                </button>
                              </motion.div>
                            ) : snapshot.phase === "idle" ? (
                              <motion.div
                                className="overlay-panel start-panel"
                                initial={{ opacity: 0, y: 22 }}
                                animate={{ opacity: 1, y: 0 }}
                                transition={{ type: "spring", stiffness: 130, damping: 20 }}
                              >
                                <div className="eyebrow">
                                  <span className="status-dot" /> SHIFT READY
                                </div>
                                <h1>
                                  Keep production
                                  <br />
                                  <em>alive.</em>
                                </h1>
                                <p>
                                  Resolve incoming bugs. Deploy firewalls.
                                  <br />
                                  Protect every last point of uptime.
                                </p>
                                <div className="start-controls">
                                  <span>
                                    <MousePointer2 size={16} /> Click or hold to fire
                                  </span>
                                  <span>
                                    <Shield size={16} /> Drag or tap to deploy
                                  </span>
                                </div>
                                <button className="primary-game-button" onClick={startGame}>
                                  <Play size={17} fill="currentColor" /> Start shift
                                </button>
                                <small className="key-hint">SPACE TO PAUSE · R TO RESTART</small>
                              </motion.div>
                            ) : snapshot.phase === "paused" ? (
                              <motion.div
                                className="overlay-panel compact-panel"
                                initial={{ scale: 0.94 }}
                                animate={{ scale: 1 }}
                              >
                                <div className="pause-symbol">
                                  <Pause size={24} />
                                </div>
                                <div className="eyebrow">SYSTEM ON STANDBY</div>
                                <h2>Shift paused</h2>
                                <p>Production is holding. Resume when ready.</p>
                                <button className="primary-game-button" onClick={togglePause}>
                                  <Play size={16} /> Resume defense
                                </button>
                              </motion.div>
                            ) : snapshot.phase === "gameover" ? (
                              <motion.div
                                className="overlay-panel compact-panel gameover-panel"
                                initial={{ scale: 0.94 }}
                                animate={{ scale: 1 }}
                              >
                                <div className="eyebrow danger-text">
                                  <Activity size={14} /> SERVICE INTERRUPTION
                                </div>
                                <h2>Production went down.</h2>
                                <p>The next shift starts with a clean core.</p>
                                <div className="final-stats">
                                  <div>
                                    <span>REQUESTS SERVED</span>
                                    <strong>{snapshot.requests.toLocaleString()}</strong>
                                  </div>
                                  <div>
                                    <span>WAVE REACHED</span>
                                    <strong>{String(snapshot.wave).padStart(2, "0")}</strong>
                                  </div>
                                  <div>
                                    <span>PATCH ACCURACY</span>
                                    <strong>{accuracy}%</strong>
                                  </div>
                                </div>
                                <button className="primary-game-button" onClick={startGame}>
                                  <RotateCcw size={16} /> Restart shift
                                </button>
                              </motion.div>
                            ) : null}
                          </motion.div>
                        )}
                      </AnimatePresence>

                      <AnimatePresence>
                        {snapshot.phase === "playing" &&
                          snapshot.shots < 3 &&
                          snapshot.intermission === 0 &&
                          !firewallArmed && (
                            <motion.div
                              className="aim-hint"
                              initial={{ opacity: 0, y: 8 }}
                              animate={{ opacity: 1, y: 0 }}
                              exit={{ opacity: 0, y: 8 }}
                            >
                              <MousePointer2 size={13} /> AIM AHEAD OF MOVING BUGS · HOLD TO
                              AUTO-FIRE
                            </motion.div>
                          )}
                      </AnimatePresence>

                      <AnimatePresence>
                        {notice && (
                          <motion.div
                            className="game-notice"
                            initial={{ opacity: 0, y: 8 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0 }}
                          >
                            {notice}
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>

                    <div className="arena-toolbar">
                      <div className="tool-active">
                        <div className="tool-icon">
                          <MousePointer2 size={18} />
                        </div>
                        <div>
                          <strong>Patch cannon</strong>
                          <span>Click or hold to auto-fire</span>
                        </div>
                        <span className="active-tag">ACTIVE</span>
                      </div>
                      <button
                        className={`firewall-tool ${firewallArmed ? "is-armed" : ""}`}
                        disabled={snapshot.phase !== "playing" || snapshot.firewallCharges === 0}
                        onPointerDown={(event) => {
                          if (event.button !== 0 || snapshot.phase !== "playing") return;
                          event.currentTarget.setPointerCapture(event.pointerId);
                          firewallDragStart.current = { x: event.clientX, y: event.clientY };
                          setFirewallArmed(false);
                          const drop = getDrop(event.clientX, event.clientY);
                          setDrag({
                            x: event.clientX,
                            y: event.clientY,
                            valid: drop?.valid ?? false,
                            inside: drop?.inside ?? false,
                            arenaX: drop?.x ?? 0,
                            arenaY: drop?.y ?? 0,
                          });
                        }}
                        onPointerMove={handleFirewallMove}
                        onPointerUp={handleFirewallDrop}
                        onPointerCancel={() => {
                          firewallDragStart.current = null;
                          setDrag(null);
                        }}
                        aria-label="Drag firewall into the arena, or tap to select placement"
                        aria-pressed={firewallArmed}
                      >
                        <div className="tool-icon">
                          <Shield size={18} />
                        </div>
                        <div>
                          <strong>Firewall barrier</strong>
                          <span>
                            {firewallArmed ? "Tap a clear arena zone" : "Drag or tap to deploy"}
                          </span>
                        </div>
                        <div
                          className="charge-pips"
                          aria-label={`${snapshot.firewallCharges} firewalls available`}
                        >
                          {[0, 1, 2].map((pip) => (
                            <i
                              key={pip}
                              className={pip < snapshot.firewallCharges ? "charged" : ""}
                            />
                          ))}
                        </div>
                      </button>
                    </div>
                  </div>
                </section>

                <aside className="telemetry-rail">
                  <div className="rail-heading">
                    <Bug size={14} /> THREAT INDEX <span>04</span>
                  </div>
                  <div className="threat-list">
                    {threatDetails.map((threat, index) => (
                      <motion.div
                        className={`threat-item threat-${index}`}
                        key={threat.kind}
                        initial={{ opacity: 0, x: 10 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: 0.12 + index * 0.06 }}
                      >
                        <div className="threat-name">
                          <i />
                          {threat.kind}
                        </div>
                        <strong>{threat.label}</strong>
                        <span>{threat.behavior}</span>
                      </motion.div>
                    ))}
                  </div>
                  <div className="rail-separator" />
                  <div className="rail-heading">
                    <Gauge size={14} /> SESSION DATA
                  </div>
                  <div className="session-stats">
                    <div>
                      <span>Patch accuracy</span>
                      <strong>{accuracy}%</strong>
                    </div>
                    <div>
                      <span>Shots fired</span>
                      <strong>{snapshot.shots}</strong>
                    </div>
                    <div>
                      <span>Best streak</span>
                      <strong>{snapshot.multiplier}×</strong>
                    </div>
                  </div>
                  <div className="rail-tip">
                    <Trophy size={17} />
                    <p>
                      <strong>Chain your patches.</strong> Resolve bugs quickly to raise the request
                      multiplier.
                    </p>
                  </div>
                </aside>
              </div>

              <footer className="game-footer">
                <span>
                  <Server size={12} /> PROD-01 / PRIMARY CLUSTER
                </span>
                <span>
                  BUILD 1.0.4 <i /> ALL SYSTEMS MONITORED
                </span>
              </footer>
            </section>
          </div>
        </main>

        <footer className="site-footer">
          <span>UPTIME//ARCADE</span>
          <p>A tiny field guide to keeping the internet alive.</p>
          <a href="#top">Back to top ↑</a>
        </footer>
        <AnimatePresence>{drag && <DropPreview {...drag} />}</AnimatePresence>
      </div>
    </MotionConfig>
  );
}
