<template>
  <video
    ref="video"
    class="dashboard-keep-awake"
    :src="keepAliveVideo"
    muted
    loop
    autoplay
    playsinline
    disablepictureinpicture
    aria-hidden="true"
  />
</template>

<script setup lang="ts">
// webOS shows its screen saver unless a full-screen video is playing (LG webOS forum, topics 740 and 10144).
// The clip is Music Assistant's cast receiver keepalive (Apache-2.0).
import keepAliveVideo from "@/assets/dashboard-keepalive.mp4";
import { onMounted, useTemplateRef } from "vue";

const video = useTemplateRef<HTMLVideoElement>("video");

onMounted(() => {
  if (!video.value) return;
  video.value.muted = true;
  video.value.play().catch(() => undefined);
});
</script>

<style scoped>
.dashboard-keep-awake {
  position: fixed;
  inset: 0;
  width: 100vw;
  height: 100vh;
  object-fit: cover;
  z-index: -1;
  pointer-events: none;
  background: #000;
}
</style>
