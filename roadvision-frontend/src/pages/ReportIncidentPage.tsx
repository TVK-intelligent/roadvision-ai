import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { incidentApi } from '../services/incidentApi';
import { getApiErrorMessage } from '../services/axiosClient';
import { MapPicker } from '../components/MapPicker';
import { ImageCanvasWithBBox } from '../components/ImageCanvasWithBBox';
import { Category, NearbyIncidentCheckResponse } from '../types';
import { useToast } from '../components/Toast';
import { useAuth } from '../context/AuthContext';
import { AuthModal } from '../components/AuthModal';
import { PageHeader } from '../components/ui/PageHeader';
import { preprocessImage } from '../utils/imagePreprocess';
import { extractGpsFromExif } from '../utils/exifGps';
import { reverseGeocodeAddress, forwardGeocodeAddress, getIpLocationFallback } from '../utils/geoAddress';
import { Upload, MapPin, CheckCircle2, AlertCircle, Loader2, Crosshair, Search, ShieldAlert, Zap, Layers, Image as ImageIcon, ThumbsUp, LogIn, ChevronDown, CircleAlert, GitBranch, Waves, Construction, AlertTriangle, Copy, Navigation, Ban, Clock, X } from 'lucide-react';

interface AiPreviewResult {
  className: string;
  confidence: number;
  bboxX: number;
  bboxY: number;
  bboxWidth: number;
  bboxHeight: number;
  count?: number;
  classCounts?: Record<string, number>;
  boxes?: Array<{
    x: number;
    y: number;
    width: number;
    height: number;
    confidence: number;
    className: string;
  }>;
  estimatedSeverity?: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  footprintPercent?: number;
  activeThreshold?: number;
  imageWidth?: number;
  imageHeight?: number;
  inferenceMs: number;
}

