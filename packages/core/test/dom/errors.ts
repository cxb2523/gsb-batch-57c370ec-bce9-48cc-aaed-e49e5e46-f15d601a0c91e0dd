import { onTestFinished, vi } from 'vitest';

type Listener = (e: { message: string }) => void;
type Jsdom = { virtualConsole: { on(e: string, f: Listener): void; off(e: string, f: Listener): void } };

/** What reaches console.error, and what jsdom reports to its own virtual console, such as an unimplemented getContext. */
export function errors(dom = (globalThis as { jsdom?: Jsdom }).jsdom) {
  const seen: string[] = [];
  const spy = vi.spyOn(console, 'error').mockImplementation((...a) => void seen.push(String(a[0])));
  const heard: Listener = e => void seen.push(e.message);
  dom?.virtualConsole.on('jsdomError', heard);
  onTestFinished(() => {
    spy.mockRestore();
    dom?.virtualConsole.off('jsdomError', heard);
  });
  return seen;
}
