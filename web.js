// 浏览器里各网站的页面。输入网址和存档，返回 { title, html }，自己不改任何状态。
// 内部网址写成“站点代号/路径?参数”，例如 bbs/post/3311，显示时再换成完整域名。
const WEB = (() => {
  let S, now, q; // 每次渲染时更新：存档、游戏里的当前时间、网址参数

  const H = WORLD.hosts;
  const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const show = url => { const [p, qs] = url.split('?'); const [k, ...rest] = p.split('/'); return (H[k] ? [H[k][0], ...rest].join('/') : p) + (qs ? '?' + decodeURIComponent(qs) : ''); };
  // 地址栏输入：认得的域名转成内部网址，不认得的网址报错，其余当作搜索
  function parse(text) {
    const t = text.trim().replace(/^https?:\/\//, '').replace(/\/$/, '');
    if (!t) return 'so';
    const host = t.split(/[/?]/)[0];
    const k = Object.keys(H).find(x => H[x][0] === host);
    if (k) return k + t.slice(host.length);
    return /^[\w-]+(\.[\w-]+)+/.test(t) ? 'none/' + t : 'so?q=' + encodeURIComponent(t);
  }

  const link = (url, text, cls = 'link') => `<a class="${cls}" data-act="go" data-url="${url}">${text}</a>`;
  const line = t => esc(t).replace(/\[\[([^|\]]+)\|([^\]]+)\]\]/g, (m, u, x) => link(u, x));
  const fmt = t => t.split('\n').map(x => `<p>${line(x) || '&nbsp;'}</p>`).join('');
  const plain = t => t.replace(/\[\[[^|\]]+\|([^\]]+)\]\]/g, '$1').replace(/\n/g, ' ');
  const ava = name => `<span class="ava">${ART.avatar(name || '？')}</span>`;
  const day = at => at.startsWith('2025') ? at.slice(5) : at;

  // 时间到了、剧情走到了才看得见；c 可以是帖子、通知，也可以是回复的附加条件
  const on = (at, c = {}) => at <= now && (!c.flag || S.F[c.flag]);

  // ============================== 论坛 ==============================
  const uno = name => WORLD.users[name]?.no;
  const who = name => name === '匿名' || !(name in WORLD.users) ? `<strong>${name}</strong>` : link('bbs/u/' + uno(name), name ? `${name} ${uno(name)}` : '　　 07', 'who');

  function posts() {
    const list = [...WORLD.posts];
    if (S.hello) list.push({ id: 'hello', board: 'chat', by: '棉花', at: S.hello.at, ...STORY.hello[S.hello.i], replies: WORLD.helloReplies });
    return list.filter(p => on(p.at, p)).map(p => {
      const mine = S.posted[p.id];
      const replies = p.replies.filter(r => on(r[1], r[3]) && (!r[3]?.posted || mine));
      if (mine) replies.push(['棉花', mine.at, p.say[mine.i]]);
      replies.sort((a, b) => a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0);
      return { ...p, replies, last: replies.length ? replies[replies.length - 1][1] : p.at };
    });
  }
  const seen = name => {
    const all = posts().flatMap(p => [[p.by, p.at], ...p.replies]).filter(x => x[0] === name && x[1] > '2023').map(x => x[1].slice(0, 10));
    return name === '棉花' ? now.slice(0, 10) : [WORLD.users[name].last, ...all].sort().pop();
  };
  const byLast = (a, b) => (b.pin ? 1 : 0) - (a.pin ? 1 : 0) || (a.last < b.last ? 1 : -1);
  const myPms = () => WORLD.pms.filter(m => on(m.at, m));

  // 顶部横幅，注册页没有搜索和导航
  const head = (extra = '', nav = '') => `<div class="b-head"><div class="b-in"><div class="b-title">${ART.icon('client')}<div><strong>重庆电讯电竞社</strong><small>CQDX E-SPORTS CLUB · 五人成队，缺一不可</small></div>${extra}</div>${nav}</div></div>`;
  function frame(tab, main, side = '') {
    const unread = myPms().length - (S.seenPm || 0);
    const nav = [['', '首页'], ['task', '新人任务'], ['roster', '社员名册'], ['photos', '历年合照'], ['pm', `私信${unread > 0 ? `<b>${unread}</b>` : ''}`]];
    return `<div class="bbs">${head(searchBox('bbs/search', '搜帖子、社员、编号'), `<div class="b-nav">${nav.map(([id, n]) => link('bbs' + (id && '/' + id), n, tab === id ? 'on' : '')).join('')}<span>${link('bbs/admin', '管理员登录', 'adm')}${link('bbs/u/0117', `${ava('棉花')}棉花 · 0117`, 'me')}</span></div>`)}
      <div class="b-in b-body">${side ? `<div class="cols"><div>${main}</div><aside>${side}</aside></div>` : main}</div></div>`;
  }
  const BOARDS = { notice: ['📢', '社团通知'], team: ['🎮', '缺人喊一声'], chat: ['☕', '随便聊聊'], trade: ['⌨️', '闲置转让'], hole: ['🌙', '匿名说话'] };
  const nick = name => name || '　　';
  const count = name => posts().reduce((n, p) => n + (p.by === name) + p.replies.filter(r => r[0] === name).length, 0);
  const views = p => 40 + parseInt(p.id, 10) % 97 + p.replies.length * 23 || 46;
  const boxes = {
    recent: () => `<div class="box"><h4>最新回复</h4>${posts().flatMap(p => p.replies.map(r => [r, p])).sort((a, c) => a[0][1] < c[0][1] ? 1 : -1).slice(0, 6).map(([r, p]) => `<div class="b-rec">${ava(r[0])}<div>${link('bbs/post/' + p.id, esc(plain(r[2])).slice(0, 34) || '……')}<small>${nick(r[0])} · ${day(r[1])}</small></div></div>`).join('')}</div>`,
    online: () => {
      const list = Object.keys(WORLD.users).filter(n => n && seen(n) === now.slice(0, 10));
      return `<div class="box"><h4>今天来过<b>${list.length} 人，隐身 1 人</b></h4><div class="b-faces">${list.map(n => link('bbs/u/' + uno(n), `${ava(n)}<small>${n}</small>`, '')).join('')}</div></div>`;
    },
    me: () => `<div class="box b-me">${ava('棉花')}<div><strong>棉花</strong><small>编号 0117 · 新社员</small></div><p><span><b>${count('棉花')}</b>发言</span><span><b>${+now.slice(8, 10) - 12}</b>入社天数</span><span>${link('bbs/pm', `<b>${myPms().length}</b>私信`, '')}</span></p></div>`,
  };
  const searchBox = (target, tip) => `<div class="sbox"><input data-enter="search" data-target="${target}" value="${esc(q.get('q') || '')}" placeholder="${tip}"><button data-act="search">搜索</button></div>`;
  const row = p => {
    const r = p.replies[p.replies.length - 1];
    return `<li class="hot${p.pin ? ' pin' : ''}" data-act="go" data-url="bbs/post/${p.id}">${ava(p.by)}<div class="main"><h4>${p.pin ? '<span class="tag">置顶</span>' : ''}<span class="tag b t-${p.board}">${WORLD.boards[p.board]}</span>${p.title}${p.photo ? '<span class="tag img">图</span>' : ''}${p.replies.length > 5 ? '<span class="tag fire">热</span>' : ''}</h4><p>${esc(plain(p.body))}</p><small>${nick(p.by)} · ${day(p.at)}</small></div>
      <div class="cnt"><b>${p.replies.length}</b><small>回复</small></div><div class="cnt"><b>${views(p)}</b><small>浏览</small></div><div class="last">${r ? `${ava(r[0])}<div>${nick(r[0])}<small>${day(p.last)}</small></div>` : '<small>还没有回复</small>'}</div></li>`;
  };

  const bbs = {
    '': () => {
      const b = q.get('b') || '', y = q.get('y') || '', page = +(q.get('p') || 1), size = 12;
      const url = (nb, ny, np = 1) => 'bbs?' + [nb && 'b=' + nb, ny && 'y=' + ny, np > 1 && 'p=' + np].filter(Boolean).join('&');
      const list = posts().filter(p => (!b || p.board === b) && (!y || p.at.startsWith(y))).sort(byLast);
      const pages = Math.ceil(list.length / size);
      const chips = (all, cur, make) => all.map(([id, n]) => link(make(id), n, 'chip' + (id === cur ? ' on' : ''))).join('');
      const all = posts(), side = `${boxes.me()}<div class="box b-notice"><h4>📌 社团公告</h4><p>活动室 302 晚上 22:30 锁门，走之前关灯关机关窗</p></div>${boxes.recent()}${boxes.online()}
        <div class="box"><h4>论坛统计</h4><p>社员 117 · 主题 ${all.length} · 回复 ${all.reduce((n, p) => n + p.replies.length, 0)}<br>欢迎新社员 ${link('bbs/u/0117', '棉花')}</p></div>`;
      return ['首页', frame('', `<div class="b-boards">${Object.entries(BOARDS).map(([id, [icon, tip]]) => link(url(id === b ? '' : id, y), `<i>${icon}</i><span><strong>${WORLD.boards[id]}</strong><small>${tip}</small></span><b>${all.filter(p => p.board === id).length}</b>`, `t-${id}${id === b ? ' on' : ''}`)).join('')}</div>
        <div class="b-list"><header><h3>${b ? WORLD.boards[b] : '全部帖子'}<small>${list.length} 个主题</small></h3><div class="chips">${b ? link(url('', y), '看全部版块', 'chip') : ''}${chips([['', '全部年份'], ['2025', '2025'], ['2024', '2024'], ['2023', '2023'], ['2022', '2022']], y, id => url(b, id))}</div></header>
        <ul class="posts">${list.slice((page - 1) * size, page * size).map(row).join('') || '<li>这里还没有帖子</li>'}</ul></div>
        ${pages > 1 ? `<div class="pager">${Array.from({ length: pages }, (_, i) => link(url(b, y, i + 1), i + 1, 'chip' + (i + 1 === page ? ' on' : ''))).join('')}</div>` : ''}`, side)];
    },
    post: id => {
      const p = posts().find(x => x.id === id);
      if (!p) return lost();
      // 左边是发言的人，右边是内容
      const floor = (name, at, text, tag, extra = '') => {
        const u = WORLD.users[name];
        return `<div class="fl"><div class="fu">${ava(name)}${who(name)}${name === p.by ? '<span class="tag">楼主</span>' : ''}${u?.role ? `<span class="tag b">${u.role}</span>` : ''}${u ? `<small>${u.reg.slice(0, 4)} 年入社<br>发言 ${count(name)}</small>` : ''}</div><div class="fc"><div class="fm"><time>${at}</time><span>${tag}</span></div>${fmt(text)}${extra}${u?.sign && !u.sign.startsWith('（') ? `<div class="sign">${u.sign}</div>` : ''}</div></div>`;
      };
      const photo = p.photo ? `<figure class="hot" data-act="view" data-id="${p.photo}" data-name="第一胜.png">${ART[p.photo]()}</figure>` : '';
      const say = p.say && !S.posted[p.id] ? `<div class="reply"><h4>${ava('棉花')}回复这个帖子</h4>${p.say.map((t, i) => `<button data-act="reply" data-id="${p.id}" data-i="${i}">${t}</button>`).join('')}</div>` : '';
      const more = posts().filter(x => x.board === p.board && x.id !== p.id).sort((a, b) => a.last < b.last ? 1 : -1).slice(0, 6);
      return [p.title, frame('', `<p class="crumb">${link('bbs', '首页')} › ${link('bbs?b=' + p.board, WORLD.boards[p.board])} › 正文</p>
        <article class="thread"><header><h2><span class="tag b t-${p.board}">${WORLD.boards[p.board]}</span>${p.title}</h2><small>${p.replies.length} 条回复 · ${views(p)} 次浏览</small></header>${floor(p.by, p.at, p.body, '1 楼', photo + (id === '2140' ? grab('quote') : ''))}
        ${p.replies.map((r, i) => floor(r[0], r[1], r[2], `${i + 2} 楼`)).join('') || '<p class="tip">还没有人回复</p>'}</article>${say}`,
      `<div class="box"><h4>${BOARDS[p.board][0]} ${WORLD.boards[p.board]}版的其他帖子</h4>${more.map(x => `<div class="b-rec">${ava(x.by)}<div>${link('bbs/post/' + x.id, x.title)}<small>${nick(x.by)} · ${x.replies.length} 回复</small></div></div>`).join('')}</div>${boxes.recent()}`)];
    },
    u: no => {
      const name = Object.keys(WORLD.users).find(k => WORLD.users[k].no === no);
      if (name === undefined) return ['没有这个编号', frame('', `<div class="box"><p>没有编号为 ${esc(no)} 的社员。</p></div>`)];
      const u = WORLD.users[name], mine = posts().filter(p => p.by === name).sort((a, b) => a.at < b.at ? 1 : -1);
      const said = posts().flatMap(p => p.replies.filter(r => r[0] === name).map(r => [r, p])).sort((a, b) => a[0][1] < b[0][1] ? 1 : -1);
      return [`${name || '　　'} 的主页`, frame('', `<div class="card user"><div class="cover-b"></div>${ava(name)}<div><h2>${name || '　　'}<small>编号 ${u.no}</small>${u.role ? `<span class="tag">${u.role}</span>` : ''}</h2>
        <p>${u.sign || (name ? '' : '（该用户没有昵称）')}</p><small>注册于 ${u.reg} · 最后登录 ${seen(name)}</small></div><p class="nums"><span><b>${mine.length}</b>帖子</span><span><b>${said.length}</b>回复</span></p></div>
        <article class="thread"><h4>发过的帖子 · ${mine.length}</h4>${name === '阿柚' && S.F.digging ? `<p class="note">棉花：${S.F.ayou ? '从 2024 年 10 月 8 日起，她的“～”再也没有出现过。' : '从哪一篇起，她像换了个人？'}</p>` : ''}${mine.map(p => `<p class="mini">${name === '阿柚' && S.F.digging && !S.F.ayou ? `<button data-act="pickayou" data-id="${p.id}">从这篇起</button>` : ''}${link('bbs/post/' + p.id, p.title)}<small>${p.at}</small></p>`).join('') || '<p class="tip">没有发过帖子</p>'}<p class="err" id="err"></p></article>
        <article class="thread"><h4>回复过的帖子 · ${said.length}</h4>${said.map(([r, p]) => `<p class="mini">${link('bbs/post/' + p.id, esc(plain(r[2])))}<small>${r[1]} · 在《${p.title}》</small></p>`).join('') || '<p class="tip">没有回复过</p>'}</article>`)];
    },
    task: () => {
      const F = S.F, done = CHECKINS.every(c => F['ck_' + c]);
      const step = (n, ok, title, html) => `<div class="card step ${ok ? 'ok' : ''}"><i>${ok ? '✓' : n}</i><div><h3>${title}</h3>${html}</div></div>`;
      return ['新人任务', frame('task', step(1, S.hello, '发一个报到帖', S.hello ? `<p>${link('bbs/post/hello', '看看自己的帖子')}</p>`
        : `<p>选一个发出去，发了就不能改。</p>${STORY.hello.map((h, i) => `<div class="draftpost"><strong>${h.title}</strong>${fmt(h.body)}<button data-act="hello" data-i="${i}">就发这个</button></div>`).join('')}`) +
        step(2, done, '认识校园', `<p>三张照片各拍了校园的一角。在${link('map', '校园地图')}的街景里找到它们，点“在这里打卡”。</p><div class="grid">${CHECKINS.map(c => `<figure>${ART.crop(c)}<figcaption>${F['ck_' + c] ? '✅ 已打卡' : '未打卡'}</figcaption></figure>`).join('')}</div>`) +
        step(3, F.client, '下载战队客户端', F.client ? '<p>已安装到桌面。人不够时会自动补位。</p>' : S.hello && done ? '<button class="primary" data-act="download">下载战队客户端</button>' : '<p>前两件事做完后开放下载。</p>'))];
    },
    roster: () => ['社员名册', frame('roster', `<div class="card b-roster"><h3>社员名册（节选）</h3><p class="mini">2023 年起编号改为四位。毕业社员保留编号。</p>${['2022', '2023', '2024', '2025'].map(y => `<h4>${y} 年入社</h4><div class="b-people">${Object.entries(WORLD.users).filter(([, u]) => u.reg.startsWith(y)).map(([n, u]) => link('bbs/u/' + u.no, `${ava(n)}<span><strong>${nick(n)}</strong><b>${u.no}</b>${u.role ? `<em>${u.role}</em>` : ''}<small>${u.sign || '　'}</small><small>最后登录 ${seen(n)}</small></span>`, '')).join('')}</div>`).join('')}</div>`)],
    photos: () => ['历年合照', frame('photos', `<div class="card"><h3>历年合照</h3><div class="grid">${[2022, 2023, 2024].map(y => `<figure class="hot" data-act="crew" data-y="${y}">${ART.crew(y)}<figcaption>${y}</figcaption></figure>`).join('')}</div><p class="mini">2025 年的合照等人齐了再拍</p>${S.F.sawChair ? '<p class="note">棉花：2022 年只有四个人。第五把椅子上，挂着耳机。</p>' : ''}</div>
      <div class="card"><h4>附件索引（原帖已删除的）</h4><p class="mini">2022秋/0917_小票_07.jpg ${grab('file')}${S.F.restored ? link('bbs/album', '打开所在相册') : ''}</p><p class="mini">2023春/活动室漏水_01.jpg</p><p class="mini">2023秋/主任实习照_糊的.jpg</p></div>`)],
    album: () => {
      if (!S.F.restored) return ['没有权限', frame('photos', '<div class="box"><p>这个相册没有公开链接。</p></div>')];
      if (!S.F.album) return ['2022 秋', frame('photos', `<div class="form"><h3>🔒 2022 秋</h3><p>密码提示：第一次五个人打赢那天（8 位数字）</p><input id="pwd" data-enter="unlock" maxlength="8"><button class="primary" data-act="unlock">打开</button><p class="err" id="err"></p></div>`)];
      return ['2022 秋', frame('photos', `<div class="card"><h3>2022 秋</h3><div class="grid"><figure class="hot" data-act="receipt">${ART.receipt(S.F.sawReceipt ? 1 : 0)}<figcaption>0917_小票_07.jpg</figcaption></figure><figure class="hot" data-act="crew" data-y="2022">${ART.crew(2022)}<figcaption>0917_合照.jpg</figcaption></figure></div><p class="mini">上传者：　　（07）· 共 2 张</p></div>`)];
    },
    signup: () => {
      if (!S.F.thanked) return ['新生杯报名表', frame('', '<div class="box"><p>报名还没有开始。</p></div>')];
      if (S.F.signed) return ['新生杯报名表', frame('', `<div class="card"><h3>新生杯报名表</h3><p class="ok">提交成功。CQDX 战队，已登记 4 人。</p><table><tr><th>第一位</th><td>棉花 0117</td></tr><tr><th>第二位</th><td>阿北 0092</td></tr><tr><th>第三位</th><td>老K 0088</td></tr><tr><th>第四位</th><td>小鱼干 0104</td></tr><tr><th>第五位</th><td>自动补位</td></tr></table></div>`)];
      return ['新生杯报名表', frame('', `<div class="card signup"><h3>新生杯报名表</h3><p>队名：CQDX 战队　填表人：棉花 0117</p><p class="mini">填写五位队员的社员编号，编号见${link('bbs/roster', '社员名册')}。</p>
        ${['一', '二', '三', '四', '五'].map((n, i) => `<label>第${n}位<input data-enter="signup" data-n="${i}" maxlength="6" placeholder="${i === 4 ? '没有可以不填' : '编号'}"></label>`).join('')}<button class="primary" data-act="signup">提交</button><p class="err" id="err"></p></div>`)];
    },
    admin: () => ['管理员登录', frame('', `<div class="form"><h3>管理员登录</h3><label>账号<input value="管理员" disabled></label><label>密码<input id="apwd" class="secret" data-enter="admin" autocomplete="off"></label><button class="primary" data-act="admin">登录</button><p class="err" id="err"></p></div>`)],
    pm: () => ['私信', frame('pm', `<div class="card"><h3>私信</h3>${[...myPms()].reverse().map(m => `<div class="floor">${ava(m.by)}<div>${m.by === '系统' ? '<strong>系统</strong>' : who(m.by)}<small>${day(m.at)}</small>${fmt(m.text)}</div></div>`).join('')}</div>`)],
    search: () => {
      const words = terms(q.get('q'));
      const people = words.length ? Object.entries(WORLD.users).filter(([n, u]) => words.every(w => n.toLowerCase().includes(w) || u.no === w)) : [];
      const list = words.length ? posts().filter(p => hit(words, postText(p))).sort(byLast) : [];
      const none = words.length && !people.length && !list.length;
      return ['搜索', frame('', `${words.length ? `<p class="crumb">“${esc(q.get('q'))}” 找到 ${people.length} 位社员，${list.length} 个帖子</p>` : '<p class="crumb">输入关键词，帖子、回复、社员编号都能搜</p>'}
        ${people.map(([n, u]) => `<div class="card user small">${ava(n)}<div>${link('bbs/u/' + u.no, `${n || '　　'} ${u.no}`)}<small>${u.sign}</small></div></div>`).join('')}
        ${none || !words.length ? '' : '<div class="card">'}${snapshot(words)}${list.map(p => `<div class="result">${link('bbs/post/' + p.id, mark(p.title, words))}<p>${snippet(postText(p), words)}</p><small>${p.by || '　　'} · ${p.at}</small></div>`).join('')}${none || !words.length ? '' : '</div>'}
        ${none ? '<div class="box"><p>没有找到相关内容。换个词试试，人名、店名、日期、编号都可以。</p></div>' : ''}`)];
    },
  };

  const register = () => ['社员注册', `<div class="bbs">${head()}
    <div class="form"><h3>社员注册</h3><p>本论坛仅限社员浏览</p><label>昵称<input value="棉花" disabled></label><label>邀请码<input id="code" data-enter="register" placeholder="见招新海报"></label><button class="primary" data-act="register">注册</button><p class="err" id="err"></p></div></div>`];

  // 被删帖子的三块碎片，第五晚开始才看得出是线索
  const grab = id => !S.F.digging || S.F.restored ? '' : S.got.length === 3 ? '<button data-act="pieces">拼起来看看</button>' : S.got.includes(id) ? '<button disabled>已记下</button>' : `<button data-act="grab" data-id="${id}">记下这一句</button>`;
  const snapshot = words => S.F.registered && words.length && words.every(w => '老灶鸡公煲 后门那家鸡公煲 年糕 07'.includes(w))
    ? `<div class="result snap"><span>[该帖已删除] 后门…… - 电竞社论坛</span><p>快照摘要：<strong>${STORY.fragments[0].text}</strong> ${grab('snap')}</p><small>原网页已删除，仅保留 2022-09-17 的快照摘要</small></div>` : '';

  // ============================== 搜索 ==============================
  const terms = t => (t || '').toLowerCase().split(/\s+/).filter(Boolean);
  const postText = p => [p.title, p.by, uno(p.by), p.at, plain(p.body), ...p.replies.map(r => `${r[0]}：${plain(r[2])}`)].join(' ');
  const hit = (words, text) => { const t = text.toLowerCase(); return words.every(w => t.includes(w)); };
  const mark = (text, words) => words.reduce((t, w) => t.replace(new RegExp(esc(w).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), m => `<mark>${m}</mark>`), esc(text));
  function snippet(text, words) {
    const i = Math.max(0, text.toLowerCase().indexOf(words[0]) - 24);
    return (i ? '…' : '') + mark(text.slice(i, i + 90), words) + '…';
  }

  // 全网索引：[网址, 标题, 正文, 日期]
  function index() {
    const out = [
      ['www', '重庆电讯职业学院 - 官方网站', '学校官网 通知公告 失物招领 学生社团 联系电话', ''],
      ['www/lost', '失物招领 - 重庆电讯职业学院', '失物招领登记 校园卡 饭卡 雨伞 耳机 每日 19:00 更新', ''],
      ['life', '后门街·本地生活', '后门街 店铺点评 美食 新闻 租房 天气', ''],
      ['life/weather', '一周天气预报 - 后门街·本地生活', '天气预报 天气 下雨 气温 降水概率 ' + WORLD.weather.map(w => w.slice(0, 2).join(' ')).join(' '), ''],
      ['life/rent', '租房信息 - 后门街·本地生活', '租房 ' + WORLD.rents.map(r => r.slice(1).join(' ')).join(' '), ''],
      ['map', '重庆电讯职业学院 校园地图', '校园地图 街景 历史街景 三号楼 图书馆 食堂 宿舍', ''],
      ['bbs', '重庆电讯电竞社论坛', '电竞社 社员论坛 fps 组队 注册需要邀请码', ''],
    ];
    WORLD.notices.filter(n => n.at <= now).forEach(n => out.push([`www/notice/${n.id}`, `${n.title} - 学校通知`, plain(n.body), n.at]));
    WORLD.news.filter(n => n.at <= now).forEach(n => out.push([`life/news/${n.id}`, `${n.title} - 后门街·本地生活`, plain(n.body), n.at]));
    Object.entries(WORLD.shops).forEach(([id, s]) => out.push([`life/shop/${id}`, `${s.name}（${s.state}）- 后门街·本地生活`, [s.addr, plain(s.intro), ...reviews(s).map(r => r[3])].join(' '), '']));
    const said = (id, old) => visitsOf(id, old).map(v => `${v[0] || '　　'}：${v[2]}`).join(' ');
    ART.places.forEach(([id, name]) => out.push([`map/${id}?y=2022`, `${name}（2022 年街景） - 校园地图`, said(id, true), '']));
    ART.places.forEach(([id, name]) => out.push([`map/${id}`, `${name} - 校园地图`, `${plain(WORLD.places[id])} ${said(id, false)}`, '']));
    if (S.F.registered) posts().forEach(p => out.push([`bbs/post/${p.id}`, `${p.title} - 电竞社论坛`, postText(p), p.at]));
    return out;
  }

  const so = () => {
    const words = terms(q.get('q'));
    if (!words.length) {
      return ['新标签页', `<div class="so home"><h1>山城搜索</h1>${searchBox('so', '搜点什么，或者直接输入网址')}<div class="quick">${S.sites.map(k => link(k, `<i class="fav f-${k}"></i>${H[k][1]}`, '')).join('')}</div></div>`];
    }
    const list = index().filter(x => hit(words, x[1] + ' ' + x[2])).sort((a, b) => hit(words, b[1]) - hit(words, a[1]));
    return [`${esc(q.get('q'))} - 山城搜索`, `<div class="so"><div class="sohead">${link('so', '山城搜索', 'logo')}${searchBox('so', '')}</div><p class="crumb">找到 ${list.length} 条结果</p>
      ${snapshot(words)}${list.map(([u, t, b, at]) => `<div class="result"><small>${show(u)}</small>${link(u, mark(t, words))}<p>${at ? at.slice(0, 10) + ' · ' : ''}${snippet(b, hit([words[0]], b) ? words : [''])}</p></div>`).join('') ||
        `<div class="box"><p>没有找到和“${esc(q.get('q'))}”相关的网页。</p><p>试试减少关键词，或者换一种说法。</p></div>`}</div>`];
  };

  // ============================== 学校官网 ==============================
  const school = (tab, main) => `<div class="www"><header><div class="crest">电讯</div><div><strong>重庆电讯职业学院</strong><small>CHONGQING TELECOM VOCATIONAL COLLEGE</small></div>${searchBox('www/search', '站内搜索')}</header>
    <nav>${[['', '首页'], ['notices', '通知公告'], ['lost', '失物招领'], ['about', '学校概况']].map(([id, n]) => link('www' + (id && '/' + id), n, tab === id ? 'on' : '')).join('')}</nav><div class="inner">${main}</div>
    <footer>地址：重庆市学府大道 1 号 · 学生处值班电话见校园卡背面<br>页面内容纯属虚构</footer></div>`;
  const notices = () => WORLD.notices.filter(n => n.at <= now);
  const lostItems = () => WORLD.lost.filter(x => x.at <= now && (!x.night || S.night >= x.night));
  const nrow = n => `<li>${link('www/notice/' + n.id, n.title)}<small>${n.dept}</small><time>${n.at}</time></li>`;
  const www = {
    '': () => ['首页', school('', `<figure class="banner">${ART.street('gate', 2025)}</figure><div class="cols"><div class="panel"><h3>通知公告${link('www/notices', '更多 ›')}</h3><ul>${notices().slice(0, 6).map(nrow).join('')}</ul></div>
      <div class="panel"><h3>失物招领${link('www/lost', '更多 ›')}</h3><ul>${lostItems().slice(0, 5).map(x => `<li>${link('www/lost/' + x.id, x.what)}<small>${x.where}</small></li>`).join('')}</ul></div></div>`)],
    notices: () => {
      const y = q.get('y') || '';
      return ['通知公告', school('notices', `<h2>通知公告</h2><div class="chips">${['', '2025', '2024', '2023', '2022'].map(v => link('www/notices' + (v && '?y=' + v), v || '全部', 'chip' + (v === y ? ' on' : ''))).join('')}</div><div class="panel"><ul>${notices().filter(n => n.at.startsWith(y)).map(nrow).join('')}</ul></div>`)];
    },
    notice: id => {
      const n = notices().find(x => x.id === id);
      return n ? [n.title, school('notices', `<article class="doc"><h2>${n.title}</h2><p class="by">${n.dept} · ${n.at} · 编号 ${n.id}</p>${fmt(n.body)}</article>`)] : lost();
    },
    lost: id => {
      if (!id) return ['失物招领', school('lost', `<h2>失物招领</h2><p class="mini">各处拾获物品统一登记，每日 19:00 更新。点开可查看详情和认领。</p><div class="panel"><table><tr><th>编号</th><th>物品</th><th>拾获地点</th><th>拾获时间</th></tr>${lostItems().map(x => `<tr class="hot" data-act="go" data-url="www/lost/${x.id}"><td>${x.id}</td><td>${x.what}</td><td>${x.where}</td><td>${x.at}</td></tr>`).join('')}</table></div>`)];
      const x = lostItems().find(i => i.id === id);
      if (!x) return lost();
      const claimed = S.F.cardFound && id === WORLD.lostTarget;
      return [`${x.what} ${id}`, school('lost', `<article class="doc"><h2>${x.what}</h2><p class="by">编号 ${id}</p><table><tr><th>拾获地点</th><td>${x.where}</td></tr><tr><th>拾获时间</th><td>${x.at}</td></tr><tr><th>描述</th><td>${x.desc}</td></tr><tr><th>状态</th><td>${claimed ? '已认领登记' : '待认领'}</td></tr></table>
        ${claimed ? '<p class="ok">认领登记成功。请于今日 21:00 前到一食堂一楼服务台领取。</p>' : x.card && S.F.cardLost ? '<div class="claim"><label>学号后四位<input id="sid" data-enter="claim" maxlength="4"></label><button class="primary" data-act="claim" data-id="' + id + '">认领</button><p class="err" id="err"></p></div>' : ''}</article>`)];
    },
    about: () => ['学校概况', school('about', '<article class="doc"><h2>学校概况</h2><p>重庆电讯职业学院是一所以信息通信类专业为主的高等职业院校，现有全日制在校生九千余人，设网络技术、软件技术、通信工程等二十四个专业。</p><p>校园依山而建，一食堂、三号教学楼之间高差十一米。新生常问的“有没有近路”，答案是：现在没有了。</p></article>')],
    search: () => siteSearch('www', '学校通知', body => school('', body)),
  };

  // ============================== 后门街 ==============================
  const street = (tab, main) => `<div class="life"><header>${link('life', '<i><svg viewBox="0 0 24 24" fill="#fff"><path d="M4 4h16l2 5a3 3 0 0 1-5 2.2a3.3 3.3 0 0 1-5 0a3.3 3.3 0 0 1-5 0A3 3 0 0 1 2 9zM4 13.5h16V20H4z"/></svg></i><span><strong>后门街</strong><small>本地生活</small></span>', 'logo')}
    <nav>${[['', '首页'], ['shops', '吃喝玩'], ['news', '街坊新闻'], ['rent', '租房'], ['weather', '天气']].map(([id, n]) => link('life' + (id && '/' + id), n, tab === id ? 'on' : '')).join('')}</nav>${searchBox('life/search', '搜店铺、菜名、新闻')}</header>${main}</div>`;
  const stars = n => `<span class="stars">${'★'.repeat(n)}${'☆'.repeat(5 - n)}</span>`;
  const newsList = () => WORLD.news.filter(n => n.at <= now);
  const isOpen = s => s.state === '营业中';
  const reviews = s => s.reviews.filter(r => on(r[1], r[4]));
  const shops = () => Object.entries(WORLD.shops).sort((a, b) => isOpen(b[1]) - isOpen(a[1]));
  const shopPic = id => `<img src="img/${id === 'express' ? 'express_2025' : 's_' + id}.jpg" alt="">`;
  const newsPic = id => id === 'facade' ? '<span class="ba"><img src="img/backgate_2022.jpg" alt=""><img src="img/backgate_2025.jpg" alt=""></span>' : `<img src="img/n_${id}.jpg" alt="">`;
  const shopCard = ([id, s]) => `<div class="l-shop hot${isOpen(s) ? '' : ' gone'}" data-act="go" data-url="life/shop/${id}"><div class="pic">${shopPic(id)}${isOpen(s) ? '' : `<b>${s.state}</b>`}</div><strong>${s.name}</strong><p>${stars(Math.round(s.score))}<em>${s.score}</em>${reviews(s).length} 条点评</p><small>${s.addr}</small></div>`;
  const newsRow = n => `<div class="l-news hot" data-act="go" data-url="life/news/${n.id}"><div class="pic">${newsPic(n.id)}</div><div><strong>${n.title}</strong><p>${plain(n.body)}</p><small>${n.at}</small></div></div>`;
  const newsSide = list => list.map(n => `<div class="l-mini hot" data-act="go" data-url="life/news/${n.id}"><div class="pic">${newsPic(n.id)}</div><div><strong>${n.title}</strong><small>${n.at}</small></div></div>`).join('');
  const SKY = { '晴': '☀️', '多云': '⛅', '阴': '☁️', '小雨': '🌧️', '阵雨': '⛈️' };
  const week = () => WORLD.weather.map(w => w[0] === WORLD.rained[0] && now > '2025-09-15 16:02' ? WORLD.rained : w);
  const today = () => week().find(w => w[0] === now.slice(5, 10)) || week()[0];
  const sky = () => `<div class="l-sky${today()[1].includes('雨') ? ' wet' : ''}"><i>${SKY[today()[1]]}</i><div><b>${today()[2]}</b><span>今天 ${today()[1]} · 降水概率 ${today()[3]}</span></div></div>`;
  const rentRow = (r, i) => {
    const [name, ...rest] = r[1].split('，'), price = rest.find(x => x.includes('/月'));
    return `<div class="l-rent"><div class="pic"><img src="img/r_${i + 1}.jpg" alt=""></div><div><strong>${name}</strong>${rest.filter(x => x !== price).map(x => `<span>${x}</span>`).join('')}<p>${r[2]}</p><small>${r[0]} 发布</small></div><em>${price.replace('/月', '<small>元/月</small>')}</em></div>`;
  };
  const life = {
    '': () => {
      const [top, ...rest] = newsList();
      return ['首页', street('', `<div class="l-top"><div class="l-lead hot" data-act="go" data-url="life/news/${top.id}">${newsPic(top.id)}<div><small>街坊新闻 · ${top.at}</small><strong>${top.title}</strong></div></div>
        <div>${link('life/weather', sky(), '')}<div class="panel"><h3>更多新闻${link('life/news', '全部 ›')}</h3>${newsSide(rest.slice(0, 3))}</div></div></div>
        <h3 class="l-h">街坊常去${link('life/shops', '全部商户 ›')}</h3><div class="l-grid">${shops().slice(0, 4).map(shopCard).join('')}</div>`)];
    },
    shops: () => ['吃喝玩', street('shops', `<h3 class="l-h">全部商户</h3><div class="l-grid">${shops().map(shopCard).join('')}</div>`)],
    shop: id => {
      const s = WORLD.shops[id];
      if (!s) return lost();
      const map = { bantang: 'map/backgate', laozao: 'map/backgate?y=2022', print: 'map/backgate', hair: 'map/backgate', express: 'map/express' }[id];
      const list = reviews(s).sort((a, b) => a[1] < b[1] ? 1 : -1);
      return [s.name, street('shops', `<div class="panel l-head"><div class="pic">${shopPic(id)}</div><div><h2>${s.name}<span class="${isOpen(s) ? 'open' : 'shut'}">${s.state}</span></h2><p class="score"><em>${s.score}</em>${stars(Math.round(s.score))}</p><p>${line(s.intro)}</p><p class="addr">📍 ${s.addr}${map ? link(map, '看街景', 'chip') : ''}</p></div></div>
        <div class="cols"><div class="panel"><h3>点评 ${list.length}</h3>${list.map(r => `<div class="floor">${ava(r[0])}<div><strong>${r[0]}</strong>${stars(r[2])}<small>${r[1]}</small><p>${esc(r[3])}</p></div></div>`).join('')}</div>
        <div class="panel"><h3>街坊还去</h3>${shops().filter(x => x[0] !== id && isOpen(x[1])).slice(0, 4).map(([k, x]) => `<div class="l-mini hot" data-act="go" data-url="life/shop/${k}"><div class="pic">${shopPic(k)}</div><div><strong>${x.name}</strong><small>${x.score} 分 · ${x.addr}</small></div></div>`).join('')}</div></div>`)];
    },
    news: id => {
      if (!id) return ['街坊新闻', street('news', `<div class="panel">${newsList().map(newsRow).join('')}</div>`)];
      const n = newsList().find(x => x.id === id);
      return n ? [n.title, street('news', `<div class="cols"><article class="panel l-doc"><h2>${n.title}</h2><p class="by">本站街坊记者 · ${n.at}</p><div class="pic">${newsPic(id)}</div>${fmt(n.body)}</article><div class="panel"><h3>其他新闻</h3>${newsSide(newsList().filter(x => x !== n))}</div></div>`)] : lost();
    },
    rent: () => ['租房', street('rent', `<div class="panel">${WORLD.rents.map(rentRow).join('')}</div>`)],
    weather: () => ['天气', street('weather', `${sky()}<div class="panel"><h3>学府片区 一周天气</h3><div class="week">${week().map(w => `<div class="${w[0] === now.slice(5, 10) ? 'today' : ''}"><small>${w[0].replace('-', '/')}</small><i>${SKY[w[1]]}</i><strong>${w[1]}</strong><span>${w[2]}</span><small>降水 ${w[3]}</small></div>`).join('')}</div><p class="mini">预报更新于今日 18:00。${now < '2025-09-15' ? '未来三天持续晴热，外出注意防晒，无需携带雨具。' : `9 月 15 日降雨未能提前预报，向各位街坊致歉。${link('life/news/rain', '相关报道')}`}</p></div>`)],
    search: () => siteSearch('life', '本地生活', body => street('', `<div class="panel">${body}</div>`)),
  };

  function siteSearch(site, name, wrap) {
    const words = terms(q.get('q'));
    const list = words.length ? index().filter(x => x[0].startsWith(site + '/') && hit(words, x[1] + ' ' + x[2])) : [];
    return [`搜索${name}`, wrap(`<p class="crumb">“${esc(q.get('q') || '')}” 找到 ${list.length} 条</p>${list.map(([u, t, b]) => `<div class="result">${link(u, mark(t.split(' - ')[0], words))}<p>${snippet(b, hit([words[0]], b) ? words : [''])}</p></div>`).join('') || '<div class="box"><p>没有找到相关内容。</p></div>'}`)];
  }

  // ============================== 地图 ==============================
  const CHECKINS = ['court', 'express', 'backgate'];
  const checked = () => CHECKINS.filter(c => S.F['ck_' + c]);
  const tasking = () => S.F.registered && !S.F.client;
  const visitsOf = (id, old) => WORLD.visits[id].filter(v => v[1] <= now && v[1] < '2023' === old);
  // 左边一栏加右边的地图或街景
  const mapFrame = (side, main) => `<div class="mapsite"><header>${link('map', '<i><svg viewBox="0 0 24 24"><path d="M12 2a7 7 0 0 0-7 7c0 5 7 13 7 13s7-8 7-13a7 7 0 0 0-7-7zm0 9.6A2.6 2.6 0 1 1 12 6.4a2.6 2.6 0 0 1 0 5.2z" fill="#fff"/></svg></i><span><strong>校园地图</strong><small>重庆电讯职业学院 · 街景版</small></span>', 'logo')}${searchBox('map/search', '搜地点、留言')}</header><div class="mapcols"><aside>${side}</aside><div>${main}</div></div></div>`;
  const checkCard = () => {
    const n = checked().length, all = CHECKINS.length;
    return `<div class="mcard task"><h4>新人打卡<b>${n} / ${all}</b></h4><div class="prog"><i style="width:${n / all * 100}%"></i></div>
      <div class="refs">${CHECKINS.map((c, i) => `<figure class="${S.F['ck_' + c] ? 'got' : ''}">${ART.crop(c)}<figcaption>${S.F['ck_' + c] ? ART.places.find(p => p[0] === c)[1] : '照片 ' + (i + 1)}</figcaption></figure>`).join('')}</div>
      <p>${n < all ? '找到照片里的地方，在它的街景里打卡' : `三处都找到了，${link('bbs/task', '回新人任务')}`}</p></div>`;
  };
  const placeRow = ([id, name]) => `<li class="hot" data-act="go" data-url="map/${id}"><img src="img/${id}_2025.jpg" alt=""><span><strong>${name}</strong><small>${WORLD.placeKind[id]} · ${visitsOf(id, false).length} 条留言</small></span>${S.F['ck_' + id] ? '<em>✓ 已打卡</em>' : ''}</li>`;

  function map(id) {
    if (id === 'search') return siteSearch('map', '校园地图', body => mapFrame(`<div class="mcard"><h4>全部地点</h4><ul class="spots">${ART.places.map(placeRow).join('')}</ul></div>`, `<div class="mcard">${body}</div>`));
    const task = tasking() ? checkCard() : '';
    if (!id) return ['校园地图', mapFrame(`${task}<div class="mcard"><h4>全部地点<b>${ART.places.length}</b></h4><ul class="spots">${ART.places.map(placeRow).join('')}</ul></div>`, `<div class="map">${ART.map(checked())}</div>`)];
    const p = ART.places.find(x => x[0] === id);
    if (!p) return lost();
    const old = q.get('y') === '2022', year = old ? 2022 : 2025, done = S.F['ck_' + id] && !old;
    const notes = [...(done ? [['棉花', STORY.nights[1].date.replace(/\//g, '-'), '新人任务打卡']] : []), ...visitsOf(id, old)];
    const near = ART.places.filter(x => x !== p).sort((a, b) => Math.hypot(a[2] - p[2], a[3] - p[3]) - Math.hypot(b[2] - p[2], b[3] - p[3])).slice(0, 3);
    return [p[1], mapFrame(`<div class="mcard spot">${link('map', '← 返回地图', 'mini')}<h2>${p[1]}<span>${WORLD.placeKind[id]}</span></h2><p>${line(id === 'backgate' && old ? '后门街，2022 年秋。7 号当时是[[life/shop/laozao|老灶鸡公煲]]。' : WORLD.places[id])}</p></div>${task}
      <div class="mcard"><h4>${old ? '2022 年的留言' : '大家的留言'}<b>${notes.length}</b></h4>${notes.map(v => `<div class="visit">${ava(v[0])}<div><strong>${v[0] || '　　'}</strong><small>${v[1].slice(0, 10)}</small><p>${v[2]}</p></div></div>`).join('')}</div>
      <div class="mcard"><h4>附近</h4><div class="chips">${near.map(x => link('map/' + x[0], x[1], 'chip')).join('')}</div></div>`,
    `<div class="street">${ART.street(id, year)}${done ? `<div class="stamp-ok"><small>校园地图</small><strong>已打卡</strong><small>${STORY.nights[1].date.replace(/\//g, '.')}</small></div>` : ''}
      ${tasking() && !old && !done ? `<button class="checkin" data-act="checkin" data-id="${id}">📍 在这里打卡</button>` : ''}<div class="years">${[2022, 2025].map(y => link(`map/${id}${y === 2022 ? '?y=2022' : ''}`, y, y === year ? 'on' : '')).join('')}</div></div>`)];
  }

  const lost = () => ['找不到页面', '<div class="none"><h2>404</h2><p>这个页面不存在，或者已经被删除。</p></div>'];

  function page(url, state, stamp) {
    S = state;
    now = stamp;
    const [path, qs] = url.split('?');
    q = new URLSearchParams(qs || '');
    const [site, sub = '', arg = ''] = path.split('/');
    let out;
    if (site === 'so') out = so();
    else if (site === 'map') out = map(sub);
    else if (site === 'bbs') out = !S.F.registered ? register() : bbs[sub] ? bbs[sub](decodeURIComponent(arg)) : lost();
    else if (site === 'www') out = www[sub] ? www[sub](arg) : lost();
    else if (site === 'life') out = life[sub] ? life[sub](arg) : lost();
    else out = ['无法访问此网站', `<div class="none"><h2>无法访问此网站</h2><p>${esc(url.slice(5))} 的服务器找不到了。请检查网址有没有写错。</p></div>`];
    return { title: out[0], html: out[1], site };
  }

  return { page, parse, show, CHECKINS, unreadPm: (state, stamp) => { S = state; now = stamp; return myPms().length; } };
})();
