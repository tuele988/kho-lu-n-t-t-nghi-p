import { easeOf } from './garment';

// Vẽ áo / quần lên ảnh dựa vào các khớp MediaPipe đã nhận dạng (toạ độ 0..1).
// Hình áo/quần là đa giác nối vai – nách – hông (áo) hoặc eo – hông – gối – mắt cá (quần),
// nới rộng hoặc bó lại theo độ vừa của size đang chọn.

const add = (a, b) => ({ x: a.x + b.x, y: a.y + b.y });
const sub = (a, b) => ({ x: a.x - b.x, y: a.y - b.y });
const mul = (a, k) => ({ x: a.x * k, y: a.y * k });
const lerp = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const unit = (a) => {
  const l = Math.hypot(a.x, a.y) || 1;
  return { x: a.x / l, y: a.y / l };
};
// Vector vuông góc với dir, quay về phía "away" (ra ngoài thân người)
const outward = (dir, away) => {
  const n = { x: -dir.y, y: dir.x };
  return n.x * away.x + n.y * away.y >= 0 ? n : mul(n, -1);
};

const fillShape = (ctx, pts, color, opacity) => {
  ctx.beginPath();
  pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
  ctx.closePath();
  ctx.save();
  ctx.globalAlpha = opacity;
  ctx.fillStyle = color;
  ctx.fill();
  // Đổ bóng nhẹ hai bên cho có khối
  const xs = pts.map((p) => p.x);
  const shade = ctx.createLinearGradient(Math.min(...xs), 0, Math.max(...xs), 0);
  shade.addColorStop(0, 'rgba(0,0,0,0.22)');
  shade.addColorStop(0.3, 'rgba(0,0,0,0)');
  shade.addColorStop(0.7, 'rgba(0,0,0,0)');
  shade.addColorStop(1, 'rgba(0,0,0,0.22)');
  ctx.fillStyle = shade;
  ctx.fill();
  ctx.globalAlpha = Math.min(1, opacity + 0.1);
  ctx.strokeStyle = 'rgba(0,0,0,0.35)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.restore();
};

function drawTop(ctx, P, garment, f, color, opacity) {
  const sL = P(11), sR = P(12), hipL = P(23), hipR = P(24);
  const sw = dist(sL, sR);
  const midS = lerp(sL, sR, 0.5), midH = lerp(hipL, hipR, 0.5);
  const down = unit(sub(midH, midS));
  const torso = dist(midS, midH);
  const u = unit(sub(sL, sR)); // hướng từ vai phải sang vai trái
  const hu = unit(sub(hipL, hipR));

  const sLo = add(sL, mul(u, sw * 0.07 * f));
  const sRo = add(sR, mul(u, -sw * 0.07 * f));
  const hem = mul(down, torso * (garment.outer ? 0.24 : 0.12));
  const hipLo = add(add(hipL, mul(hu, sw * 0.12 * f)), hem);
  const hipRo = add(add(hipR, mul(hu, -sw * 0.12 * f)), hem);
  const aL = add(lerp(sL, hipL, 0.3), mul(u, sw * 0.04 * f));
  const aR = add(lerp(sR, hipR, 0.3), mul(u, -sw * 0.04 * f));
  const up = mul(down, -sw * 0.05);
  const nL = add(lerp(sR, sL, 0.66), up);
  const nR = add(lerp(sR, sL, 0.34), up);
  const dip = add(midS, mul(down, sw * (garment.collar ? 0.08 : 0.13)));

  // Tay áo vẽ trước, thân áo đè lên
  for (const [s, a, elbowIdx, wristIdx] of [[sLo, aL, 13, 15], [sRo, aR, 14, 16]]) {
    const elbow = P(elbowIdx), wrist = P(wristIdx);
    const away = sub(s, midS);
    if (garment.sleeve === 'long') {
      const end = lerp(elbow, wrist, 0.93);
      const nElbow = outward(unit(sub(elbow, s)), away);
      const nEnd = outward(unit(sub(end, elbow)), away);
      const we = sw * 0.09 * f, wEnd = sw * 0.065 * f;
      fillShape(ctx, [s, add(elbow, mul(nElbow, we)), add(end, mul(nEnd, wEnd)), add(end, mul(nEnd, -wEnd)), add(elbow, mul(nElbow, -we)), a], color, opacity);
    } else {
      const end = lerp(s, elbow, 0.6);
      const n = outward(unit(sub(end, s)), away);
      const w = sw * 0.11 * f;
      fillShape(ctx, [s, add(end, mul(n, w)), add(end, mul(n, -w)), a], color, opacity);
    }
  }

  fillShape(ctx, [nL, sLo, aL, hipLo, hipRo, aR, sRo, nR, dip], color, opacity);

  if (garment.outer) {
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.6)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(dip.x, dip.y);
    const hemMid = lerp(hipLo, hipRo, 0.5);
    ctx.lineTo(hemMid.x, hemMid.y);
    ctx.stroke();
    ctx.restore();
  }
}

