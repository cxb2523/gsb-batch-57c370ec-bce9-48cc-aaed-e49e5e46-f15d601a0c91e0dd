<script setup lang="ts">
import { ref } from 'vue';
import { LineChart } from '@swiftplot/vue';

const names = ['api', 'web', 'jobs'];
const days = Array.from({ length: 30 }, (_, i) => ({
  date: new Date(Date.UTC(2026, 10, 1 + i)),
  api: Math.round(120 + i * 3 + 30 * Math.sin(i / 3)),
  web: Math.round(80 + i * 1.5 + 18 * Math.cos(i / 4)),
  jobs: Math.round(40 + 12 * Math.sin(i / 2) + i),
}));
const today = new Date(Date.UTC(2026, 10, 20));
const dashes = { web: [8, 4], jobs: [0, 6] };

const focused = ref<string | null>(null);
</script>

<template>
  <p style="display: flex; gap: 8px">
    <button
      v-for="name in names"
      :key="name"
      type="button"
      @pointerenter="focused = name"
      @pointerleave="focused = null"
      @focus="focused = name"
      @blur="focused = null"
    >
      {{ name }}
    </button>
  </p>
  <LineChart :data="days" x="date" :dashes="dashes" :dashFrom="today" :focused="focused" :height="320" />
</template>
