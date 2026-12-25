// Plays the screens exported from the Flutter app (zz_export_test.dart).
// Each state is a snapshot of the real layout; this adds the gestures,
// typing, streaming and scrolling between them.
(() => {
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fit = new ResizeObserver(es => es.forEach(e =>
    e.target.style.setProperty('--k', e.contentRect.width / 393)));
  const players = new Map();

  // Text above the fog's blur, i.e. the conversation itself.
  const talk = layer => {
    const all = [...layer.querySelectorAll('*')];
    const fog = all.map(e => e.style.backdropFilter || e.style.webkitBackdropFilter ? 1 : 0).lastIndexOf(1);
    // The tab bar blurs too but sits under the fog, so start at the first full-screen blur.
    const full = all.findIndex(e => e.style.backdropFilter && parseFloat(e.style.height) > 800);
    return all.slice((full < 0 ? fog : full) + 1);
  };
  const lines = els => els.filter(e => e.tagName === 'B' && /font-size:\s*(20|24)px/.test(e.getAttribute('style'))
    && e.textContent.trim() && e.textContent !== '...');
  const rise = {duration: 650, easing: 'cubic-bezier(.3,0,.2,1)', fill: 'backwards'};

  // Moves the words to where the app puts them next, so nothing blinks away:
  // what was typed rises, the reply rises into the question's place.
  function morph(layer, old) {
    const before = lines(talk(old)), after = lines(talk(layer));
    const typed = old.querySelector('p.typing');
    const used = new Set();
    let fromField = null;
    for (const b of after) {
      const same = before.find(o => !used.has(o) && o.textContent === b.textContent);
      if (same) used.add(same);
      let from = same ? parseFloat(same.style.top) : null;
      if (from === null && typed && typed.textContent.startsWith(b.textContent.slice(0, 4))) {
        fromField ??= parseFloat(typed.style.top) - parseFloat(b.style.top);
      }
      const dy = from !== null ? from - parseFloat(b.style.top) : fromField;
      if (dy) b.animate([{transform: `translateY(${dy}px)`}, {transform: 'none'}], rise);
    }
    for (const o of before.filter(o => !used.has(o))) {
      const ghost = o.cloneNode(true);
      layer.appendChild(ghost);
      ghost.animate([{opacity: 1, transform: 'none'}, {opacity: 0, transform: 'translateY(-70px)'}],
        {...rise, fill: 'forwards'}).onfinish = () => ghost.remove();
    }
  }

  // The waiting dot shows up only once the words have stopped, then breathes.
  function breathe(layer) {
    const dots = talk(layer).filter(e => e.tagName === 'I' && e.style.borderRadius === '50%');
    for (const dot of dots) {
      dot.animate([{opacity: 0}, {opacity: 0}], {duration: rise.duration, fill: 'forwards'}).onfinish = () =>
        dot.animate([{opacity: 0, transform: 'scale(.8)'}, {opacity: 1, transform: 'scale(1.15)'}],
          {duration: 600, direction: 'alternate', iterations: Infinity, easing: 'ease-in-out'});
    }
    return dots.length > 0;
  }

  async function play(box, states, alive) {
    const app = box.querySelector('.app'), finger = box.querySelector('.finger');
    const sleep = ms => new Promise((ok, no) => setTimeout(() => alive() ? ok() : no('stopped'), ms));
    const show = (html, fade = 350) => {
      const layer = document.createElement('div');
      layer.className = 'layer';
      layer.innerHTML = html;
      // overflow alone doesn't round off a backdrop blur; clip-path does.
      // A square one would only stop the blur from reaching what is behind.
      layer.querySelectorAll('s[style*="border-radius"]').forEach(e => {
        if (!parseFloat(e.style.borderRadius)) return;
        // clip-path on a parent would cut a blur off from the page behind it,
        // so round the blurring element itself.
        const blurs = e.querySelectorAll('i[style*="backdrop-filter"]');
        if (blurs.length) blurs.forEach(b => b.style.borderRadius = e.style.borderRadius);
        else e.style.clipPath = `inset(0 round ${e.style.borderRadius})`;
      });
      layer.style.transition = `opacity ${fade}ms ease-in-out`;
      const old = [...app.querySelectorAll('.layer')];
      app.insertBefore(layer, finger);
      layer.getBoundingClientRect();
      layer.style.opacity = 1;
      if (!fade && old.length) morph(layer, old[old.length - 1]);
      setTimeout(() => old.forEach(o => o.remove()), fade);
      return layer;
    };
    const point = (x, y, on, down = false, ms = 0) => {
      finger.style.transition = `opacity .3s, transform .25s, left ${ms}ms ease-in-out, top ${ms}ms ease-in-out`;
      finger.style.left = x + 'px';
      finger.style.top = y + 'px';
      finger.style.opacity = on ? (down ? .55 : .4) : 0;
      finger.style.transform = `scale(${down ? .86 : 1})`;
    };
    const zh = document.documentElement.lang === 'zh';

    // Splits the newest question into characters so it can arrive piece by piece.
    const stream = async layer => {
      const reply = lines(talk(layer)).filter(b => /font-size:\s*24px/.test(b.getAttribute('style')));
      const text = reply.map(l => l.textContent);
      reply.forEach(l => l.textContent = '');
      await sleep(250);
      for (let i = 0; i < reply.length; i++) {
        for (const c of text[i]) {
          reply[i].textContent += c;
          await sleep(zh ? 45 : 22);
        }
      }
    };

    // Within the conversation the screen is never swapped out: words move.
    const chatFrom = states.findIndex(s => s.type);
    const tap = async (x, y) => {
      point(x, y, true);
      await sleep(450);
      point(x, y, true, true);
      await sleep(280);
      point(x, y, false);
    };
    let swiped = false;
    for (;;) {
      for (const [i, s] of states.entries()) {
        const inChat = chatFrom >= 0 && i > chatFrom;
        // Between the parts of a tour the screens dissolve more slowly.
        const layer = show(s.h, inChat ? 0 : swiped ? 450 : players.get(box)?.tour ? 800 : 350);
        swiped = false;
        if (inChat && breathe(layer)) await sleep(rise.duration);
        if (s.stream) await stream(layer);
        await sleep(s.hold);
        if (s.quick) point(196, 430, false);
        if (s.tap) await tap(...s.tap);
        if (s.swipe) {
          const [x1, y1, x2, y2] = s.swipe;
          point(x1, y1, false);
          finger.getBoundingClientRect();
          point(x1, y1, true, true);
          await sleep(250);
          point(x2, y2, true, true, 900);
          await sleep(500);
          swiped = true;
        }
        if (s.type) {
          const field = layer.querySelector('[data-field]');
          layer.querySelectorAll('b').forEach(b => { if (b.textContent === '...') b.remove(); });
          field.classList.add('typing');
          for (const c of s.type) {
            field.textContent += c;
            await sleep(zh ? 75 : 38);
          }
          await sleep(800);
        }
        if (s.scroll) {
          const group = layer.querySelector('[data-scroll]');
          if (group) {
            const d = +group.dataset.scroll;
            const legs = s.once ? [[600, 330, -d, 2000]] : [[600, 330, -d, 2600], [330, 600, 0, 1900]];
            for (const [from, to, y, ms] of legs) {
              point(290, from, false);
              finger.getBoundingClientRect();
              point(290, from, true, true);
              await sleep(200);
              point(290, to, true, true, ms * .7);
              group.style.transition = `transform ${ms}ms cubic-bezier(.4,0,.2,1)`;
              group.style.transform = `translateY(${y}px)`;
              await sleep(ms * .7);
              point(290, to, false);
              await sleep(ms * .3 + (s.once ? 0 : 1500));
            }
          }
        }
        if (s.rest) await sleep(s.rest);
        // A tour moves on the way a person would: by tapping the app's own tab.
        if (s.go) {
          const name = s.go.toLowerCase();
          const b = [...layer.querySelectorAll('b')].find(e =>
            e.textContent.trim().toLowerCase() === name && parseFloat(e.style.top) < 220);
          if (b) await tap(parseFloat(b.style.left) + b.offsetWidth / 2, parseFloat(b.style.top) + b.offsetHeight / 2);
        }
        // The part is over: on to the next one.
        if (s.last) {
          players.get(box).done();
          return;
        }
      }
    }
  }

  const stop = box => {
    const p = players.get(box);
    if (!p) return;
    p.run++;
    p.mark?.(false);
  };
  const start = box => {
    const p = players.get(box);
    if (!p || !p.states) return;
    const run = ++p.run;
    // A tour crossfades from one part to the next; a single demo starts clean.
    if (!p.tour || still) box.querySelectorAll('.layer').forEach(l => l.remove());
    box.querySelector('.finger').style.opacity = 0;
    if (still) {
      const list = p.tour ? p.states[p.index] : p.states;
      box.querySelector('.app').insertAdjacentHTML('afterbegin', `<div class="layer" style="opacity:1">${list[0].h}</div>`);
      return;
    }
    play(box, p.tour ? p.states[p.index] : p.states, () => p.run === run).catch(e => { if (e !== 'stopped') console.error(e); });
    if (!p.tour) return;
    p.mark(true);
  };
  const io = new IntersectionObserver(es => es.forEach(e => {
    const p = players.get(e.target);
    if (!p) return;
    p.seen = e.isIntersecting;
    e.isIntersecting ? start(e.target) : stop(e.target);
  }), {threshold: .4});

  const load = name => fetch(`screens/${name}.json?v=9`).then(r => r.json());
  const mount = (figure, extra) => {
    figure.innerHTML = `<span>9:41</span><div class="screen" role="img" aria-label="Shikan ${figure.dataset.shot}"><div class="app"><img class="finger" src="img/logo.png" alt=""></div></div>`;
    const box = figure.querySelector('.screen'), p = {run: 0, seen: false};
    Object.assign(p, extra);
    players.set(box, p);
    fit.observe(box);
    io.observe(box);
    return [box, p];
  };
  const ready = (box, p, states) => {
    p.states = states;
    if (p.seen) start(box);
  };

  window.showScreen = (figure, name) => {
    const [box, p] = mount(figure);
    load(name).then(states => ready(box, p, states));
  };

  // One phone that walks through 回望, 此刻 and 线索, a few seconds each.
  const PARTS = ['past', 'present', 'threads'];
  // How long each part takes to play, for the line under its name.
  const LASTS = [4500, 4800, 6300];
  window.showTour = (figure, section, variant) => {
    const old = figure.querySelector('.screen');
    if (old) stop(old);
    const buttons = [...section.querySelectorAll('.tabs button')];
    const panels = [...section.querySelectorAll('.panel')];
    const [box, p] = mount(figure, {tour: true});
    p.select = i => {
      p.index = figure.dataset.tab = i;
      buttons.forEach((b, n) => b.setAttribute('aria-selected', n === i));
      panels.forEach((e, n) => e.classList.toggle('on', n === i));
      p.mark(false);
    };
    // The fill on the chosen button shows how long this part has left.
    p.mark = running => buttons.forEach((b, n) => {
      b.classList.remove('run');
      if (running && n === p.index) {
        b.style.setProperty('--lasts', LASTS[n] + 'ms');
        b.getBoundingClientRect();
        b.classList.add('run');
      }
    });
    p.done = () => {
      p.select((p.index + 1) % PARTS.length);
      start(box);
    };
    p.select(+figure.dataset.tab || 0);
    buttons.forEach((b, i) => b.onclick = () => {
      p.select(i);
      if (p.seen) start(box);
    });
    // Each part plays once: it ends on a tap toward the next one.
    const app = buttons.map(b => b.querySelector(`[data-l="${document.documentElement.lang}"]`).textContent);
    Promise.all(PARTS.map(k => load(`${k}_${variant}`))).then(([past, present, threads]) => ready(box, p, [
      [{h: past[0].h, hold: 600, scroll: true, once: true, rest: 1000, go: app[1], last: true}],
      [{h: present[1].h, hold: 4000, go: app[2], last: true}],
      [{h: threads[0].h, hold: 800, tap: threads[0].tap}, {...threads[1], hold: 2800},
        {h: threads[0].h, hold: 500, go: app[0], last: true}],
    ]));
  };
})();
