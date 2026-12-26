// 音效和环境音。文件在 audio/，来源见 audio/CREDITS.md
const SFX = (() => {
  const KEY = 'cqdx-guaitan-muted';
  let muted = localStorage.getItem(KEY) === '1';
  const clips = {};
  for (const n of ['message', 'send', 'click', 'notify', 'match', 'success', 'error', 'glitch', 'sting', 'typing']) clips[n] = new Audio(`audio/${n}.ogg`);
  for (const n of ['shot', 'reload']) clips[n] = new Audio(`audio/${n}.wav`);
  const loop = (file, volume) => Object.assign(new Audio(`audio/${file}`), { loop: true, volume });
  const loops = { night: loop('night.mp3', .22), dread: loop('dread.ogg', .18) };
  let wanted = [];

  // 浏览器在玩家点击之前会拒绝播放，忽略即可
  const start = a => a.play().catch(() => {});
  const apply = () => Object.entries(loops).forEach(([k, a]) => (!muted && wanted.includes(k)) ? start(a) : a.pause());

  return {
    play(name, volume = .6) {
      if (muted) return;
      const a = clips[name].cloneNode();
      a.volume = volume;
      start(a);
    },
    ambient(list) { wanted = list; apply(); },
    muted: () => muted,
    toggle() { muted = !muted; localStorage.setItem(KEY, muted ? '1' : '0'); apply(); },
  };
})();
