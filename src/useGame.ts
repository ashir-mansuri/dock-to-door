// The running game, shared by every screen and saved in this browser.
import { createContext, use, useEffect, useState } from 'react';
import { act, newGame } from './engine/index.ts';
import type { Action, Game, Message } from './engine/types.ts';

const KEY = 'dock-to-door';
const TRAINED = 'dock-to-door-trained';

/** Only this app writes the save, so its version is enough to recognise it */
function isSave(saved: unknown): saved is Game {
  // oxlint-disable-next-line @nkzw/no-instanceof -- JSON.parse makes a plain object of this page, so this is safe
  return saved instanceof Object && 'version' in saved && saved.version === 2;
}

function load(): Game | null {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? 'null');

    return isSave(saved) ? saved : null;
  } catch {
    return null;
  }
}

interface Play {
  g: Game;
  /** Run an action and return the message the system answers with */
  send: (a: Action) => Message | null;
}

export function useSavedGame() {
  const [game, setGame] = useState(load);
  useEffect(() => {
    try {
      if (game) {
        localStorage.setItem(KEY, JSON.stringify(game));
      }
    } catch {
      // Storage is full or blocked: the game still works, it just isn't saved
    }
  }, [game]);

  // As in SAP, opening another transaction clears the message bar
  useEffect(() => {
    const clear = () => setGame((old) => old && { ...old, message: null });
    window.addEventListener('hashchange', clear);

    return () => window.removeEventListener('hashchange', clear);
  }, []);

  const send = (a: Action) => {
    if (!game) {
      return null;
    }

    const next = act(game, a);
    setGame(next);

    return next.message;
  };

  return { game, send, restart: (seed: number, student: string) => setGame(newGame(seed, student)) };
}

/** Whether the quiz was passed in this browser */
export function useTrained(): [boolean, () => void] {
  const [trained, setTrained] = useState(() => {
    try {
      return localStorage.getItem(TRAINED) === 'yes';
    } catch {
      return false;
    }
  });

  const pass = () => {
    setTrained(true);

    try {
      localStorage.setItem(TRAINED, 'yes');
    } catch {
      // The quiz comes again on the next visit
    }
  };

  return [trained, pass];
}

export const PlayContext = createContext<Play | null>(null);

export function useGame(): Play {
  const play = use(PlayContext);

  if (!play) {
    throw new Error('useGame needs a PlayContext');
  }

  return play;
}
