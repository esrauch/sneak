import type {
  BiomeOwner,
  BramblesHeightfield,
  BramblesMapData,
  CellColumnSpec,
  RampDir,
  TileDef,
  TileSchema,
  WaterKind,
} from './types';

const CLIFF_LIP_CHARS = new Set(['-', '_', '[', ']', '/', '\\', '{', '}']);
const CLIFF_CAP_CHARS = new Set(['<', '>', '(', ')']);
const WATER_CHARS = new Set(['~', ';', '1', '2', '3', '4', '|']);
const PLAIN_GROUND_CHARS = new Set(['.', 'f', 'v', '"']);

function isValidOwner(val: string): val is BiomeOwner {
  return val === 'brambles' || val === 'garden' || val === 'quarry' || val === 'shore';
}

function decodeOwnerGrid(map: BramblesMapData, width: number, height: number): BiomeOwner[] {
  const owners = new Array<BiomeOwner>(width * height);
  const fallback: BiomeOwner = isValidOwner(map.default_owner) ? map.default_owner : 'brambles';

  for (let ly = 0; ly < height; ly++) {
    const rowBase = ly * width;
    const runs = map.owner_rle[ly];
    let col = 0;
    if (Array.isArray(runs)) {
      for (let r = 0; r < runs.length; r++) {
        const entry = runs[r];
        const rawOwner = entry[0];
        const count = entry[1];
        const owner: BiomeOwner = isValidOwner(rawOwner) ? rawOwner : fallback;
        const endCol = Math.min(width, col + Math.max(0, count));
        for (let x = col; x < endCol; x++) {
          owners[rowBase + x] = owner;
        }
        col = endCol;
        if (col >= width) {
          break;
        }
      }
    }
    for (let x = col; x < width; x++) {
      owners[rowBase + x] = fallback;
    }
  }

  return owners;
}

function hasNeighborWithinChebyshev(
  chars: string[],
  width: number,
  height: number,
  lx: number,
  ly: number,
  radius: number,
  predicate: (ch: string) => boolean,
): boolean {
  const y0 = Math.max(0, ly - radius);
  const y1 = Math.min(height - 1, ly + radius);
  const x0 = Math.max(0, lx - radius);
  const x1 = Math.min(width - 1, lx + radius);

  for (let ny = y0; ny <= y1; ny++) {
    const rowBase = ny * width;
    for (let nx = x0; nx <= x1; nx++) {
      if (nx === lx && ny === ly) {
        continue;
      }
      if (predicate(chars[rowBase + nx])) {
        return true;
      }
    }
  }
  return false;
}

function solveLedgeFaceHeights(
  chars: string[],
  isBorderLip: Uint8Array,
  width: number,
  height: number,
): Float32Array {
  const total = width * height;
  const dist = new Int16Array(total);
  dist.fill(-1);
  // 1 = border massif (H or 1.55 lip), 2 = interior 0.95 lip/cap
  const sourceKind = new Uint8Array(total);
  const queue = new Int32Array(total);
  let qTail = 0;

  // Enqueue border sources first so ties at equal BFS distance prefer border massif terraces.
  for (let idx = 0; idx < total; idx++) {
    const ch = chars[idx];
    if (ch === 'H' || isBorderLip[idx] === 1) {
      dist[idx] = 0;
      sourceKind[idx] = 1;
      queue[qTail++] = idx;
    }
  }

  for (let idx = 0; idx < total; idx++) {
    const ch = chars[idx];
    if (dist[idx] === -1 && (CLIFF_LIP_CHARS.has(ch) || CLIFF_CAP_CHARS.has(ch))) {
      dist[idx] = 0;
      sourceKind[idx] = 2;
      queue[qTail++] = idx;
    }
  }

  const dxs = [0, 0, -1, 1];
  const dys = [-1, 1, 0, 0];

  for (let qHead = 0; qHead < total; qHead++) {
    if (qHead >= qTail) {
      break;
    }
    const idx = queue[qHead];
    const lx = idx % width;
    const ly = (idx - lx) / width;
    const nextDist = dist[idx] + 1;
    const kind = sourceKind[idx];

    for (let d = 0; d < 4; d++) {
      const nx = lx + dxs[d];
      const ny = ly + dys[d];
      if (nx < 0 || nx >= width || ny < 0 || ny >= height) {
        continue;
      }
      const nIdx = ny * width + nx;
      if (chars[nIdx] !== 'F' || dist[nIdx] !== -1) {
        continue;
      }
      dist[nIdx] = nextDist;
      sourceKind[nIdx] = kind;
      queue[qTail++] = nIdx;
    }
  }

  const out = new Float32Array(total);
  for (let idx = 0; idx < total; idx++) {
    if (chars[idx] !== 'F') {
      continue;
    }
    const d = dist[idx];
    if (sourceKind[idx] === 1) {
      if (d <= 1) {
        out[idx] = 1.05;
      } else if (d === 2) {
        out[idx] = 0.52;
      } else {
        out[idx] = 0.26;
      }
    } else if (d === 1) {
      out[idx] = 0.48;
    } else if (d === 2) {
      out[idx] = 0.22;
    } else if (d >= 3) {
      out[idx] = 0.12;
    } else {
      // Fallback for any isolated F pocket (e.g. framed only by rock_wall #)
      out[idx] = 0.48;
    }
  }

  return out;
}

