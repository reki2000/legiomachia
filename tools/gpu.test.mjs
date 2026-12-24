import assert from 'node:assert/strict';
import { gpuName } from '../src/ui/gpu.js';
for (const [raw, want] of [
  ['ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 (0x00002504) Direct3D11 vs_5_0 ps_5_0, D3D11)', 'GeForce RTX 3060'],
  ['ANGLE (Apple, ANGLE Metal Renderer: Apple M2, Unspecified Version)', 'Apple M2'],
  ['ANGLE (Intel, Mesa Intel(R) UHD Graphics 620 (KBL GT2), OpenGL 4.6 (Core Profile) Mesa 23.2)', 'Intel UHD Graphics 620 (KBL GT2)'],
  ['ANGLE (Intel, Intel(R) Iris(R) Xe Graphics (0x46A6) Direct3D11 vs_5_0 ps_5_0, D3D11-31.0)', 'Intel Iris Xe Graphics'],
  ['ANGLE (Qualcomm, Adreno (TM) 740, OpenGL ES 3.2)', 'Adreno 740'],
  ['NVIDIA GeForce GTX 980, or similar', 'GeForce GTX 980'],
  ['Mali-G78', 'Mali-G78'], ['Apple GPU', 'Apple GPU'],
]) assert.equal(gpuName(raw), want);
assert.match(gpuName('ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)'), /^SwiftShader/);
console.log('PASS: GPU names');
