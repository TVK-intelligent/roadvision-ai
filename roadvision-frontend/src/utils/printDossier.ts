import { Incident } from '../types';
import { parseMaterialsJson } from './boqCalculator';

const resolveImageUrl = (url?: string | null): string => {
  if (!url) return '';
  if (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('data:')) {
    return url;
  }
  const base =
    import.meta.env.VITE_API_BASE_URL?.replace(/\/api\/v1\/?$/, '') ||
    (import.meta.env.DEV ? 'http://localhost:8080' : window.location.origin);
  return `${base}${url.startsWith('/') ? '' : '/'}${url}`;
};

export interface DossierAuditLogItem {
  id: number;
  action: string;
  fromStatus?: string | null;
  toStatus?: string | null;
  actorName?: string | null;
  notes?: string | null;
  createdAt: string;
}

const esc = (val?: string | number | null): string =>
  String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const formatDateTime = (iso?: string | null): string => {
  if (!iso) return '—';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? String(iso) : d.toLocaleString('vi-VN');
};

const translateCategory = (cat?: string): string => {
  switch (cat) {
    case 'POTHOLE':
      return 'Ổ gà & Hố sụt lún';
    case 'ROAD_CRACK':
      return 'Vết nứt & Rạn mặt đường';
    case 'ROAD_FLOODING':
      return 'Điểm ngập úng lòng đường';
    case 'ROAD_OBSTACLE':
      return 'Chướng ngại vật & Cây đổ';
    case 'COMPLEX_DAMAGE':
      return 'Hư hỏng kết hợp phức hợp';
    default:
      return cat || 'Hư hỏng mặt đường';
  }
};

const translateSeverity = (sev?: string): string => {
  switch (sev) {
    case 'CRITICAL':
      return 'Khẩn cấp (CRITICAL)';
    case 'HIGH':
      return 'Nghiêm trọng (HIGH)';
    case 'MEDIUM':
      return 'Trung bình (MEDIUM)';
    case 'LOW':
      return 'Thấp (LOW)';
    default:
      return sev || '—';
  }
};

const translateStatus = (st?: string): string => {
  switch (st) {
    case 'SUBMITTED':
      return 'Mới tiếp nhận';
    case 'AI_ANALYZED':
      return 'Đã phân tích AI';
    case 'VERIFIED':
      return 'Đã xác minh';
    case 'INSPECTION_ASSIGNED':
      return 'Đã giao khảo sát';
    case 'INSPECTING':
      return 'Đang khảo sát hiện trường';
    case 'INSPECTED':
      return 'Đã lập biên bản khảo sát';
    case 'ASSIGNED':
      return 'Đã giao đội thi công';
    case 'IN_PROGRESS':
      return 'Đang thi công sửa chữa';
    case 'PENDING_ACCEPTANCE':
    case 'PENDING_INSPECTION':
      return 'Chờ nghiệm thu hoàn thành';
    case 'REWORK_REQUIRED':
      return 'Yêu cầu thi công lại';
    case 'RESOLVED':
      return 'Đã hoàn thành sửa chữa';
    case 'CLOSED':
      return 'Đã nghiệm thu & Đóng hồ sơ';
    case 'REJECTED':
      return 'Đã từ chối';
    default:
      return st || '—';
  }
};

/**
 * Mở cửa sổ in / xuất PDF Biên bản nghiệm thu & Hồ sơ sự cố chuẩn hành chính (khổ A4).
 */
