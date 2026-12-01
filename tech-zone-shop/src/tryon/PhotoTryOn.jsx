import React, { useEffect, useRef, useState } from 'react';
import { drawGarment } from './drawGarment2D';
import { poseUsable } from './pose';

// Ảnh khách tải lên + áo/quần vẽ đè theo tư thế MediaPipe nhận dạng được.
// cutout: ảnh thật của sản phẩm đã tách nền (nếu tách được), không có thì vẽ hình áo/quần tô màu
export default function PhotoTryOn({ photoUrl, points, poseStatus, garment, color, diff, cutout }) {
  const canvasRef = useRef(null);
  const [image, setImage] = useState(null);
  const [opacity, setOpacity] = useState(cutout ? 1 : 0.85);

  useEffect(() => {
    if (!photoUrl) return;
    const img = new Image();
    img.onload = () => setImage(img);
    img.src = photoUrl;
  }, [photoUrl]);

  const usable = poseUsable(points, garment.kind);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !image) return;
    // Thu ảnh cho vừa khung (tối đa 900px cạnh dài, CSS co tiếp theo khung hiển thị)
    const scale = Math.min(1, 900 / Math.max(image.naturalWidth, image.naturalHeight));
    canvas.width = Math.round(image.naturalWidth * scale);
    canvas.height = Math.round(image.naturalHeight * scale);
    const ctx = canvas.getContext('2d');
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    if (usable) drawGarment(ctx, points, garment, diff, color, canvas.width, canvas.height, opacity, cutout);
  }, [image, points, usable, garment, diff, color, opacity, cutout]);

  const message =
    poseStatus === 'loading' ? 'Đang nhận dạng tư thế trong ảnh (lần đầu mất vài giây)...'
      : poseStatus === 'error' ? 'Không tải được mô hình nhận dạng (cần kết nối Internet). Bạn vẫn xem được mô hình 3D.'
      : poseStatus === 'done' && !usable ? (garment.kind === 'bottom'
        ? 'Không thấy rõ hông và đầu gối. Hãy dùng ảnh toàn thân, đứng thẳng, nhìn thẳng.'
        : 'Không thấy rõ vai và hông. Hãy dùng ảnh nửa người trở lên, đứng thẳng, nhìn thẳng.')
      : null;

  return (
    <div className="w-full h-full flex flex-col">
      <div className="flex-1 min-h-0 flex items-center justify-center bg-stone-100">
        <canvas ref={canvasRef} className="max-w-full max-h-full object-contain" />
      </div>
      <div className="px-3 py-2 text-xs border-t border-stone-200 bg-white flex items-center gap-3 flex-wrap">
        {message ? (
          <span className={poseStatus === 'loading' ? 'text-stone-500' : 'text-amber-700'}>{message}</span>
        ) : (
          <>
            <label htmlFor="tryon-opacity" className="text-stone-600">Độ đậm trang phục</label>
            <input id="tryon-opacity" type="range" min="0.3" max="1" step="0.05" value={opacity}
              onChange={(e) => setOpacity(Number(e.target.value))} className="w-32" />
            <span className="text-stone-400">Hình minh hoạ vị trí và độ rộng, không phải ảnh chụp thật</span>
          </>
        )}
      </div>
    </div>
  );
}
