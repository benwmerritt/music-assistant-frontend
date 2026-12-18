<template>
  <div
    v-if="queueItem || playerMedia"
    :class="[
      'track-card',
      `position-${position}`,
      {
        'track-card--hero': hero,
        'guest-request': isGuestRequest,
        'white-text': forceWhiteText,
      },
    ]"
    :style="isGuestRequest ? guestRequestStyle : {}"
  >
    <div :class="['track-artwork', sizeClass]">
      <img
        v-if="playerMedia?.image_url"
        :src="getMediaImageUrl(playerMedia.image_url)"
        class="size-full object-contain"
        alt=""
      />
      <MediaItemThumb v-else :item="queueItem" :thumbnail="!hero" />
      <div
        v-if="position === 'current' && isPlaying"
        class="now-playing-overlay"
      >
        <NowPlayingBadge :show-badge="false" />
      </div>
    </div>
    <div :class="['track-info', sizeClass]">
      <div class="track-name">
        <MarqueeText :disabled="position !== 'current'">
          {{ trackName }}
        </MarqueeText>
      </div>
      <div v-if="subtitle" class="track-artist">
        <MarqueeText :disabled="position !== 'current'">
          {{ subtitle }}
        </MarqueeText>
      </div>
      <div v-if="hero && albumName" class="track-album">
        <MarqueeText>{{ albumName }}</MarqueeText>
      </div>
    </div>
    <PartyTimeline
      v-if="hero && showProgressBar"
      class="track-timeline"
      :color="forceWhiteText ? '#FFFFFF' : '#000000'"
    />
    <!-- Progress bar for current playing track -->
    <div
      v-else-if="
        position === 'current' &&
        isPlaying &&
        progressPercentage > 0 &&
        showProgressBar
      "
      class="progress-bar"
    >
      <div
        class="progress-fill"
        :style="{ '--progress-scale': progressPercentage / 100 }"
      ></div>
    </div>
    <!-- Guest request badge -->
    <div v-if="isGuestRequest" class="guest-badge" :style="guestBadgeStyle">
      <Rocket v-if="isBoost" class="badge-icon" />
      <UserRound v-else class="badge-icon" />
      <span v-if="position === 'current'">{{ badgeText }}</span>
    </div>
  </div>
</template>

<script setup lang="ts">
import MarqueeText from "@/components/MarqueeText.vue";
import MediaItemThumb from "@/components/MediaItemThumb.vue";
import NowPlayingBadge from "@/components/NowPlayingBadge.vue";
import PartyTimeline from "@/components/party/PartyTimeline.vue";
import { usePartyConfig } from "@/composables/usePartyConfig";
import { resolveActiveElapsedTime } from "@/helpers/activeElapsedTime";
import { getMediaImageUrl } from "@/helpers/utils";
import type { PlayerMedia, QueueItem } from "@/plugins/api/interfaces";
import { $t } from "@/plugins/i18n";
import { Rocket, UserRound } from "@lucide/vue";
import Color from "color";
import { computed, onMounted, onUnmounted, ref, watch } from "vue";

const { config: partyConfig } = usePartyConfig();

export interface Props {
  queueItem?: QueueItem;
  playerMedia?: PlayerMedia;
  position: "current" | "next-1" | "up-next";
  hero?: boolean;
  isPlaying?: boolean;
  requestBadgeColor?: string;
  boostBadgeColor?: string;
  forceWhiteText?: boolean;
}

const props = withDefaults(defineProps<Props>(), {
  queueItem: undefined,
  playerMedia: undefined,
  isPlaying: false,
  hero: false,
  requestBadgeColor: "#2196F3", // Default: Blue
  boostBadgeColor: "#FF5722", // Default: Orange
  forceWhiteText: false,
});

// Ticking ref to force recompute of progress (Date.now() is non-reactive)
const nowTick = ref(0);
let rafId: number | null = null;
let fallbackTimer: ReturnType<typeof setInterval> | null = null;

