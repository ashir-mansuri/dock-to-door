// Every code a student meets, with its meaning, for the lookup and the exception lists.
import type { ExceptionCode, Task } from '../engine/types.ts';
import { APPS } from './apps.ts';
import { AREAS } from './warehouse.ts';

interface ExceptionEntry {
  code: ExceptionCode;
  text: string;
  /** When to use it, and what the system does then */
  use: string;
  processes: Array<Task['process']>;
}

export const EXCEPTIONS: Array<ExceptionEntry> = [
  { code: '', text: 'None', use: '', processes: ['1010', '2010', '3010'] },
  { code: 'CHBD', text: 'Change Destination Bin', use: 'Putaway: the bin is taken, so you used another one. The first bin gets a putaway block until it is counted.', processes: ['1010'] },
  { code: 'DIFD', text: 'Difference as Charges for Inbound Delivery', use: 'Putaway: the supplier sent too few. The delivery and its goods receipt are reduced, and the supplier isn\'t paid for the missing cases.', processes: ['1010'] },
  { code: 'DIFW', text: 'Difference as Charges for Warehouse', use: 'Putaway: cases were lost or broken in our building. The loss goes to the difference analyzer and we pay for it.', processes: ['1010'] },
  { code: 'BIDP', text: 'Bin Denial (Quantity Zero or Partial)', use: 'Picking: the bin holds less than the task asks for. Enter what you took. The system looks for the rest and blocks the bin for picking until it is counted.', processes: ['2010', '3010'] },
  { code: 'BIDF', text: 'Bin Denial (Full)', use: 'Picking: you can\'t take anything, because the bin is empty or can\'t be reached. The quantity is 0. The system looks for other stock and blocks the bin for picking.', processes: ['2010', '3010'] },
  { code: 'CHBA', text: 'Change Batch', use: 'Picking: you took another lot than the one in the task. Scan the bin of that lot and enter the full quantity.', processes: ['2010'] },
];

export interface CodeEntry {
  code: string;
  name: string;
  text: string;
  kind: 'Transaction' | 'Exception code' | 'Scanner menu' | 'Process type' | 'Stock type' | 'Storage type' | 'Zone or door' | 'Short form';
}

/** SAP Fiori apps that do a similar job in S/4HANA, where SAP's own pages name one */
const FIORI: Record<string, string> = {
  '/SCWM/PRDI': 'Change Inbound Deliveries',
  '/SCWM/PRDO': 'Run Outbound Process - Deliveries',
  '/SCWM/PACK': 'Pack Outbound Deliveries',
  '/SCWM/TO_CONF': 'Process Warehouse Tasks',
  '/SCWM/PI_COUNT': 'Count Physical Inventory',
};

const entries = (kind: CodeEntry['kind'], rows: Array<[code: string, name: string, text: string]>): Array<CodeEntry> => rows.map(([code, name, text]) => ({ code, name, text, kind }));

export const CODES: Array<CodeEntry> = [
  ...entries('Transaction', APPS.map((a) => [a.code, a.title, `${a.subtitle}.${FIORI[a.code] ? ` Similar SAP Fiori app: ${FIORI[a.code]}.` : ''}`])),
  ...entries('Exception code', EXCEPTIONS.flatMap((x) => (x.code ? [[x.code, x.text, x.use]] : []))),
  ...entries('Scanner menu', [
    ['03, 03, 01', 'Putaway by HU', 'Inbound Processes, Putaway, Putaway by HU. Scan the pallet, then the bin.'],
    ['04, 01, 04', 'Picking by WO', 'Outbound Processes, Picking, Picking by WO. Scan the warehouse order, then the bin. Replenishment works the same way.'],
  ]),
  ...entries('Process type', [
    ['1010', 'Putaway', 'From the dock to a bin'],
    ['2010', 'Stock removal', 'From a bin to packing or to the dock, for a customer order'],
    ['3010', 'Replenishment', 'From the high rack to a pick shelf'],
    ['9999', 'Supervisor', 'A move without a delivery, made with /SCWM/ADPROD and confirmed at once'],
  ]),
  ...entries('Stock type', [
    ['F1', 'In putaway', 'Received, but still on the dock. It can\'t be sold yet'],
    ['F2', 'Warehouse', 'In its bin and free to sell'],
  ]),
  ...entries('Storage type', Object.entries(AREAS).map(([id, a]) => [id, a.name, `${a.rule}. ${a.hint}. The number is set by each company`])),
  ...entries('Zone or door', [
    ['GR-ZONE', 'Goods receipt zone', 'Where pallets wait after unloading'],
    ['GI-ZONE', 'Goods issue zone', 'Where pallets wait before loading'],
    ['PACK', 'Packing work center', 'Where loose cases are packed onto one pallet for each store'],
    ['DI01 to DI04', 'Inbound doors', 'For trailers from suppliers'],
    ['DO05 to DO08', 'Outbound doors', 'For trucks to customers'],
  ]),
  ...entries('Short form', [
    ['HU', 'Handling unit', 'A pallet or box with its own number on a label'],
    ['WT', 'Warehouse task', 'The order to move one item from one bin to another'],
    ['WO', 'Warehouse order', 'A group of tasks for one person'],
    ['WPT', 'Warehouse process type', 'Says what kind of movement a task is, such as putaway'],
    ['TU', 'Transportation unit', 'A trailer or truck'],
    ['PO', 'Purchase order', 'What we ordered from the supplier'],
    ['RF', 'Radio frequency', 'The scanner and its small screens'],
    ['CS', 'Case', 'The unit that every quantity in the game is counted in'],
    ['FIFO', 'First in, first out', 'The oldest receipt leaves first. For goods without a date'],
    ['FEFO', 'First expired, first out', 'The lot that expires first leaves first. For goods with a date'],
    ['SLED/BBD', 'Shelf life expiration date or best before date', 'The date printed on the lot'],
    ['OTIF', 'On time and in full', 'The share of cases that arrive as promised'],
    ['ABC', 'Counting class', 'A products are counted every 5 workdays, B every 20 and C every 60'],
  ]),
];

export const findCodes = (text: string): Array<CodeEntry> => {
  const query = text.trim().toLowerCase().replace(/^\/n(?=\/)/, '');

  return CODES.filter((c) => `${c.code} ${c.name} ${c.text} ${c.kind}`.toLowerCase().includes(query));
};
