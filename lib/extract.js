'use strict';
// .docx va .pptx — bu ZIP arxiv; matnni Node vositalari bilan o'qiymiz
const zlib = require('zlib');

function unzip(buf, wanted) {
  let end = buf.length - 22;
  while (end >= 0 && buf.readUInt32LE(end) !== 0x06054b50) end--;
  if (end < 0) throw new Error('Fayl buzilgan yoki ZIP formatida emas');
  const count = buf.readUInt16LE(end + 10);
  let p = buf.readUInt32LE(end + 16);
  const files = [];
  let total = 0;
  for (let i = 0; i < count; i++) {
    const method = buf.readUInt16LE(p + 10);
    const size = buf.readUInt32LE(p + 20);
    const nameLen = buf.readUInt16LE(p + 28);
    const skip = buf.readUInt16LE(p + 30) + buf.readUInt16LE(p + 32);
    const local = buf.readUInt32LE(p + 42);
    const name = buf.toString('utf8', p + 46, p + 46 + nameLen);
    p += 46 + nameLen + skip;
    if (!wanted.test(name)) continue;
    const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
    const raw = buf.subarray(start, start + size);
    const data = method === 8 ? zlib.inflateRawSync(raw, { maxOutputLength: 40e6 }) : raw;
    if ((total += data.length) > 80e6) throw new Error('Fayl juda katta');
    files.push({ name, text: data.toString('utf8') });
  }
  return files;
}

const decode = s => s
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'")
  .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
  .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(+d))
  .replace(/&amp;/g, '&');

const xmlText = xml => decode(xml
  .replace(/<\/(w|a):p>/g, '\n')
  .replace(/<(w:tab|w:br)\s*\/>/g, ' ')
  .replace(/<(w:instrText|w:delText)[\s\S]*?<\/\1>/g, '')
  .replace(/<[^>]+>/g, ''));

function extractText(filename, buf) {
  const ext = filename.toLowerCase().split('.').pop();
  if (ext === 'txt' || ext === 'md') return buf.toString('utf8');
  if (ext === 'docx') return unzip(buf, /^word\/document\.xml$/).map(f => xmlText(f.text)).join('\n');
  if (ext === 'pptx') {
    const num = n => +n.match(/(\d+)\.xml$/)[1];
    return unzip(buf, /^ppt\/slides\/slide\d+\.xml$/)
      .sort((a, b) => num(a.name) - num(b.name))
      .map(f => xmlText(f.text)).join('\n');
  }
  throw new Error('Faqat .txt, .docx, .pptx yoki .pdf fayl qabul qilinadi');
}

module.exports = { extractText };
