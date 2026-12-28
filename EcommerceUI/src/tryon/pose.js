// Nhận dạng tư thế người trong ảnh bằng MediaPipe Pose Landmarker (chạy ngay trong trình duyệt, ảnh không gửi lên server).
// Trả về 33 điểm khớp (toạ độ 0..1 theo ảnh): 0 mũi, 7/8 tai, 11/12 vai, 13/14 khuỷu tay, 15/16 cổ tay,
// 23/24 hông, 25/26 đầu gối, 27/28 mắt cá chân (số lẻ là bên trái của người trong ảnh).

const WASM_URL = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.2.3/wasm';
const MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task';

let landmarkerPromise = null;

// Nạp thư viện + mô hình một lần (lần đầu mất vài giây), các lần sau dùng lại
const getLandmarker = () => {
  landmarkerPromise ??= (async () => {
    const { FilesetResolver, PoseLandmarker } = await import('@mediapipe/tasks-vision');
    const fileset = await FilesetResolver.forVisionTasks(WASM_URL);
    return PoseLandmarker.createFromOptions(fileset, {
      baseOptions: { modelAssetPath: MODEL_URL, delegate: 'CPU' },
      runningMode: 'IMAGE',
      numPoses: 1,
    });
  })().catch((err) => {
    landmarkerPromise = null; // lỗi mạng -> lần sau thử lại
    throw err;
  });
  return landmarkerPromise;
};

export const detectPose = async (image) => {
  const landmarker = await getLandmarker();
  let points = null;
  landmarker.detect(image, (result) => {
    points = result.landmarks[0]?.map((p) => ({ x: p.x, y: p.y, visibility: p.visibility ?? 1 })) ?? null;
  });
  return points;
};

// Áo chỉ cần thấy rõ hai vai: ảnh thẻ / ảnh bán thân không thấy hông thì drawGarment2D ước lượng hông từ hai vai
const REQUIRED = { top: [11, 12], bottom: [23, 24, 25, 26] };

// Ảnh có thấy rõ các khớp cần để vẽ áo (hai vai) hoặc quần (hông + gối) không
export const poseUsable = (points, kind) =>
  Boolean(points) && REQUIRED[kind].every((i) => (points[i]?.visibility ?? 0) > 0.5);

// Cắt vùng mặt (dựa vào mũi và hai tai) thành ảnh vuông để làm mặt cho người mẫu 3D
export const cropFace = (image, points, size = 256) => {
  if (!points || (points[0]?.visibility ?? 0) < 0.5) return null;
  const W = image.naturalWidth;
  const H = image.naturalHeight;
  const nose = points[0];
  const earSpan = Math.abs(points[7].x - points[8].x) * W;
  const side = Math.max(earSpan * 1.35, W * 0.06);
  const cx = nose.x * W;
  const cy = nose.y * H - side * 0.08;

  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  canvas.getContext('2d').drawImage(image, cx - side / 2, cy - side / 2, side, side, 0, 0, size, size);
  return canvas.toDataURL('image/jpeg', 0.9);
};