function drawBottom(ctx, P, garment, f, color, opacity) {
  const hipL = P(23), hipR = P(24);
  const hw = dist(hipL, hipR);
  const midH = lerp(hipL, hipR, 0.5);
  const hu = unit(sub(hipL, hipR));
  const up = P(11) && P(12) ? unit(sub(lerp(P(11), P(12), 0.5), midH)) : { x: 0, y: -1 };

  const waistL = add(add(hipL, mul(hu, hw * 0.3 * f)), mul(up, hw * 0.55));
  const waistR = add(add(hipR, mul(hu, -hw * 0.3 * f)), mul(up, hw * 0.55));
  const crotch = add(midH, mul(up, -hw * 0.6));

  const leg = (hip, kneeIdx, ankleIdx, side) => {
    const knee = P(kneeIdx), ankle = P(ankleIdx);
    const away = mul(hu, side);
    const hipOut = add(hip, mul(hu, side * hw * 0.4 * f));
    if (garment.length === 'short') {
      const end = lerp(hip, knee, 0.85);
      const n = outward(unit(sub(end, hip)), away);
      const w = hw * 0.34 * f;
      return { outer: [hipOut, add(end, mul(n, w))], inner: [add(end, mul(n, -w))] };
    }
    const end = lerp(knee, ankle, 0.95);
    const nKnee = outward(unit(sub(knee, hip)), away);
    const nEnd = outward(unit(sub(end, knee)), away);
    const wk = hw * 0.3 * f, we = hw * 0.24 * f;
    return { outer: [hipOut, add(knee, mul(nKnee, wk)), add(end, mul(nEnd, we))], inner: [add(end, mul(nEnd, -we)), add(knee, mul(nKnee, -wk))] };
  };

  const L = leg(hipL, 25, 27, 1);
  const R = leg(hipR, 26, 28, -1);
  // Đi vòng: eo phải -> eo trái -> ống trái (ngoài xuống, trong lên) -> đáy quần -> ống phải (trong xuống, ngoài lên)
  fillShape(ctx, [waistR, waistL, ...L.outer, ...L.inner, crotch, ...[...R.inner].reverse(), ...[...R.outer].reverse()], color, opacity);
}

// Dán ảnh thật của sản phẩm (đã tách nền) lên người: căn theo đường vai / đường hông, xoay theo độ nghiêng của người,
// kéo giãn cho khớp từ cổ áo tới gấu áo (áo) hoặc từ cạp tới gối / mắt cá (quần), rộng thêm theo size.
// Tỉ lệ bề ngang đo trên ảnh trải phẳng của shop: ảnh áo (gồm 2 tay áo) ≈ 1,75 lần khoảng cách 2 vai,
// ảnh quần ≈ 2,4 lần khoảng cách 2 khớp hông.
function drawPhoto(ctx, P, garment, f, cutout, opacity) {
  let origin, angle, top, bottom, width;
  if (garment.kind === 'bottom') {
    const hipL = P(23), hipR = P(24);
    const hw = dist(hipL, hipR);
    const midH = lerp(hipL, hipR, 0.5);
    const end = garment.length === 'short'
      ? lerp(midH, lerp(P(25), P(26), 0.5), 0.9)
      : lerp(P(27), P(28), 0.5);
    origin = midH;
    angle = Math.atan2(hipL.y - hipR.y, hipL.x - hipR.x);
    top = -hw * 0.6; // cạp quần nằm trên khớp hông
    bottom = dist(midH, end) + hw * (garment.length === 'short' ? 0 : 0.15);
    width = hw * 2.4 * f;
  } else {
    const sL = P(11), sR = P(12), hipL = P(23), hipR = P(24);
    const sw = dist(sL, sR);
    const midS = lerp(sL, sR, 0.5);
    const torso = dist(midS, lerp(hipL, hipR, 0.5));
    origin = midS;
    angle = Math.atan2(sL.y - sR.y, sL.x - sR.x);
    top = -sw * 0.18; // cổ áo nhô trên đường vai
    bottom = torso * (garment.outer ? 1.2 : 1.12);
    width = sw * 1.75 * f;
  }

  // Ảnh trong MediaPipe: điểm 11 (vai trái của người) nằm bên phải ảnh -> góc từ vai phải sang vai trái là chiều ngang
  ctx.save();
  ctx.globalAlpha = opacity;
  ctx.translate(origin.x, origin.y);
  ctx.rotate(angle);
  ctx.drawImage(cutout, -width / 2, top, width, bottom - top);
  ctx.restore();
}

// cutout: ảnh sản phẩm đã tách nền (garmentImage.js); không có thì vẽ hình áo / quần tô màu
export function drawGarment(ctx, points, garment, diff, color, width, height, opacity = 0.85, cutout = null) {
  const P = (i) => (points[i] ? { x: points[i].x * width, y: points[i].y * height } : null);
  const f = 1 + easeOf(diff) * 1.6; // hệ số nới rộng theo size
  if (cutout) drawPhoto(ctx, P, garment, f, cutout, opacity);
  else if (garment.kind === 'bottom') drawBottom(ctx, P, garment, f, color, opacity);
  else drawTop(ctx, P, garment, f, color, opacity);
}
