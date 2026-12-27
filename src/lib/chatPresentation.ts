const sentences = new Intl.Segmenter('id', { granularity: 'sentence' });

// Older replies and some model responses arrive as one continuous paragraph.
export function chatLines(content: string): string[] {
  return content
    .replace(/\\n/g, '\n')
    .replace(/[ \t]+(?=•\s)/g, '\n')
    .replace(/([:!?.])[ \t]+(?=\d{1,2}[.)]\s+\S)/g, '$1\n')
    .split(/\r?\n/)
    .map(line => line.trim())
    .filter(Boolean)
    .flatMap(line => {
      if (/^(?:[-*•>#]|\d+[.)])\s/.test(line)) return [line];
      const parts: string[] = [];
      let count = 0;
      for (const { segment } of sentences.segment(line)) {
        const sentence = segment.trim();
        const separate = /^(?:segera\b|jika\b|bila\b|sambil menunggu\b)|\?$/i.test(sentence);
        if (!count || separate || count >= 2 || parts[parts.length - 1].length + sentence.length > 175) {
          parts.push(sentence);
          count = 1;
        } else {
          parts[parts.length - 1] += ' ' + sentence;
          count++;
        }
      }
      return parts;
    });
}

// Only personalize prose, never a list, acronym, or emergency instruction.
export function canAddressFirstReply(line: string, name: string): boolean {
  return !!name && !line.startsWith(name + ',') &&
    /^(?:Kamu|Coba|Untuk|Kalau|Bisa|Mulai|Sebaiknya|Langkah|Pastikan|Sambil|Aku|Saya|Dari|Yang|Karena|Jangan|Boleh|Saat|Ada|Usahakan|Hubungi|Buat|Minta|Periksa|Temui|Sakit|Minum|Istirahat)\b/.test(line);
}
