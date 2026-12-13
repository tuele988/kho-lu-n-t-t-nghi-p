import React, { useEffect, useMemo, useRef, useState } from 'react';
import Mannequin3D from './Mannequin3D';
import PhotoTryOn from './PhotoTryOn';
import { garmentOf, productColor } from './garment';
import { loadGarmentImage } from './garmentImage';
import { cropFace, detectPose } from './pose';
import { INK, NAVY, RUST } from '../theme';
import { API_BASE } from '../config';

const API = `${API_BASE}/api/tryon`;
const PROFILE_KEY = 'tryon_profile';
const MAX_PHOTO_MB = 10;

const FIT_COLORS = {
  'Vừa': '#15803d', 'Vừa (free size)': '#15803d', 'Hơi chật': '#b45309', 'Hơi rộng': '#b45309', 'Chật': '#b91c1c', 'Rộng': '#b91c1c',
};

const loadProfile = () => {
  try {
    return JSON.parse(localStorage.getItem(PROFILE_KEY)) || {};
  } catch {
    return {};
  }
};

// Phòng thử đồ ảo: nhập chiều cao / cân nặng (+ ảnh toàn thân nếu muốn) -> gợi ý size, xem mô hình 3D hoặc ảnh 2D
export default function TryOnModal({ product, onClose, onPickSize }) {
  const saved = loadProfile();
  const [height, setHeight] = useState(saved.height ?? '');
  const [weight, setWeight] = useState(saved.weight ?? '');
  const [gender, setGender] = useState(saved.gender ?? 'nam');
  const [photo, setPhoto] = useState(null); // { url, image }
  const [points, setPoints] = useState(null);
  const [poseStatus, setPoseStatus] = useState('idle'); // idle | loading | done | error
  const [faceUrl, setFaceUrl] = useState(null);
  const [advice, setAdvice] = useState(null);
  const [size, setSize] = useState(null);
  const [tab, setTab] = useState('3d');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [color, setColor] = useState('#64748b');
  // Ảnh sản phẩm của shop đã tách nền: { cutout, texture, color } | null (không có ảnh / không tách được) | undefined (đang xử lý)
  const [garmentImage, setGarmentImage] = useState(undefined);

  const garment = useMemo(() => garmentOf(product.category), [product.category]);

  useEffect(() => {
    let alive = true;
    loadGarmentImage(product.img).then(async (result) => {
      if (!alive) return;
      setGarmentImage(result);
      setColor(result?.color ?? (await productColor(product)));
    });
    return () => {
      alive = false;
    };
  }, [product]);

  // Đóng bằng phím Esc
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  // Giải phóng ảnh cũ khi đổi ảnh / đóng cửa sổ
  useEffect(() => () => photo && URL.revokeObjectURL(photo.url), [photo]);

  // Mỗi lần chọn ảnh một mã mới: kết quả nhận dạng của ảnh cũ về sau không được ghi đè lên ảnh mới
  const poseRequest = useRef(0);

  const onPhoto = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) return setError('Vui lòng chọn file ảnh (JPG, PNG...)');
    if (file.size > MAX_PHOTO_MB * 1024 * 1024) return setError(`Ảnh tối đa ${MAX_PHOTO_MB}MB`);
    setError('');

    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = async () => {
      setPhoto({ url, image });
      setPoints(null);
      setFaceUrl(null);
      setTab('photo');
      setPoseStatus('loading');
      const requestId = ++poseRequest.current;
      try {
        const found = await detectPose(image);
        if (requestId !== poseRequest.current) return; // khách đã chọn ảnh khác
        setPoints(found);
        setFaceUrl(cropFace(image, found));
        setPoseStatus('done');
      } catch (err) {
        if (requestId !== poseRequest.current) return;
        console.error('Lỗi nhận dạng tư thế:', err);
        setPoseStatus('error');
      }
    };
    image.onerror = () => setError('Không đọc được ảnh này, bạn thử ảnh khác nhé');
    image.src = url;
  };

  const submit = async (e) => {
    e.preventDefault();
    const h = Number(height), w = Number(weight);
    if (!(h >= 120 && h <= 220)) return setError('Chiều cao phải từ 120 đến 220 cm');
    if (!(w >= 30 && w <= 200)) return setError('Cân nặng phải từ 30 đến 200 kg');
    setError('');
    setLoading(true);
    try {
      const res = await fetch(`${API}/size-advice?productId=${product.id}&height=${h}&weight=${w}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Không lấy được gợi ý size');
      setAdvice(data);
      setSize(data.recommendedSize ?? data.fits?.[0]?.size ?? null);
      localStorage.setItem(PROFILE_KEY, JSON.stringify({ height: h, weight: w, gender }));
    } catch (err) {
      setError(err.message === 'Failed to fetch' ? 'Không kết nối được máy chủ, bạn thử lại sau nhé' : err.message);
    } finally {
      setLoading(false);
    }
  };

  const fit = advice?.fits?.find((f) => f.size === size);
  const diff = fit?.diff ?? 0;
  const ready = advice && Number(height) && Number(weight);

  return (
    <div className="fixed inset-0 z-[10000] bg-black/50 flex items-center justify-center p-3" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Phòng thử đồ ảo"
        onClick={(e) => e.stopPropagation()}
        className="bg-white rounded-md shadow-2xl w-full max-w-5xl max-h-[95vh] overflow-hidden flex flex-col"
        style={{ color: INK }}
      >
        <div className="flex items-center justify-between px-5 py-3 border-b border-stone-200">
          <div>
            <h2 className="font-display text-xl">Phòng thử đồ ảo</h2>
            <p className="text-xs text-stone-500">{product.name}</p>
          </div>
          <button onClick={onClose} aria-label="Đóng" className="text-2xl leading-none px-2 text-stone-500 hover:text-stone-800">×</button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto md:overflow-hidden grid md:grid-cols-[320px_1fr]">
          {/* Cột trái: số đo, ảnh, size */}
          <div className="p-5 border-b md:border-b-0 md:border-r border-stone-200 md:overflow-y-auto">
            <form onSubmit={submit} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <label className="text-sm">
                  <span className="block text-stone-600 mb-1">Chiều cao (cm)</span>
                  <input type="number" inputMode="numeric" min="120" max="220" value={height} onChange={(e) => setHeight(e.target.value)}
                    placeholder="170" className="w-full border border-stone-300 rounded-sm px-3 py-2" required />
                </label>
                <label className="text-sm">
                  <span className="block text-stone-600 mb-1">Cân nặng (kg)</span>
                  <input type="number" inputMode="numeric" min="30" max="200" value={weight} onChange={(e) => setWeight(e.target.value)}
                    placeholder="65" className="w-full border border-stone-300 rounded-sm px-3 py-2" required />
                </label>
              </div>
              <div className="text-sm flex gap-4">
                {[['nam', 'Nam'], ['nu', 'Nữ']].map(([value, label]) => (
                  <label key={value} className="flex items-center gap-1.5 cursor-pointer">
                    <input type="radio" name="gender" value={value} checked={gender === value} onChange={() => setGender(value)} />
                    {label}
                  </label>
                ))}
              </div>

              <div className="text-sm">
                <span className="block text-stone-600 mb-1">Ảnh toàn thân (không bắt buộc)</span>
                <label className="flex items-center justify-center gap-2 border border-dashed border-stone-400 rounded-sm px-3 py-3 cursor-pointer hover:bg-stone-50">
                  <span aria-hidden>📷</span>
                  <span>{photo ? 'Đổi ảnh khác' : 'Chọn ảnh từ máy'}</span>
                  <input type="file" accept="image/*" onChange={onPhoto} className="sr-only" />
                </label>
                <p className="text-xs text-stone-500 mt-1">Ảnh chỉ xử lý trên trình duyệt của bạn, không gửi lên máy chủ.</p>
              </div>

              {error && <p className="text-sm" style={{ color: RUST }} role="alert">{error}</p>}

              <button type="submit" disabled={loading} className="w-full text-white text-sm font-semibold uppercase tracking-widest py-3 rounded-sm disabled:opacity-60" style={{ backgroundColor: NAVY }}>
                {loading ? 'Đang tính...' : advice ? 'Cập nhật' : 'Thử đồ'}
              </button>
            </form>

            {advice && (
              <div className="mt-5 text-sm">
                <p className="mb-1">
                  BMI {advice.bmi} · Gợi ý: <b>{advice.recommendedSize ?? '—'}</b>
                </p>
                <p className="text-stone-600 mb-3 first-letter:uppercase">{advice.message}</p>
                {advice.fits?.length > 0 && (
                  <>
                    <p className="font-semibold mb-2">Chọn size để xem độ vừa</p>
                    <div className="flex flex-wrap gap-2">
                      {advice.fits.map((f) => (
                        <button key={f.size} type="button" onClick={() => setSize(f.size)} aria-pressed={size === f.size}
                          className="px-3 py-1.5 rounded-sm text-left"
                          style={{ border: `1px solid ${size === f.size ? NAVY : '#D8D0BF'}`, background: size === f.size ? '#eef2ff' : 'transparent' }}>
                          <span className="block font-semibold">{f.size}</span>
                          <span className="block text-xs" style={{ color: FIT_COLORS[f.fit] ?? '#57534e' }}>{f.fit}</span>
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </div>
            )}
          </div>

          {/* Cột phải: hình 3D / ảnh 2D */}
          <div className="flex flex-col min-h-[420px] md:min-h-0">
            <div className="flex border-b border-stone-200 text-sm" role="tablist">
              {[['3d', 'Mô hình 3D'], ['photo', 'Ảnh của bạn (2D)']].map(([key, label]) => (
                <button key={key} role="tab" aria-selected={tab === key} onClick={() => setTab(key)}
                  disabled={key === 'photo' && !photo}
                  className="px-4 py-2.5 font-semibold disabled:text-stone-300 disabled:cursor-not-allowed"
                  style={{ borderBottom: `2px solid ${tab === key ? NAVY : 'transparent'}` }}>
                  {label}
                </button>
              ))}
              {fit && (
                <span className="ml-auto self-center mr-4 text-xs font-semibold" style={{ color: FIT_COLORS[fit.fit] }}>
                  Size {size}: {fit.fit}
                </span>
              )}
            </div>

            <div className="flex-1 min-h-[380px] relative">
              {!ready ? (
                <div className="absolute inset-0 flex items-center justify-center text-center text-stone-500 text-sm p-6">
                  Nhập chiều cao, cân nặng rồi bấm "Thử đồ" để dựng người mẫu theo số đo của bạn.
                </div>
              ) : tab === '3d' ? (
                <div className="absolute inset-0">
                  <Mannequin3D height={Number(height)} weight={Number(weight)} gender={gender} garment={garment} color={color} diff={diff}
                    faceUrl={faceUrl} texture={garmentImage?.texture} />
                  <p className="absolute bottom-2 left-0 right-0 text-center text-xs text-stone-400 pointer-events-none">Kéo để xoay · cuộn để phóng to</p>
                </div>
              ) : (
                <div className="absolute inset-0">
                  <PhotoTryOn photoUrl={photo?.url} points={points} poseStatus={poseStatus} garment={garment} color={color} diff={diff}
                    cutout={garmentImage?.cutout} />
                </div>
              )}
              {ready && garmentImage === null && (
                <p className="absolute top-2 left-2 right-2 text-xs text-amber-700 bg-white/80 rounded-sm px-2 py-1">
                  {product.img
                    ? 'Ảnh sản phẩm không phải ảnh trải phẳng nền trơn nên không tách được, đang hiển thị theo màu sản phẩm.'
                    : 'Sản phẩm chưa có ảnh, đang hiển thị theo màu sản phẩm.'}
                </p>
              )}
            </div>

            {size && (
              <div className="px-4 py-3 border-t border-stone-200 flex items-center justify-end gap-3">
                <span className="text-xs text-stone-500 mr-auto">Hình minh hoạ theo số đo ước lượng, độ vừa thực tế có thể chênh lệch.</span>
                <button onClick={() => { onPickSize?.(size); onClose(); }} className="text-white text-sm font-semibold px-5 py-2.5 rounded-sm" style={{ backgroundColor: NAVY }}>
                  Chọn size {size}
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
