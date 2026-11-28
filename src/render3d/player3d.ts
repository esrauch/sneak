import { MECHANICS } from '../game/mechanics';
import {
  type BramblesHeightfield,
  type BramblesMapData,
  type CellColumnSpec,
  type SneakAnimKind,
  type SneakFacing4,
  type SneakPose,
  type TileSchema,
  worldToLocal,
} from './types';

const MV = MECHANICS.movement;

export const PLAYER_WALK_SPEED = MV.walkSpeedTilesPerSec;
export const PLAYER_ROLL_SPEED = MV.rollSpeedTilesPerSec;
export const PLAYER_ROLL_DURATION = MV.rollDurationSec;
export const PLAYER_ROLL_RECOVERY = MV.rollRecoverySec;
export const PLAYER_HOP_DURATION = MV.ledgeHopDurationSec;
export const PLAYER_RADIUS = MV.playerRadius;

const FIXED_DT = 1 / MECHANICS.sim.fixedHz;
const MAX_FRAME_STEPS = MECHANICS.sim.maxFrameSteps;
const INPUT_BUFFER_WINDOW = MV.inputBufferSec;
const AIM_MIN_INPUT = MV.aimMinInput;
const WALK_MIN_INPUT = MV.walkMinInput;
const SHALLOW_WATER_SPEED_SCALE = MV.shallowWaterSpeedScale;
const CHUTE_DRIFT_SPEED = MV.chuteDriftSpeedTilesPerSec;
const ROLL_MAX_SUBSTEP_DT = MV.rollMaxSubstepDt;
const ROLL_APEX_Y = MV.rollApexY;
const ROLL_IFRAME_START = MV.rollIframeStartSec;
const ROLL_IFRAME_END = MV.rollIframeEndSec;
const LANDING_SQUASH_DURATION = MV.landingSquashDurationSec;
const MOVING_LATCH_DURATION = MV.movingLatchDurationSec;
const BOUND_MARGIN = MV.boundMargin;
const MAX_STEP_UP = MV.maxStepUp;
const MAX_STEP_DOWN = MV.maxStepDown;
const CORNER_SLIDE_MAX = MV.cornerSlideMax;
const GRAVITY_Y = MV.gravityY;
const VAULT_DURATION = MV.vaultDurationSec;
const MOUSEHOLE_DURATION = MV.mouseholeDurationSec;
const SHOO_BACK_DURATION = MV.shooBackDurationSec;
const SAFE_POSE_MARGIN = MV.safePoseMargin;

const S_HOP_LIPS = new Set(['_', '{', '}', '<', '>']);
const W_HOP_LIPS = new Set(['[', '/', '{', '(', ')']);
const E_HOP_LIPS = new Set([']', '\\', '}', '(', ')']);
const N_VAULT_LIPS = new Set(['-', '/', '\\', '<', '>']);
const CLIFF_LIP_CHARS = new Set(['-', '_', '[', ']', '/', '\\', '{', '}']);

const TUNNELABLE_CHARS = new Set([
  'm',
  'F',
  '#',
  'H',
  'k',
  '%',
  '-',
  '_',
  '[',
  ']',
  '/',
  '\\',
  '{',
  '}',
  '<',
  '>',
  '(',
  ')',
]);

const LETHAL_VOID_CHARS = new Set(['~', '1', '2', '3', '4', '^']);
const HAZARD_SHOO_CHARS = new Set(['!', 'X', '*']);

export interface Player3DInput {
  /** Screen-horizontal input in [-1..1] (+1 = right/East at yaw 0, -1 = left/West). */
  right: number;
  /** Screen-vertical input in [-1..1] (+1 = up/North at yaw 0, -1 = down/South). */
  forward: number;
  /** True when Roll (Space / Shift / J / Touch B) was pressed since last frame. */
  rollPressed: boolean;
  /** Active camera yaw in radians (rotates (right, forward) into world (X, Z)). */
  cameraYawRad: number;
}

interface ObstacleRect {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
}

type ArcKind = 'ledge_hop' | 'cliff_vault' | 'mousehole' | 'shoo_back';

interface ActiveArc {
  kind: ArcKind;
  startX: number;
  startZ: number;
  startY: number;
  endX: number;
  endZ: number;
  endY: number;
  apexLift: number;
  duration: number;
  elapsed: number;
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function facingFromVec(dx: number, dz: number): SneakFacing4 {
  if (Math.abs(dx) > Math.abs(dz)) {
    return dx < 0 ? 'w' : 'e';
  }
  return dz < 0 ? 'n' : 's';
}

export class Player3DController {
  private readonly width: number;
  private readonly height: number;
  private readonly wx0: number;
  private readonly wy0: number;
  private readonly heightfield: BramblesHeightfield;
  private readonly walkableChars = new Set<string>();
  private readonly cellObstacles: Array<ObstacleRect[] | undefined>;

  private lx = 0.5;
  private lz = 0.5;
  private groundY = 0;
  private airY = 0;
  private vy = 0;

  private facing: SneakFacing4 = 's';
  private aimX = 0;
  private aimZ = 1;

  private accumSec = 0;
  private animClock = 0;
  private runClock = 0;
  private movingLatchTimer = 0;

  private rollBufferTimer = 0;
  private isRolling = false;
  private rollElapsed = 0;
  private rollDirX = 0;
  private rollDirZ = 1;
  private rollRecoveryTimer = 0;
  private squashTimer = 0;

  private activeArc: ActiveArc | null = null;

  private lastSafeX = 0.5;
  private lastSafeZ = 0.5;
  private lastSafeY = 0;

  public constructor(
    map: BramblesMapData,
    schema: TileSchema,
    heightfield: BramblesHeightfield,
    initWx = 90,
    initWy = 564,
  ) {
    this.width = heightfield.width;
    this.height = heightfield.height;
    this.wx0 = heightfield.wx0;
    this.wy0 = heightfield.wy0;
    this.heightfield = heightfield;
    this.cellObstacles = new Array<ObstacleRect[] | undefined>(this.width * this.height);

    for (let i = 0; i < schema.tiles.length; i++) {
      const def = schema.tiles[i];
      if (def && def.walkable) {
        this.walkableChars.add(def.char);
      }
    }

    this.buildStaticObstacleIndex(map);
    this.teleportToWorld(initWx, initWy);
  }

