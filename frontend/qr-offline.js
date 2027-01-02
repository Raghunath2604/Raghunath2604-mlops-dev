/* Zero-dependency offline ISO/IEC 18004 QR Code SVG generator (Byte mode, ECC Level L, v1-v10).
 * Keeps TOTP secrets strictly local in the browser — never sends otpauth:// URIs to external QR services.
 */
(function (global) {
  'use strict';

  var GF_EXP = new Uint8Array(512);
  var GF_LOG = new Uint8Array(256);
  (function initGF() {
    var x = 1;
    for (var i = 0; i < 255; i++) {
      GF_EXP[i] = x;
      GF_LOG[x] = i;
      x <<= 1;
      if (x & 0x100) x ^= 0x11d;
    }
    for (var j = 255; j < 512; j++) GF_EXP[j] = GF_EXP[j - 255];
  })();

  function gfMul(a, b) {
    if (a === 0 || b === 0) return 0;
    return GF_EXP[GF_LOG[a] + GF_LOG[b]];
  }

  function rsGenerator(deg) {
    var g = [1];
    for (var i = 0; i < deg; i++) {
      var next = new Array(g.length + 1).fill(0);
      for (var j = 0; j < g.length; j++) {
        next[j] ^= g[j];
        next[j + 1] ^= gfMul(g[j], GF_EXP[i]);
      }
      g = next;
    }
    return g;
  }

  function rsRemainder(data, ecLen) {
    var gen = rsGenerator(ecLen);
    var res = new Uint8Array(ecLen);
    for (var i = 0; i < data.length; i++) {
      var factor = data[i] ^ res[0];
      for (var j = 0; j < ecLen - 1; j++) res[j] = res[j + 1];
      res[ecLen - 1] = 0;
      for (var k = 0; k < ecLen; k++) res[k] ^= gfMul(gen[k + 1], factor);
    }
    return res;
  }

  // [version, totalDataCodewords, ecPerBlock, blocksG1, dataG1, blocksG2, dataG2, alignCoords]
  // ECC Level L (ISO/IEC 18004 Table 9)
  var VERSIONS = [
    null,
    { cap: 17,  data: 19,  ec: 7,  g1: 1, d1: 19,  g2: 0, d2: 0,  align: [] },
    { cap: 32,  data: 34,  ec: 10, g1: 1, d1: 34,  g2: 0, d2: 0,  align: [6, 18] },
    { cap: 53,  data: 55,  ec: 15, g1: 1, d1: 55,  g2: 0, d2: 0,  align: [6, 22] },
    { cap: 78,  data: 80,  ec: 20, g1: 1, d1: 80,  g2: 0, d2: 0,  align: [6, 26] },
    { cap: 106, data: 108, ec: 26, g1: 1, d1: 108, g2: 0, d2: 0,  align: [6, 30] },
    { cap: 134, data: 136, ec: 18, g1: 2, d1: 68,  g2: 0, d2: 0,  align: [6, 34] },
    { cap: 154, data: 156, ec: 20, g1: 2, d1: 78,  g2: 0, d2: 0,  align: [6, 22, 38] },
    { cap: 192, data: 194, ec: 24, g1: 2, d1: 97,  g2: 0, d2: 0,  align: [6, 24, 42] },
    { cap: 230, data: 232, ec: 30, g1: 2, d1: 116, g2: 0, d2: 0,  align: [6, 26, 46] },
    { cap: 271, data: 274, ec: 18, g1: 2, d1: 68,  g2: 2, d2: 69, align: [6, 28, 50] },
  ];

  function utf8Bytes(str) {
    if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(str);
    var out = [];
    for (var i = 0; i < str.length; i++) {
      var c = str.charCodeAt(i);
      if (c < 128) out.push(c);
      else if (c < 2048) out.push(0xc0 | (c >> 6), 0x80 | (c & 63));
      else out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    }
    return new Uint8Array(out);
  }

  function makeDataCodewords(bytes, spec, version) {
    var bits = [];
    function pushBits(val, len) {
      for (var i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1);
    }
    pushBits(0b0100, 4); // Byte mode
    pushBits(bytes.length, version >= 10 ? 16 : 8);
    for (var i = 0; i < bytes.length; i++) pushBits(bytes[i], 8);
    var totalBits = spec.data * 8;
    for (var t = 0; t < 4 && bits.length < totalBits; t++) bits.push(0);
    while (bits.length % 8 !== 0) bits.push(0);
    var codewords = new Uint8Array(spec.data);
    for (var idx = 0; idx < bits.length / 8; idx++) {
      var b = 0;
      for (var k = 0; k < 8; k++) b = (b << 1) | bits[idx * 8 + k];
      codewords[idx] = b;
    }
    var pad = [0xec, 0x11];
    var p = 0;
    for (var pos = bits.length / 8; pos < spec.data; pos++) {
      codewords[pos] = pad[p & 1];
      p++;
    }
    return codewords;
  }

  function interleave(codewords, spec) {
    var blocks = [];
    var ecs = [];
    var off = 0;
    for (var i = 0; i < spec.g1; i++) {
      var b1 = codewords.slice(off, off + spec.d1);
      off += spec.d1;
      blocks.push(b1);
      ecs.push(rsRemainder(b1, spec.ec));
    }
    for (var j = 0; j < spec.g2; j++) {
      var b2 = codewords.slice(off, off + spec.d2);
      off += spec.d2;
      blocks.push(b2);
      ecs.push(rsRemainder(b2, spec.ec));
    }
    var out = [];
    var maxD = Math.max(spec.d1, spec.d2);
    for (var d = 0; d < maxD; d++) {
      for (var bi = 0; bi < blocks.length; bi++) {
        if (d < blocks[bi].length) out.push(blocks[bi][d]);
      }
    }
    for (var e = 0; e < spec.ec; e++) {
      for (var ei = 0; ei < ecs.length; ei++) out.push(ecs[ei][e]);
    }
    return out;
  }

  function bchFormat(ecBits, mask) {
    var data = (ecBits << 3) | mask;
    var d = data << 10;
    while (d >= 0x400) {
      var shift = 31 - Math.clz32(d) - 10;
      d ^= 0x537 << shift;
    }
    return ((data << 10) | d) ^ 0x5412;
  }

  function bchVersion(v) {
    var d = v << 12;
    while (d >= 0x1000) {
      var shift = 31 - Math.clz32(d) - 12;
      d ^= 0x1f25 << shift;
    }
    return (v << 12) | d;
  }

  function encodeMatrix(text) {
    var bytes = utf8Bytes(String(text || ''));
    var version = 0;
    for (var v = 1; v < VERSIONS.length; v++) {
      if (bytes.length <= VERSIONS[v].cap) { version = v; break; }
    }
    if (!version) throw new Error('QR payload exceeds v10 capacity');
    var spec = VERSIONS[version];
    var size = version * 4 + 17;
    var stream = interleave(makeDataCodewords(bytes, spec, version), spec);
    var bits = [];
    for (var i = 0; i < stream.length; i++) {
      for (var b = 7; b >= 0; b--) bits.push((stream[i] >>> b) & 1);
    }

    var base = Array.from({ length: size }, function () { return new Int8Array(size).fill(-1); });
    var isFunc = Array.from({ length: size }, function () { return new Uint8Array(size); });

    function setFunc(r, c, val) {
      if (r < 0 || c < 0 || r >= size || c >= size) return;
      base[r][c] = val ? 1 : 0;
      isFunc[r][c] = 1;
    }

    function placeFinder(top, left) {
      for (var dr = -1; dr <= 7; dr++) {
        for (var dc = -1; dc <= 7; dc++) {
          var r = top + dr, c = left + dc;
          if (r < 0 || c < 0 || r >= size || c >= size) continue;
          var inBox = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
          var dark = inBox && (
            dr === 0 || dr === 6 || dc === 0 || dc === 6 ||
            (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4)
          );
          setFunc(r, c, dark ? 1 : 0);
        }
      }
    }

    placeFinder(0, 0);
    placeFinder(0, size - 7);
    placeFinder(size - 7, 0);

    for (var t = 8; t < size - 8; t++) {
      var darkT = (t % 2 === 0) ? 1 : 0;
      if (!isFunc[6][t]) setFunc(6, t, darkT);
      if (!isFunc[t][6]) setFunc(t, 6, darkT);
    }

    var ac = spec.align;
    for (var ai = 0; ai < ac.length; ai++) {
      for (var aj = 0; aj < ac.length; aj++) {
        if ((ai === 0 && aj === 0) || (ai === 0 && aj === ac.length - 1) || (ai === ac.length - 1 && aj === 0)) continue;
        var ar = ac[ai], acol = ac[aj];
        for (var adr = -2; adr <= 2; adr++) {
          for (var adc = -2; adc <= 2; adc++) {
            var adark = Math.max(Math.abs(adr), Math.abs(adc)) !== 1;
            setFunc(ar + adr, acol + adc, adark ? 1 : 0);
          }
        }
      }
    }

    setFunc(size - 8, 8, 1); // dark module
    for (var fi = 0; fi < 9; fi++) {
      if (fi !== 6) {
        if (!isFunc[8][fi]) setFunc(8, fi, 0);
        if (!isFunc[fi][8]) setFunc(fi, 8, 0);
      }
    }
    for (var fj = 0; fj < 8; fj++) {
      setFunc(8, size - 1 - fj, 0);
      if (fj < 7) setFunc(size - 1 - fj, 8, 0);
    }

    if (version >= 7) {
      var vBits = bchVersion(version);
      for (var vb = 0; vb < 18; vb++) {
        var bit = (vBits >>> vb) & 1;
        var vr = Math.floor(vb / 3);
        var vc = size - 11 + (vb % 3);
        setFunc(vr, vc, bit);
        setFunc(vc, vr, bit);
      }
    }

    // Place data bits (right-to-left 2-col zigzag)
    var bitIdx = 0;
    var upward = true;
    for (var col = size - 1; col >= 1; col -= 2) {
      if (col === 6) col--;
      for (var step = 0; step < size; step++) {
        var row = upward ? (size - 1 - step) : step;
        for (var dx = 0; dx < 2; dx++) {
          var cc = col - dx;
          if (!isFunc[row][cc]) {
            base[row][cc] = bitIdx < bits.length ? bits[bitIdx++] : 0;
          }
        }
      }
      upward = !upward;
    }

    function applyMask(mask) {
      var m = base.map(function (row) { return row.slice(); });
      for (var r = 0; r < size; r++) {
        for (var c = 0; c < size; c++) {
          if (isFunc[r][c]) continue;
          var inv = false;
          if (mask === 0) inv = (r + c) % 2 === 0;
          else if (mask === 1) inv = r % 2 === 0;
          else if (mask === 2) inv = c % 3 === 0;
          else if (mask === 3) inv = (r + c) % 3 === 0;
          else if (mask === 4) inv = (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
          else if (mask === 5) inv = ((r * c) % 2 + (r * c) % 3) === 0;
          else if (mask === 6) inv = (((r * c) % 2 + (r * c) % 3) % 2) === 0;
          else if (mask === 7) inv = (((r + c) % 2 + (r * c) % 3) % 2) === 0;
          if (inv) m[r][c] ^= 1;
        }
      }
      var fmt = bchFormat(0b01, mask); // ECC Level L = 01 (15 bits, MSB=14 -> LSB=0)
      for (var k = 0; k < 15; k++) {
        var bVal = (fmt >>> k) & 1;
        // Copy 1: top-left vertical (0..5, 7, 8) then horizontal (7, 5..0)
        if (k < 6) m[k][8] = bVal;
        else if (k === 6) m[7][8] = bVal;
        else if (k === 7) m[8][8] = bVal;
        else if (k === 8) m[8][7] = bVal;
        else m[8][14 - k] = bVal;
        // Copy 2: top-right horizontal (LSB at right) + bottom-left vertical (MSB at bottom)
        if (k < 8) m[8][size - 1 - k] = bVal;
        else m[size - 15 + k][8] = bVal;
      }
      m[size - 8][8] = 1;
      return m;
    }

    function penalty(m) {
      var score = 0;
      for (var r = 0; r < size; r++) {
        var run = 1;
        for (var c = 1; c < size; c++) {
          if (m[r][c] === m[r][c - 1]) run++;
          else { if (run >= 5) score += 3 + (run - 5); run = 1; }
        }
        if (run >= 5) score += 3 + (run - 5);
      }
      for (var c2 = 0; c2 < size; c2++) {
        var run2 = 1;
        for (var r2 = 1; r2 < size; r2++) {
          if (m[r2][c2] === m[r2 - 1][c2]) run2++;
          else { if (run2 >= 5) score += 3 + (run2 - 5); run2 = 1; }
        }
        if (run2 >= 5) score += 3 + (run2 - 5);
      }
      for (var br = 0; br < size - 1; br++) {
        for (var bc = 0; bc < size - 1; bc++) {
          var s = m[br][bc] + m[br][bc + 1] + m[br + 1][bc] + m[br + 1][bc + 1];
          if (s === 0 || s === 4) score += 3;
        }
      }
      return score;
    }

    var best = null;
    var bestScore = Infinity;
    for (var mask = 0; mask < 8; mask++) {
      var cand = applyMask(mask);
      var sc = penalty(cand);
      if (sc < bestScore) { bestScore = sc; best = cand; }
    }
    return best;
  }

  function toSVG(text, pxSize) {
    var m = encodeMatrix(text);
    var n = m.length;
    var quiet = 4;
    var dim = n + quiet * 2;
    var size = pxSize || 180;
    var path = '';
    for (var r = 0; r < n; r++) {
      for (var c = 0; c < n; c++) {
        if (m[r][c] === 1) {
          path += 'M' + (c + quiet) + ',' + (r + quiet) + 'h1v1h-1z';
        }
      }
    }
    return (
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + dim + ' ' + dim + '" ' +
      'width="' + size + '" height="' + size + '" shape-rendering="crispEdges" role="img" aria-label="Authenticator QR code">' +
      '<rect width="' + dim + '" height="' + dim + '" fill="#FFFFFF"/>' +
      '<path d="' + path + '" fill="#0A0D12"/></svg>'
    );
  }

  global.MlopsQR = { encodeMatrix: encodeMatrix, toSVG: toSVG };
})(typeof window !== 'undefined' ? window : globalThis);
