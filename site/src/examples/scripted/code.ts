import type { Framework } from '../../scripts/preferences';
import variablesReact from './css-variables/Chart.tsx?raw';
import variablesVue from './css-variables/Chart.vue?raw';
import variablesJs from './css-variables/chart.js?raw';
import defaultsReact from './css-defaults/Chart.tsx?raw';
import defaultsVue from './css-defaults/Chart.vue?raw';
import defaultsJs from './css-defaults/chart.js?raw';
import overlayReact from './overlay-tooltip/Chart.tsx?raw';
import overlayVue from './overlay-tooltip/Chart.vue?raw';
import overlayJs from './overlay-tooltip/chart.js?raw';
import drillReact from './bar-drill-down/Chart.tsx?raw';
import newDataReact from './bar-new-data/Chart.tsx?raw';
import newDataVue from './bar-new-data/Chart.vue?raw';
import newDataJs from './bar-new-data/chart.js?raw';
import drillVue from './bar-drill-down/Chart.vue?raw';
import drillJs from './bar-drill-down/chart.js?raw';
import pinReact from './click-pin/Chart.tsx?raw';
import pinVue from './click-pin/Chart.vue?raw';
import pinJs from './click-pin/chart.js?raw';
import linkedReact from './linked-crosshairs/Chart.tsx?raw';
import linkedVue from './linked-crosshairs/Chart.vue?raw';
import linkedJs from './linked-crosshairs/chart.js?raw';
import hiddenReact from './series-hidden/Chart.tsx?raw';
import hiddenVue from './series-hidden/Chart.vue?raw';
import hiddenJs from './series-hidden/chart.js?raw';
import downloadReact from './download-png/Chart.tsx?raw';
import downloadVue from './download-png/Chart.vue?raw';
import downloadJs from './download-png/chart.js?raw';
import elementReact from './custom-element/Chart.tsx?raw';
import elementVue from './custom-element/Chart.vue?raw';
import elementJs from './custom-element/chart.js?raw';
import dashedReact from './line-dashed/Chart.tsx?raw';
import dashedVue from './line-dashed/Chart.vue?raw';
import dashedJs from './line-dashed/chart.js?raw';
import hitReact from './line-hit/Chart.tsx?raw';
import hitVue from './line-hit/Chart.vue?raw';
import hitJs from './line-hit/chart.js?raw';

/** The files of each hand-written example, as the page shows them. */
export const scriptedCode: Readonly<Record<string, Readonly<Record<Framework, string>>>> = {
  'bar-new-data': { js: newDataJs, react: newDataReact, vue: newDataVue },
  'click-pin': { js: pinJs, react: pinReact, vue: pinVue },
  'bar-drill-down': { js: drillJs, react: drillReact, vue: drillVue },
  'linked-crosshairs': { js: linkedJs, react: linkedReact, vue: linkedVue },
  'series-hidden': { js: hiddenJs, react: hiddenReact, vue: hiddenVue },
  'overlay-tooltip': { js: overlayJs, react: overlayReact, vue: overlayVue },
  'css-variables': { js: variablesJs, react: variablesReact, vue: variablesVue },
  'css-defaults': { js: defaultsJs, react: defaultsReact, vue: defaultsVue },
  'download-png': { js: downloadJs, react: downloadReact, vue: downloadVue },
  'custom-element': { js: elementJs, react: elementReact, vue: elementVue },
  'line-dashed': { js: dashedJs, react: dashedReact, vue: dashedVue },
  'line-hit': { js: hitJs, react: hitReact, vue: hitVue },
};