  public sampleSupportY(lx: number, lz: number): number {
    const maxX = Math.max(0, this.width - 1e-4);
    const maxZ = Math.max(0, this.height - 1e-4);
    const cx = clamp(Number.isFinite(lx) ? lx : 0, 0, maxX);
    const cz = clamp(Number.isFinite(lz) ? lz : 0, 0, maxZ);
    const ix = Math.floor(cx);
    const iz = Math.floor(cz);
    const cell = this.heightfield.cellAt(ix, iz);

    if (cell.rampDir !== 'none') {
      const fx = cx - ix;
      const fz = cz - iz;
      if (cell.rampDir === 'n') {
        return cell.yTop + (cell.yRampLow - cell.yTop) * fz;
      }
      if (cell.rampDir === 's') {
        return cell.yRampLow + (cell.yTop - cell.yRampLow) * fz;
      }
      if (cell.rampDir === 'e') {
        return cell.yRampLow + (cell.yTop - cell.yRampLow) * fx;
      }
      return cell.yTop + (cell.yRampLow - cell.yTop) * fx;
    }

    if (cell.isDeckSpan && this.walkableChars.has(cell.char)) {
      return cell.yTop;
    }

    if (cell.waterKind === 'shallow') {
      return cell.waterY - 0.05;
    }

    return cell.yTop;
  }

  public teleportToWorld(wx: number, wy: number): SneakPose {
    const safeWx = Number.isFinite(wx) ? wx : this.wx0 + 0.5;
    const safeWy = Number.isFinite(wy) ? wy : this.wy0 + 0.5;
    const isIntTile = Number.isInteger(safeWx) && Number.isInteger(safeWy);
    const rawLx = safeWx - this.wx0 + (isIntTile ? 0.5 : 0);
    const rawLz = safeWy - this.wy0 + (isIntTile ? 0.5 : 0);

    const maxBoundX = Math.max(BOUND_MARGIN, this.width - BOUND_MARGIN);
    const maxBoundZ = Math.max(BOUND_MARGIN, this.height - BOUND_MARGIN);
    this.lx = clamp(rawLx, BOUND_MARGIN, maxBoundX);
    this.lz = clamp(rawLz, BOUND_MARGIN, maxBoundZ);
    this.groundY = this.sampleSupportY(this.lx, this.lz);
    this.airY = 0;
    this.vy = 0;

    this.accumSec = 0;
    this.isRolling = false;
    this.rollElapsed = 0;
    this.rollRecoveryTimer = 0;
    this.rollBufferTimer = 0;
    this.squashTimer = 0;
    this.movingLatchTimer = 0;
    this.runClock = 0;
    this.activeArc = null;

    this.facing = 's';
    this.aimX = 0;
    this.aimZ = 1;

    this.lastSafeX = this.lx;
    this.lastSafeZ = this.lz;
    this.lastSafeY = this.groundY;

    return this.getPose();
  }

  public getWorldPos(): { wx: number; wy: number; y: number } {
    return {
      wx: this.wx0 + this.lx,
      wy: this.wy0 + this.lz,
      y: this.groundY + this.airY,
    };
  }

  public getPose(): SneakPose {
    let anim: SneakAnimKind = 'idle';
    // Microbomber upright idle blink: brief 0.3s blink every 1.3s
    let frame: 0 | 1 | 2 | 3 = this.animClock % 1.3 > 1.0 ? 1 : 0;
    let squashX = 1.0;
    let squashY = 1.0;

    if (this.activeArc !== null) {
      if (this.activeArc.kind === 'mousehole') {
        anim = 'roll';
        frame = (Math.floor(this.activeArc.elapsed * 16) & 1) as 0 | 1;
      } else {
        anim = 'hop';
        frame = this.activeArc.elapsed < this.activeArc.duration * 0.5 ? 0 : 2;
      }
    } else if (this.isRolling) {
      anim = 'roll';
      frame = (Math.floor(this.rollElapsed * 16) & 1) as 0 | 1;
    } else {
      if (this.movingLatchTimer > 0) {
        anim = 'run';
        // Microbomber 4-frame quadruped gallop cycle at 11 fps
        frame = (Math.floor(this.runClock * 11) % 4) as 0 | 1 | 2 | 3;
      }
      if (this.squashTimer > 0) {
        const rem = clamp(this.squashTimer / LANDING_SQUASH_DURATION, 0, 1);
        const ease = rem * rem;
        squashX = 1.0 + 0.2 * ease;
        squashY = 1.0 - 0.18 * ease;
      }
    }

    return {
      lx: this.lx,
      lz: this.lz,
      groundY: this.groundY,
      airY: this.airY,
      facing: this.facing,
      anim,
      frame,
      squashX,
      squashY,
    };
  }

  public step(dtSec: number, input: Player3DInput): SneakPose {
    if (input.rollPressed) {
      this.rollBufferTimer = INPUT_BUFFER_WINDOW;
    }

    const clampedDt = Number.isFinite(dtSec) ? clamp(dtSec, 0, 0.1) : 0;
    this.accumSec += clampedDt;

    for (let s = 0; s < MAX_FRAME_STEPS; s++) {
      if (this.accumSec + 1e-7 < FIXED_DT) {
        break;
      }
      this.accumSec = Math.max(0, this.accumSec - FIXED_DT);
      this.stepFixed(FIXED_DT, input);
    }

    if (this.accumSec > FIXED_DT) {
      this.accumSec = 0;
    }

    return this.getPose();
  }

  private stepFixed(dt: number, input: Player3DInput): void {
    this.animClock += dt;

    const right = Number.isFinite(input.right) ? clamp(input.right, -1, 1) : 0;
    const forward = Number.isFinite(input.forward) ? clamp(input.forward, -1, 1) : 0;
    const yaw = Number.isFinite(input.cameraYawRad) ? input.cameraYawRad : 0;

    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);
    const worldInX = right * cosY - forward * sinY;
    const worldInZ = -right * sinY - forward * cosY;
    const inLen = Math.hypot(worldInX, worldInZ);

    if (this.rollRecoveryTimer > 0) {
      this.rollRecoveryTimer = Math.max(0, this.rollRecoveryTimer - dt);
    }
    if (this.squashTimer > 0) {
      this.squashTimer = Math.max(0, this.squashTimer - dt);
    }

    // 1. Active ballistic / tunnel / shoo-back arc
    if (this.activeArc !== null) {
      this.advanceActiveArc(dt);
      if (this.activeArc !== null) {
        if (this.rollBufferTimer > 0) {
          this.rollBufferTimer = Math.max(0, this.rollBufferTimer - dt);
        }
        return;
      }
      // Landed on this tick: allow buffered roll to fire immediately below!
    }

    // 2. Active dodge roll
    if (this.isRolling) {
      this.advanceRoll(dt);
      if (this.isRolling) {
        if (this.rollBufferTimer > 0) {
          this.rollBufferTimer = Math.max(0, this.rollBufferTimer - dt);
        }
        return;
      }
    }

