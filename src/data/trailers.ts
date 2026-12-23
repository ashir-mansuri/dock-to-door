// Inbound trailers and outbound trucks of each shift. All companies are fictional and every load moves inside the United States.
export type Shift = 'MON' | 'TUE' | 'WED' | 'THU' | 'FRI';

export const SHIFTS: Array<Shift> = ['MON', 'TUE', 'WED', 'THU', 'FRI'];
export const DATES: Record<Shift, string> = { MON: '2027-04-12', TUE: '2027-04-13', WED: '2027-04-14', THU: '2027-04-15', FRI: '2027-04-16' };

export interface Trailer {
  tu: string;
  carrier: string;
  /** Appointment, in minutes after midnight */
  eta: number;
  delivery: string;
  po: string;
  vendor: string;
  city: string;
  /** Product and number of full pallets */
  items: Array<[product: string, pallets: number]>;
  /** Products and cases that share one mixed pallet */
  mixed?: Array<[product: string, cases: number]>;
}

const BUCKLEY = { vendor: 'Buckley Tool Works', city: 'Toledo, OH' };
const LAKESHORE = { vendor: 'Lakeshore Cell Company', city: 'Sheboygan, WI' };
const RED_CLAY = { vendor: 'Red Clay Canvas', city: 'Macon, GA' };
const WABASH = { vendor: 'Wabash Motor Works', city: 'Fort Wayne, IN' };

export const TRAILERS: Record<Shift, Array<Trailer>> = {
  MON: [
    { tu: 'FHFT 53418', carrier: 'Flint Hills Freight', eta: 370, delivery: '180000412', po: '4500017733', ...BUCKLEY, items: [['LF-1010', 2], ['LF-1020', 2], ['LF-1030', 2], ['LF-1050', 2]] },
  ],
  TUE: [
    { tu: 'TRVT 20966', carrier: 'Two Rivers Transport', eta: 375, delivery: '180000415', po: '4500017741', ...LAKESHORE, items: [['LF-3010', 2], ['LF-3020', 2], ['LF-3040', 1]] },
    { tu: 'OSLH 71150', carrier: 'Osage Line Haul', eta: 450, delivery: '180000416', po: '4500017748', ...RED_CLAY, items: [['LF-2010', 3], ['LF-2020', 2], ['LF-2030', 2], ['LF-1060', 1]], mixed: [['LF-5030', 10], ['LF-5040', 10]] },
    { tu: 'FHFT 53502', carrier: 'Flint Hills Freight', eta: 540, delivery: '180000418', po: '4500017752', ...WABASH, items: [['LF-4010', 4], ['LF-2040', 4]] },
  ],
  WED: [],
  THU: [],
  FRI: [
    { tu: 'OSLH 71162', carrier: 'Osage Line Haul', eta: 370, delivery: '180000424', po: '4500017769', ...RED_CLAY, items: [['LF-2010', 3], ['LF-2030', 2], ['LF-1060', 1]] },
    { tu: 'TRVT 20981', carrier: 'Two Rivers Transport', eta: 540, delivery: '180000425', po: '4500017770', ...LAKESHORE, items: [['LF-3020', 1], ['LF-3010', 1]] },
  ],
};

/** Cases ordered: a number, one full pallet, all the pick shelf shows, or four more than that */
type Amount = number | 'pallet' | 'shelf' | 'shelf+4';

export interface Stop {
  store: number;
  city: string;
  /** Comes in at 08:00 instead of overnight */
  rush?: boolean;
  lines: Array<[product: string, amount: Amount]>;
}

export interface Truck {
  tu: string;
  carrier: string;
  route: string;
  eta: number;
  /** Latest departure from the door */
  cutoff: number;
  stops: Array<Stop>;
}

/** Orders of Hollis Farm & Home. SHORT stands for the product whose pick shelf holds less than the system says. */
export const SHORT = 'SHORT';

export const TRUCKS: Record<Shift, Array<Truck>> = {
  MON: [],
  TUE: [],
  WED: [
    {
      tu: 'PRAF 3301',
      carrier: 'Prairie Arrow Freight',
      route: 'Western Kansas',
      eta: 375,
      cutoff: 465,
      stops: [
        { store: 12, city: 'Salina, KS', lines: [[SHORT, 'shelf'], ['LF-3010', 16], ['LF-5040', 6]] },
        { store: 31, city: 'Hays, KS', lines: [['LF-1030', 'pallet'], ['LF-1060', 8]] },
      ],
    },
    {
      tu: 'SDHL 8842',
      carrier: 'Sandhill Lines',
      route: 'Nebraska',
      eta: 450,
      cutoff: 550,
      stops: [
        { store: 7, city: 'Lincoln, NE', lines: [['LF-2040', 'pallet'], ['LF-2030', 'shelf+4'], ['LF-5010', 5]] },
        { store: 44, city: 'Kearney, NE', lines: [['LF-1070', 6], ['LF-4010', 4]] },
      ],
    },
    {
      tu: 'PRAF 3317',
      carrier: 'Prairie Arrow Freight',
      route: 'Missouri',
      eta: 540,
      cutoff: 640,
      stops: [
        { store: 3, city: 'Columbia, MO', lines: [['LF-1050', 'pallet'], ['LF-1080', 'shelf+4'], ['LF-3020', 12]] },
        { store: 58, city: 'Springfield, MO', lines: [['LF-1060', 'pallet'], ['LF-5050', 4], ['LF-1040', 5]] },
      ],
    },
  ],
  THU: [],
  FRI: [
    {
      tu: 'SDHL 8850',
      carrier: 'Sandhill Lines',
      route: 'Southern Kansas',
      eta: 365,
      cutoff: 540,
      stops: [
        { store: 5, city: 'Wichita, KS', lines: [['LF-2010', 'pallet'], ['LF-3010', 20], ['LF-1050', 4]] },
        { store: 19, city: 'Dodge City, KS', lines: [['LF-3040', 12], ['LF-4010', 4], ['LF-2020', 5]] },
      ],
    },
    {
      tu: 'PRAF 3342',
      carrier: 'Prairie Arrow Freight',
      route: 'Oklahoma',
      eta: 500,
      cutoff: 705,
      stops: [
        { store: 26, city: 'Tulsa, OK', lines: [['LF-2010', 'pallet'], ['LF-2030', 'pallet'], ['LF-5040', 4]] },
        { store: 61, city: 'Oklahoma City, OK', rush: true, lines: [['LF-2010', 'pallet'], ['LF-3020', 24], ['LF-4010', 4]] },
      ],
    },
    {
      tu: 'SDHL 8861',
      carrier: 'Sandhill Lines',
      route: 'Omaha and Des Moines',
      eta: 600,
      cutoff: 810,
      stops: [
        { store: 9, city: 'Omaha, NE', lines: [['LF-2020', 'pallet'], ['LF-2040', 'shelf+4']] },
        { store: 72, city: 'Des Moines, IA', rush: true, lines: [['LF-2010', 'pallet'], ['LF-3010', 32], ['LF-2030', 6]] },
      ],
    },
  ],
};
