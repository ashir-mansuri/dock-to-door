// The running game, shared by every screen and saved in this browser.
import { createContext, use, useEffect, useEffectEvent, useState } from 'react';
import { mistake } from './data/exercises.ts';
import type { Exercise } from './data/exercises.ts';
import { act, newGame } from './engine/index.ts';
import type { Action, Game, Message } from './engine/types.ts';

const KEY = 'dock-to-door';
const TRAINED = 'dock-to-door-trained';
const EXERCISED = 'dock-to-door-exercises';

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

/** As in SAP, opening another transaction clears the message bar */
function useCleared(clear: () => void) {
  const changed = useEffectEvent(clear);
  useEffect(() => {
    const listen = () => changed();
    window.addEventListener('hashchange', listen);

    return () => window.removeEventListener('hashchange', listen);
  }, []);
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

  useCleared(() => setGame((old) => old && { ...old, message: null }));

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

interface Practice {
  exercise: Exercise;
  game: Game;
  /** Steps that are finished. A finished step stays finished. */
  at: number;
  /** Counts the attempts, so that every new one starts with empty screens */
  attempt: number;
}

/** Move past every step that the postings already show */
function advance({ exercise, game, at, attempt }: Practice): Practice {
  let next = at;

  while (exercise.steps.at(next)?.done?.(game)) {
    next += 1;
  }

  return { exercise, game, at: next, attempt };
}

const finished = (p: Practice) => p.at === p.exercise.steps.length && mistake(p.exercise, p.game) === '';

/** An exercise in its own warehouse, and the list of finished ones */
export function usePractice() {
  // shortcut: a reload ends the running exercise, save it like the week if exercises get longer than a few minutes
  const [practice, setPractice] = useState<Practice | null>(null);

  const [done, setDone] = useState<Array<string>>(() => {
    try {
      return (localStorage.getItem(EXERCISED) ?? '').split(' ').filter(Boolean);
    } catch {
      return [];
    }
  });

  useCleared(() => setPractice((old) => old && { ...old, game: { ...old.game, message: null } }));

  const update = (next: Practice) => {
    setPractice(next);

    if (finished(next) && !done.includes(next.exercise.id)) {
      const all = [...done, next.exercise.id];
      setDone(all);

      try {
        localStorage.setItem(EXERCISED, all.join(' '));
      } catch {
        // The list is empty again on the next visit
      }
    }
  };

  const send = (a: Action) => {
    if (!practice) {
      return null;
    }

    const game = act(practice.game, a);
    update(advance({ ...practice, game }));

    return game.message;
  };

  return {
    practice,
    done,
    send,
    start: (exercise: Exercise) => setPractice({ exercise, game: exercise.prepare(), at: 0, attempt: (practice?.attempt ?? 0) + 1 }),
    /** For a step where the student only looks */
    next: () => practice && update(advance({ ...practice, at: practice.at + 1 })),
    stop: () => setPractice(null),
  };
}

export const PlayContext = createContext<Play | null>(null);

export function useGame(): Play {
  const play = use(PlayContext);

  if (!play) {
    throw new Error('useGame needs a PlayContext');
  }

  return play;
}
