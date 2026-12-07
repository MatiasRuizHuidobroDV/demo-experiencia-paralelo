// T2 — Intro logo video keyer.
// The intro MP4 (src/video/PARALELO LOGO FINAL 2.mp4) has a solid white background and MP4 has
// no transparency. This draws each video frame into a WebGL canvas and removes the white, so the
// logo animates over the dark #141414 background. Formula from .specs/design-plan/T2-intro.md:
//
//   alpha  = clamp((255 - min(r, g, b) - 6) / 80, 0, 1)
//   colour = (source - 255 * (1 - alpha)) / alpha        (clamped to 0–255)
//
// Returns null when WebGL is unavailable; the caller then shows the static logo and advances on click.

const VERTEX_SHADER = `
attribute vec2 aPosition;
varying vec2 vUv;
void main() {
  // Clip-space quad; uv origin at top-left so the video is not drawn upside down.
  vUv = vec2(aPosition.x * 0.5 + 0.5, 0.5 - aPosition.y * 0.5);
  gl_Position = vec4(aPosition, 0.0, 1.0);
}
`;

const FRAGMENT_SHADER = `
precision mediump float;
uniform sampler2D uVideo;
varying vec2 vUv;
void main() {
  vec3 src = texture2D(uVideo, vUv).rgb;
  float minChannel = min(src.r, min(src.g, src.b));
  // (255 - min - 6) / 80 in 0–1 units: (1 - min) * 255 - 6, divided by 80.
  float alpha = clamp(((1.0 - minChannel) * 255.0 - 6.0) / 80.0, 0.0, 1.0);
  vec3 colour = alpha > 0.0 ? (src - (1.0 - alpha)) / alpha : vec3(0.0);
  gl_FragColor = vec4(clamp(colour, 0.0, 1.0), alpha);
}
`;

function compileShader(gl, type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    console.warn('Intro keyer shader error:', gl.getShaderInfoLog(shader));
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

/**
 * @param {HTMLVideoElement} video  source video (muted, playing)
 * @param {HTMLCanvasElement} canvas  target canvas (needs CSS to sit over the video)
 * @returns {{ start: () => void, stop: () => void } | null}
 */
export function createIntroKeyer(video, canvas) {
  if (!video || !canvas) return null;

  const gl = canvas.getContext('webgl', {
    alpha: true,
    premultipliedAlpha: false, // output is non-premultiplied so the page background shows through
    antialias: false,
  });
  if (!gl) return null;

  const vertexShader = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER);
  const fragmentShader = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER);
  if (!vertexShader || !fragmentShader) return null;

  const program = gl.createProgram();
  gl.attachShader(program, vertexShader);
  gl.attachShader(program, fragmentShader);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    console.warn('Intro keyer link error:', gl.getProgramInfoLog(program));
    return null;
  }
  gl.useProgram(program);

  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const positionLocation = gl.getAttribLocation(program, 'aPosition');
  gl.enableVertexAttribArray(positionLocation);
  gl.vertexAttribPointer(positionLocation, 2, gl.FLOAT, false, 0, 0);

  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.uniform1i(gl.getUniformLocation(program, 'uVideo'), 0);

  let rafId = null;

  function draw() {
    if (video.readyState < 2) return; // no frame data yet
    const width = video.videoWidth || 1920;
    const height = video.videoHeight || 1080;
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, video);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  function loop() {
    draw();
    rafId = requestAnimationFrame(loop);
  }

  return {
    start() {
      if (rafId !== null) return;
      loop();
    },
    stop() {
      if (rafId !== null) cancelAnimationFrame(rafId);
      rafId = null;
    },
  };
}