    // 3. Update aim & facing when not locked in roll/arc
    if (inLen >= AIM_MIN_INPUT) {
      this.aimX = worldInX / inLen;
      this.aimZ = worldInZ / inLen;
      this.facing = facingFromVec(this.aimX, this.aimZ);
    }

    // 4. Check buffered Roll launch
    if (
      this.rollBufferTimer > 0 &&
      this.rollRecoveryTimer <= 1e-7 &&
      this.airY <= 0.22 &&
      this.activeArc === null
    ) {
      this.rollBufferTimer = 0;
      this.startRoll(worldInX, worldInZ, inLen);
      this.advanceRoll(dt);
      return;
    }

    if (this.rollBufferTimer > 0) {
      this.rollBufferTimer = Math.max(0, this.rollBufferTimer - dt);
    }

    // 5. Check cardinal special actions when grounded (S/E/W Ledge Hop, J/V Vault, m Mousehole)
    if (this.airY <= 0.04) {
      if (this.tryStartCardinalAction(worldInX, worldInZ, inLen)) {
        this.movingLatchTimer = 0;
        this.runClock = 0;
        this.advanceActiveArc(dt);
        return;
      }
    }

    // 6. Standard camera-yaw walk + 3D slope coupling + explicit chute drift
    const prevLx = this.lx;
    const prevLz = this.lz;
    const prevGroundY = this.groundY;
    const prevCell = this.cellAtCoord(prevLx, prevLz);

    let vx = 0;
    let vz = 0;

    if (inLen >= WALK_MIN_INPUT) {
      let walkSpeed = PLAYER_WALK_SPEED;
      if (prevCell.waterKind === 'shallow') {
        walkSpeed *= SHALLOW_WATER_SPEED_SCALE;
      }

      const scale = walkSpeed / Math.max(1, inLen);
      vx = worldInX * scale;
      vz = worldInZ * scale;

      if (prevCell.rampDir !== 'none') {
        const { gx, gz } = this.slopeGradient(prevCell);
        const dirX = worldInX / inLen;
        const dirZ = worldInZ / inLen;
        const slopeScale = clamp(1 - 0.16 * (dirX * gx + dirZ * gz), 0.82, 1.12);
        vx *= slopeScale;
        vz *= slopeScale;
      }
    }

    // Gentle downhill drift ONLY on explicit 'n'/'s'/'e'/'w' chute tiles
    const ch = prevCell.char;
    if ((ch === 'n' || ch === 's' || ch === 'e' || ch === 'w') && prevCell.rampDir !== 'none') {
      const { gx, gz } = this.slopeGradient(prevCell);
      const gLen = Math.hypot(gx, gz);
      if (gLen > 1e-5) {
        vx += (-gx / gLen) * CHUTE_DRIFT_SPEED;
        vz += (-gz / gLen) * CHUTE_DRIFT_SPEED;
      }
    }

    const dx = vx * dt;
    const dz = vz * dt;
    if (Math.abs(dx) > 1e-7 || Math.abs(dz) > 1e-7) {
      this.moveWithCollision(dx, dz, worldInX, worldInZ, inLen);
    }

    // Check cardinal special action again if movement just hit a lip/mousehole/spring wall
    if (this.airY <= 0.04 && inLen >= 0.5) {
      this.groundY = this.sampleSupportY(this.lx, this.lz);
      if (this.tryStartCardinalAction(worldInX, worldInZ, inLen)) {
        this.movingLatchTimer = 0;
        this.runClock = 0;
        return;
      }
    }

    // Update support elevation & smooth curb gravity settle
    const nextGroundY = this.sampleSupportY(this.lx, this.lz);
    const nextCell = this.cellAtCoord(this.lx, this.lz);
    this.groundY = nextGroundY;

    const groundDrop = prevGroundY - nextGroundY;
    const onContinuousRamp =
      (prevCell.rampDir !== 'none' || nextCell.rampDir !== 'none') &&
      groundDrop <= 0.09 &&
      this.airY <= 1e-5;

    if (groundDrop > 0.005 && !onContinuousRamp) {
      this.airY += groundDrop;
    }

    if (this.airY > 0) {
      this.vy -= GRAVITY_Y * dt;
      this.airY = Math.max(0, this.airY + this.vy * dt);
      if (this.airY === 0) {
        this.vy = 0;
      }
    } else {
      this.vy = 0;
    }

    // Run cadence & 50ms latch
    const movedDist = Math.hypot(this.lx - prevLx, this.lz - prevLz);
    if (inLen >= WALK_MIN_INPUT && movedDist > 1e-4) {
      this.movingLatchTimer = MOVING_LATCH_DURATION;
      this.runClock += dt;
    } else if (this.movingLatchTimer > 0) {
      this.movingLatchTimer = Math.max(0, this.movingLatchTimer - dt);
      if (this.movingLatchTimer > 0) {
        this.runClock += dt;
      } else {
        this.runClock = 0;
      }
    } else {
      this.runClock = 0;
    }

    // Hazard shoo-back vs safe-pose tracking
    if (this.checkFootHazardTrigger()) {
      this.triggerShooBack();
      return;
    }

    this.maybeUpdateLastSafePose();
  }

  private startRoll(worldInX: number, worldInZ: number, inLen: number): void {
    if (inLen > 0.15) {
      this.rollDirX = worldInX / inLen;
      this.rollDirZ = worldInZ / inLen;
    } else {
      const aimLen = Math.hypot(this.aimX, this.aimZ) || 1;
      this.rollDirX = this.aimX / aimLen;
      this.rollDirZ = this.aimZ / aimLen;
    }
    this.aimX = this.rollDirX;
    this.aimZ = this.rollDirZ;
    this.facing = facingFromVec(this.rollDirX, this.rollDirZ);
    this.isRolling = true;
    this.rollElapsed = 0;
    this.squashTimer = 0;
    this.airY = 0;
    this.vy = 0;
  }

