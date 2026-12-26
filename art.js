// 图片、图标和头像。照片在 img/ 目录，界面图形用 SVG 绘制。
const ART = (() => {
  let uid = 0;
  const nid = () => 'g' + (++uid); // 同一张图会在页面里出现多次，渐变和滤镜 id 不能重复
  const rnd = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647; // 固定种子，重绘时画面不变

  const svg = (vb, body, attrs = 'preserveAspectRatio="xMidYMid meet"') => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}" ${attrs}>${body}</svg>`;
  const R = (x, y, w, h, fill, extra = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" ${extra}/>`;
  const C = (x, y, r, fill, extra = '') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" ${extra}/>`;
  const E = (x, y, rx, ry, fill, extra = '') => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${fill}" ${extra}/>`;
  const P = (d, fill, extra = '') => `<path d="${d}" fill="${fill}" ${extra}/>`;
  const T = (x, y, size, text, fill = '#222', extra = '') => `<text x="${x}" y="${y}" font-size="${size}" fill="${fill}" font-family="'Microsoft YaHei',sans-serif" ${extra}>${text}</text>`;
  const mid = 'text-anchor="middle"';

  const stops = list => list.map(([o, c, a]) => `<stop offset="${o}" stop-color="${c}"${a === undefined ? '' : ` stop-opacity="${a}"`}/>`).join('');
  const lin = (list, x2 = 0, y2 = 1) => { const id = nid(); return { def: `<linearGradient id="${id}" x1="0" y1="0" x2="${x2}" y2="${y2}">${stops(list)}</linearGradient>`, url: `url(#${id})` }; };
  const rad = list => { const id = nid(); return { def: `<radialGradient id="${id}">${stops(list)}</radialGradient>`, url: `url(#${id})` }; };
  const g = (grad, shape) => grad.def + shape(grad.url);
  const glow = (x, y, r, color, a = .8) => g(rad([[0, color, a], [1, color, 0]]), u => C(x, y, r, u, 'pointer-events="none"'));

  // 照片质感：暗角和颗粒
  const film = (x, y, w, h, grain = .16, dark = .45) => {
    const f = nid();
    return g(rad([[.55, '#000', 0], [1, '#000', dark]]), u => R(x, y, w, h, u, 'pointer-events="none"')) +
      `<filter id="${f}" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".85" numOctaves="2" stitchTiles="stitch"/><feColorMatrix type="saturate" values="0"/></filter>` +
      R(x, y, w, h, '#888', `filter="url(#${f})" opacity="${grain}" style="mix-blend-mode:overlay" pointer-events="none"`);
  };

  // ---------- 图标与头像 ----------
  const icon = id => {
    const base = (c1, c2, body) => svg('0 0 48 48', g(lin([[0, c1], [1, c2]], 1, 1), u => R(2, 2, 44, 44, u, 'rx="11"')) + body);
    return {
      chat: () => base('#3ddc84', '#0f9d58', P('M11 22c0-7 6-11 13-11s13 4 13 11-6 11-13 11c-2 0-3 0-5-1l-7 4 2-7c-2-2-3-4-3-7z', '#fff') + [18, 24, 30].map(x => C(x, 22, 2.2, '#0f9d58')).join('')),
      browser: () => base('#5aa9ff', '#2453d6', C(24, 24, 13, 'none', 'stroke="#fff" stroke-width="2.4"') + E(24, 24, 6, 13, 'none', 'stroke="#fff" stroke-width="2"') + P('M11 24h26M13 17h22M13 31h22', 'none', 'stroke="#fff" stroke-width="1.8"')),
      photos: () => base('#ffc857', '#f2704e', R(10, 12, 28, 24, '#fff', 'rx="3"') + C(19, 19, 3.2, '#ffb02e') + P('M12 34l9-10 6 6 4-4 6 8z', '#3f8f6b')),
      client: () => base('#3b2d6b', '#120d26', P('M24 8l14 8v16l-14 8-14-8V16z', 'none', 'stroke="#41e0c0" stroke-width="2.4"') + C(24, 24, 6, 'none', 'stroke="#ff5c7a" stroke-width="2.4"') + P('M24 13v7M24 28v7M13 24h7M28 24h7', 'none', 'stroke="#ff5c7a" stroke-width="2"')),
      memo: () => base('#fff1b8', '#f5c542', R(12, 10, 24, 28, '#fff', 'rx="3"') + R(12, 10, 24, 7, '#e8a51c', 'rx="3"') + P('M16 23h16M16 28h16M16 33h10', 'none', 'stroke="#c9b06a" stroke-width="2"')),
      trash: () => base('#dfe6ee', '#9fb0c3', P('M15 17h18l-2 20H17z', '#fff') + P('M13 14h22M21 11h6M20 21l1 12M24 21v12M28 21l-1 12', 'none', 'stroke="#6d7f94" stroke-width="2.2" stroke-linecap="round"')),
    }[id]();
  };

  const GLYPHS = {
    chat: 'M4 11c0-4 4-7 8-7s8 3 8 7-4 7-8 7c-1 0-2 0-3-.4L5 20l1-3.500C4.800 15.200 4 13.200 4 11z',
    contacts: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 20c0-4 4-6 8-6s8 2 8 6',
    star: 'M12 4l2.400 5 5.600.7-4 3.900 1 5.400-5-2.700-5 2.700 1-5.400-4-3.900 5.600-.7z',
    menu: 'M4 7h16M4 12h16M4 17h16',
    smile: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM8 14q4 4 8 0M9 9v1M15 9v1',
    folder: 'M3 7h6l2 2h10v10H3z',
    scissors: 'M6 9a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5zm0 11a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5zM8 8l12 10M8 16L20 6',
    history: 'M4 5h16v11H10l-5 4v-4H4z',
    moments: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 3l4 8M21 12l-8 4M12 21l-4-8M3 12l8-4',
    search: 'M10.500 17a6.500 6.500 0 1 0 0-13 6.500 6.500 0 0 0 0 13zM15.500 15.500L20 20',
  };
  const glyph = name => svg('0 0 24 24', P(GLYPHS[name], 'none', 'stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"'));

  const image = (name, w, h) => `<image href="img/${name}.jpg" width="${w}" height="${h}"/>`;

  // 有照片头像的人：[文件, 宽, 高, 裁剪范围]
  const FACES = { '小p': ['avatar_p', 1224, 1198, '300 260 920 920'], '伊伊': ['avatar_yy', 800, 800, '70 60 660 660'], '棉花': ['avatar_mh', 1224, 1222, '20 60 1100 1100'] };
  const avatar = name => {
    if (FACES[name]) { const [file, w, h, box] = FACES[name]; return svg(box, image(file, w, h), 'preserveAspectRatio="xMidYMid slice"'); }
    const no = WORLD.users[name]?.no;
    if (no && no !== '07') return svg('0 0 256 256', image(`u_${no}`, 256, 256), 'preserveAspectRatio="xMidYMid slice"');
    const hues = ['#c96f4a', '#4a7fc9', '#4aa07a', '#8a62b8', '#b8913f'];
    const c = hues[[...name].reduce((a, ch) => a + ch.charCodeAt(0), 0) % hues.length];
    return svg('0 0 40 40', g(lin([[0, c], [1, '#333a48']], 1, 1), u => R(0, 0, 40, 40, u)) + T(20, 26, 16, name[0], '#fff', mid));
  };

  const wallpaper = () => svg('0 0 1920 1080', image('wallpaper', 1920, 1080), 'preserveAspectRatio="xMidYMid slice"');

  const places = [
    ['gate', '校门', 300, 368], ['library', '图书馆', 300, 250], ['b3', '三号楼', 472, 118],
    ['canteen', '食堂', 160, 138], ['alley', '食堂后巷', 160, 66], ['court', '球场', 472, 262],
    ['express', '快递站', 92, 318], ['dorm', '女生宿舍', 92, 216], ['backgate', '后门街', 500, 44],
  ];

  // done：打过卡的地点，标记变绿打勾
  const map = (done = []) => {
    const rand = rnd(17);
    let s = R(0, 0, 600, 400, '#eef0e6');
    for (let i = 0; i < 6; i++) s += P(`M-20 ${30 + i * 26}Q120 ${-20 + i * 30} 260 ${20 + i * 22}T620 ${-6 + i * 30}`, 'none', 'stroke="#d9d8c4" stroke-width="1"'); // 等高线
    s += P('M545 140Q600 170 590 250T620 400H600V130z', '#b7d6ea') + P('M330 290h80v66h-80zM20 30h70v80H20zM500 300h70v70h-70z', '#cfe3bd');
    for (let i = 0; i < 60; i++) {
      const [x, y] = [[332, 292, 76, 62], [22, 32, 66, 76], [502, 302, 66, 66]][i % 3];
      s += C(x + rand() * [76, 66, 66][i % 3], y + rand() * [62, 76, 66][i % 3], 4 + rand() * 3, '#9fc48a');
    }
    const roads = 'M300 400V60M40 190H560M90 190V350M472 40V300M160 40V190M160 40H472M300 340H90';
    s += P(roads, 'none', 'stroke="#c6c9bf" stroke-width="18" stroke-linecap="round"') + P(roads, 'none', 'stroke="#fff" stroke-width="13" stroke-linecap="round"');
    for (const [x, y, w, h, c] of [[190, 96, 78, 60, '#f2d9b4'], [110, 100, 34, 72, '#f2d9b4'], [350, 92, 90, 54, '#dcd8d0'], [330, 210, 90, 56, '#ccd9e0'], [210, 214, 56, 62, '#ccd9e0'], [28, 204, 44, 70, '#ecd3ca'], [108, 208, 62, 48, '#ecd3ca'], [492, 196, 44, 96, '#d9b0a0'], [370, 46, 80, 30, '#f0e2c0'], [190, 46, 60, 26, '#f0e2c0']]) {
      s += R(x + 3, y + 4, w, h, '#000', 'opacity=".07" rx="4"') + R(x, y, w, h, c, 'stroke="#bdb6a6" rx="4"');
    }
    s += T(572, 236, 11, '龙潭水库', '#5d89a8', mid + ' transform="rotate(90 572 236)"') + T(318, 180, 10, '学府大道', '#9a9d94');
    for (const [id, name, x, y] of places) {
      const ok = done.includes(id);
      s += `<g class="hot" data-act="place" data-id="${id}">` + E(x, y + 2, 7, 2.5, '#000', 'opacity=".25"') +
        P(`M${x} ${y + 1}c-4-7-9-10-9-16a9 9 0 0 1 18 0c0 6-5 9-9 16z`, ok ? '#2f9e6b' : '#e2574c', 'stroke="#fff" stroke-width="1.5"') + (ok ? P(`M${x - 4} ${y - 15}l3 3 5-6`, 'none', 'stroke="#fff" stroke-width="2"') : C(x, y - 15, 3.4, '#fff')) +
        R(x - 34, y + 6, 68, 19, '#fff', 'rx="9" stroke="#c9cdd4"') + T(x, y + 20, 12, name, '#2b3446', mid) + `</g>`;
    }
    s += C(564, 34, 18, '#fff', 'stroke="#c9cdd4"') + P('M564 20l5 14h-10z', '#e2574c') + T(564, 49, 10, 'N', '#556', mid) + P('M20 382h70M20 378v8M90 378v8', 'none', 'stroke="#667" stroke-width="2"') + T(55, 376, 9, '100 米', '#667', mid);
    return svg('0 0 600 400', s);
  };

  // 底图不带文字，字在这里叠加，邀请码放大后才清楚
  const poster = () => {
    let s = image('poster_art', 420, 560);
    s += R(18, 18, 384, 524, 'none', 'stroke="#41e0c0" stroke-width="2"') + P('M18 60V18h42M360 542h42v-42', 'none', 'stroke="#fff" stroke-width="5"');
    s += T(210, 62, 13, 'CQDX  E-SPORTS  CLUB', '#8fa0d0', mid + ' letter-spacing="4"');
    s += T(213, 125, 50, '电竞社招新', '#ff5c7a', mid + ' font-weight="bold"') + T(210, 122, 50, '电竞社招新', '#fff', mid + ' font-weight="bold"');
    s += T(210, 164, 18, '五人成队，缺一不可', '#41e0c0', mid + ' letter-spacing="6"');
    s += T(210, 446, 17, '注册社团论坛 · 领取战队客户端', '#e4e9f8', mid) + T(210, 476, 12, '9 月 13 日起 · 学生活动中心 302', '#8fa0d0', mid);
    return svg('0 0 420 560', s + T(390, 532, 7, `论坛邀请码 ${STORY.inviteCode}`, '#8d97b8', 'text-anchor="end"') + film(0, 0, 420, 560, .1, .25));
  };

  // 朋友圈配图：招新海报底图里的五个位置
  const chairs = () => svg('0 400 900 440', image('poster_art', 900, 1200));

  const honor = () => {
    let s = g(lin([[0, '#1b2147'], [1, '#090b16']]), u => R(0, 0, 640, 360, u)) + glow(320, 66, 170, '#ffb93d', .5);
    for (const d of [-1, 1]) s += P(`M${320 + d * 86} 62l${d * 150} -22v10l${-d * 150} 22z`, '#ffd35c', 'opacity=".7"');
    s += T(320, 76, 46, '胜 利', '#ffd35c', mid + ' font-weight="bold"') + T(320, 108, 15, '五人开黑 · 第一胜', '#9fe0d6', mid + ' letter-spacing="3"');
    ['07', '阿哲', '小满', '石头', '（补位）'].forEach((n, i) => {
      const y = 126 + i * 36;
      s += R(110, y, 420, 30, i === 4 ? '#2a1f3d' : '#1c2444', 'rx="4"') + R(110, y, 4, 30, i === 4 ? '#ff5c7a' : '#41e0c0') + T(134, y + 20, 14, n, '#e6e9f5') +
        T(440, y + 20, 13, ['18 / 6', '12 / 9', '10 / 7', '9 / 11', '— / —'][i], '#aab3d6');
    });
    return svg('0 0 640 360', s + T(628, 350, 9, '2022-09-17 01:12', '#8a90ad', 'text-anchor="end"'));
  };

  // 小票上的文字、反光和条码
  const receiptInk = reveal => {
    const mono = 'style="font-family:Consolas,\'Microsoft YaHei\',monospace"';
    const dash = y => P(`M62 ${y}H298`, 'none', 'stroke="#8a877f" stroke-dasharray="5 4"');
    let s = T(180, 70, 24, '老灶鸡公煲', '#2b2b2b', mid + ' font-weight="bold"') + T(180, 96, 12, '后门街 7 号', '#66645e', mid) + dash(114);
    s += T(62, 140, 14, '鸡公煲（微辣）  ×1', '#2b2b2b', mono) + T(62, 166, 14, '加年糕（赠）    ×1', '#2b2b2b', mono) + T(62, 192, 14, '加土豆          ×1', '#2b2b2b', mono) + dash(212);
    s += T(62, 240, 14, '备注：多加一份年糕，留给第五个人', '#2b2b2b', mono) + T(62, 290, 14, '下单时间：2022-09-17 01:40', '#2b2b2b', mono) + dash(312);
    s += T(62, 350, 16, '取餐人：', '#2b2b2b', mono) + T(132, 353, 24, '棉花', '#1c1c1c', `font-weight="bold" opacity="${reveal}"`);
    s += g(rad([[0, '#fff', 1], [.65, '#fff', .96], [1, '#fff', 0]]), u => E(168, 345, 84, 34, u, `opacity="${1 - reveal}"`));
    for (let x = 98, i = 0; x < 262; i++) { const w = [2, 1, 4, 1, 3][i % 5]; s += R(x, 400, w, 38, '#222'); x += w + 2; }
    s += T(180, 452, 10, '0917-014007', '#555', mid + ' ' + mono) + T(180, 476, 12, '谢谢惠顾', '#8d8b83', mid);
    return s;
  };

  // ---------- 照片（img/ 目录） ----------
  const shot = (name, date) => svg('0 0 1536 1024', image(name, 1536, 1024) + (date ? T(1500, 990, 32, date, '#ffb84d', 'text-anchor="end" style="font-family:Consolas,monospace"') : ''));
  // 这些地点有单独的 2022 年照片；其余地点沿用 2025 年的照片加旧色调
  const HAS_2022 = ['backgate', 'alley', 'canteen'];
  const street = (id, year) => {
    const own = year === 2025 || HAS_2022.includes(id);
    return svg('0 80 1536 864', image(`${id}_${own ? year : 2025}`, 1536, 1024) +
      (own ? '' : R(0, 0, 1536, 1024, '#c9963f', 'opacity=".18" style="mix-blend-mode:multiply"')) +
      (id === 'gate' ? T(776, 327, 58, '重庆电讯职业学院', '#ffd98a', mid + ' font-weight="bold" letter-spacing="8"') : '') +
      (id === 'backgate' && year === 2022 ? '<rect x="481" y="380" width="607" height="150" fill="#fff" fill-opacity="0" data-act="shop" class="hot"/>' : '') +
      T(28, 920, 28, `街景采集于 ${year} 年`, '#fff', 'opacity=".85"'));
  };
  // 打卡任务的局部照片，从街景照片里裁
  const CROPS = { court: '960 130 300 170', express: '640 390 380 240', backgate: '760 390 420 270' };
  const crop = id => svg(CROPS[id], image(`${id}_2025`, 1536, 1024), 'preserveAspectRatio="xMidYMid slice"');
  const junxun = () => shot('junxun', '2025.09.12');
  const couple = () => shot('couple', '2025.08.28');
  const wall = () => shot('alley_2025', '2025.09.16 07:52');
  const crew = (year, changed) => shot(changed ? 'crew_2022_b' : `crew_${year}`);
  const receipt = (reveal = 0) => svg('0 0 1024 1536', image('receipt_blank', 1024, 1536) + `<g transform="translate(5.7 8) scale(2.78 2.9)">${receiptInk(reveal)}</g>`);

  // 标题画面时先把图片读进缓存，游戏里切换时不闪
  // 战队客户端：角色立牌、小地图。图片在第一次打开客户端时才加载
  const AGENTS = { '棉花': 'c_mh', '阿北': 'c_ab', '小鱼干': 'c_xyg', '老K': 'c_lk', '伊伊': 'c_yy' };
  const agent = name => `<img src="img/${AGENTS[name]}.jpg" alt="">`;
  const MINI = {
    '旧仓库': '<path d="M8 12h84v76H8z"/><path class="w" d="M8 44h30M54 44h38M54 12v20M30 58h14v10H30zM56 60h22v8H56zM66 22h16v8H66z"/>',
    '天台': '<path d="M12 18h76v68H12z"/><path class="w" d="M30 34h20v18H30zM68 24h20v20M12 64h26M52 64h20M44 76h14"/>',
    '雨巷': '<path d="M36 6h28v30h26v24H64v34H36V60H10V36h26z"/><path class="w" d="M36 48h10M54 66h10M42 22h10M74 48h16"/>',
  };
  const mini = map => `<svg viewBox="0 0 100 100">${MINI[map]}</svg>`;
  const preloadFps = () => [...Object.keys(STORY.scenes).map(k => k + '.jpg'), ...Object.values(AGENTS).map(k => k + '.jpg'), 'c_lobby.jpg', 's_gun.webp', 's_foe1.webp', 's_foe2.webp'].forEach(n => { new Image().src = `img/${n}`; });

  const preload = () => ['s_bingfen', 's_bantang', 's_laozao', 's_shaguo', 's_print', 's_hair', 'n_rain', 'n_smell', 'n_night', 'n_laozao', 'r_1', 'r_2', 'r_3', 'wallpaper', 'poster_art', 'avatar_p', 'avatar_yy', 'avatar_mh', 'junxun', 'couple', 'alley_2022', 'alley_2025', 'backgate_2022', 'backgate_2025', 'b3_2025', 'canteen_2022', 'canteen_2025', 'court_2025', 'dorm_2025', 'express_2025', 'gate_2025', 'library_2025', 'crew_2022', 'crew_2022_b', 'crew_2023', 'crew_2024', 'receipt_blank', ...Object.entries(WORLD.users).filter(([n, u]) => n !== '棉花' && u.no !== '07').map(([, u]) => `u_${u.no}`)]
    .forEach(n => { new Image().src = `img/${n}.jpg`; });

  return { icon, glyph, avatar, wallpaper, map, places, poster, honor, chairs, street, crop, junxun, couple, wall, crew, receipt, preload, agent, mini, preloadFps };
})();
