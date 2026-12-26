<template>
  <ark.div
    :ref="bindRoot"
    class="cp-wheel"
    :class="{ 'cp-wheel_state-disabled': disabled }"
    aria-hidden="true"
    aria-label="HLS wheel surface"
    @pointerdown="onPointerDown"
  >
    <canvas ref="canvasRef" class="cp-wheel__canvas"></canvas>
    <div class="cp-wheel__marker" :style="hueMarkerStyle"></div>
    <div class="cp-wheel__marker" :style="triangleMarkerStyle"></div>
  </ark.div>
</template>

<script setup lang="ts">
import { ark } from '@ark-ui/vue/factory'
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import {
  angleFromCenter,
  barycentricFromPoint,
  barycentricToSl,
  clamp,
  clampBarycentric,
  createWheelGeometry,
  hsvToRgb,
  pointDistance,
  pointFromAngle,
  pointFromBarycentric,
  pointInTriangle,
  slToBarycentric,
  type Point,
  type WheelGeometry,
} from "../../../utils/color";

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
  (
    e: "change",
    payload: { hue?: number; saturation?: number; lightness?: number },
  ): void;
  (e: "changeEnd"): void;
}>();

type DragMode = "none" | "ring" | "triangle";

const rootRef = ref<HTMLDivElement | null>(null);
const canvasRef = ref<HTMLCanvasElement | null>(null);
const canvasSize = ref(0);
let resizeObserver: ResizeObserver | null = null;
let pointerStopper: (() => void) | null = null;
let rafId = 0;
const dragMode = ref<DragMode>("none");

const geometry = computed<WheelGeometry | null>(() => {
  const canvas = canvasRef.value;
  if (!canvas || canvasSize.value === 0) {
    return null;
  }

  return createWheelGeometry(canvasSize.value, props.hue);
});

const hueMarkerStyle = computed(() => {
  const g = geometry.value;
  if (!g) {
    return {
      left: "50%",
      top: "50%",
    };
  }

  const marker = pointFromAngle(
    g.center,
    (g.outerRadius + g.innerRadius) / 2,
    props.hue,
  );

  return {
    left: `${marker.x}px`,
    top: `${marker.y}px`,
  };
});

const triangleMarkerStyle = computed(() => {
  const g = geometry.value;
  if (!g) {
    return {
      left: "50%",
      top: "50%",
    };
  }

  const barycentric = slToBarycentric(
    clamp(props.saturation, 0, 100) / 100,
    clamp(props.lightness, 0, 100) / 100,
  );

  const marker = pointFromBarycentric(
    barycentric,
    g.whiteVertex,
    g.blackVertex,
    g.hueVertex,
  );

  return {
    left: `${marker.x}px`,
    top: `${marker.y}px`,
  };
});

watch(
  () => [props.hue, props.saturation, props.lightness],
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
  if (resizeObserver) {
    resizeObserver.disconnect();
    resizeObserver = null;
  }

  if (pointerStopper) {
    pointerStopper();
    pointerStopper = null;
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

  const size = Math.round(Math.min(root.clientWidth, root.clientHeight));
  if (size <= 0) {
    canvasSize.value = 0;
    return;
  }
  const ratio = window.devicePixelRatio || 1;

  canvas.width = Math.max(1, Math.floor(size * ratio));
  canvas.height = Math.max(1, Math.floor(size * ratio));
  canvasSize.value = Math.min(canvas.width, canvas.height);
  canvas.style.width = `${size}px`;
  canvas.style.height = `${size}px`;
}

function scheduleDraw(): void {
  if (rafId) {
    return;
  }

  rafId = requestAnimationFrame(() => {
    rafId = 0;
    drawWheel();
  });
}

function drawWheel(): void {
  const canvas = canvasRef.value;
  const g = geometry.value;
  if (!canvas || !g) {
    return;
  }

  const context = canvas.getContext("2d");
  if (!context) {
    return;
  }

  context.clearRect(0, 0, canvas.width, canvas.height);

  drawHueRing(context, g);
  drawTriangle(context, g);
}

function drawHueRing(
  context: CanvasRenderingContext2D,
  g: WheelGeometry,
): void {
  const radius = (g.outerRadius + g.innerRadius) / 2;
  const lineWidth = g.outerRadius - g.innerRadius;

  context.save();
  context.lineWidth = lineWidth;
  for (let degree = 0; degree < 360; degree += 1) {
    const start = ((degree - 1) * Math.PI) / 180;
    const end = (degree * Math.PI) / 180;
    const rgb = hsvToRgb({ h: degree, s: 100, v: 100 });

    context.beginPath();
    context.strokeStyle = `rgb(${rgb.r}, ${rgb.g}, ${rgb.b})`;
    context.arc(g.center.x, g.center.y, radius, start, end);
    context.stroke();
  }
  context.restore();
}

function drawTriangle(
  context: CanvasRenderingContext2D,
  g: WheelGeometry,
): void {
  const minX = Math.max(
    0,
    Math.floor(Math.min(g.whiteVertex.x, g.blackVertex.x, g.hueVertex.x)),
  );
  const maxX = Math.min(
    context.canvas.width - 1,
    Math.ceil(Math.max(g.whiteVertex.x, g.blackVertex.x, g.hueVertex.x)),
  );
  const minY = Math.max(
    0,
    Math.floor(Math.min(g.whiteVertex.y, g.blackVertex.y, g.hueVertex.y)),
  );
  const maxY = Math.min(
    context.canvas.height - 1,
    Math.ceil(Math.max(g.whiteVertex.y, g.blackVertex.y, g.hueVertex.y)),
  );

  const width = maxX - minX + 1;
  const height = maxY - minY + 1;
  if (width <= 0 || height <= 0) {
    return;
  }

  const image = context.createImageData(width, height);
  const data = image.data;

  for (let localY = 0; localY < height; localY += 1) {
    const y = minY + localY;

    for (let localX = 0; localX < width; localX += 1) {
      const x = minX + localX;
      const point = { x, y };

      if (!pointInTriangle(point, g.whiteVertex, g.blackVertex, g.hueVertex)) {
        continue;
      }

      const bary = clampBarycentric(
        barycentricFromPoint(point, g.whiteVertex, g.blackVertex, g.hueVertex),
      );
      const sl = barycentricToSl(bary);
      const rgb = hsvToRgb({
        h: props.hue,
        s: sl.saturation * 100,
        v: sl.lightness * 100,
      });

      const offset = (localY * width + localX) * 4;
      data[offset] = rgb.r;
      data[offset + 1] = rgb.g;
      data[offset + 2] = rgb.b;
      data[offset + 3] = 255;
    }
  }

  context.putImageData(image, minX, minY);
}

function pointFromPointer(clientX: number, clientY: number): Point | null {
  const canvas = canvasRef.value;
  if (!canvas) {
    return null;
  }

  const rect = canvas.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) {
    return null;
  }

  return {
    x: clamp(clientX - rect.left, 0, rect.width),
    y: clamp(clientY - rect.top, 0, rect.height),
  };
}

