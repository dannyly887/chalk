<script setup lang="ts">
const PATHS: Record<string, string> = {
  barbell: 'M2 12h20M6 6v12M18 6v12M3.5 9v6M20.5 9v6',
  food: 'M5 3v5a3 3 0 0 0 6 0V3M8 3v18M18 21v-7h-3V8c0-3 1.500-5 3-5z',
  list: 'M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01',
  chart: 'M3 20h18M5 15l5-5 4 3 6-8',
  gear: 'M4 7h10M18 7h2M4 17h2M10 17h10M16 5v4M8 15v4',
  back: 'M15 5l-7 7 7 7',
  right: 'M9 5l7 7-7 7',
  down: 'M6 9l6 6 6-6',
  check: 'M4 12.5l5 5L20 6.5',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  erase: 'M8 5h13v14H8l-6-7zM12 9.500l5 5M17 9.500l-5 5',
  swap: 'M4 8h14l-4-4M20 16H6l4 4',
  skip: 'M5 5l8 7-8 7zM18 5v14',
  sides: 'M12 4v16M8 8l-4 4 4 4M16 8l4 4-4 4',
  more: 'M5 12h.01M12 12h.01M19 12h.01',
  close: 'M6 6l12 12M18 6L6 18',
  edit: 'M4 20h4L19 9l-4-4L4 16zM13 7l4 4',
  note: 'M5 4h14v11l-5 5H5zM14 20v-5h5M8.5 9h7M8.5 13h3',
  up: 'M12 19V5M6 11l6-6 6 6',
  dn: 'M12 5v14M6 13l6 6 6-6',
  trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13',
  pin: 'M12 21s7-6.2 7-11a7 7 0 0 0-14 0c0 4.800 7 11 7 11zM12 12.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5z',
}
defineProps<{ name: string }>()
</script>
<template>
  <svg
    class="icon"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="2.2"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  ><path :d="PATHS[name]" /></svg>
</template>
