// The week at Larkfield Supply: who speaks, what they say, and the help each shift offers.
// All people and companies are fictional.
import type { Game } from '../engine/types.ts';
import type { Shift } from './trailers.ts';

interface Memo {
  from: string;
  role: string;
  text: Array<string>;
}

interface Step {
  text: string;
  why: string;
  code: string;
  done: (g: Game) => boolean;
}

interface ShiftStory {
  day: string;
  title: string;
  memos: Array<Memo>;
  goals: Array<string>;
  steps: Array<Step>;
  hints: Array<{ ask: string; answer: string }>;
}

const trailers = (g: Game, test: (t: Game['trailers'][number]) => boolean) => g.trailers.length > 0 && g.trailers.every((t) => test(t));

export const STORY: Record<Shift, ShiftStory> = {
  MON: {
    day: 'Monday',
    title: 'The first truck',
    memos: [
      {
        from: 'Dana Whitlock',
        role: 'General manager',
        text: [
          'Welcome to Larkfield Supply. We buy hardware, garden goods and storm supplies from American manufacturers and sell them to American stores. All of it passes through this building in Kansas City.',
          'Walt has looked after our stock for 22 years and retires on Friday. He keeps a lot in his head, so the system and the shelves don\'t always agree. On Wednesday our biggest customer, Hollis Farm & Home, starts ordering for 84 stores. By then I need records I can trust.',
          'Today is quiet: one trailer from Buckley Tool Works in Toledo. Take it from the gate to the rack.',
        ],
      },
      {
        from: 'Tasha Greene',
        role: 'Forklift operator',
        text: ['Count the pallet, not the label. The label only tells you what somebody meant to send.'],
      },
    ],
    goals: ['Receive one trailer with eight pallets', 'Put every pallet in the high rack', 'Record what really arrived'],
    steps: [
      { text: 'See what is due today', why: 'The inbound delivery lists what the supplier says is on the trailer. Look at its purchase order and items. Then choose "Wait for the trailer" above.', code: '/SCWM/PRDI', done: (g) => g.trailers.every((t) => g.minute >= t.eta) },
      { text: 'Check the trailer in at the gate', why: 'Select the trailer and post Arrival at Checkpoint.', code: '/SCWM/TU', done: (g) => trailers(g, (t) => t.status !== 'Planned') },
      { text: 'Bring it to a door', why: 'Choose a free door, then post Arrival at Door. The free time starts now.', code: '/SCWM/TU', done: (g) => trailers(g, (t) => t.docked !== null) },
      { text: 'Unload the pallets', why: 'Select all handling units and unload them. Compare each pallet with its label.', code: '/SCWM/UNLOAD', done: (g) => g.units.every((u) => u.state !== 'trailer') },
      { text: 'Post the goods receipt', why: 'This books the stock in. It stays "in putaway" and can\'t be sold yet.', code: '/SCWM/PRDI', done: (g) => g.deliveries.every((d) => d.receipt !== '') },
      { text: 'Send the empty trailer away', why: 'Post Departure from Door, then Departure from Checkpoint. That stops the detention clock.', code: '/SCWM/TU', done: (g) => trailers(g, (t) => t.status === 'Completed') },
      { text: 'Create the putaway tasks', why: 'The system finds an empty bin for every pallet and groups the tasks in a warehouse order.', code: '/SCWM/TODLV_I', done: (g) => g.units.every((u) => g.tasks.some((t) => t.hu === u.hu)) },
      { text: 'Put the pallets away', why: 'Scan each pallet and its bin, and enter the cases you count. One pallet is short: use exception code DIFD, because the supplier sent too few.', code: '/SCWM/RFUI', done: (g) => g.units.every((u) => u.state === 'stored') },
      { text: 'Check the result, then end the shift', why: 'Open Physical Stock in the monitor. The new pallets now show stock type F2, ready to sell.', code: '/SCWM/MON', done: () => false },
    ],
    hints: [],
  },
  TUE: {
    day: 'Tuesday',
    title: 'No room',
    memos: [
      {
        from: 'Marcus Bell',
        role: 'Receiving lead',
        text: [
          'Three trailers today, and the high rack is nearly full. Batteries come first, then tarps and straps, then generators and pumps.',
          'Carriers give us two free hours at a door. After that they charge $75 an hour, so send each trailer away as soon as it is empty.',
        ],
      },
      {
        from: 'Tasha Greene',
        role: 'Forklift operator',
        text: ['If you confirm from the paper list, read my notes first. I write down what really happened, not what the system asked for.'],
      },
      {
        from: 'Walt Jensen',
        role: 'Inventory control',
        text: ['Out of rack bins? Find two part pallets of the same product and put them together. I\'ve done it for 22 years.'],
      },
    ],
    goals: ['Receive three trailers with 22 pallets', 'Find room in a rack that is nearly full', 'Use the right exception code when something goes wrong'],
    steps: [],
    hints: [
      { ask: 'Where does each product go?', answer: 'The system decides by storage type. Tools and tarps go to empty bins in the high rack. Batteries and sealants go to dated stock, one lot per bin. Generators go to the bulk rows. Tarp clips go to their own fixed bin on the pick shelves.' },
      { ask: 'No empty bin was found. What now?', answer: 'Open /SCWM/ADPROD and look for one product that fills two rack bins with part pallets. Move one onto the other. Then create the missing tasks again.' },
      { ask: 'The bin already has a pallet in it', answer: 'Use another empty bin and enter exception code CHBD, change destination bin. If the system says the other bin is reserved or not empty, make room first.' },
      { ask: 'There are fewer cases than on the label', answer: 'Ask why. If the supplier sent too few, use DIFD: the delivery is corrected. If cases broke in our hands, use DIFW: the loss goes to the warehouse difference account.' },
      { ask: 'How do I avoid detention?', answer: 'The free time runs from arrival at the door to departure from the door. Unload, then send the trailer away before you put the pallets in their bins.' },
    ],
  },
  WED: {
    day: 'Wednesday',
    title: 'Hollis starts ordering',
    memos: [
      {
        from: 'Renee Castillo',
        role: 'Shipping lead',
        text: [
          'Six orders for Hollis stores, on three trucks. The trucks leave at 07:45, 09:10 and 10:40. A truck that leaves late makes every order on it late.',
          'Hollis measures two things: 90% of the cases on time and 95% of the cases in full. If we miss a goal, they charge us 3% of the goods\' cost on the cases that missed it.',
          'The way out of the building is always the same: wave, pick, pack, load, goods issue, departure. Load the last stop first, because the driver unloads from the back.',
        ],
      },
      {
        from: 'Tasha Greene',
        role: 'Forklift operator',
        text: ['A rack beam in one aisle is bent, so I can\'t reach one of the bins. You will find out which one when the system sends me there.'],
      },
      {
        from: 'Walt Jensen',
        role: 'Inventory control',
        text: ['Never tell the system you picked ten when there were seven. The customer counts too.'],
      },
    ],
    goals: ['Ship six orders on three trucks, complete and on time', 'Refill the pick shelves before they run empty', 'Report every bin that holds less than the system says'],
    steps: [],
    hints: [
      { ask: 'Where do I start?', answer: 'Open /SCWM/PRDO and see what the first truck needs. Then create one wave for its orders in /SCWM/WAVE and release it. That makes the picking tasks.' },
      { ask: 'Single cases come from the high rack', answer: 'The pick shelf is too empty, so the forklift must go to the rack twice for a few cases. Open /SCWM/REPL before you release the wave and refill the shelves that the orders need.' },
      { ask: 'There are fewer cases in the bin than I need', answer: 'Enter what you really took and exception code BIDP, bin denial for a part. The system blocks the bin until it is counted, and creates a new task for the rest.' },
      { ask: 'Tasha can\'t reach the bin', answer: 'Enter 0 and exception code BIDF, full bin denial. The system finds the next pallet.' },
      { ask: 'The truck can\'t leave its door', answer: 'Every order on it needs a goods issue first. Pack loose cases in /SCWM/PACK, load all handling units in /SCWM/LOAD, then post the goods issue in /SCWM/PRDO.' },
      { ask: 'What if I can\'t find all the cases?', answer: 'You can release the same wave again after a replenishment. If the time is up, tick "Allow delivery split" and ship short. Late can cost more than short.' },
    ],
  },
  THU: {
    day: 'Thursday',
    title: 'The count',
    memos: [
      {
        from: 'Dana Whitlock',
        role: 'General manager',
        text: [
          'No trucks today. I want to know why our records are wrong, not only that they are wrong. If you just correct the number, the same mistake comes back next week.',
          'You can post gaps up to $500 a product yourself. Above that, write me one sentence that explains it.',
        ],
      },
      {
        from: 'Walt Jensen',
        role: 'Inventory control',
        text: [
          'We count A products every 5 workdays, B products every 20 and C products every 60. The system knows which bins are due. Also count every bin that somebody found taken or short this week.',
          'Count without looking at the system quantity. If you know the number you want, you will find it.',
        ],
      },
    ],
    goals: ['Count every bin that is due', 'Count the bins that were blocked this week', 'Give every gap its real cause'],
    steps: [],
    hints: [
      { ask: 'In which order do I work?', answer: 'Create the documents in /SCWM/PI_CC_CREATE. Count in /SCWM/PI_COUNT. Post the counts in /SCWM/PI_PROCESS. Then explain the gaps in /SCWM/DIFF_ANALYZER.' },
      { ask: 'Which other bins should I count?', answer: 'The cycle count only knows bins with stock. A bin that is empty in the system can still hold a pallet. Open /SCWM/PI_CREATE and look for bins with a putaway block.' },
      { ask: 'Why must I count some bins twice?', answer: 'The gap is above 2% of the quantity or $100. A second count makes sure that the first one was not a mistake.' },
      { ask: 'How do I find the cause of a gap?', answer: 'Read the postings for the bin in the difference analyzer. Compare the size of the gap with them. Is it a whole receipt? The quantity times the units in a case? Are two digits swapped? Does another bin have the opposite gap?' },
    ],
  },
  FRI: {
    day: 'Friday',
    title: 'The storm order',
    memos: [
      {
        from: 'Dana Whitlock',
        role: 'General manager',
        text: [
          'A line of storms will cross Oklahoma, Kansas and Nebraska this weekend. Hollis needs tarps, batteries and generators in the stores tonight, and more orders may come in during the morning.',
          'Two trailers from our suppliers and three trucks for Hollis share the building today. It is Walt\'s last day, so this one is yours.',
        ],
      },
      {
        from: 'Renee Castillo',
        role: 'Shipping lead',
        text: [
          'The trucks leave at 09:00, 11:45 and 13:30.',
          'Hollis takes batteries and sealant only with 90 days or more left on the date. The system doesn\'t know that rule. It always proposes the oldest lot.',
        ],
      },
      {
        from: 'Walt Jensen',
        role: 'Inventory control',
        text: ['You don\'t need me any more. Trust the shelf, then make the screen agree with it.'],
      },
    ],
    goals: ['Ship every storm order complete and on time', 'Receive two trailers without blocking the building', 'Leave no gap between the system and the shelf'],
    steps: [],
    hints: [],
  },
};

/** What Dana says at the end of the week */
export const farewell = (total: number) =>
  total >= 85
    ? 'Walt read your numbers twice and then gave me his keys. The building is in good hands.'
    : total >= 60
      ? 'You got us through the week. Look at the parts below their maximum, because each one is a habit you can fix.'
      : 'It was a hard week. The parts below show where the system and the shelf went separate ways. Play it again with the same class number and compare.';