const startTick = () => {
  if (!showProgressBar.value || props.hero) return;

  if (rafId === null) {
    const tick = () => {
      const now = Date.now();
      if (now - nowTick.value >= 64) {
        nowTick.value = now;
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
  }
  if (fallbackTimer === null) {
    fallbackTimer = setInterval(() => (nowTick.value = Date.now()), 1000);
  }
};

const stopTick = () => {
  if (rafId !== null) {
    cancelAnimationFrame(rafId);
    rafId = null;
  }
  if (fallbackTimer !== null) {
    clearInterval(fallbackTimer);
    fallbackTimer = null;
  }
};

onMounted(() => {
  // Start ticking if this is the current track and playing
  if (props.position === "current" && props.isPlaying) {
    startTick();
  }
});

onUnmounted(() => {
  stopTick();
});

// Check if this is a guest request (party sets party_guest=true)
const isGuestRequest = computed(() => {
  return props.queueItem?.extra_attributes?.party_guest === true;
});

// Check if this was added via "Boost" (party sets party_boosted=true)
const isBoost = computed(() => {
  return props.queueItem?.extra_attributes?.party_boosted === true;
});

// Get the badge color based on queue option (fallback to defaults if empty)
const badgeColor = computed(() => {
  const color = isBoost.value ? props.boostBadgeColor : props.requestBadgeColor;
  // Fallback to defaults if color is empty (before config loads)
  if (!color) return isBoost.value ? "#FF5722" : "#2196F3";
  return color;
});

// Older Cast and Android TV runtimes need precomputed alpha colors.
const guestRequestStyle = computed(() => {
  const color = Color(badgeColor.value);
  return {
    "--guest-background": color.alpha(0.2).string(),
    "--guest-border": color.alpha(0.4).string(),
    "--guest-current-background": color.alpha(0.25).string(),
    "--guest-current-border": color.alpha(0.5).string(),
    "--guest-shadow": color.alpha(0.3).string(),
  };
});

const guestBadgeStyle = computed(() => {
  const color = Color(badgeColor.value);
  return {
    "--badge-background": color.alpha(0.35).string(),
    "--badge-border": color.alpha(0.55).string(),
  };
});

// Get badge text based on queue option
const badgeText = computed(() => {
  if (!isGuestRequest.value) return "";
  if (isBoost.value) return $t("providers.party.boost");
  return $t("providers.party.request");
});

// Computed track name - prefer media_item.name for proper track title
const trackName = computed(() => {
  if (props.playerMedia) return props.playerMedia.title;
  if (!props.queueItem) return "";
  // For radio streams, stream_metadata.title contains the current track
  const streamTitle = props.queueItem.streamdetails?.stream_metadata?.title;
  if (streamTitle) return streamTitle;
  // Use media_item.name for proper track title (not "Artist - Title" format)
  if (props.queueItem.media_item && "name" in props.queueItem.media_item) {
    return props.queueItem.media_item.name;
  }
  // Fallback to queue item name
  return props.queueItem.name;
});

const artistLine = computed(() => {
  if (props.playerMedia) return props.playerMedia.artist ?? "";
  if (!props.queueItem) return "";

  // For radio streams, just show the artist
  const streamArtist = props.queueItem.streamdetails?.stream_metadata?.artist;
  if (streamArtist) return streamArtist;

  const mediaItem = props.queueItem.media_item;
  if (mediaItem && "artists" in mediaItem) {
    return mediaItem.artists.map((a: { name: string }) => a.name).join(", ");
  }
  return "";
});

const albumName = computed(() => {
  if (props.playerMedia) return props.playerMedia.album ?? "";
  if (
    !props.queueItem ||
    props.queueItem.streamdetails?.stream_metadata?.artist
  )
    return "";
  const mediaItem = props.queueItem.media_item;
  if (mediaItem && "album" in mediaItem) return mediaItem.album?.name ?? "";
  return "";
});

const subtitle = computed(() =>
  props.hero
    ? artistLine.value
    : [artistLine.value, albumName.value].filter(Boolean).join(" • "),
);

// Size class used by both artwork and info sections
const sizeClass = computed(() => {
  return props.position === "current" ? "size-large" : "size-medium";
});

const showProgressBar = computed(
  () => partyConfig.value?.show_progress_bar ?? false,
);

// Progress percentage for the visual ticker (only for current track)
const progressPercentage = computed(() => {
  // Include nowTick.value so this computed re-evaluates periodically while mounted
  void nowTick.value;

  if (props.position !== "current" || !props.queueItem || !props.isPlaying) {
    return 0;
  }

  const duration = props.queueItem.duration;
  if (!duration || duration <= 0) {
    return 0;
  }

  const elapsed = resolveActiveElapsedTime() ?? 0;
  return Math.min((elapsed / duration) * 100, 100);
});

// Watch for changes in position and isPlaying to start/stop ticking
watch(
  () => props.position === "current" && props.isPlaying,
  (shouldTick: boolean) => {
    if (shouldTick) {
      startTick();
    } else {
      stopTick();
    }
  },
  { immediate: true },
);
</script>

<style scoped>
.track-card {
  position: relative;
  display: flex;
  align-items: center;
  gap: 1.5vh;
  padding: 1vh;
  border-radius: 1.2vh;
  background: rgba(var(--v-theme-on-surface), 0.08);
  backdrop-filter: blur(1vh);
  width: 95%;
  box-sizing: border-box;
  overflow: hidden;
  transform: scale(var(--scale, 1));
  opacity: var(--opacity, 1);
  z-index: var(--z-index, 1);
  transition:
    transform 0.8s cubic-bezier(0.4, 0, 0.2, 1),
    opacity 0.8s cubic-bezier(0.4, 0, 0.2, 1),
    margin 0.8s cubic-bezier(0.4, 0, 0.2, 1),
    background 0.8s cubic-bezier(0.4, 0, 0.2, 1),
    box-shadow 0.8s cubic-bezier(0.4, 0, 0.2, 1);
}

.track-card.position-current {
  --scale: 1;
  --opacity: 1;
  --z-index: 3;
  background: rgba(var(--v-theme-on-surface), 0.1);
  box-shadow: 0 0.8vh 3.2vh rgba(0, 0, 0, 0.2);
}

.track-card.position-next-1 {
  --scale: 0.9;
  --opacity: 0.7;
  --z-index: 2;
  margin-top: -3vh;
}

.track-card.position-up-next,
.track-card.track-card--hero {
  width: 100%;
  background: none;
  backdrop-filter: none;
  box-shadow: none;
}

.track-card.position-up-next {
  gap: 1.6vh;
  padding: 0.8vh;
}

.track-card.position-up-next .track-artwork {
  width: 8vh;
  height: 8vh;
}

.track-card.position-up-next .track-info {
  transform: none;
}

.track-card.position-up-next .track-name {
  margin-bottom: 0.15em;
  font-size: clamp(1rem, 2.7vh, 2.4rem);
}

.track-card.position-up-next .track-artist {
  font-size: clamp(0.85rem, 2.1vh, 1.8rem);
  opacity: 0.75;
}

.track-card.track-card--hero {
  flex-direction: column;
  gap: 2.5vh;
  padding: 0;
  overflow: visible;
  text-align: center;
}

.track-card--hero .track-artwork.size-large {
  width: var(--party-hero-art-size, 44vh);
  height: var(--party-hero-art-size, 44vh);
  border-radius: 1.2vh;
  box-shadow: 0 1vh 4vh rgba(0, 0, 0, 0.35);
}

.track-card--hero .track-info {
  flex: none;
  width: 100%;
}

.track-card--hero .track-name {
  margin-bottom: 0.2em;
  font-size: clamp(1.75rem, 5vh, 4.5rem);
  line-height: 1.2;
}

.track-card--hero .track-artist {
  font-size: clamp(1.25rem, 3.4vh, 3rem);
}

.track-card--hero .track-album {
  margin-top: 0.3em;
  font-size: clamp(1.1rem, 2.7vh, 2.4rem);
  opacity: 0.65;
}

.track-card--hero .track-timeline {
  order: 1;
  width: var(--party-hero-art-size, 44vh);
  max-width: 100%;
}

.track-card--hero .guest-badge {
  margin-left: 0;
  font-size: clamp(0.8rem, 1.8vh, 1.5rem);
}

/* Guest request highlighting - color set via inline style from config */
.track-card.guest-request {
  background: var(--guest-background);
  border: 2px solid var(--guest-border);
}

.track-card.guest-request.position-current {
  background: var(--guest-current-background);
  border: 2px solid var(--guest-current-border);
  box-shadow:
    0 0.8vh 3.2vh rgba(0, 0, 0, 0.3),
    0 0 2vh var(--guest-shadow);
}

.track-card.track-card--hero.guest-request {
  background: none;
  border: 0;
  box-shadow: none;
}

.guest-badge {
  /* Color set via inline style from config */
  display: flex;
  align-items: center;
  gap: 0.6vh;
  padding: 0.5vh 1.2vh;
  background: var(--badge-background);
  border: 1px solid var(--badge-border);
  border-radius: 999px;
  color: rgba(var(--v-theme-on-surface), 0.9);
  font-size: clamp(0.65rem, 1.2vh, 1.1rem);
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.5px;
  flex-shrink: 0;
  margin-left: auto;
}

.badge-icon {
  width: clamp(14px, 1.6vh, 24px);
  height: clamp(14px, 1.6vh, 24px);
}

.track-artwork {
  position: relative;
  flex-shrink: 0;
  border-radius: 0.8vh;
  overflow: hidden;
  transition:
    width 0.8s cubic-bezier(0.4, 0, 0.2, 1),
    height 0.8s cubic-bezier(0.4, 0, 0.2, 1);
}

.now-playing-overlay {
  position: absolute;
  bottom: 0.4vh;
  right: 0.4vh;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(var(--v-theme-surface), 0.4);
  border-radius: 6px;
  padding: 0.3vh;
}

.now-playing-overlay :deep(.now-playing-icon .bar) {
  background: rgb(var(--v-theme-primary));
}

.track-artwork.size-medium {
  width: 12vh;
  height: 12vh;
}

.track-artwork.size-large {
  width: 20vh;
  height: 20vh;
}

.track-info {
  flex: 1;
  min-width: 0;
  transform-origin: left center;
  transition: transform 0.8s cubic-bezier(0.4, 0, 0.2, 1);
}

.track-info.size-medium {
  transform: scale(0.85);
}

.track-name {
  font-weight: 600;
  margin-bottom: 0.3em;
  font-size: clamp(1.4rem, 3vh, 3.5rem);
  color: rgba(var(--v-theme-on-surface), 0.95);
}

.track-artist {
  font-size: clamp(1.1rem, 2.2vh, 2.5rem);
  color: rgba(var(--v-theme-on-surface), 0.7);
}

.white-text .track-name {
  color: rgba(255, 255, 255, 0.95);
}

.white-text .track-artist {
  color: rgba(255, 255, 255, 0.7);
}

.progress-bar {
  position: absolute;
  bottom: 0;
  left: 0;
  right: 0;
  height: 0.6vh;
  overflow: hidden;
  /* Make sure it sits behind the content */
  z-index: -1;
}

.progress-fill {
  height: 100%;
  background: rgb(var(--v-theme-primary));
  border-bottom-left-radius: 1.2vh;
  transform-origin: left center;
  transform: scaleX(var(--progress-scale, 0));
  transition: transform 0.1s cubic-bezier(0.4, 0, 0.2, 1);
  will-change: transform;
}

@media (max-width: 768px) {
  .track-card {
    gap: 0.75vh;
    padding: 0.5vh;
  }
}
</style>
