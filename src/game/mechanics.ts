/**
 * Typed loader for the canonical shared mechanics specification (`data/schemas/mechanics.json`).
 * Pure TypeScript — zero Three.js and zero DOM dependencies so both `src/game/` and
 * `tools/biome-gen/` read the exact same numbers.
 */
import rawMechanics from '../../data/schemas/mechanics.json';

export type CardinalDir = 'n' | 's' | 'e' | 'w';

export interface SimMechanics {
  readonly fixedHz: number;
  readonly maxFrameSteps: number;
}

export interface MovementMechanics {
  readonly walkSpeedTilesPerSec: number;
  readonly shallowWaterSpeedScale: number;
  readonly chuteDriftSpeedTilesPerSec: number;
  readonly playerRadius: number;
  readonly boundMargin: number;
  readonly maxStepUp: number;
  readonly maxStepDown: number;
  readonly cornerSlideMax: number;
  readonly aimMinInput: number;
  readonly walkMinInput: number;
  readonly inputBufferSec: number;
  readonly rollSpeedTilesPerSec: number;
  readonly rollDurationSec: number;
  readonly rollRecoverySec: number;
  readonly rollApexY: number;
  readonly rollIframeStartSec: number;
  readonly rollIframeEndSec: number;
  readonly rollMaxGapTiles: number;
  readonly rollMaxSubstepDt: number;
  readonly ledgeHopDurationSec: number;
  readonly ledgeHopMaxFaceRows: number;
  readonly vaultDurationSec: number;
  readonly vaultMaxFaceRows: number;
  readonly mouseholeDurationSec: number;
  readonly mouseholeMaxTunnelSteps: number;
  readonly shooBackDurationSec: number;
  readonly safePoseMargin: number;
  readonly landingSquashDurationSec: number;
  readonly movingLatchDurationSec: number;
  readonly gravityY: number;
}

export interface BombKitMechanics {
  readonly bomb: {
    readonly fuseSec: number;
    readonly shape: string;
    readonly radiusTiles: number;
    readonly upgradedRadiusTiles: number;
    readonly shoveTiles: number;
  };
  readonly fire: {
    readonly fuseSec: number;
    readonly shape: string;
    readonly radiusTiles: number;
    readonly hearthDurationSec: number;
    readonly smokeDurationSec: number;
    readonly heatGrateUpdraftSec: number;
    readonly crateBurnSec: number;
  };
  readonly decoy: {
    readonly fuseSec: number;
    readonly shape: string;
    readonly lureDurationSec: number;
    readonly dazeRadiusTiles: number;
    readonly dazeDurationSec: number;
  };
  readonly wind: {
    readonly fuseSec: number;
    readonly shape: string;
    readonly radiusTiles: number;
    readonly vortexDurationSec: number;
    readonly catapultMinTiles: number;
    readonly catapultMaxTiles: number;
    readonly blastJumpMinPits: number;
    readonly blastJumpMaxPits: number;
    readonly blastJumpDirections: readonly CardinalDir[];
    readonly blastJumpClimbsCliffs: boolean;
  };
  readonly magnet: {
    readonly fuseSec: number;
    readonly shape: string;
    readonly pullRangeTiles: number;
    readonly pullStepMinTiles: number;
    readonly pullStepMaxTiles: number;
    readonly pulseRadiusTiles: number;
  };
  readonly ice: {
    readonly fuseSec: number;
    readonly shape: string;
    readonly radiusTiles: number;
    readonly encaseSneakSec: number;
    readonly encaseCreatureSec: number;
    readonly encaseCrateSec: number;
    readonly selfCryoMaxSpikeTiles: number;
    readonly selfCryoLaunchTileIds: readonly string[];
  };
  readonly rock: {
    readonly fuseSec: number;
    readonly shape: string;
    readonly radiusTiles: number;
    readonly maxActiveBlocks: number;
    readonly spikePlugTiles: number;
  };
}

export interface BombsMechanics {
  readonly maxLiveBase: number;
  readonly maxLiveUpgrades: readonly number[];
  readonly chainShoveFuseClampSec: number;
  readonly carryWalkSpeedScale: number;
  readonly kit: BombKitMechanics;
}

export interface SurfacesMechanics {
  readonly fuseBurnSpeedTilesPerSec: number;
  readonly frostSlideSpeedTilesPerSec: number;
  readonly glazeSlideSpeedTilesPerSec: number;
  readonly hydrologyWavefrontSpeedTilesPerSec: number;
  readonly aqueductRaftSpeedTilesPerSec: number;
}

export interface WardenArchetypeSpec {
  readonly counters: readonly string[];
  readonly friendlyFerry: boolean;
  readonly sleepsUntilDisturbed: boolean;
}

export interface WardensMechanics {
  readonly innerSightRadiusTiles: number;
  readonly defaultOuterSightRadiusTiles: number;
  readonly brambleCloakSightReductionTiles: number;
  readonly curiosityBeatSec: number;
  readonly shooBackDurationSec: number;
  readonly archetypes: Readonly<Record<string, WardenArchetypeSpec>>;
}

export interface MechanicsSpec {
  readonly version: number;
  readonly sim: SimMechanics;
  readonly movement: MovementMechanics;
  readonly bombs: BombsMechanics;
  readonly surfaces: SurfacesMechanics;
  readonly wardens: WardensMechanics;
}

function validateMechanicsSpec(spec: MechanicsSpec): MechanicsSpec {
  if (spec.version !== 1) {
    throw new Error(`Unsupported mechanics.json version: ${spec.version}`);
  }
  if (spec.sim.fixedHz <= 0 || spec.movement.walkSpeedTilesPerSec <= 0) {
    throw new Error('mechanics.json must specify positive sim.fixedHz and walkSpeedTilesPerSec');
  }
  if (spec.bombs.kit.ice.encaseSneakSec <= 0 || spec.bombs.kit.ice.encaseCreatureSec <= 0) {
    throw new Error('mechanics.json ice encase durations must be positive');
  }
  if (spec.bombs.kit.rock.spikePlugTiles < 1) {
    throw new Error('mechanics.json rock.spikePlugTiles must be >= 1');
  }
  if (
    spec.surfaces.fuseBurnSpeedTilesPerSec <= 0 ||
    spec.surfaces.frostSlideSpeedTilesPerSec <= 0
  ) {
    throw new Error('mechanics.json surface speeds must be positive');
  }
  return spec;
}

export const MECHANICS: MechanicsSpec = validateMechanicsSpec(
  rawMechanics as unknown as MechanicsSpec,
);
