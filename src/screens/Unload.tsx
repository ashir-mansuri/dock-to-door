import { useState } from 'react';
import { product } from '../data/warehouse.ts';
import { PalletPicture } from '../floor.tsx';
import { Button, Grid, Panel, StatusBadge, Transaction } from '../ui.tsx';
import { useGame } from '../useGame.ts';

/** /SCWM/UNLOAD */
export function UnloadScreen() {
  const { g, send } = useGame();
  const [chosen, setChosen] = useState<Array<string>>([]);
  const atDoor = new Set(g.trailers.flatMap((t) => (t.docked !== null && t.left === null ? [t.id] : [])));
  const here = new Set(g.deliveries.flatMap((d) => (atDoor.has(d.tu) ? [d.id] : [])));
  const units = g.units.filter((u) => here.has(u.delivery));
  const dock = g.units.filter((u) => u.state === 'dock');

  return (
    <Transaction
      title="Unload"
      code="/SCWM/UNLOAD"
      tools={
        <Button
          primary
          onClick={() => {
            send({ type: 'unload', units: chosen });
            setChosen([]);
          }}
        >
          Unload
        </Button>
      }
    >
      <Panel title="Handling Units on Trailers at a Door">
        <Grid
          label="Handling units to unload"
          rows={units}
          id={(u) => u.hu}
          selected={chosen}
          onSelect={setChosen}
          many
          empty="No trailer is at a door. Bring one in with /SCWM/TU"
          columns={[
            { head: 'Handling Unit', cell: (u) => <span className="tabular">{u.hu}</span> },
            { head: 'Inbound Delivery', cell: (u) => <span className="tabular">{u.delivery}</span> },
            { head: 'Product', cell: (u) => u.product },
            { head: 'Description', cell: (u) => product(u.product).name },
            { head: 'Quantity', right: true, cell: (u) => `${u.qty} CS` },
            { head: 'On Mixed Pallet', cell: (u) => <span className="tabular">{u.pallet}</span> },
            { head: 'Unloading', cell: (u) => <StatusBadge value={u.state === 'trailer' ? 'Not Started' : 'Completed'} /> },
          ]}
        />
      </Panel>
      {dock.length > 0 && (
        <Panel title="On the dock">
          <p className="mb-3 text-[13px] text-muted">Count each pallet and compare it with its label.</p>
          <ul className="flex flex-wrap gap-x-8 gap-y-5">
            {dock.map((u) => (
              <li key={u.hu}>
                <div className="tabular mb-1 text-[12px] text-ink-2">
                  {u.hu}
                  <br />
                  Label: {u.qty} CS {u.product}
                </div>
                <PalletPicture qty={u.actual} layer={product(u.product).layer} />
              </li>
            ))}
          </ul>
        </Panel>
      )}
    </Transaction>
  );
}

/** /SCWM/DCONS */
export function DeconsolidateScreen() {
  const { g, send } = useGame();
  const [chosen, setChosen] = useState('');
  const units = g.units.filter((u) => u.pallet !== '' && u.state === 'dock');
  const pallets = [...new Set(units.map((u) => u.pallet))];
  const pallet = pallets.includes(chosen) ? chosen : (pallets.at(0) ?? '');

  return (
    <Transaction title="Deconsolidation" code="/SCWM/DCONS" tools={<Button primary onClick={() => send({ type: 'deconsolidate', pallet })}>Split into Handling Units</Button>}>
      <Panel title="Mixed Pallets on the Dock">
        <Grid
          label="Mixed pallets"
          rows={pallets}
          id={(p) => p}
          selected={[pallet]}
          onSelect={([id]) => setChosen(id)}
          empty="No mixed pallet is waiting on the dock"
          columns={[
            { head: 'Mixed Pallet', cell: (p) => <span className="tabular">{p}</span> },
            { head: 'Products', right: true, cell: (p) => units.filter((u) => u.pallet === p).length },
          ]}
        />
      </Panel>
      {pallet && (
        <Panel title={`New Handling Units from ${pallet}`}>
          <Grid
            label="New handling units"
            rows={units.filter((u) => u.pallet === pallet)}
            id={(u) => u.hu}
            empty=""
            columns={[
              { head: 'Handling Unit', cell: (u) => <span className="tabular">{u.hu}</span> },
              { head: 'Product', cell: (u) => u.product },
              { head: 'Description', cell: (u) => product(u.product).name },
              { head: 'Quantity', right: true, cell: (u) => `${u.qty} CS` },
            ]}
          />
        </Panel>
      )}
    </Transaction>
  );
}
