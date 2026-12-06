import { a11y } from '../features/a11y.js';
import { table } from '../features/table.js';
import { tooltip, type TooltipOptions } from '../features/tooltip.js';
import type { Options } from '../types.js';
import { create, PASSED, type Built, type EasyChart } from './controller.js';
import type { Base } from './types.js';

export type Mount<P> = (el: HTMLElement, props: P) => EasyChart<P>;
export type PlotOptions = Omit<Options, 'theme'> &
  Pick<Base, 'theme'> & {
    /**
     * A tooltip at the pointer, as `use: [tooltip(tip)]` gives, reading this text. A new tip of the same mode is read
     * from then on and keeps the chart; give it here or in `use`, not both, which installs it twice.
     */
    tooltip?: TooltipOptions;
    /**
     * Keyboard and screen-reader access, as `use: [a11y(tip)]` gives, reading this tooltip text. A new tip of the same
     * mode is read from then on and keeps the chart; give it here or in `use`, not both, which installs it twice.
     */
    a11y?: TooltipOptions;
    /**
     * A "View data" button, as `use: [table(tip, { label, x })]` gives, from this tooltip text or `{ tip, label, x }`.
     * A new tip of the same mode is read from then on and keeps the chart; give it here or in `use`, not both.
     */
    table?: TooltipOptions | { tip: TooltipOptions; label?: string; x?: string };
  };

type Ref = { current?: TooltipOptions };
type Mode<M> = Extract<TooltipOptions, { mode: M }>;
/** Text of the mode the tip has now, whose formatters call the tip the ref holds when they run. */
const current = (ref: Ref): TooltipOptions => {
  const tip = <M>() => ref.current as Mode<M>;
  return ref.current!.mode === 'x'
    ? {
        mode: 'x',
        title: x => tip<'x'>().title(x),
        value: (y, axis, label) => tip<'x'>().value(y, axis, label),
        snap: x => tip<'x'>().snap?.(x) ?? x,
      }
    : { mode: 'nearest', text: (label, x, y, row) => tip<'nearest'>().text(label, x, y, row) };
};

/** plot() behind the easy charts' controller: an update sends the core only the options that changed. */
export const mount: Mount<PlotOptions> = (el, options) => {
  const use = options.use ?? [];
  const pointed: Ref = {};
  const said: Ref = {};
  const shown: Ref = {};
  return create<PlotOptions>(el, options, (props, { theme }) => {
    const { use: _, tooltip: tipped, a11y: spoken, table: given, ...rest } = props;
    for (const k of PASSED) delete rest[k as keyof typeof rest];
    const listed = given && ('tip' in given ? given : { tip: given });
    const keep = () => {
      pointed.current = tipped || undefined;
      said.current = spoken || undefined;
      shown.current = listed ? listed.tip : undefined;
    };
    return {
      options: { ...(rest as Built['options']), theme },
      features: [
        tipped ? tipped.mode : false,
        spoken ? spoken.mode : false,
        listed ? [listed.tip.mode, listed.label, listed.x] : false,
      ],
      texts: [tipped, listed && listed.tip],
      adopt: keep,
      use: () => {
        keep();
        return [
          ...use,
          ...(tipped ? [tooltip(current(pointed))] : []),
          ...(spoken ? [a11y(current(said))] : []),
          ...(listed ? [table(current(shown), listed)] : []),
        ];
      },
    };
  });
};
