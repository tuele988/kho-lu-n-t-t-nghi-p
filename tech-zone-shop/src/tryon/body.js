// Số đo cơ thể (mét) ước lượng từ chiều cao, cân nặng, giới tính – dùng để dựng người mẫu 3D.
// Tỉ lệ dọc theo chuẩn tỉ lệ cơ thể người (≈ 7,5 đầu); bề ngang co giãn theo BMI so với người cân đối (BMI 22).
export const bodyShape = ({ height, weight, gender }) => {
  const h = height / 100;
  const bmi = weight / (h * h);
  const w = Math.min(1.6, Math.max(0.72, Math.pow(bmi / 22, 0.75))); // hệ số độ đầy đặn
  const female = gender === 'nu';

  return {
    h,
    bmi,
    // Độ cao các mốc (tính từ sàn)
    y: {
      ankle: 0.04 * h,
      knee: 0.285 * h,
      crotch: 0.47 * h,
      hip: 0.52 * h,
      waist: 0.61 * h,
      chest: 0.72 * h,
      shoulder: 0.815 * h,
      neck: 0.86 * h,
      head: 0.93 * h,
    },
    // Bán kính (nửa bề ngang) các vòng, độ sâu thân người = 0.7 lần bề ngang
    r: {
      head: 0.062 * h,
      neck: 0.03 * h,
      chest: 0.1 * h * w * (female ? 0.93 : 1),
      waist: 0.082 * h * w * (female ? 0.86 : 1),
      hip: 0.095 * h * w * (female ? 1.1 : 1),
      upperArm: 0.026 * h * w,
      foreArm: 0.02 * h * Math.sqrt(w),
      thigh: 0.044 * h * w * (female ? 1.05 : 1),
      calf: 0.028 * h * Math.sqrt(w),
    },
    shoulderHalf: 0.125 * h * (female ? 0.9 : 1) * (0.9 + 0.1 * w),
    armLength: 0.33 * h,
    depth: 0.7,
  };
};
