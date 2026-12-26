<template>
  <ark.div
    :ref="bindRoot"
    class="cp-surface cp-surface_rgb"
    :class="{ 'cp-surface_state-disabled': disabled }"
    aria-hidden="true"
    aria-label="RGB color surface"
    @pointerdown="onPointerDown"
  >
    <canvas ref="canvasRef" class="cp-surface__canvas"></canvas>
    <div class="cp-surface__thumb" :style="thumbStyle"></div>
  </ark.div>
</template>

<script setup lang="ts">
import { ark } from '@ark-ui/vue/factory'
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import { clamp01, hlsToRgb, normalizeHue, type Hls } from "../../../utils/color";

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
  (e: "change", payload: Hls): void;
  (e: "changeEnd"): void;
}>();

const rootRef = ref<HTMLDivElement | null>(null);
const canvasRef = ref<HTMLCanvasElement | null>(null);
let pointerStopper: (() => void) | null = null;
let resizeObserver: ResizeObserver | null = null;
let rafId = 0;

const thumbStyle = computed(() => ({
  left: `${(normalizeHue(props.hue) / 359) * 100}%`,
  top: `${(1 - clamp01(props.lightness)) * 100}%`,
}));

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

  const image = context.createImageData(width, height);
  const data = image.data;

  for (let y = 0; y < height; y += 1) {
    const lightness = 1 - y / Math.max(1, height - 1);

    for (let x = 0; x < width; x += 1) {
      const hue = (x / Math.max(1, width - 1)) * 359;
      const rgb = hlsToRgb({
        h: hue,
        s: 1,
        l: lightness,
      });
      const offset = (y * width + x) * 4;
      data[offset] = rgb.r;
      data[offset + 1] = rgb.g;
      data[offset + 2] = rgb.b;
      data[offset + 3] = 255;
    }
  }

  context.putImageData(image, 0, 0);
}

function updateFromPointer(clientX: number, clientY: number, saturation: number): void {
  const root = rootRef.value;
  if (!root) {
    return;
  }

  const rect = root.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) {
    return;
  }

  emit("change", {
    h: clamp01((clientX - rect.left) / rect.width) * 359,
    l: 1 - clamp01((clientY - rect.top) / rect.height),
    s: saturation,
  });
}

function onPointerDown(event: PointerEvent): void {
  if (props.disabled || event.button !== 0) {
    return;
  }

  event.preventDefault();
  // White and black have no saturation in RGB, so retain it for the whole drag.
  const saturation = props.saturation;
  updateFromPointer(event.clientX, event.clientY, saturation);

  const onPointerMove = (moveEvent: PointerEvent) => {
    moveEvent.preventDefault();
    updateFromPointer(moveEvent.clientX, moveEvent.clientY, saturation);
  };

  const onPointerUp = () => {
    emit("changeEnd");
    window.removeEventListener("pointermove", onPointerMove);
    window.removeEventListener("pointerup", onPointerUp);
    pointerStopper = null;
  };

  window.addEventListener("pointermove", onPointerMove);
  window.addEventListener("pointerup", onPointerUp, { once: true });

  pointerStopper = () => {
    window.removeEventListener("pointermove", onPointerMove);
    window.removeEventListener("pointerup", onPointerUp);
  };
}
function bindRoot(element: unknown) {
  rootRef.value = (element as { $el?: HTMLElement } | null)?.$el as typeof rootRef.value
}
</script>


<style src="../../../styles/recipes/surfaces.scss" lang="scss" />
