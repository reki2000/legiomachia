// English for the static HUD text in index.html. translateDom() runs once at
// startup (before main.js reads any panel's text); dynamic strings use L() at
// their call sites instead. Keys are the trimmed Japanese text nodes / titles.
import { EN } from '../i18n.js';

const MAP = {
  '古代会戦シミュレーター': 'Legiomachia',
  '軍団': 'Legion', '東方王国': 'Eastern Kingdom',
  '舞台': 'Stage', '天候': 'Weather', '勝利条件': 'Victory', '規模': 'Size', '速度': 'Speed', 'カメラ': 'Camera', '時代': 'Era',
  '開戦': 'Start', '一時停止': 'Pause', '編成': 'Army', '地図': 'Map', '戦い': 'Battle', '画面と音': 'Display and sound', '操作説明': 'How to play',
  '変えると配置からやり直す': 'Changing these restarts the battle', '最初からやり直す': 'Restart the battle', '開戦 (Enter)': 'Start (Enter)', '一時停止 (Space)': 'Pause (Space)', '設定': 'Settings',
  '性能表示': 'Performance', '詳細': 'More', 'シード': 'Seed', '自軍の時代': 'Our era', '敵軍の時代': 'Enemy era',
  '平原の会戦': 'Open Field', '丘陵の会戦': 'Rolling Hills', '森の会戦': 'Forest', '峡谷の隘路': 'Canyon Pass',
  '落橋の渡河戦': 'River Crossing', '港の上陸戦': 'Harbour Landing', '攻城戦': 'Siege', '沼地の戦い': 'Marsh',
  '村落戦': 'Village', '峠の伏撃': 'Mountain Ambush', '凍河の戦い': 'Frozen River', '決壊洪水': 'Dam Burst',
  '燃える都': 'Burning City', '崩れる峠': 'Landslide Pass', '海戦接舷': 'Galley Boarding', '火攻めの森': 'Forest Fire',
  '海岸平野': 'Coastal Plain', '関門の戦い': 'Walled Pass', '農村地帯': 'Farmland',
  '晴れ': 'Clear', '霧': 'Fog', '雨': 'Rain', '夕暮れ': 'Dusk', '夜': 'Night', '雪': 'Snow',
  '殲滅戦': 'Annihilation', '拠点占領': 'Capture', '増援': 'Reinforcements', '輜重護衛': 'Escort',
  '小 (~800)': 'Small (~800)', '中 (~2000)': 'Medium (~2000)', '大 (~4500)': 'Large (~4500)',
  '特大 (~10000)': 'Huge (~10000)', '超大 (~20000)': 'Massive (~20000)',
  '映画 (3)': 'Cinematic (3)', '自由 (1)': 'Free (1)', '俯瞰 (4)': 'Overview (4)', '主観 (5)': 'POV (5)',
  '戦況の経過': 'How the battle went', '同じシードで再戦': 'Rematch (same seed)', 'この戦いのURLをコピー': 'Copy link to this battle',
  '閉じる': 'Close',
  '停止': 'Hold', '前進': 'Advance', '突撃': 'Charge', '射撃': 'Fire', '後退': 'Fall back', 'AIに任せる': 'AI command',
  '隊形': 'Formation', '密集': 'Tight', '通常': 'Normal', '散開': 'Loose',
  '工兵タスク ▸': 'Engineer tasks ▸', '工兵': 'Engineers', '防御杭を設置': 'Plant stakes', '梯子を掛ける': 'Raise ladders',
  '舟橋を架ける': 'Build a pontoon', '木橋を落とす': 'Demolish the bridge', '城門を破る': 'Ram the gate', '火を放つ': 'Set fire', '瓦礫を除去': 'Clear rubble',
  'WASD/矢印: 移動 ・ Q/E: 回転 ・ R/F: 俯角 ・ ホイール: ズーム': 'WASD/arrows: move · Q/E: rotate · R/F: tilt · wheel: zoom',
  '中ドラッグ / Alt+左ドラッグ: 視点回転': 'Middle drag / Alt+left drag: orbit',
  '左クリック/ドラッグ: 部隊選択 (Shiftで追加) ・ 兵をクリックで個人情報': 'Left click/drag: select regiments (Shift adds) · click a soldier for his card',
  '右クリック: 移動 / 敵をクリックで攻撃 (右ドラッグで向き指定)': 'Right click: move / attack an enemy (right drag sets facing)',
  '工兵選択中の右クリック: 川→舟橋, 橋→破壊, 城壁→梯子, 地面→防御杭': 'Right click with engineers: river → pontoon, bridge → demolish, wall → ladder, ground → stakes',
  '編成: 将を選ぶと配下の全部隊を選択': 'Army: click a commander to select all his regiments',
  'T: 兵を追跡 ・ Z: スロー ・ Tab: 部隊を順に選択 ・ M: BGM': 'T: follow a soldier · Z: slow motion · Tab: cycle regiments · M: music',
  'ミニマップ (右下): クリック/ドラッグでその地点へカメラ移動': 'Minimap (bottom right): click/drag to move the camera there',
  'タッチ: 1本指で地面をつかんで移動 ・ 2本指でズーム/回転 ・ タップで部隊選択 ・ 戦場名をタップで舞台を選ぶ': 'Touch: one finger drags the ground · two fingers zoom/rotate · tap selects · tap the battlefield name to pick a stage',
  '性能表示: FPS・処理時間・画質レベル (Q0–Q3、自動調整) を表示': 'Performance: shows FPS, step times and the quality level (Q0–Q3, adaptive)',
  '終了後: 戦果画面で戦績・殊勲者・経過を確認、URLコピーで戦いを共有': 'Afterwards: the results show losses, the hero and the timeline; copy the link to share the battle',
};

export function translateDom(root = document.body) {
  if (!EN) return;
  document.documentElement.lang = 'en';
  document.title = MAP[document.title] || document.title;
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    const t = n.nodeValue.trim();
    if (t && MAP[t]) n.nodeValue = n.nodeValue.replace(t, MAP[t]);
  }
  for (const el of root.querySelectorAll('[title]')) if (MAP[el.title]) el.title = MAP[el.title];
}