  private advanceRoll(dt: number): void {
    const rem = Math.max(0, PLAYER_ROLL_DURATION - this.rollElapsed);
    const totalRollDt = Math.min(dt, rem);
    const subSteps = Math.max(1, Math.ceil(totalRollDt / ROLL_MAX_SUBSTEP_DT));
    const subDt = totalRollDt / subSteps;

    for (let i = 0; i < subSteps; i++) {
      const midElapsed = this.rollElapsed + subDt * 0.5;
      const inSpikeIframe = midElapsed >= ROLL_IFRAME_START && midElapsed <= ROLL_IFRAME_END;

      const stepDx = this.rollDirX * PLAYER_ROLL_SPEED * subDt;
      const stepDz = this.rollDirZ * PLAYER_ROLL_SPEED * subDt;
      this.moveWithCollision(stepDx, stepDz, this.rollDirX, this.rollDirZ, 1.0);
      this.groundY = this.sampleSupportY(this.lx, this.lz);
      this.rollElapsed += subDt;

      // Tulip '*' always triggers shoo-back; spikes '!'/'X' trigger outside i-frames
      if (this.checkRollHazardTrigger(inSpikeIframe)) {
        this.isRolling = false;
        this.rollElapsed = 0;
        this.rollBufferTimer = 0;
        this.triggerShooBack();
        return;
      }
    }

    if (this.rollElapsed + 1e-7 >= PLAYER_ROLL_DURATION) {
      this.isRolling = false;
      this.rollElapsed = 0;
      this.airY = 0;
      this.vy = 0;
      this.rollRecoveryTimer = PLAYER_ROLL_RECOVERY;
      this.squashTimer = LANDING_SQUASH_DURATION;

      if (this.checkFootHazardTrigger()) {
        this.rollBufferTimer = 0;
        this.triggerShooBack();
        return;
      }
      this.maybeUpdateLastSafePose();
      return;
    }

    const u = clamp(this.rollElapsed / PLAYER_ROLL_DURATION, 0, 1);
    this.airY = ROLL_APEX_Y * 4 * u * (1 - u);
  }

  private advanceActiveArc(dt: number): void {
    const arc = this.activeArc;
    if (!arc) {
      return;
    }

    arc.elapsed = Math.min(arc.duration, arc.elapsed + dt);
    const u = arc.duration > 0 ? clamp(arc.elapsed / arc.duration, 0, 1) : 1;

    this.lx = lerp(arc.startX, arc.endX, u);
    this.lz = lerp(arc.startZ, arc.endZ, u);

    if (arc.kind === 'mousehole') {
      this.groundY = lerp(arc.startY, arc.endY, u);
      this.airY = 0;
    } else {
      const worldY = lerp(arc.startY, arc.endY, u) + arc.apexLift * 4 * u * (1 - u);
      const sampledY = this.sampleSupportY(this.lx, this.lz);
      this.groundY = Math.min(worldY, sampledY);
      this.airY = Math.max(0, worldY - this.groundY);
    }

    if (arc.elapsed + 1e-7 >= arc.duration) {
      const finishedKind = arc.kind;
      this.lx = arc.endX;
      this.lz = arc.endZ;
      this.groundY = this.sampleSupportY(this.lx, this.lz);
      this.airY = 0;
      this.vy = 0;
      this.activeArc = null;

      if (finishedKind !== 'mousehole') {
        this.squashTimer = LANDING_SQUASH_DURATION;
      }

      if (finishedKind !== 'shoo_back' && this.checkFootHazardTrigger()) {
        this.triggerShooBack();
        return;
      }

      this.maybeUpdateLastSafePose();
    }
  }

  private tryStartCardinalAction(worldInX: number, worldInZ: number, inLen: number): boolean {
    if (inLen < 0.5) {
      return false;
    }
    const ax = Math.abs(worldInX);
    const az = Math.abs(worldInZ);
    const major = Math.max(ax, az);
    const minor = Math.min(ax, az);
    if (minor > 0.25 * major) {
      return false;
    }

    const dx: -1 | 0 | 1 = ax >= az ? (worldInX < 0 ? -1 : 1) : 0;
    const dz: -1 | 0 | 1 = ax >= az ? 0 : worldInZ < 0 ? -1 : 1;

    const tx = clamp(Math.floor(this.lx), 0, this.width - 1);
    const tz = clamp(Math.floor(this.lz), 0, this.height - 1);
    const curCell = this.heightfield.cellAt(tx, tz);

    // 1. J (`spring_pad`) & V (`updraft_vent`) Upward Cliff Vault (0.50s, all 4 cardinals)
    if (curCell.char === 'J' || curCell.char === 'V') {
      if (this.tryLaunchUpwardVault(tx, tz, dx, dz)) {
        return true;
      }
    }

    // Remaining actions trigger when blocked 0.08 tiles ahead
    const blockedAhead = !this.canOccupy(
      this.lx + dx * 0.08,
      this.lz + dz * 0.08,
      this.lx,
      this.lz,
    );
    if (!blockedAhead) {
      return false;
    }

    // 2. 'm' (`mousehole`) Tunnel (0.32s, all 4 cardinals)
    if (this.tryLaunchMousehole(tx, tz, dx, dz)) {
      return true;
    }

    // 3. One-Way S / E / W Ledge Hop (0.45s — NEVER North!)
    if (!(dx === 0 && dz === -1)) {
      if (this.tryLaunchLedgeHop(tx, tz, dx, dz)) {
        return true;
      }
    }

    return false;
  }

  private tryLaunchLedgeHop(tx: number, tz: number, dx: -1 | 0 | 1, dz: -1 | 0 | 1): boolean {
    const lipSet = dz === 1 ? S_HOP_LIPS : dx === -1 ? W_HOP_LIPS : E_HOP_LIPS;
    const nx = tx + dx;
    const nz = tz + dz;
    if (nx < 0 || nx >= this.width || nz < 0 || nz >= this.height) {
      return false;
    }

    const aheadChar = this.heightfield.cellAt(nx, nz).char;
    let baseStep: number;

    if (lipSet.has(aheadChar)) {
      baseStep = 2;
    } else {
      // Allow hopping off the elevated terrace top (lip or Open Escher end-cap) across F faces or a drop-off
      const curChar = this.heightfield.cellAt(tx, tz).char;
      const aheadY = this.sampleSupportY(nx + 0.5, nz + 0.5);
      const isDropAhead = aheadChar === 'F' || aheadY < this.groundY - MAX_STEP_DOWN;
      if (lipSet.has(curChar) && this.groundY >= 0.45 && isDropAhead) {
        baseStep = 1;
      } else {
        return false;
      }
    }

    let fCnt = 0;
    for (let k = 0; k < MV.ledgeHopMaxFaceRows; k++) {
      const fx = tx + dx * (baseStep + k);
      const fz = tz + dz * (baseStep + k);
      if (fx < 0 || fx >= this.width || fz < 0 || fz >= this.height) {
        break;
      }
      if (this.heightfield.cellAt(fx, fz).char === 'F') {
        fCnt++;
      } else {
        break;
      }
    }

    const landTileX = tx + dx * (baseStep + fCnt);
    const landTileZ = tz + dz * (baseStep + fCnt);
    if (landTileX < 0 || landTileX >= this.width || landTileZ < 0 || landTileZ >= this.height) {
      return false;
    }

    const centerLandX = landTileX + 0.5;
    const centerLandZ = landTileZ + 0.5;
    if (!this.isLandingSpotOpen(centerLandX, centerLandZ)) {
      return false;
    }

    let landX = dx !== 0 ? centerLandX : clamp(this.lx, landTileX + 0.22, landTileX + 0.78);
    let landZ = dz !== 0 ? centerLandZ : clamp(this.lz, landTileZ + 0.22, landTileZ + 0.78);
    if (!this.isLandingSpotOpen(landX, landZ)) {
      landX = centerLandX;
      landZ = centerLandZ;
    }

    const startY = this.groundY + this.airY;
    const endY = this.sampleSupportY(landX, landZ);
    this.facing = facingFromVec(dx, dz);
    this.aimX = dx;
    this.aimZ = dz;
    this.activeArc = {
      kind: 'ledge_hop',
      startX: this.lx,
      startZ: this.lz,
      startY,
      endX: landX,
      endZ: landZ,
      endY,
      apexLift: 0.62,
      duration: PLAYER_HOP_DURATION,
      elapsed: 0,
    };
    return true;
  }

