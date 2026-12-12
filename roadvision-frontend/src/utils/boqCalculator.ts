import { Category } from '../types';

export type RepairMode = 'CARBONCOR' | 'HOT_BTN';
export type ObstacleSubType = 'TREE' | 'TIRE' | 'DEBRIS' | 'BARRIER';

export interface BoQInput {
  category?: Category | string;
  lengthM?: number;
  widthM?: number;
  depthCm?: number;
  sizeStr?: string;
  repairMode?: RepairMode;
  obstacleSubType?: ObstacleSubType;
}

export interface BoQBreakdownItem {
  label: string;
  value: string;
  note?: string;
}

export interface ResolvedBoQMaterials {
  items: BoQBreakdownItem[];
  isCustom: boolean;
}

/**
 * Parse mảng vật tư BoQ từ chuỗi JSON đã lưu (trả về mảng rỗng nếu null hoặc không hợp lệ).
 */
export function parseMaterialsJson(jsonStr?: string | null): BoQBreakdownItem[] {
  if (!jsonStr || !jsonStr.trim()) return [];
  try {
    const parsed = JSON.parse(jsonStr);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is Record<string, unknown> =>
          Boolean(item) && typeof item === 'object'
      )
      .map((item) => ({
        label: String(item.label ?? '').trim(),
        value: String(item.value ?? '').trim(),
        note: item.note ? String(item.note).trim() : undefined,
      }))
      .filter((item) => item.label.length > 0 && item.value.length > 0);
  } catch {
    return [];
  }
}

/**
 * Hợp nhất danh sách vật tư gợi ý từ công thức chuẩn với dữ liệu cán bộ khảo sát đã ghi đè (nếu có).
 */
export function resolveBoQMaterials(
  boq: BoQResult,
  boqMaterialsJson?: string | null
): ResolvedBoQMaterials {
  const sanitized = parseMaterialsJson(boqMaterialsJson);
  if (sanitized.length > 0) {
    return { items: sanitized, isCustom: true };
  }
  return { items: boq.materials, isCustom: false };
}

/**
 * Chuẩn hóa và tuần tự hóa danh sách vật tư tùy chỉnh thành JSON để lưu vào backend.
 */
export function serializeCustomBoQMaterials(items: BoQBreakdownItem[]): string {
  const cleaned = items
    .map((item) => ({
      label: item.label.trim(),
      value: item.value.trim(),
      ...(item.note && item.note.trim() ? { note: item.note.trim() } : {}),
    }))
    .filter((item) => item.label.length > 0 && item.value.length > 0);
  return JSON.stringify(cleaned);
}

export interface BoQResult {
  length: number;
  width: number;
  depth: number;
  areaM2: number;
  volumeM3: number;
  dimensionLabel: string;
  depthLabel: string;
  areaStr: string;
  volumeStr: string;
  // Nhãn hiển thị 3 thẻ chính
  card1Title: string;
  card1Value: string;
  card1Sub: string;
  card2Title: string;
  card2Value: string;
  card2Sub: string;
  card3Title: string;
  card3Value: string;
  card3Sub: string;
  formulaNote: string;
  // Chi tiết bóc tách vật tư phụ & thiết bị
  materials: BoQBreakdownItem[];
  // Nhãn tóm tắt ngắn cho badge / Dossier
  summaryBadge: string;
  // Giữ tương thích trường số liệu cho phần in & badge
  asphaltTons: number;
  carboncorBags: number;
  tackCoatKg: number;
  subbaseTons: number;
  matitKg: number;
}

/**
 * Trích xuất Dài (m), Rộng (m), Sâu/Cao (cm) từ chuỗi estimatedSize đa định dạng.
 * Hỗ trợ cả "1.6m x 0.8m x 6cm" lẫn "4.5m x 2.5m (Thân/Cao 40cm)..." hay "15m x 6m (Ngập sâu 35cm)...".
 */
