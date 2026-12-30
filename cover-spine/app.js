(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const trims = ['5x8', '5.06x7.81', '5.25x8', '5.5x8.5', '6x9'];
  // Inches per printed page, minimum and maximum for the five trims above.
  const stocks = {
    white: [.002252, 24, 828], cream: [.0025, 24, 776],
    standard: [.002252, 72, 600], premium: [.002347, 24, 828]
  };
  const round = v => +v.toFixed(6);
  const measure = (points, unit) => unit === 'mm'
    ? +((points / 72) * 25.4).toFixed(4) + ' mm'
    : round(points / 72) + ' in';
  const size = (w, h, u) => measure(w, u) + ' × ' + measure(h, u);
  const hasPDF = !!window.PDFLib?.PDFDocument;
  const neutral = $('verdict').textContent;
  let book = null, proof = null, revision = 0, working = false;

  function calculate() {
    const trim = $('trim').value, ink = $('ink').value;
    if (!trims.includes(trim) || !Object.hasOwn(stocks, ink)) {
      throw Error('Choose a listed trim size and paper type.');
    }
    const [caliper, min, max] = stocks[ink];
    Object.assign($('pages'), {min, max, step: 1});
    const raw = $('pages').value.trim(), pages = Number(raw);
    if (!/^\d+$/.test(raw) || !Number.isInteger(pages) || pages < min || pages > max) {
      throw Error('Enter a whole number from ' + min + ' to ' + max + ' pages for this paper.');
    }
    const count = pages + pages % 2;
    // The preview, exported template, and proof share a single geometry in PDF points.
    const [w, h] = trim.split('x').map(n => round(Number(n) * 72));
    const bleed = 9, spine = round(count * caliper * 72), left = bleed + w;
    const right = round(left + spine), width = round(right + left), height = round(h + bleed * 2);
    return {trim, ink, pages, count, w, h, bleed, spine, left, right, width, height,
      unit: $('units').value === 'mm' ? 'mm' : 'in', safe: $('safe').checked,
      name: 'verso-' + trim + '-' + ink + '-' + count};
  }

  // All geometry is symmetric top to bottom. SVG and PDF share guide positions.
  function guides(b) {
    const {width: W, height: H, bleed: d, left, right, w, h, spine} = b;
    const marks = [
      [d, d, W - 2 * d, h, '#ce602f', 1.3, []],
      [left, 0, 0, H, '#bb5023', 1.6, []], [right, 0, 0, H, '#bb5023', 1.6, []]
    ];
    if (b.safe) {
      for (const start of [d, right]) {
        marks.push([start + 9, d + 9, w - 18, h - 18, '#dc8556', 1.2, [6, 5]]);
      }
      if (b.count >= 80) marks.push([left + 4.5, d + 9, spine - 9, h - 18, '#a6451e', 1, [4, 4]]);
    }
    return marks;
  }

  function svg(b) {
    const {width: W, height: H, bleed: d, left, right, w, h} = b;
    const marks = guides(b).map(([x,y,a,c,color,t,dash]) => {
      const stroke = ' fill="none" stroke="' + color + '" stroke-width="' + t + '"' +
        (dash.length ? ' stroke-dasharray="' + dash.join(' ') + '"' : '');
      return a === 0
        ? '<path d="M' + x + ' 0V' + H + '"' + stroke + '/>'
        : '<rect x="' + x + '" y="' + y + '" width="' + round(a) + '" height="' + c + '"' + stroke + '/>';
    }).join('');
    const panels = [d, right].map((x,i) =>
      '<rect x="' + x + '" y="' + d + '" width="' + w + '" height="' + h + '" fill="#fffdf6"/>' +
      '<text x="' + round(x + w / 2) + '" y="' + (H / 2 + 15) +
      '" font-family="Georgia, serif" font-size="52" font-style="italic" text-anchor="middle" fill="#482f23">' +
      (i ? 'Front' : 'Back') + '</text>').join('');
    return '<svg xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Paperback layout guide, back on the left and front on the right" width="' +
      round(W / 72) + 'in" height="' + round(H / 72) + 'in" viewBox="0 0 ' + W + ' ' + H + '">' +
      '<title>Layout guide only. Remove all guides before submission.</title>' +
      '<rect width="' + W + '" height="' + H + '" fill="#ffddc1"/>' +
      '<rect x="' + left + '" y="' + d + '" width="' + b.spine + '" height="' + h +
      '" fill="#ffc49b"/>' + panels + marks + '</svg>';
  }

  function message(text = '') {
    $('notice').textContent = text;
    $('notice').hidden = !text;
  }
  function update() {
    message();
    try {
      book = calculate();
      const b = book, show = n => measure(n, b.unit);
      const interior = $('ink').selectedOptions[0].textContent;
      const pages = b.count + ' printed pages' + (b.count === b.pages ? '' : ' (rounded up from ' + b.pages + ')');
      $('checkSettings').textContent = [b.trim.replace('x', ' × ') + ' in', interior, pages].join(' · ');
      $('checkSize').textContent = 'Expected size including bleed is ' + size(b.width, b.height, b.unit) + '.';
      const stats = [['Cover width',b.width], ['Cover height',b.height], ['Spine',b.spine]];
      const tip = (b.pages !== b.count ? 'Rounded up to ' + b.count + ' printed pages. ' : '') +
        'Includes ' + show(b.bleed) + ' bleed on all outer edges. ' +
        (b.count < 80 ? 'Leave the spine blank.' : 'Keep spine text ' + show(4.5) + ' inside each fold.') +
        ' Remove guides before submission.';
      $('result').innerHTML = '<div class="art">' + svg(b) + '</div><div class="metrics">' +
        stats.map(([label,n]) => '<div><span>' + label + '</span><strong>' + show(n) + '</strong></div>').join('') +
        '</div><p class="tip">' + tip + '</p>';
    } catch (err) {
      book = null;
      $('checkSettings').textContent = err.message;
      $('checkSize').textContent = '';
      $('result').innerHTML = '';
      message(err.message);
    }
    $('save').disabled = $('print').disabled = !book;
    $('pages').setAttribute('aria-invalid', String(!book));
    compare();
  }

  function compare() {
    $('pdf').disabled = !book || !hasPDF || working;
    $('overlay').disabled = true;
    $('clearproof').disabled = !proof;
    $('clearproof').hidden = !proof;
    let text = neutral;
    if (!hasPDF) text = 'PDF tools could not load. The SVG guide is still available.';
    else if (proof?.status) text = proof.status;
    else if (proof && !book) text = 'Correct the book details to compare this PDF.';
    else if (proof && book) {
      const {width, height} = proof;
      const actual = size(width, height, book.unit);
      const needed = size(book.width, book.height, book.unit);
      // Tolerate serialization rounding, never silently resize the uploaded artwork.
      const matches = Math.abs(width - book.width) <= .01 && Math.abs(height - book.height) <= .01;
      $('overlay').disabled = !matches || working;
      text = matches
        ? 'Size matches (' + actual + '). Dimensions only. The marked copy is for review only.'
        : 'Size mismatch. PDF measures ' + actual + '. Expected ' + needed + ' including bleed.';
    }
    $('verdict').textContent = text;
  }

  function clearProof() {
    revision++;
    proof = null;
    $('proof').value = '';
    compare();
  }
  async function inspect() {
    const file = $('proof').files[0];
    if (!file) return clearProof();
    const ticket = ++revision;
    proof = {status: 'Checking the PDF on this device…'};
    compare();
    try {
      const data = await file.arrayBuffer();
      if (ticket !== revision) return;
      const doc = await PDFLib.PDFDocument.load(data, {updateMetadata: false});
      if (ticket !== revision) return;
      if (doc.getPageCount() !== 1) {
        proof = {status: 'Choose a one-page PDF containing the back, spine and front together.'};
      } else {
        const page = doc.getPage(0), media = page.getMediaBox(), crop = page.getCropBox();
        const angle = (page.getRotation().angle % 360 + 360) % 360;
        const scale = page.node.lookup(PDFLib.PDFName.of('UserUnit'))?.asNumber() ?? 1;
        const invalid = ![0,90,180,270].includes(angle) || scale !== 1 ||
          ![media.x, media.y, media.width, media.height].every(Number.isFinite) ||
          media.width <= 0 || media.height <= 0;
        if (invalid) proof = {status: 'Export the cover with standard PDF units and page rotation.'};
        else if (['x','y','width','height'].some(k => Math.abs(media[k] - crop[k]) > .01)) {
          proof = {status: 'The visible crop differs from the full PDF page. Export with the entire bleed visible.'};
        } else {
          proof = {doc, media, angle, width: angle % 180 ? media.height : media.width,
            height: angle % 180 ? media.width : media.height};
        }
      }
    } catch {
      if (ticket !== revision) return;
      proof = {status: 'Could not read this file. Choose a valid, unencrypted PDF.'};
    }
    compare();
  }

  function download(data, type, filename) {
    const link = document.createElement('a');
    const url = URL.createObjectURL(new Blob([data], {type}));
    link.href = url;
    link.download = filename;
    document.body.append(link);
    link.click();
    link.remove();
    if (filename.includes('-template.')) document.dispatchEvent(new Event('templatedownload'));
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }

  async function exportPDF(marked) {
    if (working || !book || !hasPDF || (marked && $('overlay').disabled)) return;
    const b = book, source = marked ? proof : null;
    const {width: W, height: H, bleed: d, left, right, w, h} = b;
    working = true;
    compare();
    message();
    try {
      const {PDFDocument, StandardFonts, rgb, degrees} = PDFLib;
      const doc = await PDFDocument.create(), page = doc.addPage([W, H]);
      const color = hex => rgb(...hex.slice(1).match(/../g).map(c => parseInt(c,16)/255));
      doc.setTitle('Verso Rule | ' + (marked ? 'Marked proof' : 'Cover template') + ' | For review only');
      if (source) {
        // Place only the artwork in a fresh proof. Preserve the original file and its scale.
        const original = source.doc.getPage(0);
        if (original.node.Contents()) {
          const {x, y, width, height} = source.media;
          const artwork = await doc.embedPage(original, {left:x, bottom:y, right:x+width, top:y+height});
          const a = source.angle;
          page.drawPage(artwork, {x:a >= 180 ? source.width : 0, y:a === 90 || a === 180 ? source.height : 0,
            rotate: degrees(-a)});
        }
      } else {
        const fill = (x,y,width,height,hex) => page.drawRectangle({x,y,width,height,color:color(hex)});
        fill(0,0,W,H,'#ffddc1');
        fill(left,d,b.spine,h,'#ffc49b');
        const font = await doc.embedFont(StandardFonts.TimesRomanItalic);
        for (const [x, label] of [[d,'Back'],[right,'Front']]) {
          fill(x,d,w,h,'#fffdf6');
          page.drawText(label, {x:x + (w - font.widthOfTextAtSize(label,52))/2, y:H/2-15,
            size:52, font, color:color('#482f23')});
        }
      }
      for (const [x,y,width,height,hex,t,dash] of guides(b)) {
        if (width === 0) page.drawLine({start:{x,y}, end:{x,y:height}, thickness:t, color:color(hex)});
        else page.drawRectangle({x,y,width,height,borderColor:color(hex),borderWidth:t,borderDashArray:dash});
      }
      const label = 'FOR REVIEW ONLY  /  DO NOT UPLOAD';
      const font = await doc.embedFont(StandardFonts.HelveticaBold);
      const length = font.widthOfTextAtSize(label, 7);
      page.drawRectangle({x:(W-length)/2-4,y:0,width:length+8,height:8,color:color('#fffdf6')});
      page.drawText(label, {x:(W-length)/2,y:1.6,font,size:7,color:color('#903916')});
      const bytes = await doc.save();
      if (book === b && (!source || proof === source)) {
        download(bytes, 'application/pdf', b.name + (marked ? '-review-only.pdf' : '-template.pdf'));
      }
    } catch {
      if (book === b) message('Could not create the PDF. Try a flattened, unencrypted cover or use the SVG guide.');
    } finally {
      working = false;
      compare();
    }
  }

  function defaults(query = new URLSearchParams()) {
    clearProof();
    $('trim').value = trims.includes(query.get('trim')) ? query.get('trim') : '6x9';
    $('ink').value = Object.hasOwn(stocks, query.get('ink')) ? query.get('ink') : 'cream';
    $('pages').value = query.get('pages') ?? '240';
    $('safe').checked = true;
    $('units').value = 'in';
    update();
  }
  for (const id of ['trim','ink','pages','units','safe']) {
    $(id).addEventListener('input', update);
    $(id).addEventListener('change', update);
  }
  $('pages').form?.addEventListener('submit', e => e.preventDefault());
  $('sample').onclick = $('reset').onclick = () => defaults();
  $('proof').addEventListener('change', inspect);
  $('clearproof').onclick = clearProof;
  $('save').onclick = () => {
    if (book) download(svg(book), 'image/svg+xml;charset=utf-8', book.name + '-template.svg');
  };
  $('pdf').onclick = () => exportPDF(false);
  $('overlay').onclick = () => exportPDF(true);
  $('print').onclick = () => { if (book) window.print(); };
  defaults(new URLSearchParams(window.location.search));
})();
