import { useState } from 'react';
import { AREAS, product } from '../data/warehouse.ts';
import { Button, Grid, Panel, StatusBadge, Transaction } from '../ui.tsx';
import { useGame } from '../useGame.ts';

/** /SCWM/TODLV_I */
export function CreateTasksScreen({ open }: { open: (code: string) => void }) {
  const { g, send } = useGame();
  const [chosen, setChosen] = useState<Array<string>>([]);
  const waiting = g.units.filter((u) => u.state === 'dock' && !g.tasks.some((t) => t.hu === u.hu));
  const tasks = g.tasks.filter((t) => t.process === '1010').toReversed();

  return (
    <Transaction
      title="Create Warehouse Task: Putaway for Inbound Delivery"
      code="/SCWM/TODLV_I"
      tools={
        <>
          <Button
            primary
            onClick={() => {
              send({ type: 'createTasks', units: chosen });
              setChosen([]);
            }}
          >
            Create + Save
          </Button>
          <Button onClick={() => open('/SCWM/RFUI')}>Confirm with Scanner</Button>
          <Button onClick={() => open('/SCWM/TO_CONF')}>Confirm from Paper List</Button>
        </>
      }
    >
      <Panel title="Open Warehouse Requests">
        <Grid
          label="Handling units without a task"
          rows={waiting}
          id={(u) => u.hu}
          selected={chosen}
          onSelect={setChosen}
          many
          empty="No unloaded handling units are waiting for a task"
          columns={[
            { head: 'Handling Unit', cell: (u) => <span className="tabular">{u.hu}</span> },
            { head: 'Inbound Delivery', cell: (u) => <span className="tabular">{u.delivery}</span> },
            { head: 'Product', cell: (u) => u.product },
            { head: 'Description', cell: (u) => product(u.product).name },
            { head: 'Quantity', right: true, cell: (u) => `${u.qty} CS` },
            { head: 'On Mixed Pallet', cell: (u) => <span className="tabular">{u.pallet}</span> },
            { head: 'Storage Type', cell: (u) => `${product(u.product).area} ${AREAS[product(u.product).area].name}` },
            { head: 'Putaway Rule', cell: (u) => AREAS[product(u.product).area].rule },
          ]}
        />
      </Panel>
      <Panel title="Warehouse Tasks">
        <Grid
          label="Warehouse tasks"
          rows={tasks}
          id={(t) => t.id}
          empty="No warehouse tasks yet"
          columns={[
            { head: 'Warehouse Task', cell: (t) => <span className="tabular">{t.id}</span> },
            { head: 'Warehouse Order', cell: (t) => <span className="tabular">{t.order}</span> },
            { head: 'WPT', cell: (t) => t.process },
            { head: 'Source HU', cell: (t) => <span className="tabular">{t.hu}</span> },
            { head: 'Product', cell: (t) => t.product },
            { head: 'Quantity', right: true, cell: (t) => `${t.qty} CS` },
            { head: 'Source Bin', cell: (t) => t.from },
            { head: 'Dest. Bin', cell: (t) => <strong>{t.to}</strong> },
            { head: 'Status', cell: (t) => <StatusBadge value={t.open ? 'Not Started' : 'Completed'} /> },
          ]}
        />
      </Panel>
    </Transaction>
  );
}
