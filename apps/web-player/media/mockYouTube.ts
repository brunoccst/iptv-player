/**
 * Stands in for YouTube's player in the demos: our own drawing, so no real footage is committed. It tells the app it is
 * playing, as YouTube's IFrame API does.
 */
export const mockYouTube = `<!doctype html>
<style>html,body{margin:0;height:100%;overflow:hidden;background:#000}canvas{width:100%;height:100%;object-fit:cover}</style>
<canvas width="1280" height="720"></canvas>
<script>
const c = document.querySelector('canvas').getContext('2d');
const hill = (y, height, speed, colour, t) => {
  c.fillStyle = colour;
  c.beginPath();
  c.moveTo(0, 720);
  for (let x = 0; x <= 1280; x += 16) c.lineTo(x, y + height * Math.sin((x + t * speed) / 190));
  c.lineTo(1280, 720);
  c.fill();
};
const start = performance.now();
function draw() {
  const t = (performance.now() - start) / 1000;
  const sky = c.createLinearGradient(0, 0, 0, 600);
  sky.addColorStop(0, '#12343d');
  sky.addColorStop(1, '#e0a84a');
  c.fillStyle = sky;
  c.fillRect(0, 0, 1280, 720);
  c.fillStyle = '#ffe8b0';
  c.beginPath();
  c.arc(880 - t * 14, 250 - t * 6, 80, 0, 7);
  c.fill();
  hill(430, 55, 30, '#6b6a3a', t);
  hill(500, 45, 70, '#2c3b2c', t);
  for (let car = 0; car < 5; car++) {
    const x = ((t * 260 + car * 230) % 1650) - 250;
    c.fillStyle = '#0a0e14';
    c.fillRect(x, 500, 215, 80);
    c.fillStyle = '#ffd27a';
    for (let w = 0; w < 4; w++) c.fillRect(x + 18 + w * 50, 520, 30, 26);
  }
  hill(620, 25, 160, '#0c1f24', t);
  c.fillStyle = '#fff';
  c.font = 'bold 30px sans-serif';
  c.fillText('MOCK TRAILER', 800, 420);
  requestAnimationFrame(draw);
}
draw();
addEventListener('message', () => parent.postMessage(JSON.stringify({ event: 'onStateChange', info: 1 }), '*'));
// The details' Trailer button: a short tune of our own. Home's trailer is muted.
if (!location.search.includes('mute=1')) {
  const rate = 8000, notes = [262, 330, 392, 523, 392, 330, 294, 370], samples = rate * 12;
  const wav = new DataView(new ArrayBuffer(44 + samples * 2));
  const text = (at, value) => [...value].forEach((c, i) => wav.setUint8(at + i, c.charCodeAt(0)));
  text(0, 'RIFF'); wav.setUint32(4, 36 + samples * 2, true); text(8, 'WAVEfmt '); wav.setUint32(16, 16, true);
  wav.setUint16(20, 1, true); wav.setUint16(22, 1, true); wav.setUint32(24, rate, true); wav.setUint32(28, rate * 2, true);
  wav.setUint16(32, 2, true); wav.setUint16(34, 16, true); text(36, 'data'); wav.setUint32(40, samples * 2, true);
  for (let i = 0; i < samples; i++) {
    const t = i / rate, beat = (t % 0.4) / 0.4;
    wav.setInt16(44 + i * 2, 9000 * Math.sin(2 * Math.PI * notes[Math.floor(t / 0.4) % notes.length] * t) * (1 - beat), true);
  }
  const sound = new Audio(URL.createObjectURL(new Blob([wav], { type: 'audio/wav' })));
  document.body.append(sound);
  sound.play();
}
</script>`;
