import { clamp } from './utils.js';

export function drawLineChart(canvas, labels, values, options = {}) {
  const ctx = canvas.getContext('2d');
  const ratio = window.devicePixelRatio || 1;
  const width = canvas.clientWidth || 320;
  const height = canvas.clientHeight || 220;
  canvas.width = width * ratio;
  canvas.height = height * ratio;
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  ctx.clearRect(0, 0, width, height);

  const padding = { top: 18, right: 16, bottom: 28, left: 28 };
  const innerW = width - padding.left - padding.right;
  const innerH = height - padding.top - padding.bottom;
  const filtered = values.map((v) => v ?? 0);
  const max = Math.max(...filtered, 1);
  const min = Math.min(...filtered, 0);
  const range = Math.max(max - min, 1);

  ctx.lineWidth = 1;
  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.fillStyle = getComputedStyle(document.body).getPropertyValue('--muted');

  for (let i = 0; i < 4; i++) {
    const y = padding.top + (innerH / 3) * i;
    ctx.beginPath();
    ctx.moveTo(padding.left, y);
    ctx.lineTo(width - padding.right, y);
    ctx.stroke();
  }

  ctx.font = '12px sans-serif';
  labels.forEach((label, i) => {
    const x = padding.left + (innerW / Math.max(labels.length - 1, 1)) * i;
    ctx.fillText(label.slice(5).replace('-', '/'), x - 12, height - 8);
  });

  ctx.beginPath();
  values.forEach((v, i) => {
    const safe = v ?? min;
    const x = padding.left + (innerW / Math.max(values.length - 1, 1)) * i;
    const y = padding.top + innerH - ((safe - min) / range) * innerH;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });

  const accent = getComputedStyle(document.body).getPropertyValue('--accent').trim() || '#4f8cff';
  ctx.strokeStyle = accent;
  ctx.lineWidth = 3;
  ctx.stroke();

  values.forEach((v, i) => {
    const safe = v ?? min;
    const x = padding.left + (innerW / Math.max(values.length - 1, 1)) * i;
    const y = padding.top + innerH - ((safe - min) / range) * innerH;
    ctx.beginPath();
    ctx.fillStyle = accent;
    ctx.arc(x, y, 4.5, 0, Math.PI * 2);
    ctx.fill();
  });

  ctx.fillStyle = getComputedStyle(document.body).getPropertyValue('--text');
  ctx.font = '700 13px sans-serif';
  ctx.fillText(options.title || '', 0, 0);
}

export function drawBarChart(canvas, labels, values) {
  const ctx = canvas.getContext('2d');
  const ratio = window.devicePixelRatio || 1;
  const width = canvas.clientWidth || 320;
  const height = canvas.clientHeight || 220;
  canvas.width = width * ratio;
  canvas.height = height * ratio;
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  ctx.clearRect(0, 0, width, height);

  const padding = { top: 14, right: 12, bottom: 26, left: 12 };
  const innerW = width - padding.left - padding.right;
  const innerH = height - padding.top - padding.bottom;
  const max = Math.max(...values, 1);
  const barW = innerW / Math.max(values.length, 1) - 8;
  const accent = getComputedStyle(document.body).getPropertyValue('--accent-2').trim() || '#1ed2a4';

  ctx.strokeStyle = 'rgba(255,255,255,0.1)';
  ctx.beginPath();
  ctx.moveTo(padding.left, padding.top + innerH);
  ctx.lineTo(width - padding.right, padding.top + innerH);
  ctx.stroke();

  values.forEach((v, i) => {
    const x = padding.left + i * (barW + 8) + 4;
    const h = clamp((v / max) * innerH, 2, innerH);
    const y = padding.top + innerH - h;
    ctx.fillStyle = accent;
    roundRect(ctx, x, y, barW, h, 10);
    ctx.fill();
    ctx.fillStyle = getComputedStyle(document.body).getPropertyValue('--muted');
    ctx.font = '11px sans-serif';
    ctx.fillText(labels[i].slice(5).replace('-', '/'), x - 2, height - 8);
  });
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
