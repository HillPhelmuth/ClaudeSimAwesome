// Makes the announcer's clips once, on this computer: open speech model in, finished audio files out.
//   npm i --no-save kokoro-js     (only needed to re-record; the game itself never loads it)
//   npm run voice                 (needs ffmpeg on the path; downloads a 92 MB model the first time)
// Model: onnx-community/Kokoro-82M-v1.0-ONNX, Apache 2.0. The model is not shipped, only the clips are.
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const LINES = {
  title: 'Awesome! Fighter!', versus: 'Versus!', name_mako: 'Mahko!', name_bruna: 'Broona!', name_wick: 'Wick!', name_zuzu: 'Zoozoo!', name_sable: 'Sable!', name_tock: 'Mister Tock!',
  round1: 'Round one!', round2: 'Round two!', round3: 'Round three!', round4: 'Round four!', round5: 'Round five!', final: 'Final round!', fight: 'Fight!', ko: 'Kay! Oh!', double: 'Double, kay oh!', time: "Time's up!", draw: "It's a draw!", wins: 'Wins!', perfect: 'Perfect!',
  counter: 'Counter!', parry: 'Beautiful!', break: 'Break!', super: 'Devastating!', shadow: 'Face, your shadow!', bonus: 'Break, everything!', champion: 'We have, a champion!', next: 'Next challenger!',
}
const VOICE = process.env.VOICE ?? 'am_fenrir', DROP = +(process.env.DROP ?? 0.86), only = process.argv.slice(2), out = 'public/voice'
let KokoroTTS, env; try { ({ KokoroTTS } = await import('kokoro-js')); ({ env } = await import('@huggingface/transformers')) } catch { console.error('Run "npm i --no-save kokoro-js" first.'); process.exit(1) }
env.cacheDir = process.env.MODEL_CACHE ?? join(tmpdir(), 'awesome-fighter-voice-model')
const t0 = Date.now(), tts = await KokoroTTS.from_pretrained('onnx-community/Kokoro-82M-v1.0-ONNX', { dtype: 'q8', device: 'cpu' }); console.log(`model ready in ${((Date.now() - t0) / 1000).toFixed(1)} s`)
mkdirSync(out, { recursive: true }); const tmp = mkdtempSync(join(tmpdir(), 'voice-')), map = {}; let bytes = 0
for (const [k, text] of Object.entries(LINES)) {
  map[k] = `${k}.mp3`; if (only.length && !only.includes(k)) continue; const a = await tts.generate(text, { voice: VOICE, speed: 0.96 }), raw = join(tmp, `${k}.wav`), file = join(out, map[k]); writeFileSync(raw, Buffer.from(a.toWav()))
  // deeper, trimmed, pressed hard, a little grit, a short hall, and all at one loudness
  const cut = 'silenceremove=start_periods=1:start_threshold=-42dB', f = `[0:a]${cut},areverse,${cut},areverse,asetrate=${Math.round(a.sampling_rate * DROP)},aresample=44100,atempo=${(1 / DROP * 0.97).toFixed(3)},highpass=f=90,equalizer=f=160:t=q:w=1:g=4,equalizer=f=3200:t=q:w=1.2:g=5,acompressor=threshold=-24dB:ratio=6:attack=3:release=90:makeup=6,asoftclip=type=tanh:threshold=0.7,apad=pad_dur=0.35,aecho=0.9:0.5:31|57|89:0.28|0.2|0.12,loudnorm=I=-15:TP=-1.5:LRA=7,aresample=44100[o]`
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', raw, '-filter_complex', f, '-map', '[o]', '-ac', '1', '-b:a', '80k', file]); bytes += statSync(file).size
  const d = execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file]).toString().trim(); console.log(k.padEnd(11), `${(+d).toFixed(2)} s`)
}
writeFileSync(join(out, 'lines.json'), `${JSON.stringify(map, null, 1)}\n`); rmSync(tmp, { recursive: true, force: true }); console.log(`${Object.keys(map).length} lines, ${(bytes / 1024).toFixed(0)} KB written`)
