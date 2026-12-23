<script setup lang="ts">
import { now } from '../rest'
import { clock } from '../lib/format'

// Its own component, so a tick redraws this one number and not the whole workout.
defineProps<{ since: number }>()
</script>
<template>
  <span class="num muted">{{ clock((now - since) / 1000) }}</span>
</template>
