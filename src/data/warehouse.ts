// Master data of warehouse KC01: storage types, bins and warehouse products.
export const WAREHOUSE = 'KC01';
export const GR_ZONE = 'GR-ZONE';
export const DOORS = { inbound: ['DI01', 'DI02', 'DI03', 'DI04'], outbound: ['DO05', 'DO06', 'DO07', 'DO08'] };

/** Cases a pick shelf bin can hold */
export const SHELF_MAX = 40;

/** Below this, a pick shelf bin should be replenished */
export const SHELF_MIN = 8;

/** Pallets a bulk row can hold */
export const ROW_MAX = 4;

export type Area = '0010' | '0020' | '0050' | '0060';

interface StorageType {
  name: string;
  rule: string;
  hint: string;
}

export const AREAS: Record<Area, StorageType> = {
  '0010': { name: 'High rack', rule: 'Empty bin', hint: 'One pallet per bin' },
  '0020': { name: 'Bulk rows', rule: 'Bulk storage', hint: `One product per row, up to ${ROW_MAX} pallets` },
  '0050': { name: 'Pick shelves', rule: 'Fixed bin', hint: `Each product has its own bin, up to ${SHELF_MAX} cases` },
  '0060': { name: 'Dated stock', rule: 'Empty bin', hint: 'One lot per bin, so dates never mix' },
};

export interface Bin {
  id: string;
  area: Area;
}

const two = (n: number) => String(n).padStart(2, '0');

/** Bins named aisle-stack-level, as printed on the rack label */
function rack(area: Area, aisles: Array<number>, stacks: number, levels: number): Array<Bin> {
  return aisles.flatMap((aisle) =>
    Array.from({ length: stacks * levels }, (_, i) => ({ id: `${two(aisle)}-${two(Math.floor(i / levels) + 1)}-${(i % levels) + 1}`, area })),
  );
}

export const BINS: Array<Bin> = [
  ...rack('0010', [1, 2, 3, 4], 5, 3),
  ...rack('0050', [5, 6], 8, 3),
  ...rack('0060', [7], 4, 3),
  ...Array.from({ length: 8 }, (_, i): Bin => ({ id: `B-${two(i + 1)}`, area: '0020' })),
];

export interface Product {
  id: string;
  name: string;
  area: Area;
  /** Cycle counting class: A is counted most often */
  abc: 'A' | 'B' | 'C';
  /** Single units in a case */
  units: number;
  /** Cases on a full pallet, and in one layer of it */
  pallet: number;
  layer: number;
  /** Dollars and pounds per case */
  price: number;
  weight: number;
}

