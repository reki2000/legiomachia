// Which GPU draws the page, and switching to another one.
// A page cannot name a GPU: it can only ask for a 'high-performance' or a 'low-power' one and
// see what it gets. The choice belongs to the machine, so it lives in localStorage, not in the URL.
import { L } from '../i18n.js';

const KEY = 'legiomachia.gpu', PREFS = ['high-performance', 'low-power'];

export function gpuPref() {
  try { if (localStorage.getItem(KEY) === 'low-power') return 'low-power'; } catch (e) { /* storage may be blocked */ }
  return 'high-performance';
}

// the hardware's name out of the driver's string, e.g.
// "ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 (0x2504) Direct3D11 vs_5_0 ps_5_0, D3D11)" -> "GeForce RTX 3060"
export function gpuName(raw) {
  let s = String(raw || '').trim();
  const angle = /^ANGLE \((.*)\)$/.exec(s);
  if (angle) { const parts = angle[1].split(', '); s = parts.length > 2 ? parts.slice(1, -1).join(', ') : parts[parts.length - 1]; }
  if (/swiftshader/i.test(s)) s = 'SwiftShader';
  s = s.replace(/^ANGLE Metal Renderer: /, '').replace(/\s*\(0x[0-9a-f]+\)/i, '').replace(/\s+(Direct3D|OpenGL|Vulkan).*$/, '')
    .replace(/\((R|TM)\)/gi, '').replace(/^Mesa /, '').replace(/^NVIDIA (?=GeForce)/, '').replace(/, or similar$/, '').replace(/\/PCIe.*$/, '').replace(/\s+/g, ' ').trim();
  if (/swiftshader|llvmpipe|basic render/i.test(s)) s += L('（CPU描画）', ' (CPU)');
  return s || L('不明なGPU', 'Unknown GPU');
}

function rendererOf(gl) {
  const own = gl.getParameter(gl.RENDERER);
  if (own && !/^WebKit WebGL$/.test(own)) return own; // Firefox puts the name here and warns about the extension
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  return (ext && gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) || own;
}

// name of the GPU a fresh context gets for this preference
function probe(powerPreference) {
  const gl = document.createElement('canvas').getContext('webgl2', { powerPreference });
  if (!gl) return null;
  const name = gpuName(rendererOf(gl));
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return name;
}

// With this page's own context alive the browser may keep a probe on the same GPU, so WebGPU's
// adapter list, where there is one, is asked as well.
async function adapterOf(powerPreference) {
  try {
    const i = (await navigator.gpu.requestAdapter({ powerPreference })).info;
    return [i.vendor, i.architecture, i.device, i.description].filter(Boolean).join(' ');
  } catch (e) { return ''; }
}

export async function detectGpus(gl) {
  const pref = gpuPref(), other = PREFS.find(p => p !== pref), name = gpuName(rendererOf(gl));
  const found = probe(other), [mine, theirs] = await Promise.all([adapterOf(pref), adapterOf(other)]);
  if (found && found !== name) return { name, other: { pref: other, name: found } };
  if (mine && theirs && mine !== theirs) return { name, other: { pref: other, name: theirs } };
  return { name, other: null };
}

export function installGpu(el, gl, reload) {
  const btn = el.querySelector('button'), menu = el.querySelector('div');
  const name = gpuName(rendererOf(gl));
  btn.textContent = 'WebGL2 ・ ' + name;
  btn.title = L('描画に使っているGPU: ', 'GPU in use: ') + name;
  const close = () => { menu.hidden = true; btn.setAttribute('aria-expanded', 'false'); };
  const label = p => p === 'low-power' ? L('省電力', 'Low power') : L('高性能', 'High performance');
  const row = (tag, text, cls = '') => { const r = document.createElement(tag); r.textContent = text; r.className = cls; menu.appendChild(r); return r; };
  btn.onclick = async () => {
    if (!menu.hidden) { close(); return; }
    menu.hidden = false; btn.setAttribute('aria-expanded', 'true');
    menu.replaceChildren(); row('p', L('GPUを調べています…', 'Looking for GPUs…'));
    const { other } = await detectGpus(gl);
    menu.replaceChildren();
    row('p', '✓ ' + name, 'on');
    if (other) {
      row('button', `${other.name} (${label(other.pref)})`).onclick = () => {
        try { localStorage.setItem(KEY, other.pref); } catch (e) { row('p', L('設定を保存できないため切り替えられません', 'Cannot switch: this browser blocks storage')); return; }
        reload();
      };
      row('p', L('切り替えると戦闘は最初からになります', 'Switching restarts the battle'));
    } else {
      row('p', L('切り替えられるGPUは見つかりません。複数ある場合は、OSのグラフィック設定でブラウザに割り当てられます', 'No other GPU to switch to. If this machine has one, assign it to the browser in the system graphics settings'));
      if (gpuPref() === 'low-power') row('button', L('高性能の指定に戻す', 'Ask for high performance again')).onclick = () => { try { localStorage.removeItem(KEY); } catch (e) { /* ignore */ } reload(); };
    }
  };
  document.addEventListener('pointerdown', e => { if (!el.contains(e.target)) close(); });
}
