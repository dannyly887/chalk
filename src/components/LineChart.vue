<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { Point } from '../lib/stats'
import { shortDate } from '../lib/format'
import { fmt } from '../lib/units'

export interface Series { key: string; name: string; color: string; points: Point[] }
const props = defineProps<{ series: Series[]; unit: string; label: string }>()

const box = ref<HTMLElement>()
const width = ref(340)
const H = 210
const PAD = { l: 44, r: 14, t: 12, b: 26 }
let ro: ResizeObserver | null = null
onMounted(() => {
  ro = new ResizeObserver(([e]) => { width.value = Math.max(200, e.contentRect.width) })
  if (box.value) ro.observe(box.value)
})
onBeforeUnmount(() => ro?.disconnect())

const times = computed(() => [...new Set(props.series.flatMap((s) => s.points.map((p) => p.t)))].sort((a, b) => a - b))
const picked = ref<number | null>(null)
watch(() => props.series, () => { picked.value = null })
const at = computed(() => picked.value ?? times.value.at(-1) ?? 0)

const scale = computed(() => {
  const vs = props.series.flatMap((s) => s.points.map((p) => p.v))
  let lo = Math.min(...vs)
  let hi = Math.max(...vs)
  if (hi - lo < hi * 0.01) { lo -= hi * 0.02; hi += hi * 0.02 }
  const raw = (hi - lo) / 3
  const mag = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? 10 * mag
  const y0 = Math.max(0, Math.floor(lo / step) * step)
  const y1 = Math.ceil(hi / step) * step
  const ticks: number[] = []
  for (let v = y0; v <= y1 + step / 1e6; v += step) ticks.push(Number(v.toFixed(6)))
  return { y0, y1, ticks }
})
const x = (t: number) => {
  const [a, b] = [times.value[0], times.value[times.value.length - 1]]
  const w = width.value - PAD.l - PAD.r
  return PAD.l + (a === b ? w / 2 : ((t - a) / (b - a)) * w)
}
const y = (v: number) => PAD.t + (1 - (v - scale.value.y0) / (scale.value.y1 - scale.value.y0)) * (H - PAD.t - PAD.b)
const path = (ps: Point[]) => ps.map((p, i) => `${i ? 'L' : 'M'}${x(p.t).toFixed(1)} ${y(p.v).toFixed(1)}`).join('')
const read = computed(() => props.series.map((s) => ({ ...s, point: s.points.find((p) => p.t === at.value) })))

function pick(ev: PointerEvent) {
  if (!box.value) return
  const px = ev.clientX - box.value.getBoundingClientRect().left
  picked.value = times.value.reduce((best, t) => (Math.abs(x(t) - px) < Math.abs(x(best) - px) ? t : best), times.value[0])
}
function key(ev: KeyboardEvent) {
  const dir = ev.key === 'ArrowLeft' ? -1 : ev.key === 'ArrowRight' ? 1 : 0
  if (!dir) return
  ev.preventDefault()
  picked.value = times.value[Math.max(0, Math.min(times.value.length - 1, times.value.indexOf(at.value) + dir))]
}
</script>
<template>
  <figure class="chart">
    <!-- The reading sits above the plot, where a finger can't cover it. -->
    <figcaption aria-live="polite">
      <span class="muted">{{ shortDate(at) }}</span>
      <span v-for="s in read" :key="s.key" class="read">
        <template v-if="series.length > 1"><i :style="{ background: s.color }" />{{ s.name }}</template>
        <b>{{ s.point ? fmt(s.point.v, 1) : 'none' }}</b>{{ s.point ? unit : '' }}
      </span>
    </figcaption>
    <div
      ref="box"
      class="plot"
      tabindex="0"
      role="group"
      :aria-label="`${label}. Use the left and right arrow keys to read each session.`"
      @pointerdown="pick"
      @pointermove="pick"
      @keydown="key"
    >
      <svg :width="width" :height="H" aria-hidden="true">
        <g v-for="t in scale.ticks" :key="t">
          <line
            :x1="PAD.l"
            :x2="width - PAD.r"
            :y1="y(t)"
            :y2="y(t)"
            class="grid"
          />
          <text :x="PAD.l - 8" :y="y(t) + 4" text-anchor="end">{{ fmt(t, 1) }}</text>
        </g>
        <text v-if="times.length > 1" :x="PAD.l" :y="H - 6">{{ shortDate(times[0]) }}</text>
        <text
          :x="times.length > 1 ? width - PAD.r : x(times[0])"
          :y="H - 6"
          :text-anchor="times.length > 1 ? 'end' : 'middle'"
        >
          {{ shortDate(times[times.length - 1]) }}
        </text>
        <line
          :x1="x(at)"
          :x2="x(at)"
          :y1="PAD.t"
          :y2="H - PAD.b"
          class="cross"
        />
        <g v-for="s in series" :key="s.key">
          <!-- The right side is dashed, so the left still shows where the two are equal. -->
          <path
            :d="path(s.points)"
            fill="none"
            :stroke="s.color"
            stroke-width="2"
            :stroke-dasharray="s.key === 'right' ? '5 6' : undefined"
            stroke-linejoin="round"
            stroke-linecap="round"
          />
          <circle
            v-for="p in s.points.filter((p) => p.t === at)"
            :key="p.t"
            :cx="x(p.t)"
            :cy="y(p.v)"
            :r="s.key === 'right' ? 4 : 7"
            :fill="s.color"
            class="dot"
          />
        </g>
      </svg>
    </div>
  </figure>
</template>
<style scoped>
.chart { display: grid; gap: 4px; min-width: 0; }
figcaption { display: flex; flex-wrap: wrap; gap: 2px 14px; align-items: baseline; }
.read b { margin: 0 4px; font: 600 var(--t5)/1.2 var(--text); font-variant-numeric: tabular-nums; }
.read i { display: inline-block; width: 10px; height: 10px; border-radius: 50%; margin-right: 5px; }
.plot { touch-action: pan-y; min-width: 0; overflow: hidden; }
svg { display: block; }
text { font: 500 var(--t1) var(--text); fill: var(--muted); font-variant-numeric: tabular-nums; }
.grid { stroke: var(--line); }
.cross { stroke: var(--muted); }
.dot { stroke: var(--bg); stroke-width: 2; }
</style>
