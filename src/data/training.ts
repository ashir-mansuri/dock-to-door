// The training before Monday: six short lessons and a quiz.
interface Lesson {
  title: string;
  text: Array<string>;
  terms: Array<[term: string, meaning: string]>;
}

export const LESSONS: Array<Lesson> = [
  {
    title: 'One building, two truths',
    text: [
      'A warehouse exists twice: once as shelves with goods, and once as records in the system. Nobody can sell, move or count well when the two disagree.',
      'Your most important habit this week is simple. When you confirm a task, enter what really happened, not what the system asked for.',
    ],
    terms: [
      ['Storage type', 'An area with one kind of storage, such as the high rack or the pick shelves'],
      ['Storage bin', 'One place in it. Bin 02-04-3 is aisle 02, stack 04, level 3'],
      ['Handling unit (HU)', 'A pallet or box with its own number on a label'],
    ],
  },
  {
    title: 'Goods come in',
    text: [
      'A supplier\'s trailer arrives with an inbound delivery that refers to our purchase order. You bring the trailer to a door, unload it and post the goods receipt.',
      'The system then finds a bin for every pallet and creates one warehouse task per pallet. The stock can be sold after the task is confirmed.',
    ],
    terms: [
      ['Goods receipt', 'The posting that books the delivery into stock'],
      ['Warehouse task', 'The order to move goods from one bin to another'],
      ['Warehouse order', 'A group of tasks for one person'],
      ['Detention', 'What a carrier charges when its trailer waits too long at our door'],
    ],
  },
  {
    title: 'When the floor disagrees',
    text: [
      'Sometimes the bin is taken or cases are missing. Don\'t confirm the task as planned. Change the entry and add an exception code that says why.',
      'The code decides who pays. A short delivery is the supplier\'s cost. Cases that broke in our hands are ours.',
    ],
    terms: [
      ['CHBD', 'Change destination bin: you used another bin'],
      ['DIFD', 'Difference for the delivery: the supplier sent too few'],
      ['DIFW', 'Difference for the warehouse: we lost or broke it'],
      ['BIDP and BIDF', 'Bin denial: the bin holds only a part of what you need, or you can take nothing'],
      ['CHBA', 'Change batch: you took another lot'],
    ],
  },
  {
    title: 'Goods go out',
    text: [
      'A customer order reaches the warehouse as an outbound delivery order. You put orders for one truck in a wave and release it, which creates the picking tasks.',
      'Then you pack loose cases, load the truck, post the goods issue and send it off. The customer measures if the goods came on time and in full.',
    ],
    terms: [
      ['Wave', 'Orders that are picked together'],
      ['Goods issue', 'The posting that takes the goods out of our stock'],
      ['OTIF', 'On time and in full: the share of cases that arrive as promised'],
    ],
  },
  {
    title: 'Which stock goes first',
    text: [
      'Old stock leaves before new stock. For goods without a date, the oldest receipt goes first (FIFO). For goods with a date, the lot that expires first goes first (FEFO).',
      'Full pallets come from the high rack. Single cases come from the pick shelves, which are refilled from the rack before they run empty.',
    ],
    terms: [
      ['Batch or lot', 'Goods made together, with one expiration date'],
      ['Replenishment', 'Moving cases from the rack to the pick shelf'],
      ['Shelf-life rule', 'The number of days a customer wants left on the date'],
    ],
  },
  {
    title: 'Count, compare, explain',
    text: [
      'Cycle counting checks a few bins each day instead of closing the building once a year. Important products are counted more often.',
      'You count without seeing the system quantity. When there is a gap, find its cause before you post it. A corrected number without a cause will be wrong again next week.',
    ],
    terms: [
      ['ABC class', 'A products bring the most sales and are counted most often'],
      ['Tolerance', 'A small gap you may accept. A bigger one needs a second count'],
      ['Difference analyzer', 'The screen where gaps wait until somebody explains and posts them'],
    ],
  },
];

interface Question {
  ask: string;
  answers: Array<string>;
  right: number;
  why: string;
}

/** Questions to answer correctly before the week can start */
export const PASS_MARK = 8;

export const QUESTIONS: Array<Question> = [
  { ask: 'The system asks you to put 48 cases in a bin. You count 46 on the pallet. What do you confirm?', answers: ['48, because the label says 48', '46, with an exception code', 'Nothing. You skip the task'], right: 1, why: 'The record must say what is on the shelf, and the code says why it differs.' },
  { ask: 'What does bin 03-02-1 mean?', answers: ['Aisle 03, stack 02, level 1', 'Storage type 03, product 02, pallet 1', 'Door 03, row 02, side 1'], right: 0, why: 'Bins are named aisle, stack, level, as on the rack label.' },
  { ask: 'Two cases fall off the forks and break. Which code is right?', answers: ['DIFD, so the supplier credits them', 'CHBD, because the stock changed', 'DIFW, because it happened in our warehouse'], right: 2, why: 'The supplier sent the right quantity. The loss is ours.' },
  { ask: 'When does the free time of a trailer end?', answers: ['Two hours after it arrives at a door', 'When the goods receipt is posted', 'At the end of the shift'], right: 0, why: 'The time runs from arrival at the door to departure from the door, so release empty trailers first.' },
  { ask: 'What creates the picking tasks for customer orders?', answers: ['Posting the goods issue', 'Releasing a wave', 'Loading the truck'], right: 1, why: 'The wave groups orders. Its release tells the system to find stock and create tasks.' },
  { ask: 'A shelf holds 7 cases, but the task asks for 10. What do you enter?', answers: ['10 cases, and tell the customer later', '0 cases with BIDF', '7 cases with BIDP'], right: 2, why: 'You take what is there. The system looks for the other 3 and blocks the bin until it is counted.' },
  { ask: 'Two lots of batteries are in stock. Which one ships first under FEFO?', answers: ['The lot that expires first', 'The lot that arrived last', 'The lot in the nearest bin'], right: 0, why: 'FEFO means first expired, first out. A customer\'s shelf-life rule can still rule a lot out.' },
  { ask: 'A truck has three stops. Which goods do you load first?', answers: ['Those for the first stop', 'Those for the last stop', 'The heaviest ones'], right: 1, why: 'The driver unloads from the back, so the first stop must be loaded last.' },
  { ask: 'Why don\'t you see the system quantity while you count?', answers: ['So that you count what is there, not what you expect', 'Because the system is offline during a count', 'To save time on the screen'], right: 0, why: 'This is a blind count. A known number is easy to "find".' },
  { ask: 'A count finds 20 cases too few. What do you do first?', answers: ['Order 20 cases', 'Change the number in the system', 'Look for the cause in the postings'], right: 2, why: 'A gap has a reason, such as a receipt that was posted twice. Without the reason it comes back.' },
];
