// 游戏逻辑：存档、对话、待办、窗口、对局。文字在 story.js 和 sites.js，网页在 web.js。
(() => {
  const SAVE_KEY = 'cqdx-guaitan-ch1-v2';
  const $ = s => document.querySelector(s);

  // ---------- 存档：S 里的内容全部写进浏览器本地存储 ----------
  const fresh = () => ({ night: 1, started: false, F: {}, like: 0, chats: { p: [], yy: [] }, ask: { p: null, yy: null }, queue: { p: [], yy: [] }, unread: { p: 0, yy: 0 }, hints: {}, posted: {}, hello: null, sites: ['bbs', 'www', 'map'], seenPm: 0, got: [], done: false, clock: '', clockFrom: 0 });
  let S = fresh();
  const save = () => { try { localStorage.setItem(SAVE_KEY, JSON.stringify(S)); } catch (e) { /* 隐私模式下无法存档 */ } };
  const load = () => { try { return JSON.parse(localStorage.getItem(SAVE_KEY)); } catch (e) { return null; } };

  // ---------- 只在本次打开时有效的界面状态 ----------
  let activeChat = 'p';
  let readyShown = false;
  let dayTimer = 0, rolling = false; // 等着换天；时钟正在转
  let hintKey = '', hintReady = false, hintTimer = 0;
  let tabs = [{ stack: ['so'], i: 0 }], cur = 0; // 浏览器标签页，各自有前进后退
  let clientTab = 'lobby';
  let M = null; // 正在打的对局，关掉客户端就作废
  let openMemo = 0, openTrash = 0;
  let picked = []; // 拼帖子时已经点过的碎片
  let ghostTyping = false, swapAvatar = false, ghostTimer = 0, swapTimer = 0; // 两处异常
  const running = { p: false, yy: false };

  // ---------- 时间：每三条消息过一分钟，剧情节点会让时钟往后跳 ----------
  const sentTonight = () => Object.values(S.chats).flat().filter(x => x.night === S.night).length;
  function now(extra = 0) {
    const [h, m] = (S.clock || STORY.nights[S.night].time).split(':').map(Number);
    const total = h * 60 + m + Math.max(0, Math.floor((sentTonight() - S.clockFrom + extra) / 3));
    return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
  }
  const stamp = () => `${STORY.nights[S.night].date.replace(/\//g, '-')} ${now()}`;

  // ---------- 对话 ----------
  function play(id) {
    const n = STORY.talks[id];
    queue(n.who, n.say, n.ask ? { ask: id } : { set: n.set, next: n.next });
  }

  function queue(who, lines, after) {
    S.queue[who].push({ lines: [...lines], ...after });
    save();
    pump(who);
  }

  // 还有回复没选的时候，对方后面的话先等着
  function pump(who) {
    const job = S.queue[who][0];
    if (running[who] || S.ask[who] || !job) return;
    if (!job.lines.length) {
      S.queue[who].shift();
      if (job.ask) S.ask[who] = job.ask;
      if (job.set) set(job.set);
      if (job.next) play(job.next);
      save();
      renderWin('chat');
      renderDesk();
      return pump(who);
    }
    running[who] = true;
    renderWin('chat');
    setTimeout(() => {
      running[who] = false;
      push(who, 'them', job.lines.shift());
      pump(who);
    }, Math.min(2200, 600 + job.lines[0].length * 70) * STORY.speed);
  }

  function choose(i) {
    const who = activeChat, n = STORY.talks[S.ask[who]], o = n.ask[i];
    S.ask[who] = null;
    S.like += o.like || 0;
    if (!o.quiet) push(who, 'me', o.t);
    queue(who, o.say, { set: n.set, next: o.next || n.next });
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

  // ---------- 待办与求助 ----------
  const goals = () => STORY.goals[S.night].filter(g => !S.F[g.done] && (!g.after || S.F[g.after]));
  const dayDone = () => STORY.goals[S.night].every(g => S.F[g.done]);

  // 求助按钮：卡在同一个待办上一阵子才出现，和小p话没说完时收起，每个待办最多两条
  function armHint(key) {
    hintKey = key;
    hintReady = false;
    clearTimeout(hintTimer);
    hintTimer = setTimeout(() => { hintReady = true; renderWin('chat'); }, STORY.hintDelay);
  }
  const hintId = g => `${S.night}-${g.id}`;
  function canHint() {
    const g = goals()[0];
    return !!g && !!g.hints && hintReady && hintId(g) === hintKey && !S.ask.p && !S.queue.p.length && (S.hints[hintKey] || 0) < g.hints.length;
  }
  function hint() {
    if (!canHint()) return;
    const g = goals()[0], n = S.hints[hintKey] || 0;
    S.hints[hintKey] = n + 1;
    armHint(hintKey);
    push('p', 'me', `帮我看看：${g.text}`);
    queue('p', [g.hints[n]], {});
  }

  function set(flag) {
    if (S.F[flag]) return;
    S.F[flag] = true;
    const jump = STORY.nights[S.night].clock[flag];
    if (jump > now()) { S.clock = jump; S.clockFrom = sentTonight(); }
    if (/^(registered|hello|client|cardFound|signed|sawPath|sawShop|sawEmpty|sawDate|ayou|restored|album|ck_)/.test(flag)) SFX.play('success', .45);
    if (flag === 'sawReceipt' || flag === 'sawChair') SFX.play('sting', .7);
    if (flag === 'potTalk') toast('伊伊 已下线');
    if (flag === 'truth') toast('伊伊 上线了', () => openChat('yy'));
    if (flag === 'match1') toast('伊伊 添加你为好友');
    if (STORY.moments.some(m => m.flag === flag)) toast('伊伊 发布了一条朋友圈', openMoments);
    (STORY.onFlag[flag] || []).forEach(play);
    save();
    refresh();
    if (S.F.sawReceipt && S.F.sawChair && S.F.ayou) set('truth');
  }

  // ---------- 时间推进：事办完、消息看完，过几秒时间自己往后走，不打断桌面 ----------
  const waitingWho = () => ['p', 'yy'].find(w => S.ask[w] || S.queue[w].length || S.unread[w]);

  function passTime() {
    if (rolling) return;
    const ready = S.started && !lastNight() && dayDone() && !waitingWho();
    if (ready && !dayTimer) dayTimer = setTimeout(nextDay, STORY.dayPause);
    if (!ready) { clearTimeout(dayTimer); dayTimer = 0; }
  }

  // 右下角的时钟快速转到下一次打开电脑的时候
  function nextDay() {
    dayTimer = 0;
    if (waitingWho()) return;
    rolling = true;
    const mins = t => +t.slice(0, 2) * 60 + +t.slice(3), next = STORY.nights[S.night + 1];
    const from = mins(now(-1)), total = 1440 + mins(next.time) - from;
    let i = 0;
    const roll = setInterval(() => {
      const t = from + Math.round(total * ++i / 50), m = t % 1440;
      $('#clock').innerHTML = `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}<br>${t < 1440 ? STORY.nights[S.night].date : next.date}`;
      if (i < 50) return;
      clearInterval(roll);
      rolling = false;
      startDay(S.night + 1);
    }, 40 * STORY.speed);
  }

  function startDay(n) {
    Object.assign(S, { night: n, started: true, clock: '', clockFrom: 0 });
    if (!isOpen('client')) clientTab = 'lobby';
    ambient();
    if (n === 4) toast('手机照片已同步：IMG_0916.jpg', () => openApp('photos'));
    if (n === 5) toast('伊伊 离线');
    set('night' + n);
    STORY.start[n].forEach(play);
  }

  function endCard() {
    SFX.ambient(['dread']);
    overlay('<h1>第一章 · 完</h1><p>昨天 02:47，有人改过那张三年前的小票。</p><p class="next">第二章《查无此人》敬请期待</p><button data-act="totitle">返回标题</button>');
  }

  const lastNight = () => S.night === Object.keys(STORY.nights).length;
  const ambient = () => SFX.ambient(lastNight() ? ['night', 'dread'] : ['night']);

  // ---------- 桌面与窗口 ----------
  const APPS = {
    chat: { name: '聊天', w: 760, h: 540, render: renderChat },
    browser: { name: '浏览器', w: 860, h: 560, render: renderBrowser },
    photos: { name: '相册', w: 880, h: 580, render: renderPhotos },
    memo: { name: '备忘录', w: 720, h: 500, render: box => renderNotes(box, memoList(), openMemo, 'memo') },
    client: { name: '战队客户端', get w() { return Math.min(1500, Math.max(980, innerWidth * .72)); }, get h() { return this.w * .65; }, render: renderClient },
    trash: { name: '回收站', w: 720, h: 460, render: box => renderNotes(box, STORY.trash, openTrash, 'trashitem') },
  };
  const hasApp = id => id !== 'client' || S.F.client;
  let z = 10;

  function renderDesk() {
    const g = goals(), key = g[0] ? hintId(g[0]) : '';
    if (key !== hintKey) armHint(key);
    const unread = S.unread.p + S.unread.yy, chapterDone = lastNight() && dayDone();
    const apps = Object.entries(APPS).filter(([id]) => hasApp(id));
    $('#icons').innerHTML = apps.map(([id, a]) => `<button class="icon" data-act="open" data-id="${id}"><span>${ART.icon(id)}${id === 'chat' && unread ? `<b>${unread}</b>` : ''}</span>${a.name}</button>`).join('');
    $('#todo').innerHTML = '<h4>待办</h4>' + (g.length ? g.map(x => `<p>· ${x.text}</p>`).join('') : waitingWho() ? `<p>· 看看${STORY.contacts[waitingWho()].name}的消息</p>` : '<p>· 没什么事了</p>') + (chapterDone ? '<button data-act="finish">结束第一章</button>' : '');
    $('#apps').innerHTML = apps.filter(([id]) => id !== 'trash').map(([id, a]) => `<button class="app ${isOpen(id) ? 'run' : ''}" data-act="task" data-id="${id}" title="${a.name}">${ART.icon(id)}${id === 'chat' && (unread || newMoment()) ? '<b></b>' : ''}</button>`).join('');
    // 浏览器最大化时便签被挡住，能结束时另外提醒一次
    if (chapterDone && !readyShown && browserCovers()) {
      readyShown = true;
      toast('待办：可以结束第一章了（点这里回到桌面）', showDesktop);
    }
    $('#clock').innerHTML = `${now(-1)}<br>${STORY.nights[S.night].date}`;
    passTime();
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

  function toast(text, onClick) {
    const t = document.createElement('div');
    t.className = 'toast';
    t.textContent = text;
    t.onclick = () => { onClick && onClick(); t.remove(); };
    $('#toasts').appendChild(t);
    SFX.play('notify', .4);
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
  const brief = text => text.startsWith('[图片]') ? '[图片]' : text;

  function bubble(text) {
    if (!text.startsWith('[图片]')) return `<p>${text}</p>`;
    if (text.includes('IMG_0916')) return `<figure class="shot pic hot" data-act="view" data-id="wall" data-name="IMG_0916.jpg">${ART.wall()}</figure>`;
    const fromP = text.includes('小p收到的');
    return `<figure class="shot${fromP ? ' hot' : ''}"${fromP ? ' data-act="compare"' : ''}><h5>胜利</h5>${resultTable(STORY.matches[4], fromP)}</figure>${fromP ? '<button data-act="compare">和我的截图并排对比</button>' : ''}`;
  }

  // 两处异常各只发生一次：头像闪成小p；伊伊离线却在输入
  function anomalies() {
    if (S.F.sawEmpty && !S.F.swapped && !swapTimer) {
      swapTimer = setTimeout(() => {
        S.F.swapped = swapAvatar = true;
        save();
        SFX.play('glitch', .5);
        renderWin('chat');
        setTimeout(() => { swapAvatar = false; renderWin('chat'); }, 1600);
      }, 3500);
    }
    if (S.F.askedYy && activeChat === 'yy' && !S.F.ghost && !S.F.truth && !ghostTimer) {
      ghostTimer = setTimeout(() => {
        S.F.ghost = ghostTyping = true;
        save();
        SFX.play('typing', .5);
        renderWin('chat');
        setTimeout(() => { ghostTyping = false; renderWin('chat'); }, 4500);
      }, 2000);
    }
  }
  const day = n => STORY.nights[n].date.slice(5).replace(/^0?(\d+)\/0?(\d+)$/, '$1月$2日');

  function renderChat(box) {
    if (visible('chat')) {
      S.unread[activeChat] = 0;
      $(`#toasts [data-who="${activeChat}"]`)?.remove();
    }
    const who = Object.keys(S.chats).filter(k => k === 'p' || S.F.match1);
    const name = STORY.contacts[activeChat].name;
    let last = null;
    let msgs = `<div class="stamp"><span>${activeChat === 'p' ? STORY.contacts.p.sub : '你们已经是好友了，现在可以开始聊天'}</span></div>`;
    for (const m of S.chats[activeChat]) {
      const minutes = +m.at.slice(0, 2) * 60 + +m.at.slice(3);
      if (!last || last.night !== m.night || minutes - last.minutes >= 3) {
        msgs += `<div class="stamp"><span>${m.night === S.night ? '' : day(m.night) + ' '}${m.at}</span></div>`;
        last = { night: m.night, minutes };
      }
      msgs += `<div class="msg ${m.from}">${ava(m.from === 'me' ? '棉花' : name)}<div class="content">${bubble(m.text)}</div></div>`;
    }
    const list = who.map(k => {
      const m = S.chats[k][S.chats[k].length - 1];
      return `<button class="conv ${k === activeChat ? 'on' : ''}" data-act="contact" data-id="${k}">
        <span class="face">${ava(STORY.contacts[k].name)}${S.unread[k] ? `<span class="badge">${S.unread[k]}</span>` : ''}</span>
        <span class="info2"><strong>${STORY.contacts[k].name}</strong><small>${m ? brief(m.text) : ''}</small></span>
        <time>${m ? (m.night === S.night ? m.at : day(m.night)) : ''}</time></button>`;
    }).join('');
    const pending = S.ask[activeChat];
    const opts = pending ? STORY.talks[pending].ask.map((o, i) => `<button class="reply" data-act="choose" data-i="${i}">${o.t}</button>`).join('') : '';
    const tools = ['smile', 'folder', 'scissors', 'history'].map(g => `<i>${ART.glyph(g)}</i>`).join('');
    box.innerHTML = `<div class="chat">
      <aside>${ava('棉花')}<i class="on">${ART.glyph('chat')}</i>${momentList().length ? `<button data-act="moments" title="朋友圈">${ART.glyph('moments')}${newMoment() ? '<b></b>' : ''}</button>` : ''}<i>${ART.glyph('contacts')}</i><i>${ART.glyph('star')}</i><i class="last">${ART.glyph('menu')}</i></aside>
      <nav><div class="search"><span>${ART.glyph('search')}搜索</span></div>${list}</nav>
      <div class="pane">
        <div class="title">${running[activeChat] || (ghostTyping && activeChat === 'yy') ? '对方正在输入…' : name}</div>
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

  // ---------- 朋友圈 ----------
  const momentList = () => STORY.moments.filter(m => S.F[m.flag]);
  const newMoment = () => momentList().length > (S.seenMoments || 0);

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

  // ---------- 备忘录与回收站 ----------
  const memoList = () => STORY.memos.filter(m => !m.flag || S.F[m.flag]).reverse();

  function renderNotes(box, list, sel, act) {
    const m = list[sel];
    const text = t => t.replace(/&/g, '&amp;').replace(/</g, '&lt;');
    box.innerHTML = `<div class="notes"><nav>${list.map((x, i) => `<button class="${i === sel ? 'on' : ''}" data-act="${act}" data-i="${i}"><strong>${x.title}</strong><small>${x.at.slice(5).replace('-', '月')}日 ${text(x.body.split('\n')[0])}</small></button>`).join('')}</nav>
      <article><small>${x2(m.at)}</small><h3>${m.title}</h3>${m.body.split('\n').map(l => `<p>${text(l) || '&nbsp;'}</p>`).join('')}</article></div>`;
  }
  const x2 = at => at.replace(/^(\d+)-0?(\d+)-0?(\d+)$/, '$1年$2月$3日');

  // ---------- 相册与看图 ----------
  const photoList = () => [['junxun', '军训最后一天.jpg'], ['couple', '和小p_走之前.jpg'], ['poster', '招新海报.png'], ...(S.night >= 4 ? [['wall', 'IMG_0916.jpg']] : [])];

  function renderPhotos(box) {
    const list = photoList();
    box.innerHTML = `<div class="album"><h4>全部照片<small>${list.length} 张</small></h4><div class="shots">${list.map(([id, name]) => `<figure class="hot" data-act="view" data-id="${id}" data-name="${name}">${ART[id]()}<figcaption>${name}</figcaption></figure>`).join('')}</div></div>`;
    // 缩略图铺满裁切；海报是竖图，保留上面的标题
    box.querySelectorAll('figure').forEach(f => f.querySelector('svg').setAttribute('preserveAspectRatio', f.dataset.id === 'poster' ? 'xMidYMin slice' : 'xMidYMid slice'));
  }

  function viewer(name, html, info, onHot, isReceipt) {
    const el = makeWin('viewer', name, 920, 660);
    let scale = 1, x = 0, y = 0;
    el.querySelector('.body').innerHTML = `<div class="viewer"><div class="tools"><button data-z="out">－ 缩小</button><button data-z="in">＋ 放大</button><button data-z="reset">适应窗口</button>
      ${isReceipt ? '<label>亮度<input type="range" name="b" min="30" max="150" value="100"></label><label>对比度<input type="range" name="c" min="50" max="250" value="100"></label>' : ''}
      ${info ? '<button data-z="info">ⓘ 照片信息</button>' : ''}</div><div class="info" hidden>${info || ''}</div><div class="stage"><div class="img">${html}</div></div></div>`;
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
        if (reveal >= .85) set('sawReceipt');
      };
    }
  }

  // 2022 年合照里，第五把椅子在画面最右侧
  function clickChair(e, img) {
    const svg = img.querySelector('svg'), r = svg.getBoundingClientRect(), vb = svg.viewBox.baseVal;
    const k = Math.min(r.width / vb.width, r.height / vb.height);
    if (S.F.digging && !S.F.sawChair && (e.clientX - r.left - (r.width - vb.width * k) / 2) / k / vb.width > .71) {
      set('sawChair');
      toast('棉花：这把椅子上……挂着耳机。没有人。');
    }
  }

  // ---------- 拼回被删的帖子 ----------
  function pieces() {
    const el = makeWin('pieces', '拼回那个帖子', 560, 380), all = STORY.fragments, order = [all[2], all[0], all[1]];
    el.querySelector('.body').innerHTML = S.F.restored
      ? `<div class="pieces"><p class="mini">07 发表于 2022-09-17 01:33</p><h3>后门那家鸡公煲还开着，报我名字多送一份年糕</h3><p>${all[2].text}</p><p class="note">棉花：和伊伊说的一字不差。她只是多打了两个句号。</p><br><button class="primary" data-act="go" data-url="bbs/album">打开附件所在的相册</button></div>`
      : `<div class="pieces"><p>按读得通的顺序点。</p><div class="bits">${order.map(f => `<button data-act="piece" data-id="${f.id}" ${picked.includes(f.id) ? 'disabled' : ''}><small>${f.from}</small>${f.text}</button>`).join('')}</div><p>${picked.map(id => all.find(f => f.id === id).text).join(' ')}</p><p class="err" id="perr"></p></div>`;
  }

  // ---------- 浏览器 ----------
  const url = () => tabs[cur].stack[tabs[cur].i];
  // 内容没变就不重画，免得打断正在输入的字和滚动位置
  const put = (el, html) => { if (el.shown !== html) { el.innerHTML = html; el.shown = html; return true; } };

  function renderBrowser(box) {
    if (!box.querySelector('.browser')) box.innerHTML = '<div class="browser"><div class="tabs"></div><div class="urlbar"></div><div class="marks"></div><div class="page"></div></div>';
    const at = stamp(), p = WEB.page(url(), S, at), t = tabs[cur];
    put(box.querySelector('.tabs'), tabs.map((x, i) => {
      const u = x.stack[x.i], info = i === cur ? p : WEB.page(u, S, at);
      return `<div class="tab ${i === cur ? 'on' : ''}" data-act="seltab" data-i="${i}"><i class="fav f-${info.site}"></i><span>${info.title}</span>${tabs.length > 1 ? `<button data-act="closetab" data-i="${i}">✕</button>` : ''}</div>`;
    }).join('') + '<button class="plus" data-act="newtab" title="新标签页">＋</button>');
    put(box.querySelector('.urlbar'), `<button data-act="back" ${t.i ? '' : 'disabled'} title="后退">←</button><button data-act="fwd" ${t.i < t.stack.length - 1 ? '' : 'disabled'} title="前进">→</button><button data-act="reload" title="刷新">⟳</button>
      <input id="addr" data-enter="addr" spellcheck="false" value="${url() === 'so' ? '' : WEB.show(url()).replace(/"/g, '&quot;')}" placeholder="搜索，或输入网址">${ava('棉花')}`);
    put(box.querySelector('.marks'), S.sites.map(k => `<button data-act="go" data-url="${k}"><i class="fav f-${k}"></i>${WORLD.hosts[k][1]}</button>`).join(''));
    const page = box.querySelector('.page');
    page.className = 'page site-' + p.site;
    put(page, p.html);
  }

  function go(to) {
    const t = tabs[cur];
    if (to !== url()) {
      t.stack = [...t.stack.slice(0, t.i + 1), to];
      t.i++;
    }
    arrive();
  }

  // 到达一个页面之后：收藏新站点、记录看过的东西
  function arrive() {
    const [path] = url().split('?'), site = path.split('/')[0];
    if (WORLD.hosts[site] && site !== 'so' && !S.sites.includes(site)) S.sites.push(site);
    if (path === 'bbs/pm') S.seenPm = WEB.unreadPm(S, stamp());
    if (!isOpen('browser') || $('#win-browser').hidden) openApp('browser');
    else renderWin('browser');
    $('#win-browser .page').scrollTop = 0;
    save();
    const [flag, need] = STORY.visits[url()] || STORY.visits[path] || [];
    if (flag && S.F[need]) set(flag);
  }

  // ---------- 战队客户端 ----------
  const played = () => [4, 3, 2, 1].filter(i => S.F['match' + i]);
  const lastMatch = () => STORY.matches[played()[0]];
  const nextMatch = () => { const m = STORY.matches[S.night], g = STORY.goals[S.night].find(x => x.id === 'match'); return m && !S.F[m.flag] && S.F[g.after] ? m : null; };
  const resultTable = (m, hide) => `<table class="result"><tr><th>队员</th><th>击杀 / 阵亡</th></tr>${m.rows.map(([n, k], i) => `<tr data-row="${i}">${hide && n === '伊伊' ? '<td>&nbsp;</td><td></td>' : `<td>${ava(n)}${n}</td><td>${k}</td>`}</tr>`).join('')}</table>`;
  const MATES = [['棉花', '0117'], ['阿北', '0092'], ['小鱼干', '0104'], ['老K', '0088']];

  const standee = (n, sub, cls = '') => `<div class="agent ${cls}"><div class="art">${ART.agent(n)}</div><strong>${n}</strong><small>${sub}</small></div>`;
  let fpsLoaded = false;

  function renderClient(box) {
    if (!fpsLoaded) { fpsLoaded = true; ART.preloadFps(); }
    if (M) return renderMatch(box);
    const F = S.F;
    const items = [['lobby', '大厅']];
    if (F.match1) items.push(['result', '结算'], ['friend', '好友'], ['history', '战绩']);
    const head = `<div class="gc-bar"><strong>${ART.icon('client')}CQDX 战队</strong><div class="nav">${items.map(([id, n]) => `<button class="${clientTab === id ? 'on' : ''}" data-act="ctab" data-id="${id}">${n}</button>`).join('')}</div><span>${ava('棉花')}棉花 · 0117</span></div>`;
    let body = '';
    if (clientTab === 'lobby') {
      const can = nextMatch();
      const team = MATES.map(([n, id]) => standee(n, `${id}<em${can || n === '棉花' ? '' : ' class="off"'}>${can ? '已准备' : n === '棉花' ? '在线' : '离线'}</em>`, can || n === '棉花' ? '' : 'away')).join('');
      body = `<div class="lobby"><h3>排位赛<small>当前队伍 4 / 5</small></h3><div class="team">${team}<div class="agent none"><div class="art">＋</div><strong>等待补位</strong><small>&nbsp;</small></div></div>
        <div class="go"><button class="primary" data-act="match" ${can ? '' : 'disabled'}>开始匹配</button><p>${can ? '人数不足时将自动补位' : '现在人还没齐，晚点再来'}</p></div></div>`;
    } else if (clientTab === 'result') {
      const m = lastMatch(), best = [...m.rows].sort((a, b) => parseInt(b[1]) - parseInt(a[1]))[0];
      body = `<div class="duo">${standee(best[0], `<b>本场最佳</b>${best[1]}`)}<div><h3 class="win-title">胜利</h3><p class="final"><b>${m.final[0]}</b> : ${m.final[1]}</p><p class="gc-mode">${m.map} · 对手 ${m.foe}</p><div class="gc-card">${resultTable(m)}</div></div></div>`;
    } else if (clientTab === 'friend') {
      if (S.F.askDate) setTimeout(() => set('sawDate'), 0);
      const off = (S.night === 4 && S.F.potTalk) || (S.night === 5 && !S.F.truth);
      body = `<div class="duo">${standee('伊伊', off ? '<em class="off">离线</em>' : '<em>在线</em>', off ? 'away' : '')}<div>
        <div class="gc-card profile">${ava('伊伊')}<div><strong>伊伊</strong><br>${off ? '<span class="off">○ 离线</span>' : '<span class="online">● 在线</span>'}</div></div>
        <div class="gc-card row"><span>编号</span><strong>—</strong></div><div class="gc-card row"><span>常用位置</span><strong>第五位</strong></div><div class="gc-card row"><span>成为好友</span><strong>${S.night === 1 ? '刚刚' : S.night >= 4 ? '2022-09-17' : '—'}</strong></div>
        ${S.night === 5 ? '<div class="gc-card row"><span>以前的固定队友</span><button data-act="go" data-url="bbs/u/0099">阿柚（2024）</button></div>' : ''}${S.F.askDate ? '<p class="note">棉花：可是我上周六才注册。</p>' : ''}</div></div>`;
    } else {
      body = `<div class="past">${played().map(i => { const m = STORY.matches[i], me = m.rows.find(r => r[0] === '棉花'); return `<div><img src="img/${m.rounds[0].scene}.jpg" alt=""><span><strong>${m.map}</strong><small>${day(i)} · 对手 ${m.foe}</small></span><span><small>击杀 / 阵亡</small>${me[1]}</span><b>胜 ${m.final.join(' : ')}</b></div>`; }).join('')}</div>`;
    }
    box.innerHTML = head + (clientTab === 'lobby' ? body : `<div class="page">${body}</div>`);
  }

  // ---------- 对局 ----------
  const TEAM = [...MATES.map(m => m[0]), '伊伊'];
  const FULL = 30;
  const later = (ms, fn) => { const m = M; setTimeout(() => { if (M === m) fn(); }, ms * STORY.speed); };

  function match() {
    const def = nextMatch();
    if (!def) return;
    M = { def, r: -1, log: [], score: [0, 0], ask: null, state: 'search', cast: '', kills: [], killNo: 0, foes: [], ammo: FULL, pos: {} };
    newRound(def.rounds[0]);
    renderWin('client');
    later(1800, () => {
      M.state = 'found';
      SFX.play('match');
      renderWin('client');
      later(2600, () => { M.state = 'play'; nextRound(); });
    });
    const mine = M;
    const tick = () => { if (M !== mine) return; roam(); setTimeout(tick, 1300); };
    tick();
  }

  const newRound = r => Object.assign(M, { scene: r.scene, near: r.near, hp: 100, left: 5, down: [], fx: '', cast: '' });

  // 小地图上的人各走各的；near 的时候伊伊贴着玩家
  function roam() {
    const [x, y] = STORY.scenes[M.scene].me, off = n => (Math.random() - .5) * n;
    M.pos['棉花'] = [x + off(4), y + off(4)];
    for (const n of ['阿北', '小鱼干', '老K']) M.pos[n] = [Math.min(86, Math.max(14, x + off(56))), Math.min(82, Math.max(18, y + off(50)))];
    M.pos['伊伊'] = M.near ? [M.pos['棉花'][0] + 5, M.pos['棉花'][1] + 3] : [x + 9 + off(10), y + 8 + off(10)];
    drawDots();
  }

  function feed(lines, then) {
    if (!lines.length) return then();
    const [first, ...rest] = lines;
    if (typeof first === 'object' && !Array.isArray(first)) return action(first, () => { renderWin('client'); feed(rest, then); });
    later(M.log.length || M.cast ? (M.cast ? 1900 : 1500) : 900, () => {
      if (Array.isArray(first)) M.log.push(first); else M.cast = first;
      SFX.play('click', .15);
      renderWin('client');
      feed(rest, then);
    });
  }

  // 台词之间的动作，写法见 story.js
  function action(a, done) {
    if (a.foe) return showFoe(a.foe, 0, done);
    if (a.steal) {
      M.foes = a.steal.map(i => ({ i, by: '伊伊' }));
      renderWin('client');
      return later(700, () => { M.foes.forEach(f => { f.dead = true; }); addKill('伊伊', a.steal.length); renderWin('client'); later(600, () => { M.foes = []; done(); }); });
    }
    if ('pass' in a) {
      M.foes = [{ i: a.pass, by: 'pass' }];
      renderWin('client');
      return later(1900, () => { M.foes = []; done(); });
    }
    if (a.kill) addKill(...a.kill);
    if (a.fx === 'reload') { SFX.play('reload', .5); M.ammo = FULL; }
    if (a.scene) { M.scene = a.scene; roam(); }
    for (const k of ['fx', 'hp', 'left', 'down']) if (k in a) M[k] = a[k];
    done();
  }

  function addKill(who, n) {
    for (let i = 0; i < n && M.left > 0; i++) M.kills.push([++M.killNo, who, M.def.foes[--M.left]]);
    SFX.play('shot', who === '棉花' ? .5 : .2);
  }

  function showFoe(list, k, done) {
    if (k === list.length) return done();
    M.foes = [{ i: list[k], next: () => showFoe(list, k + 1, done) }];
    renderWin('client');
  }

  // 点画面就是开枪；点歪了没有惩罚，敌人会一直等着
  function shoot() {
    if (!M || M.ammo <= 0 || M.hp <= 0) return false;
    const box = document.querySelector('.fps .gun');
    box.classList.remove('shot1');
    void box.offsetWidth;
    box.classList.add('shot1');
    if (--M.ammo === 0) later(300, () => { SFX.play('reload', .5); later(1300, () => { M.ammo = FULL; renderWin('client'); }); });
    return true;
  }
  function fire() {
    if (M?.state !== 'play' || !shoot()) return;
    SFX.play('shot', .4);
    renderWin('client');
  }
  function hit() {
    const f = M?.foes[0];
    if (!f?.next || f.dead || !shoot()) return;
    f.dead = true;
    addKill('棉花', 1);
    renderWin('client');
    later(650, () => { M.foes = []; f.next(); });
  }

  function nextRound() {
    const def = M.def, r = def.rounds[++M.r];
    M.score = r ? r.score : def.final;
    if (r) { newRound(r); roam(); renderWin('client'); feed(r.log, () => { M.ask = r.ask; renderWin('client'); }); }
    else feed(def.end, () => { M.state = 'over'; renderWin('client'); });
  }

  function pick(i) {
    const o = M.ask[i];
    M.ask = null;
    S.like += o.like || 0;
    M.log.push(['棉花', `（${o.t}）`]);
    renderWin('client');
    feed(o.log, nextRound);
  }

  const drawDots = () => document.querySelectorAll('.fps .radar i').forEach(d => {
    const p = M.pos[d.dataset.who];
    if (p) Object.assign(d.style, { left: p[0] + '%', top: p[1] + '%' });
  });

  function foeHtml(f) {
    const [x, y, h, type] = STORY.scenes[M.scene].spots[f.i];
    return `<div class="foe t${type} ${f.by === 'pass' ? 'pass' : ''} ${f.dead ? 'dead' : ''}" ${f.next ? 'data-act="hit"' : ''} style="left:${x}%;bottom:${100 - y}%;height:${h}%">${type ? `<img src="img/s_foe${type}.webp" alt="" draggable="false">` : ''}</div>`;
  }

  function renderMatch(box) {
    const { def } = M;
    if (M.state === 'search') { box.innerHTML = '<div class="lobby seek"><div class="spin"></div><h3>匹配中<small>当前 4 / 5</small></h3></div>'; return; }
    if (M.state === 'found') {
      box.innerHTML = `<div class="lobby found" style="--bg:url(img/${def.rounds[0].scene}.jpg)"><h3>${def.map}<small>CQDX 战队 对阵 ${def.foe}</small></h3><div class="team">${TEAM.map(n => standee(n, '', n === '伊伊' ? 'late' : '')).join('')}</div><p>已为你补位：伊伊</p></div>`;
      return;
    }
    let el = box.querySelector('.fps');
    if (!el) {
      box.innerHTML = `<div class="fps" data-act="fire"><div class="world"><div class="bg"></div><div class="foes"></div></div><div class="gun"><i></i><img src="img/s_gun.webp" alt="" draggable="false"></div><div class="hurt"></div>
        <div class="score"></div><div class="radar">${ART.mini(def.map)}${TEAM.map(n => `<i data-who="${n}"></i>`).join('')}<small>${def.map}</small></div><div class="kills"></div>
        <div class="talkbox"></div><div class="mid"></div><div class="stat"></div></div>`;
      el = box.firstChild;
      el.onpointermove = e => {
        const r = el.getBoundingClientRect();
        el.style.setProperty('--mx', (e.clientX - r.left) / r.width * 2 - 1);
        el.style.setProperty('--my', (e.clientY - r.top) / r.height * 2 - 1);
      };
      drawDots();
    }
    // 只改有变化的部分，动画才不会从头播
    const put = (sel, html) => { const p = el.querySelector(sel); if (p.src0 !== html) { p.src0 = html; p.innerHTML = html; } return p; };
    el.dataset.fx = M.fx;
    el.classList.toggle('down', M.hp <= 0);
    el.classList.toggle('dim', !!M.near);
    el.querySelector('.hurt').style.opacity = M.hp < 100 ? .3 + (100 - M.hp) / 160 : 0;
    put('.bg', `<img src="img/${M.scene}.jpg" alt="" draggable="false">`);
    const foes = put('.foes', M.foes.map(f => foeHtml({ ...f, dead: false })).join(''));
    M.foes.forEach((f, i) => foes.children[i].classList.toggle('dead', !!f.dead));
    put('.score', `<span class="us">${TEAM.map(n => `<span class="${M.down.includes(n) || (n === '棉花' && M.hp <= 0) ? 'out' : ''}" data-who="${n}">${ava(n)}</span>`).join('')}</span><b>${M.score[0]}</b><em>${M.r < def.rounds.length ? `第 ${M.score[0] + M.score[1] + 1} 局` : '比赛结束'}</em><b>${M.score[1]}</b><span class="them">${def.foes.map((n, i) => `<i class="${i >= M.left ? 'out' : ''}"></i>`).join('')}</span>`);
    TEAM.forEach(n => el.querySelector(`.radar [data-who="${n}"]`).classList.toggle('out', M.down.includes(n)));
    const k = el.querySelector('.kills');
    M.kills.slice(-5).forEach(([no, a, b]) => { if (no > (k.last || 0)) { k.last = no; k.insertAdjacentHTML('beforeend', `<p><b>${a}</b><i></i>${b}</p>`); } });
    while (k.children.length > 5) k.firstChild.remove();
    const t = put('.talkbox', M.log.map(([n, x]) => `<p>${ava(n)}<span><b>${n}</b>${x}</span></p>`).join(''));
    t.scrollTop = t.scrollHeight;
    put('.mid', (M.cast ? `<p>${M.cast}</p>` : '') + (M.ask ? `<div>${M.ask.map((o, i) => `<button data-act="pick" data-i="${i}">${o.t}</button>`).join('')}</div>` : M.state === 'over' ? '<div><button class="primary" data-act="settle">查看结算</button></div>' : ''));
    put('.stat', `<span class="hp"><i style="width:${M.hp}%"></i></span><b>${M.hp}</b><b class="ammo">${M.ammo}<small>/ 90</small></b>`);
  }

  // ---------- 标题画面与菜单 ----------
  function titleScreen(confirmNew) {
    const old = load();
    $('#title').hidden = false;
    $('#title').innerHTML = `<div class="titlebox"><h1>重庆电讯怪谈</h1>
      <nav>${confirmNew ? '<p>开始新游戏会覆盖现在的存档。</p><button data-act="newsure">确定重新开始</button><button data-act="totitle">取消</button>'
        : `${old ? `<button data-act="resume">继续游戏<small>${old.done ? '第一章已完成' : `${day(old.night)} ${old.clock || STORY.nights[old.night].time}`}</small></button>` : ''}<button data-act="newgame">新游戏</button>`}</nav></div>`;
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
    newsure: () => { S = fresh(); enterDesk(); startDay(1); },
    resume: () => {
      S = Object.assign(fresh(), load());
      enterDesk();
      if (S.done) return endCard();
      if (!S.started) return startDay(S.night); // 旧存档停在“第几晚”的标题页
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
    close: d => { if (d.id === 'client') M = null; document.getElementById('win-' + d.id).remove(); refresh(); },
    task: d => task(d.id),
    minwin: d => { document.getElementById('win-' + d.id).hidden = true; refresh(); },
    maxwin: d => { document.getElementById('win-' + d.id).classList.toggle('max'); refresh(); },
    finish: () => { S.done = true; save(); closeAll(); endCard(); },
    contact: d => { activeChat = d.id; renderWin('chat'); renderDesk(); },
    choose: d => choose(+d.i),
    hint,
    moments: openMoments,
    memo: d => { openMemo = +d.i; renderWin('memo'); },
    trashitem: d => { openTrash = +d.i; renderWin('trash'); },
    view: d => viewer(d.name, ART[d.id](), d.id === 'wall' ? '拍摄时间：2025-09-16 07:52<br>设备：棉花的手机' : ''),
    // 看过一次空椅子之后再打开 2022 年合照，画面会变
    crew: d => viewer(`${d.y} 合照.jpg`, ART.crew(+d.y, +d.y === 2022 && S.F.sawChair), '', +d.y === 2022 ? clickChair : null),
    receipt: () => viewer('0917_小票_07.jpg', ART.receipt(0), '最后修改：<strong>昨天 02:47</strong>', null, true),
    compare: () => {
      const el = makeWin('compare', '截图对比', 660, 400), m = STORY.matches[4];
      el.querySelector('.body').innerHTML = `<div class="page"><p>点出不一样的那一行</p><br><div class="two"><div><h4>我的</h4>${resultTable(m)}</div><div><h4>小p收到的</h4>${resultTable(m, true)}</div></div></div>`;
      el.querySelector('.two').onclick = e => {
        const tr = e.target.closest('tr');
        if (!tr) return;
        if (tr.dataset.row !== '1') return toast('这一行两边一样');
        el.remove();
        openChat('p');
        set('sawEmpty');
      };
    },

    // 浏览器
    go: d => go(d.url),
    addr: () => go(WEB.parse($('#addr').value)),
    back: () => { tabs[cur].i--; arrive(); },
    fwd: () => { tabs[cur].i++; arrive(); },
    reload: () => arrive(),
    seltab: d => { cur = +d.i; renderWin('browser'); },
    newtab: () => { tabs.push({ stack: ['so'], i: 0 }); cur = tabs.length - 1; renderWin('browser'); },
    closetab: d => { tabs.splice(+d.i, 1); if (cur > +d.i || cur === tabs.length) cur--; renderWin('browser'); },
    search: (d, el) => {
      const input = el.closest('.sbox').querySelector('input');
      if (input.value.trim()) go(`${input.dataset.target}?q=${encodeURIComponent(input.value.trim())}`);
    },
    place: d => go('map/' + d.id),
    shop: () => go('life/shop/laozao'),
    register: () => {
      if ($('#code').value.trim().toUpperCase() !== STORY.inviteCode) return fail('邀请码不对');
      set('registered');
      go('bbs/task');
    },
    admin: () => fail($('#apwd').value.trim() ? '密码错误' : '请填写密码'),
    hello: d => { S.hello = { i: +d.i, at: stamp() }; set('hello'); toast('帖子发出去了', () => go('bbs/post/hello')); },
    reply: d => { S.posted[d.id] = { i: +d.i, at: stamp() }; save(); renderWin('browser'); },
    checkin: d => {
      if (!WEB.CHECKINS.includes(d.id)) return toast('和三张照片都对不上');
      set('ck_' + d.id);
      const left = WEB.CHECKINS.filter(c => !S.F['ck_' + c]).length;
      toast(left ? `打卡成功，还差 ${left} 处` : '三处打卡完成（点这里回新人任务）', left ? null : () => go('bbs/task'));
    },
    download: () => { set('client'); toast('战队客户端安装完成', () => openApp('client')); },
    signup: () => {
      const v = [...document.querySelectorAll('#win-browser .signup input')].map(i => i.value.trim()), four = STORY.signup;
      if (four.some(x => !v.slice(0, 4).includes(x))) return fail('前四位和社长登记的名单对不上，请核对编号');
      if (v[4] && !Object.values(WORLD.users).some(u => u.no === v[4])) return fail(`第五位：查无此人（${v[4].replace(/[<&]/g, '')}）。没有队员可以留空，系统将自动补位`);
      if (v[4]) return fail('第五位：该社员没有确认参赛，或已在其他位置');
      set('signed');
    },
    grab: d => {
      if (!S.got.includes(d.id)) S.got.push(d.id);
      save();
      renderWin('browser');
      if (S.got.length < STORY.fragments.length) return toast(`记下了一句，还差 ${STORY.fragments.length - S.got.length} 句`);
      picked = [];
      pieces();
      toast('三句都齐了，可以拼起来了', pieces);
    },
    pieces,
    piece: d => {
      picked.push(d.id);
      if (picked.length < STORY.fragments.length) return pieces();
      const ok = picked.join() === STORY.fragments.map(f => f.id).join();
      picked = [];
      if (ok) set('restored');
      pieces();
      if (!ok) { SFX.play('error', .5); $('#perr').textContent = '读起来不通顺，重新排一下'; }
    },
    pickayou: d => {
      if (d.id === '2745') set('ayou');
      else fail('这篇前后，她说话好像没什么变化……');
    },
    unlock: () => {
      if ($('#pwd').value.trim() === STORY.albumPassword) set('album');
      else fail('密码错误');
    },
    claim: d => {
      if ($('#sid').value.trim() !== STORY.studentNo.slice(-4) || d.id !== WORLD.lostTarget) return fail('学号与卡片信息不符，请核对拾获时间和地点');
      set('cardFound');
    },

    // 客户端
    ctab: d => { clientTab = d.id; renderWin('client'); },
    match,
    pick: d => pick(+d.i),
    fire,
    hit,
    settle: () => { const f = M.def.flag; M = null; clientTab = 'result'; set(f); renderWin('client'); },
  };

  document.addEventListener('click', e => {
    const el = e.target.closest('[data-act]');
    if (!el || el.disabled) return;
    if (el.tagName === 'BUTTON' && el.dataset.act !== 'choose') SFX.play('click', .25);
    actions[el.dataset.act](el.dataset, el);
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && $('#title').hidden) return $('#menu').hidden ? menu(false) : actions.closemenu();
    if (e.key !== 'Enter' || !e.target.dataset?.enter) return;
    const el = e.target;
    actions[el.dataset.enter](el.closest('.claim')?.querySelector('button').dataset || el.dataset, el);
  });

  $('#wall').innerHTML = ART.wallpaper();
  ART.preload();
  muteLabel();
  titleScreen();
})();
