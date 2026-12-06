<script setup lang="ts">
import { ref } from 'vue';
import { toBlob, type ChartRef } from 'swiftplot';
import { LineChart } from '@swiftplot/vue';

const weeks = [
  { week: 1, visits: 420, signups: 31 },
  { week: 2, visits: 465, signups: 38 },
  { week: 3, visits: 510, signups: 35 },
  { week: 4, visits: 488, signups: 42 },
  { week: 5, visits: 560, signups: 47 },
  { week: 6, visits: 602, signups: 51 },
  { week: 7, visits: 585, signups: 49 },
  { week: 8, visits: 640, signups: 58 },
];

const chart = ref<ChartRef | null>(null);

function save(blob: Blob) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'weeks.png';
  a.click();
  URL.revokeObjectURL(a.href);
}

async function download() {
  await document.fonts.ready;
  save(await toBlob(chart.value, { scale: 2 }));
}
</script>

<template>
  <button @click="download">Download PNG</button>
  <LineChart ref="chart" :data="weeks" x="week" :y="['visits', 'signups']" :height="320" />
</template>
