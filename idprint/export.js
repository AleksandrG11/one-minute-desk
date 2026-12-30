(() => {
  'use strict';

  // Each attempt starts from the same original pixels. Never resize, pad or
  // re-encode an earlier JPEG to hit a file-size target.
  function encode(canvas, quality) {
    return new Promise((resolve, reject) => {
      try {
        canvas.toBlob(blob => {
          if (blob && blob.size && blob.type === 'image/jpeg') resolve(blob);
          else reject(new Error('Could not encode a JPEG. Try a smaller source image.'));
        }, 'image/jpeg', quality);
      } catch {
        reject(new Error('The browser could not export this canvas. Try opening a local photo.'));
      }
    });
  }

  async function jpeg(canvas, limit = 0, minimum = 0) {
    if (!canvas || !canvas.width || !canvas.height || typeof canvas.toBlob !== 'function') {
      throw new Error('Choose a photo with valid dimensions first.');
    }
    if (![limit, minimum].every(n => Number.isSafeInteger(n) && n >= 0) || (limit && minimum > limit)) {
      throw new Error('Use whole byte counts and a minimum no larger than the limit.');
    }
    const original = await encode(canvas, 1);
    if (original.size < minimum) {
      throw new Error('Even the highest-quality JPEG is below the minimum file size. Try a larger or more detailed photo.');
    }
    if (!limit || original.size <= limit) return original;

    // Native JPEG encoders normally quantize quality into 101 levels. Search
    // from the upper end so even a non-monotonic size step cannot hide a fit.
    let below = false;
    for (let q = 99; q >= 0; q--) {
      const candidate = await encode(canvas, q / 100);
      if (candidate.size > limit) continue;
      if (candidate.size >= minimum) return candidate;
      below = true;
    }
    if (below) throw new Error('No JPEG quality fits both file size limits at these dimensions. Try a different photo or a wider range.');
    throw new Error('This JPEG cannot fit the file size limit without resizing. Increase the limit or choose smaller dimensions.');
  }

  // A PDF image XObject needs the pixel dimensions and colour space, even
  // when it directly embeds the original DCT stream.
  function jpegHeader(data) {
    const error = () => new Error('A complete 8-bit RGB or grayscale JPEG is required for printing.');
    const word = i => (data[i] << 8) | data[i + 1];
    if (word(0) !== 0xffd8 || word(data.length - 2) !== 0xffd9) throw error();
    let offset = 2, header;
    while (offset < data.length - 2) {
      if (data[offset] !== 0xff) throw error();
      while (data[offset] === 0xff) offset++;
      const marker = data[offset++];
      const length = word(offset);
      if (length < 2 || offset + length > data.length - 2) throw error();
      if ([0xc0, 0xc1, 0xc2].includes(marker)) {
        const height = word(offset + 3), width = word(offset + 5);
        const components = data[offset + 7];
        if (!width || !height || data[offset + 2] !== 8 || ![1, 3].includes(components) ||
            length !== 8 + 3 * components) throw error();
        header = {width, height, space: components === 1 ? 'DeviceGray' : 'DeviceRGB'};
      }
      if (marker === 0xda) {
        if (!header || length < 8 || offset + length >= data.length - 2) throw error();
        return header;
      }
      offset += length;
    }
    throw error();
  }

  const papers = {
    '4x6': [101.6, 152.4],
    '10x15': [100, 150],
    A4: [210, 297],
    Letter: [215.9, 279.4]
  };
  const pt = mm => String(Number((mm * 72 / 25.4).toFixed(6)));

  function layout(pageW, pageH, w, h, rotated) {
    const margin = 4, gap = 3;
    const across = Math.floor((pageW - 2 * margin + gap + 1e-8) / (w + gap));
    const down = Math.floor((pageH - 2 * margin + gap + 1e-8) / (h + gap));
    return {w, h, rotated, gap, across, down, copies: across * down,
      left: (pageW - across * (w + gap) + gap) / 2,
      bottom: (pageH - down * (h + gap) + gap) / 2};
  }

  function draw(pageW, grid) {
    const {w, h, rotated, gap, across, down, left, bottom} = grid;
    const commands = ['0.35 G 0.35 w 0 J'];
    for (let row = 0; row < down; row++) {
      const y = bottom + row * (h + gap);
      for (let col = 0; col < across; col++) {
        const x = left + col * (w + gap);
        const matrix = rotated
          ? ['0', pt(h), '-' + pt(w), '0', pt(x + w), pt(y)]
          : [pt(w), '0', '0', pt(h), pt(x), pt(y)];
        commands.push('q ' + matrix.join(' ') + ' cm /Photo Do Q');
        // The butt-ended crop marks run from 0.4 to 1.35 mm beyond each
        // edge, safely inside half the 3 mm gap between adjacent photos.
        for (const dx of [-1, 1]) for (const dy of [-1, 1]) {
          const u = x + (dx === 1 ? w : 0), v = y + (dy === 1 ? h : 0);
          commands.push(pt(u + dx * 0.4) + ' ' + pt(v) + ' m ' + pt(u + dx * 1.35) + ' ' + pt(v) + ' l',
            pt(u) + ' ' + pt(v + dy * 0.4) + ' m ' + pt(u) + ' ' + pt(v + dy * 1.35) + ' l');
        }
        commands.push('S');
      }
    }
    if (bottom >= 10) {
      const label = 'Print at actual size - 100% - no scaling';
      const start = (Number(pt(pageW)) - label.length * 7 * 0.6) / 2;
      commands.push('0.28 g BT /Note 7 Tf ' + start.toFixed(4) + ' ' + pt(5) + ' Td (' + label + ') Tj ET');
    }
    return commands.join('\n') + '\n';
  }

  async function sheet(jpegBlob, wMM, hMM, paper, second=null) {
    if (!Object.prototype.hasOwnProperty.call(papers, paper)) {
      throw new Error('Choose 4x6, 10x15, A4 or Letter paper.');
    }
    if (![wMM, hMM].every(mm => Number.isFinite(mm) && mm >= 1)) {
      throw new Error('Enter a valid photo width and height in millimeters.');
    }
    const [pageW, pageH] = papers[paper];
    const upright = layout(pageW, pageH, wMM, hMM, false);
    const sideways = layout(pageW, pageH, hMM, wMM, true);
    const grid = sideways.copies > upright.copies ? sideways : upright;
    if (!grid.copies) throw new Error('This photo does not fit the selected paper with trim margins. Choose a larger sheet.');
    if (!jpegBlob || typeof jpegBlob.arrayBuffer !== 'function') throw new Error('Choose a JPEG to print.');
    const data = new Uint8Array(await jpegBlob.arrayBuffer());
    const {width, height, space} = jpegHeader(data);
    let content = draw(pageW, grid);
    let extra;
    if(second) {
      extra = new Uint8Array(await second.arrayBuffer());
      jpegHeader(extra);
      let n=0;
      content=content.replace(/\/Photo Do/g,()=>n++%2?'/Other Do':'/Photo Do');
    }

    // Keep text ASCII so lengths and cross-reference offsets are byte-exact.
    const parts = [], offsets = [0];
    let cursor = 0;
    function write(chunk) {
      parts.push(chunk);
      cursor += typeof chunk === 'string' ? chunk.length : chunk.byteLength;
    }
    function object(...chunks) {
      const id = offsets.length;
      offsets.push(cursor);
      write(id + ' 0 obj\n');
      chunks.forEach(write);
      write('\nendobj\n');
    }
    write('%PDF-1.6\n');
    write(Uint8Array.of(37, 226, 227, 207, 211, 10));
    object('<< /Type /Catalog /Pages 2 0 R /ViewerPreferences << /PrintScaling /None >> >>');
    object('<< /Type /Pages /Count 1 /Kids [3 0 R] >>');
    object('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + pt(pageW) + ' ' + pt(pageH) +
      '] /Resources << /XObject << /Photo 4 0 R '+(second?'/Other 7 0 R':'')+' >> /Font << /Note 6 0 R >> >> /Contents 5 0 R >>');
    object('<< /Type /XObject /Subtype /Image /Width ' + width + ' /Height ' + height +
      ' /ColorSpace /' + space + ' /BitsPerComponent 8 /Filter /DCTDecode /Length ' + data.byteLength +
      ' >>\nstream\n', data, '\nendstream');
    object('<< /Length ' + content.length + ' >>\nstream\n', content, 'endstream');
    object('<< /Type /Font /Subtype /Type1 /BaseFont /Courier >>');
    if(second) object('<< /Type /XObject /Subtype /Image /Width 600 /Height 600 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + extra.length + ' >>\nstream\n',extra,'\nendstream');
    const xref = cursor;
    write('xref\n0 ' + offsets.length + '\n0000000000 65535 f \n');
    offsets.slice(1).forEach(pos => write(String(pos).padStart(10, '0') + ' 00000 n \n'));
    write('trailer\n<< /Size ' + offsets.length + ' /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF\n');
    const blob = new Blob(parts, {type: 'application/pdf'});
    Object.defineProperty(blob, 'copies', {value: grid.copies});
    return blob;
  }

  window.PortraitExport = Object.freeze({jpeg, sheet});
})();