  private tryLaunchUpwardVault(tx: number, tz: number, dx: -1 | 0 | 1, dz: -1 | 0 | 1): boolean {
    const opposingLips =
      dz === -1 ? S_HOP_LIPS : dz === 1 ? N_VAULT_LIPS : dx === 1 ? W_HOP_LIPS : E_HOP_LIPS;

    let fCnt = 0;
    for (let step = 1; step <= MV.vaultMaxFaceRows; step++) {
      const fx = tx + dx * step;
      const fz = tz + dz * step;
      if (fx < 0 || fx >= this.width || fz < 0 || fz >= this.height) {
        return false;
      }
      if (this.heightfield.cellAt(fx, fz).char === 'F') {
        fCnt++;
      } else {
        break;
      }
    }

    const lipX = tx + dx * (1 + fCnt);
    const lipZ = tz + dz * (1 + fCnt);
    if (lipX < 0 || lipX >= this.width || lipZ < 0 || lipZ >= this.height) {
      return false;
    }
    const lipChar = this.heightfield.cellAt(lipX, lipZ).char;
    if (!opposingLips.has(lipChar)) {
      return false;
    }

    const landTileX = tx + dx * (2 + fCnt);
    const landTileZ = tz + dz * (2 + fCnt);
    if (landTileX < 0 || landTileX >= this.width || landTileZ < 0 || landTileZ >= this.height) {
      return false;
    }

    const landX = landTileX + 0.5;
    const landZ = landTileZ + 0.5;
    if (!this.isLandingSpotOpen(landX, landZ)) {
      return false;
    }

    const startY = this.groundY + this.airY;
    const endY = this.sampleSupportY(landX, landZ);
    const apexY = Math.max(startY, endY) + 0.85;
    const apexLift = apexY - 0.5 * (startY + endY);

    this.facing = facingFromVec(dx, dz);
    this.aimX = dx;
    this.aimZ = dz;
    this.activeArc = {
      kind: 'cliff_vault',
      startX: this.lx,
      startZ: this.lz,
      startY,
      endX: landX,
      endZ: landZ,
      endY,
      apexLift,
      duration: VAULT_DURATION,
      elapsed: 0,
    };
    return true;
  }

  private tryLaunchMousehole(tx: number, tz: number, dx: -1 | 0 | 1, dz: -1 | 0 | 1): boolean {
    const mx = tx + dx;
    const mz = tz + dz;
    if (mx < 0 || mx >= this.width || mz < 0 || mz >= this.height) {
      return false;
    }
    if (this.heightfield.cellAt(mx, mz).char !== 'm') {
      return false;
    }

    for (let step = 2; step <= MV.mouseholeMaxTunnelSteps; step++) {
      const ex = tx + dx * step;
      const ez = tz + dz * step;
      if (ex < 0 || ex >= this.width || ez < 0 || ez >= this.height) {
        return false;
      }
      const ec = this.heightfield.cellAt(ex, ez).char;
      if (TUNNELABLE_CHARS.has(ec)) {
        continue;
      }
      const landX = ex + 0.5;
      const landZ = ez + 0.5;
      if (this.isLandingSpotOpen(landX, landZ)) {
        const startY = this.groundY;
        const endY = this.sampleSupportY(landX, landZ);
        this.facing = facingFromVec(dx, dz);
        this.aimX = dx;
        this.aimZ = dz;
        this.activeArc = {
          kind: 'mousehole',
          startX: this.lx,
          startZ: this.lz,
          startY,
          endX: landX,
          endZ: landZ,
          endY,
          apexLift: 0,
          duration: MOUSEHOLE_DURATION,
          elapsed: 0,
        };
        return true;
      }
      return false;
    }

    return false;
  }

  private triggerShooBack(): void {
    const startY = this.groundY + this.airY;
    this.movingLatchTimer = 0;
    this.runClock = 0;
    this.activeArc = {
      kind: 'shoo_back',
      startX: this.lx,
      startZ: this.lz,
      startY,
      endX: this.lastSafeX,
      endZ: this.lastSafeZ,
      endY: this.lastSafeY,
      apexLift: 0.45,
      duration: SHOO_BACK_DURATION,
      elapsed: 0,
    };
  }

  private checkFootHazardTrigger(): boolean {
    const r = PLAYER_RADIUS;
    return (
      this.isHazardCharAt(this.lx, this.lz, false) ||
      this.isHazardCharAt(this.lx - r, this.lz - r, false) ||
      this.isHazardCharAt(this.lx + r, this.lz - r, false) ||
      this.isHazardCharAt(this.lx - r, this.lz + r, false) ||
      this.isHazardCharAt(this.lx + r, this.lz + r, false)
    );
  }

  private checkRollHazardTrigger(inSpikeIframe: boolean): boolean {
    const r = PLAYER_RADIUS;
    // '*' tulip always startles Sneak back even during a roll
    if (
      this.charAtPoint(this.lx, this.lz) === '*' ||
      this.charAtPoint(this.lx - r, this.lz - r) === '*' ||
      this.charAtPoint(this.lx + r, this.lz - r) === '*' ||
      this.charAtPoint(this.lx - r, this.lz + r) === '*' ||
      this.charAtPoint(this.lx + r, this.lz + r) === '*'
    ) {
      return true;
    }

    if (inSpikeIframe) {
      return false;
    }

    if (this.rollElapsed < ROLL_IFRAME_START) {
      const trailX = this.lx - this.rollDirX * r;
      const trailZ = this.lz - this.rollDirZ * r;
      return this.isHazardCharAt(trailX, trailZ, false);
    }

    return this.isHazardCharAt(this.lx, this.lz, false);
  }

