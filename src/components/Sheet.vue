<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { registerSheet } from '../sheets'
import Icon from './Icon.vue'

defineProps<{ title: string; tall?: boolean }>()
const emit = defineEmits<{ close: [] }>()
const el = ref<HTMLDialogElement>()
const close = () => emit('close')
let off = () => {}
onMounted(() => { el.value?.showModal(); off = registerSheet(close) })
onBeforeUnmount(() => { off(); el.value?.close() })
</script>
<template>
  <dialog
    ref="el"
    class="sheet"
    :class="{ tall }"
    :aria-label="title"
    @cancel.prevent="close"
    @click.self="close"
  >
    <div class="sheet-in">
      <header class="sheet-head">
        <h2>{{ title }}</h2>
        <button class="iconbtn" aria-label="Close" @click="close"><Icon name="close" /></button>
      </header>
      <div class="sheet-body"><slot /></div>
      <footer v-if="$slots.foot" class="sheet-foot"><slot name="foot" /></footer>
    </div>
  </dialog>
</template>
