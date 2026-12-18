<template>
  <div class="qr-container">
    <div v-if="loading" class="qr-loading">
      <Spinner class="size-12" />
    </div>
    <div
      v-else-if="qrCodeUrl"
      :class="['qr-display', `qr-display--text-${textPosition}`]"
      :style="{ '--qr-color': props.qrDark, '--qr-plate': qrPlate }"
    >
      <component
        :is="shareable ? 'button' : 'div'"
        :type="shareable ? 'button' : undefined"
        :aria-label="shareable ? $t('providers.party.copy_link') : undefined"
        :class="shareable ? 'qr-link' : 'qr-static'"
        @click="shareable && copyUrlToClipboard()"
      >
        <svg
          class="qr-code"
          :viewBox="`0 0 ${qrExtent} ${qrExtent}`"
          shape-rendering="crispEdges"
          aria-hidden="true"
        >
          <path :d="qrModulesPath" :fill="qrDark" />
        </svg>
        <Transition name="copy-toast">
          <div
            v-if="copyFeedback"
            class="copy-bubble"
            :class="{ 'copy-bubble--error': !copySucceeded }"
          >
            <Check v-if="copySucceeded" :size="16" />
            <AlertCircle v-else :size="16" />
            {{ copyFeedback }}
          </div>
        </Transition>
      </component>
      <div class="qr-caption">
        <p class="qr-text">{{ qrText }}</p>
        <InvitationShareActions
          v-if="shareable"
          ref="shareActions"
          class="qr-actions"
          variant="ghost-outline"
          :join-link="qrCodeUrl"
          :title="shareTitle"
          :description="shareDescription"
          :copy-label="$t('providers.party.copy_link')"
          :copied-label="$t('providers.party.link_copy_success')"
          :more-options-label="$t('providers.party.more_share_options')"
          :share-label="$t('providers.party.share_invitation')"
          :share-failed-message="$t('providers.party.share_failed')"
          @copied="handleCopyResult"
        />
      </div>
    </div>
    <div v-else class="qr-error">
      <AlertCircle :size="64" />
      <p>{{ $t("providers.party.qr_failed") }}</p>
      <p class="qr-hint">{{ $t("providers.party.check_network") }}</p>
    </div>
  </div>
</template>

<script setup lang="ts">
import InvitationShareActions from "@/components/InvitationShareActions.vue";
import { Spinner } from "@/components/ui/spinner";
import { usePartyConfig } from "@/composables/usePartyConfig";
import api from "@/plugins/api";
import { EventType } from "@/plugins/api/interfaces";
import { $t } from "@/plugins/i18n";
import { AlertCircle, Check } from "@lucide/vue";
import Color from "color";
import QRCode from "qrcode";
import { computed, onBeforeUnmount, onMounted, ref } from "vue";

const props = withDefaults(
  defineProps<{
    qrDark?: string;
    shareable?: boolean;
    textPosition?: "below" | "before" | "after";
  }>(),
  {
    qrDark: "#FFFFFF",
    shareable: true,
    textPosition: "below",
  },
);

const emit = defineEmits<{ available: [value: boolean] }>();

const { config: partyConfig } = usePartyConfig();

const qrText = computed(
  () =>
    partyConfig.value?.qr_text?.trim() || $t("providers.party.qr_default_text"),
);
const shareTitle = computed(() => {
  const partyName = partyConfig.value?.party_name?.trim();
  return partyName
    ? $t("providers.party.share_named_title", [partyName])
    : $t("providers.party.share_title");
});
const shareDescription = computed(
  () =>
    partyConfig.value?.qr_text?.trim() ||
    $t("providers.party.share_description"),
);

const qrPlate = computed(() =>
  Color(props.qrDark).isLight()
    ? "rgba(0, 0, 0, 0.55)"
    : "rgba(255, 255, 255, 0.75)",
);

const shareActions = ref<InstanceType<typeof InvitationShareActions> | null>(
  null,
);
const qrCodeUrl = ref<string>("");
const guestAccessEnabled = ref<boolean>(false);
const loading = ref(true);
const copyFeedback = ref<string>("");
const copySucceeded = ref(false);
let copyFeedbackTimeout: ReturnType<typeof setTimeout> | undefined;
let unsubProviders: (() => void) | undefined;
let unsubCoreState: (() => void) | undefined;
let unmounted = false;

// Quiet zone around the symbol, in modules.
const QR_MARGIN = 2;

const qrModules = computed(() =>
  qrCodeUrl.value ? QRCode.create(qrCodeUrl.value).modules : null,
);

const qrExtent = computed(() =>
  qrModules.value ? qrModules.value.size + QR_MARGIN * 2 : 1,
);

// One 1x1 module square per dark bit; the viewBox scales it to any size, so
// resizing and recolouring stay pure attribute updates.
const qrModulesPath = computed(() => {
  const modules = qrModules.value;
  if (!modules) return "";
  const { size, data } = modules;
  let path = "";
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (data[y * size + x]) {
        path += `M${x + QR_MARGIN} ${y + QR_MARGIN}h1v1h-1z`;
      }
    }
  }
  return path;
});