export function openOfficialDossierPrintWindow(
  incident: Incident,
  auditLogs: DossierAuditLogItem[] = []
): boolean {
  const win = window.open('', '_blank', 'width=960,height=1080');
  if (!win) {
    return false;
  }

  const beforeImgUrl = resolveImageUrl(incident.imageUrl);
  const afterImgUrl = resolveImageUrl(incident.resolution?.proofImageUrl);

  const boqPlanned = parseMaterialsJson(incident.inspection?.boqMaterialsJson);
  const boqActual = parseMaterialsJson(incident.resolution?.actualMaterialsJson);

  const materialsSection =
    boqPlanned.length > 0 || boqActual.length > 0
      ? `
      <div class="section">
        <div class="section-title">III. BẢNG VẬT TƯ DỰ TOÁN (BOQ) &amp; THỰC TẾ THI CÔNG</div>
        <table>
          <thead>
            <tr>
              <th style="width:40%">Hạng mục vật tư / Công tác</th>
              <th style="width:22%">Dự toán khảo sát</th>
              <th style="width:22%">Thực tế nghiệm thu</th>
              <th style="width:16%">Ghi chú</th>
            </tr>
          </thead>
          <tbody>
            ${(boqActual.length > 0 ? boqActual : boqPlanned)
              .map((item, idx) => {
                const plannedMatch =
                  boqPlanned.find((p) => p.label === item.label) || boqPlanned[idx];
                const actualMatch =
                  boqActual.find((a) => a.label === item.label) || boqActual[idx];
                return `
                  <tr>
                    <td>${esc(item.label)}</td>
                    <td style="text-align:right">${plannedMatch ? esc(plannedMatch.value) : '—'}</td>
                    <td style="text-align:right">${actualMatch ? esc(actualMatch.value) : '—'}</td>
                    <td>${esc(item.note || '—')}</td>
                  </tr>
                `;
              })
              .join('')}
          </tbody>
        </table>
      </div>
    `
      : '';

  const auditSection =
    auditLogs.length > 0
      ? `
      <div class="section">
        <div class="section-title">V. NHẬT KÝ LUÂN CHUYỂN TRẠNG THÁI &amp; THẨM ĐỊNH</div>
        <table>
          <thead>
            <tr>
              <th style="width:20%">Thời gian</th>
              <th style="width:22%">Thao tác</th>
              <th style="width:22%">Người thực hiện</th>
              <th style="width:36%">Ghi chú / Lý do</th>
            </tr>
          </thead>
          <tbody>
            ${auditLogs
              .map(
                (l) => `
              <tr>
                <td>${esc(formatDateTime(l.createdAt))}</td>
                <td>${esc(l.action)}${
                  l.fromStatus && l.toStatus && l.fromStatus !== l.toStatus
                    ? `<br/><span class="muted">${esc(l.fromStatus)} &rarr; ${esc(l.toStatus)}</span>`
                    : ''
                }</td>
                <td>${esc(l.actorName || 'Hệ thống')}</td>
                <td>${esc(l.notes || '—')}</td>
              </tr>
            `
              )
              .join('')}
          </tbody>
        </table>
      </div>
    `
      : '';

  const today = new Date();
  const dateLine = `Ngày ${today.getDate()} tháng ${today.getMonth() + 1} năm ${today.getFullYear()}`;
  const aiConf =
    incident.aiDetection && incident.aiDetection.confidence != null
      ? `${(Number(incident.aiDetection.confidence) * 100).toFixed(1)}%`
      : '—';

  const html = `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <title>Biên bản nghiệm thu ${esc(incident.ticketCode)} - RoadVision</title>
  <style>
    @page { size: A4; margin: 14mm; }
    * { box-sizing: border-box; }
    body {
      font-family: "Times New Roman", Times, Georgia, serif;
      color: #0f172a;
      font-size: 13px;
      line-height: 1.5;
      margin: 0;
      padding: 16px;
    }
    .gov-header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      border-bottom: 2px solid #0f172a;
      padding-bottom: 10px;
      margin-bottom: 14px;
    }
    .gov-left, .gov-right { text-align: center; width: 48%; }
    .gov-org { font-weight: bold; font-size: 12px; text-transform: uppercase; }
    .gov-motto { font-weight: bold; font-size: 12px; text-transform: uppercase; }
    .gov-sub { font-weight: bold; font-size: 12px; border-bottom: 1px solid #0f172a; display: inline-block; padding-bottom: 2px; }
    .doc-title { text-align: center; margin: 14px 0 16px; }
    .doc-title h1 { font-size: 17px; margin: 0 0 4px; text-transform: uppercase; letter-spacing: 0.3px; }
    .doc-code { font-family: monospace; font-size: 13px; font-weight: bold; color: #1d4ed8; }
    .section { margin-bottom: 14px; page-break-inside: avoid; }
    .section-title {
      font-weight: bold;
      font-size: 13px;
      background: #f1f5f9;
      border-left: 4px solid #1d4ed8;
      padding: 5px 10px;
      margin-bottom: 8px;
      text-transform: uppercase;
    }
    table { width: 100%; border-collapse: collapse; margin-bottom: 6px; }
    th, td { border: 1px solid #cbd5e1; padding: 6px 8px; text-align: left; vertical-align: top; font-size: 12.5px; }
    th { background: #f8fafc; font-weight: bold; width: 26%; }
    .muted { color: #64748b; font-size: 11px; }
    .photos { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-top: 6px; }
    .photo-box { border: 1px solid #cbd5e1; padding: 8px; border-radius: 4px; text-align: center; }
    .photo-box img { max-width: 100%; max-height: 220px; object-fit: contain; display: block; margin: 6px auto 0; }
    .ai-note { margin-top: 8px; padding: 8px 10px; background: #ecfdf5; border: 1px solid #a7f3d0; border-radius: 4px; font-size: 12px; }
    .sign-grid { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 16px; margin-top: 22px; text-align: center; page-break-inside: avoid; }
    .sign-role { font-weight: bold; text-transform: uppercase; font-size: 12px; }
    .sign-hint { font-style: italic; font-size: 11px; color: #475569; }
    .sign-space { height: 64px; }
    .print-bar { text-align: right; margin-bottom: 12px; }
    .print-btn { background: #2563eb; color: #fff; border: none; padding: 8px 16px; border-radius: 6px; cursor: pointer; font-weight: bold; font-family: sans-serif; font-size: 12px; }
    @media print {
      body { padding: 0; }
      .print-bar { display: none; }
    }
  </style>
</head>
<body>
  <div class="print-bar">
    <button class="print-btn" onclick="window.print()">In / Lưu PDF (A4)</button>
    <button class="print-btn" style="background:#64748b;margin-left:8px" onclick="window.close()">Đóng</button>
  </div>

  <div class="gov-header">
    <div class="gov-left">
      <div class="gov-org">BAN QUẢN LÝ HẠ TẦNG GIAO THÔNG ĐÔ THỊ</div>
      <div class="gov-sub">HỆ THỐNG GIÁM SÁT ROADVISION AI</div>
      <div class="muted" style="margin-top:4px">Số hồ sơ: ${esc(incident.ticketCode)}</div>
    </div>
    <div class="gov-right">
      <div class="gov-motto">CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</div>
      <div class="gov-sub">Độc lập - Tự do - Hạnh phúc</div>
      <div class="muted" style="margin-top:4px;font-style:italic">${esc(dateLine)}</div>
    </div>
  </div>

  <div class="doc-title">
    <h1>HỒ SƠ SỰ CỐ &amp; BIÊN BẢN NGHIỆM THU SỬA CHỮA MẶT ĐƯỜNG</h1>
    <div class="doc-code">Mã hồ sơ: ${esc(incident.ticketCode)} &bull; Trạng thái: ${esc(translateStatus(incident.status))}</div>
  </div>

  <div class="section">
    <div class="section-title">I. THÔNG TIN CHUNG VỀ SỰ CỐ</div>
    <table>
      <tr><th>Tiêu đề sự cố</th><td><strong>${esc(incident.title)}</strong></td></tr>
      <tr><th>Loại hư hỏng &amp; Mức độ</th><td>${esc(translateCategory(incident.category))} &mdash; <strong>${esc(translateSeverity(incident.severity))}</strong></td></tr>
      <tr><th>Địa chỉ hiện trường</th><td>${esc(incident.address || '—')}</td></tr>
      <tr><th>Tọa độ GPS / Tuyến</th><td>${esc(incident.latitude)}, ${esc(incident.longitude)}${incident.routeCorridor ? ` (${esc(incident.routeCorridor)})` : ''}</td></tr>
      <tr><th>Người phản ánh</th><td>${esc(incident.reporterName || 'Công dân')} &bull; Đồng tình cộng đồng: ${esc(incident.upvoteCount ?? 1)}</td></tr>
      <tr><th>Thời gian tiếp nhận / Hạn SLA</th><td>Tiếp nhận: ${esc(formatDateTime(incident.createdAt))} &bull; Hạn SLA: ${esc(formatDateTime(incident.plannedDeadline))}</td></tr>
      <tr><th>Thời gian hoàn thành / Đóng</th><td>Hoàn thành: ${esc(formatDateTime(incident.resolvedAt))} &bull; Đóng hồ sơ: ${esc(formatDateTime(incident.closedAt))}</td></tr>
    </table>
  </div>

  <div class="section">
    <div class="section-title">II. KẾT QUẢ PHÂN TÍCH AI &amp; KHẢO SÁT – THI CÔNG</div>
    <table>
      <tr><th>Phân tích AI Vision (YOLO11)</th><td>Độ tin cậy: <strong>${esc(aiConf)}</strong>${incident.aiDetection?.inferenceMs ? ` &bull; Độ trễ suy luận: ${esc(incident.aiDetection.inferenceMs)} ms` : ''}</td></tr>
      <tr><th>Tổ Khảo sát / Thi công</th><td>Khảo sát: ${esc(incident.inspectionTeamName || '—')} &bull; Thi công: ${esc(incident.assignedTeamName || '—')}</td></tr>
      <tr><th>Kích thước đo đạc thực địa</th><td>${esc(incident.inspection?.estimatedSize || '—')}</td></tr>
      <tr><th>Phương án kỹ thuật</th><td>${esc(incident.workPlan || incident.inspection?.proposedSolution || '—')}</td></tr>
      <tr><th>Lưu ý ATGT &amp; Ghi chú</th><td>${esc(incident.safetyNotes || incident.inspection?.notes || '—')}</td></tr>
    </table>
  </div>

  ${materialsSection}

  <div class="section">
    <div class="section-title">IV. HÌNH ẢNH HIỆN TRƯỜNG TRƯỚC – SAU &amp; HẬU KIỂM AI</div>
    <div class="photos">
      <div class="photo-box">
        <strong>Ảnh hiện trường ban đầu (Trước sửa)</strong>
        ${beforeImgUrl ? `<img src="${esc(beforeImgUrl)}" alt="Trước sửa chữa" />` : '<p class="muted">Chưa có ảnh</p>'}
      </div>
      <div class="photo-box">
        <strong>Ảnh minh chứng hoàn thành (Sau sửa)</strong>
        ${afterImgUrl ? `<img src="${esc(afterImgUrl)}" alt="Sau sửa chữa" />` : '<p class="muted">Chưa nộp ảnh nghiệm thu</p>'}
      </div>
    </div>
    ${
      incident.resolution?.aiVerificationNotes
        ? `<div class="ai-note"><strong>Kết quả AI hậu kiểm sau sửa chữa:</strong> ${esc(incident.resolution.aiVerificationNotes)}</div>`
        : ''
    }
  </div>

  ${auditSection}

  <div class="sign-grid">
    <div>
      <div class="sign-role">ĐẠI DIỆN ĐỘI KHẢO SÁT</div>
      <div class="sign-hint">(Ký, ghi rõ họ tên)</div>
      <div class="sign-space"></div>
      <div><strong>${esc(incident.inspection?.inspectorName || '')}</strong></div>
    </div>
    <div>
      <div class="sign-role">ĐẠI DIỆN ĐỘI THI CÔNG</div>
      <div class="sign-hint">(Ký, ghi rõ họ tên)</div>
      <div class="sign-space"></div>
      <div><strong>${esc(incident.resolution?.staffName || incident.assignment?.assignedToStaffName || '')}</strong></div>
    </div>
    <div>
      <div class="sign-role">BAN QUẢN LÝ NGHIỆM THU</div>
      <div class="sign-hint">(Ký duyệt, đóng dấu)</div>
      <div class="sign-space"></div>
      <div><strong>${esc(incident.inspection?.approvedByAdminName || '')}</strong></div>
    </div>
  </div>

</body>
</html>`;

  win.document.open();
  win.document.write(html);
  win.document.close();
  return true;
}
