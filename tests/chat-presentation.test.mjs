import test from 'node:test';
import assert from 'node:assert/strict';
import {chatLines, canAddressFirstReply} from '../src/lib/chatPresentation.ts';
import {getDisplayName} from '../src/lib/displayName.ts';

test('saved name stays intact and takes precedence over OAuth', () => {
  const name = getDisplayName({user_metadata: {display_name: '  Nur Aini ', full_name: 'OAuth Name'}});
  assert.equal(name, 'Nur Aini');
  assert.ok(canAddressFirstReply('Coba mulai dari sini.', name));
  for (const line of ['Segera cari bantuan.', 'IGD', 'Nur Aini, coba ini.', '1. Coba ini.']) {
    assert.equal(canAddressFirstReply(line, name), false);
  }
  assert.equal(canAddressFirstReply('Coba ini.', ''), false);
});

test('long replies separate warnings and questions without losing content', () => {
  const text = 'Coba langkah ini. Catat waktunya. Durasi tercatat 2,5 jam. Segera cari bantuan. Ada yang bisa menemani?';
  const lines = chatLines(text);
  assert.equal(lines.join(' '), text);
  assert.deepEqual(lines.slice(-2), ['Segera cari bantuan.', 'Ada yang bisa menemani?']);
  assert.equal(lines.length, 4);
});

test('inline list markers and escaped newlines become separate rows', () => {
  assert.deepEqual(chatLines('Langkah: 1. Satu. 2. Dua.\\n\\n• Tiga • Empat'),
    ['Langkah:', '1. Satu.', '2. Dua.', '• Tiga', '• Empat']);
});