function copyUrlToClipboard() {
  void shareActions.value?.copyLink();
}

function handleCopyResult(success: boolean) {
  copySucceeded.value = success;
  copyFeedback.value = success
    ? $t("providers.party.link_copy_success")
    : $t("providers.party.link_copy_fail");
  if (copyFeedbackTimeout) clearTimeout(copyFeedbackTimeout);
  copyFeedbackTimeout = setTimeout(() => {
    copyFeedback.value = "";
  }, 2000);
}

onMounted(async () => {
  await generateQRCode();
  if (unmounted) return;

  // Subscribe to PROVIDERS_UPDATED to detect when party provider is
  // loaded/unloaded. Config refresh is handled by the composable automatically.
  unsubProviders = api.subscribe(EventType.PROVIDERS_UPDATED, async () => {
    const hasParty = Object.values(api.providers).some(
      (p) => p.domain === "party",
    );
    if (hasParty) {
      await generateQRCode();
    } else {
      guestAccessEnabled.value = false;
      qrCodeUrl.value = "";
      emit("available", false);
    }
  });
  // Subscribe to CORE_STATE_UPDATED to detect when remote access is toggled,
  // which changes the party join URL between local and remote.
  unsubCoreState = api.subscribe(EventType.CORE_STATE_UPDATED, async () => {
    const hasParty = Object.values(api.providers).some(
      (p) => p.domain === "party",
    );
    if (hasParty) {
      await generateQRCode();
    }
  });
});

onBeforeUnmount(() => {
  unmounted = true;
  if (copyFeedbackTimeout) clearTimeout(copyFeedbackTimeout);
  unsubProviders?.();
  unsubCoreState?.();
});

async function generateQRCode() {
  loading.value = true;
  try {
    const url = (await api.sendCommand("party/url")) as string | null;

    guestAccessEnabled.value = !!url;

    if (!url) {
      qrCodeUrl.value = "";
      return;
    }

    // Setting the URL is enough — the symbol is derived from it.
    qrCodeUrl.value = url;
  } catch (error) {
    console.error("Failed to generate QR code:", error);
    guestAccessEnabled.value = false;
    qrCodeUrl.value = "";
  } finally {
    loading.value = false;
    emit("available", guestAccessEnabled.value);
  }
}
</script>

<style scoped>
.qr-container {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
}

.qr-display {
  display: flex;
  align-items: center;
  gap: 0.5rem 1.25rem;
}

.qr-display--text-below {
  flex-direction: column;
  text-align: center;
}

.qr-display--text-before {
  flex-direction: row-reverse;
  text-align: end;
}

.qr-display--text-after {
  flex-direction: row;
  text-align: start;
}

.qr-display--text-below .qr-caption {
  max-width: var(--party-qr-size, 12rem);
}

.qr-display--text-before .qr-caption {
  align-items: flex-end;
}

.qr-display--text-after .qr-caption {
  align-items: flex-start;
}

.qr-link,
.qr-static {
  position: relative;
  display: block;
  flex-shrink: 0;
}

.qr-link {
  padding: 0;
  border: 0;
  background: transparent;
  color: inherit;
  cursor: pointer;
  transition:
    transform 0.2s ease,
    opacity 0.2s ease;
}

.qr-link:hover {
  transform: scale(1.05);
  opacity: 0.9;
}

.qr-link:focus-visible {
  outline: 3px solid var(--qr-color);
  outline-offset: 4px;
}

.qr-caption {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.75rem;
  max-width: 16rem;
}

.qr-text {
  margin: 0;
  font-size: var(--party-qr-text-size, 1rem);
  font-weight: 500;
  line-height: 1.3;
}

.qr-actions :deep([data-slot="button"]) {
  border-color: var(--qr-color);
  background: rgba(127, 127, 127, 0.12);
  color: var(--qr-color);
}

.qr-actions :deep([data-slot="button"]:hover) {
  background: rgba(127, 127, 127, 0.28);
  color: var(--qr-color);
}

.copy-bubble {
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 8px 16px;
  background: black;
  color: white;
  font-size: 0.9rem;
  font-weight: 600;
  border-radius: 8px;
  white-space: nowrap;
  pointer-events: none;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.4);
}

.copy-bubble--error {
  background: #991b1b;
}

.copy-toast-enter-active {
  transition: all 0.2s ease-out;
}

.copy-toast-leave-active {
  transition: all 0.3s ease-in;
}

.copy-toast-enter-from {
  opacity: 0;
  transform: translate(-50%, -50%) scale(0.8);
}

.copy-toast-leave-to {
  opacity: 0;
  transform: translate(-50%, -50%) scale(0.8);
}

.qr-code {
  display: block;
  width: var(--party-qr-size, 12rem);
  height: var(--party-qr-size, 12rem);
  background: var(--qr-plate);
  border-radius: 8px;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.2);
}

.qr-error {
  text-align: center;
  opacity: 0.6;
}

.qr-error p {
  margin-top: 0.5rem;
  color: rgba(255, 100, 100, 0.8);
}

.qr-hint {
  font-size: 0.75rem;
  margin-top: 0.25rem !important;
  opacity: 0.7;
}
</style>
