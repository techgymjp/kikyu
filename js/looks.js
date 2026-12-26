// 10回の飛行それぞれの季節と天気。色と空、降るもの。結果（sim.js）には影響しない。
// air: 舞うもの・降るもの。その場の風に流されるので、風を読む手がかりにもなる。
const PADDY = { fog: 0xe9cdb8, land: 0x6f7548, hemi: [0xd6defa, 0x9a7a58, 2.0], light: [0xffd3a0, 2.7, -0.8, 0.75, 0.55],
  sky: [[0, '#3f679c'], [0.4, '#6f8fb8'], [0.66, '#b3aebb'], [0.82, '#e3b8a6'], [0.93, '#f3cda6'], [1, '#eccfb8']],
  clouds: ['244,222,222', '255,214,184'], sun: [-330, 215], hills: [0xa58f9f, 0x7f7a86, 0x62694f],
  greens: [0x7f9a45, 0x748f40, 0x8ea24b, 0xa89a4c, 0x688340, 0x98a552, 0xb3a558], wet: 0.12, water: [0xcdb9ae, 0xaeb0b8],
  trees: [0x66793f, 0x56703c, 0x7a8344, 0x4c6540] };
const RIVER = { ...PADDY, fog: 0xd9dcdc, land: 0x74804a, hemi: [0xdfeaff, 0x8a8260, 2.2], light: [0xfff0d2, 2.7, -0.7, 0.9, 0.45],
  sky: [[0, '#2f6bad'], [0.4, '#5f97cc'], [0.7, '#9fc1dc'], [0.88, '#d3dde0'], [1, '#e2dfd6']],
  clouds: ['255,255,255', '255,246,232'], sun: [-420, 420], hills: [0x8b9fb5, 0x66809a, 0x55714f] };
const VALLEY = { ...PADDY, fog: 0xecd3bd, land: 0xb99b74, hemi: [0xdfe0f4, 0xb08a66, 2.1], light: [0xffdcb0, 2.7, -0.8, 0.7, 0.5],
  sky: [[0, '#4a74ad'], [0.4, '#86a3c8'], [0.68, '#cdbfc6'], [0.85, '#efcdb4'], [1, '#f0d8be']],
  clouds: ['250,232,226', '255,226,200'], sun: [-380, 260], hills: [0xb99a94, 0xa9877a, 0xa88a68], ground: [0xc4a47c, 0xd6b892, 0xa8906a], lawn: 0xffe2b8 };
const DESERT = { ...PADDY, fog: 0xecdcbc, land: 0xcfae78, hemi: [0xe6ecff, 0xc09a68, 2.1], light: [0xfff0cf, 2.8, -0.65, 0.95, 0.4],
  sky: [[0, '#2f73b8'], [0.45, '#6ba3d2'], [0.75, '#b9cfd4'], [0.92, '#e8dcc0'], [1, '#ecdfc2']],
  clouds: ['255,255,255', '255,248,230'], sun: [-420, 520], hills: [0xc9a886, 0xc09a70, 0xc4a06c], ground: [0xd8b67e, 0xe6c994, 0xc49f68], lawn: 0xffe6b0 };
const DUSK = { ...PADDY, fog: 0xd99a78, land: 0x8a7440, hemi: [0xd6cbe6, 0xa87850, 2.5], light: [0xffa866, 2.9, -0.85, 0.5, 0.4],
  sky: [[0, '#27305f'], [0.35, '#54477f'], [0.6, '#99597f'], [0.78, '#dd7f62'], [0.92, '#f7ad5e'], [1, '#f0b07a']],
  clouds: ['214,150,170', '255,170,110'], sun: [-300, 120], hills: [0x7d5574, 0x5d4463, 0x4f4336], ground: [0xa3924a, 0xd1b266, 0x76854a] };