function detectDragMode(point: Point, g: WheelGeometry): DragMode {
  const distance = pointDistance(point, g.center);
  if (distance <= g.outerRadius && distance >= g.innerRadius) {
    return "ring";
  }

  if (pointInTriangle(point, g.whiteVertex, g.blackVertex, g.hueVertex)) {
    return "triangle";
  }

  return "none";
}

function updateFromRing(point: Point, g: WheelGeometry): void {
  emit("change", {
    hue: angleFromCenter(point, g.center),
  });
}

function updateFromTriangle(point: Point, g: WheelGeometry): void {
  const raw = barycentricFromPoint(
    point,
    g.whiteVertex,
    g.blackVertex,
    g.hueVertex,
  );
  const sl = barycentricToSl(clampBarycentric(raw));

  emit("change", {
    saturation: sl.saturation * 100,
    lightness: sl.lightness * 100,
  });
}

function updateFromPoint(clientX: number, clientY: number): void {
  const g = geometry.value;
  const point = pointFromPointer(clientX, clientY);
  if (!g || !point) {
    return;
  }

  if (dragMode.value === "ring") {
    updateFromRing(point, g);
    return;
  }

  if (dragMode.value === "triangle") {
    updateFromTriangle(point, g);
    return;
  }

  const mode = detectDragMode(point, g);
  if (mode === "ring") {
    updateFromRing(point, g);
  } else if (mode === "triangle") {
    updateFromTriangle(point, g);
  }
}

function onPointerDown(event: PointerEvent): void {
  if (props.disabled || event.button !== 0) {
    return;
  }

  const g = geometry.value;
  const point = pointFromPointer(event.clientX, event.clientY);
  if (!g || !point) {
    return;
  }

  const mode = detectDragMode(point, g);
  if (mode === "none") {
    return;
  }

  dragMode.value = mode;
  event.preventDefault();
  updateFromPoint(event.clientX, event.clientY);

  const onPointerMove = (moveEvent: PointerEvent) => {
    moveEvent.preventDefault();
    updateFromPoint(moveEvent.clientX, moveEvent.clientY);
  };

  const onPointerUp = () => {
    dragMode.value = "none";
    emit("changeEnd");
    window.removeEventListener("pointermove", onPointerMove);
    window.removeEventListener("pointerup", onPointerUp);
    pointerStopper = null;
  };

  window.addEventListener("pointermove", onPointerMove);
  window.addEventListener("pointerup", onPointerUp, { once: true });

  pointerStopper = () => {
    dragMode.value = "none";
    window.removeEventListener("pointermove", onPointerMove);
    window.removeEventListener("pointerup", onPointerUp);
  };
}
function bindRoot(element: unknown) {
  rootRef.value = (element as { $el?: HTMLElement } | null)?.$el as typeof rootRef.value
}
</script>


<style src="../../../styles/recipes/surfaces.scss" lang="scss" />
