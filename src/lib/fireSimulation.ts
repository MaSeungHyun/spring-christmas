export const FIRE_GRID = { width: 128, height: 136 } as const;
/** 압력을 푸는 횟수. 결과가 처음 버퍼에 남도록 짝수로 둔다. */
const PRESSURE_PASSES = 24;
const WORKGROUP_SIZE = 8;

const SHARED = /* wgsl */ `
const W = ${FIRE_GRID.width};
const H = ${FIRE_GRID.height};
struct Params { time: f32, dt: f32 }

fn cellIndex(x: i32, y: i32) -> u32 {
  return u32(clamp(y, 0, H - 1) * W + clamp(x, 0, W - 1));
}
fn hash(p: vec2f) -> f32 {
  let q = fract(p * vec2f(0.1031, 0.1030));
  let r = q + dot(q, q.yx + 33.33);
  return fract((r.x + r.y) * r.x);
}
fn noise(p: vec2f) -> f32 {
  let i = floor(p);
  let f = fract(p);
  let u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash(i), hash(i + vec2f(1.0, 0.0)), u.x),
    mix(hash(i + vec2f(0.0, 1.0)), hash(i + vec2f(1.0, 1.0)), u.x),
    u.y,
  );
}
`;

/** 장작 아래에서 올라오는 바람, 떠오르는 세기, 식는 빠르기. */
const FLAME = { draft: 45, buoyancy: 200, cooling: 2 } as const;

// 칸 하나는 (가로 속도, 세로 속도, 온도, 빈칸)이고, 속도의 단위는 초당 칸 수다.
const COMPUTE_SHADER = /* wgsl */ `
${SHARED}
const DRAFT = f32(${FLAME.draft});
const EXPANSION = 0.8;
// 계산이 튀지 않게 하는 속도의 한계 (초당 칸).
const MAX_SPEED = 240.0;
const BUOYANCY = f32(${FLAME.buoyancy});
const COOLING = f32(${FLAME.cooling});
@group(0) @binding(0) var<uniform> params: Params;
@group(0) @binding(1) var<storage, read> source: array<vec4f>;
@group(0) @binding(2) var<storage, read_write> result: array<vec4f>;
@group(0) @binding(3) var<storage, read> pressure: array<f32>;
@group(0) @binding(4) var<storage, read_write> nextPressure: array<f32>;
@group(0) @binding(5) var<storage, read_write> divergence: array<f32>;

fn at(x: i32, y: i32) -> vec4f { return source[cellIndex(x, y)]; }
fn sampleSource(p: vec2f) -> vec4f {
  let q = clamp(p, vec2f(0.0), vec2f(f32(W - 1), f32(H - 1)));
  let i = vec2i(floor(q));
  let f = fract(q);
  return mix(mix(at(i.x, i.y), at(i.x + 1, i.y), f.x), mix(at(i.x, i.y + 1), at(i.x + 1, i.y + 1), f.x), f.y);
}
fn curl(x: i32, y: i32) -> f32 {
  return 0.5 * (at(x + 1, y).y - at(x - 1, y).y - at(x, y + 1).x + at(x, y - 1).x);
}

@compute @workgroup_size(${WORKGROUP_SIZE}, ${WORKGROUP_SIZE})
fn advect(@builtin(global_invocation_id) id: vec3u) {
  if (id.x >= u32(W) || id.y >= u32(H)) { return; }
  let x = i32(id.x);
  let y = i32(id.y);
  let p = vec2f(f32(x), f32(y));
  let dt = params.dt;
  // 가운데 속도로 한 번 더 거슬러 올라가 소용돌이가 뭉개지지 않게 한다.
  let middle = p - at(x, y).xy * dt * 0.5;
  var cell = sampleSource(p - sampleSource(middle).xy * dt);

  // 뜨거운 곳은 빨리 식어 불꽃의 끝이 뾰족하게 갈라진다.
  let heat = cell.z;
  cell.z = max(heat - dt * (0.3 + COOLING * heat * heat), 0.0);

  let gradient = 0.5 * vec2f(
    abs(curl(x + 1, y)) - abs(curl(x - 1, y)),
    abs(curl(x, y + 1)) - abs(curl(x, y - 1)),
  );
  let direction = gradient / (length(gradient) + 0.001);
  let spin = vec2f(direction.y, -direction.x) * curl(x, y);
  let gust = noise(vec2f(p.x * 0.06, p.y * 0.05 - params.time * 2.4)) - 0.5;
  cell.x += dt * (spin.x * 4.0 + gust * 190.0 * cell.z);
  cell.y += dt * (spin.y * 4.0 + BUOYANCY * cell.z);
  let drag = exp(-0.9 * dt);
  cell.x *= drag;
  cell.y *= drag;

  // 장작 위의 불씨. 자리마다 세기가 따로 일렁인다.
  if (y < 5) {
    let across = abs(p.x / f32(W) - 0.5) * 2.0;
    let bed = smoothstep(0.78, 0.35, across);
    let flicker = noise(vec2f(p.x * 0.085, params.time * 1.7)) * 0.65 + noise(vec2f(p.x * 0.22 + 40.0, params.time * 4.0)) * 0.35;
    let ember = bed * smoothstep(0.3, 0.62, flicker) * 1.2;
    cell.z = max(cell.z, ember);
  }
  if (x == 0 || x == W - 1) { cell.x = 0.0; }
  // 아래에서 바람이 고르게 들어와, 불길이 한 줄기로 모이지 않는다.
  if (y < 2) { cell.y = DRAFT; }
  cell.x = clamp(cell.x, -MAX_SPEED, MAX_SPEED);
  cell.y = clamp(cell.y, -MAX_SPEED, MAX_SPEED);
  result[cellIndex(x, y)] = vec4f(cell.xyz, 0.0);
}

@compute @workgroup_size(${WORKGROUP_SIZE}, ${WORKGROUP_SIZE})
fn diverge(@builtin(global_invocation_id) id: vec3u) {
  if (id.x >= u32(W) || id.y >= u32(H)) { return; }
  let x = i32(id.x);
  let y = i32(id.y);
  // 장작 가까이에서는 타는 기체가 조금 부푼다.
  let expansion = EXPANSION * smoothstep(0.25, 0.9, at(x, y).z) * smoothstep(34.0, 6.0, f32(y));
  divergence[cellIndex(x, y)] = 0.5 * (at(x + 1, y).x - at(x - 1, y).x + at(x, y + 1).y - at(x, y - 1).y) - expansion;
}

@compute @workgroup_size(${WORKGROUP_SIZE}, ${WORKGROUP_SIZE})
fn relax(@builtin(global_invocation_id) id: vec3u) {
  if (id.x >= u32(W) || id.y >= u32(H)) { return; }
  let x = i32(id.x);
  let y = i32(id.y);
  // 위쪽은 굴뚝으로 열려 있어 압력이 0이다.
  var above = 0.0;
  if (y < H - 1) { above = pressure[cellIndex(x, y + 1)]; }
  let around = pressure[cellIndex(x - 1, y)] + pressure[cellIndex(x + 1, y)] + pressure[cellIndex(x, y - 1)] + above;
  nextPressure[cellIndex(x, y)] = (around - divergence[cellIndex(x, y)]) * 0.25;
}

@compute @workgroup_size(${WORKGROUP_SIZE}, ${WORKGROUP_SIZE})
fn project(@builtin(global_invocation_id) id: vec3u) {
  if (id.x >= u32(W) || id.y >= u32(H)) { return; }
  let x = i32(id.x);
  let y = i32(id.y);
  var above = 0.0;
  if (y < H - 1) { above = pressure[cellIndex(x, y + 1)]; }
  var cell = at(x, y);
  cell.x -= 0.5 * (pressure[cellIndex(x + 1, y)] - pressure[cellIndex(x - 1, y)]);
  cell.y -= 0.5 * (above - pressure[cellIndex(x, y - 1)]);
  result[cellIndex(x, y)] = cell;
}
`;