export function solveBramblesHeightfield(
  map: BramblesMapData,
  schema: TileSchema,
): BramblesHeightfield {
  const width = map.window.w;
  const height = map.window.h;
  const wx0 = map.window.wx0;
  const wy0 = map.window.wy0;
  const total = width * height;

  const tileByChar = new Map<string, TileDef>();
  for (let i = 0; i < schema.tiles.length; i++) {
    const def = schema.tiles[i];
    tileByChar.set(def.char, def);
  }

  const owners = decodeOwnerGrid(map, width, height);
  const chars = new Array<string>(total);
  for (let ly = 0; ly < height; ly++) {
    const row = map.rows[ly] ?? '';
    const rowBase = ly * width;
    for (let lx = 0; lx < width; lx++) {
      chars[rowBase + lx] = lx < row.length ? row[lx] : '.';
    }
  }

  const isBorderLip = new Uint8Array(total);
  for (let ly = 0; ly < height; ly++) {
    const rowBase = ly * width;
    for (let lx = 0; lx < width; lx++) {
      const idx = rowBase + lx;
      if (
        CLIFF_LIP_CHARS.has(chars[idx]) &&
        hasNeighborWithinChebyshev(chars, width, height, lx, ly, 2, (c) => c === 'H')
      ) {
        isBorderLip[idx] = 1;
      }
    }
  }

  const ledgeHeights = solveLedgeFaceHeights(chars, isBorderLip, width, height);
  const cells = new Array<CellColumnSpec>(total);

  for (let ly = 0; ly < height; ly++) {
    const rowBase = ly * width;
    for (let lx = 0; lx < width; lx++) {
      const idx = rowBase + lx;
      const ch = chars[idx];
      const def = tileByChar.get(ch);
      const tileId = def ? def.id : 'unknown';
      const owner = owners[idx];

      let yTop = 0.0;
      let isDeckSpan = false;
      let yDeckBottom = 0.0;
      let yUnderFloor = 0.0;
      let waterKind: WaterKind = 'none';
      let waterY = 0.0;

      if (ch === '^') {
        yTop = -1.2;
      } else if (ch === 'a' || ch === 'S') {
        yTop = -0.35;
      } else if (ch === '~' || ch === '1' || ch === '2' || ch === '3' || ch === '4') {
        yTop = -0.48;
        waterY = -0.22;
        if (ch === '~') {
          waterKind = 'deep';
        } else if (ch === '1') {
          waterKind = 'current_n';
        } else if (ch === '2') {
          waterKind = 'current_s';
        } else if (ch === '3') {
          waterKind = 'current_e';
        } else {
          waterKind = 'current_w';
        }
      } else if (ch === ';') {
        yTop = -0.28;
        waterKind = 'shallow';
        waterY = -0.14;
      } else if (ch === '|') {
        yTop = -0.36;
        waterKind = 'waterfall';
        waterY = -0.2;
      } else if (ch === 'p') {
        yTop = 0.05;
      } else if (ch === 'h' || ch === 'q' || ch === 'N') {
        isDeckSpan = true;
        yTop = 0.08;
        yDeckBottom = -0.04;
        const nearPit1 = hasNeighborWithinChebyshev(
          chars,
          width,
          height,
          lx,
          ly,
          1,
          (c) => c === '^',
        );
        const nearWater1 = hasNeighborWithinChebyshev(chars, width, height, lx, ly, 1, (c) =>
          WATER_CHARS.has(c),
        );
        const nearWater2 = hasNeighborWithinChebyshev(chars, width, height, lx, ly, 2, (c) =>
          WATER_CHARS.has(c),
        );
        const nearCanal2 = hasNeighborWithinChebyshev(
          chars,
          width,
          height,
          lx,
          ly,
          2,
          (c) => c === 'a' || c === 'S',
        );

        if (nearPit1 && !nearWater1) {
          yUnderFloor = -1.2;
        } else if (nearWater2) {
          yUnderFloor = -0.48;
          waterKind = 'deep';
          waterY = -0.22;
        } else if (nearCanal2) {
          yUnderFloor = -0.35;
        } else {
          yUnderFloor = -1.2;
        }
      } else if (ch === 'k') {
        yTop = 0.18;
      } else if (ch === '#' || ch === '%') {
        const nextToRidge = hasNeighborWithinChebyshev(
          chars,
          width,
          height,
          lx,
          ly,
          1,
          (c) => c === 'H',
        );
        yTop = nextToRidge ? 2.7 : 1.25;
      } else if (ch === 'H') {
        yTop = 2.1;
      } else if (CLIFF_LIP_CHARS.has(ch)) {
        yTop = isBorderLip[idx] === 1 ? 1.55 : 0.95;
      } else if (CLIFF_CAP_CHARS.has(ch)) {
        yTop = 0.95;
      } else if (ch === 'F') {
        yTop = ledgeHeights[idx];
      }

      if (!isDeckSpan) {
        yDeckBottom = yTop;
        yUnderFloor = yTop;
      }

      cells[idx] = {
        char: ch,
        tileId,
        owner,
        yTop,
        yRampLow: yTop,
        rampDir: 'none',
        isDeckSpan,
        yDeckBottom,
        yUnderFloor,
        waterKind,
        waterY,
      };
    }
  }

  // Pass 2: Explicit ramps (n/s/e/w) and Open Escher end-caps (<, >, (, ))
  for (let ly = 0; ly < height; ly++) {
    const rowBase = ly * width;
    for (let lx = 0; lx < width; lx++) {
      const idx = rowBase + lx;
      const cell = cells[idx];
      const ch = cell.char;

      if (ch === '<') {
        cell.yTop = 0.95;
        cell.yRampLow = 0.0;
        cell.yDeckBottom = 0.95;
        cell.yUnderFloor = 0.95;
        cell.rampDir = 'e';
      } else if (ch === '>') {
        cell.yTop = 0.95;
        cell.yRampLow = 0.0;
        cell.yDeckBottom = 0.95;
        cell.yUnderFloor = 0.95;
        cell.rampDir = 'w';
      } else if (ch === '(') {
        cell.yTop = 0.95;
        cell.yRampLow = 0.0;
        cell.yDeckBottom = 0.95;
        cell.yUnderFloor = 0.95;
        cell.rampDir = 's';
      } else if (ch === ')') {
        cell.yTop = 0.95;
        cell.yRampLow = 0.0;
        cell.yDeckBottom = 0.95;
        cell.yUnderFloor = 0.95;
        cell.rampDir = 'n';
      } else if (ch === 'n' || ch === 's') {
        const yN = ly > 0 ? cells[(ly - 1) * width + lx].yTop : cell.yTop;
        const yS = ly + 1 < height ? cells[(ly + 1) * width + lx].yTop : cell.yTop;
        let dir: RampDir = ch;
        let high = Math.max(yN, yS);
        let low = Math.min(yN, yS);
        if (yN > yS) {
          dir = 'n';
        } else if (yS > yN) {
          dir = 's';
        } else if (high === low) {
          high = Math.max(high, 0.48);
          low = Math.min(low, 0.0);
        }
        cell.yTop = high;
        cell.yRampLow = low;
        cell.yDeckBottom = high;
        cell.yUnderFloor = high;
        cell.rampDir = dir;
      } else if (ch === 'e' || ch === 'w') {
        const yW = lx > 0 ? cells[rowBase + (lx - 1)].yTop : cell.yTop;
        const yE = lx + 1 < width ? cells[rowBase + (lx + 1)].yTop : cell.yTop;
        let dir: RampDir = ch;
        let high = Math.max(yW, yE);
        let low = Math.min(yW, yE);
        if (yE > yW) {
          dir = 'e';
        } else if (yW > yE) {
          dir = 'w';
        } else if (high === low) {
          high = Math.max(high, 0.48);
          low = Math.min(low, 0.0);
        }
        cell.yTop = high;
        cell.yRampLow = low;
        cell.yDeckBottom = high;
        cell.yUnderFloor = high;
        cell.rampDir = dir;
      }
    }
  }

  // Pass 3: Back-shoulder wedges behind open_escher cliffs so ribbons form solid 3D mounds
  const inOpenEscher = new Uint8Array(total);
  for (let cIdx = 0; cIdx < map.cliffs.length; cIdx++) {
    const cliff = map.cliffs[cIdx];
    if (cliff.mode !== 'open_escher') {
      continue;
    }
    for (let pIdx = 0; pIdx < cliff.world_coords.length; pIdx++) {
      const coord = cliff.world_coords[pIdx];
      const lx = coord[0] - wx0;
      const ly = coord[1] - wy0;
      if (lx >= 0 && lx < width && ly >= 0 && ly < height) {
        inOpenEscher[ly * width + lx] = 1;
      }
    }
  }

  const applyBackShoulder = (bx: number, by: number, dirIntoLip: RampDir): void => {
    if (bx < 0 || bx >= width || by < 0 || by >= height) {
      return;
    }
    const bIdx = by * width + bx;
    if (inOpenEscher[bIdx] === 1) {
      return;
    }
    const backCell = cells[bIdx];
    if (backCell.rampDir !== 'none' || !PLAIN_GROUND_CHARS.has(backCell.char)) {
      return;
    }
    backCell.yTop = 0.95;
    backCell.yRampLow = 0.0;
    backCell.yDeckBottom = 0.95;
    backCell.yUnderFloor = 0.95;
    backCell.rampDir = dirIntoLip;
  };

  for (let cIdx = 0; cIdx < map.cliffs.length; cIdx++) {
    const cliff = map.cliffs[cIdx];
    if (cliff.mode !== 'open_escher') {
      continue;
    }
    for (let pIdx = 0; pIdx < cliff.world_coords.length; pIdx++) {
      const coord = cliff.world_coords[pIdx];
      const lx = coord[0] - wx0;
      const ly = coord[1] - wy0;
      if (lx < 0 || lx >= width || ly < 0 || ly >= height) {
        continue;
      }
      const lipChar = chars[ly * width + lx];
      if (lipChar === '_') {
        applyBackShoulder(lx, ly - 1, 's');
      } else if (lipChar === '[') {
        applyBackShoulder(lx + 1, ly, 'w');
      } else if (lipChar === ']') {
        applyBackShoulder(lx - 1, ly, 'e');
      } else if (lipChar === '-') {
        applyBackShoulder(lx, ly + 1, 'n');
      }
    }
  }

  const cellAt = (lx: number, ly: number): CellColumnSpec => {
    const ix = Math.max(0, Math.min(width - 1, Math.floor(lx)));
    const iy = Math.max(0, Math.min(height - 1, Math.floor(ly)));
    return cells[iy * width + ix];
  };

  const groundYAt = (lx: number, ly: number): number => {
    const clampedX = Math.max(0, Math.min(width - 1, lx));
    const clampedY = Math.max(0, Math.min(height - 1, ly));
    const ix = Math.floor(clampedX);
    const iy = Math.floor(clampedY);
    const cell = cells[iy * width + ix];
    if (cell.rampDir === 'none') {
      return cell.yTop;
    }
    const isIntCoords = lx === Math.floor(lx) && ly === Math.floor(ly);
    const fx = isIntCoords ? 0.5 : clampedX - ix;
    const fy = isIntCoords ? 0.5 : clampedY - iy;
    if (cell.rampDir === 'n') {
      return cell.yTop + (cell.yRampLow - cell.yTop) * fy;
    }
    if (cell.rampDir === 's') {
      return cell.yRampLow + (cell.yTop - cell.yRampLow) * fy;
    }
    if (cell.rampDir === 'e') {
      return cell.yRampLow + (cell.yTop - cell.yRampLow) * fx;
    }
    return cell.yTop + (cell.yRampLow - cell.yTop) * fx;
  };

  const groundYAtWorld = (wx: number, wy: number): number => {
    return groundYAt(wx - wx0, wy - wy0);
  };

  return {
    width,
    height,
    wx0,
    wy0,
    cells,
    cellAt,
    groundYAt,
    groundYAtWorld,
  };
}
