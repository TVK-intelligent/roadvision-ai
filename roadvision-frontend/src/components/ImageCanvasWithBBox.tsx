import React, { useState } from 'react';
import { AiDetection } from '../types';
import { AlertCircle, Maximize2, Minimize2 } from 'lucide-react';

interface ImageCanvasProps {
  imageUrl: string;
  aiDetection?: AiDetection;
  className?: string;
}

export const ImageCanvasWithBBox: React.FC<ImageCanvasProps> = ({
  imageUrl,
  aiDetection,
  className = '',
}) => {
  const [naturalSize, setNaturalSize] = useState<{ width: number; height: number } | null>(null);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);

  const handleImageLoad = (e: React.SyntheticEvent<HTMLImageElement>) => {
    const img = e.currentTarget;
    if (img.naturalWidth && img.naturalHeight) {
      setNaturalSize({ width: img.naturalWidth, height: img.naturalHeight });
    }
  };

  const hasValidBox =
    Boolean(aiDetection) &&
    ((aiDetection?.boxes && aiDetection.boxes.length > 0) ||
     (Boolean(aiDetection?.className) && aiDetection?.className !== 'NONE' && (aiDetection?.bboxWidth || 0) > 0));

  const topPct = naturalSize && aiDetection?.bboxY != null && naturalSize.height > 0
    ? (aiDetection.bboxY / naturalSize.height) * 100
    : 0;

  const leftPct = naturalSize && aiDetection?.bboxX != null && naturalSize.width > 0
    ? (aiDetection.bboxX / naturalSize.width) * 100
    : 0;

  const widthPct = naturalSize && aiDetection?.bboxWidth != null && naturalSize.width > 0
    ? (aiDetection.bboxWidth / naturalSize.width) * 100
    : 0;

  const heightPct = naturalSize && aiDetection?.bboxHeight != null && naturalSize.height > 0
    ? (aiDetection.bboxHeight / naturalSize.height) * 100
    : 0;

  const renderImageContent = (isModal = false) => (
    <div className="relative inline-block max-w-full max-h-full">
      <img
        src={imageUrl}
        alt="Hiện trường sự cố"
        className={`max-w-full ${isModal ? 'max-h-[80vh]' : 'max-h-[520px]'} object-contain rounded-xl block shadow-md`}
        crossOrigin="anonymous"
        onLoad={handleImageLoad}
      />

      {/* Lớp SVG Polygon ôm sát đường bao đối tượng (Segmentation Contour) */}
      {naturalSize &&
        naturalSize.width > 0 &&
        naturalSize.height > 0 &&
        aiDetection?.boxes &&
        aiDetection.boxes.some((b) => Array.isArray(b.polygon) && b.polygon.length >= 3) && (
          <svg
            viewBox={`0 0 ${naturalSize.width} ${naturalSize.height}`}
            preserveAspectRatio="none"
            className="absolute inset-0 w-full h-full pointer-events-none z-[5]"
          >
            {aiDetection.boxes.map((box, idx) => {
              if (!Array.isArray(box.polygon) || box.polygon.length < 3) return null;
              const isCrack = box.className?.includes('CRACK');
              const isFlood = box.className?.includes('FLOOD');
              const isObstacle = box.className?.includes('OBSTACLE');
              const stroke = isCrack
                ? '#f59e0b'
                : isFlood
                  ? '#06b6d4'
                  : isObstacle
                    ? '#f43f5e'
                    : '#2563eb';
              const fill = isCrack
                ? 'rgba(245, 158, 11, 0.22)'
                : isFlood
                  ? 'rgba(6, 182, 212, 0.22)'
                  : isObstacle
                    ? 'rgba(244, 63, 94, 0.22)'
                    : 'rgba(37, 99, 235, 0.22)';
              const pointsAttr = box.polygon
                .filter((pt) => Array.isArray(pt) && pt.length >= 2)
                .map((pt) => `${pt[0]},${pt[1]}`)
                .join(' ');
              if (!pointsAttr) return null;
              return (
                <polygon
                  key={`poly-${idx}`}
                  points={pointsAttr}
                  fill={fill}
                  stroke={stroke}
                  strokeWidth={Math.max(2, naturalSize.width / 260)}
                  strokeLinejoin="round"
                />
              );
            })}
          </svg>
        )}

      {/* Render danh sách TẤT CẢ các Hộp bao Bounding Box của AI */}
      {naturalSize && naturalSize.width > 0 && naturalSize.height > 0 && (
        <>
          {aiDetection?.boxes && aiDetection.boxes.length > 0 ? (
            aiDetection.boxes.map((box, idx) => {
              const hasPolygon = Array.isArray(box.polygon) && box.polygon.length >= 3;
              const bTop = (box.y / naturalSize.height) * 100;
              const bLeft = (box.x / naturalSize.width) * 100;
              const bW = (box.width / naturalSize.width) * 100;
              const bH = (box.height / naturalSize.height) * 100;

              // Phân màu hộp bao theo loại hư hỏng để trực quan chuyên nghiệp
              const isCrack = box.className?.includes('CRACK');
              const isFlood = box.className?.includes('FLOOD');
              const isObstacle = box.className?.includes('OBSTACLE');

              const borderColor = isCrack
                ? 'border-amber-500 shadow-[0_0_10px_rgba(245,158,11,0.5)]'
                : isFlood
                ? 'border-cyan-500 shadow-[0_0_10px_rgba(6,182,212,0.5)]'
                : isObstacle
                ? 'border-rose-500 shadow-[0_0_10px_rgba(244,63,94,0.5)]'
                : 'border-blue-500 shadow-[0_0_10px_rgba(59,130,246,0.5)]';

              const badgeColor = isCrack
                ? 'bg-amber-500 text-slate-950'
                : isFlood
                ? 'bg-cyan-500 text-slate-950'
                : isObstacle
                ? 'bg-rose-500 text-white'
                : 'bg-blue-600 text-white';

              // Thuật toán chống va chạm nhãn (Smart Badge Anti-Collision):
              // Tự động phân tầng (-top-6, -top-11, top-1, bottom-1) để các nhãn không bao giờ che khuất nhau
              let badgePositionClass = '-top-6 left-0';
              if (bTop < 7) {
                badgePositionClass = 'top-1 left-1';
              } else {
                // Kiểm tra va chạm với các box phía trước có vị trí gần kề (Delta X < 22% và Delta Y < 8%)
                const isNearPrevious = (aiDetection.boxes || []).slice(0, idx).some((prev) => {
                  const prevLeft = (prev.x / naturalSize.width) * 100;
                  const prevTop = (prev.y / naturalSize.height) * 100;
                  return Math.abs(prevLeft - bLeft) < 22 && Math.abs(prevTop - bTop) < 8;
                });

                if (isNearPrevious) {
                  // Phân tầng so le: đưa lên tầng trên (-top-11) hoặc nằm bên trong box nếu box đủ cao
                  if (bH > 15) {
                    badgePositionClass = 'top-1 left-1';
                  } else if (bTop > 14) {
                    badgePositionClass = '-top-11 left-0';
                  } else {
                    badgePositionClass = '-bottom-6 left-0';
                  }
                }
              }

              return (
                <div
                  key={idx}
                  className={`absolute rounded transition-all duration-300 pointer-events-none ${
                    hasPolygon ? 'border border-dashed opacity-85' : 'border-2'
                  } ${borderColor}`}
                  style={{
                    top: `${Math.max(0, bTop)}%`,
                    left: `${Math.max(0, bLeft)}%`,
                    width: `${Math.min(100 - bLeft, bW)}%`,
                    height: `${Math.min(100 - bTop, bH)}%`,
                  }}
                >
                  {/* Nhãn loại hư hại và độ tin cậy - tự động chống va chạm và phóng to khi rê chuột */}
                  <div
                    className={`absolute font-mono text-xs font-bold px-2 py-0.5 rounded shadow-md flex items-center gap-1 whitespace-nowrap pointer-events-auto cursor-default hover:z-30 transition-transform hover:scale-105 z-10 ${badgePositionClass} ${badgeColor}`}
                  >
                    <span>⚠️ #{idx + 1}</span>
                    <span>
                      {box.className?.includes('DEFECT')
                        ? 'Cần sửa lại'
                        : box.className === 'POTHOLE'
                        ? 'Ổ gà'
                        : box.className === 'ROAD_CRACK'
                        ? 'Vết nứt'
                        : box.className === 'ROAD_FLOODING'
                        ? 'Ngập úng'
                        : box.className === 'ROAD_OBSTACLE'
                        ? (aiDetection?.obstacleDetail ? `Vật cản: ${aiDetection.obstacleDetail.split('/')[0].trim()}` : 'Vật cản')
                        : box.className}
                    </span>
                    <span className="opacity-90">
                      ({(box.confidence * 100).toFixed(1)}%)
                    </span>
                  </div>
                </div>
              );
            })
          ) : hasValidBox ? (
            <div
              className="absolute border-2 border-blue-500 rounded transition-all duration-300 shadow-[0_0_10px_rgba(59,130,246,0.5)] pointer-events-none"
              style={{
                top: `${Math.max(0, topPct)}%`,
                left: `${Math.max(0, leftPct)}%`,
                width: `${Math.min(100 - leftPct, widthPct)}%`,
                height: `${Math.min(100 - topPct, heightPct)}%`,
              }}
            >
              <div
                className={`absolute font-mono text-xs font-bold px-2 py-0.5 rounded shadow-md flex items-center gap-1 whitespace-nowrap z-10 bg-blue-600 text-white ${
                  topPct < 8 ? 'top-1 left-1' : '-top-6 left-0'
                }`}
              >
                <span>⚠️</span>
                <span>
                  {aiDetection?.className?.includes('DEFECT')
                    ? 'Cần sửa lại'
                    : aiDetection?.className === 'POTHOLE'
                    ? 'Ổ gà'
                    : aiDetection?.className === 'ROAD_CRACK'
                    ? 'Vết nứt'
                    : aiDetection?.className === 'ROAD_FLOODING'
                    ? 'Ngập úng'
                    : aiDetection?.className === 'ROAD_OBSTACLE'
                    ? (aiDetection?.obstacleDetail ? `Vật cản: ${aiDetection.obstacleDetail.split('/')[0].trim()}` : 'Vật cản')
                    : aiDetection?.className}
                </span>
                <span className="opacity-90">
                  ({((aiDetection?.confidence || 0) * 100).toFixed(1)}%)
                </span>
              </div>
            </div>
          ) : null}
        </>
      )}
    </div>
  );

  return (
    <>
      <div className={`relative overflow-hidden rounded-2xl bg-slate-950 flex items-center justify-center p-3 border border-outline-variant/30 ${className}`}>
        {renderImageContent(false)}

        {/* Nút phóng to toàn màn hình */}
        <button
          type="button"
          onClick={() => setIsFullscreen(true)}
          className="absolute top-3 right-3 z-10 p-2 rounded-xl bg-black/60 hover:bg-black/80 text-white backdrop-blur-sm shadow border border-white/20 transition-all hover:scale-105"
          title="Phóng to ảnh toàn màn hình để quan sát chi tiết"
        >
          <Maximize2 className="w-4 h-4" />
        </button>

        {/* Thông báo trạng thái khi không có hộp bao */}
        {!hasValidBox && (
          <div className="absolute bottom-3 left-3 right-3 bg-surface-container-lowest/90 backdrop-blur-sm border border-outline-variant/40 rounded-lg px-3 py-2 flex items-center gap-2 text-xs text-on-surface shadow-sm">
            <AlertCircle className="w-4 h-4 text-secondary shrink-0" />
            <span>
              {aiDetection
                ? `Chưa nhận diện rõ hư hỏng ở mức ${Math.round((aiDetection.activeThreshold ?? 0.20) * 100)}% (${aiDetection.inferenceMs || 0}ms). Bạn có thể kéo mức lọc xuống thấp hơn hoặc gửi ảnh để nhân viên kiểm tra trực tiếp.`
                : 'Đang chuẩn bị phân tích ảnh...'}
            </span>
          </div>
        )}
      </div>

      {/* Fullscreen Lightbox Modal */}
      {isFullscreen && (
        <div className="fixed inset-0 z-[10000] bg-black/90 backdrop-blur-md flex flex-col p-4 md:p-6 animate-in fade-in">
          <div className="flex items-center justify-between pb-3 border-b border-white/10 text-white">
            <div className="flex items-center gap-2">
              <span className="font-bold text-base">Xem ảnh kích thước lớn</span>
              {naturalSize && (
                <span className="text-xs font-mono text-white/70 bg-white/10 px-2 py-0.5 rounded">
                  {naturalSize.width} x {naturalSize.height} px
                </span>
              )}
            </div>
            <button
              onClick={() => setIsFullscreen(false)}
              className="px-4 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white font-bold text-xs flex items-center gap-1.5 transition-colors"
            >
              <Minimize2 className="w-4 h-4" />
              <span>Đóng</span>
            </button>
          </div>

          <div className="flex-1 flex items-center justify-center p-2 overflow-auto">
            {renderImageContent(true)}
          </div>
        </div>
      )}
    </>
  );
};
