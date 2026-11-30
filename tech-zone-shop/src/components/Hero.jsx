import React from 'react';
// Import Swiper React components & styles
import { Swiper, SwiperSlide } from 'swiper/react';
import { Autoplay, EffectFade, Pagination } from 'swiper/modules';

import 'swiper/css';
import 'swiper/css/pagination';
import 'swiper/css/effect-fade';

import { INK, RUST, NAVY, IVORY, SAND } from '../theme';

// Mảng dữ liệu các Slide
const SLIDES = [
  {
    id: 1,
    index: '01',
    collection: 'Thu Đông 2026',
    titleMain: 'Phong cách',
    titleAccent: 'của riêng bạn',
    desc: 'Những thiết kế tối giản, chất liệu chọn lọc — mặc đẹp mỗi ngày không cần cố gắng.',
    img: 'https://images.unsplash.com/photo-1515886657613-9f3515b0c78f?w=1200&q=80',
    tag: 'SS/26',
    buttonText: 'Khám phá ngay',
    link: '#bestsellers',
  },
  {
    id: 2,
    index: '02',
    collection: 'Xu Hướng Đô Thị 2026',
    titleMain: 'Cảm hứng',
    titleAccent: 'góc phố hiện đại',
    desc: 'Thoải mái di chuyển, phom dáng thanh lịch giúp bạn tự tin trong mọi cuộc hẹn công sở hay dạo phố.',
    img: 'https://images.unsplash.com/photo-1485968579580-b6d095142e6e?w=1200&q=80',
    tag: 'Urban/26',
    buttonText: 'Xem xu hướng',
    link: '#products',
  },
  {
    id: 3,
    index: '03',
    collection: 'Tối Giản Tinh Tế 2026',
    titleMain: 'Sự kết hợp',
    titleAccent: 'bền vững & đẳng cấp',
    desc: 'Sử dụng 100% sợi hữu cơ tự nhiên, mang lại sự êm ái tối đa và bảo vệ làn da của bạn.',
    img: 'https://images.unsplash.com/photo-1509631179647-0177331693ae?w=1200&q=80',
    tag: 'Eco/26',
    buttonText: 'Trải nghiệm chất liệu',
    link: '#products',
  },
];

export default function Hero() {
  return (
    <section
      className="font-body relative overflow-hidden"
      style={{ background: `linear-gradient(160deg, ${IVORY} 0%, ${IVORY} 55%, ${SAND} 100%)` }}
    >
      <Swiper
        modules={[Autoplay, EffectFade, Pagination]}
        effect={'fade'}
        fadeEffect={{ crossFade: true }}
        speed={1100}
        autoplay={{ delay: 5000, disableOnInteraction: false }}
        pagination={{ el: '.hero-progress', clickable: true, type: 'progressbar' }}
        className="hero-swiper"
      >
        {SLIDES.map((slide, i) => (
          <SwiperSlide key={slide.id}>
            <div className="max-w-7xl mx-auto px-6 pt-16 pb-20 md:pt-20 md:pb-24 grid grid-cols-1 md:grid-cols-12 gap-10 items-center">

              {/* Bên trái: Nội dung chữ */}
              <div className="md:col-span-5 relative z-10 hero-copy">
                <div className="flex items-baseline gap-4 mb-8">
                  <span
                    className="font-display text-sm"
                    style={{ color: RUST }}
                  >
                    {slide.index} / 03
                  </span>
                  <span className="h-px flex-1 max-w-[64px]" style={{ backgroundColor: '#C3D2D5' }} />
                  <span className="text-sm" style={{ color: '#6E838A' }}>{slide.collection}</span>
                </div>

                <h1
                  className="font-display leading-[1.02] mb-7"
                  style={{ color: INK, fontSize: 'clamp(2.75rem, 6vw, 4.75rem)', fontWeight: 500 }}
                >
                  <span className="block">{slide.titleMain}</span>
                  <span className="block" style={{ color: RUST }}>{slide.titleAccent}</span>
                </h1>

                <p className="text-base leading-relaxed mb-9 max-w-sm" style={{ color: '#48575D' }}>
                  {slide.desc}
                </p>

                <div className="flex items-center gap-8">
                  <a
                    href={slide.link}
                    className="hero-cta relative inline-flex items-center text-sm font-semibold px-7 py-3 rounded-full overflow-hidden"
                    style={{ color: IVORY, backgroundColor: INK }}
                  >
                    {slide.buttonText}
                  </a>
                  <a
                    href="#products"
                    className="text-sm font-medium underline underline-offset-4 transition-opacity hover:opacity-70"
                    style={{ color: '#48575D' }}
                  >
                    Xem tất cả
                  </a>
                </div>
              </div>

              {/* Bên phải: Hình ảnh */}
              <div className="md:col-span-7 relative">
                <div className="relative ml-auto max-w-md md:max-w-lg">
                  <div
                    className="absolute -inset-4 rounded-sm hidden md:block"
                    style={{ border: `1px solid #C3D2D5` }}
                  />
                  <div className="overflow-hidden rounded-sm shadow-xl relative">
                    <img
                      src={slide.img}
                      alt={slide.collection}
                      className="hero-img w-full h-[420px] md:h-[520px] object-cover"
                    />
                  </div>
                  <div
                    className="absolute -bottom-6 -left-6 rounded-sm shadow-lg px-5 py-4 hidden sm:block"
                    style={{ backgroundColor: NAVY, zIndex: 20 }}
                  >
                    <p className="font-display italic text-white text-lg leading-none">{slide.tag}</p>
                    <p className="text-[10px] tracking-widest text-white/60 mt-1">New Arrivals</p>
                  </div>
                </div>
              </div>

            </div>
          </SwiperSlide>
        ))}
      </Swiper>

      {/* Thanh tiến trình thay cho chấm tròn — thể hiện thời gian tự chuyển slide */}
      <div className="hero-progress relative h-[2px] max-w-7xl mx-auto mx-6" style={{ backgroundColor: '#D2DFE0' }} />

      {/* CSS: hiệu ứng chuyển động khi slide active + progress bar + nút CTA */}
      <style>{`
        .hero-progress {
          margin-left: 1.5rem;
          margin-right: 1.5rem;
        }
        .hero-progress .swiper-pagination-progressbar-fill {
          background: ${RUST};
        }

        .hero-copy > * {
          opacity: 0;
          transform: translateY(14px);
          animation: heroRise 0.7s ease forwards;
        }
        .hero-copy > *:nth-child(1) { animation-delay: 0.05s; }
        .hero-copy > *:nth-child(2) { animation-delay: 0.15s; }
        .hero-copy > *:nth-child(3) { animation-delay: 0.25s; }
        .hero-copy > *:nth-child(4) { animation-delay: 0.35s; }
        @keyframes heroRise {
          to { opacity: 1; transform: translateY(0); }
        }

        .swiper-slide:not(.swiper-slide-active) .hero-copy > * {
          animation: none;
          opacity: 0;
        }

        .hero-img {
          transform: scale(1.08);
          transition: transform 6s ease;
        }
        .swiper-slide-active .hero-img {
          transform: scale(1);
        }

        .hero-cta::after {
          content: '';
          position: absolute;
          inset: 0;
          background: ${RUST};
          transform: translateX(-101%);
          transition: transform 0.35s ease;
          z-index: -1;
        }
        .hero-cta:hover::after {
          transform: translateX(0);
        }

        @media (prefers-reduced-motion: reduce) {
          .hero-copy > *, .hero-img { animation: none !important; transition: none !important; opacity: 1 !important; transform: none !important; }
        }
      `}</style>
    </section>
  );
}