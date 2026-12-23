// The launchpad: one entry per screen, with the SAP transaction it is modelled on.
import { dueBins } from '../engine/counting.ts';
import { canShip, unpicked } from '../engine/outbound.ts';
import type { Game } from '../engine/types.ts';
import { SHIFTS } from './trailers.ts';
import type { Shift } from './trailers.ts';

/** Groups open on the day they are first needed, so Monday isn't crowded */
const GROUPS: Array<{ name: string; from: Shift }> = [
  { name: 'Receiving', from: 'MON' },
  { name: 'Shipping', from: 'WED' },
  { name: 'Counting', from: 'THU' },
  { name: 'Warehouse Tasks', from: 'MON' },
  { name: 'Stock and Monitoring', from: 'MON' },
];

export interface App {
  code: string;
  title: string;
  subtitle: string;
  group: string;
  /** A tile shows a live number, or an icon when there is nothing to count */
  icon?: 'swap' | 'box' | 'chart' | 'refill';
  count?: (g: Game) => { value: number; label: string };
}

const openTasks = (g: Game) => ({ value: g.tasks.filter((t) => t.open).length, label: 'open warehouse tasks' });

export const APPS: Array<App> = [
  { code: '/SCWM/PRDI', title: 'Maintain Inbound Delivery', subtitle: 'What is due, goods receipt', group: 'Receiving', count: (g) => ({ value: g.deliveries.filter((d) => !d.receipt).length, label: 'without goods receipt' }) },
  { code: '/SCWM/TU', title: 'Process Transportation Unit', subtitle: 'Gate, doors, departure', group: 'Receiving', count: (g) => ({ value: g.trailers.filter((t) => t.status !== 'Completed').length, label: 'due or on site' }) },
  { code: '/SCWM/UNLOAD', title: 'Unload', subtitle: 'Pallets from trailer to dock', group: 'Receiving', count: (g) => ({ value: g.units.filter((u) => u.state === 'trailer').length, label: 'pallets still on trailers' }) },
  { code: '/SCWM/DCONS', title: 'Deconsolidation', subtitle: 'Split a mixed pallet', group: 'Receiving', count: (g) => ({ value: new Set(g.units.flatMap((u) => (u.pallet && u.state === 'dock' ? [u.pallet] : []))).size, label: 'mixed pallets on the dock' }) },
  { code: '/SCWM/TODLV_I', title: 'Putaway for Inbound Delivery', subtitle: 'Create warehouse tasks', group: 'Receiving', count: (g) => ({ value: g.units.filter((u) => u.state === 'dock' && !g.tasks.some((t) => t.hu === u.hu)).length, label: 'pallets without a task' }) },
  { code: '/SCWM/PRDO', title: 'Maintain Outbound Delivery Order', subtitle: 'Orders and goods issue', group: 'Shipping', count: (g) => ({ value: g.orders.filter((o) => canShip(g, o)).length, label: 'without goods issue' }) },
  { code: '/SCWM/WAVE', title: 'Wave Management', subtitle: 'Group orders, create picks', group: 'Shipping', count: (g) => ({ value: g.orders.filter((o) => canShip(g, o) && unpicked(g, o) > 0).length, label: 'orders to pick' }) },
  { code: '/SCWM/REPL', title: 'Schedule Replenishment', subtitle: 'Refill the pick shelves', group: 'Shipping', icon: 'refill' },
  { code: '/SCWM/PACK', title: 'Work Center: Packing', subtitle: 'Loose cases onto a pallet', group: 'Shipping', count: (g) => ({ value: g.picks.filter((p) => p.hu === '').length, label: 'picks to pack' }) },
  { code: '/SCWM/LOAD', title: 'Load', subtitle: 'Pallets from dock to truck', group: 'Shipping', count: (g) => ({ value: new Set(g.picks.flatMap((p) => (p.hu && !p.loaded ? [p.hu] : []))).size, label: 'pallets staged' }) },
  { code: '/SCWM/PI_CC_CREATE', title: 'Create Cycle Counting Documents', subtitle: 'Bins whose count is due', group: 'Counting', count: (g) => ({ value: dueBins(g).length, label: 'bins due' }) },
  { code: '/SCWM/PI_CREATE', title: 'Create Physical Inventory Document', subtitle: 'Any bin you want to check', group: 'Counting', icon: 'box' },
  { code: '/SCWM/PI_COUNT', title: 'Count Physical Inventory', subtitle: 'Go to the bin and count', group: 'Counting', count: (g) => ({ value: g.counts.filter((c) => c.status === 'Active' || c.status === 'Recount').length, label: 'bins to count' }) },
  { code: '/SCWM/PI_PROCESS', title: 'Process Physical Inventory', subtitle: 'Compare and post counts', group: 'Counting', count: (g) => ({ value: g.counts.filter((c) => c.status === 'Counted').length, label: 'counts to post' }) },
  { code: '/SCWM/DIFF_ANALYZER', title: 'Difference Analyzer', subtitle: 'Explain gaps, post them', group: 'Counting', count: (g) => ({ value: g.differences.filter((d) => !d.posted).length, label: 'gaps to explain' }) },
  { code: '/SCWM/RFUI', title: 'Log On to RF Environment', subtitle: 'Handheld scanner on the floor', group: 'Warehouse Tasks', count: openTasks },
  { code: '/SCWM/TO_CONF', title: 'Confirm Warehouse Task', subtitle: 'From the paper list, at a desk', group: 'Warehouse Tasks', count: openTasks },
  { code: '/SCWM/ADPROD', title: 'Move Product', subtitle: 'Bin to bin, without a delivery', group: 'Warehouse Tasks', icon: 'swap' },
  { code: '/SCWM/LS03', title: 'Display Storage Bin', subtitle: 'What a bin should hold', group: 'Stock and Monitoring', icon: 'box' },
  { code: '/SCWM/MON', title: 'Warehouse Management Monitor', subtitle: 'Every document, task and bin', group: 'Stock and Monitoring', icon: 'chart' },
];

export const openGroups = (shift: Shift) => GROUPS.filter((group) => SHIFTS.indexOf(group.from) <= SHIFTS.indexOf(shift));

/** Screens whose title, code or description match. A code also works with /n in front, as in SAP. */
export function findApps(text: string, shift: Shift): Array<App> {
  const query = text.trim().toLowerCase().replace(/^\/n(?=\/)/, '');
  const open = new Set(openGroups(shift).map((group) => group.name));

  return query ? APPS.filter((a) => open.has(a.group) && `${a.code} ${a.title} ${a.subtitle}`.toLowerCase().includes(query)) : [];
}
