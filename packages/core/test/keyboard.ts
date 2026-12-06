import { userEvent } from 'vitest/browser';

export const said = (el: HTMLElement) =>
  [...el.querySelector('[aria-live]')!.children].map(e => e.textContent);
export const groupOf = (el: HTMLElement) => el.querySelector<HTMLElement>('[role=group]')!;
/** The button table() adds. */
export const viewData = (el: HTMLElement) => el.querySelector<HTMLButtonElement>('button[aria-expanded]')!;
/** The table table() shows, or null while it is closed. */
export function dataOf(el: HTMLElement) {
  const t = el.querySelector('table');
  if (!t || t.closest('[hidden]')) return null;
  const text = (row: HTMLTableRowElement) => [...row.cells].map(c => c.textContent);
  return {
    caption: t.caption?.textContent,
    head: text(t.tHead!.rows[0]!),
    body: [...t.tBodies[0]!.rows].map(text),
  };
}

/** Presses keys as the user does, and whether the last one's default was prevented. */
export async function keys(...pressed: string[]) {
  let prevented = false;
  const seen = (e: KeyboardEvent) => void (prevented = e.defaultPrevented);
  document.addEventListener('keydown', seen);
  try {
    await userEvent.keyboard(pressed.join(''));
  } finally {
    document.removeEventListener('keydown', seen);
  }
  return prevented;
}
