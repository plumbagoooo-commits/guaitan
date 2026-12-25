// 游戏逻辑：存档、对话流程、窗口、各应用页面。
(() => {
  const SAVE_KEY = 'cqdx-guaitan-ch1';
  const $ = s => document.querySelector(s);
  const L = STORY.lines;

  // ---------- 存档：S 里的内容全部写进浏览器本地存储 ----------
  const fresh = () => ({ night: 1, started: false, done: false, F: {}, chats: { p: [], yy: [] }, ask: { p: null, yy: null }, queue: { p: [], yy: [] }, unread: { p: 0, yy: 0 }, hints: {}, got: [], picked: [] });
  let S = fresh();
  const save = () => { try { localStorage.setItem(SAVE_KEY, JSON.stringify(S)); } catch (e) { /* 隐私模式下无法存档 */ } };
  const load = () => { try { return JSON.parse(localStorage.getItem(SAVE_KEY)); } catch (e) { return null; } };

  // ---------- 只在本次打开时有效的界面状态 ----------
  let activeChat = 'p';
  let readyShown = '';
  let hintKey = '', hintReady = false, hintTimer = 0;
  let page = 'home'; // 论坛当前页
  let pageArg = '';
  let place = null; // 地图当前地点
  let year = 2025;
  let browserTab = 'forum';
  let clientTab = 'lobby';
  const running = { p: false, yy: false };
  let ghostTyping = false; // 异常：伊伊离线却在输入
  let swapAvatar = false; // 异常：伊伊的头像闪成小p的
  let ghostTimer = 0, swapTimer = 0;

  // ---------- 对话流程 ----------
  const ASKS = {
    open1: { who: 'p', opts: [{ t: L.openMe, run: 'open1' }] },
    open2: { who: 'p', opts: [{ t: L.openMe2, run: 'open2' }] },
    hello: { who: 'yy', opts: L.yyHelloMe.map(t => ({ t, run: 'hello' })) },
    path: { who: 'yy', opts: [{ t: L.yyPathMe, run: 'path' }] },
    wall: { who: 'yy', opts: [{ t: L.wallMe, run: 'wall' }] },
    pot: { who: 'yy', opts: [{ t: L.potMe, run: 'pot' }] },
    shot: { who: 'p', opts: [{ t: L.shotMe, run: 'shot' }] },
    shot2: { who: 'p', opts: [{ t: L.shotMe2, run: 'shot2' }] },
  };
  // 玩家发出回复之后
  const RUN = {
    open1: () => say('p', L.openP2, 'askOpen2'),
    open2: () => say('p', L.openP3),
    hello: i => say('yy', [L.yyReact[i], ...L.yyPath], 'askPath'),
    path: () => say('yy', L.yyBye, 'byeDone'),
    wall: () => say('yy', L.wallYy, 'wallDone'),
    pot: () => say('yy', L.potYy2, 'potDone'),
    shot: () => { set('sentShot'); say('p', L.shotP, 'askShot2'); },
    shot2: () => say('p', L.shotP2, 'shotDone'),
  };
  // 对方一段话说完之后
  const DONE = {
    askOpen1: () => ask('open1'),
    askOpen2: () => ask('open2'),
    askHello: () => ask('hello'),
    askPath: () => ask('path'),
    byeDone: () => set('yyBye'),
    wallDone: () => set('wallTalk'),
    askPot: () => ask('pot'),
    potDone: () => { set('potTalk'); toast('伊伊 已下线'); },
    askShot2: () => ask('shot2'),
    shotDone: () => set('gotShot'),
    endDone: () => set('chapterEnd'),
  };

  function say(who, lines, done) {
    S.queue[who].push({ lines: [...lines], done });
    save();
    pump(who);
  }

  function pump(who) {
    if (running[who]) return;
    const job = S.queue[who][0];
    if (!job) return;
    if (!job.lines.length) {
      S.queue[who].shift();
      if (job.done) DONE[job.done]();
      save();
      renderWin('chat');
      return pump(who);
    }
    running[who] = true;
    renderWin('chat');
    setTimeout(() => {
      running[who] = false;
      push(who, 'them', job.lines.shift());
      pump(who);
    }, STORY.typingDelay);
  }

  function ask(id) {
    S.ask[ASKS[id].who] = id;
    save();
    renderWin('chat');
  }

  function choose(i) {
    const opt = ASKS[S.ask[activeChat]].opts[i];
    S.ask[activeChat] = null;
    push(activeChat, 'me', opt.t);
    RUN[opt.run](i);
  }

  // 当晚每发三条消息过一分钟，聊天时间和任务栏时钟共用
  function now(extra = 0) {
    const [h, m] = STORY.nights[S.night].time.split(':').map(Number);
    const sent = Object.values(S.chats).flat().filter(x => x.night === S.night).length;
    const total = h * 60 + m + Math.floor((sent + extra) / 3);
    return `${String(Math.floor(total / 60) % 24).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
  }

  function push(who, from, text) {
    S.chats[who].push({ from, text, night: S.night, at: now() });
    if (from === 'them' && !(visible('chat') && activeChat === who)) {
      S.unread[who]++;
      notice(who);
    }
    SFX.play(from === 'me' ? 'send' : 'message');
    renderWin('chat');
    renderDesk();
    save();
  }

  // 求助按钮：卡在同一个待办上一阵子才出现，和小p话没说完时收起，每个待办最多两条
  const hintGoal = () => goals().find(x => x[0]);
  function armHint(key) {
    hintKey = key;
    hintReady = false;
    clearTimeout(hintTimer);
    hintTimer = setTimeout(() => { hintReady = true; renderWin('chat'); }, STORY.hintDelay);
  }
  function canHint() {
    const g = hintGoal();
    return !!g && hintReady && g[0] === hintKey && !S.ask.p && !S.queue.p.length && (S.hints[g[0]] || 0) < 2;
  }

  function hint() {
    if (!canHint()) return;
    const g = hintGoal();
    const n = S.hints[g[0]] || 0;
    S.hints[g[0]] = n + 1;
    armHint(g[0]);
    push('p', 'me', `帮我看看：${g[1]}`);
    say('p', [STORY.hints[g[0]][n]]);
  }

  // ---------- 伊伊的朋友圈 ----------
  const momentList = () => STORY.moments.filter(m => m.flag ? S.F[m.flag] : S.night >= m.night);
  const newMoment = () => momentList().length > (S.seenMoments || 0);
  const momentToast = () => toast('伊伊 发布了一条朋友圈', openMoments);

  function openMoments() {
    const list = momentList();
    S.seenMoments = list.length;
    save();
    const el = makeWin('moments', '朋友圈', 460, 620);
    el.querySelector('.body').innerHTML = `<div class="moments"><div class="cover"><strong>伊伊</strong>${ava('伊伊')}</div>${[...list].reverse().map(m => `<article>${ava('伊伊')}<div><strong>伊伊</strong><p>${m.text}</p>
      ${m.photo ? `<figure class="hot" data-act="view" data-id="${m.photo}" data-name="朋友圈图片">${ART[m.photo]()}</figure>` : ''}
      <small>${m.time || (m.night === S.night ? '刚刚' : day(m.night))}</small>${m.like ? `<div class="like">♡ ${m.like}</div>` : ''}</div></article>`).join('')}<p class="tip">朋友仅展示最近三天的朋友圈</p></div>`;
    renderWin('chat');
    renderDesk();
  }

  // ---------- 进度 ----------
  const SUCCESS = /^(registered|sawPath|sawShop|sawEmpty|sawDate|ayou|restored|album|ck_)/;

  function set(flag) {
    if (S.F[flag]) return;
    S.F[flag] = true;
    if (STORY.moments.some(m => m.flag === flag)) momentToast();
    if (SUCCESS.test(flag)) SFX.play('success', .45);
    if (flag === 'sawReceipt' || flag === 'sawChair') SFX.play('sting', .7);
    onFlag(flag);
    save();
    refresh();
  }

  function onFlag(flag) {
    if (flag === 'sawPath') say('yy', L.againYy);
    if (flag === 'sawShop') offerShot();
    if (flag === 'sawReceipt') say('yy', L.endYy, 'endDone');
  }

  // 当前目标，同时决定待办便签和小p给哪条提示
  function goals() {
    const F = S.F;
    if (S.night === 1) {
      if (!F.registered) return [['register', '注册电竞社论坛']];
      if (!F.client) return [['checkin', '完成新人打卡']];
      if (!F.match1) return [['match', '打第一局']];
      if (!F.yyBye) return [['', '回伊伊消息']];
      return [];
    }
    if (S.night === 2) {
      if (!F.wallTalk) return [['', '找伊伊算账：那条近路']];
      if (!F.sawPath) return [['path', '那条近路到底存不存在']];
      if (!F.match2) return [['match', '陪伊伊打一把']];
      if (!F.potTalk) return [['', '回伊伊消息']];
      if (!F.sawShop) return [['shop', '后门哪有鸡公煲？']];
      if (!F.sentShot) return [['sendshot', '把结算截图给小p看看']];
      if (!F.sawEmpty) return [['compare', '两张截图哪里不一样']];
      if (!F.sawDate) return [['date', '伊伊什么时候成了我好友']];
      return [];
    }
    const list = [];
    if (!F.sawChair) list.push(['photo', '翻翻历年合照']);
    if (!F.ayou) list.push(['ayou', '伊伊以前的搭档是什么时候变的']);
    if (!F.restored) list.push(['post', '找那家店的老帖子']);
    else if (!F.album) list.push(['password', '打开 2022 秋相册']);
    else if (!F.sawReceipt) list.push(['receipt', '这张小票是谁的']);
    return list;
  }

  const canSleep = () => (S.night === 1 && S.F.yyBye) || (S.night === 2 && S.F.sawDate && S.F.sawEmpty);
  const canFinish = () => S.F.chapterEnd && S.F.sawChair && S.F.ayou;

  // ---------- 剧情节点 ----------
  const NIGHT_START = {
    1: () => say('p', L.openP, 'askOpen1'),
    2: () => {
      toast('手机照片已同步：IMG_0916.jpg', () => openApp('photos'));
      activeChat = 'yy';
      ask('wall');
    },
    3: () => { toast('伊伊 离线'); momentToast(); },
  };

  const ambient = () => SFX.ambient(S.night === 3 ? ['night', 'dread'] : ['night']);

  function offerShot() {
    ask('shot');
    toast('要不要给小p看看那张截图？', () => openChat('p'));
  }

  function match() {
    const box = $('#win-client .body');
    box.innerHTML = '<div class="center"><div class="spin"></div><p>匹配中……当前 4 / 5</p></div>';
    setTimeout(() => {
      box.innerHTML = '<div class="center"><h3>已为你补位：伊伊</h3></div>';
      SFX.play('match');
      setTimeout(() => {
        clientTab = 'result';
        if (S.night === 1) {
          set('match1');
          say('yy', L.yyHello, 'askHello');
        } else {
          set('match2');
          say('yy', L.potYy, 'askPot');
        }
        refresh();
      }, 1200);
    }, 1500);
  }

  function enterNight(n) {
    Object.assign(S, { night: n, started: false });
    readyShown = '';
    save();
    clientTab = 'lobby';
    page = 'home';
    place = null;
    year = 2025;
    closeAll();
    renderDesk();
    nightCard();
  }

  function nightCard() {
    const n = STORY.nights[S.night];
    overlay(`<h1>${n.title}</h1><p>${n.date} ${n.time}</p><button data-act="start">继续</button>`);
  }

  function endCard() {
    SFX.ambient(['dread']);
    overlay(`<h1>第一章 · 完</h1><p>昨天 02:47，有人改过那张三年前的小票。</p><p class="next">第二章《查无此人》敬请期待</p><button data-act="totitle">返回标题</button>`);
  }

  // ---------- 桌面与窗口 ----------
  const APPS = {
    chat: { name: '聊天', w: 760, h: 540, render: renderChat },
    browser: { name: '浏览器', w: 760, h: 540, render: renderBrowser },
    photos: { name: '相册', w: 880, h: 580, render: renderPhotos },
    client: { name: '战队客户端', w: 960, h: 640, render: renderClient },
  };
  let z = 10;

  function renderDesk() {
    const key = hintGoal()?.[0] || '';
    if (key !== hintKey) armHint(key);
    const unread = S.unread.p + S.unread.yy;
    $('#icons').innerHTML = Object.entries(APPS)
      .filter(([id]) => id !== 'client' || S.F.client)
      .map(([id, a]) => `<button class="icon" data-act="open" data-id="${id}"><span>${ART.icon(id)}${id === 'chat' && unread ? `<b>${unread}</b>` : ''}</span>${a.name}</button>`).join('');
    const g = goals();
    $('#todo').innerHTML = '<h4>待办</h4>' + (g.length ? g.map(x => `<p>· ${x[1]}</p>`).join('') : '<p>· 没什么事了</p>') +
      (canSleep() ? '<button data-act="sleep">关机睡觉</button>' : '') +
      (canFinish() ? '<button data-act="finish">结束第一章</button>' : '');
    $('#apps').innerHTML = Object.entries(APPS)
      .filter(([id]) => id !== 'client' || S.F.client)
      .map(([id, a]) => `<button class="app ${isOpen(id) ? 'run' : ''}" data-act="task" data-id="${id}" title="${a.name}">${ART.icon(id)}${id === 'chat' && (unread || newMoment()) ? '<b></b>' : ''}</button>`).join('');
    // 浏览器最大化时便签被挡住，能睡觉或结束时另外提醒一次
    const ready = canSleep() ? '可以关机睡觉了' : canFinish() ? '可以结束第一章了' : '';
    if (ready && ready !== readyShown && browserCovers()) {
      readyShown = ready;
      toast(`待办：${ready}（点这里回到桌面）`, showDesktop);
    }
    $('#clock').innerHTML = `${now(-1)}<br>${STORY.nights[S.night].date}`;
  }

  const isOpen = id => !!document.getElementById('win-' + id);
  const browserCovers = () => !!$('#win-browser.max:not([hidden])');
  // 窗口开着、没最小化、也没被最大化的浏览器盖住
  function visible(id) {
    const el = document.getElementById('win-' + id), b = $('#win-browser.max:not([hidden])');
    return !!el && !el.hidden && !(b && b !== el && +b.style.zIndex > +el.style.zIndex);
  }

  function showDesktop() {
    document.querySelectorAll('.win').forEach(w => { w.hidden = true; });
    renderDesk();
  }

  // 点任务栏图标：在最前面就最小化，否则打开并置顶
  function task(id) {
    const el = document.getElementById('win-' + id);
    if (el && !el.hidden && +el.style.zIndex === z) {
      el.hidden = true;
      return refresh();
    }
    openApp(id);
  }

  function makeWin(id, title, w, h) {
    let el = document.getElementById('win-' + id);
    if (!el) {
      el = document.createElement('section');
      el.id = 'win-' + id;
      el.className = 'win';
      // 在任务栏以上的桌面区域居中
      const width = Math.min(w, innerWidth - 20), height = Math.min(h, innerHeight - 60);
      Object.assign(el.style, { width: width + 'px', height: height + 'px', left: (innerWidth - width) / 2 + 'px', top: (innerHeight - 48 - height) / 2 + 'px' });
      const controls = id === 'browser' ? '<button data-act="minwin" data-id="browser">—</button><button data-act="maxwin" data-id="browser">❐</button>' : '';
      if (id === 'browser') el.classList.add('max');
      el.innerHTML = `<header><span></span><div>${controls}<button data-act="close" data-id="${id}">✕</button></div></header><div class="body"></div>`;
      $('#desktop').appendChild(el);
      dragWindow(el);
    }
    el.querySelector('header span').textContent = title;
    el.style.zIndex = ++z;
    el.hidden = false;
    return el;
  }

  function openApp(id) {
    const a = APPS[id];
    makeWin(id, a.name, a.w, a.h);
    renderWin(id);
    renderDesk();
  }

  function openChat(who) {
    activeChat = who;
    openApp('chat');
  }

  function renderWin(id) {
    const el = document.getElementById('win-' + id);
    if (el && APPS[id]) APPS[id].render(el.querySelector('.body'));
  }

  function refresh() {
    Object.keys(APPS).forEach(renderWin);
    renderDesk();
  }

  function closeAll() {
    document.querySelectorAll('.win').forEach(w => w.remove());
    $('#toasts').innerHTML = '';
  }

  function dragWindow(el) {
    el.addEventListener('pointerdown', () => { el.style.zIndex = ++z; });
    const head = el.querySelector('header');
    head.addEventListener('pointerdown', e => {
      if (e.target.closest('button') || el.classList.contains('max')) return;
      const dx = e.clientX - el.offsetLeft, dy = e.clientY - el.offsetTop;
      head.setPointerCapture(e.pointerId);
      head.onpointermove = m => {
        el.style.left = m.clientX - dx + 'px';
        el.style.top = Math.max(0, m.clientY - dy) + 'px';
      };
      head.onpointerup = () => { head.onpointermove = null; };
    });
  }

  function toast(text, onClick, silent) {
    const t = document.createElement('div');
    t.className = 'toast';
    t.textContent = text;
    t.onclick = () => { onClick && onClick(); t.remove(); };
    $('#toasts').appendChild(t);
    if (!silent) SFX.play('notify', .4);
    setTimeout(() => t.remove(), 6000);
  }

  // 微信式消息提醒：不显示内容，点开聊天才看得到；读过之前一直挂着
  function notice(who) {
    let t = $(`#toasts [data-who="${who}"]`);
    if (!t) {
      t = document.createElement('div');
      t.className = 'toast msg-tip';
      t.dataset.who = who;
      t.onclick = () => openChat(who);
      $('#toasts').appendChild(t);
    }
    const name = STORY.contacts[who].name;
    t.innerHTML = `${ava(name)}<div><strong>${name}</strong><small>发来 ${S.unread[who]} 条消息</small></div>`;
  }

  function overlay(html) {
    $('#overlay').innerHTML = `<div>${html}</div>`;
    $('#overlay').hidden = false;
  }

  function fail(text) {
    SFX.play('error', .5);
    $('#err').textContent = text;
  }

  // ---------- 聊天窗口 ----------
  const ava = name => `<span class="ava">${ART.avatar(swapAvatar && name === '伊伊' ? '小p' : name)}</span>`;
  const day = n => STORY.nights[n].date.slice(5).replace(/^0?(\d+)\/0?(\d+)$/, '$1月$2日');
  const preview = text => text.startsWith('[图片]') ? '[图片]' : text;

  function bubble(m) {
    if (!m.text.startsWith('[图片]')) return `<p>${m.text}</p>`;
    const fromP = m.text.includes('小p收到的截图');
    return `<figure class="shot${fromP ? ' hot' : ''}"${fromP ? ' data-act="compare" title="和我的截图并排对比"' : ''}><h5>胜利</h5>${resultTable(fromP)}</figure>${fromP ? '<button data-act="compare">和我的截图并排对比</button>' : ''}`;
  }

  // 两处异常各只发生一次
  function anomalies() {
    if (S.night === 2 && S.F.sawEmpty && !S.F.swapped && !swapTimer) {
      swapTimer = setTimeout(() => {
        S.F.swapped = true;
        swapAvatar = true;
        save();
        SFX.play('glitch', .5);
        renderWin('chat');
        setTimeout(() => { swapAvatar = false; renderWin('chat'); }, 1600);
      }, 3500);
    }
    if (S.night === 3 && activeChat === 'yy' && !S.F.ghost && !S.F.sawReceipt && !ghostTimer) {
      ghostTimer = setTimeout(() => {
        S.F.ghost = true;
        ghostTyping = true;
        save();
        SFX.play('typing', .5);
        renderWin('chat');
        setTimeout(() => { ghostTyping = false; renderWin('chat'); }, 4500);
      }, 2500);
    }
  }

  function renderChat(box) {
    if (visible('chat')) {
      S.unread[activeChat] = 0;
      $(`#toasts [data-who="${activeChat}"]`)?.remove();
    }
    const who = Object.keys(S.chats).filter(k => k === 'p' || S.F.match1);
    const name = STORY.contacts[activeChat].name;
    const typing = running[activeChat] || (ghostTyping && activeChat === 'yy');
    let last = null;
    let msgs = activeChat === 'p' ? `<div class="stamp"><span>${STORY.contacts.p.sub}</span></div>` : '';
    for (const m of S.chats[activeChat]) {
      const minutes = +m.at.slice(0, 2) * 60 + +m.at.slice(3);
      if (!last || last.night !== m.night || minutes - last.minutes >= 3) {
        msgs += `<div class="stamp"><span>${m.night === S.night ? '' : day(m.night) + ' '}${m.at}</span></div>`;
        last = { night: m.night, minutes };
      }
      msgs += `<div class="msg ${m.from}">${ava(m.from === 'me' ? '棉花' : name)}<div class="content">${bubble(m)}</div></div>`;
    }
    const list = who.map(k => {
      const m = S.chats[k][S.chats[k].length - 1];
      return `<button class="conv ${k === activeChat ? 'on' : ''}" data-act="contact" data-id="${k}">
        <span class="face">${ava(STORY.contacts[k].name)}${S.unread[k] ? `<span class="badge">${S.unread[k]}</span>` : ''}</span>
        <span class="info2"><strong>${STORY.contacts[k].name}</strong><small>${m ? preview(m.text) : ''}</small></span>
        <time>${m ? (m.night === S.night ? m.at : day(m.night)) : ''}</time></button>`;
    }).join('');
    const pending = S.ask[activeChat];
    const opts = pending ? ASKS[pending].opts.map((o, i) => `<button class="reply" data-act="choose" data-i="${i}">${preview(o.t)}</button>`).join('') : '';
    const tools = ['smile', 'folder', 'scissors', 'history'].map(g => `<i>${ART.glyph(g)}</i>`).join('');
    box.innerHTML = `<div class="chat">
      <aside>${ava('棉花')}<i class="on">${ART.glyph('chat')}</i>${momentList().length ? `<button data-act="moments" title="朋友圈">${ART.glyph('moments')}${newMoment() ? '<b></b>' : ''}</button>` : ''}<i>${ART.glyph('contacts')}</i><i>${ART.glyph('star')}</i><i class="last">${ART.glyph('menu')}</i></aside>
      <nav><div class="search"><span>${ART.glyph('search')}搜索</span></div>${list}</nav>
      <div class="pane">
        <div class="title">${typing ? '对方正在输入…' : name}</div>
        <div class="msgs">${msgs}</div>
        <div class="composer">
          <div class="tools">${tools}${activeChat === 'p' && canHint() ? '<button class="ghost" data-act="hint">求助小p</button>' : ''}</div>
          <div class="draft">${opts || '<span class="caret"></span>'}</div>
          <div class="send"><span>发送(S)</span></div>
        </div>
      </div></div>`;
    const scroller = box.querySelector('.msgs');
    scroller.scrollTop = scroller.scrollHeight;
    if (visible('chat')) anomalies();
  }

  // ---------- 相册与看图 ----------
  function photoList() {
    const list = [['junxun', '军训最后一天.jpg'], ['couple', '和小p_走之前.jpg'], ['poster', '招新海报.png']];
    if (S.night >= 2) list.push(['wall', 'IMG_0916.jpg']);
    return list;
  }

  function renderPhotos(box) {
    const list = photoList();
    box.innerHTML = `<div class="album"><h4>全部照片<small>${list.length} 张</small></h4><div class="shots">${list.map(([id, name]) => `<figure class="hot" data-act="view" data-id="${id}" data-name="${name}">${ART[id]()}<figcaption>${name}</figcaption></figure>`).join('')}</div></div>`;
    // 缩略图铺满裁切；海报是竖图，保留上面的标题
    box.querySelectorAll('figure').forEach(f => f.querySelector('svg').setAttribute('preserveAspectRatio', f.dataset.id === 'poster' ? 'xMidYMin slice' : 'xMidYMid slice'));
  }

  function viewer(name, html, info, onHot) {
    const el = makeWin('viewer', name, 920, 660);
    let scale = 1, x = 0, y = 0;
    const isReceipt = html === null;
    el.querySelector('.body').innerHTML = `<div class="viewer"><div class="tools"><button data-z="out">－ 缩小</button><button data-z="in">＋ 放大</button><button data-z="reset">适应窗口</button>
      ${isReceipt ? '<label>亮度<input type="range" name="b" min="30" max="150" value="100"></label><label>对比度<input type="range" name="c" min="50" max="250" value="100"></label>' : ''}
      ${info ? '<button data-z="info">ⓘ 照片信息</button>' : ''}</div><div class="info" hidden>${info || ''}</div><div class="stage"><div class="img">${isReceipt ? ART.receipt(0) : html}</div></div></div>`;
    const img = el.querySelector('.img'), stage = el.querySelector('.stage');
    const apply = () => { img.style.transform = `translate(${x}px, ${y}px) scale(${scale})`; };
    const zoom = k => { scale = Math.max(1, Math.min(8, scale * k)); if (scale === 1) x = y = 0; apply(); };
    el.querySelector('.tools').onclick = e => {
      const a = e.target.dataset.z;
      if (a === 'in') zoom(1.5);
      if (a === 'out') zoom(1 / 1.5);
      if (a === 'reset') { scale = 1; x = y = 0; apply(); }
      if (a === 'info') el.querySelector('.info').hidden ^= 1;
    };
    stage.onwheel = e => { e.preventDefault(); zoom(e.deltaY < 0 ? 1.2 : 1 / 1.2); };
    stage.onpointerdown = e => {
      const sx = e.clientX - x, sy = e.clientY - y;
      let moved = false;
      stage.onpointermove = m => {
        if (Math.abs(m.clientX - e.clientX) + Math.abs(m.clientY - e.clientY) > 4) moved = true;
        x = m.clientX - sx; y = m.clientY - sy; apply();
      };
      window.addEventListener('pointerup', up => {
        stage.onpointermove = null;
        if (!moved && onHot && stage.contains(up.target)) onHot(up, img);
      }, { once: true });
    };
    if (isReceipt) {
      const b = el.querySelector('[name=b]'), c = el.querySelector('[name=c]');
      b.oninput = c.oninput = () => {
        const clamp = v => Math.max(0, Math.min(1, v));
        const reveal = clamp((100 - b.value) / 40) * clamp((c.value - 100) / 70);
        img.innerHTML = ART.receipt(reveal);
        img.style.filter = `brightness(${b.value}%) contrast(${c.value}%)`;
        if (reveal >= 0.85) set('sawReceipt');
      };
    }
  }

  // 第五把椅子在画面最右侧
  function clickChair(e, img) {
    const svg = img.querySelector('svg'), r = svg.getBoundingClientRect(), vb = svg.viewBox.baseVal;
    const k = Math.min(r.width / vb.width, r.height / vb.height);
    if ((e.clientX - r.left - (r.width - vb.width * k) / 2) / k / vb.width > 0.71 && !S.F.sawChair) {
      set('sawChair');
      toast('棉花：这把椅子上……挂着耳机。没有人。');
    }
  }

  // ---------- 浏览器：论坛与地图 ----------
  function renderBrowser(box) {
    const url = browserTab === 'forum' ? 'bbs.cqdx-esports.local' : 'map.local/campus';
    const tabs = [['forum', '电竞社论坛'], ['map', '校园地图']].map(([id, n]) => `<button class="${browserTab === id ? 'on' : ''}" data-act="tab" data-id="${id}"><i class="fav-${id}"></i>${n}</button>`).join('');
    box.innerHTML = `<div class="browser"><div class="tabs">${tabs}<span>＋</span></div>
      <div class="urlbar"><span>←</span><span>→</span><span>⟳</span><span class="url"><em>ⓘ</em>${url}<em>☆</em></span>${ava('棉花')}</div>
      <div class="page"><div class="wrap">${browserTab === 'forum' ? forum() : mapPage()}</div></div></div>`;
  }

  function mapPage() {
    if (!place) return `<div class="map">${ART.map()}</div><p class="tip">点地点看街景</p>`;
    const name = ART.places.find(p => p[0] === place)[1];
    const todo = S.night === 1 && S.F.registered && !S.F.client;
    const years = [2022, 2025].map(y => `<button class="${y === year ? 'on' : ''}" data-act="year" data-y="${y}">${y}</button>`).join('');
    return `<div class="bar"><button data-act="backmap">← 地图</button><strong>${name}</strong>${todo ? '<button data-act="checkin">在这里打卡</button>' : ''}</div>
      <div class="street">${ART.street(place, year)}<div class="years">${years}</div>
      ${S.F.shopCard && place === 'backgate' && year === 2022 ? '<div class="card shopcard"><strong>老灶鸡公煲</strong><br>后门街 7 号<br><em>2022 年 12 月停业</em></div>' : ''}</div>`;
  }

  const CHECKINS = ['court', 'express', 'backgate'];
  const SITE = '<div class="site"><strong>重庆电讯电竞社</strong><small>CQDX E-SPORTS CLUB · 社员论坛</small></div>';

  function forum() {
    if (!S.F.registered) {
      return `${SITE}<div class="form"><h3>社员注册</h3><p>本论坛仅限社员。昵称：棉花</p><input id="code" placeholder="邀请码"><button class="primary" data-act="register">注册</button><p class="err" id="err"></p></div>`;
    }
    const nav = [['home', '首页'], ['checkin', '新人打卡'], ['roster', '社员名册'], ['photos', '历年合照'], ['search', '搜索']];
    if (S.F.restored) nav.push(['album', '云相册']);
    const head = `${SITE}<div class="nav">${nav.map(([id, n]) => `<button class="${page === id ? 'on' : ''}" data-act="page" data-id="${id}">${n}</button>`).join('')}<span>棉花 · 0117</span></div>`;
    return head + (PAGES[page] || PAGES.home)();
  }

  const PAGES = {
    home: () => {
      const all = [STORY.pinned, ...STORY.posts];
      return `<ul class="posts">${all.map((p, i) => `<li class="hot" data-act="post" data-i="${i}">${ava(p.author.split(' ')[0])}<span class="main">${i ? '' : '<span class="tag">置顶</span>'}${p.title.replace('【置顶】', '')}<small>${p.author} · ${p.meta}</small></span></li>`).join('')}</ul>`;
    },
    post: () => {
      const p = [STORY.pinned, ...STORY.posts][pageArg];
      const extra = p === STORY.pinned ? `<figure class="hot" data-act="view" data-id="honor" data-name="第一胜.png">${ART.honor()}</figure>` : '';
      const floor = (author, meta, text, more = '') => `<div class="floor">${ava(author.split(' ')[0])}<div><strong>${author}</strong><small>${meta}</small><p>${text}</p>${more}</div></div>`;
      const [time, count] = p === STORY.pinned ? ['置顶', p.meta.split(' · ')[1]] : p.meta.split(' · ');
      return `<button class="back" data-act="page" data-id="home">← 返回首页</button>
        <article class="thread"><h2>${p.title.replace('【置顶】', '')}</h2>${floor(p.author, `楼主 · ${time}`, p.body, extra)}</article>
        <article class="thread"><h4>${count}<span>只显示最新 ${p.replies.length} 条</span></h4>${p.replies.map(r => floor(...r)).join('')}</article>`;
    },
    checkin: () => {
      const done = CHECKINS.every(c => S.F['ck_' + c]);
      return `<h3>新人打卡</h3><p>三张照片各拍了校园的一角。在地图街景里找到它们，点“在这里打卡”。</p>
        <div class="grid">${CHECKINS.map(c => `<figure>${ART.crop(c)}<figcaption>${S.F['ck_' + c] ? '✅ 已打卡' : '未打卡'}</figcaption></figure>`).join('')}</div>
        ${done ? (S.F.client ? '<p>战队客户端已安装到桌面。</p>' : '<button data-act="download">下载战队客户端</button>') : ''}`;
    },
    roster: () => `<h3>社员名册（节选）</h3><table><tr><th>编号</th><th>昵称</th></tr>
      ${[['06', '阿哲'], ['07', ''], ['08', '小满'], ['0088', '老K'], ['0092', '阿北'], ['0104', '小鱼干'], ['0117', '棉花']].map(r => `<tr><td>${r[0]}</td><td>${r[1]}</td></tr>`).join('')}</table>`,
    photos: () => `<h3>历年合照</h3><div class="grid">${[2022, 2023, 2024].map(y => `<figure class="hot" data-act="crew" data-y="${y}">${ART.crew(y)}<figcaption>${y}</figcaption></figure>`).join('')}</div>
      ${S.F.sawChair ? '<p class="note">棉花：2022 年只有四个人。第五把椅子上，挂着耳机。</p>' : ''}`,
    search: () => {
      let out = '';
      const q = pageArg.trim();
      if (q) out = S.night >= 2 && /老灶|鸡公煲/.test(q) ? shopResults() : '<p>没有找到相关内容。</p>';
      return `<h3>站内搜索</h3><div class="bar"><input id="q" value="${q.replace(/"/g, '&quot;').replace(/</g, '&lt;')}" placeholder="关键词"><button data-act="search">搜索</button></div>${out}`;
    },
    ayou: () => `<h3>阿柚 的发帖</h3><small>${STORY.ayou.signature}</small>
      <p class="tip">${S.F.ayou ? '从 10 月 8 日起，她的“～”再也没有出现过。' : '从哪一篇起，她像换了个人？'}</p>
      <ul class="posts">${STORY.ayou.posts.map(p => `<li>${ava('阿柚')}<span class="main">${p.text}<small>阿柚 · ${p.date}</small></span>${S.F.ayou ? '' : `<button data-act="pickayou" data-d="${p.date}">从这篇起</button>`}</li>`).join('')}</ul><p class="err" id="err"></p>`,
    album: () => {
      if (!S.F.album) {
        return `<div class="form"><h3>🔒 2022 秋</h3><p>密码提示：第一次五个人打赢那天（8 位数字）</p><input id="pwd" maxlength="8"><button data-act="unlock">打开</button><p class="err" id="err"></p></div>`;
      }
      return `<h3>2022 秋</h3><div class="grid"><figure class="hot" data-act="receipt">${ART.receipt(0)}<figcaption>0917_小票_07.jpg</figcaption></figure></div>`;
    },
  };

  function shopResults() {
    const [snip, quote, file] = STORY.fragments;
    const item = (f, title, body) => `<li><span class="main"><strong>${title}</strong><small>${body}</small></span><button data-act="collect" data-id="${f.id}" ${S.got.includes(f.id) ? 'disabled' : ''}>${S.got.includes(f.id) ? '已收集' : '收集这段'}</button></li>`;
    let out = `<ul class="posts">${item(snip, '[该帖已删除] 后门……', `摘要：${snip.text}`)}
      ${item(quote, 'Re: 测评帖', `引用：${quote.text}<br>小票传相册了，07 那份记得加年糕。`)}
      ${item(file, '相册索引', file.text)}</ul>`;
    if (S.got.length === 3 && !S.F.restored) {
      out += `<div class="card"><strong>拼回原帖</strong>（按顺序点）<div>${STORY.fragments.slice().reverse().map(f => `<button data-act="piece" data-id="${f.id}" ${S.picked.includes(f.id) ? 'disabled' : ''}>${f.text}</button>`).join('')}</div>
        <p>${S.picked.map(id => STORY.fragments.find(f => f.id === id).text).join(' ')}</p><p class="err" id="err"></p></div>`;
    }
    if (S.F.restored) {
      out += `<div class="card"><strong>已还原的帖子</strong><p>后门那家鸡公煲还开着，报我名字多送一份年糕</p><p>附件：2022秋/0917_小票_07.jpg</p><p class="note">和伊伊说的一字不差。</p><button data-act="page" data-id="album">打开云相册</button></div>`;
    }
    return out;
  }

  // ---------- 战队客户端 ----------
  function resultTable(hideYy) {
    const rows = [['棉花', '14 / 7'], ['阿北', '11 / 9'], ['伊伊', '12 / 8'], ['小鱼干', '6 / 11'], ['老K', '9 / 10']];
    return `<table class="result"><tr><th>队员</th><th>击杀 / 阵亡</th></tr>${rows.map(([n, k], i) => hideYy && n === '伊伊' ? `<tr data-row="${i}"><td>&nbsp;</td><td></td></tr>` : `<tr data-row="${i}"><td>${ava(n)}${n}</td><td>${k}</td></tr>`).join('')}</table>`;
  }

  const MATES = [['棉花', '0117'], ['阿北', '0092'], ['小鱼干', '0104'], ['老K', '0088']];

  function renderClient(box) {
    const F = S.F;
    const tabs = [['lobby', '大厅']];
    if (F.match1) tabs.push(['result', '结算'], ['friend', '伊伊'], ['history', '战绩']);
    const head = `<div class="gc-bar"><strong>${ART.icon('client')}CQDX 战队</strong><div class="nav">${tabs.map(([id, n]) => `<button class="${clientTab === id ? 'on' : ''}" data-act="ctab" data-id="${id}">${n}</button>`).join('')}</div><span>${ava('棉花')}棉花 · 0117</span></div>`;
    let body = '';
    if (clientTab === 'lobby') {
      const can = (S.night === 1 && !F.match1) || (S.night === 2 && F.sawPath && !F.match2);
      const slots = MATES.map(([n, id]) => `<div class="slot">${ava(n)}<strong>${n}</strong><small>${id}</small><em>已准备</em></div>`).join('') +
        '<div class="slot empty"><span class="ava">＋</span><strong>等待补位</strong></div>';
      body = `<div class="center"><p class="gc-mode">排位赛 · 五人组队</p><h3>当前队伍 4 / 5</h3><div class="slots">${slots}</div><button class="primary" data-act="match" ${can ? '' : 'disabled'}>开始匹配</button><p class="gc-mode">${can ? '&nbsp;' : '现在没人约你。'}</p></div>`;
    } else if (clientTab === 'result') {
      body = `<h3 class="win-title">胜利</h3><p class="gc-mode">排位赛 · 五人组队</p><div class="gc-card">${resultTable(false)}</div>`;
    } else if (clientTab === 'friend') {
      if (S.night >= 2 && !F.sawDate) setTimeout(() => set('sawDate'), 0);
      body = `<div class="gc-card profile">${ava('伊伊')}<div><strong>伊伊</strong><br>${S.night === 3 && !F.sawReceipt ? '<span class="off">○ 离线</span>' : '<span class="online">● 在线</span>'}</div></div>
        <div class="gc-card row"><span>成为好友</span><strong>${S.night >= 2 ? '2022-09-17' : '—'}</strong></div>
        ${S.night >= 2 ? '<p class="note">可是我上周才注册。</p>' : ''}`;
    } else {
      body = `<h3>伊伊的战绩</h3>
        ${S.night >= 3 ? '<div class="gc-card row"><span>常驻搭档</span><button data-act="ayou">阿柚（2024）</button></div>' : ''}
        <div class="gc-card row"><span>最近同队</span><strong>${ava('棉花')}棉花</strong></div>`;
    }
    box.innerHTML = head + (clientTab === 'lobby' ? body : `<div class="page">${body}</div>`);
  }

  // ---------- 标题画面与菜单 ----------
  function titleScreen(confirmNew) {
    const has = !!load();
    $('#title').hidden = false;
    $('#title').innerHTML = `<div class="titlebox"><p class="kicker">第一章 · 固定队友</p><h1>重庆电讯怪谈</h1><p class="slogan">你的固定队友已上线。</p>
      ${confirmNew ? '<p>开始新游戏会覆盖现在的存档。</p><button data-act="newsure">确定重新开始</button><button data-act="totitle">取消</button>'
        : `${has ? '<button data-act="resume">继续游戏</button>' : ''}<button data-act="newgame">新游戏</button>`}
      <small>请用电脑游玩，并打开声音<br>剧情与人物纯属虚构 · 部分图片由 AI 生成</small></div>`;
  }

  function enterDesk() {
    $('#title').hidden = true;
    renderDesk();
  }

  function menu(confirmRestart) {
    $('#menu').hidden = false;
    $('#menu').innerHTML = `<div>${confirmRestart ? '<p>存档会被删除，确定吗？</p><button data-act="wipe">删除并重新开始</button><button data-act="openmenu">取消</button>'
      : '<button data-act="closemenu">返回游戏</button><button data-act="totitle">回到标题画面</button><button data-act="askwipe">重新开始</button><p class="tip">进度会自动保存</p>'}</div>`;
  }

  const muteLabel = () => { $('#mute').textContent = SFX.muted() ? '🔇' : '🔊'; };

  // ---------- 点击事件 ----------
  const actions = {
    newgame: () => load() ? titleScreen(true) : actions.newsure(),
    newsure: () => { S = fresh(); enterDesk(); enterNight(1); },
    resume: () => {
      S = load();
      enterDesk();
      if (S.done) return endCard();
      if (!S.started) return nightCard();
      ambient();
      ['p', 'yy'].forEach(who => S.unread[who] && notice(who));
      pump('p');
      pump('yy');
    },
    totitle: () => location.reload(),
    openmenu: () => menu(false),
    closemenu: () => { $('#menu').hidden = true; },
    askwipe: () => menu(true),
    wipe: () => { localStorage.removeItem(SAVE_KEY); location.reload(); },
    mute: () => {
      SFX.toggle();
      muteLabel();
      if (!SFX.muted() && S.started) ambient();
    },
    open: d => openApp(d.id),
    close: d => { document.getElementById('win-' + d.id).remove(); refresh(); },
    task: d => task(d.id),
    minwin: d => { document.getElementById('win-' + d.id).hidden = true; refresh(); },
    maxwin: d => { document.getElementById('win-' + d.id).classList.toggle('max'); refresh(); },
    start: () => {
      $('#overlay').hidden = true;
      S.started = true;
      save();
      ambient();
      NIGHT_START[S.night]();
    },
    sleep: () => enterNight(S.night + 1),
    contact: d => { activeChat = d.id; renderWin('chat'); renderDesk(); },
    choose: d => choose(+d.i),
    hint,
    moments: openMoments,
    tab: d => { browserTab = d.id; renderWin('browser'); },
    page: d => { browserTab = 'forum'; page = d.id; pageArg = ''; renderWin('browser'); },
    post: d => { page = 'post'; pageArg = +d.i; renderWin('browser'); },
    register: () => {
      if ($('#code').value.trim().toUpperCase() === STORY.inviteCode) { page = 'checkin'; set('registered'); }
      else fail('邀请码不对');
    },
    place: d => { place = d.id; year = 2025; renderWin('browser'); },
    backmap: () => { place = null; renderWin('browser'); },
    year: d => {
      year = +d.y;
      if (S.night >= 2 && year === 2022 && place === 'alley' && S.F.wallTalk) set('sawPath');
      renderWin('browser');
    },
    shop: () => {
      S.F.shopCard = true;
      save();
      if (S.night === 2 && S.F.potTalk) set('sawShop');
      renderWin('browser');
    },
    checkin: () => {
      if (!CHECKINS.includes(place) || year !== 2025) return toast('和三张照片都对不上');
      set('ck_' + place);
      const left = CHECKINS.filter(c => !S.F['ck_' + c]).length;
      toast(left ? `打卡成功，还差 ${left} 处` : '三处打卡完成，回论坛领客户端');
    },
    download: () => { set('client'); toast('战队客户端安装完成', () => openApp('client')); },
    match,
    ctab: d => { clientTab = d.id; renderWin('client'); },
    ayou: () => { browserTab = 'forum'; page = 'ayou'; openApp('browser'); },
    pickayou: d => {
      if (d.d === STORY.ayou.answer) set('ayou');
      else fail('这篇前后，她说话好像没什么变化……');
    },
    search: () => { pageArg = $('#q').value; renderWin('browser'); },
    collect: d => { if (!S.got.includes(d.id)) S.got.push(d.id); save(); renderWin('browser'); },
    piece: d => {
      S.picked.push(d.id);
      if (S.picked.length === 3) {
        if (S.picked.join() === STORY.fragments.map(f => f.id).join()) return set('restored');
        S.picked = [];
        renderWin('browser');
        return fail('读起来不通顺');
      }
      save();
      renderWin('browser');
    },
    unlock: () => {
      if ($('#pwd').value.trim() === STORY.albumPassword) set('album');
      else fail('密码错误');
    },
    view: d => viewer(d.name, ART[d.id](), d.id === 'wall' ? '拍摄时间：2025-09-16 07:52<br>设备：棉花的手机' : ''),
    // 看过一次空椅子之后再打开 2022 年合照，画面会变
    crew: d => viewer(`${d.y} 合照.jpg`, ART.crew(+d.y, +d.y === 2022 && S.F.sawChair), '', +d.y === 2022 ? clickChair : null),
    receipt: () => viewer('0917_小票_07.jpg', null, '最后修改：<strong>昨天 02:47</strong>'),
    compare: () => {
      const el = makeWin('compare', '截图对比', 620, 360);
      el.querySelector('.body').innerHTML = `<div class="page"><p>点出不一样的那一行</p><div class="two"><div><h4>我的</h4>${resultTable(false)}</div><div><h4>小p收到的</h4>${resultTable(true)}</div></div></div>`;
      el.querySelector('.two').onclick = e => {
        const tr = e.target.closest('tr');
        if (!tr) return;
        if (tr.dataset.row !== '2') return toast('这一行两边一样');
        el.remove();
        if (S.F.sawEmpty) return;
        openChat('p');
        push('p', 'me', L.emptyMe);
        say('p', L.emptyP);
        set('sawEmpty');
      };
    },
    finish: () => { S.done = true; save(); closeAll(); endCard(); },
  };

  document.addEventListener('click', e => {
    const el = e.target.closest('[data-act]');
    if (!el || el.disabled) return;
    if (el.tagName === 'BUTTON' && el.dataset.act !== 'choose') SFX.play('click', .25);
    actions[el.dataset.act](el.dataset);
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && $('#title').hidden) return $('#menu').hidden ? menu(false) : actions.closemenu();
    if (e.key !== 'Enter') return;
    const map = { code: 'register', q: 'search', pwd: 'unlock' };
    if (map[e.target.id]) actions[map[e.target.id]]();
  });

  $('#wall').innerHTML = ART.wallpaper();
  ART.preload();
  muteLabel();
  titleScreen();
})();
