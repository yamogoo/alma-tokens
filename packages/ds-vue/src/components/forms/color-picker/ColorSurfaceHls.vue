<template>
  <ark.div
    :ref="bindRoot"
    class="cp-surface cp-surface_hls"
    :class="{ 'cp-surface_state-disabled': disabled }"
    aria-hidden="true"
    aria-label="HLS color surface"
    @pointerdown="onPointerDown"
  >
    <canvas ref="canvasRef" class="cp-surface__canvas"></canvas>
    <div class="cp-surface__thumb" :style="thumbStyle"></div>
  </ark.div>
</template>

<script setup lang="ts">
import { ark } from '@ark-ui/vue/factory'
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  watch,
} from "vue";
import { clamp, hsvToRgb } from "../../../utils/color";

const props = withDefaults(
  defineProps<{
    hue: number;
    saturation: number;
    lightness: number;
    disabled?: boolean;
  }>(),
  {
    disabled: false,
  },
);

const emit = defineEmits<{
  (e: "change", payload: { saturation: number; lightness: number }): void;
  (e: "changeEnd"): void;
}>();

const rootRef = ref<HTMLDivElement | null>(null);
const canvasRef = ref<HTMLCanvasElement | null>(null);
let pointerStopper: (() => void) | null = null;
let resizeObserver: ResizeObserver | null = null;
let rafId = 0;

const thumbStyle = computed(() => ({
  left: `${clamp(props.saturation, 0, 100)}%`,
  top: `${100 - clamp(props.lightness, 0, 100)}%`,
}));

watch(
  () => props.hue,
  () => {
    scheduleDraw();
  },
);

onMounted(() => {
  setupCanvas();
  scheduleDraw();

  if (typeof ResizeObserver === "function") {
    resizeObserver = new ResizeObserver(() => {
      setupCanvas();
      scheduleDraw();
    });

    if (rootRef.value) {
      resizeObserver.observe(rootRef.value);
    }
  }
});

onBeforeUnmount(() => {
  if (pointerStopper) {
    pointerStopper();
    pointerStopper = null;
  }

  if (resizeObserver) {
    resizeObserver.disconnect();
    resizeObserver = null;
  }

  if (rafId) {
    cancelAnimationFrame(rafId);
    rafId = 0;
  }
});

function setupCanvas(): void {
  const root = rootRef.value;
  const canvas = canvasRef.value;
  if (!root || !canvas) {
    return;
  }

  const width = Math.max(1, Math.round(root.clientWidth));
  const height = Math.max(1, Math.round(root.clientHeight));
  const ratio = window.devicePixelRatio || 1;

  canvas.width = Math.max(1, Math.floor(width * ratio));
  canvas.height = Math.max(1, Math.floor(height * ratio));
  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;
}

function scheduleDraw(): void {
  if (rafId) {
    return;
  }

  rafId = requestAnimationFrame(() => {
    rafId = 0;
    drawSurface();
  });
}

function drawSurface(): void {
  const canvas = canvasRef.value;
  if (!canvas) {
    return;
  }

  const context = canvas.getContext("2d");
  if (!context) {
    return;
  }

  const width = canvas.width;
  const height = canvas.height;
  if (width <= 0 || height <= 0) {
    return;
  }

  const hueRgb = hsvToRgb({
    h: props.hue,
    s: 100,
    v: 100,
  });

  context.clearRect(0, 0, width, height);
  context.fillStyle = `rgb(${hueRgb.r}, ${hueRgb.g}, ${hueRgb.b})`;
  context.fillRect(0, 0, width, height);

  const saturationOverlay = context.createLinearGradient(0, 0, width, 0);
  saturationOverlay.addColorStop(0, "rgba(255, 255, 255, 1)");
  saturationOverlay.addColorStop(1, "rgba(255, 255, 255, 0)");
  context.fillStyle = saturationOverlay;
  context.fillRect(0, 0, width, height);

  const valueOverlay = context.createLinearGradient(0, 0, 0, height);
  valueOverlay.addColorStop(0, "rgba(0, 0, 0, 0)");
  valueOverlay.addColorStop(1, "rgba(0, 0, 0, 1)");
  context.fillStyle = valueOverlay;
  context.fillRect(0, 0, width, height);
}

function updateFromPointer(
  clientX: number,
  clientY: number,
  rect: DOMRect,
): void {
  if (rect.width <= 0 || rect.height <= 0) {
    return;
  }

  const saturation = clamp(((clientX - rect.left) / rect.width) * 100, 0, 100);
  const lightness = clamp(
    100 - ((clientY - rect.top) / rect.height) * 100,
    0,
    100,
  );

  emit("change", {
    saturation,
    lightness,
  });
}

function onPointerDown(event: PointerEvent): void {
  if (props.disabled || event.button !== 0) {
    return;
  }

  const root = rootRef.value;
  if (!root) {
    return;
  }

  const rect = root.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) {
    return;
  }

  event.preventDefault();
  root.setPointerCapture(event.pointerId);
  updateFromPointer(event.clientX, event.clientY, rect);

  let rafId = 0;
  let queued = false;
  let queuedX = 0;
  let queuedY = 0;

  const flush = () => {
    rafId = 0;
    if (!queued) {
      return;
    }
    queued = false;
    updateFromPointer(queuedX, queuedY, rect);
  };

  const queueMove = (clientX: number, clientY: number) => {
    queuedX = clientX;
    queuedY = clientY;
    queued = true;
    if (rafId !== 0) {
      return;
    }
    rafId = requestAnimationFrame(flush);
  };

  const onPointerMove = (moveEvent: PointerEvent) => {
    moveEvent.preventDefault();
    queueMove(moveEvent.clientX, moveEvent.clientY);
  };

  const onPointerUp = () => {
    if (rafId !== 0) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    if (queued) {
      queued = false;
      updateFromPointer(queuedX, queuedY, rect);
    }
    emit("changeEnd");
    if (root.hasPointerCapture(event.pointerId)) {
      root.releasePointerCapture(event.pointerId);
    }
    root.removeEventListener("pointermove", onPointerMove);
    root.removeEventListener("pointerup", onPointerUp);
    root.removeEventListener("pointercancel", onPointerUp);
    pointerStopper = null;
  };

  root.addEventListener("pointermove", onPointerMove);
  root.addEventListener("pointerup", onPointerUp, { once: true });
  root.addEventListener("pointercancel", onPointerUp, { once: true });

  pointerStopper = () => {
    if (rafId !== 0) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    queued = false;
    if (root.hasPointerCapture(event.pointerId)) {
      root.releasePointerCapture(event.pointerId);
    }
    root.removeEventListener("pointermove", onPointerMove);
    root.removeEventListener("pointerup", onPointerUp);
    root.removeEventListener("pointercancel", onPointerUp);
  };
}

void nextTick(() => {
  scheduleDraw();
});
function bindRoot(element: unknown) {
  rootRef.value = (element as { $el?: HTMLElement } | null)?.$el as typeof rootRef.value
}
</script>


<style src="../../../styles/recipes/surfaces.scss" lang="scss" />
