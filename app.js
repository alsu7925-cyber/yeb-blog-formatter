/*!
 * ✨ 예브의 블로그 서식 변환기
 * 순수 정적 웹앱 — 외부 요청·추적·서버 저장 없음. 입력과 설정은 브라우저 localStorage 에만 남습니다.
 * 원고 → 블로그 서식(형광펜·굵게·소제목·인용구·표·구분선) HTML 생성 + 서식째 복사(ClipboardItem / fallback)
 */
(function () {
  'use strict';

  /* ───────────────────────────── 테마 ───────────────────────────── */
  const THEMES = [
    {
      id: 'rose', name: '로즈 핑크', emoji: '🌸',
      badge: '#E8A0AA', accent: '#B26F79',
      hl: '#FFD6E0', boldColor: '#C0616F', subColor: '#B26F79', text: '#3B3330',
      quote: { bg: '#FFF6F7', bar: '#E8A0AA', color: '#3B3330' },
      hr: '#EFE2DA', th: '#FBEAEC',
      swatch: ['#FFD6E0', '#B26F79', '#FFF6F7']
    },
    {
      id: 'navy', name: '클린 네이비', emoji: '💙',
      badge: '#2C5B9E', accent: '#2C5B9E',
      hl: '#DCE7FA', boldColor: '#1F3864', subColor: '#1F3864', text: '#2C3A46',
      quote: { bg: '#F5F8FE', bar: '#9DBBE6', color: '#2C3A46' },
      hr: '#DDE4EF', th: '#E8F0FB',
      swatch: ['#DCE7FA', '#1F3864', '#F5F8FE']
    },
    {
      id: 'charcoal', name: '모던 차콜', emoji: '🖤',
      badge: '#4B4B4B', accent: '#3A3A3A',
      hl: '#E9E9E9', boldColor: '#111111', subColor: '#222222', text: '#333333',
      quote: { bg: '#F7F7F7', bar: '#C4C4C4', color: '#333333' },
      hr: '#E2E2E2', th: '#F1F1F1',
      swatch: ['#E9E9E9', '#222222', '#F7F7F7']
    },
    {
      id: 'sage', name: '세이지 그린', emoji: '🌿',
      badge: '#6E9C7E', accent: '#4F7A63',
      hl: '#DCEFE2', boldColor: '#3F6B54', subColor: '#4F7A63', text: '#33413A',
      quote: { bg: '#F4FAF6', bar: '#A8CFB6', color: '#33413A' },
      hr: '#DCE9E0', th: '#EAF5EE',
      swatch: ['#DCEFE2', '#4F7A63', '#F4FAF6']
    }
  ];

  const HL_PALETTE = [
    { c: '#FFD6E0', n: '연핑크' }, { c: '#FFF1C2', n: '연노랑' }, { c: '#FBE3D4', n: '연살구' },
    { c: '#EBF0FF', n: '연하늘' }, { c: '#C2F4DB', n: '연민트' }, { c: '#EDE3FA', n: '연라벤더' },
    { c: '#ECECEC', n: '연그레이' }
  ];
  const TX_PALETTE = [
    { c: '#000000', n: '검정' }, { c: '#2C3A46', n: '차콜' }, { c: '#1F3864', n: '네이비' },
    { c: '#C0392B', n: '레드' }, { c: '#1F7A5C', n: '그린' }, { c: '#7A5F2A', n: '브라운' },
    { c: '#B26F79', n: '핑크' }
  ];
  const TX_TARGETS = [
    { k: 'bold', n: '강조', hint: '**굵게** 로 감싼 글씨' },
    { k: 'sub', n: '소제목', hint: '제목·소제목 글씨' },
    { k: 'text', n: '본문', hint: '본문·목록·표 칸 글씨' }
  ];
  const BODY_SIZES = [15, 16, 17, 18];
  const SUB_SIZES = [22, 26, 30];

  /* ───────────────────────────── 유틸 ───────────────────────────── */
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }
  const HEX = /^#[0-9a-f]{6}$/i;

  function themeById(id) {
    for (let i = 0; i < THEMES.length; i++) if (THEMES[i].id === id) return THEMES[i];
    return THEMES[0];
  }

  /* 저장된 설정 + 테마 기본값 → 실제 렌더용 테마 객체 */
  function resolveTheme(state) {
    if (!state) state = {};
    const t = themeById(state.themeId);
    const tune = (state.tune && state.tune[t.id]) || {};
    const body = BODY_SIZES.indexOf(Number(state.bodySize)) >= 0 ? Number(state.bodySize) : 16;
    const sub = SUB_SIZES.indexOf(Number(state.subSize)) >= 0 ? Number(state.subSize) : 26;
    const pick = (k, d) => (HEX.test(tune[k] || '') ? tune[k].toLowerCase() : d);
    return {
      id: t.id, name: t.name, emoji: t.emoji, badge: t.badge,
      accent: HEX.test(tune.accent || '') ? tune.accent : t.accent,
      hl: pick('hl', t.hl),
      boldColor: pick('bold', t.boldColor),
      subColor: pick('sub', t.subColor),
      text: pick('text', t.text),
      quote: { bg: t.quote.bg, bar: t.quote.bar, color: t.quote.color },
      hr: t.hr, th: t.th,
      body: body,
      sub: sub,
      h1: Math.max(sub + 2, body + 8),
      hlSize: body + 3,
      quoteSize: body + 8
    };
  }

  /* ─────────────────────── 텍스트 정리 (빈 줄) ─────────────────────── */
  const HR_RE = /^\s*(-{3,}|\*{3,}|_{3,})\s*$/;
  const SEP_RE = /^\|?[\s:|-]+\|?[\s:|-]*$/;
  const LI_RE = /^(?:✓|✔|☐|·|•|[-*+]\s|\d+[.)]\s)/;
  const GREET_LINE = /^(안녕하|반갑|어서\s*오세요|다들\s*안녕)/;

  function normalize(txt) {
    return String(txt == null ? '' : txt)
      .replace(/\r\n?/g, '\n')
      .replace(/[ \t]+$/gm, '');
  }

  function cleanText(txt) {
    return normalize(txt).replace(/\n{3,}/g, '\n\n').trim();
  }

  function isListLine(t) { return LI_RE.test(String(t || '').trim()); }

  /* 빈 줄 정리 — 연속 빈 줄 1줄, 목록은 앞 문장에 붙이기, 구분선·목록 끝·형광펜 문장 뒤·인사 뒤 빈 줄 1줄 */
  function tidy(txt) {
    const lines = normalize(txt).split('\n');
    const blank = (l) => !String(l).trim();

    // 1) 연속 빈 줄은 1줄로
    const a = [];
    for (const ln of lines) {
      if (blank(ln)) { if (!a.length || blank(a[a.length - 1])) continue; a.push(''); }
      else a.push(ln);
    }

    // 2) 목록은 앞 문장·앞 항목에 붙인다
    const b = [];
    for (let i = 0; i < a.length; i++) {
      const ln = a[i];
      if (blank(ln)) {
        const nx = a.slice(i + 1).find((x) => !blank(x));
        const pv = b.slice().reverse().find((x) => !blank(x));
        if (nx && isListLine(nx) && pv && !/^#{1,3}\s/.test(pv.trim()) && !HR_RE.test(pv.trim())) continue;
        b.push('');
        continue;
      }
      b.push(ln.trim());
    }

    // 3) 구분선 앞뒤 · 목록 끝 · 형광펜 문장 뒤 · 인사 뒤 빈 줄 1줄
    const out = [];
    for (let i = 0; i < b.length; i++) {
      const ln = b[i];
      if (!ln) {
        const pv = out.length ? out[out.length - 1] : '';
        if (out.length && pv !== '') out.push('');
        continue;
      }
      const isHr = HR_RE.test(ln);
      if (isHr && out.length && out[out.length - 1] !== '') out.push('');
      out.push(ln);
      const next = b[i + 1];
      const nextLi = next !== undefined && isListLine(next);
      const blankAfter = next !== undefined && next === '';
      const needAfter = (isHr && next !== undefined)
        || (isListLine(ln) && !nextLi && next !== undefined)
        || (!isListLine(ln) && ln.indexOf('==') >= 0 && next !== undefined && !nextLi && !HR_RE.test(next))
        || (GREET_LINE.test(ln) && next !== undefined);
      if (needAfter && next !== '' && !blankAfter) out.push('');
    }
    while (out.length && out[out.length - 1] === '') out.pop();
    return out.join('\n');
  }

  /* 소제목 판정용 — 문장이 이어지는 어미 */
  const HEAD_CONT = /(는데|지만|면서|니까|으면|하고|해서|이며|거나|든지|라고|다고|라서|어서|아서|었고|였고)$/;

  function headText(s) {
    const raw = String(s || '').trim();
    let plain = raw.replace(/\[([^\]]+)\]\((?:https?:\/\/)?[^)\s]+\)/g, '$1').replace(/\*\*|==/g, '').trim();
    const len = plain.length;
    if (len < 2 || len > 28) return '';
    if (/https?:\/\/|www\./i.test(raw)) return '';
    if (/^[-*+>|]|^\d+[.)]\s/.test(plain)) return '';
    if (/[.,;:·…]$/.test(plain)) return '';
    if (/\.\s/.test(plain)) return '';
    if (!/\?\s*$/.test(plain) && /(습니다|ㅂ니다|입니다|였습니다|합니다|해요|에요|예요|세요|어요|아요)$/.test(plain.replace(/[!~]+$/, ''))) return '';
    if (!/[가-힣]/.test(plain) && !/[A-Za-z]{2,}/.test(plain)) return '';
    if ((plain.match(/[가-힣A-Za-z]/g) || []).length < 2) return '';
    const chk = plain.replace(/^[\[("'“”‘’]+/, '');
    const SKIP = [
      /^(※|\*\s*※|\[?\s*(출처|참고|사진|이미지|광고|협찬)\s*[:：])/,
      /^(안녕하|안녕!|안녕,|안녕하세|반갑|반가|어서\s*오세요|다들\s*안녕)/,
      /(감사합니다|고맙습니다|이상입니다|여기까지입니다|마치겠습니다)\s*[.!]?$/,
      /^#\S/,
      /^(문의|제휴|광고\s*문의)/
    ];
    for (let i = 0; i < SKIP.length; i++) if (SKIP[i].test(chk)) return '';
    return plain;
  }

  /* 쌩 텍스트에서도 짧은 단독 줄은 소제목으로 승격(빈 줄 기준) */
  function headLines(lines) {
    const set = new Set();
    lines.forEach((ln, i) => {
      const t = ln.trim();
      if (!t) return;
      if (/^#{1,3}\s+\S/.test(t)) { set.add(i); return; }
      if (HEAD_CONT.test(t.replace(/[?!~.]+$/, ''))) return;
      if (headText(t)) set.add(i);
    });
    return set;
  }

  /* 빈줄정리 + 소제목 앞뒤 빈 줄 1줄 */
  function addBlank(txt) {
    const lines = tidy(txt).split('\n').map((l) => l.replace(/[ \t]+$/, ''));
    const heads = headLines(lines);
    const out = [];
    for (let i = 0; i < lines.length; i++) {
      const ln = lines[i];
      if (heads.has(i)) {
        while (out.length && out[out.length - 1].trim() === '') out.pop();
        if (out.length) out.push('');
        out.push(ln.trim());
        out.push('');
        let j = i + 1;
        while (j < lines.length && lines[j].trim() === '') j++;
        i = j - 1;
        continue;
      }
      if (ln.trim() === '' && (!out.length || out[out.length - 1].trim() === '')) continue;
      out.push(ln);
    }
    while (out.length && out[out.length - 1].trim() === '') out.pop();
    return out.join('\n');
  }

  /* ───────────────────────── 원고 → 블록 ───────────────────────── */
  function parseBlocks(src) {
    const lines = cleanText(src).split('\n');
    const out = [];
    let i = 0;
    let gap = true;
    const add = (bk) => {
      if (out.length) out[out.length - 1].gapAfter = gap;
      bk.gapBefore = gap;
      out.push(bk);
      gap = false;
    };
    while (i < lines.length) {
      const line = lines[i].trim();
      if (!line) { gap = true; i++; continue; }

      if (HR_RE.test(line)) { add({ t: 'hr' }); i++; continue; }

      // | 표 |  (+ |---|---| 구분줄)
      if (line.charAt(0) === '|' && lines[i + 1] && SEP_RE.test(lines[i + 1].trim()) && lines[i + 1].indexOf('-') >= 0) {
        const rows = [];
        let j = i;
        while (j < lines.length && lines[j].trim().charAt(0) === '|') { rows.push(lines[j].trim()); j++; }
        const cells = rows
          .filter((r, idx) => !(idx === 1 && SEP_RE.test(r) && r.indexOf('-') >= 0))
          .map((r) => r.replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim()));
        add({ t: 'table', rows: cells });
        i = j; continue;
      }

      if (line.indexOf('> ') === 0 || line === '>') {
        const parts = [];
        while (i < lines.length && lines[i].trim().indexOf('>') === 0) {
          parts.push(lines[i].trim().replace(/^>\s?/, '').trim());
          i++;
        }
        add({ t: 'q', s: parts.filter(Boolean).join('\n') });
        continue;
      }

      const m = line.match(/^(#{1,3})\s+(.*)$/);
      if (m) { add({ t: 'h' + m[1].length, s: m[2].trim() }); i++; continue; }

      if (/^[-*+]\s+/.test(line)) {
        const items = [];
        while (i < lines.length && /^[-*+]\s+/.test(lines[i].trim())) {
          items.push(lines[i].trim().replace(/^[-*+]\s+/, '')); i++;
        }
        add({ t: 'ul', items }); continue;
      }

      if (/^[✓✔☐•]\s*/.test(line)) {
        const items = [];
        while (i < lines.length && /^[✓✔☐•]\s*/.test(lines[i].trim())) {
          items.push(lines[i].trim()); i++;
        }
        add({ t: 'check', items }); continue;
      }

      if (/^\d+[.)]\s+/.test(line)) {
        const items = [];
        while (i < lines.length && /^\d+[.)]\s+/.test(lines[i].trim())) {
          items.push(lines[i].trim().replace(/^\d+[.)]\s+/, '')); i++;
        }
        add({ t: 'ol', items }); continue;
      }

      add({ t: 'p', s: line }); i++;
    }
    if (out.length) out[out.length - 1].gapAfter = true;
    return out;
  }

  /* 자동 서식 다듬기 — 단독 짧은 줄을 소제목으로 */
  function autoHeads(blocks) {
    const out = [];
    for (let i = 0; i < blocks.length; i++) {
      const bk = blocks[i];
      const next = blocks[i + 1];
      const prev = blocks[i - 1];
      if (bk.t !== 'p' || !next) { out.push(bk); continue; }
      const head = headText(bk.s);
      if (!head) { out.push(bk); continue; }
      const strip = (s) => String(s || '').replace(/\*\*|==/g, '').replace(/\s+/g, ' ').trim();
      const nextLen = next.t === 'p' ? strip(next.s).length : 0;
      const prevLen = prev && prev.t === 'p' ? strip(prev.s).length : 0;
      const before = bk.gapBefore !== false;
      const after = bk.gapAfter !== false;
      const alone = before && after;
      const nextBody = next.t === 'p' && nextLen >= 20;
      const nextLong = next.t === 'p' && nextLen >= 30;
      const contish = HEAD_CONT.test(head.replace(/[?!~.]+$/, ''));
      let ok = false;
      if (/[?!]$/.test(head)) ok = alone || nextBody || nextLong;
      else if (alone) ok = true;
      else if (nextBody && (before || after)) ok = true;
      else if (nextBody && !contish) ok = true;
      else if (nextLong && (prevLen >= 30 || i === 0)) ok = true;
      out.push(ok ? Object.assign({}, bk, { t: 'h2', s: head, autoHead: true }) : bk);
    }
    return out;
  }

  /* ─────────────────── 자동 형광펜 (핵심 문장 하나) ─────────────────── */
  const HL_KEYS = /(핵심|중요|주의|포인트|결론|요약|추천|무료|할인|최대|최소|기준|원|%|개월|시간|칼로리|mg|ml|g\b)/;

  function sentences(plain) {
    return String(plain).split(/(?<=[.!?])\s+/).map((s) => s.trim()).filter((s) => s.length > 8);
  }
  function pickSentence(txt) {
    const plain = String(txt).replace(/\*\*|==/g, '');
    const list = sentences(plain);
    let pick = list.find((s) => /\d/.test(s) && s.length <= 65);
    if (!pick) pick = list.find((s) => HL_KEYS.test(s) && s.length <= 65);
    return pick || null;
  }
  function fallbackSentence(list) {
    const scored = list.filter((s) => s.length >= 10 && s.length <= 55).map((s, i) => {
      let n = 0;
      if (/(다|요|죠|까|네)$/.test(s.replace(/[.!?~]+$/, ''))) n += 1;
      if (s.length >= 15 && s.length <= 45) n += 1;
      if (/(지만|는데|반면|다만|그런데)/.test(s)) n += 1;
      return { s: s, n: n, i: i };
    });
    if (scored.length) {
      scored.sort((a, b) => (b.n - a.n) || (b.i - a.i));
      return scored[0].s;
    }
    const any = list.filter((s) => s.length >= 6);
    if (any.length) return any[any.length - 1];
    return null;
  }
  function plainMap(raw) {
    const map = [];
    let plain = '';
    for (let i = 0; i < raw.length; i++) {
      if ((raw[i] === '*' && raw[i + 1] === '*') || (raw[i] === '=' && raw[i + 1] === '=')) { i++; continue; }
      plain += raw[i];
      map.push(i);
    }
    return { plain: plain, map: map };
  }
  function markSentence(raw, pick) {
    if (!pick) return raw;
    const m = plainMap(raw);
    const at = m.plain.indexOf(pick);
    if (at < 0) return raw;
    const s = m.map[at];
    const e = m.map[at + pick.length - 1] + 1;
    return raw.slice(0, s) + '==' + raw.slice(s, e) + '==' + raw.slice(e);
  }
  function hlCount(s) { return (String(s || '').match(/==/g) || []).length / 2; }

  const HL_SKIP = [
    /^#\S/,
    /^(※|\*\s*※|\[?\s*(출처|참고|사진|이미지|광고|협찬)\s*[:：])/,
    /(감사합니다|고맙습니다|이상입니다|여기까지입니다|마치겠습니다)/,
    /(공감과\s*댓글|구독과\s*좋아요|이웃\s*추가)/,
    /^(안녕하|안녕!|안녕,|반갑)/
  ];

  function hlable(bk, i) {
    if (!bk || bk.t !== 'p') return false;
    const s = String(bk.s || '').trim();
    if (s.length < 12) return false;
    if (!/[가-힣]/.test(s)) return false;
    const chk = s.replace(/^[\[("'“”‘’]+/, '');
    for (let k = 0; k < HL_SKIP.length; k++) if (HL_SKIP[k].test(chk)) return false;
    if (i === 0 && !/\.$/.test(s)) return false;
    return true;
  }

  function autoHighlight(blocks) {
    const out = blocks.slice();
    const sections = [];
    let cur = [];
    let headSeen = false;
    for (let i = 0; i < out.length; i++) {
      const bk = out[i];
      if (bk.t === 'h1' || bk.t === 'h2' || bk.t === 'h3') {
        if (cur.length) sections.push({ idxs: cur, intro: !headSeen });
        cur = [];
        headSeen = true;
        continue;
      }
      cur.push(i);
    }
    if (cur.length) sections.push({ idxs: cur, intro: !headSeen });

    let totalHl = 0;
    out.forEach((bk) => { if (bk.t === 'p') totalHl += hlCount(bk.s); });
    const MAX_AUTO_HL = 5;

    sections.forEach((sec) => {
      if (sec.intro) return;
      if (totalHl >= MAX_AUTO_HL) return;
      const idxs = sec.idxs.filter((i) => hlable(out[i], i));
      if (!idxs.length) return;
      let have = 0;
      idxs.forEach((i) => { have += hlCount(out[i].s); });
      if (have >= 1) return;
      for (let k = 0; k < idxs.length && have < 1 && totalHl < MAX_AUTO_HL; k++) {
        const i = idxs[k];
        const raw = String(out[i].s);
        const src = raw.indexOf('==') >= 0 ? raw.replace(/==[^=]*==/g, ' ') : raw;
        let pick = pickSentence(src) || fallbackSentence(sentences(src.replace(/\*\*|==/g, '')));
        if (!pick) continue;
        const marked = markSentence(raw, pick);
        if (marked === raw) continue;
        out[i] = Object.assign({}, out[i], { s: marked });
        have += 1;
        totalHl += 1;
      }
    });
    return out;
  }

  /* ───────────────────── 첫인사 · 끝인사 ───────────────────── */
  const GREET_RE = /(안녕하세요|반갑습니다|반가워요)/;

  function blockText(bk) {
    if (!bk) return '';
    if (bk.items) return bk.items.join(' ');
    if (bk.rows) return bk.rows.map((r) => r.join(' ')).join(' ');
    return bk.s || '';
  }

  function autoGreet(blocks, opt) {
    if (!opt.greetOn || !String(opt.greet || '').trim()) return blocks;
    if (GREET_RE.test(blocks.slice(0, 12).map(blockText).join(' '))) return blocks;
    let at = 0;
    while (at < blocks.length && (blocks[at].t === 'h1' || blocks[at].t === 'q')) at++;
    const out = blocks.slice();
    out.splice(at, 0, { t: 'greet', s: String(opt.greet).trim() });
    return out;
  }

  const CLOSING_RE = /(감사합니다|감사해요|부탁드려요|부탁드립니다)/;

  function autoClosing(blocks, opt) {
    if (!opt.closeOn || !String(opt.close || '').trim() || !blocks.length) return blocks;
    const lines = normalize(opt.close).split('\n').map((s) => s.trim()).filter(Boolean);
    if (!lines.length) return blocks;
    const tail = blocks.slice(-6).map(blockText).join(' ');
    if (CLOSING_RE.test(tail)) return blocks;
    const out = blocks.slice();
    let at = out.length;
    while (at > 0 && out[at - 1].t === 'p' && /^\s*(#[^\s#]+\s*)+$/.test(String(out[at - 1].s || ''))) at--;
    out.splice(at, 0, { t: 'q', s: lines.join('\n') });
    if (out[at + 1]) out[at + 1].gapBefore = true;
    return out;
  }

  /* ─────────────────────── HTML 생성 ─────────────────────── */
  /* 인라인 표시 → HTML.
     순서대로 토큰을 찾아 조각내므로 형광펜 안에 링크나 굵게가 들어가도 깨지지 않는다.
     (예전 방식은 링크를 먼저 <a> 로 바꾼 뒤 ==…== 를 찾아서, 링크가 든 문장의 형광펜이 풀렸다) */
  const INLINE_SRC = '\\[([^\\]\\n]+)\\]\\((https?:\\/\\/[^)\\s]+)\\)|\\*\\*([^*]+?)\\*\\*|==([^=]+?)==';

  function inlineHtml(s, b) {
    const src = String(s == null ? '' : s);
    const re = new RegExp(INLINE_SRC, 'g');        // 재귀 호출과 상태를 공유하지 않도록 매번 새로 만든다
    let out = '';
    let last = 0;
    let m;
    while ((m = re.exec(src))) {
      out += esc(src.slice(last, m.index));
      if (m[1] !== undefined) {
        out += '<a href="' + esc(m[2]) + '" style="color:' + b.accent + ';text-decoration:underline;">' + esc(m[1]) + '</a>';
      } else if (m[3] !== undefined) {
        out += '<b style="font-weight:700;color:' + b.boldColor + ';">' + inlineHtml(m[3], b) + '</b>';
      } else {
        out += '<span style="background-color:' + b.hl + ';font-size:' + b.hlSize + 'px;font-weight:700;color:' + b.text + ';">' + inlineHtml(m[4], b) + '</span>';
      }
      last = m.index + m[0].length;
    }
    out += esc(src.slice(last));
    return out.replace(/\n/g, '<br>');
  }

  /* 네이버 에디터는 붙여넣을 때 블록 margin 을 지운다 → 빈 줄 자리에 실제 빈 문단을 넣는다 */
  function blankHtml(b) {
    return '<p style="font-size:' + b.body + 'px;line-height:1.9;margin:0;padding:0;">&nbsp;</p>';
  }
  function isBlocky(x) {
    return !!x && (x.t === 'h1' || x.t === 'h2' || x.t === 'h3' || x.t === 'hr' || x.t === 'greet');
  }
  function tightAfter(prev, bk) {
    if (!prev) return true;
    return bk.gapBefore === false && !isBlocky(prev) && !isBlocky(bk);
  }

  function blockPlain(bk) {
    const strip = (s) => String(s || '')
      .replace(/==|\*\*/g, '')
      .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '$1 ($2)');
    if (bk.t === 'hr') return '──────────';
    if (bk.t === 'check') return (bk.items || []).map(strip).join('\n');
    if (bk.t === 'ul') return (bk.items || []).map((i) => '• ' + strip(i)).join('\n');
    if (bk.t === 'ol') return (bk.items || []).map((i, n) => (n + 1) + '. ' + strip(i)).join('\n');
    if (bk.t === 'table') return (bk.rows || []).map((r) => r.map(strip).join(' | ')).join('\n');
    return strip(bk.s);
  }

  function blockHtml(bk, b) {
    const tcol = b.text || '#3B3330';
    const bodyP = 'font-size:' + b.body + 'px;line-height:1.9;margin:0;color:' + tcol + ';word-break:keep-all;';
    if (bk.t === 'h1') return '<p style="font-size:' + b.h1 + 'px;font-weight:800;line-height:1.45;margin:0;color:' + b.subColor + ';word-break:keep-all;">' + inlineHtml(bk.s, b) + '</p>';
    if (bk.t === 'h2') return '<p style="font-size:' + b.sub + 'px;font-weight:700;line-height:1.5;margin:0;color:' + b.subColor + ';word-break:keep-all;">' + inlineHtml(bk.s, b) + '</p>';
    if (bk.t === 'h3') return '<p style="font-size:' + Math.max(18, b.sub - 8) + 'px;font-weight:700;line-height:1.55;margin:0;color:' + b.subColor + ';word-break:keep-all;">' + inlineHtml(bk.s, b) + '</p>';
    if (bk.t === 'p' || bk.t === 'greet') return '<p style="' + bodyP + '">' + inlineHtml(bk.s, b) + '</p>';
    if (bk.t === 'q') return '<div style="background-color:' + b.quote.bg + ';border-left:4px solid ' + b.quote.bar + ';border-radius:8px;padding:16px 18px;margin:0;"><p style="font-size:' + b.quoteSize + 'px;font-weight:700;line-height:1.85;margin:0;color:' + b.quote.color + ';word-break:keep-all;">' + inlineHtml(bk.s, b) + '</p></div>';
    if (bk.t === 'hr') return '<p style="border:none;border-top:1px solid ' + b.hr + ';margin:0;font-size:1px;line-height:1;">&nbsp;</p>';
    if (bk.t === 'check') {
      return bk.items.map((it) => '<p style="font-size:' + b.body + 'px;line-height:1.8;margin:0;color:' + tcol + ';">' + inlineHtml(it, b) + '</p>').join('');
    }
    if (bk.t === 'ul' || bk.t === 'ol') {
      return bk.items.map((it, i) => '<p style="font-size:' + b.body + 'px;line-height:1.8;margin:0;padding-left:4px;color:' + tcol + ';">' + (bk.t === 'ul' ? '• ' : (i + 1) + '. ') + inlineHtml(it, b) + '</p>').join('');
    }
    if (bk.t === 'table') {
      const rows = bk.rows.map((cells, ri) => {
        const tag = ri === 0 ? 'th' : 'td';
        const st = 'border:1px solid ' + b.hr + ';padding:8px 10px;'
          + (ri === 0
            ? 'background-color:' + b.th + ';font-weight:700;color:' + b.subColor + ';'
            : 'background-color:#ffffff;color:' + tcol + ';');
        return '<tr>' + cells.map((c) => '<' + tag + ' style="' + st + '">' + inlineHtml(c, b) + '</' + tag + '>').join('') + '</tr>';
      }).join('');
      return '<table style="border-collapse:collapse;width:100%;margin:0;font-size:' + Math.max(13, b.body - 1) + 'px;">' + rows + '</table>';
    }
    return '';
  }

  function blocksHtml(blocks, b) {
    let html = '';
    let prev = null;
    blocks.forEach((bk) => {
      if (!blockPlain(bk)) return;
      const one = blockHtml(bk, b);
      if (!one) return;
      if (html && !tightAfter(prev, bk)) html += blankHtml(b);
      html += one;
      prev = bk;
    });
    return html ? '<div style="color:' + (b.text || '#3B3330') + ';word-break:keep-all;">' + html + '</div>' : '';
  }

  function blocksPlain(blocks) {
    let out = '';
    let prev = null;
    blocks.forEach((bk) => {
      const txt = blockPlain(bk);
      if (!txt) return;
      const tight = out ? tightAfter(prev, bk) : false;
      out += (out ? (tight ? '\n' : '\n\n') : '') + txt;
      prev = bk;
    });
    return out;
  }

  /* 빈 줄 없이 이어진 본문 줄은 한 문단으로 묶는다(줄마다 빈 줄이 생기지 않게) */
  function joinLines(blocks) {
    const out = [];
    for (const bk of blocks) {
      const pv = out[out.length - 1];
      if (pv && pv.t === 'p' && bk.t === 'p' && bk.gapBefore === false) {
        pv.s = String(pv.s || '') + '\n' + String(bk.s || '');
        pv.gapAfter = bk.gapAfter;
        continue;
      }
      out.push(Object.assign({}, bk));
    }
    return out;
  }

  /* 순수 빌드 — 미리보기와 복사본이 같은 문자열을 쓴다.
     · 자동 서식 다듬기(소제목·형광펜)는 opt.auto 일 때만
     · 첫인사·끝인사는 각자의 토글로 따로 켜고 끈다(자동 다듬기와 무관) */
  function build(src, opt) {
    const b = opt.theme;
    let blocks = parseBlocks(src);
    if (opt.auto) blocks = autoHighlight(autoHeads(blocks));
    blocks = autoClosing(autoGreet(blocks, opt), opt);
    blocks = joinLines(blocks);
    const html = blocks.length ? blocksHtml(blocks, b) : '';
    return { html: html, text: blocksPlain(blocks), blocks: blocks };
  }

  /* ─────────────────── 빠른 서식 편집 (툴바) ───────────────────
     전부 순수 함수: {value,start,end} 를 받아 새 {value,start,end} 를 돌려준다. */
  function selRange(text, s, e) {
    s = Math.max(0, Math.min(Number(s) || 0, text.length));
    e = Math.max(0, Math.min(Number(e) == null ? s : Number(e), text.length));
    if (e < s) { const t = s; s = e; e = t; }
    return [s, e];
  }
  function lineRange(text, pos) {
    const ls = text.lastIndexOf('\n', Math.max(0, pos - 1)) + 1;
    let le = text.indexOf('\n', pos);
    if (le < 0) le = text.length;
    return [ls, le];
  }

  /* ** ** 또는 == == 감싸기 / 풀기. 선택이 없으면 커서가 있는 줄 전체에 적용.
     선택이 여러 줄에 걸치면 줄마다 따로 감싼다(줄을 넘는 형광펜은 서식이 깨진다). */
  function wrapLines(block, mark) {
    const m = mark.length;
    const lines = block.split('\n');
    const MARKER = /^(\s*)((?:[-*+]\s+|\d+[.)]\s+|[\u2713\u2714\u2610\u2022]\s*))/;
    const split = (l) => {
      const mt = l.match(MARKER);
      const head = mt ? mt[0] : (l.match(/^\s*/) || [''])[0];
      return [head, l.slice(head.length)];
    };
    const isWrapped = (b) => {
      const t = b.trim();
      return t.length > m * 2 && t.slice(0, m) === mark && t.slice(-m) === mark;
    };
    const live = lines.filter((l) => split(l)[1].trim());
    const allWrapped = live.length > 0 && live.every((l) => isWrapped(split(l)[1]));
    return lines.map((l) => {
      const p = split(l);
      const head = p[0];
      const body = p[1];
      if (!body.trim()) return l;
      if (allWrapped) return head + body.slice(m, body.length - m);
      if (isWrapped(body)) return l;
      return head + mark + body + mark;
    }).join('\n');
  }

  function applyWrap(text, s, e, mark) {
    const r = selRange(text, s, e);
    s = r[0]; e = r[1];
    if (s === e && mark === '==') {                      // 형광펜은 줄 단위로 칠한다
      const lr = lineRange(text, s);
      s = lr[0]; e = lr[1];
    }
    const inner = text.slice(s, e);
    const m = mark.length;

    // 여러 줄 선택은 줄마다 감싼다
    if (inner.indexOf('\n') >= 0) {
      const wrappedBlock = wrapLines(inner, mark);
      return {
        value: text.slice(0, s) + wrappedBlock + text.slice(e),
        start: s, end: s + wrappedBlock.length
      };
    }

    // 이미 양옆에 표시가 있으면 벗긴다
    if (s >= m && text.slice(s - m, s) === mark && text.slice(e, e + m) === mark) {
      const value = text.slice(0, s - m) + inner + text.slice(e + m);
      return { value: value, start: s - m, end: e - m };
    }
    // 선택 범위 자체가 표시로 감싸져 있으면 벗긴다
    if (inner.length > m * 2 && inner.slice(0, m) === mark && inner.slice(inner.length - m) === mark) {
      const mid = inner.slice(m, inner.length - m);
      const value = text.slice(0, s) + mid + text.slice(e);
      return { value: value, start: s, end: s + mid.length };
    }
    const value = text.slice(0, s) + mark + inner + mark + text.slice(e);
    return { value: value, start: s + m, end: e + m };
  }

  /* 한 줄(또는 선택한 여러 줄) 앞에 접두어 토글 — 소제목·인용구 */
  function applyLinePrefix(text, s, e, prefix, multi) {
    const r = selRange(text, s, e);
    s = r[0]; e = r[1];
    const ls = text.lastIndexOf('\n', Math.max(0, s - 1)) + 1;
    let le = multi && e > s ? text.indexOf('\n', e) : text.indexOf('\n', s);
    if (le < 0) le = text.length;
    const block = text.slice(ls, le);
    const lines = block.split('\n');
    const has = lines.every((ln) => !ln.trim() || ln.trim().indexOf(prefix) === 0);
    const next = lines.map((ln) => {
      if (!ln.trim()) return ln;
      if (has) return ln.replace(new RegExp('^\\s*' + prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), '');
      return prefix + ln.replace(/^\s+/, '');
    }).join('\n');
    const value = text.slice(0, ls) + next + text.slice(le);
    const delta = next.length - block.length;
    const cs = Math.min(Math.max(ls, s + (has ? 0 : prefix.length)), ls + next.length);
    return { value: value, start: cs, end: Math.max(cs, Math.min(ls + next.length, e + delta)) };
  }

  /* 소제목(##) 토글 — 기존 #·### 도 ## 로 맞춘다 */
  function applyHeading(text, s, e) {
    const r = selRange(text, s, e);
    s = r[0];
    const lr = lineRange(text, s);
    const ls = lr[0]; const le = lr[1];
    const line = text.slice(ls, le);
    const m = line.match(/^(\s*)(#{1,6})\s+/);
    let next;
    if (m && m[2] === '##') next = m[1] + line.slice(m[0].length);
    else if (m) next = m[1] + '## ' + line.slice(m[0].length);
    else next = line.replace(/^(\s*)/, '$1## ');
    const value = text.slice(0, ls) + next + text.slice(le);
    const delta = next.length - line.length;
    const cs = Math.min(Math.max(ls, s + delta), ls + next.length);
    return { value: value, start: cs, end: cs };
  }

  /* 구분선 — 커서가 있는 줄 끝에 --- 블록을 넣는다 */
  function insertHr(text, s, e) {
    const r = selRange(text, s, e);
    s = r[0];
    const lr = lineRange(text, s);
    const lineEnd = lr[1];
    const before = text.slice(0, lineEnd).replace(/[ \t]+$/, '');
    const after = text.slice(lineEnd).replace(/^\n+/, '');
    const value = before + '\n\n---' + (after ? '\n\n' + after : '\n');
    const caret = before.length + 5;                    // '---' 바로 뒤
    return { value: value, start: caret, end: caret };
  }

  /* 표 — 2행×2열 템플릿을 커서 자리에 넣고 첫 칸을 선택한다 */
  const TABLE_TPL = '| 항목 | 내용 |\n| --- | --- |\n|  |  |';
  function insertTable(text, s, e) {
    const r = selRange(text, s, e);
    s = r[0]; e = r[1];
    const before = text.slice(0, s);
    const after = text.slice(e);
    let pre = '';
    if (before && !/\n$/.test(before)) pre = '\n\n';
    else if (before && !/\n\n$/.test(before)) pre = '\n';
    let post = '';
    if (after && !/^\n/.test(after)) post = '\n\n';
    const value = before + pre + TABLE_TPL + post + after;
    const at = before.length + pre.length + 2;          // '| ' 다음 = '항목'
    return { value: value, start: at, end: at + 2 };
  }

  /* ───────────────────────────── UI ───────────────────────────── */
  function initUI() {
    const $ = (sel) => document.querySelector(sel);
    const srcEl = $('#src');
    const previewEl = $('#preview');
    const countEl = $('#count');
    const KEY = 'ybf.v1';

    const st = {
      themeId: 'rose',
      bodySize: 16,
      subSize: 26,
      auto: true,
      greetOn: true,
      greet: '안녕하세요, 오늘도 찾아주셔서 감사해요 :)',
      closeOn: true,
      close: '끝까지 읽어주셔서 감사합니다.\n도움이 되셨다면 공감과 댓글 부탁드려요 :)',
      tune: {},
      text: '',
      txTarget: 'bold'
    };

    /* 저장된 설정 불러오기 */
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) {
        const s = JSON.parse(raw);
        if (s && typeof s === 'object') {
          if (THEMES.some((t) => t.id === s.themeId)) st.themeId = s.themeId;
          if (BODY_SIZES.indexOf(Number(s.bodySize)) >= 0) st.bodySize = Number(s.bodySize);
          if (SUB_SIZES.indexOf(Number(s.subSize)) >= 0) st.subSize = Number(s.subSize);
          if (typeof s.auto === 'boolean') st.auto = s.auto;
          if (typeof s.greetOn === 'boolean') st.greetOn = s.greetOn;
          if (typeof s.closeOn === 'boolean') st.closeOn = s.closeOn;
          if (typeof s.greet === 'string') st.greet = s.greet;
          if (typeof s.close === 'string') st.close = s.close;
          if (s.tune && typeof s.tune === 'object') st.tune = s.tune;
          if (typeof s.text === 'string') st.text = s.text;
        }
      }
    } catch (e) { /* 무시하고 기본값 */ }

    let saveTimer = 0;
    function save() {
      clearTimeout(saveTimer);
      saveTimer = setTimeout(() => {
        try {
          localStorage.setItem(KEY, JSON.stringify({
            themeId: st.themeId, bodySize: st.bodySize, subSize: st.subSize,
            auto: st.auto, greetOn: st.greetOn, greet: st.greet,
            closeOn: st.closeOn, close: st.close, tune: st.tune, text: st.text
          }));
        } catch (e) { /* 저장 실패는 조용히 무시 */ }
      }, 350);
    }

    let toastTimer = 0;
    function toast(msg) {
      const el = $('#toast');
      if (!el) return;
      el.textContent = msg;
      el.classList.add('on');
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => el.classList.remove('on'), 2200);
    }

    /* 테마 색 튜닝 저장 슬롯 */
    function tuneSlot() {
      if (!st.tune || typeof st.tune !== 'object') st.tune = {};
      if (!st.tune[st.themeId] || typeof st.tune[st.themeId] !== 'object') st.tune[st.themeId] = {};
      return st.tune[st.themeId];
    }
    function themeDefault(k) {
      const t = themeById(st.themeId);
      if (k === 'hl') return t.hl;
      if (k === 'bold') return t.boldColor;
      if (k === 'sub') return t.subColor;
      return t.text;
    }
    function colorVal(k) {
      const v = tuneSlot()[k];
      return HEX.test(v || '') ? v : themeDefault(k);
    }
    function colorIsCustom(k) { return HEX.test(tuneSlot()[k] || ''); }
    function colorSet(k, v) {
      if (!HEX.test(String(v || '').trim())) return false;
      tuneSlot()[k] = String(v).trim().toLowerCase();
      return true;
    }
    function colorReset(k) { delete tuneSlot()[k]; }

    function chipRow(list, cur, what) {
      const low = String(cur || '').toLowerCase();
      return list.map((p) =>
        '<button type="button" class="chip' + (p.c.toLowerCase() === low ? ' on' : '') + '"'
        + ' data-c="' + p.c + '" title="' + esc(p.n) + ' ' + p.c + '"'
        + ' aria-label="' + esc(p.n) + ' ' + what + '" aria-pressed="' + (p.c.toLowerCase() === low) + '"'
        + ' style="background:' + p.c + '"></button>').join('');
    }

    function renderPicks() {
      $('#themePicks').innerHTML = THEMES.map((t) =>
        '<button type="button" class="pick' + (t.id === st.themeId ? ' on' : '') + '" data-theme="' + t.id + '"'
        + ' aria-pressed="' + (t.id === st.themeId) + '">'
        + '<span class="pick-bd" style="background:' + t.badge + '">' + t.emoji + '</span>'
        + '<span class="pick-tx"><span class="nm">' + esc(t.name) + '</span>'
        + '<span class="pick-sw">' + t.swatch.map((c) => '<i style="background:' + c + '"></i>').join('') + '</span>'
        + '</span></button>').join('');
    }

    function renderRules() {
      const b = resolveTheme(st);
      $('#themeRules').innerHTML = [
        '<span><i style="background:' + b.hl + '"></i>형광펜 ' + b.hl.toUpperCase() + '</span>',
        '<span>본문 ' + b.body + 'px · 소제목 ' + b.sub + 'px</span>',
        '<span><i style="background:' + b.quote.bg + ';border-color:' + b.quote.bar + '"></i>인용구 · 표 머리글</span>'
      ].join('');
    }

    function syncColors() {
      const hl = colorVal('hl');
      $('#hlSw').innerHTML = chipRow(HL_PALETTE, hl, '형광펜');
      $('#hlPick').value = hl.toLowerCase();
      $('#hlVal').textContent = hl.toUpperCase();
      const hr = $('#hlReset');
      hr.disabled = !colorIsCustom('hl');
      hr.classList.toggle('off', !colorIsCustom('hl'));

      const k = st.txTarget;
      const tv = colorVal(k);
      document.querySelectorAll('#txTgt [data-tt]').forEach((x) => {
        const on = x.dataset.tt === k;
        x.classList.toggle('on', on);
        x.setAttribute('aria-pressed', String(on));
      });
      $('#txSw').innerHTML = chipRow(TX_PALETTE, tv, '글씨');
      $('#txPick').value = tv.toLowerCase();
      $('#txVal').textContent = tv.toUpperCase();
      const tr = $('#txReset');
      tr.disabled = !colorIsCustom(k);
      tr.classList.toggle('off', !colorIsCustom(k));
      const t = TX_TARGETS.find((x) => x.k === k);
      $('#txHint').textContent = t ? t.hint : '';
    }

    function syncSizes() {
      $('#bodySizeChips').innerHTML = BODY_SIZES.map((n) =>
        '<button type="button" class="sz' + (n === st.bodySize ? ' on' : '') + '" data-body="' + n + '"'
        + ' aria-pressed="' + (n === st.bodySize) + '">' + n + '</button>').join('');
      $('#subSizeChips').innerHTML = SUB_SIZES.map((n) =>
        '<button type="button" class="sz' + (n === st.subSize ? ' on' : '') + '" data-sub="' + n + '"'
        + ' aria-pressed="' + (n === st.subSize) + '">' + n + '</button>').join('');
    }

    function current() {
      return build(srcEl.value, {
        theme: resolveTheme(st), auto: st.auto,
        greetOn: st.greetOn, greet: st.greet,
        closeOn: st.closeOn, close: st.close
      });
    }

    function render() {
      const b = resolveTheme(st);
      const out = current();
      const src = srcEl.value;
      if (!src.trim()) {
        previewEl.innerHTML = '<div class="empty">원고를 붙여넣으면 여기에 <b>' + esc(b.name) + '</b> 서식으로 바로 보여요.<br>샘플 버튼으로 한 번 확인해 보세요.</div>';
        countEl.textContent = '0자';
      } else {
        previewEl.innerHTML = out.html;
        const nsp = out.text.replace(/\s/g, '').length;
        countEl.textContent = nsp.toLocaleString('ko-KR') + '자 (공백 제외)';
      }
      $('#prevMeta').textContent = b.name + ' 서식';
      $('#btnClear').classList.toggle('hidden', !src.trim());
      renderRules();
    }

    function refreshAll() { syncColors(); syncSizes(); renderPicks(); render(); }

    function setColor(k, v) {
      if (v) { if (!colorSet(k, v)) return; } else colorReset(k);
      syncColors(); render(); save();
    }

    /* ── 입력 이벤트 ── */
    let inputTimer = 0;
    srcEl.addEventListener('input', () => {
      st.text = srcEl.value;
      clearTimeout(inputTimer);
      inputTimer = setTimeout(() => { render(); save(); }, 180);
    });

    /* ── 툴바 ── */
    const lastSel = { start: 0, end: 0 };
    function rememberSel() {
      const s = srcEl.selectionStart;
      const e = srcEl.selectionEnd;
      if (typeof s === 'number' && typeof e === 'number') { lastSel.start = s; lastSel.end = e; }
    }
    ['select', 'keyup', 'mouseup', 'touchend', 'click', 'input', 'blur'].forEach((ev) =>
      srcEl.addEventListener(ev, rememberSel));

    function selection() {
      const active = document.activeElement === srcEl;
      const s = srcEl.selectionStart;
      const e = srcEl.selectionEnd;
      if (active && typeof s === 'number' && typeof e === 'number') return [s, e];
      // 포커스를 잃었으면 마지막으로 기억한 선택을 쓴다(모바일에서 선택이 풀리는 경우 대비)
      if (typeof s === 'number' && typeof e === 'number' && (s !== 0 || e !== 0)) return [s, e];
      return [lastSel.start, lastSel.end];
    }

    function applyResult(res, msg) {
      srcEl.value = res.value;
      st.text = res.value;
      srcEl.focus({ preventScroll: true });
      try { srcEl.setSelectionRange(res.start, res.end); } catch (e) { /* noop */ }
      lastSel.start = res.start; lastSel.end = res.end;
      render(); save();
      if (msg) toast(msg);
    }

    function runTool(act) {
      const text = srcEl.value;
      const sel = selection();
      const s = sel[0]; const e = sel[1];
      if (act === 'sample') { srcEl.value = sampleText(); st.text = srcEl.value; srcEl.focus(); render(); save(); return; }
      if (!text.trim()) { toast('원고를 먼저 붙여넣어 주세요'); srcEl.focus(); return; }

      if (act === 'hl') applyResult(applyWrap(text, s, e, '=='), '형광펜을 칠했어요');
      else if (act === 'bold') applyResult(applyWrap(text, s, e, '**'), '굵게 했어요');
      else if (act === 'sub') applyResult(applyHeading(text, s, e), '소제목으로 바꿨어요');
      else if (act === 'quote') applyResult(applyLinePrefix(text, s, e, '> ', true), '인용구로 바꿨어요');
      else if (act === 'hr') applyResult(insertHr(text, s, e), '구분선을 넣었어요');
      else if (act === 'table') applyResult(insertTable(text, s, e), '표를 넣었어요 · 칸을 채워 보세요');
    }

    let pointerHandled = 0;
    const toolbar = $('#toolbar');
    toolbar.addEventListener('pointerdown', (ev) => {
      const btn = ev.target.closest('[data-act]');
      if (!btn) return;
      ev.preventDefault();                       // 선택 유지 · 모바일 키보드 유지
      pointerHandled = Date.now();
      runTool(btn.dataset.act);
    });
    toolbar.addEventListener('click', (ev) => {
      const btn = ev.target.closest('[data-act]');
      if (!btn) return;
      if (Date.now() - pointerHandled < 700) return;   // pointer 로 이미 처리됨
      runTool(btn.dataset.act);
    });

    /* ── 테마 · 색 · 크기 ── */
    $('#themePicks').addEventListener('click', (ev) => {
      const c = ev.target.closest('[data-theme]');
      if (!c) return;
      st.themeId = c.dataset.theme;
      renderPicks(); syncColors(); render(); save();
    });
    $('#hlSw').addEventListener('click', (ev) => {
      const c = ev.target.closest('[data-c]');
      if (c) setColor('hl', c.dataset.c);
    });
    $('#hlPick').addEventListener('input', (ev) => setColor('hl', ev.target.value));
    $('#hlReset').addEventListener('click', () => setColor('hl', ''));
    $('#txTgt').addEventListener('click', (ev) => {
      const c = ev.target.closest('[data-tt]');
      if (!c) return;
      st.txTarget = c.dataset.tt;
      syncColors();
    });
    $('#txSw').addEventListener('click', (ev) => {
      const c = ev.target.closest('[data-c]');
      if (c) setColor(st.txTarget, c.dataset.c);
    });
    $('#txPick').addEventListener('input', (ev) => setColor(st.txTarget, ev.target.value));
    $('#txReset').addEventListener('click', () => setColor(st.txTarget, ''));
    $('#bodySizeChips').addEventListener('click', (ev) => {
      const c = ev.target.closest('[data-body]');
      if (!c) return;
      st.bodySize = Number(c.dataset.body);
      syncSizes(); render(); save();
    });
    $('#subSizeChips').addEventListener('click', (ev) => {
      const c = ev.target.closest('[data-sub]');
      if (!c) return;
      st.subSize = Number(c.dataset.sub);
      syncSizes(); render(); save();
    });

    /* ── 도구 ── */
    $('#ftAuto').addEventListener('change', (ev) => { st.auto = ev.target.checked; render(); save(); });
    $('#btnTidy').addEventListener('click', () => {
      if (!srcEl.value.trim()) { toast('원고를 먼저 붙여넣어 주세요'); return; }
      const v = tidy(srcEl.value);
      if (v === srcEl.value) { toast('빈 줄이 이미 깔끔해요'); return; }
      srcEl.value = v; st.text = v; render(); save(); toast('연속 빈 줄을 한 줄로 정리했어요');
    });
    $('#btnHeads').addEventListener('click', () => {
      if (!srcEl.value.trim()) { toast('원고를 먼저 붙여넣어 주세요'); return; }
      const v = addBlank(srcEl.value);
      if (v === srcEl.value) { toast('소제목 앞뒤 빈 줄이 이미 맞아요'); return; }
      srcEl.value = v; st.text = v; render(); save(); toast('소제목 앞뒤에 빈 줄을 넣었어요');
    });
    $('#btnSample').addEventListener('click', () => {
      srcEl.value = sampleText(); st.text = srcEl.value; srcEl.focus(); render(); save();
      toast('샘플 원고를 넣었어요');
    });
    $('#btnClear').addEventListener('click', () => {
      srcEl.value = ''; st.text = ''; render(); save();
    });

    /* ── 첫인사 · 끝인사 ── */
    const greetOn = $('#greetOn');
    const closeOn = $('#closeOn');
    const greetText = $('#greetText');
    const closeText = $('#closeText');
    greetOn.checked = st.greetOn;
    closeOn.checked = st.closeOn;
    greetText.value = st.greet;
    closeText.value = st.close;
    greetText.disabled = !st.greetOn;
    closeText.disabled = !st.closeOn;
    greetOn.addEventListener('change', (ev) => {
      st.greetOn = ev.target.checked;
      greetText.disabled = !st.greetOn;
      render(); save();
    });
    closeOn.addEventListener('change', (ev) => {
      st.closeOn = ev.target.checked;
      closeText.disabled = !st.closeOn;
      render(); save();
    });
    let endTimer = 0;
    greetText.addEventListener('input', (ev) => {
      st.greet = ev.target.value;
      clearTimeout(endTimer); endTimer = setTimeout(() => { render(); save(); }, 200);
    });
    closeText.addEventListener('input', (ev) => {
      st.close = ev.target.value;
      clearTimeout(endTimer); endTimer = setTimeout(() => { render(); save(); }, 200);
    });

    /* ── 복사 ── */
    function legacyCopy(html, text) {
      try {
        const host = document.createElement('div');
        host.contentEditable = 'true';
        host.setAttribute('aria-hidden', 'true');
        host.style.cssText = 'position:fixed;left:0;top:0;width:10px;height:10px;overflow:hidden;opacity:0;z-index:-1;';
        host.innerHTML = html;
        document.body.appendChild(host);
        const sel = window.getSelection();
        const range = document.createRange();
        range.selectNodeContents(host);
        sel.removeAllRanges();
        sel.addRange(range);
        const ok = document.execCommand('copy');
        sel.removeAllRanges();
        document.body.removeChild(host);
        if (ok) return Promise.resolve(true);
      } catch (e) { /* 아래 평문 복사로 */ }
      return copyText(text);
    }
    function copyText(text) {
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          return navigator.clipboard.writeText(text).then(() => true, () => false);
        }
      } catch (e) { /* noop */ }
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0;';
        document.body.appendChild(ta);
        ta.select();
        const ok = document.execCommand('copy');
        document.body.removeChild(ta);
        return Promise.resolve(ok);
      } catch (e) { return Promise.resolve(false); }
    }

    $('#btnCopy').addEventListener('click', () => {
      const out = current();
      if (!out.html) { toast('원고를 먼저 붙여넣어 주세요'); return; }
      let p = null;
      if (window.isSecureContext && navigator.clipboard && window.ClipboardItem) {
        try {
          const item = new ClipboardItem({
            'text/html': new Blob([out.html], { type: 'text/html' }),
            'text/plain': new Blob([out.text], { type: 'text/plain' })
          });
          p = navigator.clipboard.write([item]).then(() => true, () => false);
        } catch (e) { p = null; }
      }
      Promise.resolve(p).then((ok) => (ok ? true : legacyCopy(out.html, out.text))).then((ok) => {
        if (ok) toast('서식째 복사했어요 · 에디터에 붙여넣기 ✨');
        else toast('복사가 막혔어요 · 미리보기를 길게 눌러 전체 복사해 주세요');
      });
    });

    $('#btnSelect').addEventListener('click', () => {
      try {
        const r = document.createRange();
        r.selectNodeContents(previewEl);
        const s = window.getSelection();
        s.removeAllRanges();
        if (r.toString().trim()) s.addRange(r);
        toast('전체 선택했어요 · 꾹 눌러 복사해 주세요');
      } catch (e) { toast('선택이 막혀 있어요'); }
    });

    $('#btnHtml').addEventListener('click', () => {
      const out = current();
      if (!out.html) { toast('원고를 먼저 붙여넣어 주세요'); return; }
      copyText(out.html).then((ok) => {
        toast(ok ? 'HTML 소스를 복사했어요 · 에디터 HTML 모드에 붙여넣기' : '복사가 막혔어요');
      });
    });

    /* ── 시작 ── */
    srcEl.value = st.text || '';
    $('#ftAuto').checked = st.auto;
    refreshAll();
  }

  function sampleText() {
    return [
      '# 블로그 글 제목을 여기에 씁니다',
      '',
      '> 읽는 사람이 첫 문단에서 멈추도록, 두 줄짜리 인용구 훅을 넣어 보세요.',
      '',
      '## 소제목은 이렇게',
      '',
      '본문 문장입니다. **중요한 단어**는 굵게, ==핵심 문장==은 형광펜으로 칠해집니다.',
      '',
      '- 첫 번째 항목',
      '- 두 번째 항목',
      '- 세 번째 항목',
      '',
      '## 표와 구분선도 됩니다',
      '',
      '| 구분 | 내용 |',
      '| --- | --- |',
      '| 형광펜 | 핵심 문장 강조 |',
      '| 표 | 테두리·머리글 색까지 그대로 |',
      '',
      '---',
      '',
      '마지막 문단입니다. [링크](https://www.naver.com)도 이렇게 넣을 수 있어요.'
    ].join('\n');
  }

  /* ───────────────────── 내보내기 / 부팅 ───────────────────── */
  const API = {
    THEMES: THEMES,
    HL_PALETTE: HL_PALETTE,
    TX_PALETTE: TX_PALETTE,
    BODY_SIZES: BODY_SIZES,
    SUB_SIZES: SUB_SIZES,
    resolveTheme: resolveTheme,
    tidy: tidy,
    addBlank: addBlank,
    parse: parseBlocks,
    build: build,
    blocksHtml: blocksHtml,
    blocksPlain: blocksPlain,
    sampleText: sampleText,
    applyWrap: applyWrap,
    applyLinePrefix: applyLinePrefix,
    applyHeading: applyHeading,
    insertHr: insertHr,
    insertTable: insertTable
  };

  if (typeof module === 'object' && module.exports) module.exports = API;
  if (typeof window !== 'undefined') {
    window.YBF = API;
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', initUI);
    } else {
      initUI();
    }
  }
})();