const RENDER_SHADER = /* wgsl */ `
${SHARED}
@group(0) @binding(0) var<uniform> params: Params;
@group(0) @binding(1) var<storage, read> cells: array<vec4f>;

struct Corner { @builtin(position) position: vec4f, @location(0) uv: vec2f }

@vertex
fn vertexMain(@builtin(vertex_index) index: u32) -> Corner {
  let uv = vec2f(f32((index << 1u) & 2u), f32(index & 2u));
  return Corner(vec4f(uv * 2.0 - 1.0, 0.0, 1.0), uv);
}

fn heatAt(p: vec2f) -> f32 {
  let q = clamp(p, vec2f(0.0), vec2f(f32(W - 1), f32(H - 1)));
  let i = vec2i(floor(q));
  let f = fract(q);
  let u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(cells[cellIndex(i.x, i.y)].z, cells[cellIndex(i.x + 1, i.y)].z, u.x),
    mix(cells[cellIndex(i.x, i.y + 1)].z, cells[cellIndex(i.x + 1, i.y + 1)].z, u.x),
    u.y,
  );
}

@fragment
fn fragmentMain(corner: Corner) -> @location(0) vec4f {
  let p = corner.uv * vec2f(f32(W), f32(H)) - 0.5;
  // 시뮬레이션 칸보다 잔 결을 노이즈로 살짝 더한다.
  let grain = noise(vec2f(p.x * 0.3, p.y * 0.16 - params.time * 11.0));
  let heat = heatAt(p + vec2f(grain - 0.5, 0.0) * 1.6) * (0.86 + 0.28 * grain);
  // 온도가 오르며 검붉은색, 주황색, 노란색을 지나 흰색에 가까워진다.
  var color = vec3f(
    smoothstep(0.02, 0.36, heat),
    pow(smoothstep(0.08, 0.72, heat), 1.35) * 0.86,
    pow(smoothstep(0.34, 1.05, heat), 2.0) * 0.62,
  );
  // 네모난 가장자리가 보이지 않게 한다.
  let edge = smoothstep(0.0, 0.08, corner.uv.x) * smoothstep(1.0, 0.92, corner.uv.x) * smoothstep(1.0, 0.86, corner.uv.y);
  color *= edge * smoothstep(0.0, 0.03, corner.uv.y);
  return vec4f(color, 1.0);
}
`;

