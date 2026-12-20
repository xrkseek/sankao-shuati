(function(){
  const Q = window.QUIZ, $ = id => document.getElementById(id);
  const LS = 's3wrong_v1';
  const ALL = {};
  Q.order.forEach(k => Q.subjects[k].items.forEach(x => { ALL[x.id] = x; }));
  const subOf = id => id.split('-')[0];

  let wrong = new Set();
  try { const raw = JSON.parse(localStorage.getItem(LS) || '[]'); if (Array.isArray(raw)) raw.forEach(id => { if (ALL[id]) wrong.add(id); }); } catch(e){}
  const saveWrong = () => { try { localStorage.setItem(LS, JSON.stringify([...wrong])); } catch(e){} };

  const S = {sub:'phys', filter:'all', order:'seq', idx:0, pool:[], answered:0, correct:0, streak:0, lock:false, sel:[], wsub:'all', one:null};

  const KORD = ['单选','多选','判断','填空','定义','名词解释','简答','论述','问答'];
  const KOF = it => it.k || ({s:'单选', m:'多选', tf:'判断', card:'背题卡'}[it.t] || '其他');
  const esc = s => String(s == null ? '' : s).replace(/[&<>]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]));
  const mdH = s => esc(s).replace(/`([^`\n]+)`/g, '<code>$1</code>').replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/^#{1,6}\s*(.+)$/gm, '<b>$1</b>').replace(/\n/g, '<br>');

  function shuffle(a){ for (let i = a.length-1; i > 0; i--) { const j = Math.floor(Math.random()*(i+1)); const t = a[i]; a[i] = a[j]; a[j] = t; } return a; }

  function initTabs(){
    const t = $('subtabs');
    Q.order.forEach(k => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'tab'; b.textContent = Q.subjects[k].name; b.dataset.k = k;
      b.onclick = () => switchSub(k);
      t.appendChild(b);
    });
    const w = document.createElement('button');
    w.type = 'button'; w.className = 'tab'; w.id = 'tabWrong'; w.onclick = showWrong;
    t.appendChild(w);
    updateTabs();
  }
  function updateTabs(){
    document.querySelectorAll('#subtabs .tab').forEach(b => {
      if (b.id === 'tabWrong') { b.classList.toggle('on', S.sub === '__wrong'); b.textContent = '错题本 ' + wrong.size; }
      else b.classList.toggle('on', b.dataset.k === S.sub);
    });
  }

  function switchSub(k){
    S.sub = k; S.idx = 0; S.filter = 'all'; S.one = null;
    $('wrongarea').style.display = 'none'; $('quizarea').style.display = '';
    buildFilters(); build(); updateTabs();
  }

  function baseItems(){
    if (S.sub === '__wrong') {
      if (S.one) return S.one.map(id => ALL[id]).filter(Boolean);
      return Q.order.flatMap(k => Q.subjects[k].items).filter(x => wrong.has(x.id));
    }
    return Q.subjects[S.sub].items;
  }

  function buildFilters(){
    const box = $('filters'); box.textContent = '';
    const base = baseItems();
    const counts = {};
    base.forEach(x => { const k = KOF(x); counts[k] = (counts[k] || 0) + 1; });
    const add = (key, label) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'btn sm' + (S.filter === key ? ' on' : '');
      b.textContent = label;
      b.onclick = () => { S.filter = key; S.idx = 0; buildFilters(); build(); };
      box.appendChild(b);
    };
    add('all', '全部 ' + base.length);
    Object.keys(counts).sort((a,b) => KORD.indexOf(a) - KORD.indexOf(b)).forEach(k => add(k, k + ' ' + counts[k]));
  }

  function build(){
    let arr = baseItems();
    if (S.filter !== 'all') arr = arr.filter(x => KOF(x) === S.filter);
    if (S.order === 'shuf') arr = shuffle(arr.slice());
    S.pool = arr;
    if (S.idx >= arr.length) S.idx = 0;
    render();
  }

  function updateScore(){
    const pct = S.answered ? Math.round(S.correct / S.answered * 100) : 0;
    $('score').textContent = '已答 ' + S.answered + ' · 正确 ' + S.correct + ' · ' + pct + '%';
  }

  function render(){
    const n = S.pool.length;
    $('pbar').style.width = n ? ((S.idx+1)/n*100) + '%' : '0%';
    updateScore();
    $('ordSeq').classList.toggle('on', S.order === 'seq');
    $('ordShuf').classList.toggle('on', S.order === 'shuf');
    $('streak').textContent = S.streak ? ('连对 ' + S.streak) : '';
    $('prev').disabled = S.idx <= 0;
    $('next').disabled = S.idx >= n - 1;
    if (!n) {
      $('qcard').style.display = 'none'; $('empty').style.display = '';
      $('emptytxt').textContent = S.sub === '__wrong' ? '错题本是空的（做错的题会进这里）' : '这个分类里没有题。';
      $('qpos').textContent = ''; $('qtags').textContent = '';
      return;
    }
    $('qcard').style.display = ''; $('empty').style.display = 'none';
    const it = S.pool[S.idx];
    $('qpos').textContent = '第 ' + (S.idx+1) + ' / ' + n + ' 题';
    $('qtags').textContent = KOF(it) + (S.sub === '__wrong' ? ' · ' + Q.subjects[subOf(it.id)].name : '');
    $('qtext').textContent = it.q;
    const fb = $('fb'); fb.className = 'fb'; fb.textContent = '';
    const opts = $('opts'); opts.textContent = '';
    $('cardrow').style.display = it.t === 'card' ? 'flex' : 'none';
    $('mrow').style.display = it.t === 'm' ? 'flex' : 'none';
    $('submitm').disabled = true;
    S.lock = false; S.sel = [];
    if (it.t !== 'card') {
      const arr = it.t === 'tf' ? ['对','错'] : (it.o || []);
      arr.forEach((o, i) => {
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'opt';
        b.innerHTML = (it.t === 'tf' ? '' : '<span class="k">' + 'ABCDEFGH'[i] + '</span>') + esc(o);
        b.onclick = () => pick(i, b);
        opts.appendChild(b);
      });
    }
  }

  function paint(right, chosenWrong){
    [...$('opts').children].forEach((c, j) => {
      c.disabled = true;
      if (j === right) c.classList.add('right');
      if (j === chosenWrong) c.classList.add('wrong');
    });
  }

  function finish(ok, it, right){
    let note = '';
    if (ok) { if (wrong.has(it.id)) { wrong.delete(it.id); saveWrong(); note = ' · 已移出错题本'; } }
    else { wrong.add(it.id); saveWrong(); }
    S.answered++; if (ok) S.correct++;
    S.streak = ok ? S.streak + 1 : 0;
    const fb = $('fb'); fb.className = 'fb show ' + (ok ? 'ok' : 'no');
    let h = ok ? '✓ 答对了' : '✗ 答错了';
    if (it.t === 'tf') h += ' · 答案：' + (it.a ? '对' : '错');
    else if (it.t === 'm') h += ' · 正确答案：' + esc(it.a);
    else if (right != null) h += ' · 正确答案：' + 'ABCDEFGH'[right] + '. ' + esc(it.o[right]);
    fb.innerHTML = '<div class="big">' + h + note + '</div>';
    updateScore();
    $('streak').textContent = S.streak ? ('连对 ' + S.streak) : '';
    updateTabs();
  }

  function pick(i, b){
    const it = S.pool[S.idx];
    if (S.lock) return;
    if (it.t === 'm') {
      const k = S.sel.indexOf(i);
      if (k >= 0) { S.sel.splice(k,1); b.classList.remove('sel'); }
      else { S.sel.push(i); b.classList.add('sel'); }
      $('submitm').disabled = !S.sel.length;
      return;
    }
    S.lock = true;
    const right = it.t === 'tf' ? (it.a ? 0 : 1) : it.a;
    const ok = i === right;
    paint(right, ok ? -1 : i);
    finish(ok, it, right);
  }

  $('submitm').onclick = function(){
    const it = S.pool[S.idx];
    if (S.lock) return;
    S.lock = true;
    const guess = S.sel.slice().sort().map(i => 'ABCDEFGH'[i]).join('');
    const ok = guess === it.a;
    const rs = new Set(it.a.split('').map(c => 'ABCDEFGH'.indexOf(c)));
    [...$('opts').children].forEach((c, j) => {
      c.disabled = true;
      if (rs.has(j)) c.classList.add('right');
      else if (S.sel.includes(j)) c.classList.add('wrong');
    });
    finish(ok, it, null);
  };

  $('showans').onclick = function(){
    const it = S.pool[S.idx];
    if (S.lock) return;
    S.lock = true;
    const fb = $('fb'); fb.className = 'fb show';
    fb.innerHTML = '<div class="big">' + mdH(it.a) + '</div>';
  };

  $('prev').onclick = () => { if (S.idx > 0) { S.idx--; render(); window.scrollTo(0,0); } };
  $('next').onclick = () => { if (S.idx < S.pool.length-1) { S.idx++; render(); window.scrollTo(0,0); } };
  $('ordSeq').onclick = () => { S.order = 'seq'; S.idx = 0; build(); };
  $('ordShuf').onclick = () => { S.order = 'shuf'; S.idx = 0; build(); };
  $('resetBtn').onclick = () => { if (confirm('清空错题本和答题统计？')) { wrong.clear(); saveWrong(); S.answered = 0; S.correct = 0; S.streak = 0; S.idx = 0; buildFilters(); build(); updateTabs(); } };

  function ansText(it){
    if (it.t === 'tf') return it.a ? '对' : '错';
    if (it.t === 'm') return it.a.split('').map(c => c + '. ' + (it.o['ABCDEFGH'.indexOf(c)] || '')).join('； ');
    if (it.t === 's') return 'ABCDEFGH'[it.a] + '. ' + (it.o[it.a] || '');
    return it.a || '';
  }

  function showWrong(){
    S.sub = '__wrong'; S.one = null; S.filter = 'all'; S.idx = 0;
    $('quizarea').style.display = 'none'; $('wrongarea').style.display = '';
    renderWrong(); updateTabs();
  }

  function renderWrong(){
    const ids = [...wrong].filter(id => ALL[id]);
    const by = {phys:0, crop:0, ent:0}; ids.forEach(id => by[subOf(id)]++);
    $('wsum').textContent = '共 ' + ids.length + ' 题 · 植物生理学 ' + by.phys + ' · 作物栽培学 ' + by.crop + ' · 农业昆虫学 ' + by.ent;
    const fl = $('wfl'); fl.textContent = '';
    [['all', '全部 ' + ids.length]].concat(Q.order.map(k => [k, Q.subjects[k].name + ' ' + by[k]])).forEach(([k, lab]) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'btn sm' + (S.wsub === k ? ' on' : '');
      b.textContent = lab; b.onclick = () => { S.wsub = k; renderWrong(); };
      fl.appendChild(b);
    });
    const list = $('wlist'); list.textContent = '';
    const sel = ids.filter(id => S.wsub === 'all' || subOf(id) === S.wsub);
    if (!sel.length) {
      const e = document.createElement('div'); e.className = 'qcard'; e.style.marginTop = '10px';
      e.textContent = '这个筛选下没有错题。'; list.appendChild(e); return;
    }
    sel.forEach(id => {
      const it = ALL[id];
      const d = document.createElement('div'); d.className = 'qcard wrow';
      const m = document.createElement('div'); m.className = 'wmeta';
      const mk = (txt, cls) => { const s = document.createElement('span'); s.className = 'wtag' + (cls ? ' ' + cls : ''); s.textContent = txt; return s; };
      m.appendChild(mk(Q.subjects[subOf(id)].name, 'wsub'));
      m.appendChild(mk(KOF(it)));
      d.appendChild(m);
      const q = document.createElement('div'); q.className = 'wq'; q.textContent = it.q; d.appendChild(q);
      const row = document.createElement('div'); row.className = 'wbtns';
      const fb = document.createElement('div'); fb.className = 'fb';
      const mkBtn = (txt, fn, cls) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'btn sm' + (cls ? ' ' + cls : ''); b.textContent = txt; b.onclick = fn; return b; };
      row.appendChild(mkBtn('看答案', () => { fb.className = fb.className.includes('show') ? 'fb' : 'fb show'; fb.innerHTML = fb.className.includes('show') ? mdH(ansText(it)) : ''; }));
      row.appendChild(mkBtn('做这题', () => startWrong([id])));
      row.appendChild(mkBtn('移出', () => { wrong.delete(id); saveWrong(); renderWrong(); updateTabs(); }));
      d.appendChild(row); d.appendChild(fb);
      list.appendChild(d);
    });
  }

  function startWrong(ids){
    S.sub = '__wrong'; S.one = ids || null; S.filter = 'all'; S.idx = 0;
    $('wrongarea').style.display = 'none'; $('quizarea').style.display = '';
    buildFilters(); build(); updateTabs();
    window.scrollTo(0,0);
  }

  $('wgo').onclick = () => {
    const ids = [...wrong].filter(id => ALL[id] && (S.wsub === 'all' || subOf(id) === S.wsub));
    if (!ids.length) { alert('这个筛选下没有错题'); return; }
    startWrong(ids);
  };
  $('wclear').onclick = () => { if (confirm('清空错题本？')) { wrong.clear(); saveWrong(); renderWrong(); updateTabs(); } };

  document.addEventListener('keydown', e => {
    const t = e.target;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
    if ($('quizarea').style.display === 'none') return;
    if (e.key === 'ArrowLeft') { if (!$('prev').disabled) $('prev').click(); }
    if (e.key === 'ArrowRight') { if (!$('next').disabled) $('next').click(); }
  });

  initTabs(); buildFilters(); build();
})();
