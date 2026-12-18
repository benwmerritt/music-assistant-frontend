<template>
  <div class="party-timeline" inert>
    <PlayerTimeline show-labels :color="color" :waveform="waveformBins" />
  </div>
</template>

<script setup lang="ts">
import { useActiveTrackWaveform } from "@/composables/useActiveTrackWaveform";
import PlayerTimeline from "@/layouts/default/PlayerOSD/PlayerTimeline.vue";

defineProps<{ color: string }>();

const { waveformBins } = useActiveTrackWaveform();
</script>

<style scoped>
.party-timeline {
  --party-timeline-label-size: clamp(0.9rem, 1.9vh, 1.5rem);
  padding-bottom: calc(var(--party-timeline-label-size) * 1.75);
}

/* Vuetify sets .text-caption font-size with !important */
.party-timeline :deep(.text-caption) {
  font-size: var(--party-timeline-label-size) !important;
}
</style>
