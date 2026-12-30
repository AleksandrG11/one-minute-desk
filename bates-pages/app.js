(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const { PDFDocument, PDFName, PDFDict, StandardFonts, degrees } = PDFLib;
  const key = PDFName.of;
  const corners = { 'Bottom right': 'br', 'Bottom left': 'bl', 'Top right': 'tr', 'Top left': 'tl' };
  const columns = ['File', 'Pages', 'First', 'Last', 'Prefix', 'Digits', 'Start'];
  const maxNumber = 999999999;
  const prefixOK = value => /^[\x20-\x7e]{0,32}$/.test(value);
  const label = (prefix, width, number) => prefix + String(number).padStart(width, '0');
  const safeName = name => name.replace(/[\x00-\x1f\x7f-\x9f\u2028-\u202e\u2066-\u2069\ufeff]/g, ' ').trim() || 'Document.pdf';
  const check = (test, message) => { if (!test) throw new Error(message); };
  const elem = (tag, text) => {
    const el = document.createElement(tag);
    el.textContent = text;
    return el;
  };
  let files = [], log = null, logError = '', readingLog = false, logToken = 0;
  let revision = 0, urls = [], plan = null, metrics, rejectedBatch = false;

  function integer(id, name, min, max) {
    const value = $(id).value.trim();
    check(/^\d+$/.test(value) && +value >= min && +value <= max, name + ' must be a whole number from ' + min + ' to ' + max + '.');
    return Number(value);
  }

  // A leading apostrophe protects spreadsheet users. Escape literal apostrophes too
  // so a prefix round-trips even when it begins with a formula character.
  function encode(value) {
    let s = String(value);
    if (/^\s*['=+@-]/.test(s)) s = "'" + s;
    return '"' + s.replace(/"/g, '""') + '"';
  }
  function csv(rows) {
    return '\ufeff' + [columns, ...rows].map(row => row.map(encode).join(',')).join('\r\n') + '\r\n';
  }
  function readLog(text) {
    const message = 'Choose an unchanged Folio Register CSV index.';
    const lines = text.replace(/^\ufeff/, '').trimEnd().split(/\r\n|\n|\r/);
    check(lines.length >= 2 && lines.length <= 21, message);
    const rows = lines.map(line => {
      const cells = [];
      const cell = /(?:"((?:[^"]|"")*)"|([^",]*)),/gy;
      const source = line + ',';
      while (cell.lastIndex < source.length) {
        const match = cell.exec(source);
        check(match && cells.length < columns.length, message);
        cells.push((match[1] ?? match[2]).replace(/""/g, '"').replace(/^'(?=\s*['=+@-])/, ''));
      }
      check(cells.length === columns.length, message);
      return cells;
    });
    check(rows.shift().every((v, i) => v === columns[i]), message);
    const [, , , , prefix, digits, start] = rows[0];
    check(prefixOK(prefix) && prefix.trim() === prefix && /^([1-9]|10)$/.test(digits) &&
      /^\d+$/.test(start) && +start <= maxNumber, message);
    let next = Number(start);
    for (const [name, count, from, to, p, d, n] of rows) {
      check(name && /^[1-9]\d{0,2}$/.test(count) && p === prefix && d === digits && n === String(next), message);
      check(from === label(prefix, +digits, next), message);
      next += Number(count);
      check(to === label(prefix, +digits, next - 1) && next - Number(start) <= 500, message);
    }
    check(next <= maxNumber, 'No numbers remain in this range. Remove the CSV and start a new prefix.');
    return { prefix, digits, next };
  }

  function rejectInteractive(pdf, name) {
    const warning = name + ' contains forms or signatures. Choose an unsigned, flat PDF.';
    check(!pdf.catalog.has(key('AcroForm')) && !pdf.catalog.has(key('Perms')), warning);
    for (const [, obj] of pdf.context.enumerateIndirectObjects()) {
      if (!(obj instanceof PDFDict)) continue;
      check(!obj.has(key('ByteRange')) && obj.get(key('Type')) !== key('Sig') &&
        obj.get(key('FT')) !== key('Sig') && obj.get(key('Subtype')) !== key('Widget'), warning);
    }
  }
  async function example() {
    const pdf = await PDFDocument.create();
    for (let i = 1; i <= 3; i++) {
      const page = pdf.addPage(i === 2 ? [792, 612] : [612, 792]);
      page.drawText('Exhibit A', { x: 52, y: page.getHeight() - 82, size: 24 });
      page.drawText('Sample document  /  Page ' + i + ' of 3', { x: 52, y: page.getHeight() - 110, size: 12 });
    }
    return pdf;
  }
  async function inspect(entry) {
    try {
      let pdf;
      if (entry.sample) pdf = await example();
      else {
        const bytes = await entry.file.arrayBuffer();
        if (!files.includes(entry)) return;
        pdf = await PDFDocument.load(bytes, { updateMetadata: false });
      }
      if (!files.includes(entry)) return;
      const error = 'Cannot read ' + entry.name + '. Choose a valid, unencrypted PDF.';
      check(!pdf.isEncrypted, error);
      rejectInteractive(pdf, entry.name);
      check(pdf.getPageCount() > 0 && pdf.getPageCount() <= 500, 'Use 1–500 pages total.');
      const pages = pdf.getPages();
      check(pages.length === pdf.getPageCount(), error);
      Object.assign(entry, { pdf, pages });
    } catch (e) {
      if (!files.includes(entry)) return;
      entry.error = e.message?.includes('contains forms or signatures') || e.message === 'Use 1–500 pages total.'
        ? e.message : 'Cannot read ' + entry.name + '. Choose a valid, unencrypted PDF.';
    }
    refresh();
  }

  // Calculate in visible, upright coordinates. PDF /Rotate is clockwise,
  // so undo it for the baseline origin and counter-rotate the glyphs.
  function position(page, text, corner, size, inset, name) {
    const a = page.getCropBox(), b = page.getMediaBox();
    const x = Math.max(a.x, b.x), y = Math.max(a.y, b.y);
    const w = Math.min(a.x + a.width, b.x + b.width) - x;
    const h = Math.min(a.y + a.height, b.y + b.height) - y;
    const angle = (page.getRotation().angle % 360 + 360) % 360;
    const unit = page.node.lookup(key('UserUnit'))?.asNumber() ?? 1;
    check(angle % 90 === 0 && w > 0 && h > 0 && unit > 0 && [x, y, w, h, unit].every(Number.isFinite),
      'Check the crop area and page rotation in ' + name + '.');
    size /= unit;
    inset /= unit;
    const width = angle % 180 ? h : w, height = angle % 180 ? w : h;
    const tw = metrics.widthOfTextAtSize(text, size), th = metrics.heightAtSize(size);
    const ascent = metrics.heightAtSize(size, { descender: false });
    check(width > tw + 2 * inset && height > size + 2 * inset, 'Label does not fit ' + name + '. Reduce prefix, type size or inset.');
    const u = corner.endsWith('r') ? width - inset - tw : inset;
    const v = corner.startsWith('t') ? height - inset - ascent : inset + th - ascent;
    const [dx, dy] = { 0: [u, v], 90: [w - v, u], 180: [w - u, h - v], 270: [v, h - u] }[angle];
    return { text, options: { x: x + dx, y: y + dy, size, rotate: degrees(angle) } };
  }

  function ordered() {
    const choice = $('order').value;
    const list = files.slice();
    if (choice !== 'As picked') {
      const direction = choice === 'Filename A–Z' ? 1 : -1;
      list.sort((a, b) => direction * a.name.localeCompare(b.name, 'en', { numeric: true }));
    }
    return list;
  }
  function queue(list) {
    $('queue').replaceChildren();
    list.forEach((entry, i) => {
      const row = document.createElement('div');
      row.className = 'file-row';
      row.append(elem('span', entry.name));
      for (const [offset, symbol, title] of [[-1, '↑', 'Move up'], [1, '↓', 'Move down'], [0, '×', 'Remove']]) {
        const button = elem('button', symbol);
        button.type = 'button';
        button.title = title;
        button.setAttribute('aria-label', title + ' ' + entry.name);
        button.disabled = !list[i + offset];
        button.onclick = () => {
          if (offset) {
            files = list.slice();
            [files[i], files[i + offset]] = [files[i + offset], files[i]];
            $('order').value = 'As picked';
          } else files = files.filter(f => f !== entry);
          refresh();
        };
        row.append(button);
      }
      $('queue').append(row);
    });
  }
  function showIndex(rows) {
    const table = document.createElement('table');
    const head = table.createTHead().insertRow();
    columns.slice(0, 4).forEach(name => head.append(elem('th', name)));
    const body = table.createTBody();
    for (const values of rows) {
      const row = body.insertRow();
      values.slice(0, 4).forEach(value => row.append(elem('td', value)));
    }
    $('index').replaceChildren(table);
  }
  function invalidate() {
    revision++;
    plan = null;
    urls.forEach(url => URL.revokeObjectURL(url));
    urls = [];
    $('export').replaceChildren();
    $('stamp').disabled = true;
    $('error').textContent = '';
  }
  function report(message) {
    $('error').textContent = message;
    $('status').textContent = 'Check input';
  }
  function refresh() {
    invalidate();
    const list = ordered();
    queue(list);
    $('removePrevious').hidden = !(log || logError || readingLog);
    $('history').textContent = readingLog ? 'Reading index…' : logError ? 'Index not applied' : log
      ? log.name + ' · Last ' + label(log.prefix, log.digits, log.next - 1) : '';
    $('paperTitle').textContent = list.length ? list[0].name.replace(/\.pdf$/i, '') : 'No document';
    $('stampText').textContent = '';
    $('sheet').dataset.corner = corners[$('corner').value];
    $('index').replaceChildren();
    if (rejectedBatch) {
      report('No new files added. Maximum 20 PDFs and 40 MB total. Choose a smaller batch.');
      if (list.length) {
        const keep = elem('button', 'Use only the listed PDFs');
        keep.type = 'button';
        keep.onclick = () => { rejectedBatch = false; refresh(); };
        $('error').append(' ', keep);
      }
      return;
    }
    if (logError) return report(logError);
    if (!list.length) {
      $('status').textContent = 'Add PDFs';
      return;
    }
    const bad = list.find(entry => entry.error);
    if (bad) return report(bad.error);
    if (!metrics || readingLog || list.some(entry => !entry.pdf)) {
      $('status').textContent = 'Reading…';
      return;
    }
    try {
      const prefix = $('prefix').value.trim();
      check(prefixOK(prefix), 'Use up to 32 printable ASCII characters in the prefix.');
      const first = integer('first', 'Start number', 0, maxNumber);
      const digits = integer('digits', 'Digits', 1, 10);
      const size = integer('size', 'Type size', 6, 24);
      const inset = integer('inset', 'Inset', 5, 140);
      const corner = corners[$('corner').value];
      check(corner, 'Choose a stamp corner.');
      if (log) {
        check(log.prefix === prefix && +log.digits === digits, 'Keep the previous prefix and digit width, or remove the index.');
        check(first >= log.next, 'Avoid overlapping the previous run. Start at ' + log.next + ' or higher.');
      }
      const count = list.reduce((total, f) => total + f.pages.length, 0);
      check(count <= 500, 'Use 1–500 pages total.');
      check(first + count - 1 <= maxNumber, 'This batch would exceed ' + maxNumber +
        '. Reduce the page count or choose a lower available start number.');
      const format = n => label(prefix, digits, n);
      const rows = [], marks = [];
      let number = first;
      for (const file of list) {
        const start = number;
        for (const page of file.pages) marks.push(position(page, format(number++), corner, size, inset, file.name));
        rows.push([file.name, file.pages.length, format(start), format(number - 1), prefix, digits, start]);
      }
      plan = { list, rows, marks, next: number <= maxNumber ? format(number) : null };
      $('stampText').textContent = format(first);
      showIndex(rows);
      $('status').textContent = (list[0].sample ? 'Sample · ' : '') + count + (count === 1 ? ' page' : ' pages');
      $('stamp').disabled = false;
    } catch (err) {
      report(err.message);
    }
  }

  function download(title, name, data, type) {
    const a = elem('a', title);
    a.href = URL.createObjectURL(new Blob([data], { type }));
    urls.push(a.href);
    a.download = name;
    a.className = 'download';
    $('export').append(a);
  }
  $('editor').onsubmit = async event => {
    event.preventDefault();
    if (!plan || $('stamp').disabled) return;
    const { list, rows, marks, next } = plan;
    invalidate();
    const ticket = revision;
    $('status').textContent = 'Stamping…';
    try {
      const out = await PDFDocument.create();
      const font = await out.embedFont(StandardFonts.Helvetica);
      let i = 0;
      for (const entry of list) {
        if (revision !== ticket) return;
        const pages = await out.copyPages(entry.pdf, entry.pdf.getPageIndices());
        for (const page of pages) {
          if (revision !== ticket) return;
          const { text, options } = marks[i++];
          out.addPage(page);
          page.drawText(text, { ...options, font });
          if (i % 25 === 0) await new Promise(resolve => setTimeout(resolve, 0));
        }
      }
      if (revision !== ticket) return;
      const pdf = await out.save();
      if (revision !== ticket) return;
      download('Download PDF', 'stamped.pdf', pdf, 'application/pdf');
      download('Download CSV', 'bates-index.csv', csv(rows), 'text/csv;charset=utf-8');
      $('export').append(elem('p', next === null ? 'Range exhausted. Use a new prefix for the next batch.' : 'Next number: ' + next));
      const trial = list[0].sample;
      const step = elem('button', trial ? 'Number my own PDFs' : 'Choose the next batch');
      step.type = 'button';
      step.className = 'outline';
      step.id = 'nextBatch';
      if (trial || next !== null) {
        const detail = trial ? 'Replace the example with your files. Keep the same stamp settings.' :
          'Save both downloads first. Choosing new PDFs replaces this batch and continues at ' + next + '.';
        $('export').append(elem('p', detail), step);
        step.onclick = () => {
          const picker = document.createElement('input');
          picker.type = 'file';
          picker.multiple = true;
          picker.accept = '.pdf,application/pdf';
          picker.onchange = () => {
            const pending = Array.from(picker.files);
            if (revision !== ticket || !pending.length) return;
            if (pending.length > 20 || pending.reduce((n, file) => n + file.size, 0) > 40000000) {
              step.previousSibling.textContent = 'Nothing replaced. Choose up to 20 files, 40 MB combined.';
              return;
            }
            if (!trial) {
              clearLog();
              log = { ...readLog(csv(rows)), name: 'Previous batch' };
              $('first').value = log.next;
              $('continued').open = true;
            }
            files = [];
            add(pending);
            $('drop').scrollIntoView({block:'start'});
            $('drop').querySelector('button').focus({preventScroll:true});
          };
          picker.click();
        };
      }
      $('status').textContent = 'Stamped';
      plan = { list, rows, marks, next };
      $('stamp').disabled = false;
    } catch {
      if (revision !== ticket) return;
      refresh();
      report('Could not stamp this set. Check the source PDFs and try again.');
    }
  };

  function add(incoming) {
    if (!incoming.length) return;
    const existing = files.filter(f => !f.sample);
    const all = [...existing.map(f => f.file), ...incoming];
    files = existing;
    rejectedBatch = all.length > 20 || all.reduce((sum, f) => sum + f.size, 0) > 40000000;
    if (rejectedBatch) return refresh();
    const entries = incoming.map(file => ({ file, name: safeName(file.name) }));
    files.push(...entries);
    refresh();
    entries.forEach(inspect);
  }
  $('docs').onchange = e => {
    const list = Array.from(e.target.files);
    e.target.value = '';
    add(list);
  };
  const drop = $('drop');
  drop.ondragover = e => { e.preventDefault(); drop.classList.add('drag'); };
  drop.ondragleave = () => drop.classList.remove('drag');
  drop.ondrop = e => {
    e.preventDefault();
    drop.classList.remove('drag');
    add(Array.from(e.dataTransfer.files));
  };
  drop.addEventListener('click', e => {
    if (!e.target.closest('label,input,a') && !drop.closest('label')) {
      e.preventDefault();
      $('docs').click();
    }
  });
  function clearLog() {
    logToken++;
    log = null;
    logError = '';
    readingLog = false;
    $('previous').value = '';
  }
  $('previous').onchange = async e => {
    const file = e.target.files[0];
    if (!file) return;
    clearLog();
    const ticket = logToken;
    readingLog = true;
    refresh();
    try {
      check(file.size <= 2000000, 'Choose a Folio Register CSV under 2 MB.');
      const text = await file.text();
      if (ticket !== logToken) return;
      log = { ...readLog(text), name: safeName(file.name) };
      $('prefix').value = log.prefix;
      $('digits').value = log.digits;
      $('first').value = log.next;
    } catch (err) {
      if (ticket !== logToken) return;
      logError = err.message;
    }
    readingLog = false;
    refresh();
  };
  $('removePrevious').onclick = e => { e.preventDefault(); clearLog(); refresh(); };
  for (const id of ['prefix', 'first', 'digits', 'corner', 'order', 'size', 'inset']) {
    $(id).oninput = $(id).onchange = refresh;
  }
  function reset(sample, initial = false) {
    $('editor').reset();
    rejectedBatch = false;
    clearLog();
    if (initial) {
      const params = new URLSearchParams(location.search);
      const start = params.get('start');
      if (start !== null) $('first').value = /^\d+$/.test(start) && +start <= maxNumber ? String(Number(start)) : '';
      if (params.has('prefix') && prefixOK(params.get('prefix'))) $('prefix').value = params.get('prefix');
    }
    files = sample ? [{ sample: true, name: 'Exhibit A.pdf' }] : [];
    refresh();
    if (sample) inspect(files[0]);
  }
  $('demo').onclick = e => { e.preventDefault(); reset(true); };
  $('clear').onclick = e => { e.preventDefault(); reset(false); };
  reset(true, true);
  PDFDocument.create().then(pdf => pdf.embedFont(StandardFonts.Helvetica)).then(font => {
    metrics = font;
    refresh();
  }).catch(() => report('Could not load PDF fonts. Reload this page.'));
})();