  private isHazardCharAt(px: number, pz: number, ignoreSpikes: boolean): boolean {
    const ch = this.charAtPoint(px, pz);
    if (ch === '*') {
      return true;
    }
    if (!ignoreSpikes && (ch === '!' || ch === 'X')) {
      return true;
    }
    return false;
  }

  private maybeUpdateLastSafePose(): void {
    if (this.isRolling || this.activeArc !== null || this.airY > 0.02) {
      return;
    }
    const m = SAFE_POSE_MARGIN;
    if (
      !this.isSafeGroundPoint(this.lx, this.lz) ||
      !this.isSafeGroundPoint(this.lx - m, this.lz - m) ||
      !this.isSafeGroundPoint(this.lx + m, this.lz - m) ||
      !this.isSafeGroundPoint(this.lx - m, this.lz + m) ||
      !this.isSafeGroundPoint(this.lx + m, this.lz + m)
    ) {
      return;
    }
    this.lastSafeX = this.lx;
    this.lastSafeZ = this.lz;
    this.lastSafeY = this.groundY;
  }

  private isSafeGroundPoint(px: number, pz: number): boolean {
    if (this.isPointSolidBlocked(px, pz)) {
      return false;
    }
    const ch = this.charAtPoint(px, pz);
    return !HAZARD_SHOO_CHARS.has(ch) && !LETHAL_VOID_CHARS.has(ch);
  }

  private moveWithCollision(
    dx: number,
    dz: number,
    worldInX: number,
    worldInZ: number,
    inLen: number,
  ): void {
    const xFirst = Math.abs(dx) >= Math.abs(dz);

    if (xFirst) {
      const resX = this.sweepAxisX(this.lx, this.lz, dx);
      this.lx = resX.x;
      const resZ = this.sweepAxisZ(this.lx, this.lz, dz);
      this.lz = resZ.z;

      if (resX.blocked && Math.abs(worldInZ) < 0.5 * inLen && Math.abs(dx) > 1e-5) {
        this.applyCornerSlideX(dx);
      } else if (resZ.blocked && Math.abs(worldInX) < 0.5 * inLen && Math.abs(dz) > 1e-5) {
        this.applyCornerSlideZ(dz);
      }
    } else {
      const resZ = this.sweepAxisZ(this.lx, this.lz, dz);
      this.lz = resZ.z;
      const resX = this.sweepAxisX(this.lx, this.lz, dx);
      this.lx = resX.x;

      if (resZ.blocked && Math.abs(worldInX) < 0.5 * inLen && Math.abs(dz) > 1e-5) {
        this.applyCornerSlideZ(dz);
      } else if (resX.blocked && Math.abs(worldInZ) < 0.5 * inLen && Math.abs(dx) > 1e-5) {
        this.applyCornerSlideX(dx);
      }
    }
  }

  private sweepAxisX(curX: number, curZ: number, dx: number): { x: number; blocked: boolean } {
    if (Math.abs(dx) <= 1e-7) {
      return { x: curX, blocked: false };
    }
    const targetX = curX + dx;
    if (this.canOccupy(targetX, curZ, curX, curZ)) {
      return { x: targetX, blocked: false };
    }

    let lo = 0;
    let hi = 1;
    for (let i = 0; i < 6; i++) {
      const mid = (lo + hi) * 0.5;
      const candX = curX + dx * mid;
      if (this.canOccupy(candX, curZ, curX, curZ)) {
        lo = mid;
      } else {
        hi = mid;
      }
    }
    return { x: curX + dx * lo, blocked: true };
  }

  private sweepAxisZ(curX: number, curZ: number, dz: number): { z: number; blocked: boolean } {
    if (Math.abs(dz) <= 1e-7) {
      return { z: curZ, blocked: false };
    }
    const targetZ = curZ + dz;
    if (this.canOccupy(curX, targetZ, curX, curZ)) {
      return { z: targetZ, blocked: false };
    }

    let lo = 0;
    let hi = 1;
    for (let i = 0; i < 6; i++) {
      const mid = (lo + hi) * 0.5;
      const candZ = curZ + dz * mid;
      if (this.canOccupy(curX, candZ, curX, curZ)) {
        lo = mid;
      } else {
        hi = mid;
      }
    }
    return { z: curZ + dz * lo, blocked: true };
  }

  private applyCornerSlideX(dx: number): void {
    const signX = dx < 0 ? -1 : 1;
    const probeX = this.lx + signX * Math.max(Math.abs(dx), 0.08);
    const targetZ = this.findCornerSlideTargetZ(probeX, this.lz);
    if (targetZ === null) {
      return;
    }
    const deltaZ = targetZ - this.lz;
    const nudgeZ = Math.sign(deltaZ) * Math.min(Math.abs(deltaZ), Math.abs(dx));
    const slideRes = this.sweepAxisZ(this.lx, this.lz, nudgeZ);
    this.lz = slideRes.z;
    const remX = Math.max(0, Math.abs(dx) - Math.abs(slideRes.z - (targetZ - deltaZ))) * signX;
    if (Math.abs(remX) > 1e-5) {
      this.lx = this.sweepAxisX(this.lx, this.lz, remX).x;
    }
  }

  private applyCornerSlideZ(dz: number): void {
    const signZ = dz < 0 ? -1 : 1;
    const probeZ = this.lz + signZ * Math.max(Math.abs(dz), 0.08);
    const targetX = this.findCornerSlideTargetX(this.lx, probeZ);
    if (targetX === null) {
      return;
    }
    const deltaX = targetX - this.lx;
    const nudgeX = Math.sign(deltaX) * Math.min(Math.abs(deltaX), Math.abs(dz));
    const slideRes = this.sweepAxisX(this.lx, this.lz, nudgeX);
    this.lx = slideRes.x;
    const remZ = Math.max(0, Math.abs(dz) - Math.abs(slideRes.x - (targetX - deltaX))) * signZ;
    if (Math.abs(remZ) > 1e-5) {
      this.lz = this.sweepAxisZ(this.lx, this.lz, remZ).z;
    }
  }

  private findCornerSlideTargetZ(probeX: number, acrossZ: number): number | null {
    const curY = this.sampleSupportY(this.lx, acrossZ);
    const candidates = [
      Math.floor(acrossZ - CORNER_SLIDE_MAX) + 0.5,
      Math.floor(acrossZ + CORNER_SLIDE_MAX) + 0.5,
      acrossZ - 0.24,
      acrossZ + 0.24,
      acrossZ - CORNER_SLIDE_MAX,
      acrossZ + CORNER_SLIDE_MAX,
    ];

    let bestZ: number | null = null;
    let bestDist = Infinity;

    for (let i = 0; i < candidates.length; i++) {
      const candZ = candidates[i];
      if (candZ === undefined) {
        continue;
      }
      const dist = Math.abs(candZ - acrossZ);
      if (dist < 1e-4 || dist > CORNER_SLIDE_MAX + 0.5) {
        continue;
      }
      const probeY = this.sampleSupportY(probeX, candZ);
      if (probeY - curY > MAX_STEP_UP || curY - probeY > MAX_STEP_DOWN) {
        continue;
      }
      if (!this.canOccupy(probeX, candZ, probeX, candZ)) {
        continue;
      }
      if (dist < bestDist) {
        bestDist = dist;
        bestZ = candZ;
      }
    }

    return bestZ;
  }

