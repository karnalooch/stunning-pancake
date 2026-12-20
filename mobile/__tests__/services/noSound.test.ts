/** Vibrations instead of sounds (issue 521): the app has nothing to play a sound with. */
import fs from 'fs';
import path from 'path';

const mockSpeak = jest.fn((_text: string, options: { onDone: () => void }) => options.onDone());
jest.mock('expo-speech', () => ({
  speak: (text: string, options: { onDone: () => void }) => mockSpeak(text, options),
  stop: () => undefined,
}));

import { getAppStorage } from '../../src/bootstrap/storage';
import { RiderPreferencesService } from '../../src/services/RiderPreferencesService';
import { VoiceCueService } from '../../src/services/VoiceCueService';

const MOBILE = path.resolve(__dirname, '..', '..');
const files = (dir: string): string[] =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? files(full) : [full];
  });

test('no player in the code, no sound files in the app', () => {
  const code = files(path.join(MOBILE, 'src')).filter((file) => /\.tsx?$/.test(file));
  const playing = code.filter((file) => /expo-(audio|av)\b|SoundService/.test(fs.readFileSync(file, 'utf8')));
  expect(playing).toEqual([]);
  const sounds = [...files(path.join(MOBILE, 'src')), ...files(path.join(MOBILE, 'assets'))];
  expect(sounds.filter((file) => /\.(mp3|wav|ogg|m4a|aac|flac)$/i.test(file))).toEqual([]);
});

test('the voice is off until the rider turns it on, and an earlier choice stays', async () => {
  await VoiceCueService.speak('x'); // before the preference is read
  expect(mockSpeak).not.toHaveBeenCalled();
  getAppStorage().delete('voice_cues_enabled');
  expect(RiderPreferencesService.isVoiceCuesEnabled()).toBe(false);
  for (const choice of [true, false]) {
    getAppStorage().set('voice_cues_enabled', String(choice)); // as earlier versions saved it
    expect(RiderPreferencesService.isVoiceCuesEnabled()).toBe(choice);
  }
  VoiceCueService.setEnabled(true);
  await VoiceCueService.speak('x');
  expect(mockSpeak).toHaveBeenCalledTimes(1);
});