export const ReportIncidentPage: React.FC = () => {
  const navigate = useNavigate();
  const toast = useToast();
  const { user, isAuthenticated, refreshUserProfile } = useAuth();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState<boolean>(false);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [noticeModal, setNoticeModal] = useState<{
    open: boolean;
    tone: 'danger' | 'warning';
    title: string;
    message: string;
    hint?: string;
  }>({ open: false, tone: 'warning', title: '', message: '' });

  // Làm mới hồ sơ uy tín/trạng thái khóa mỗi khi người dùng mở trang gửi phản ánh
  useEffect(() => {
    if (isAuthenticated) {
      refreshUserProfile();
    }
  }, [isAuthenticated]);

  const suspendedUntilMs = user?.suspendedUntil ? new Date(user.suspendedUntil).getTime() : 0;
  const isSuspended = Boolean(isAuthenticated && suspendedUntilMs > nowMs);
  const isRestricted = Boolean(
    isAuthenticated &&
      !isSuspended &&
      user?.role === 'ROLE_CITIZEN' &&
      ((user.spamStrikes ?? 0) >= 3 || (user.reputationScore ?? 50) < 100)
  );

  // Bộ đếm ngược thời gian mở khóa theo từng giây khi đang bị tạm khóa
  useEffect(() => {
    if (!isSuspended) return;
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isSuspended]);

  const formatViDateTime = (ms: number): string => {
    const d = new Date(ms);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  };

  const formatCountdown = (remainingMs: number): string => {
    const totalSec = Math.max(0, Math.floor(remainingMs / 1000));
    const days = Math.floor(totalSec / 86400);
    const hours = Math.floor((totalSec % 86400) / 3600);
    const mins = Math.floor((totalSec % 3600) / 60);
    const secs = totalSec % 60;
    const parts: string[] = [];
    if (days > 0) parts.push(`${days} ngày`);
    parts.push(`${String(hours).padStart(2, '0')} giờ`);
    parts.push(`${String(mins).padStart(2, '0')} phút`);
    parts.push(`${String(secs).padStart(2, '0')} giây`);
    return parts.join(' ');
  };

  const [rawFile, setRawFile] = useState<File | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [aiResult, setAiResult] = useState<AiPreviewResult | null>(null);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [enableEnhance, setEnableEnhance] = useState<boolean>(true);
  const [optimizationStats, setOptimizationStats] = useState<{ origKB: number; optKB: number } | null>(null);

  // Ngưỡng phát hiện AI tùy chỉnh (Confidence Threshold Slider: 0.15 -> 0.85, mặc định 0.20 để bắt trọn các vật cản/hư hại ngoài thực tế)
  const [confidenceThreshold, setConfidenceThreshold] = useState<number>(0.20);

  // Phân loại sự cố (Hỗ trợ đa lựa chọn / Multi-select khi hiện trường có nhiều loại hư hại)
  const [selectedCategories, setSelectedCategories] = useState<Category[]>(['ROAD_OBSTACLE']);
  const [category, setCategory] = useState<Category>('ROAD_OBSTACLE');

  // Vị trí GPS mặc định (Hà Nam / Thanh Liêm theo yêu cầu thực tế của người dùng)
  const [latitude, setLatitude] = useState<number>(20.436036);
  const [longitude, setLongitude] = useState<number>(105.904596);
  const [originalLatitude, setOriginalLatitude] = useState<number | null>(null);
  const [originalLongitude, setOriginalLongitude] = useState<number | null>(null);
  const [gpsAccuracy, setGpsAccuracy] = useState<number | null>(null);
  const [address, setAddress] = useState<string>('Thanh Liêm, Hà Nam');

  const [title, setTitle] = useState<string>('');
  const [description, setDescription] = useState<string>('');
  const [isScanning, setIsScanning] = useState<boolean>(false);
  const [isLocating, setIsLocating] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Xác định Khu Quản Lý Đường Bộ Toàn Quốc (Cục Đường Bộ VN - 63 Tỉnh Thành)
  // Trạng thái kiểm tra trùng lặp không gian (Spatial Deduplication)
  const [nearbyDuplicate, setNearbyDuplicate] = useState<NearbyIncidentCheckResponse | null>(null);
  const [isCheckingNearby, setIsCheckingNearby] = useState<boolean>(false);
  const [dismissDuplicate, setDismissDuplicate] = useState<boolean>(false);

  const checkNearby = async (lat: number, lng: number) => {
    try {
      setIsCheckingNearby(true);
      const res = await incidentApi.checkNearbyDuplicate({
        latitude: lat,
        longitude: lng,
        category: selectedCategories[0],
        radius: 25,
      });
      if (res.data.hasNearbyDuplicate && res.data.existingIncident) {
        setNearbyDuplicate(res.data);
        setDismissDuplicate(false);
      } else {
        setNearbyDuplicate(null);
      }
    } catch {
      // Ignored
    } finally {
      setIsCheckingNearby(false);
    }
  };

  useEffect(() => {
    checkNearby(latitude, longitude);
  }, []);

  // Tự động định vị địa chỉ ngược với cơ chế dự phòng đa tầng (BigDataCloud -> Nominatim -> Coordinates Fallback)
  const reverseGeocode = async (lat: number, lng: number) => {
    try {
      const addr = await reverseGeocodeAddress(lat, lng);
      if (addr) {
        setAddress(addr);
      }
    } catch {
      setAddress(`Vị trí [${lat.toFixed(5)}, ${lng.toFixed(5)}]`);
    }
  };

  // Tra cứu tọa độ khi người dùng nhập địa chỉ chữ hoặc dán tọa độ
  const handleSearchAddress = async () => {
    if (!address.trim()) return;
    setIsLocating(true);
    setErrorMsg(null);
    try {
      const result = await forwardGeocodeAddress(address);
      if (result) {
        setLatitude(result.lat);
        setLongitude(result.lng);
        checkNearby(result.lat, result.lng);
        if (result.displayName) {
          setAddress(result.displayName);
        }
        toast.success(`Đã định vị thành công: ${result.displayName.split(',')[0]}`);
      } else {
        toast.warning(
          'Không tìm thấy địa chỉ này trên bản đồ. Bạn có thể bấm chọn trực tiếp trên bản đồ bên dưới nhé.'
        );
      }
    } catch {
      toast.warning('Chưa thể tìm địa chỉ tự động. Bạn hãy bấm chọn trực tiếp trên bản đồ bên dưới nhé.');
    } finally {
      setIsLocating(false);
    }
  };

  // Lấy vị trí GPS hiện tại từ thiết bị (có fallback IP mạng cực mạnh khi chạy PC/máy tính bàn)
  const handleGetCurrentLocation = () => {
    setIsLocating(true);

    const applyPos = async (lat: number, lng: number, acc?: number, isIpFallback = false) => {
      setLatitude(lat);
      setLongitude(lng);
      setOriginalLatitude(lat);
      setOriginalLongitude(lng);
      if (acc) setGpsAccuracy(acc);
      const addr = await reverseGeocodeAddress(lat, lng);
      setAddress(addr);
      checkNearby(lat, lng);
      setIsLocating(false);

      if (isIpFallback) {
        toast.info(
          `Đã định vị tạm thời gần khu vực ${addr.split(',')[0]}. Bạn có thể bấm trực tiếp lên bản đồ để chọn chính xác hơn.`,
          'Định vị qua mạng'
        );
      } else {
        toast.success('Đã lấy được vị trí hiện tại của bạn!');
      }
    };

    if (!navigator.geolocation) {
      // Thiết bị không hỗ trợ Geolocation -> Thử ngay IP fallback
      getIpLocationFallback().then((ipPos) => {
        if (ipPos) {
          applyPos(ipPos.lat, ipPos.lng, 5000, true);
        } else {
          setIsLocating(false);
          toast.warning('Trình duyệt chưa hỗ trợ tự động lấy vị trí. Bạn vui lòng bấm chọn trực tiếp trên bản đồ nhé.');
        }
      });
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        applyPos(pos.coords.latitude, pos.coords.longitude, pos.coords.accuracy, false);
      },
      async (err) => {
        console.warn('Geolocation error, trying IP network fallback:', err.message);
        // Khi GPS vệ tinh thất bại (PC máy bàn không có chip GPS hoặc timeout), fallback ngay sang IP Geolocation
        const ipPos = await getIpLocationFallback();
        if (ipPos) {
          applyPos(ipPos.lat, ipPos.lng, 5000, true);
        } else {
          setIsLocating(false);
          toast.info(
            'Chưa lấy được vị trí tự động trên thiết bị này. Bạn hãy bấm chọn trực tiếp trên bản đồ bên dưới nhé.'
          );
        }
      },
      { enableHighAccuracy: false, timeout: 4000, maximumAge: 60000 }
    );
  };

  // Khi người dùng nhấp hoặc kéo marker trên bản đồ
  const handleLocationChange = (lat: number, lng: number) => {
    setLatitude(lat);
    setLongitude(lng);
    reverseGeocode(lat, lng);
    checkNearby(lat, lng);
  };

  // Hàm thực hiện quét AI từ tệp ảnh và ngưỡng tin cậy
  const runAiAnalysis = async (file: File, thresh: number) => {
    setIsScanning(true);
    const scanFormData = new FormData();
    scanFormData.append('image', file);

    try {
      const res = await incidentApi.analyzeImage(scanFormData, thresh);
      const data = res.data;
      // Giữ nguyên nhãn phân loại chuẩn xác từ AI backend (đã qua kiểm định lòng hốc trắc địa)
      if (data.boxes && data.boxes.length > 0) {
        const counts: Record<string, number> = {};
        for (const b of data.boxes) {
          counts[b.className] = (counts[b.className] || 0) + 1;
        }
        data.classCounts = counts;
      }

      setAiResult(data);

      // Tự động gợi ý loại sự cố & tiêu đề dựa trên kết quả phát hiện AI
      if (data.boxes && data.boxes.length > 0) {
        const counts: Record<string, number> = data.classCounts || {};
        const detectedCats: Category[] = [];
        if (counts['POTHOLE']) detectedCats.push('POTHOLE');
        if (counts['ROAD_CRACK']) detectedCats.push('ROAD_CRACK');
        if (counts['ROAD_FLOODING']) detectedCats.push('ROAD_FLOODING');
        if (counts['ROAD_OBSTACLE']) detectedCats.push('ROAD_OBSTACLE');

        const totalCount = data.count || data.boxes.length;
        const loc = address.split(',')[0] || 'hiện trường';

        if (detectedCats.length > 1) {
          // ĐA SỰ CỐ: TỰ ĐỘNG TÍCH CHỌN TẤT CẢ CÁC LOẠI PHÁT HIỆN ĐƯỢC
          setSelectedCategories(detectedCats);
          setCategory('COMPLEX_DAMAGE');

          const labelParts: string[] = [];
          if (counts['POTHOLE']) labelParts.push(`${counts['POTHOLE']} ổ gà`);
          if (counts['ROAD_CRACK']) labelParts.push(`${counts['ROAD_CRACK']} vết nứt`);
          if (counts['ROAD_FLOODING']) labelParts.push(`${counts['ROAD_FLOODING']} điểm ngập`);
          if (counts['ROAD_OBSTACLE']) labelParts.push(`${counts['ROAD_OBSTACLE']} ${data.obstacleDetail ? data.obstacleDetail.toLowerCase() : 'vật cản'}`);
          const labelStr = labelParts.join(', ');

          setTitle(`Mặt đường bị hư hỏng kết hợp (${labelStr}) tại ${loc}`);
          setDescription(
            `Đoạn đường xuất hiện đồng thời ${totalCount} vị trí hư hại gồm: ${labelStr}. Mặt đường xuống cấp gây mất an toàn giao thông, đề nghị đội duy tu kiểm tra và xử lý.`
          );
          toast.info(
            `Hệ thống nhận diện thấy nhiều sự cố: ${labelStr} (${(data.confidence * 100).toFixed(1)}%)`,
            'Kết quả nhận diện ảnh'
          );
        } else {
          const singleCat = detectedCats[0] || (data.boxes[0].className as Category) || 'POTHOLE';
          setSelectedCategories([singleCat]);
          setCategory(singleCat);
          const count = counts[singleCat] || totalCount;

          const subDetail = (data as any).incidentDetail || data.obstacleDetail || '';

          if (singleCat === 'POTHOLE') {
            const isSinkhole = subDetail.toLowerCase().includes('tử thần') || subDetail.toLowerCase().includes('hàm ếch');
            const isRutting = subDetail.toLowerCase().includes('lún') || subDetail.toLowerCase().includes('vệt bánh');
            const isManhole = subDetail.toLowerCase().includes('cống') || subDetail.toLowerCase().includes('hố ga');

            if (isSinkhole) {
              setTitle(`Hố sụt lún sâu nguy hiểm tại ${loc}`);
              setDescription(
                `Mặt đường bị sụt lún tạo hố sâu khoét hàm ếch dưới lòng đường rất nguy hiểm cho xe cộ qua lại. Cần căng dây rào chắn cảnh báo ngay và cử người kiểm tra xử lý gấp.`
              );
            } else if (isRutting) {
              setTitle(`Mặt đường bị hằn lún vệt bánh xe tại ${loc}`);
              setDescription(
                `Làn đường xuất hiện các vệt trũng lún kéo dài theo bánh xe tải, mặt đường lượn sóng làm lệch tay lái người đi đường. Đề nghị kiểm tra cào phẳng vá lại mặt đường.`
              );
            } else if (isManhole) {
              setTitle(`Miệng cống / nắp hố ga sụt lún tại ${loc}`);
              setDescription(
                `Nắp cống/hố ga bị nứt vỡ hoặc sụt lún thấp hơn mặt đường tạo gờ thụt sâu nguy hiểm. Cần cắm cọc tiêu cảnh báo ngay và thay nắp, nâng lại cao độ bằng phẳng.`
              );
            } else {
              setTitle(`Mặt đường bị ổ gà tại ${loc}`);
              setDescription(
                `Mặt đường xuất hiện ${count} vị trí ổ gà sâu, mép nứt nham nhở gây nguy hiểm cho người đi xe máy. Đề nghị đội duy tu sớm kiểm tra vá lại.`
              );
            }
          } else if (singleCat === 'ROAD_CRACK') {
            const isTreeRoot = subDetail.toLowerCase().includes('rễ cây') || subDetail.toLowerCase().includes('trồi lún');
            const isTalus = subDetail.toLowerCase().includes('taluy') || subDetail.toLowerCase().includes('đèo dốc');
            const isLongitudinal = subDetail.toLowerCase().includes('dọc');

            if (isTreeRoot) {
              setTitle(`Mặt đường bị nứt trồi gồ ghề tại ${loc}`);
              setDescription(
                `Mặt đường bị nứt toác và trồi lên gồ ghề, xe cộ qua lại dễ bị lạng tay lái. Đề nghị kiểm tra san phẳng lại.`
              );
            } else if (isTalus) {
              setTitle(`Vết nứt mép đường dốc tại ${loc}`);
              setDescription(
                `Mép đường xuất hiện vết nứt kéo dài, có nguy cơ sạt lở khi mưa. Cần kiểm tra hiện trường và căng dây cảnh báo.`
              );
            } else if (isLongitudinal) {
              setTitle(`Vết nứt dài dọc mặt đường tại ${loc}`);
              setDescription(
                `Mặt đường xuất hiện vết nứt xẻ dài dọc theo làn xe chạy, khe nứt hở gây khó khăn cho xe máy. Cần sớm kiểm tra trám khe nứt.`
              );
            } else {
              setTitle(`Mặt đường bị nứt toác tại ${loc}`);
              setDescription(
                `Mặt đường xuất hiện vết nứt kéo dài gây gập ghềnh cho xe cộ qua lại. Đề nghị đội duy tu sớm kiểm tra và trám khe nứt tránh lan rộng.`
              );
            }
          } else if (singleCat === 'ROAD_FLOODING') {
            const isCauseway = subDetail.toLowerCase().includes('ngầm tràn') || subDetail.toLowerCase().includes('chảy xiết');
            const isUnderpass = subDetail.toLowerCase().includes('hầm chui');

            if (isCauseway) {
              setTitle(`Ngầm tràn ngập nước chảy xiết tại ${loc}`);
              setDescription(
                `Nước lũ tràn qua mặt đường ngầm dâng cao và chảy xiết nguy hiểm. Cần lập tức bố trí rào chắn barie hai đầu và cấm các phương tiện cố vượt qua.`
              );
            } else if (isUnderpass) {
              setTitle(`Hầm chui bị ngập nước sâu tại ${loc}`);
              setDescription(
                `Hầm chui dân sinh bị ngập úng nước sâu sau mưa lớn, xe cộ không thể lưu thông qua được. Cần rào chắn hướng dẫn đi lối khác và bơm hút nước.`
              );
            } else {
              setTitle(`Điểm ngập úng nước đọng tại ${loc}`);
              setDescription(
                `Đoạn đường bị ngập úng nước đọng thành vũng lớn che khuất mặt đường, gây khó khăn cho phương tiện qua lại. Đề nghị kiểm tra khơi thông miệng cống rãnh thoát nước.`
              );
            }
          } else {
            const specificObst = data.obstacleDetail || (data as any).incidentDetail || 'vật cản / chướng ngại vật';
            const isRockfall = specificObst.toLowerCase().includes('đá tảng') || specificObst.toLowerCase().includes('sạt lở đèo');
            const isFallenTree = specificObst.toLowerCase().includes('cây');
            const isTire = specificObst.toLowerCase().includes('lốp') || specificObst.toLowerCase().includes('vỏ lốp');
            const isFoamOrCrate = specificObst.toLowerCase().includes('thùng xốp') || specificObst.toLowerCase().includes('bàn ghế');
            const isBarrier = specificObst.toLowerCase().includes('rào chắn') || specificObst.toLowerCase().includes('chóp nón');

            if (isRockfall) {
              setTitle(`Đá sạt lở rơi xuống lòng đường tại ${loc}`);
              setDescription(
                `Đất đá từ vách núi/taluy rơi xuống nằm giữa làn đường xe chạy, gây nguy hiểm cho xe cộ lưu thông. Cần cử người hoặc máy xúc đến dọn dẹp sớm.`
              );
            } else if (isFallenTree) {
              setTitle(`Cây xanh gãy đổ chắn ngang đường tại ${loc}`);
              setDescription(
                `Cây xanh bị gãy đổ ngả ra lòng đường, choán hết lối đi gây cản trở và ùn tắc giao thông. Đề nghị cử người đến cưa dọn giải tỏa hiện trường ngay.`
              );
            } else if (isTire) {
              setTitle(`Vỏ lốp xe rơi vãi trên đường tại ${loc}`);
              setDescription(
                `Có vỏ lốp xe tải cũ rơi vãi nằm trên làn đường xe chạy. Cần thu dọn ngay vào lề tránh nguy cơ va quẹt tai nạn cho phương tiện qua lại.`
              );
            } else if (isFoamOrCrate) {
              setTitle(`Vật dụng chiếm dụng lòng đường tại ${loc}`);
              setDescription(
                `Có thùng hộp, vật dụng chiếm dụng lòng lề đường cản trở các phương tiện lưu thông. Đề nghị kiểm tra thu dọn để thông thoáng đường xá.`
              );
            } else if (isBarrier) {
              setTitle(`Rào chắn / cọc tiêu cản trở giao thông tại ${loc}`);
              setDescription(
                `Rào chắn/cọc tiêu đặt sai vị trí hoặc bị xô đổ gây cản trở dòng xe chạy. Đề nghị kiểm tra và sắp xếp lại gọn gàng đảm bảo an toàn.`
              );
            } else {
              setTitle(`Chướng ngại vật trên mặt đường tại ${loc}`);
              setDescription(
                `Xuất hiện ${count} vị trí chướng ngại vật (${specificObst.toLowerCase()}) trên lòng đường. Đề nghị tổ duy tu kiểm tra và thu dọn giải phóng hiện trường.`
              );
            }
          }
          toast.info(
            `Hệ thống nhận diện thấy ${count} ${
              singleCat === 'POTHOLE' ? 'ổ gà' :
              singleCat === 'ROAD_CRACK' ? 'vết nứt' :
              singleCat === 'ROAD_FLOODING' ? 'điểm ngập' :
              (data.obstacleDetail ? data.obstacleDetail.toLowerCase() : 'vật cản')
            } (${(data.confidence * 100).toFixed(1)}%)`,
            'Kết quả nhận diện ảnh'
          );
        }
      } else {
        setSelectedCategories(['ROAD_OBSTACLE']);
        setCategory('ROAD_OBSTACLE');
        setTitle(`Phản ánh sự cố đường bộ tại ${address.split(',')[0] || 'hiện trường'}`);
        if (!description) {
          setDescription(`Mặt đường có dấu hiệu hư hỏng hoặc vật cản cần được kiểm tra và xử lý.`);
        }
        toast.info('Đã xem ảnh xong: Chưa nhận diện rõ sự cố trong ảnh này', 'Kết quả kiểm tra ảnh');
      }
    } catch (err: any) {
      console.warn('Lỗi khi gọi API phân tích AI:', err);
      const msg = getApiErrorMessage(err, 'Không thể phân tích ảnh tự động');
      setErrorMsg(`Chưa thể phân tích ảnh: ${msg}`);
      toast.error(msg, 'Phân tích ảnh');
    } finally {
      setIsScanning(false);
    }
  };

  // Tiền xử lý ảnh (tự động xoay EXIF, resize 1600px, tăng tương phản) trước khi gửi AI
  const processAndAnalyze = async (file: File, thresh: number, enhance: boolean) => {
    setRawFile(file);
    setIsScanning(true);
    let finalFile = file;
    let finalPreviewUrl = '';

    try {
      const opt = await preprocessImage(file, {
        maxDimension: 1600,
        enhanceContrast: enhance,
      });
      finalFile = opt.file;
      finalPreviewUrl = opt.previewUrl;
      setOptimizationStats({
        origKB: Math.round(opt.originalSize / 1024),
        optKB: Math.round(opt.optimizedSize / 1024),
      });
    } catch (err) {
      console.warn('Lỗi khi tiền xử lý ảnh:', err);
      finalPreviewUrl = URL.createObjectURL(file);
    }

    setSelectedFile(finalFile);
    setPreviewUrl(finalPreviewUrl);
    setErrorMsg(null);
    setAiResult(null);

    // Tự động kiểm tra và trích xuất tọa độ GPS từ thẻ EXIF của ảnh chụp hiện trường
    try {
      const exifCoord = await extractGpsFromExif(file);
      if (exifCoord) {
        setLatitude(exifCoord.latitude);
        setLongitude(exifCoord.longitude);
        reverseGeocode(exifCoord.latitude, exifCoord.longitude);
        checkNearby(exifCoord.latitude, exifCoord.longitude);
        toast.success(
          `Đã tự động lấy vị trí từ ảnh chụp (${exifCoord.latitude.toFixed(5)}, ${exifCoord.longitude.toFixed(5)})!`,
          'Đã lấy vị trí từ ảnh'
        );
      }
    } catch {
      // Bỏ qua nếu ảnh không có thẻ EXIF GPS
    }

    await runAiAnalysis(finalFile, thresh);
  };

  // Drag & drop xử lý tệp ảnh
  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      const file = e.dataTransfer.files[0];
      if (file.size > 25 * 1024 * 1024) {
        toast.error('Ảnh lớn hơn 25MB rồi, bạn vui lòng chọn ảnh nhẹ hơn nhé');
        return;
      }
      await processAndAnalyze(file, confidenceThreshold, enableEnhance);
    }
  };

  // Khi chọn ảnh: Tải preview và gửi ngay qua API /analyze để AI quét trực tiếp
  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      if (file.size > 25 * 1024 * 1024) {
        toast.error('Ảnh lớn hơn 25MB rồi, bạn vui lòng chọn ảnh nhẹ hơn nhé');
        return;
      }
      await processAndAnalyze(file, confidenceThreshold, enableEnhance);
    }
  };

  // Khi bật/tắt chế độ tăng cường tương phản AI
  const handleToggleEnhance = async (checked: boolean) => {
    setEnableEnhance(checked);
    if (rawFile) {
      await processAndAnalyze(rawFile, confidenceThreshold, checked);
      toast.info(
        checked
          ? 'Đã bật làm rõ ảnh cho vết nứt và ổ gà'
          : 'Đã tắt chế độ làm rõ ảnh',
        'Xử lý ảnh'
      );
    }
  };

  // Khi người dùng thay đổi Slider ngưỡng tin cậy
  const handleThresholdChange = (newThresh: number) => {
    setConfidenceThreshold(newThresh);
    if (selectedFile) {
      runAiAnalysis(selectedFile, newThresh);
    }
  };

  // Xử lý khi người dùng bấm tích / bỏ chọn loại sự cố (hỗ trợ tích chọn đồng thời nhiều loại)
  const handleToggleCategory = (cat: Category) => {
    let next: Category[];
    if (selectedCategories.includes(cat)) {
      if (selectedCategories.length > 1) {
        next = selectedCategories.filter((c) => c !== cat);
      } else {
        // Luôn giữ ít nhất 1 loại được chọn
        return;
      }
    } else {
      next = [...selectedCategories, cat];
    }
    setSelectedCategories(next);
    const primaryCat = next.length > 1 ? 'COMPLEX_DAMAGE' : next[0];
    setCategory(primaryCat);

    // Cập nhật tiêu đề & mô tả gợi ý
    const loc = address.split(',')[0] || 'hiện trường';
    const catLabels = next.map((c) =>
      c === 'POTHOLE' ? 'Ổ gà' :
      c === 'ROAD_CRACK' ? 'Vết nứt' :
      c === 'ROAD_FLOODING' ? 'Ngập úng' :
      c === 'ROAD_OBSTACLE' ? 'Vật cản' : 'Hư hại'
    );
    if (next.length > 1) {
      setTitle(`Phát hiện ${catLabels.join(' & ')} tại ${loc}`);
      if (!description || description.startsWith('AI phát hiện') || description.startsWith('Hiện trường')) {
        setDescription(`Hiện trường có nhiều loại sự cố gồm: ${catLabels.join(', ')}. Nhờ đội kỹ thuật kiểm tra và xử lý sớm giúp người dân.`);
      }
    } else {
      const c = next[0];
      if (c === 'POTHOLE') setTitle(`Ổ gà mặt đường tại ${loc}`);
      else if (c === 'ROAD_CRACK') setTitle(`Vết nứt vỡ mặt đường tại ${loc}`);
      else if (c === 'ROAD_FLOODING') setTitle(`Ngập úng cản trở giao thông tại ${loc}`);
      else setTitle(`Chướng ngại vật / vật cản tại ${loc}`);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAuthenticated || !user) {
      setIsAuthModalOpen(true);
      toast.warning('Bạn cần đăng nhập để gửi phản ánh nhé.');
      return;
    }

    if (isSuspended) {
      setNoticeModal({
        open: true,
        tone: 'danger',
        title: 'Tài khoản đang tạm khóa quyền gửi báo cáo',
        message: `Quyền gửi phản ánh của bạn đang bị tạm khóa đến ${formatViDateTime(suspendedUntilMs)}.`,
        hint: user.suspendReason || 'Vui lòng chờ hết thời gian tạm khóa hoặc liên hệ quản trị viên để được hỗ trợ.',
      });
      return;
    }

    if (!selectedFile) {
      toast.warning('Bạn vui lòng chọn hoặc chụp một bức ảnh chỗ đường hư hỏng nhé');
      setErrorMsg('Bạn vui lòng chọn hoặc chụp một bức ảnh chỗ đường hư hỏng nhé');
      return;
    }

    setIsSubmitting(true);
    setErrorMsg(null);

    const effectiveCategory = selectedCategories.length > 1 ? 'COMPLEX_DAMAGE' : (selectedCategories[0] || 'ROAD_OBSTACLE');

    const formData = new FormData();
    formData.append('image', selectedFile);
    formData.append('latitude', latitude.toString());
    formData.append('longitude', longitude.toString());
    if (originalLatitude) formData.append('originalLatitude', originalLatitude.toString());
    if (originalLongitude) formData.append('originalLongitude', originalLongitude.toString());
    if (gpsAccuracy) formData.append('gpsAccuracy', gpsAccuracy.toString());
    formData.append('title', title || 'Phản ánh sự cố mặt đường');
    formData.append('description', description);
    formData.append('address', address);
    formData.append('category', effectiveCategory);
    formData.append('categories', selectedCategories.join(','));
    formData.append('threshold', confidenceThreshold.toString());

    try {
      const res = await incidentApi.createIncident(formData);
      toast.success('Đã gửi phản ánh thành công! Cảm ơn bạn đã đóng góp.', 'Gửi thành công');
      navigate(`/incidents/${res.data.id}`);
    } catch (err: any) {
      const status = err?.response?.status;
      const msg = getApiErrorMessage(err, 'Không thể gửi phản ánh lúc này, vui lòng thử lại sau.');
      setErrorMsg(msg);
      if (status === 429) {
        setNoticeModal({
          open: true,
          tone: 'warning',
          title: 'Đã đạt giới hạn gửi phản ánh',
          message: msg,
          hint: isRestricted
            ? 'Tài khoản diện hạn chế chỉ được gửi tối đa 3 báo cáo trong vòng 10 phút. Vui lòng chờ ít phút rồi thử lại.'
            : 'Vui lòng chờ ít phút trước khi gửi thêm phản ánh mới để hệ thống xử lý ổn định.',
        });
      } else if (status === 400 && (msg.toLowerCase().includes('tạm khóa') || msg.toLowerCase().includes('quyền gửi'))) {
        refreshUserProfile();
        setNoticeModal({
          open: true,
          tone: 'danger',
          title: 'Tài khoản đang tạm khóa quyền gửi báo cáo',
          message: msg,
          hint: 'Mọi thắc mắc vui lòng liên hệ bộ phận quản trị để xem xét lại lịch sử vi phạm.',
        });
      } else {
        toast.error(msg, 'Gửi phản ánh chưa thành công');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Tiêu đề trang đồng bộ */}
      <PageHeader
        eyebrow="Gửi phản ánh nhanh"
        eyebrowIcon={<ImageIcon className="w-4 h-4 text-blue-600" />}
        eyebrowClassName="text-blue-700"
        title="Gửi phản ánh sự cố đường bộ"
        description="Chụp ảnh chỗ đường hư hỏng và chọn vị trí trên bản đồ. Hệ thống sẽ tự động nhận diện và chuyển đến đội kỹ thuật xử lý."
      />

      {!isAuthenticated && (
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 p-4 rounded-lg bg-amber-50 border border-amber-200 text-amber-900">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-md bg-amber-100 text-amber-700 shrink-0">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div className="text-xs space-y-0.5">
              <div className="font-semibold text-amber-900">Bạn chưa đăng nhập</div>
              <div className="text-amber-700">
                Hãy đăng nhập để gửi phản ánh mới hoặc bấm đồng tình với các sự cố xung quanh.
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setIsAuthModalOpen(true)}
            className="px-3.5 py-1.5 bg-amber-600 hover:bg-amber-700 text-white font-medium text-xs rounded-md shadow-xs transition-colors shrink-0 flex items-center gap-1.5"
          >
            <LogIn className="w-3.5 h-3.5" />
            <span>Đăng nhập ngay</span>
          </button>
        </div>
      )}

      {isSuspended && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-300 text-rose-900 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="p-2.5 rounded-lg bg-rose-100 text-rose-700 shrink-0 mt-0.5">
              <Ban className="w-5 h-5" />
            </div>
            <div className="space-y-1 text-xs">
              <div className="font-bold text-sm text-rose-900">
                Tài khoản đang bị tạm khóa quyền gửi phản ánh
              </div>
              <p className="text-rose-800">
                Thời điểm mở khóa: <strong className="font-mono">{formatViDateTime(suspendedUntilMs)}</strong>
              </p>
              <p className="text-rose-700">
                Lý do: {user?.suspendReason || 'Vi phạm quy định gửi tin báo sự cố.'}
              </p>
            </div>
          </div>
          <div className="px-3.5 py-2 rounded-lg bg-white border border-rose-200 text-rose-800 shrink-0 flex items-center gap-2">
            <Clock className="w-4 h-4 text-rose-600 shrink-0" />
            <div className="text-xs">
              <div className="text-[10px] uppercase tracking-wide text-rose-500 font-semibold">Mở khóa sau</div>
              <div className="font-mono font-bold text-rose-700">{formatCountdown(suspendedUntilMs - nowMs)}</div>
            </div>
          </div>
        </div>
      )}

      {isRestricted && (
        <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 flex items-start gap-3 text-xs">
          <div className="p-2 rounded-lg bg-amber-100 text-amber-700 shrink-0">
            <ShieldAlert className="w-4 h-4" />
          </div>
          <div className="space-y-0.5">
            <div className="font-semibold text-amber-900">
              Tài khoản đang ở diện hạn chế kiểm duyệt ({user?.reputationScore ?? 50}/1.000 điểm · {user?.spamStrikes ?? 0} lần vi phạm)
            </div>
            <p className="text-amber-800">
              Bạn chỉ có thể gửi tối đa <strong>3 báo cáo / 10 phút</strong> và các phản ánh mới sẽ được gắn cờ kiểm duyệt thủ công bởi quản trị viên. Hãy gửi báo cáo chính xác để khôi phục điểm uy tín.
            </p>
          </div>
        </div>
      )}

      {errorMsg && (
        <div className="p-3.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 flex items-center gap-3 text-xs">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Bố cục 2 Cột */}
      <form onSubmit={handleSubmit} className="relative">
        <fieldset disabled={isSuspended} className={`grid grid-cols-1 md:grid-cols-12 gap-6 border-0 p-0 m-0 min-w-0 ${isSuspended ? 'opacity-60 pointer-events-none select-none' : ''}`}>
        {/* Cột Trái: Upload & Khung AI Vision Real-time (5 cột) */}
        <div className="md:col-span-5 flex flex-col gap-4">
          <div className="bg-white p-5 rounded-lg border border-slate-200 shadow-xs flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-slate-900">Ảnh chụp hiện trường</span>
              <span className="text-[11px] text-blue-700 bg-blue-50 px-2 py-0.5 rounded-md font-medium border border-blue-100">
                AI hỗ trợ nhận diện
              </span>
            </div>

            {/* Khung thả ảnh hoặc hiển thị Bounding Box sau khi AI phân tích */}
            {previewUrl ? (
              <div className="flex flex-col gap-3">
                <div className="relative">
                  <ImageCanvasWithBBox
                    imageUrl={previewUrl}
                    aiDetection={
                      aiResult
                        ? {
                            className: aiResult.className,
                            confidence: aiResult.confidence,
                            bboxX: aiResult.bboxX,
                            bboxY: aiResult.bboxY,
                            bboxWidth: aiResult.bboxWidth,
                            bboxHeight: aiResult.bboxHeight,
                            count: aiResult.count,
                            boxes: aiResult.boxes || [],
                            inferenceMs: aiResult.inferenceMs,
                            activeThreshold: aiResult.activeThreshold,
                          }
                        : undefined
                    }
                    className="h-72 w-full"
                  />

                  {isScanning && (
                    <div className="absolute inset-0 bg-surface/80 backdrop-blur-sm flex flex-col items-center justify-center gap-2 rounded-xl">
                      <Loader2 className="w-8 h-8 text-primary animate-spin" />
                      <span className="font-mono text-xs font-bold text-primary">
                        Đang nhận diện sự cố trong ảnh...
                      </span>
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="text-xs text-primary font-semibold hover:underline"
                  >
                    Chọn ảnh khác
                  </button>
                </div>
              </div>
            ) : (
              <div
                onClick={() => fileInputRef.current?.click()}
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
                className={`relative aspect-square w-full rounded-lg border-2 border-dashed transition-colors flex flex-col items-center justify-center cursor-pointer overflow-hidden ${
                  isDragging
                    ? 'border-blue-600 bg-blue-50/50'
                    : 'border-slate-300 hover:border-blue-500 bg-slate-50 hover:bg-slate-100/50'
                }`}
              >
                <div className="flex flex-col items-center gap-3 p-6 text-center text-slate-500">
                  <div className="w-12 h-12 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
                    <Upload className="w-6 h-6" />
                  </div>
                  <div className="flex flex-col gap-1">
                    <span className="text-sm font-semibold text-slate-800">Kéo thả ảnh vào đây hoặc bấm để chọn ảnh</span>
                    <span className="text-xs text-slate-500">AI tự động nhận diện: Ổ gà, vết nứt, ngập úng, vật cản</span>
                  </div>
                  <span className="text-[11px] text-slate-400 bg-slate-200/60 px-2 py-0.5 rounded">
                    JPG, PNG, WEBP (Tối đa 25MB)
                  </span>
                </div>
              </div>
            )}

            {/* Hướng dẫn góc chụp thực địa */}
            {!previewUrl && (
              <div className="flex items-start gap-2.5 p-3 rounded-md bg-slate-50 border border-slate-200 text-xs text-slate-600">
                <div className="flex flex-col gap-0.5">
                  <span className="font-semibold text-slate-800">Mẹo chụp ảnh dễ nhận diện:</span>
                  <span className="text-[11px] leading-relaxed text-slate-500">
                    Giữ máy nghiêng khoảng <strong>45° – 60°</strong>, đứng cách chỗ hỏng <strong>1 – 2m</strong> và chụp rõ mặt đường xung quanh.
                  </span>
                </div>
              </div>
            )}

            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handleFileChange}
              className="hidden"
            />



            {/* Thông báo kết quả nhận diện rõ ràng cho người dùng */}
            {aiResult && (
              <div
                className={`p-3.5 rounded-xl text-xs flex items-start gap-3 transition-all ${
                  aiResult.className !== 'NONE' && (aiResult.count || 0) > 0
                    ? 'bg-blue-50/80 text-blue-900 border border-blue-200/80 shadow-xs'
                    : 'bg-slate-50 text-slate-700 border border-slate-200'
                }`}
              >
                {aiResult.className !== 'NONE' && (aiResult.count || 0) > 0 ? (
                  <>
                    <CheckCircle2 className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                    <div className="flex-1 space-y-1">
                      <div className="font-bold text-blue-950 flex items-center justify-between flex-wrap gap-1">
                        <span>
                          {(() => {
                            const counts: Record<string, number> = aiResult.classCounts || {};
                            if (!aiResult.classCounts && aiResult.boxes) {
                              for (const b of aiResult.boxes) {
                                counts[b.className] = (counts[b.className] || 0) + 1;
                              }
                            }
                            const parts: string[] = [];
                            if (counts['POTHOLE']) parts.push(`${counts['POTHOLE']} Ổ GÀ`);
                            if (counts['ROAD_CRACK']) parts.push(`${counts['ROAD_CRACK']} VẾT NỨT`);
                            if (counts['ROAD_FLOODING']) parts.push(`${counts['ROAD_FLOODING']} ĐIỂM NGẬP ÚNG`);
                            if (counts['ROAD_OBSTACLE']) parts.push(`${counts['ROAD_OBSTACLE']} CHƯỚNG NGẠI VẬT`);

                            if (parts.length > 1) {
                              return `Nhận diện nhiều sự cố: ${parts.join(' & ')}`;
                            } else if (parts.length === 1) {
                              return `Nhận diện được: ${parts[0]}`;
                            } else {
                              return `Nhận diện được: ${
                                aiResult.className === 'POTHOLE'
                                  ? (aiResult.count && aiResult.count > 1 ? `${aiResult.count} Ổ GÀ MẶT ĐƯỜNG` : 'Ổ GÀ MẶT ĐƯỜNG')
                                  : aiResult.className === 'ROAD_CRACK'
                                  ? (aiResult.count && aiResult.count > 1 ? `${aiResult.count} VẾT NỨT MẶT ĐƯỜNG` : 'VẾT NỨT MẶT ĐƯỜNG')
                                  : aiResult.className === 'ROAD_FLOODING'
                                  ? (aiResult.count && aiResult.count > 1 ? `${aiResult.count} ĐIỂM NGẬP ÚNG` : 'ĐIỂM NGẬP ÚNG')
                                  : (aiResult.count && aiResult.count > 1 ? `${aiResult.count} CHƯỚNG NGẠI VẬT` : 'CHƯỚNG NGẠI VẬT')
                              }`;
                            }
                          })()}
                        </span>
                        <span className="font-mono text-[10px] font-bold bg-blue-100 text-blue-700 px-2 py-0.5 rounded-full">
                          {(aiResult.confidence * 100).toFixed(1)}% tin cậy
                        </span>
                      </div>
                      <p className="text-blue-800 text-[11px] leading-relaxed">
                        Phát hiện {aiResult.count || 1} vị trí hư hỏng • Gợi ý mức độ: <strong className="uppercase">{aiResult.estimatedSeverity || 'TRUNG BÌNH'}</strong>.
                      </p>
                    </div>
                  </>
                ) : (
                  <>
                    <AlertCircle className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
                    <div>
                      <span className="font-bold text-slate-900 block">Chưa nhận diện rõ sự cố trong ảnh (ngưỡng &ge; {(confidenceThreshold * 100).toFixed(0)}%)</span>
                      <span className="text-[11px] text-slate-600">Không sao cả, bạn vẫn có thể chọn loại sự cố bên cạnh và gửi bình thường để nhân viên kiểm tra giúp bạn.</span>
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Cột Phải: Bản đồ GIS Tương Tác & Chi tiết vị trí (7 cột) */}
        <div className="md:col-span-7 flex flex-col gap-4">
          <div className="bg-white p-5 rounded-lg border border-slate-200 shadow-xs flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900">Vị trí & thông tin sự cố</h2>
              <button
                type="button"
                onClick={handleGetCurrentLocation}
                disabled={isLocating}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-slate-100 hover:bg-slate-200 text-xs font-medium text-slate-700 transition-colors disabled:opacity-60"
              >
                <Crosshair className={`w-3.5 h-3.5 ${isLocating ? 'animate-spin' : ''}`} />
                <span>{isLocating ? 'Đang định vị...' : 'Lấy vị trí hiện tại'}</span>
              </button>
            </div>

            {/* Ô nhập Địa chỉ + Nút tìm kiếm */}
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Địa chỉ hoặc tên đường gần đó
              </label>
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <MapPin className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), handleSearchAddress())}
                    placeholder="Ví dụ: Thanh Liêm, Hà Nam hoặc 120 Nguyễn Trãi..."
                    className="w-full pl-9 pr-3 py-2 rounded-md bg-white border border-slate-300 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-600 focus:ring-1 focus:ring-blue-600"
                    required
                  />
                </div>
                <button
                  type="button"
                  onClick={handleSearchAddress}
                  disabled={isLocating}
                  className="px-3.5 py-2 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-medium transition-colors flex items-center gap-1.5 border border-slate-300"
                >
                  <Search className="w-3.5 h-3.5" />
                  <span>Tìm vị trí</span>
                </button>
              </div>

              {/* Gợi ý vị trí nhanh khu vực trọng điểm */}
              <div className="flex items-center gap-1.5 flex-wrap pt-2">
                <span className="text-[11px] text-slate-500 font-medium">Chọn nhanh:</span>
                {[
                  { label: 'Hà Nội', lat: 21.0285, lng: 105.8542, addr: 'Quận Hoàn Kiếm, TP. Hà Nội' },
                  { label: 'TP. Hồ Chí Minh', lat: 10.7769, lng: 106.7009, addr: 'Quận 1, TP. Hồ Chí Minh' },
                  { label: 'Đà Nẵng', lat: 16.0678, lng: 108.2208, addr: 'Quận Hải Châu, TP. Đà Nẵng' },
                  { label: 'Cần Thơ', lat: 10.0333, lng: 105.7833, addr: 'Quận Ninh Kiều, TP. Cần Thơ' },
                  { label: 'Nghệ An', lat: 18.6738, lng: 105.6813, addr: 'TP. Vinh, Tỉnh Nghệ An' },
                  { label: 'Hà Nam', lat: 20.436036, lng: 105.904596, addr: 'Thanh Liêm, Tỉnh Hà Nam' },
                ].map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => {
                      setLatitude(preset.lat);
                      setLongitude(preset.lng);
                      setAddress(preset.addr);
                      checkNearby(preset.lat, preset.lng);
                      toast.info(`Đã chuyển bản đồ đến ${preset.label}`);
                    }}
                    className="px-2 py-0.5 rounded text-[11px] font-medium bg-slate-50 hover:bg-slate-100 text-slate-600 border border-slate-200 transition-colors"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>

              {/* Thẻ hiển thị Tọa độ GPS thời gian thực */}
              <div className="mt-2.5 p-2.5 rounded-lg bg-blue-50/70 border border-blue-200/80 flex items-center justify-between text-xs">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-semibold text-blue-950 flex items-center gap-1">
                    <Navigation className="w-3.5 h-3.5 text-blue-600" />
                    <span>Tọa độ vị trí:</span>
                  </span>
                  <div className="flex items-center gap-1.5 font-mono">
                    <span className="bg-white px-2 py-0.5 rounded border border-blue-200 text-blue-700 font-bold text-[11px] shadow-2xs">
                      Lat: {latitude.toFixed(6)}
                    </span>
                    <span className="bg-white px-2 py-0.5 rounded border border-blue-200 text-blue-700 font-bold text-[11px] shadow-2xs">
                      Lng: {longitude.toFixed(6)}
                    </span>
                  </div>
                  {gpsAccuracy && (
                    <span className="text-[10px] text-slate-500 font-mono">
                      (±{Math.round(gpsAccuracy)}m)
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(`${latitude.toFixed(6)}, ${longitude.toFixed(6)}`);
                    toast.success(`Đã sao chép tọa độ: ${latitude.toFixed(6)}, ${longitude.toFixed(6)}`);
                  }}
                  className="px-2 py-1 rounded bg-white hover:bg-blue-100 text-blue-700 text-[11px] font-medium border border-blue-200 flex items-center gap-1 transition-colors cursor-pointer shrink-0"
                  title="Sao chép tọa độ"
                >
                  <Copy className="w-3 h-3" />
                  <span>Sao chép</span>
                </button>
              </div>
            </div>

            {/* CẢNH BÁO TRÙNG LẶP KHÔNG GIAN (SPATIAL DEDUPLICATION & UPVOTE) */}
            {nearbyDuplicate?.hasNearbyDuplicate && nearbyDuplicate.existingIncident && !dismissDuplicate && (
              <div className="p-3.5 rounded-lg bg-amber-50 border border-amber-200 flex flex-col gap-2.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2">
                    <MapPin className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-xs text-amber-900 uppercase tracking-wide">
                          Gần đây đã có phản ánh tương tự (cách {nearbyDuplicate.distanceMeters?.toFixed(1)}m)
                        </span>
                        <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 font-mono text-[10px] font-medium border border-amber-200">
                          {nearbyDuplicate.existingIncident.ticketCode}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                        Sự cố "{nearbyDuplicate.existingIncident.title}" đã được người dân phản ánh với {nearbyDuplicate.existingIncident.upvoteCount || 1} lượt đồng tình. Bạn có thể bấm <strong>Đồng tình (+1)</strong> để đẩy nhanh tiến độ xử lý mà không cần gửi lại.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDismissDuplicate(true)}
                    className="text-slate-500 hover:text-slate-800 text-xs font-medium px-1.5 py-0.5 rounded"
                  >
                    Bỏ qua
                  </button>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-amber-200/80">
                  <div className="text-[11px] text-slate-600 font-mono">
                    {nearbyDuplicate.existingIncident.address || 'Hiện trường lân cận'}
                  </div>
                  <div className="flex items-center gap-2">
                    {user?.role !== 'ROLE_ADMIN' && user?.role !== 'ROLE_STAFF' ? (
                      <button
                        type="button"
                        onClick={async () => {
                          if (!isAuthenticated || !user) {
                            setIsAuthModalOpen(true);
                            toast.warning('Bạn cần đăng nhập để bấm đồng tình nhé.');
                            return;
                          }
                          try {
                            await incidentApi.upvoteIncident(nearbyDuplicate.existingIncident!.id);
                            toast.success('Đã đồng tình thành công! Cảm ơn bạn đã góp phần ưu tiên xử lý sự cố này.');
                            navigate(`/incidents/${nearbyDuplicate.existingIncident!.id}`);
                          } catch (err: any) {
                            toast.info(err.response?.data?.message || 'Bạn đã đồng tình với phản ánh này trước đó rồi.');
                            navigate(`/incidents/${nearbyDuplicate.existingIncident!.id}`);
                          }
                        }}
                        className="px-3 py-1.5 rounded-md bg-amber-600 hover:bg-amber-700 text-white font-medium text-xs flex items-center gap-1.5 transition-colors shadow-xs"
                      >
                        <ThumbsUp className="w-3.5 h-3.5" />
                        <span>Đồng tình (+1)</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => navigate(`/incidents/${nearbyDuplicate.existingIncident!.id}`)}
                        className="px-3 py-1.5 rounded-md bg-blue-600 hover:bg-blue-700 text-white font-medium text-xs flex items-center gap-1.5 transition-colors shadow-xs"
                      >
                        <span>Xem chi tiết sự cố này</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setDismissDuplicate(true)}
                      className="px-2.5 py-1.5 rounded-md text-xs font-medium text-slate-600 hover:bg-slate-100 border border-slate-200 transition-colors"
                    >
                      Vẫn gửi phản ánh mới
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* BẢN ĐỒ TƯƠNG TÁC LEAFLET / OPENSTREETMAP */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-semibold text-slate-800 flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-blue-600" />
                  <span>Bản đồ chọn vị trí (Bấm hoặc kéo ghim đến đúng chỗ đường hỏng)</span>
                </label>
                <span className="font-mono text-xs font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
                  📍 {latitude.toFixed(6)}, {longitude.toFixed(6)}
                </span>
              </div>
              <MapPicker
                latitude={latitude}
                longitude={longitude}
                onLocationChange={handleLocationChange}
                className="h-56 w-full rounded-md border border-slate-200 overflow-hidden"
              />
            </div>

            {/* Phân loại Sự cố (Hỗ trợ tích chọn đồng thời nhiều loại) */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-medium text-slate-700">
                  Loại sự cố (Có thể chọn nhiều loại)
                </label>
                {selectedCategories.length > 1 && (
                  <span className="text-[11px] font-medium text-blue-700 bg-blue-50 px-2 py-0.5 rounded border border-blue-200 font-mono">
                    Đã chọn {selectedCategories.length} loại
                  </span>
                )}
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {[
                  { value: 'POTHOLE', label: 'Ổ gà / Hố sụt', icon: CircleAlert, iconColor: 'text-rose-600' },
                  { value: 'ROAD_CRACK', label: 'Vết nứt mặt đường', icon: GitBranch, iconColor: 'text-amber-600' },
                  { value: 'ROAD_FLOODING', label: 'Điểm ngập úng', icon: Waves, iconColor: 'text-blue-600' },
                  { value: 'ROAD_OBSTACLE', label: 'Vật cản / Chướng ngại', icon: Construction, iconColor: 'text-slate-600' },
                  { value: 'OTHER', label: 'Hư hại khác', icon: AlertTriangle, iconColor: 'text-purple-600' },
                ].map((item) => {
                  const isChecked = selectedCategories.includes(item.value as Category);
                  const IconComp = item.icon;
                  return (
                    <button
                      key={item.value}
                      type="button"
                      onClick={() => handleToggleCategory(item.value as Category)}
                      className={`px-3 py-2 rounded-md text-xs font-medium flex items-center justify-between border transition-colors text-left ${
                        isChecked
                          ? 'bg-blue-50 text-blue-900 border-blue-600 ring-1 ring-blue-600'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 min-w-0">
                        <IconComp className={`w-4 h-4 shrink-0 ${item.iconColor}`} />
                        <span className="truncate">{item.label}</span>
                      </div>
                      <span
                        className={`w-4 h-4 rounded flex items-center justify-center shrink-0 text-[10px] font-bold border transition-colors ${
                          isChecked
                            ? 'bg-blue-600 text-white border-blue-600'
                            : 'border-slate-300 bg-white text-transparent'
                        }`}
                      >
                        ✓
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Tiêu đề phản ánh */}
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Tiêu đề phản ánh</label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ví dụ: Ổ gà lớn nguy hiểm tại ngã ba..."
                className="w-full px-3 py-2 rounded-md bg-white border border-slate-300 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-600 focus:ring-1 focus:ring-blue-600"
                required
              />
            </div>

            {/* Ghi chú mô tả */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-medium text-slate-700">Mô tả thêm cho đội kỹ thuật</label>
                {aiResult && (aiResult.count || 0) > 0 && (
                  <span className="text-[10px] font-mono font-semibold text-blue-600 bg-blue-50 px-2 py-0.5 rounded-full border border-blue-200">
                    AI đã gợi ý sẵn mô tả
                  </span>
                )}
              </div>
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Mô tả hiện trạng: Độ sâu hố, vật cản, mép nứt hoặc ảnh hưởng giao thông..."
                className="w-full px-3 py-2 rounded-md bg-white border border-slate-300 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-600 focus:ring-1 focus:ring-blue-600"
              ></textarea>
              {aiResult && (aiResult.count || 0) > 0 && (
                <div className="flex items-center gap-1.5 flex-wrap mt-1.5">
                  <span className="text-[10px] text-slate-500 font-medium">Chi tiết số lượng phát hiện:</span>
                  {(() => {
                    const counts: Record<string, number> = aiResult.classCounts || {};
                    if (!aiResult.classCounts && aiResult.boxes) {
                      for (const b of aiResult.boxes) {
                        counts[b.className] = (counts[b.className] || 0) + 1;
                      }
                    }
                    return (
                      <>
                        {counts['POTHOLE'] && (
                          <span className="px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200 font-mono text-[10px] font-bold">
                            🕳️ {counts['POTHOLE']} ổ gà
                          </span>
                        )}
                        {counts['ROAD_CRACK'] && (
                          <span className="px-2 py-0.5 rounded-md bg-orange-50 text-orange-800 border border-orange-200 font-mono text-[10px] font-bold">
                            ⚡ {counts['ROAD_CRACK']} vết nứt
                          </span>
                        )}
                        {counts['ROAD_FLOODING'] && (
                          <span className="px-2 py-0.5 rounded-md bg-blue-50 text-blue-800 border border-blue-200 font-mono text-[10px] font-bold">
                            🌊 {counts['ROAD_FLOODING']} điểm ngập
                          </span>
                        )}
                        {counts['ROAD_OBSTACLE'] && (
                          <span className="px-2 py-0.5 rounded-md bg-rose-50 text-rose-800 border border-rose-200 font-mono text-[10px] font-bold">
                            🚧 {counts['ROAD_OBSTACLE']} vật cản
                          </span>
                        )}
                      </>
                    );
                  })()}
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={isSubmitting || isSuspended}
              className="mt-1 w-full py-2.5 rounded-md bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 transition-colors flex items-center justify-center gap-2 disabled:opacity-60 shadow-xs"
            >
              {isSuspended ? (
                <>
                  <Ban className="w-4 h-4" />
                  <span>Đang tạm khóa quyền gửi phản ánh</span>
                </>
              ) : isSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Đang gửi phản ánh...</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Gửi phản ánh</span>
                </>
              )}
            </button>
          </div>
        </div>
        </fieldset>
      </form>

      {/* Modal thông báo nghiệp vụ (giới hạn tần suất 429 / tạm khóa quyền gửi) */}
      {noticeModal.open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-md w-full border border-slate-200 shadow-2xl p-6 relative">
            <button
              type="button"
              onClick={() => setNoticeModal((prev) => ({ ...prev, open: false }))}
              className="absolute right-4 top-4 text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
              aria-label="Đóng thông báo"
            >
              <X className="w-5 h-5" />
            </button>
            <div className="flex items-start gap-3.5 mb-4">
              <div
                className={`p-2.5 rounded-xl border shrink-0 ${
                  noticeModal.tone === 'danger'
                    ? 'bg-rose-50 text-rose-600 border-rose-200'
                    : 'bg-amber-50 text-amber-600 border-amber-200'
                }`}
              >
                {noticeModal.tone === 'danger' ? (
                  <Ban className="w-6 h-6" />
                ) : (
                  <AlertTriangle className="w-6 h-6" />
                )}
              </div>
              <div className="space-y-1 pr-4">
                <h3 className="text-base font-bold text-slate-900">{noticeModal.title}</h3>
                <p className="text-xs text-slate-700 leading-relaxed">{noticeModal.message}</p>
              </div>
            </div>
            {noticeModal.hint && (
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600 mb-5 leading-relaxed">
                {noticeModal.hint}
              </div>
            )}
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setNoticeModal((prev) => ({ ...prev, open: false }))}
                className={`px-4 py-2 text-xs font-semibold text-white rounded-lg transition-colors cursor-pointer ${
                  noticeModal.tone === 'danger'
                    ? 'bg-rose-600 hover:bg-rose-700'
                    : 'bg-amber-600 hover:bg-amber-700'
                }`}
              >
                Đã hiểu
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal đăng nhập nhanh nếu người dùng thao tác ở chế độ khách */}
      <AuthModal isOpen={isAuthModalOpen} onClose={() => setIsAuthModalOpen(false)} />
    </div>
  );
};