  private findCornerSlideTargetX(acrossX: number, probeZ: number): number | null {
    const curY = this.sampleSupportY(acrossX, this.lz);
    const candidates = [
      Math.floor(acrossX - CORNER_SLIDE_MAX) + 0.5,
      Math.floor(acrossX + CORNER_SLIDE_MAX) + 0.5,
      acrossX - 0.24,
      acrossX + 0.24,
      acrossX - CORNER_SLIDE_MAX,
      acrossX + CORNER_SLIDE_MAX,
    ];

    let bestX: number | null = null;
    let bestDist = Infinity;

    for (let i = 0; i < candidates.length; i++) {
      const candX = candidates[i];
      if (candX === undefined) {
        continue;
      }
      const dist = Math.abs(candX - acrossX);
      if (dist < 1e-4 || dist > CORNER_SLIDE_MAX + 0.5) {
        continue;
      }
      const probeY = this.sampleSupportY(candX, probeZ);
      if (probeY - curY > MAX_STEP_UP || curY - probeY > MAX_STEP_DOWN) {
        continue;
      }
      if (!this.canOccupy(candX, probeZ, candX, probeZ)) {
        continue;
      }
      if (dist < bestDist) {
        bestDist = dist;
        bestX = candX;
      }
    }

    return bestX;
  }

  private canOccupy(candX: number, candZ: number, curX: number, curZ: number): boolean {
    if (
      candX < BOUND_MARGIN ||
      candX > this.width - BOUND_MARGIN ||
      candZ < BOUND_MARGIN ||
      candZ > this.height - BOUND_MARGIN
    ) {
      return false;
    }

    const r = PLAYER_RADIUS;
    // Never allow entering lethal deep water or pits even during movingOut recovery
    if (
      this.isVoidPoint(candX, candZ) ||
      this.isVoidPoint(candX - r, candZ - r) ||
      this.isVoidPoint(candX + r, candZ - r) ||
      this.isVoidPoint(candX - r, candZ + r) ||
      this.isVoidPoint(candX + r, candZ + r)
    ) {
      return false;
    }

    const curBlocked = this.countSolidBlockedCorners(curX, curZ);
    const candBlocked = this.countSolidBlockedCorners(candX, candZ);

    if (curBlocked > 0) {
      // movingOut safety: allow escaping an existing overlap to fewer blocked corners
      if (candBlocked < curBlocked) {
        return true;
      }
      if (candBlocked > 0) {
        return false;
      }
    } else if (candBlocked > 0) {
      return false;
    }

    // True 3D Step-Height Gating (MAX_STEP_UP = 0.24, MAX_STEP_DOWN = 0.26)
    const refCenterY = this.sampleSupportY(curX, curZ);
    const candCenterY = this.sampleSupportY(candX, candZ);
    if (candCenterY - refCenterY > MAX_STEP_UP || refCenterY - candCenterY > MAX_STEP_DOWN) {
      return false;
    }

    const curCell = this.cellAtCoord(curX, curZ);
    const offsets: readonly [number, number][] = [
      [-r, -r],
      [r, -r],
      [-r, r],
      [r, r],
    ];

    for (let i = 0; i < offsets.length; i++) {
      const off = offsets[i];
      if (!off) {
        continue;
      }
      const cx = candX + off[0];
      const cz = candZ + off[1];
      const candCornerY = this.sampleSupportY(cx, cz);
      const cornerCell = this.cellAtCoord(cx, cz);
      const refY =
        cornerCell.rampDir !== 'none' || curCell.rampDir !== 'none'
          ? this.sampleSupportY(curX + off[0], curZ + off[1])
          : refCenterY;

      if (candCornerY - refY > MAX_STEP_UP || refY - candCornerY > MAX_STEP_DOWN) {
        return false;
      }
    }

    return true;
  }

  private isLandingSpotOpen(lx: number, lz: number): boolean {
    if (
      lx < BOUND_MARGIN ||
      lx > this.width - BOUND_MARGIN ||
      lz < BOUND_MARGIN ||
      lz > this.height - BOUND_MARGIN
    ) {
      return false;
    }
    const r = PLAYER_RADIUS;
    if (
      this.isVoidPoint(lx, lz) ||
      this.isVoidPoint(lx - r, lz - r) ||
      this.isVoidPoint(lx + r, lz - r) ||
      this.isVoidPoint(lx - r, lz + r) ||
      this.isVoidPoint(lx + r, lz + r)
    ) {
      return false;
    }
    return this.countSolidBlockedCorners(lx, lz) === 0;
  }

  private countSolidBlockedCorners(x: number, z: number): number {
    const r = PLAYER_RADIUS;
    let count = 0;
    if (this.isPointSolidBlocked(x, z)) count++;
    if (this.isPointSolidBlocked(x - r, z - r)) count++;
    if (this.isPointSolidBlocked(x + r, z - r)) count++;
    if (this.isPointSolidBlocked(x - r, z + r)) count++;
    if (this.isPointSolidBlocked(x + r, z + r)) count++;
    return count;
  }

  private isVoidPoint(px: number, pz: number): boolean {
    const ch = this.charAtPoint(px, pz);
    return LETHAL_VOID_CHARS.has(ch);
  }

  private isPointSolidBlocked(px: number, pz: number): boolean {
    if (px < 0.02 || px > this.width - 0.02 || pz < 0.02 || pz > this.height - 0.02) {
      return true;
    }
    const ix = Math.floor(px);
    const iz = Math.floor(pz);
    if (ix < 0 || ix >= this.width || iz < 0 || iz >= this.height) {
      return true;
    }

    const cell = this.heightfield.cellAt(ix, iz);
    const ch = cell.char;

    const isSlopedCap =
      (ch === '<' || ch === '>' || ch === '(' || ch === ')') && cell.rampDir !== 'none';
    // Interior 3D cliff terrace tops (yTop ~ 0.95) are walkable once Sneak reaches their elevation
    // via a ramp or upward vault; low ground is still blocked by 3D step-height gating (0.95 > 0.24).
    const isTerraceTopLip = CLIFF_LIP_CHARS.has(ch) && cell.yTop <= 1.05;
    const isHazardPassable = HAZARD_SHOO_CHARS.has(ch);

    if (!this.walkableChars.has(ch) && !isSlopedCap && !isTerraceTopLip && !isHazardPassable) {
      return true;
    }

    const rects = this.cellObstacles[iz * this.width + ix];
    if (rects) {
      for (let i = 0; i < rects.length; i++) {
        const rect = rects[i];
        if (rect && px >= rect.x0 && px <= rect.x1 && pz >= rect.z0 && pz <= rect.z1) {
          return true;
        }
      }
    }

    return false;
  }

