// The dock's toggles. One drawer (army list or settings) is open at a time and the map is on or off;
// the same dock button, the drawer's own close button and Escape all close it.
const KEY = 'legioHud', DRAWERS = { army: ['armyPanel', 'bArmy'], settings: ['settingsPanel', 'bMore'] };

export function installPanels($) {
  const compact = window.matchMedia('(max-width: 900px), (max-height: 500px)');
  let saved = {}, open = null;
  try { saved = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { /* blocked or damaged: defaults */ }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch (e) { /* ignore */ } };
  function show(name) {
    open = name;
    for (const [id, [panel, button]] of Object.entries(DRAWERS)) {
      $(panel).hidden = id !== name;
      $(button).setAttribute('aria-expanded', String(id === name));
    }
  }
  // the army list is remembered on wide screens only: on a phone it would cover the field at every start
  const toggle = name => {
    const next = open === name ? null : name;
    if (!compact.matches && name === 'army') { saved.army = next === 'army'; save(); }
    show(next);
  };
  const showMap = () => { $('minimapPanel').hidden = saved.map === false; $('bMap').setAttribute('aria-pressed', String(saved.map !== false)); };
  $('bArmy').onclick = () => toggle('army');
  $('bMore').onclick = () => toggle('settings');
  $('bMap').onclick = () => { saved.map = saved.map === false; save(); showMap(); };
  for (const b of document.querySelectorAll('[data-close]')) b.onclick = () => toggle(b.dataset.close);
  window.addEventListener('keydown', e => { if (e.key === 'Escape' && open) toggle(open); });
  show(!compact.matches && saved.army !== false ? 'army' : null);
  showMap();
  return {
    compact: () => compact.matches,
    // a touch on the battlefield puts away whatever covers it
    clear() { if (open === 'settings' || (open && compact.matches)) show(null); },
    // on a small screen the orders take the drawer's place
    makeRoom() { if (compact.matches) show(null); },
  };
}
