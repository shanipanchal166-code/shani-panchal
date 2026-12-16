/* SD CLOSE: विद्यार्थी का "सीखें" हिस्सा (CMS से)
   Class/Exam → Subject → Chapter → Content। Free खुला, Paid पर ताला। ताले सर्वर (Supabase RLS) पर हैं, यहाँ सिर्फ़ दिखाना है। */
(function () {
  'use strict';
  var X = null, view = null, cur = null, seq = 0;
  try {
    var P = new URLSearchParams(location.search).get('learn');
    if (P && /^[0-9a-f-]{36}$/i.test(P)) cur = P;
  } catch (e) { }
  var ICON = { pdf: '📄', note: '📝', video: '🎬', audio: '🎧', image: '🖼', question: '❓', mcq: '✅', link: '🔗' };

  function el(t, c, x) { var e = document.createElement(t); if (c) e.className = c; if (x !== undefined) e.textContent = x; return e; }
  function btn(text, fn, cls) { var b = el('button', cls || 'btn', text); b.type = 'button'; b.addEventListener('click', fn); return b; }
  function enc(p) { return p.split('/').map(encodeURIComponent).join('/'); }
  function hdrs(json) { var h = X.hdr(); if (json) h['Content-Type'] = 'application/json'; return h; }
  function rpc(n, a) {
    return fetch(X.U + '/rest/v1/rpc/' + n, { method: 'POST', headers: hdrs(true), body: JSON.stringify(a || {}) }).then(function (r) {
      if (!r.ok) { var e = new Error('HTTP ' + r.status); e.status = r.status; throw e; }
      return r.json();
    });
  }
  function getRows(p) {
    return fetch(X.U + '/rest/v1/' + p, { headers: hdrs() }).then(function (r) {
      if (!r.ok) { var e = new Error('HTTP ' + r.status); e.status = r.status; throw e; }
      return r.json();
    });
  }
  function signed(path) {
    return fetch(X.U + '/storage/v1/object/sign/learn-private/' + enc(path), { method: 'POST', headers: hdrs(true), body: JSON.stringify({ expiresIn: 600 }) })
      .then(function (r) { if (!r.ok) throw new Error('फ़ाइल नहीं खुल पाई'); return r.json(); })
      .then(function (d) { var u = d.signedURL || d.signedUrl; if (!u) throw new Error('फ़ाइल नहीं खुल पाई'); return /^https?:/.test(u) ? u : X.U + '/storage/v1' + u; });
  }

  function mount(v, x) { X = x; view = v; draw(); }

  function draw() {
    var me = ++seq, wrap = el('div');
    view.appendChild(wrap);
    wrap.appendChild(el('h2', '', '📚 सीखें'));
    var calls = [rpc('cms_children', { p_parent: cur }), cur ? rpc('cms_items', { p_node: cur }) : Promise.resolve([]), cur ? rpc('cms_path', { p_node: cur }) : Promise.resolve([])];
    Promise.all(calls).then(function (r) {
      if (me !== seq || !wrap.isConnected) return;
      build(wrap, r[0], r[1], r[2]);
    }).catch(function (e) {
      if (me !== seq || !wrap.isConnected) return;
      var m = (e.status === 401 || e.status === 403) ? 'देखने के लिए पहले Login करें।' :
        (e.status === 404 ? 'सीखने का हिस्सा अभी तैयार हो रहा है। थोड़ी देर बाद देखें।' : 'लोड नहीं हो पाया। इंटरनेट जाँचकर दोबारा कोशिश करें।');
      wrap.appendChild(el('p', 'muted', m));
      wrap.appendChild(btn('दोबारा कोशिश करें', function () { wrap.remove(); draw(); }));
    });
  }

  function open(id) { cur = id; try { history.replaceState(null, '', location.pathname); } catch (e) { } view.textContent = ''; draw(); window.scrollTo(0, 0); }

  function build(wrap, kids, items, path) {
    if (X.isAdmin()) {
      var bar = el('div', 'row'); bar.style.justifyContent = 'flex-start';
      var a = el('a', 'btn', '✏️ CMS में जोड़ें / Edit'); a.href = 'admin.html#tab=cms' + (cur ? '&node=' + cur : ''); a.style.textDecoration = 'none';
      bar.appendChild(a); bar.appendChild(el('span', 'muted', 'Admin को Draft भी दिखते हैं; विद्यार्थी को सिर्फ़ Publish किया हुआ दिखता है।'));
      wrap.appendChild(bar);
    }
    var cr = el('div', 'row'); cr.style.justifyContent = 'flex-start';
    cr.appendChild(btn('🏠 सब', function () { open(null); }, 'btn ghost'));
    path.forEach(function (p, i) {
      cr.appendChild(el('span', 'muted', '›'));
      cr.appendChild(i === path.length - 1 ? el('b', '', p.title) : btn(p.title, function () { open(p.id); }, 'btn ghost'));
    });
    wrap.appendChild(cr);

    if (!kids.length && !items.length) {
      wrap.appendChild(el('p', 'muted', cur ? 'यहाँ अभी कुछ नहीं जोड़ा गया है।' : 'सामग्री जल्द जोड़ी जाएगी।'));
      return;
    }
    if (kids.length) {
      var g = el('div', 'grid');
      kids.forEach(function (k) {
        var c = el('button', 'card'); c.type = 'button';
        c.appendChild(el('span', 'tag', k.kind));
        c.appendChild(el('h3', '', k.title));
        if (k.description) c.appendChild(el('p', '', k.description));
        var meta = [];
        if (k.n_nodes) meta.push(k.n_nodes + ' भाग');
        if (k.n_items) meta.push(k.n_items + ' सामग्री');
        if (meta.length) c.appendChild(el('p', 'muted', meta.join(' · ')));
        if (k.paid) c.appendChild(el('span', 'price', (k.locked ? '🔒 Paid' : '✅ आपके पास Access') + (k.price != null && k.locked ? ' · ₹' + Number(k.price).toLocaleString('en-IN') : '')));
        else c.appendChild(el('span', 'tag', 'Free'));
        if (k.status !== 'published') c.appendChild(el('span', 'tag', '⚠ Draft: विद्यार्थी को नहीं दिखेगा'));
        c.addEventListener('click', function () { open(k.id); });
        g.appendChild(c);
      });
      wrap.appendChild(g);
    }
    if (items.length) {
      wrap.appendChild(el('h2', '', 'सामग्री'));
      var g2 = el('div', 'grid');
      items.forEach(function (it) {
        var c = el('div', 'card');
        c.appendChild(el('h3', '', (ICON[it.type] || '') + ' ' + it.title));
        if (it.description) c.appendChild(el('p', '', it.description));
        if (it.paid) c.appendChild(el('span', 'price', it.locked ? '🔒 Paid' + (it.buy_price != null ? ' · ₹' + Number(it.buy_price).toLocaleString('en-IN') : '') : '✅ आपके पास Access'));
        else c.appendChild(el('span', 'tag', 'Free'));
        if (it.status !== 'published') c.appendChild(el('span', 'tag', '⚠ Draft: विद्यार्थी को नहीं दिखेगा'));
        c.appendChild(it.locked ? btn('🔒 कैसे खोलें?', function () { lockPanel(it); }) : btn('खोलें', function () { openItem(it); }));
        g2.appendChild(c);
      });
      wrap.appendChild(g2);
    }
  }

  /* ===== ताला लगी सामग्री ===== */
  function layer(title) {
    var o = el('div'); o.style.cssText = 'position:fixed;inset:0;background:rgba(0,5,14,.97);overflow:auto;z-index:20;padding:16px';
    var w = el('div', 'wrap'); o.appendChild(w);
    var top = el('div', 'row'); top.appendChild(el('h2', '', title));
    function close() { o.remove(); document.removeEventListener('keydown', key); }
    function key(e) { if (e.key === 'Escape') close(); }
    document.addEventListener('keydown', key);
    top.appendChild(btn('✕ बंद करें', close, 'btn ghost')); w.appendChild(top);
    document.body.appendChild(o);
    return w;
  }
  function lockPanel(it) {
    var w = layer('🔒 यह Paid सामग्री है');
    w.appendChild(el('p', '', (it.buy_title || it.title) + (it.buy_price != null ? ' · ₹' + Number(it.buy_price).toLocaleString('en-IN') : '')));
    w.appendChild(el('p', 'muted', 'ऑनलाइन भुगतान अभी चालू नहीं है। अभी खरीदने के लिए WhatsApp पर संपर्क करें। भुगतान की पुष्टि के बाद आपके खाते में Access जोड़ दिया जाएगा और यह अपने-आप खुल जाएगी।'));
    w.appendChild(btn('WhatsApp पर संपर्क करें', function () {
      var n = X.whatsapp();
      if (!n) { X.toast('WhatsApp नंबर अभी नहीं जुड़ा है'); return; }
      window.open('https://wa.me/' + n + '?text=' + encodeURIComponent('नमस्ते, मुझे यह खरीदना है: ' + (it.buy_title || it.title) + (it.buy_price != null ? ' (₹' + it.buy_price + ')' : '')), '_blank');
    }));
  }

  /* ===== सामग्री खोलना ===== */
  function openItem(it) {
    var w = layer((ICON[it.type] || '') + ' ' + it.title);
    var body = el('div'); w.appendChild(body);
    body.appendChild(el('p', 'muted', 'खुल रहा है…'));
    getRows('cms_content_data?select=*&content_id=eq.' + it.id).then(function (r) {
      var d = r[0];
      body.textContent = '';
      if (!d) { body.appendChild(el('p', 'muted', 'यह सामग्री अभी उपलब्ध नहीं है।')); return; }
      if (it.description) body.appendChild(el('p', 'muted', it.description));
      show(body, it, d);
      if (it.source_note) body.appendChild(el('p', 'muted', 'स्रोत: ' + it.source_note));
    }).catch(function () { body.textContent = ''; body.appendChild(el('p', 'muted', 'यह सामग्री आपके लिए नहीं खुली। Login या Access जाँचें।')); });
  }

  function text(body, s) { var p = el('p', '', s); p.style.whiteSpace = 'pre-wrap'; body.appendChild(p); }
  function failMsg(body) { return function (e) { body.appendChild(el('p', 'muted', e.message || 'फ़ाइल नहीं खुल पाई')); }; }

  function show(body, it, d) {
    var t = it.type;
    if (t === 'note') { text(body, d.body || ''); return; }
    if (t === 'question') { var dt = el('details'); dt.append(el('summary', '', 'उत्तर देखें')); var p = el('p', '', d.body || ''); p.style.whiteSpace = 'pre-wrap'; dt.appendChild(p); body.appendChild(dt); return; }
    if (t === 'mcq') {
      var ex = d.extra || {}, out = el('p', 'tag', '');
      (ex.opts || []).forEach(function (o, j) {
        body.appendChild(btn(o, function () {
          out.textContent = j === ex.correct ? 'सही उत्तर!' : 'गलत, सही उत्तर: ' + ex.opts[ex.correct];
          if (d.body) text(body, d.body);
        }, 'btn ghost'));
        body.appendChild(document.createElement('br'));
      });
      body.appendChild(out); return;
    }
    if (t === 'link') { if (/^https?:\/\//.test(d.url || '')) { var a = el('a', 'btn', 'खोलें ↗'); a.href = d.url; a.target = '_blank'; a.rel = 'noopener'; body.appendChild(a); } return; }
    if (t === 'video' && !d.file_path) {
      var m = /(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|shorts\/))([\w-]{11})/.exec(d.url || '');
      if (m) { var f = el('iframe'); f.src = 'https://www.youtube-nocookie.com/embed/' + m[1]; f.allowFullscreen = true; f.title = it.title; f.style.cssText = 'width:100%;aspect-ratio:16/9;border:0;border-radius:12px'; body.appendChild(f); }
      if (/^https?:\/\//.test(d.url || '')) { var l = el('a', '', 'वीडियो नई टैब में खोलें ↗'); l.href = d.url; l.target = '_blank'; l.rel = 'noopener'; body.appendChild(l); }
      return;
    }
    if (!d.file_path) { body.appendChild(el('p', 'muted', 'फ़ाइल उपलब्ध नहीं है।')); return; }
    signed(d.file_path).then(function (u) {
      if (t === 'video') { var v = el('video'); v.controls = true; v.src = u; v.setAttribute('controlsList', 'nodownload'); v.style.cssText = 'width:100%;border-radius:12px'; body.appendChild(v); }
      else if (t === 'audio') { var au = el('audio'); au.controls = true; au.src = u; au.setAttribute('controlsList', 'nodownload'); body.appendChild(au); }
      else if (t === 'image') { var im = el('img', 'photo'); im.src = u; im.alt = it.title; body.appendChild(im); }
      else {
        var canDl = it.paid && it.allow_download;
        var fr = el('iframe'); fr.src = u + (canDl ? '' : '#toolbar=0&navpanes=0'); fr.title = it.title; fr.style.cssText = 'width:100%;height:75vh;border:0;border-radius:12px;background:#fff';
        body.appendChild(fr);
        var a2 = el('a', 'btn ghost', 'PDF न दिखे तो यहाँ दबाएँ ↗'); a2.href = u; a2.target = '_blank'; a2.rel = 'noopener'; a2.style.cssText = 'display:inline-block;margin-top:.6rem;text-decoration:none';
        body.appendChild(a2);
        if (canDl) { var dl = el('a', 'btn', '⬇ Download'); dl.href = u; dl.download = d.file_name || 'file.pdf'; dl.style.cssText = 'display:inline-block;margin:.6rem 0 0 .6rem;text-decoration:none'; body.appendChild(dl); }
        body.appendChild(el('p', 'muted', 'यह लिंक कुछ देर के लिए ही चलता है।'));
      }
    }).catch(failMsg(body));
  }

  window.SDLearn = { mount: mount, open: open };
})();