export function parseDimensionsFromSizeString(sizeStr?: string): {
  length: number;
  width: number;
  depth: number;
  areaOverride?: number;
  volumeOverride?: number;
} {
  if (!sizeStr) return { length: 0, width: 0, depth: 0 };

  const normalized = sizeStr.replace(/,/g, '.');
  let length = 0;
  let width = 0;
  let depth = 0;

  // Khớp Dài x Rộng [x Sâu | (Thân/Cao | Ngập sâu ...)]
  const dimMatch = normalized.match(
    /([\d.]+)\s*m?\s*[xX*×]\s*([\d.]+)\s*m?(?:\s*(?:[xX*×]|\([^0-9]*?)\s*([\d.]+)\s*(cm|m)?)?/i
  );
  if (dimMatch) {
    length = parseFloat(dimMatch[1]) || 0;
    width = parseFloat(dimMatch[2]) || 0;
    if (dimMatch[3]) {
      let dVal = parseFloat(dimMatch[3]) || 0;
      if (dimMatch[4]?.toLowerCase() === 'm' && dVal < 2) {
        dVal = dVal * 100;
      }
      depth = dVal;
    }
  }

  let areaOverride: number | undefined;
  let volumeOverride: number | undefined;

  const sMatch = normalized.match(/S\s*=\s*([\d.]+)\s*m[²2]/i);
  if (sMatch) {
    const parsed = parseFloat(sMatch[1]);
    if (!isNaN(parsed)) areaOverride = parsed;
  }
  const vMatch = normalized.match(/(?:V\s*=|[Vv~]|đọng ~|tỏa ~)\s*([\d.]+)\s*m[³3]/i);
  if (vMatch) {
    const parsed = parseFloat(vMatch[1]);
    if (!isNaN(parsed)) volumeOverride = parsed;
  }

  return { length, width, depth, areaOverride, volumeOverride };
}

/**
 * Chuẩn hóa chuỗi kích thước có cấu trúc dễ đọc để lưu vào inspection.estimatedSize.
 */
export function formatEstimatedSizeString(params: {
  category: Category | string;
  lengthM: number;
  widthM: number;
  depthCm: number;
  repairMode?: RepairMode;
}): string {
  const boq = calculateBoQ({
    category: params.category,
    lengthM: params.lengthM,
    widthM: params.widthM,
    depthCm: params.depthCm,
    repairMode: params.repairMode,
  });

  if (params.category === 'ROAD_OBSTACLE') {
    return `${params.lengthM}m x ${params.widthM}m (Cao/Thân ${params.depthCm}cm) - S = ${boq.areaM2.toFixed(2)} m², ${boq.card3Value}`;
  }
  if (params.category === 'ROAD_CRACK') {
    return `${params.lengthM}m x ${params.widthM}m x ${params.depthCm}cm - S = ${boq.areaM2.toFixed(2)} m², ${boq.card3Value}`;
  }
  if (params.category === 'ROAD_FLOODING') {
    return `${params.lengthM}m x ${params.widthM}m (Ngập sâu ${params.depthCm}cm) - S = ${boq.areaM2.toFixed(2)} m², V = ${boq.volumeM3.toFixed(1)} m³`;
  }
  return `${params.lengthM}m x ${params.widthM}m x ${params.depthCm}cm - S = ${boq.areaM2.toFixed(2)} m², V = ${boq.volumeM3.toFixed(3)} m³ (${boq.summaryBadge})`;
}

/**
 * Bộ tính toán dự toán khối lượng & vật tư (BoQ) chuẩn dùng chung cho Khảo sát, Thi công, Hồ sơ & In biên bản.
 */
export function calculateBoQ(input: BoQInput): BoQResult {
  const parsed = parseDimensionsFromSizeString(input.sizeStr);
  const length = input.lengthM && input.lengthM > 0 ? input.lengthM : parsed.length;
  const width = input.widthM && input.widthM > 0 ? input.widthM : parsed.width;
  const depth = input.depthCm !== undefined && input.depthCm > 0 ? input.depthCm : parsed.depth;
  const category = input.category || 'POTHOLE';

  const rawArea = length > 0 && width > 0 ? length * width : parsed.areaOverride || 0;
  const areaM2 = rawArea;
  const rawVolume =
    areaM2 > 0 && depth > 0 ? areaM2 * (depth / 100) : parsed.volumeOverride || 0;

  const areaStr = areaM2 > 0 ? `${areaM2.toFixed(2)} m²` : '--';
  const volumeStr = rawVolume > 0 ? `${rawVolume.toFixed(3)} m³` : '--';
  const dimensionLabel = `${length > 0 ? length : '--'}m × ${width > 0 ? width : '--'}m`;

  // 1. CHƯỚNG NGẠI VẬT (Không nhân m³ gỗ giả; tính diện tích chiếm làn & chuyến xe/thiết bị)
  if (category === 'ROAD_OBSTACLE') {
    const truckTrips = areaM2 > 0 ? Math.max(1, Math.ceil(areaM2 / 12)) : 1;
    const sub = input.obstacleSubType || 'TREE';
    const equipmentMap: Record<ObstacleSubType, string> = {
      TREE: 'Xe cẩu + Cưa máy + Xe ben',
      TIRE: 'Xe tải nhẹ thu gom',
      DEBRIS: 'Đội trật tự + Xe tải dọn',
      BARRIER: 'Xe chuyên dụng + Biển báo',
    };
    const depthLabel = depth > 0 ? `Cao / Đường kính ~ ${depth} cm` : 'Chiều cao vật cản';

    return {
      length,
      width,
      depth,
      areaM2,
      volumeM3: rawVolume,
      dimensionLabel,
      depthLabel,
      areaStr,
      volumeStr,
      card1Title: 'Lòng đường chiếm dụng (S)',
      card1Value: areaStr,
      card1Sub: 'S = Dài × Rộng chiếm làn',
      card2Title: 'Phương tiện giải tỏa',
      card2Value: `${truckTrips} chuyến xe`,
      card2Sub: 'Ước tính sức chở ~12 m²/chuyến',
      card3Title: 'Tổ máy & Thiết bị',
      card3Value: equipmentMap[sub],
      card3Sub: 'Giải phóng tĩnh không an toàn',
      formulaNote: '* Vật cản không tính m³ nhựa; dự toán theo diện tích chiếm làn và số chuyến xe cơ giới giải tỏa.',
      materials: [
        { label: 'Thiết bị huy động', value: equipmentMap[sub] },
        { label: 'Chuyến xe vận chuyển', value: `${truckTrips} chuyến` },
        { label: 'Rào chắn / Cảnh báo tạm', value: '2–4 cọc tiêu phản quang' },
      ],
      summaryBadge: `${truckTrips} chuyến giải tỏa`,
      asphaltTons: 0,
      carboncorBags: 0,
      tackCoatKg: 0,
      subbaseTons: 0,
      matitKg: 0,
    };
  }

  // 2. ĐIỂM NGẬP ÚNG (Tính lượng nước ứ đọng + Thời gian bơm dã chiến 60m³/h + Số hố ga nạo vét)
  if (category === 'ROAD_FLOODING') {
    const pumpRateM3PerHour = 60;
    const pumpHours = rawVolume > 0 ? Math.max(0.2, rawVolume / pumpRateM3PerHour) : 0;
    const pumpTimeLabel =
      pumpHours <= 0
        ? '--'
        : pumpHours < 1
        ? `~ ${Math.max(10, Math.round(pumpHours * 60))} phút`
        : `~ ${pumpHours.toFixed(1)} giờ`;
    const manholesCount = length > 0 ? Math.max(1, Math.ceil(length / 15)) : 1;

    return {
      length,
      width,
      depth,
      areaM2,
      volumeM3: rawVolume,
      dimensionLabel,
      depthLabel: depth > 0 ? `Ngập sâu ~ ${depth} cm` : 'Mực nước ngập',
      areaStr,
      volumeStr: rawVolume > 0 ? `~ ${rawVolume.toFixed(1)} m³` : '--',
      card1Title: 'Diện tích vùng ngập (S)',
      card1Value: areaStr,
      card1Sub: 'S = Dài × Rộng',
      card2Title: 'Lượng nước ứ đọng (V)',
      card2Value: rawVolume > 0 ? `~ ${rawVolume.toFixed(1)} m³` : '--',
      card2Sub: 'V = S × (Mực nước / 100)',
      card3Title: 'Thời gian bơm dự kiến',
      card3Value: pumpTimeLabel,
      card3Sub: `Bơm 60m³/h + Nạo ${manholesCount} hố ga`,
      formulaNote: '* Dự toán dựa trên máy bơm dã chiến lưu lượng 60 m³/giờ kết hợp khơi thông hố ga dọc tuyến (~15m/hố).',
      materials: [
        { label: 'Máy bơm thoát nước 60m³/h', value: pumpTimeLabel },
        { label: 'Nạo vét miệng cống / hố ga', value: `${manholesCount} vị trí` },
        { label: 'Biển cảnh báo ngập sâu', value: '2 bộ đầu/cuối đoạn' },
      ],
      summaryBadge: `${pumpTimeLabel} bơm tiêu úng`,
      asphaltTons: 0,
      carboncorBags: 0,
      tackCoatKg: 0,
      subbaseTons: 0,
      matitKg: 0,
    };
  }

  // 3. VẾT NỨT MẶT ĐƯỜNG (Phân biệt nứt đơn khe hẹp <= 0.15m và rạn mai rùa diện rộng > 0.15m)
  if (category === 'ROAD_CRACK') {
    const isAlligatorArea = width > 0.15;
    if (isAlligatorArea) {
      const emulsionKg = areaM2 * 1.2;
      const sandKg = areaM2 * 8;
      return {
        length,
        width,
        depth,
        areaM2,
        volumeM3: rawVolume,
        dimensionLabel,
        depthLabel: depth > 0 ? `Rạn nứt sâu ~ ${depth} cm` : 'Vùng rạn mai rùa',
        areaStr,
        volumeStr,
        card1Title: 'Diện tích vùng rạn (S)',
        card1Value: areaStr,
        card1Sub: 'Rạn mai rùa (Rộng > 15cm)',
        card2Title: 'Nhũ tương thấm bám',
        card2Value: areaM2 > 0 ? `~ ${emulsionKg.toFixed(1)} kg` : '--',
        card2Sub: 'Định mức 1.2 kg/m²',
        card3Title: 'Cát / Đá mạt rải mặt',
        card3Value: areaM2 > 0 ? `~ ${sandKg.toFixed(0)} kg` : '--',
        card3Sub: 'Định mức 8 kg/m² chống thấm',
        formulaNote: '* Bề rộng > 15cm được xử lý dạng rạn mai rùa: tưới nhũ tương 1.2 kg/m² kết hợp rải cát/đá mạt.',
        materials: [
          { label: 'Nhũ tương nhựa đường thấm bám', value: `${emulsionKg.toFixed(1)} kg` },
          { label: 'Cát mịn / Đá mạt chèn mặt', value: `${sandKg.toFixed(0)} kg` },
        ],
        summaryBadge: `${emulsionKg.toFixed(1)} kg nhũ tương`,
        asphaltTons: 0,
        carboncorBags: 0,
        tackCoatKg: Number(emulsionKg.toFixed(1)),
        subbaseTons: 0,
        matitKg: 0,
      };
    }

    // Nứt đơn / khe co giãn: tính theo thể tích rãnh cắt V = L * slotWidth * depth * 1.25 kg/lít
    const slotWidthCm = Math.max(1.5, Math.min(width > 0 ? width * 100 : 2.0, 5.0));
    const effectiveDepthCm = Math.max(depth, 2.0);
    const slotVolumeLiters = length * (slotWidthCm / 100) * (effectiveDepthCm / 100) * 1000;
    const matitKg = length > 0 ? Math.max(length * 0.25, slotVolumeLiters * 1.25) : 0;
    const primerKg = length > 0 ? Math.max(0.2, length * 0.08) : 0;

    return {
      length,
      width,
      depth,
      areaM2,
      volumeM3: rawVolume,
      dimensionLabel,
      depthLabel: depth > 0 ? `Rãnh V: ${slotWidthCm.toFixed(1)}cm × ${effectiveDepthCm}cm` : 'Khe nứt đơn',
      areaStr,
      volumeStr,
      card1Title: 'Chiều dài cắt trám (L)',
      card1Value: length > 0 ? `${length.toFixed(1)} m` : '--',
      card1Sub: `Rãnh cắt ~ ${slotWidthCm.toFixed(1)} cm × ${effectiveDepthCm} cm`,
      card2Title: 'Sơn lót Primer',
      card2Value: primerKg > 0 ? `~ ${primerKg.toFixed(1)} kg` : '--',
      card2Sub: 'Quét bám dính thành khe',
      card3Title: 'Matit Polyurethane',
      card3Value: matitKg > 0 ? `~ ${matitKg.toFixed(1)} kg` : '--',
      card3Sub: 'Tỷ trọng ~1.25 kg/lít (kể cả độ sâu)',
      formulaNote: '* Định mức Matit tính theo thể tích rãnh cắt chữ V thực tế (Dài × Rộng khe × Độ sâu × 1.25 kg/lít).',
      materials: [
        { label: 'Matit chèn khe đàn hồi', value: `${matitKg.toFixed(1)} kg` },
        { label: 'Sơn lót Primer', value: `${primerKg.toFixed(1)} kg` },
      ],
      summaryBadge: `${matitKg.toFixed(1)} kg Matit`,
      asphaltTons: 0,
      carboncorBags: 0,
      tackCoatKg: 0,
      subbaseTons: 0,
      matitKg: Number(matitKg.toFixed(1)),
    };
  }

  // 4. Ổ GÀ / SỤT LÚN / PHỨC HỢP / KHÁC (Chuẩn BTN & Carboncor Asphalt + Dính bám + Đá dăm móng nếu sâu > 7cm)
  const hasSubbase = depth > 7;
  const surfaceDepthCm = hasSubbase ? 5 : depth;
  const subbaseDepthCm = hasSubbase ? depth - 5 : 0;

  const surfaceVolumeM3 = areaM2 > 0 && surfaceDepthCm > 0 ? areaM2 * (surfaceDepthCm / 100) : 0;
  const subbaseVolumeM3 = areaM2 > 0 && subbaseDepthCm > 0 ? areaM2 * (subbaseDepthCm / 100) : 0;

  // Hệ số hao hụt & đầm lèn 5% (K98), dung trọng BTN 2.4 tấn/m³, đá dăm 2.1 tấn/m³
  const asphaltTons = surfaceVolumeM3 * 2.4 * 1.05;
  const subbaseTons = subbaseVolumeM3 * 2.1 * 1.05;
  const tackCoatKg = areaM2 > 0 ? Math.max(0.5, areaM2 * 0.5) : 0;
  const carboncorBags = asphaltTons > 0 ? Math.max(1, Math.ceil((asphaltTons * 1000) / 25)) : 0;

  const inferredMode: RepairMode | undefined = input.repairMode
    ? input.repairMode
    : input.sizeStr?.toLowerCase().includes('btn')
      ? 'HOT_BTN'
      : input.sizeStr?.toLowerCase().includes('carboncor')
        ? 'CARBONCOR'
        : undefined;

  const useCarboncor =
    inferredMode === 'CARBONCOR' ||
    (inferredMode !== 'HOT_BTN' && areaM2 > 0 && areaM2 <= 2.0);

  const materials: BoQBreakdownItem[] = [];
  if (useCarboncor) {
    materials.push({
      label: 'Nhựa nguội Carboncor Asphalt (bao 25kg)',
      value: `${carboncorBags} bao (~${(carboncorBags * 25).toFixed(0)} kg)`,
      note: 'Thông xe nhanh sau 15 phút',
    });
  } else {
    materials.push({
      label: 'Bê tông nhựa nóng BTN C12.5 (+5% đầm lèn)',
      value: `~ ${asphaltTons.toFixed(2)} tấn`,
    });
  }
  materials.push({
    label: 'Nhũ tương dính bám (0.5 kg/m²)',
    value: `~ ${tackCoatKg.toFixed(1)} kg`,
  });
  if (hasSubbase) {
    materials.push({
      label: `Cấp phối đá dăm móng (dày ${subbaseDepthCm.toFixed(1)} cm)`,
      value: `~ ${subbaseTons.toFixed(2)} tấn`,
      note: 'Tách lớp móng do sâu > 7cm',
    });
  }

  return {
    length,
    width,
    depth,
    areaM2,
    volumeM3: rawVolume,
    dimensionLabel,
    depthLabel: hasSubbase
      ? `Tổng sâu ${depth}cm (Móng ${subbaseDepthCm.toFixed(0)}cm + Mặt 5cm)`
      : depth > 0
      ? `Chiều sâu cào bóc: ${depth} cm`
      : 'Chiều sâu cào bóc',
    areaStr,
    volumeStr,
    card1Title: 'Diện tích xử lý (S)',
    card1Value: areaStr,
    card1Sub: 'S = Dài × Rộng',
    card2Title: 'Thể tích & Dính bám',
    card2Value: volumeStr,
    card2Sub: `Dính bám ~ ${tackCoatKg.toFixed(1)} kg (0.5kg/m²)`,
    card3Title: useCarboncor ? 'Nhựa nguội Carboncor' : 'BTN nóng C12.5 (+5%)',
    card3Value: useCarboncor
      ? carboncorBags > 0
        ? `~ ${carboncorBags} bao (25kg)`
        : '--'
      : asphaltTons > 0
      ? `~ ${asphaltTons.toFixed(2)} tấn`
      : '--',
    card3Sub: hasSubbase
      ? `+ ${subbaseTons.toFixed(2)} tấn đá dăm móng`
      : useCarboncor
      ? 'Đóng bao tiêu chuẩn (25kg/bao)'
      : 'γ = 2.4 tấn/m³ × 1.05 K98',
    formulaNote: hasSubbase
      ? '* Hố sâu > 7cm: tách lớp móng cấp phối đá dăm (2.1 tấn/m³) + lớp mặt 5cm BTN/Carboncor (+5% đầm K98) + 0.5 kg/m² dính bám.'
      : '* Dự toán theo chuẩn K98 (+5% đầm lèn) & 0.5 kg/m² nhũ tương dính bám; diện tích ≤ 2m² ưu tiên quy đổi bao Carboncor 25kg.',
    materials,
    summaryBadge: useCarboncor ? `${carboncorBags} bao Carboncor` : `${asphaltTons.toFixed(2)} tấn BTN`,
    asphaltTons: Number(asphaltTons.toFixed(2)),
    carboncorBags,
    tackCoatKg: Number(tackCoatKg.toFixed(1)),
    subbaseTons: Number(subbaseTons.toFixed(2)),
    matitKg: 0,
  };
}