export interface FireSimulation {
  /** 한 단계를 계산하고 불을 `target`에 그린다. */
  step: (seconds: number, target: GPUTextureView) => void;
  destroy: () => void;
}

/** 부력과 소용돌이가 있는 2차원 유체로 불을 계산한다. */
export function createFireSimulation(device: GPUDevice, format: GPUTextureFormat): FireSimulation {
  const cellCount = FIRE_GRID.width * FIRE_GRID.height;
  const createStorage = (bytesPerCell: number) =>
    device.createBuffer({ size: cellCount * bytesPerCell, usage: GPUBufferUsage.STORAGE });
  const cells = [createStorage(16), createStorage(16)];
  const pressures = [createStorage(4), createStorage(4)];
  const divergence = createStorage(4);
  const params = device.createBuffer({ size: 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });

  const layout = device.createBindGroupLayout({
    entries: (["uniform", "read-only-storage", "storage", "read-only-storage", "storage", "storage"] as const).map(
      (type, binding) => ({ binding, visibility: GPUShaderStage.COMPUTE, buffer: { type } }),
    ),
  });
  const bind = (from: number, to: number, pressureFrom: number, pressureTo: number) =>
    device.createBindGroup({
      layout,
      entries: [params, cells[from], cells[to], pressures[pressureFrom], pressures[pressureTo], divergence].map(
        (buffer, binding) => ({ binding, resource: { buffer } }),
      ),
    });
  const advectGroup = bind(0, 1, 0, 1);
  const evenGroup = bind(1, 0, 0, 1);
  const oddGroup = bind(1, 0, 1, 0);

  const module = device.createShaderModule({ code: COMPUTE_SHADER });
  const pipelineLayout = device.createPipelineLayout({ bindGroupLayouts: [layout] });
  const [advect, diverge, relax, project] = ["advect", "diverge", "relax", "project"].map((entryPoint) =>
    device.createComputePipeline({ layout: pipelineLayout, compute: { module, entryPoint } }),
  );
  const renderModule = device.createShaderModule({ code: RENDER_SHADER });
  const renderPipeline = device.createRenderPipeline({
    layout: "auto",
    vertex: { module: renderModule, entryPoint: "vertexMain" },
    fragment: { module: renderModule, entryPoint: "fragmentMain", targets: [{ format }] },
  });
  const renderGroup = device.createBindGroup({
    layout: renderPipeline.getBindGroupLayout(0),
    entries: [params, cells[0]].map((buffer, binding) => ({ binding, resource: { buffer } })),
  });
  let time = 0;

  return {
    step: (seconds, target) => {
      time += seconds;
      device.queue.writeBuffer(params, 0, new Float32Array([time, seconds, 0, 0]));
      const encoder = device.createCommandEncoder();
      const pass = encoder.beginComputePass();
      const run = (pipeline: GPUComputePipeline, group: GPUBindGroup) => {
        pass.setPipeline(pipeline);
        pass.setBindGroup(0, group);
        pass.dispatchWorkgroups(
          Math.ceil(FIRE_GRID.width / WORKGROUP_SIZE),
          Math.ceil(FIRE_GRID.height / WORKGROUP_SIZE),
        );
      };
      run(advect, advectGroup);
      run(diverge, evenGroup);
      for (let index = 0; index < PRESSURE_PASSES; index += 1) run(relax, index % 2 === 0 ? evenGroup : oddGroup);
      run(project, evenGroup);
      pass.end();

      const draw = encoder.beginRenderPass({
        colorAttachments: [{ view: target, loadOp: "clear", storeOp: "store", clearValue: [0, 0, 0, 1] }],
      });
      draw.setPipeline(renderPipeline);
      draw.setBindGroup(0, renderGroup);
      draw.draw(3);
      draw.end();
      device.queue.submit([encoder.finish()]);
    },
    destroy: () => [...cells, ...pressures, divergence, params].forEach((buffer) => buffer.destroy()),
  };
}
