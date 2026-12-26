/** Wraps what React does not watch over: touches, scrolling, timers and listeners. */
export type Guard = <A extends unknown[]>(work: (...args: A) => void) => (...args: A) => void;

export const unguarded: Guard = (work) => work;

export const guardWith =
  (fail: (error: unknown) => void): Guard =>
  (work) =>
  (...args) => {
    try {
      work(...args);
    } catch (error) {
      fail(error);
    }
  };
