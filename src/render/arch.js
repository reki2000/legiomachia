// Architecture styles per culture (render only — footprints, heights and
// obstacles never change with the style). The stage's style is resolved in
// main.js: a reskin imposed by a pack scenario (a Japanese castle, the walls of
// Constantinople, a lake city...) brings that battlefield's style; any other
// stage takes the active era selection (team 1's pack in a dream match).
//
// wall / wallS   fortress masonry colours and surface (build-kit M)
// house / roof   wall and roof colours of ordinary buildings
// timber / trim  framing timber; painted or dressed trim
// homes          house builders (buildings.js, buildings-more.js), picked per house
// ware / civic   warehouse builder(s); the settlement's one monumental building
// parapet        battlement of walls and towers (fort.js)
// tower / gate   tower body and cap; gatehouse
// keep           citadel building for a render-only 'keep' / 'tenshu' struct
// beacon / rig   harbour light; ship and boat type (fort.js, ships.js)
// fence          low village walls
import { M } from './build-kit.js';

const rome = {
  wall: [0x9a8f7a, 0x958a74, 0xa39884], wallS: M.block, house: [0xd8c4a0, 0xcfae86, 0xddd0b4], roof: [0xa8543a, 0xb2603f, 0x9a4c36],
  timber: 0x6a4a2c, trim: 0x8c2f22, door: 0x5a3a1e, stone: 0xc8bfab,
  homes: ['domus', 'insula', 'taberna', 'peristyle', 'cottage', 'domus'], ware: ['horreum', 'horreum', 'granary'], civic: 'temple',
  parapet: 'merlon', tower: 'roman', gate: 'roman', keep: null, beacon: 'pharos', rig: 'square', fence: 'stone',
};
const china = {
  wall: [0x8f8d84, 0x8a877c, 0x99968c], wallS: M.brick, house: [0xe0d4ba, 0xd6c8aa, 0xe6dcc6], roof: [0x5b646b, 0x666f75, 0x535b62],
  timber: 0x7a2a20, trim: 0x2f6a5a, door: 0x7a2020, stone: 0xa09a8c,
  homes: ['siheyuan', 'chineseShop', 'teaHouse', 'horseHead', 'siheyuan'], ware: 'chineseWare', civic: 'pagoda',
  parapet: 'fine', tower: 'pavilion', gate: 'pavilion', keep: 'palace', beacon: 'pagoda', rig: 'junk', fence: 'plaster',
};
const byzantine = {
  wall: [0xc2b394, 0xb9aa8a, 0xcabd9f], wallS: M.band, house: [0xcdb08a, 0xc3a27c, 0xd8c3a0], roof: [0xa65c40, 0x9c5439, 0xb0674a],
  timber: 0x5e432c, trim: 0x9a5a44, door: 0x4a3826, stone: 0xc9bfa8, lead: 0x7f888c,
  homes: ['byzHouse', 'loggia', 'taberna', 'domedHouse', 'byzHouse'], ware: ['horreum', 'domedHouse'], civic: 'byzChurch',
  parapet: 'merlon', tower: 'roman', gate: 'golden', keep: 'hagia', beacon: 'pharos', rig: 'lateen', fence: 'stone',
};