export const PRODUCTS: Array<Product> = [
  { id: 'LF-1010', name: 'Claw hammer, 16 oz', area: '0010', abc: 'A', units: 12, pallet: 48, layer: 12, price: 118, weight: 22 },
  { id: 'LF-1020', name: 'Tape measure, 25 ft', area: '0010', abc: 'B', units: 24, pallet: 60, layer: 12, price: 96, weight: 14 },
  { id: 'LF-1030', name: 'Cordless drill kit', area: '0010', abc: 'A', units: 4, pallet: 24, layer: 6, price: 420, weight: 31 },
  { id: 'LF-1040', name: 'Utility knife', area: '0010', abc: 'C', units: 24, pallet: 72, layer: 12, price: 84, weight: 9 },
  { id: 'LF-1050', name: 'Extension cord, 50 ft', area: '0010', abc: 'B', units: 6, pallet: 40, layer: 8, price: 156, weight: 28 },
  { id: 'LF-1060', name: 'Work gloves', area: '0010', abc: 'B', units: 36, pallet: 48, layer: 12, price: 90, weight: 11 },
  { id: 'LF-1070', name: 'Garden hose, 75 ft', area: '0010', abc: 'C', units: 4, pallet: 30, layer: 6, price: 168, weight: 34 },
  { id: 'LF-1080', name: 'Leaf rake', area: '0010', abc: 'C', units: 6, pallet: 36, layer: 6, price: 102, weight: 19 },
  { id: 'LF-2010', name: 'Storm tarp, 12 x 16 ft', area: '0010', abc: 'A', units: 8, pallet: 48, layer: 12, price: 144, weight: 26 },
  { id: 'LF-2020', name: 'Ratchet strap set', area: '0010', abc: 'A', units: 12, pallet: 48, layer: 12, price: 132, weight: 24 },
  { id: 'LF-2030', name: 'Rain poncho', area: '0010', abc: 'B', units: 48, pallet: 60, layer: 12, price: 72, weight: 8 },
  { id: 'LF-2040', name: 'Utility pump, 1/4 HP', area: '0010', abc: 'B', units: 2, pallet: 24, layer: 6, price: 390, weight: 30 },
  { id: 'LF-3010', name: 'AA batteries, 24-pack', area: '0060', abc: 'A', units: 12, pallet: 64, layer: 16, price: 110, weight: 16 },
  { id: 'LF-3020', name: 'D batteries, 8-pack', area: '0060', abc: 'A', units: 12, pallet: 48, layer: 12, price: 98, weight: 27 },
  { id: 'LF-3030', name: '9V batteries, 4-pack', area: '0060', abc: 'B', units: 24, pallet: 64, layer: 16, price: 105, weight: 13 },
  { id: 'LF-3040', name: 'Roof sealant, 10 oz', area: '0060', abc: 'B', units: 12, pallet: 48, layer: 12, price: 76, weight: 12 },
  { id: 'LF-4010', name: 'Portable generator, 4,000 W', area: '0020', abc: 'A', units: 1, pallet: 6, layer: 3, price: 465, weight: 98 },
  { id: 'LF-4020', name: 'Potting soil, 2 cu ft', area: '0020', abc: 'C', units: 1, pallet: 50, layer: 10, price: 9, weight: 40 },
  { id: 'LF-4030', name: 'Ice melt, 40 lb', area: '0020', abc: 'C', units: 1, pallet: 50, layer: 10, price: 11, weight: 41 },
  { id: 'LF-5010', name: 'Door hinge, 3.5 in', area: '0050', abc: 'C', units: 24, pallet: 20, layer: 10, price: 64, weight: 18 },
  { id: 'LF-5020', name: 'Cabinet screws, 1 lb', area: '0050', abc: 'B', units: 12, pallet: 20, layer: 10, price: 58, weight: 25 },
  { id: 'LF-5030', name: 'Tarp clips', area: '0050', abc: 'B', units: 48, pallet: 20, layer: 10, price: 46, weight: 7 },
  { id: 'LF-5040', name: 'Bungee cord set', area: '0050', abc: 'C', units: 24, pallet: 20, layer: 10, price: 52, weight: 9 },
  { id: 'LF-5050', name: 'Padlock, 2 in', area: '0050', abc: 'B', units: 12, pallet: 20, layer: 10, price: 120, weight: 21 },
];

function byId<T extends { id: string }>(rows: Array<T>, kind: string): (id: string) => T {
  const map = new Map(rows.map((row) => [row.id, row]));

  return (id) => {
    const row = map.get(id);

    if (!row) {
      throw new Error(`Unknown ${kind} ${id}`);
    }

    return row;
  };
}

/** Workdays between two counts of a bin, by class */
export const COUNT_EVERY = { A: 5, B: 20, C: 60 };

export const product = byId(PRODUCTS, 'product');
export const isBin = (id: string) => BINS.some((bin) => bin.id === id);
export const areaOf = (bin: string) => BINS.find((b) => b.id === bin)?.area;

const SHELF_PRODUCTS = PRODUCTS.filter((p) => p.area === '0010' || p.area === '0050');
const SHELF_BINS = BINS.filter((b) => b.area === '0050');

/** The fixed pick shelf bin of a product, or undefined for products picked from their own area */
export const fixedBin = (productId: string) => SHELF_BINS[SHELF_PRODUCTS.findIndex((p) => p.id === productId)]?.id;
