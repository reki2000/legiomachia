// Install at the original bootstrap point; no DOM access during import.
import { L } from '../i18n.js';

export function installPanels($) {
  const PANEL_DEFS = L([['status', '状態'], ['controls', '操作'], ['tree', '編成'], ['selPanel', '選択'], ['soldier', '兵士'], ['minimapPanel', '地図'], ['perfHud', '性能']], [['status', 'Status'], ['controls', 'Controls'], ['tree', 'Army'], ['selPanel', 'Selection'], ['soldier', 'Soldier'], ['minimapPanel', 'Map'], ['perfHud', 'Perf']]);
  let panelState = {};
  try { panelState = JSON.parse(localStorage.getItem('legioPanels') || '{}'); } catch (e) { panelState = {}; }
  if (!localStorage.getItem('legioPanels') && (window.innerWidth <= 700 || window.innerHeight <= 500)) panelState.tree = 1;
  function applyPanels() {
    const L = $('launcher');
    L.innerHTML = '';
    for (const [id, label] of PANEL_DEFS) {
      const el = $(id);
      const closed = !!panelState[id];
      el.classList.toggle('pclosed', closed);
      if (closed) {
        const b = document.createElement('button');
        b.textContent = label;
        b.onclick = () => { delete panelState[id]; savePanels(); applyPanels(); };
        L.appendChild(b);
      }
    }
    L.hidden = !L.children.length;
    // a closed perf HUD must not leave the selection panel floating high
    $('hud').classList.toggle('perf-on', $('cPerf').checked && !panelState.perfHud);
  }
  function savePanels() { try { localStorage.setItem('legioPanels', JSON.stringify(panelState)); } catch (e) {} }
  function ensurePanelButton(id) {
    const el = $(id);
    if (!el || el.querySelector(':scope > .pClose')) return;
    const b = document.createElement('button');
    b.className = 'pClose'; b.textContent = '×'; b.title = L('閉じる', 'Close');
    b.onclick = () => { panelState[id] = 1; savePanels(); applyPanels(); };
    el.appendChild(b);
  }
  for (const [id] of PANEL_DEFS) ensurePanelButton(id);
  applyPanels();

  return { ensurePanelButton };
}
