/** Lets a form that opened "add new" receive the new record when it is saved. */
let waiting: ((id: string) => void) | null = null;
export const onceCreated = (fn: (id: string) => void) => { waiting = fn; };
export function announceCreated(id: string) { waiting?.(id); waiting = null; }
export const forgetCreated = () => { waiting = null; };