export const ARCH = {
  rome,
  greece: {
    ...rome, wall: [0xcfc8b4, 0xc7bfa9, 0xd8d1be], house: [0xefeade, 0xe7e1cf, 0xf4efe2], roof: [0xb06a48, 0xa85f3f, 0xba7552],
    trim: 0x33567e, door: 0x6a4a2c, stone: 0xe6e0d0,
    homes: ['pastas', 'pyrgos', 'taberna', 'peristyle', 'cottage', 'pastas'], ware: ['stoa', 'granary'], civic: 'temple', tower: 'greek', gate: 'greek',
  },
  carthage: {
    ...rome, wall: [0xc9ae82, 0xc2a67a, 0xd0b68a], house: [0xe0c69c, 0xd4b78a, 0xeadab8], roof: [0xcbb28a, 0xc2a880, 0xd4bd98],
    timber: 0x6e5030, trim: 0x8a3a2a, door: 0x5a4028, stone: 0xd8c6a2,
    homes: ['punic', 'souk', 'punicBlock', 'adobe', 'punic'], ware: ['adobeWare', 'souk'], civic: 'punicTemple', parapet: 'round', tower: 'flat', gate: 'punic',
  },
  japan: {
    wall: [0x7d7a72, 0x76736b, 0x86837a], wallS: M.rubble, house: [0xe9e3d3, 0xdfd7c2, 0xefe9da], roof: [0x3a3f47, 0x343941, 0x42474f],
    thatch: [0x8a7550, 0x7d6a48, 0x957f59], timber: 0x3e2c20, trim: 0x9a3a28, door: 0x4a3424, stone: 0x86827a,
    homes: ['minka', 'machiya', 'itaya', 'minka', 'buke', 'kuraSmall'], town: ['machiya', 'buke', 'machiya', 'kuraSmall', 'itaya'], ware: 'kura', civic: 'shrine',
    parapet: 'dobei', tower: 'yagura', gate: 'yaguramon', keep: 'tenshu', beacon: 'lantern', rig: 'sekibune', fence: 'bamboo',
  },
  china1: { // Warring States - Han: rammed earth, no brick facing yet; que gate towers
    ...china, wall: [0xb59c70, 0xac9367, 0xbda67b], wallS: M.earth, house: [0xc9ac7c, 0xbfa173, 0xd3b98c], roof: [0x747873, 0x6b6f6a, 0x7d817b],
    timber: 0x5a3426, trim: 0x8a2a20, homes: ['siheyuan', 'hanTower', 'chineseShop', 'rammedHouse', 'rammedHouse'], civic: 'chineseHall',
  },
  china,
  china3: { ...china, wall: [0x7d8084, 0x777a7e, 0x868a8d], roof: [0x4e5a60, 0x59666b, 0x475157], trim: 0x2a5a7a },
  korea: {
    ...china, wall: [0x97917f, 0x8e8877, 0xa09a88], wallS: M.rubble, house: [0xe6dcc4, 0xdccfb2, 0xeee6d2], roof: [0x3f464d, 0x383f46, 0x474e55],
    thatch: [0xa08c60, 0x957f54, 0xab976b], timber: 0x5e3a28, trim: 0x256e5e, door: 0x5a3424, stone: 0x9a9484,
    homes: ['choga', 'neowa', 'choga', 'hanok', 'nugak'], town: ['hanok', 'choga', 'nugak', 'hanok', 'neowa'], ware: ['hanok', 'neowa'], civic: 'koreanHall',
    parapet: 'coped', fence: 'stone', beacon: 'lantern',
  },
  eu1: { // timber and earth: ringwork ramparts, longhouses
    wall: [0x7a5a3a, 0x705234, 0x846342], wallS: M.log, house: [0xa98a5e, 0x9c7e54, 0xb4966a], roof: [0x8c7748, 0x806b40, 0x978252],
    timber: 0x553c24, trim: 0x8a4a2a, door: 0x4a3420, stone: 0x8a8474,
    homes: ['longhouse', 'wattle', 'pithouse', 'logHouse', 'longhouse'], ware: ['timberBarn', 'logHouse'], civic: 'stave',
    parapet: 'stake', tower: 'timber', gate: 'timber', keep: 'motte', beacon: 'timber', rig: 'longship', fence: 'wattle',
  },
  eu2: {
    wall: [0xa49a86, 0x9d937f, 0xaca38f], wallS: M.block, house: [0xb8ac94, 0xaea088, 0xc4b89e], roof: [0x8f7a4e, 0x9a4e36, 0x857046],
    timber: 0x5a4028, trim: 0x2f4f9a, door: 0x4a3420, stone: 0xa89e8a, slate: 0x5a5f68,
    homes: ['cruck', 'stoneHouse', 'towerHouse', 'forge', 'cruck'], ware: 'titheBarn', civic: 'romanesque',
    parapet: 'merlon', tower: 'round', gate: 'twin', keep: 'donjon', beacon: 'square', rig: 'cog', fence: 'wattle',
  },
  eu3: {
    wall: [0x99917e, 0x918972, 0xa1988a], wallS: M.block, house: [0xe4dac2, 0xdccfb0, 0xe9dfca], roof: [0x565b66, 0x4d525c, 0x8a4a36],
    timber: 0x3e2c1e, trim: 0x7a2a2a, door: 0x3a2e20, stone: 0x9c9482, slate: 0x4a4f5a,
    homes: ['halfTimber', 'guildHouse', 'inn', 'halfTimber', 'forge'], ware: 'titheBarn', civic: 'gothic',
    parapet: 'machicolis', tower: 'round', gate: 'twin', keep: 'donjon', beacon: 'square', rig: 'cog', fence: 'stone',
  },
  mongol: {
    ...china, wall: [0xb59f78, 0xac956e, 0xbda883], wallS: M.earth, house: [0xeae4d4, 0xe0d8c4, 0xf0ebdd], roof: [0xd8ceb6, 0xcfc4aa, 0xe0d8c4],
    timber: 0x8a4a2a, trim: 0x2a5a8a, door: 0xa04a2a, homes: ['ger', 'gerPair', 'maikhan', 'ger'], ware: 'chineseWare', civic: 'greatGer', fence: 'wattle', keep: null,
  },
  byzantine,
  ottoman: {
    ...byzantine, house: [0xe2d4b4, 0xd2bf98, 0xc98f6c], wallS: M.block, wall: [0xb3a58c, 0xab9e83, 0xbbae96], trim: 0x2a6a5a,
    homes: ['konak', 'souk', 'loggia', 'konak', 'domedHouse'], civic: 'mosque', gate: 'ottoman', keep: 'mosque',
  },
  india: {
    wall: [0xbb8060, 0xb2765a, 0xc48a66], wallS: M.block, house: [0xdcb48a, 0xd2a478, 0xe6c49c], roof: [0xc89468, 0xbe895e, 0xd2a076],
    timber: 0x5e3a22, trim: 0xf0e4cc, door: 0x54331e, stone: 0xc89a72,
    homes: ['haveli', 'bangla', 'souk', 'mudHut', 'haveli', 'adobe'], ware: ['adobeWare', 'souk'], civic: 'shikhara',
    parapet: 'kangura', tower: 'bastion', gate: 'rajput', keep: 'haveliPalace', beacon: 'square', rig: 'lateen', fence: 'stone', thatch: [0xa08a58, 0x94804f, 0xac9663],
  },
  aztec: {
    wall: [0xc9bda6, 0xbfb29a, 0xd4c9b4], wallS: M.plaster, house: [0xeee6d4, 0xe2d6bf, 0xf3eddf], roof: [0xe0d4bc, 0xd6c9b0, 0xe8dec8],
    timber: 0x6a4a2c, trim: 0xa8382a, door: 0x4e3a24, stone: 0xb4a78e, thatch: [0xa38d58, 0x97814e, 0xaf9963],
    homes: ['calli', 'calpulli', 'temazcal', 'mudHut', 'calli'], ware: ['calpulli', 'calli'], civic: 'teocalli',
    parapet: 'stepped', tower: 'flat', gate: 'punic', keep: 'templo', beacon: 'teocalli', rig: 'canoe', fence: 'stone',
  },
};
// reskin keys set by era deployments -> the architecture they imply
export const RESKIN_ARCH = {
  castle: 'japan', 'castle-eu': 'eu2', 'castle-cn': 'china3', 'castle-kr': 'korea', constantinople: 'byzantine',
  desert: 'carthage', lakecity: 'aztec', longship: 'eu1',
};