  private cellAtCoord(lx: number, lz: number): CellColumnSpec {
    const ix = clamp(Math.floor(lx), 0, this.width - 1);
    const iz = clamp(Math.floor(lz), 0, this.height - 1);
    return this.heightfield.cellAt(ix, iz);
  }

  private charAtPoint(px: number, pz: number): string {
    const ix = Math.floor(px);
    const iz = Math.floor(pz);
    if (ix < 0 || ix >= this.width || iz < 0 || iz >= this.height) {
      return '#';
    }
    return this.heightfield.cellAt(ix, iz).char;
  }

  private slopeGradient(cell: CellColumnSpec): { gx: number; gz: number } {
    const span = cell.yTop - cell.yRampLow;
    if (cell.rampDir === 'n') {
      return { gx: 0, gz: -span };
    }
    if (cell.rampDir === 's') {
      return { gx: 0, gz: span };
    }
    if (cell.rampDir === 'e') {
      return { gx: span, gz: 0 };
    }
    if (cell.rampDir === 'w') {
      return { gx: -span, gz: 0 };
    }
    return { gx: 0, gz: 0 };
  }

  private registerObstacleRect(x0: number, x1: number, z0: number, z1: number): void {
    const ix0 = Math.max(0, Math.floor(x0));
    const ix1 = Math.min(this.width - 1, Math.floor(x1));
    const iz0 = Math.max(0, Math.floor(z0));
    const iz1 = Math.min(this.height - 1, Math.floor(z1));
    const rect: ObstacleRect = { x0, x1, z0, z1 };

    for (let iz = iz0; iz <= iz1; iz++) {
      const rowBase = iz * this.width;
      for (let ix = ix0; ix <= ix1; ix++) {
        const idx = rowBase + ix;
        let list = this.cellObstacles[idx];
        if (!list) {
          list = [];
          this.cellObstacles[idx] = list;
        }
        list.push(rect);
      }
    }
  }

  private buildStaticObstacleIndex(map: BramblesMapData): void {
    const suppressedTreeCells = new Set<string>();

    // 1. 3D Landmark & Optical Marker AABBs (matching buildings3d.ts)
    for (let i = 0; i < map.markers.length; i++) {
      const marker = map.markers[i];
      if (!marker) {
        continue;
      }
      const { lx, ly } = worldToLocal(map.window, marker.wx, marker.wy);
      if (lx < 0 || lx >= this.width || ly < 0 || ly >= this.height) {
        continue;
      }
      const cx = lx + 0.5;
      const cz = ly + 0.5;

      if (
        marker.kind === 'lookout' ||
        marker.kind === 'nook' ||
        marker.kind === 'twin_nook' ||
        marker.kind === 'hidden_nook'
      ) {
        for (let dz = -1; dz <= 1; dz++) {
          for (let dx = -1; dx <= 1; dx++) {
            suppressedTreeCells.add(`${lx + dx},${ly + dz}`);
          }
        }
        // Block [cx - 1.32, cx + 1.32] x [cz - 1.25, cz + 1.18]
        // EXCEPT South entrance stair & doorway recess [cx - 0.44, cx + 0.44] x [cz + 0.25, cz + 1.50]
        this.registerObstacleRect(cx - 1.32, cx + 1.32, cz - 1.25, cz + 0.25);
        this.registerObstacleRect(cx - 1.32, cx - 0.44, cz + 0.25, cz + 1.18);
        this.registerObstacleRect(cx + 0.44, cx + 1.32, cz + 0.25, cz + 1.18);
      } else if (marker.kind === 'dam') {
        for (let dz = -1; dz <= 1; dz++) {
          for (let dx = -2; dx <= 2; dx++) {
            suppressedTreeCells.add(`${lx + dx},${ly + dz}`);
          }
        }
        this.registerObstacleRect(cx - 2.05, cx + 2.05, cz - 1.22, cz + 1.22);
      } else if (marker.kind === 'cave') {
        suppressedTreeCells.add(`${lx},${ly}`);
        // Block [cx - 0.78, cx + 0.78] x [cz - 0.78, cz + 0.78]
        // EXCEPT inner stairwell & South approach |x - cx| <= 0.48 && z >= cz - 0.42
        this.registerObstacleRect(cx - 0.78, cx + 0.78, cz - 0.78, cz - 0.42);
        this.registerObstacleRect(cx - 0.78, cx - 0.48, cz - 0.42, cz + 0.78);
        this.registerObstacleRect(cx + 0.48, cx + 0.78, cz - 0.42, cz + 0.78);
      } else if (marker.kind === 'mirror') {
        suppressedTreeCells.add(`${lx},${ly}`);
        this.registerObstacleRect(cx - 0.4, cx + 0.4, cz - 0.4, cz + 0.4);
      }
    }

    // 2. 'L' stone columns ([lx + 0.5 ± 0.36, lz + 0.5 ± 0.36])
    for (let lz = 0; lz < this.height; lz++) {
      for (let lx = 0; lx < this.width; lx++) {
        if (this.heightfield.cellAt(lx, lz).char === 'L') {
          this.registerObstacleRect(lx + 0.14, lx + 0.86, lz + 0.14, lz + 0.86);
        }
      }
    }

    // 3. Standalone map.trees trunks on walkable tiles (size >= 3: [tx + 0.5 ± 0.36, tz + 0.5 ± 0.36])
    for (let i = 0; i < map.trees.length; i++) {
      const tuple = map.trees[i];
      if (!tuple) {
        continue;
      }
      const wx = tuple[0];
      const wy = tuple[1];
      const size = tuple[2];
      if (size < 3) {
        continue;
      }
      const { lx: tx, ly: tz } = worldToLocal(map.window, wx, wy);
      if (tx < 0 || tx >= this.width || tz < 0 || tz >= this.height) {
        continue;
      }
      if (suppressedTreeCells.has(`${tx},${tz}`)) {
        continue;
      }
      const ch = this.heightfield.cellAt(tx, tz).char;
      if (!this.walkableChars.has(ch)) {
        continue;
      }
      this.registerObstacleRect(tx + 0.14, tx + 0.86, tz + 0.14, tz + 0.86);
    }
  }
}