export const LOOK = {
  // 春の朝。水を張った田に空が映り、桜が散る
  spring: { ...PADDY, land: 0x6f8048, greens: [0x8fb04e, 0x9dbb58, 0x7fa046, 0x88a94c], wet: 0.45, water: [0xe6cfc6, 0xc3cbd9, 0xd8c8ce],
    trees: [0xf6bccb, 0xffd3dc, 0xf2a9bd, 0x86a052], row: [0xffc9d6, 0xf7b4c6, 0xffdde4], air: 'petal' },
  // 秋晴れ。金色の田と紅葉
  autumn: { ...PADDY, fog: 0xe6dccb, land: 0x8f7d44, hemi: [0xdfe8ff, 0xa08050, 2.1], light: [0xffe6b8, 2.8, -0.75, 0.85, 0.5],
    sky: [[0, '#2a62a6'], [0.45, '#5f96cb'], [0.72, '#a9c6d8'], [0.9, '#e2d9c6'], [1, '#eadcc4']], clouds: ['255,255,255', '255,240,222'], sun: [-420, 440],
    hills: [0xa39aa6, 0x9a7f6c, 0x9a7346], greens: [0xd9b04a, 0xe3bf5c, 0xc99f42, 0xb99a62, 0xdcb552, 0xa9905a], wet: 0,
    trees: [0xc8492c, 0xdd7f2e, 0xe0ab3a, 0x9a4a30], row: [0xf0b93a, 0xe59a30, 0xd65a30], air: 'leaf' },
  // 夏。濃い緑と入道雲
  summer: { ...RIVER, land: 0x5f7f3c, sky: [[0, '#1f62b4'], [0.45, '#4a93d8'], [0.75, '#93c6e6'], [0.92, '#cfe3e8'], [1, '#dbe6e2']],
    hills: [0x7f9fbe, 0x567f8a, 0x44703f], greens: [0x5f9138, 0x6fa03e, 0x528232, 0x7aa748, 0x64963a], wet: 0, trees: [0x3f6f30, 0x4c7d35, 0x5b8a3c, 0x376329], tower: 9, puffs: 5 },
  // 梅雨。低い雲と雨
  rain: { ...RIVER, fog: 0xaab4ba, haze: [90, 620], land: 0x5d7044, hemi: [0xd3dde4, 0x7c8068, 2.9], light: [0xdfe8ee, 1.0, -0.4, 0.95, 0.3],
    sky: [[0, '#6b7780'], [0.4, '#7f8b93'], [0.7, '#98a3a9'], [0.9, '#abb5ba'], [1, '#aab4ba']], clouds: ['92,102,112', '205,212,216'], heavy: 2.2, sun: null,
    hills: [0x97a3ab, 0x7f8d93, 0x617468], greens: [0x5f8a42, 0x6d974a, 0x54803c, 0x769b52], wet: 0.3, water: [0x9aa6ad, 0x8b989f], trees: [0x46683a, 0x547542, 0x3f5f38], river: 0xb9b6ae, air: 'rain' },
  valley: { ...VALLEY },
  // 雪をかぶった奇岩
  snow: { ...VALLEY, fog: 0xdfe3ea, haze: [110, 720], land: 0xdfe4ea, hemi: [0xe6edfa, 0xb8b4b4, 2.3], light: [0xffeedd, 2.0, -0.7, 0.75, 0.5],
    sky: [[0, '#7f97b5'], [0.4, '#a3b4c8'], [0.7, '#c6cdd8'], [0.88, '#dfe0e4'], [1, '#e0e4ea']], clouds: ['236,240,246', '250,246,244'], heavy: 1.5, sun: [-380, 260, 0x776a60],
    hills: [0xc3cad8, 0xb4b7c4, 0xc4bfc0], ground: [0xe3e7ec, 0xf2f4f6, 0xcdd2da], lawn: 0xffffff, trees: [0xeaf0f4, 0xf4f6f8, 0x8fa394], white: 0.85, air: 'snow' },
  desert: { ...DESERT },
  // 雨のあとの砂漠に、一面の花。雲が流れる
  bloom: { ...DESERT, land: 0xb9a86c, ground: [0xcdb47a, 0xb4b06c, 0x9aa55e], sky: [[0, '#2a69b0'], [0.45, '#5f9ed2'], [0.75, '#aacbdc'], [0.92, '#dfe0cf'], [1, '#e7dfc6']],
    hills: [0xb9a78f, 0xb09a72, 0xa3a268], flowers: [0xe5482d, 0xf2b02e, 0xf6f0dc, 0xd8559a], tower: 4, puffs: 8 },
  dusk: { ...DUSK, air: 'leaf', trees: [0xb5552c, 0xc98a34, 0x7a6a34, 0x8f4a30] },
  // 冬の夕暮れ。早い星と雪原
  winter: { ...DUSK, fog: 0xb79bb0, land: 0xb9b2cc, hemi: [0xc9cdf2, 0xa88fa4, 2.6], light: [0xffb090, 2.2, -0.85, 0.5, 0.4],
    sky: [[0, '#1a2452'], [0.35, '#3b3f78'], [0.6, '#74608f'], [0.78, '#bd7f92'], [0.92, '#efac8c'], [1, '#d8a49c']], clouds: ['150,130,170', '240,160,150'],
    hills: [0x8577a0, 0x9a8fb4, 0xaaa3c0], ground: [0xc4c0dc, 0xdad6ea, 0xa9a8c8], trees: [0xdcdcee, 0xc9cce2, 0x6f7a80], white: 0.75, stars: 420, air: 'snow' },
};
// 「今日の風」で選ばれる、舞台ごとの季節
export const SEASONS = { paddy: ['spring', 'autumn'], river: ['summer', 'rain'], valley: ['valley', 'snow'], desert: ['desert', 'bloom'], dusk: ['dusk', 'winter'] };
