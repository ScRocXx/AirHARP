// Records the canvas (camera + strings, no UI) with the harp's own audio.

const TYPES = [
  ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'mp4'],
  ['video/mp4;codecs=avc1,mp4a', 'mp4'],
  ['video/mp4;codecs=avc1,opus', 'mp4'],
  ['video/mp4;codecs=avc1', 'mp4'],
  ['video/webm;codecs=vp9,opus', 'webm'],
  ['video/webm;codecs=vp8,opus', 'webm'],
  ['video/webm', 'webm'],
  ['video/mp4', 'mp4'],
];

export class Recorder {
  constructor(canvas, getAudio) { this.canvas = canvas; this.getAudio = getAudio; this.rec = null; this.t0 = 0; }

  static supported() { return typeof MediaRecorder !== 'undefined' && !!HTMLCanvasElement.prototype.captureStream; }

  get on() { return !!this.rec; }
  get seconds() { return this.rec ? (performance.now() - this.t0) / 1000 : 0; }

  start() {
    if (this.rec || !Recorder.supported()) return false;
    const [type, ext] = TYPES.find(([t]) => MediaRecorder.isTypeSupported(t)) || ['', 'webm'];
    const tracks = [...this.canvas.captureStream(30).getVideoTracks()];
    const a = this.getAudio();
    if (a) tracks.push(...a.getAudioTracks());
    const rec = new MediaRecorder(new MediaStream(tracks), { ...(type && { mimeType: type }), videoBitsPerSecond: 8e6, audioBitsPerSecond: 160e3 });
    const chunks = [];
    rec.ondataavailable = e => e.data.size && chunks.push(e.data);
    this.done = new Promise(res => {
      rec.onstop = () => {
        tracks.forEach(t => t.kind === 'video' && t.stop());
        const blob = new Blob(chunks, { type: rec.mimeType || type || 'video/webm' });
        const d = new Date(), z = n => String(n).padStart(2, '0');
        const name = `airharp-${d.getFullYear()}${z(d.getMonth() + 1)}${z(d.getDate())}-${z(d.getHours())}${z(d.getMinutes())}${z(d.getSeconds())}.${ext}`;
        res({ url: URL.createObjectURL(blob), name, size: blob.size });
      };
    });
    rec.start(500);
    this.rec = rec; this.t0 = performance.now();
    return true;
  }

  async stop() {
    if (!this.rec) return null;
    const r = this.rec; this.rec = null;
    r.stop();
    return this.done;
  }
}
