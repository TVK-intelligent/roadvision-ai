package com.roadvision.service;

import ai.onnxruntime.*;
import com.roadvision.util.ImageTensorUtil;
import jakarta.annotation.PostConstruct;
import jakarta.annotation.PreDestroy;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.Resource;
import org.springframework.core.io.ResourceLoader;
import org.springframework.stereotype.Service;

import javax.imageio.ImageIO;
import java.awt.Graphics2D;
import java.awt.Rectangle;
import java.awt.RenderingHints;
import java.awt.image.BufferedImage;
import java.io.InputStream;
import java.nio.FloatBuffer;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Objects;

@Slf4j
@Service
public class AiInferenceService {

    @Value("${roadvision.ai.model-path:classpath:models/yolo11_multiclass_roadcare.onnx}")
    private String modelPath = "classpath:models/yolo11_multiclass_roadcare.onnx";

    @Value("${roadvision.ai.confidence-threshold:0.20}")
    private float confidenceThreshold = 0.20f;

    @Value("${roadvision.ai.iou-threshold:0.45}")
    private float iouThreshold = 0.45f;

    @Value("${roadvision.ai.thresholds.pothole:0.35}")
    private float potholeThreshold = 0.35f;

    @Value("${roadvision.ai.thresholds.crack:0.22}")
    private float crackThreshold = 0.22f;

    @Value("${roadvision.ai.thresholds.flooding:0.35}")
    private float floodingThreshold = 0.35f;

    @Value("${roadvision.ai.thresholds.obstacle:0.32}")
    private float obstacleThreshold = 0.32f;

    public record CachedInference(
            List<ImageTensorUtil.BoundingBox> boxes,
            int imgW,
            int imgH,
            String severity,
            long timestamp) {}

    private final java.util.Map<String, CachedInference> inferenceCache =
            Collections.synchronizedMap(new java.util.LinkedHashMap<String, CachedInference>(64, 0.75f, true) {
                @Override
                protected boolean removeEldestEntry(java.util.Map.Entry<String, CachedInference> eldest) {
                    return size() > 50;
                }
            });

    public void cacheInference(String imageSha256, List<ImageTensorUtil.BoundingBox> boxes, int imgW, int imgH, String severity) {
        if (imageSha256 != null && !imageSha256.isBlank()) {
            inferenceCache.put(imageSha256, new CachedInference(boxes, imgW, imgH, severity, System.currentTimeMillis()));
        }
    }

    public CachedInference getCachedInference(String imageSha256) {
        if (imageSha256 == null) return null;
        CachedInference cached = inferenceCache.get(imageSha256);
        if (cached != null) {
            if (System.currentTimeMillis() - cached.timestamp() < 15 * 60 * 1000) {
                return cached;
            } else {
                inferenceCache.remove(imageSha256);
            }
        }
        return null;
    }

    public float getClassConfidenceThreshold(String className, float baseThreshold) {
        float perClassThresh;
        if ("POTHOLE".equals(className)) {
            perClassThresh = potholeThreshold;
        } else if ("ROAD_CRACK".equals(className)) {
            perClassThresh = crackThreshold;
        } else if ("ROAD_FLOODING".equals(className)) {
            perClassThresh = floodingThreshold;
        } else if ("ROAD_OBSTACLE".equals(className)) {
            perClassThresh = obstacleThreshold;
        } else {
            perClassThresh = baseThreshold;
        }
        // Khi dùng ngưỡng mặc định (0.20), áp dụng đúng ngưỡng riêng từng class thay vì bị Math.min kéo tụt về 0.20.
        if (baseThreshold <= this.confidenceThreshold + 1e-4f) {
            return Math.max(0.15f, perClassThresh);
        }
        return Math.max(baseThreshold, Math.max(0.15f, perClassThresh));
    }

    public static final String[] CLASS_NAMES = {
        "POTHOLE",       // 0: Ổ gà / Hố sụt
        "ROAD_CRACK",    // 1: Vết nứt mặt đường
        "ROAD_FLOODING", // 2: Điểm ngập úng / Nước ngập
        "ROAD_OBSTACLE"  // 3: Chướng ngại vật / Vật cản
    };

    private final ResourceLoader resourceLoader;
    private OrtEnvironment env;
    private OrtSession session;
    private boolean isModelLoaded = false;
    private int cachedModelInputSize = 800;

    public AiInferenceService(ResourceLoader resourceLoader) {
        this.resourceLoader = resourceLoader;
    }

    @PostConstruct
    public void init() {
        try {
            env = OrtEnvironment.getEnvironment();
            OrtSession.SessionOptions opts = new OrtSession.SessionOptions();
            opts.setOptimizationLevel(OrtSession.SessionOptions.OptLevel.ALL_OPT);

            int cores = Runtime.getRuntime().availableProcessors();
            opts.setIntraOpNumThreads(Math.max(2, cores));
            opts.setInterOpNumThreads(Math.max(1, cores / 2));

            Resource modelResource = resourceLoader.getResource(
                    (modelPath != null && !modelPath.isBlank()) ? modelPath : "classpath:models/yolo11_multiclass_roadcare.onnx");
            if (!modelResource.exists()) {
                modelResource = resourceLoader.getResource("classpath:models/yolo11_multiclass_roadcare.onnx");
            }
            if (!modelResource.exists()) {
                modelResource = resourceLoader.getResource("classpath:models/yolov8_multiclass_roadcare.onnx");
            }
            if (modelResource.exists()) {
                try (InputStream is = modelResource.getInputStream()) {
                    byte[] modelBytes = is.readAllBytes();
                    session = env.createSession(modelBytes, opts);
                    isModelLoaded = true;

                    try {
                        NodeInfo inputNode = session.getInputInfo().get("images");
                        if (inputNode != null && inputNode.getInfo() instanceof TensorInfo tInfo) {
                            long[] inShape = tInfo.getShape();
                            if (inShape != null && inShape.length >= 4 && inShape[2] > 0) {
                                cachedModelInputSize = (int) inShape[2];
                            }
                        }
                    } catch (Exception ignored) {}

                    log.info("Mô hình YOLOv8 đã nạp thành công từ: {}. InputSize: {}x{}, Inputs: {}, Outputs: {}",
                            modelResource.getFilename(), cachedModelInputSize, cachedModelInputSize,
                            session.getInputNames(), session.getOutputNames());

                    // Khởi động làm ấm (Warmup) mô hình để JIT compile và cấp phát trước bộ nhớ ONNX Runtime
                    try {
                        long wStart = System.currentTimeMillis();
                        int wSize = cachedModelInputSize > 0 ? cachedModelInputSize : 640;
                        FloatBuffer dummyBuffer = FloatBuffer.allocate(1 * 3 * wSize * wSize);
                        try (OnnxTensor dummyTensor = OnnxTensor.createTensor(env, dummyBuffer, new long[]{1, 3, wSize, wSize});
                             OrtSession.Result ignored = session.run(Collections.singletonMap("images", dummyTensor))) {
                            log.info("Làm ấm (Warmup) mô hình YOLOv8 hoàn tất trong {}ms", System.currentTimeMillis() - wStart);
                        }
                    } catch (Exception we) {
                        log.debug("Warmup mô hình bỏ qua: {}", we.getMessage());
                    }
                }
            } else {
                log.warn("Chưa tìm thấy tệp mô hình ONNX tại {}.", modelPath);
            }
        } catch (Exception e) {
            log.error("Lỗi khi khởi tạo ONNX Runtime, chuyển sang chế độ dự phòng", e);
        }
    }

    @PreDestroy
    public void destroy() {
        try {
            if (session != null) session.close();
            if (env != null) env.close();
        } catch (Exception e) {
            log.error("Lỗi khi đóng ONNX session", e);
        }
    }

    public List<ImageTensorUtil.BoundingBox> runInferenceList(InputStream imageInputStream) {
        return runInferenceList(imageInputStream, this.confidenceThreshold);
    }

    /**
     * Suy luận phân tích ảnh mặt đường: Full-image + 2 road tiles + truy vết vết nứt chính (có YOLO xác nhận).
     */
    public List<ImageTensorUtil.BoundingBox> runInferenceList(InputStream imageInputStream, float customThreshold) {
        List<ImageTensorUtil.BoundingBox> result = new ArrayList<>();
        float effectiveThreshold = (customThreshold >= 0.05f && customThreshold <= 0.99f)
                ? customThreshold
                : this.confidenceThreshold;

        try {
            BufferedImage image = ImageIO.read(imageInputStream);
            if (image == null) {
                log.warn("Không thể giải mã ảnh thành BufferedImage (định dạng không hỗ trợ hoặc luồng rỗng)");
                return result;
            }

            int origWidth = image.getWidth();
            int origHeight = image.getHeight();

            if (isModelLoaded && session != null) {
                if (!isRoadEnvironment(image)) {
                    log.info("AI kiểm tra bối cảnh: Ảnh không thuộc phạm vi mặt đường giao thông (Road/Water thấp hoặc nhiều cây cối tự nhiên). Không phát hiện hư hỏng mặt đường.");
                    return result;
                }
                int modelInputSize = this.cachedModelInputSize;
                List<ImageTensorUtil.BoundingBox> allCandidates = new ArrayList<>();

                // PASS 1: QUÉT TOÀN BỘ KHUNG HÌNH
                allCandidates.addAll(inferSingleSubImage(image, modelInputSize, effectiveThreshold, 0, 0, origWidth, origHeight));

                // PASS 2: 2 ROAD TILES ĐÃ TĂNG TƯƠNG PHẢN
                List<Rectangle> tiles = generateFastRoadTiles(origWidth, origHeight);
                for (Rectangle tile : tiles) {
                    try {
                        BufferedImage tileImg = image.getSubimage(tile.x, tile.y, tile.width, tile.height);
                        List<ImageTensorUtil.BoundingBox> tileBoxes = inferSingleSubImage(
                                tileImg, modelInputSize, effectiveThreshold, tile.x, tile.y, origWidth, origHeight);
                        allCandidates.addAll(tileBoxes);
                    } catch (Exception te) {
                        log.debug("Bỏ qua tile [{}, {}, {}, {}]: {}", tile.x, tile.y, tile.width, tile.height, te.getMessage());
                    }
                }

                // PASS 3: VỚI ẢNH ĐỘ PHÂN GIẢI THẤP (< 450px), QUÉT BỔ SUNG PHÓNG ĐẠI BICUBIC ĐỂ BẮT CHI TIẾT VẬT CẢN/NỨT
                if (origWidth < 450 || origHeight < 350) {
                    try {
                        int targetW = Math.max(800, origWidth * 2);
                        int targetH = (int) ((long) origHeight * targetW / origWidth);
                        BufferedImage upscaled = new BufferedImage(targetW, targetH, BufferedImage.TYPE_INT_RGB);
                        Graphics2D g2 = upscaled.createGraphics();
                        g2.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BICUBIC);
                        g2.drawImage(image, 0, 0, targetW, targetH, null);
                        g2.dispose();

                        List<ImageTensorUtil.BoundingBox> upBoxes = inferSingleSubImage(
                                upscaled, modelInputSize, effectiveThreshold, 0, 0, targetW, targetH);
                        for (ImageTensorUtil.BoundingBox b : upBoxes) {
                            int origX = Math.round((float) b.getX() * origWidth / targetW);
                            int origY = Math.round((float) b.getY() * origHeight / targetH);
                            int origW = Math.round((float) b.getWidth() * origWidth / targetW);
                            int origH = Math.round((float) b.getHeight() * origHeight / targetH);
                            allCandidates.add(ImageTensorUtil.BoundingBox.builder()
                                    .className(b.getClassName())
                                    .confidence(b.getConfidence())
                                    .x(origX)
                                    .y(origY)
                                    .width(origW)
                                    .height(origH)
                                    .build());
                        }
                    } catch (Exception ue) {
                        log.debug("Lỗi quét upscaled pass cho ảnh nhỏ: {}", ue.getMessage());
                    }
                }

                if (log.isDebugEnabled()) {
                    for (ImageTensorUtil.BoundingBox c : allCandidates) {
                        log.debug("PRE-NMS {} raw={} [x={}, y={}, w={}, h={}]", c.getClassName(),
                                String.format("%.3f", c.getConfidence()), c.getX(), c.getY(), c.getWidth(), c.getHeight());
                    }
                }

                if (!allCandidates.isEmpty()) {
                    // BƯỚC 3: GLOBAL NMS
                    List<ImageTensorUtil.BoundingBox> nmsBoxes = ImageTensorUtil.applyNms(allCandidates, iouThreshold);

                    // Chuẩn hóa: Nếu là vũng lòng hốc chứa nước bùn (hoặc ổ gà nước chụp cận cảnh có viền đường khô bao quanh) -> POTHOLE
                    List<ImageTensorUtil.BoundingBox> sanitizedBoxes = new ArrayList<>();
                    for (ImageTensorUtil.BoundingBox b : nmsBoxes) {
                        if ("ROAD_FLOODING".equals(b.getClassName()) && isIsolatedWaterPothole(image, b, origWidth, origHeight)) {
                            log.debug("Chuyển ROAD_FLOODING cục bộ / chụp cận cảnh sang POTHOLE [x={}, y={}, w={}, h={}]",
                                    b.getX(), b.getY(), b.getWidth(), b.getHeight());
                            sanitizedBoxes.add(ImageTensorUtil.BoundingBox.builder()
                                    .className("POTHOLE")
                                    .confidence(b.getConfidence())
                                    .x(b.getX())
                                    .y(b.getY())
                                    .width(b.getWidth())
                                    .height(b.getHeight())
                                    .build());
                        } else {
                            sanitizedBoxes.add(b);
                        }
                    }

                    // BƯỚC 3.1: LỌC Ổ GÀ ẢO TRONG BIỂN NƯỚC
                    List<ImageTensorUtil.BoundingBox> nonFloodGhostBoxes = filterPotholesInFlood(sanitizedBoxes, origWidth, origHeight);

                    // BƯỚC 3.2: KHỬ XUNG ĐỘT ĐA LỚP
                    List<ImageTensorUtil.BoundingBox> conflictResolvedBoxes = suppressCrossClassConflicts(image, nonFloodGhostBoxes, origWidth, origHeight);

                    // BƯỚC 3.3: CHUẨN HÓA VẬT THỂ THEO BỐI CẢNH
                    List<ImageTensorUtil.BoundingBox> calibratedBoxes = calibratePlanAObjects(conflictResolvedBoxes, origWidth, origHeight);

                    // BƯỚC 3.4: HỢP NHẤT DẢI NỨT CÙNG PHƯƠNG, Ổ GÀ, VẬT CẢN & VÙNG NGẬP TRÙNG LẶP
                    List<ImageTensorUtil.BoundingBox> mergedBoxes = mergeFloodingBoxes(
                            mergeOverlappingObstacles(
                                    mergeOverlappingPotholes(mergeCollinearCracks(calibratedBoxes, origWidth, origHeight))),
                            origWidth, origHeight);

                    // BƯỚC 3.5: THU GỌN KHUNG + LOẠI BOX RÁC
                    List<ImageTensorUtil.BoundingBox> tightenedBoxes = tightenAndFilterBoundingBoxes(image, mergedBoxes);

                    // BƯỚC 3.6: LỌC RAW CONFIDENCE THEO NGƯỠNG RIÊNG TỪNG CLASS TRƯỚC KHI CHUẨN HÓA HIỂN THỊ
                    List<ImageTensorUtil.BoundingBox> thresholdPassedBoxes = new ArrayList<>();
                    for (ImageTensorUtil.BoundingBox b : tightenedBoxes) {
                        float classThresh = getClassConfidenceThreshold(b.getClassName(), effectiveThreshold);
                        if (b.getConfidence() >= classThresh) {
                            thresholdPassedBoxes.add(b);
                        } else {
                            log.debug("Lọc bỏ box [{}]: raw confidence {} < ngưỡng lớp {}", b.getClassName(), b.getConfidence(), classThresh);
                        }
                    }

                    // BƯỚC 3.7: CHUẨN HÓA ĐỘ TIN CẬY HIỂN THỊ CHO CÁC PHÁT HIỆN ĐÃ ĐẠT NGƯỠNG
                    List<ImageTensorUtil.BoundingBox> finalBoxes = applyDisplayCalibration(thresholdPassedBoxes, effectiveThreshold);

                    if (!finalBoxes.isEmpty()) {
                        StringBuilder details = new StringBuilder();
                        for (ImageTensorUtil.BoundingBox b : finalBoxes) {
                            details.append(String.format("[%s: %.1f%% (x=%d, y=%d, w=%d, h=%d)] ",
                                    b.getClassName(), b.getConfidence() * 100, b.getX(), b.getY(), b.getWidth(), b.getHeight()));
                        }
                        log.info("AI PHÁT HIỆN {} VỊ TRÍ HƯ HỎNG (Ngưỡng: {}% | Candidates: {} | Tiles: {}): {}",
                                finalBoxes.size(), (int) (effectiveThreshold * 100), allCandidates.size(), tiles.size(), details.toString().trim());
                        return finalBoxes;
                    }

                    log.info("AI quét ảnh: Không phát hiện hư hỏng mặt đường nào (Độ tin cậy < {}%)", (int) (effectiveThreshold * 100));
                    return finalBoxes;
                }
            }

            return result;

        } catch (Exception e) {
            log.error("Lỗi trong quá trình suy luận danh sách ảnh", e);
            return result;
        }
    }

    /**
     * Suy luận trên một ảnh con (Subimage / Tile) và quy đổi tọa độ ngược về ảnh gốc.
     */
    private List<ImageTensorUtil.BoundingBox> inferSingleSubImage(
            BufferedImage subImg, int modelInputSize, float effectiveThreshold,
            int offsetX, int offsetY, int origWidth, int origHeight) {

        List<ImageTensorUtil.BoundingBox> boxes = new ArrayList<>();
        int subW = subImg.getWidth();
        int subH = subImg.getHeight();

        ImageTensorUtil.LetterboxInfo lb = ImageTensorUtil.letterbox(subImg, modelInputSize);
        FloatBuffer tensorBuffer = lb.getBuffer();
        long[] shape = new long[]{1, 3, modelInputSize, modelInputSize};

        float scale = lb.getScale();
        int padLeft = lb.getPadLeft();
        int padTop = lb.getPadTop();

        try {
            FloatBuffer multiBuf = tensorBuffer.duplicate();
            try (OnnxTensor inputTensor = OnnxTensor.createTensor(env, multiBuf, shape);
                 OrtSession.Result results = session.run(Collections.singletonMap("images", inputTensor))) {

                float[][][] output = (float[][][]) results.get(0).getValue();
                int channels = output[0].length;
                int numAnchors = output[0][0].length;
                int numClasses = channels - 4;

                for (int i = 0; i < numAnchors; i++) {
                    float cx = output[0][0][i];
                    float cy = output[0][1][i];
                    float w = output[0][2][i];
                    float h = output[0][3][i];

                    int bestClassId = 0;
                    float bestConf = output[0][4][i];

                    for (int c = 1; c < numClasses; c++) {
                        float cConf = output[0][4 + c][i];
                        if (cConf > bestConf) {
                            bestConf = cConf;
                            bestClassId = c;
                        }
                    }

                    float crackConf = (numClasses > 1) ? output[0][5][i] : 0f;

                    String className = (bestClassId < CLASS_NAMES.length)
                            ? CLASS_NAMES[bestClassId]
                            : "ROAD_DAMAGE_" + bestClassId;

                    float candidateCollectThresh;
                    if ("ROAD_CRACK".equals(className)) {
                        candidateCollectThresh = Math.max(0.16f, effectiveThreshold * 0.80f);
                    } else if ("POTHOLE".equals(className)) {
                        candidateCollectThresh = Math.max(0.32f, effectiveThreshold * 0.95f);
                    } else if ("ROAD_FLOODING".equals(className)) {
                        candidateCollectThresh = Math.max(0.15f, effectiveThreshold * 0.75f);
                    } else if ("ROAD_OBSTACLE".equals(className)) {
                        candidateCollectThresh = Math.max(0.22f, effectiveThreshold * 0.80f);
                    } else {
                        candidateCollectThresh = Math.max(0.22f, effectiveThreshold * 0.80f);
                    }

                    if (bestConf >= candidateCollectThresh) {
                        float localCx = (cx - padLeft) / scale;
                        float localCy = (cy - padTop) / scale;
                        float localW = w / scale;
                        float localH = h / scale;

                        int lx = Math.max(0, (int) (localCx - localW / 2.0f));
                        int ly = Math.max(0, (int) (localCy - localH / 2.0f));
                        int lw = Math.min(subW - lx, (int) localW);
                        int lh = Math.min(subH - ly, (int) localH);

                        if (lw < 12 || lh < 12) continue;

                        int gx = lx + offsetX;
                        int gy = ly + offsetY;

                        if (gy < origHeight * 0.12f && (gy + lh) < origHeight * 0.18f) continue;

                        double boxAreaRatio = (double) (lw * lh) / (origWidth * origHeight);
                        float boxWidthRatio = (float) lw / origWidth;


                        if ("POTHOLE".equals(className)) {
                            float potholeAspect = (float) lw / Math.max(1, lh);
                            if (potholeAspect > 3.20f || potholeAspect < 0.35f) {
                                log.debug("POTHOLE rejected aspect={}: [{}, {}, {}, {}]", potholeAspect, gx, gy, lw, lh);
                                continue;
                            }
                            if (boxAreaRatio > 0.45 || (boxWidthRatio > 0.80 && boxAreaRatio > 0.30)) continue;
                            if (isLaneMarkingOrPaint(subImg, lx, ly, lw, lh) || isBrightRoadMarking(subImg, lx, ly, lw, lh)) {
                                continue;
                            }
                            if (isShadowArtifact(subImg, lx, ly, lw, lh)) {
                                continue;
                            }
                            if (bestConf < 0.35f && isDryAsphalt(subImg, lx, ly, lw, lh)) {
                                continue;
                            }
                            boolean isRealPotholeBowl = isWaterCavity(subImg, lx, ly, lw, lh) || isTruePotholeCavity(subImg, lx, ly, lw, lh);
                            if (!isRealPotholeBowl && bestConf < 0.28f) {
                                // Nếu độ tin cậy thấp (< 28%) và không có lòng trũng/chứa nước, loại bỏ bóng râm / mặt đường phẳng
                                continue;
                            }
                        } else if ("ROAD_CRACK".equals(className)) {
                            if (boxAreaRatio > 0.80) continue;
                            if (isLaneMarkingOrPaint(subImg, lx, ly, lw, lh) || isBrightRoadMarking(subImg, lx, ly, lw, lh)) {
                                continue;
                            }
                            if (isShadowArtifact(subImg, lx, ly, lw, lh)) {
                                continue;
                            }
                            float crackAspect = (float) lw / lh;
                            if ("ROAD_CRACK".equals(className)
                                    && crackAspect >= 0.65f && crackAspect <= 1.85f
                                    && (isWaterCavity(subImg, lx, ly, lw, lh) || (isTruePotholeCavity(subImg, lx, ly, lw, lh) && !isLaneMarkingOrPaint(subImg, lx, ly, lw, lh)))
                                    && !isThinCrackPattern(subImg, lx, ly, lw, lh)) {
                                // Hố chứa nước / lòng trũng dạng bát bị model gán nhầm là nứt -> trả về POTHOLE
                                className = "POTHOLE";
                            }
                        } else if ("ROAD_OBSTACLE".equals(className)) {
                            if (boxAreaRatio > 0.96) {
                                continue;
                            }
                            if (isStandingTreeCanopy(subImg, lx, ly, lw, lh, gy, origHeight)) {
                                continue;
                            }
                            if (isRoadsideGuardrailOrCurb(subImg, lx, ly, lw, lh, gx, origWidth)) {
                                continue;
                            }
                        } else if ("ROAD_FLOODING".equals(className)) {
                            if (boxAreaRatio > 0.85) continue;
                            if ((gy + lh) < origHeight * 0.40f || isStandingTreeCanopy(subImg, lx, ly, lw, lh, gy, origHeight)) {
                                continue;
                            }
                            if (bestConf < 0.50f && isDryAsphalt(subImg, lx, ly, lw, lh)) {
                                continue;
                            }
                            if (bestConf < candidateCollectThresh) {
                                continue;
                            }
                        }

                        boxes.add(ImageTensorUtil.BoundingBox.builder()
                                .className(className)
                                .confidence(bestConf)
                                .x(gx)
                                .y(gy)
                                .width(lw)
                                .height(lh)
                                .build());
                    }
                }
            }
        } catch (Exception e) {
            log.warn("Lỗi khi chạy tile [offset={},{}]: {}", offsetX, offsetY, e.getMessage());
        }

        return boxes;
    }

    private List<ImageTensorUtil.BoundingBox> applyDisplayCalibration(
            List<ImageTensorUtil.BoundingBox> boxes, float effectiveThreshold) {
        if (boxes == null || boxes.isEmpty()) return boxes;

        List<ImageTensorUtil.BoundingBox> calibrated = new ArrayList<>(boxes.size());
        for (ImageTensorUtil.BoundingBox b : boxes) {
            float rawConf = b.getConfidence();
            float displayConf = rawConf;
            if (rawConf >= effectiveThreshold) {
                float normalized = (rawConf - effectiveThreshold) / Math.max(0.01f, 1.0f - effectiveThreshold);
                displayConf = 0.65f + 0.30f * (float) Math.pow(normalized, 0.55);
                displayConf = Math.min(0.96f, Math.max(rawConf, displayConf));
                if ("ROAD_OBSTACLE".equals(b.getClassName()) && (b.getWidth() >= 60 || b.getHeight() >= 40)) {
                    // Vật cản lớn trên đường (cây đổ, rào chắn chắn ngang lòng đường)
                    displayConf = Math.max(0.75f, displayConf);
                }
            } else {
                displayConf = rawConf;
            }
            log.debug("CALIB {} raw={} -> display={}", b.getClassName(),
                    String.format("%.3f", rawConf), String.format("%.3f", displayConf));
            calibrated.add(ImageTensorUtil.BoundingBox.builder()
                    .className(b.getClassName())
                    .confidence(displayConf)
                    .x(b.getX())
                    .y(b.getY())
                    .width(b.getWidth())
                    .height(b.getHeight())
                    .polygon(b.getPolygon())
                    .trackId(b.getTrackId())
                    .build());
        }
        return calibrated;
    }

    private List<Rectangle> generateFastRoadTiles(int origW, int origH) {
        List<Rectangle> tiles = new ArrayList<>();
        if (origW < 200 || origH < 150) {
            return tiles;
        }

        int roadY0 = (int) (origH * 0.15);
        int roadH = origH - roadY0;

        // Tile 1: Nửa trên cung đường xa
        int farH = (int) (roadH * 0.68);
        tiles.add(new Rectangle(0, roadY0, origW, farH));

        // Tile 2: Nửa dưới cung đường gần
        int nearY = roadY0 + (int) (roadH * 0.25);
        int nearH = origH - nearY;
        tiles.add(new Rectangle(0, nearY, origW, nearH));

        if (origW >= 1200) {
            // Khi ảnh có độ phân giải lớn, bổ sung 2 lát ngang gối đầu nhau để bắt chi tiết nhỏ mà không lãng phí tài nguyên
            int roadMidY = (int) (origH * 0.22);
            int roadMidH = (int) (origH * 0.62);
            int sliceW = (int) (origW * 0.58);
            tiles.add(new Rectangle(0, roadMidY, sliceW, roadMidH)); // Lát trái
            tiles.add(new Rectangle(origW - sliceW, roadMidY, sliceW, roadMidH)); // Lát phải
        }

        return tiles;
    }

    private BufferedImage enhanceCrackContrast(BufferedImage src) {
        int w = src.getWidth();
        int h = src.getHeight();
        BufferedImage dst = new BufferedImage(w, h, BufferedImage.TYPE_INT_RGB);

        int[] lut = new int[256];
        for (int i = 0; i < 256; i++) {
            if (i < 90) {
                lut[i] = Math.max(0, (int) (i * 0.80));
            } else if (i < 200) {
                lut[i] = Math.min(255, (int) (i * 1.06));
            } else {
                lut[i] = i;
            }
        }

        int[] pixels = src.getRGB(0, 0, w, h, null, 0, w);
        for (int i = 0; i < pixels.length; i++) {
            int rgb = pixels[i];
            int r = lut[(rgb >> 16) & 0xFF];
            int g = lut[(rgb >> 8) & 0xFF];
            int b = lut[rgb & 0xFF];
            pixels[i] = (r << 16) | (g << 8) | b;
        }
        dst.setRGB(0, 0, w, h, pixels, 0, w);
        return dst;
    }

    private boolean isRoadEnvironment(BufferedImage img) {
        if (img == null) return false;
        int w = img.getWidth();
        int h = img.getHeight();
        if (w <= 0 || h <= 0) return false;

        int total = 0;
        int neutralRoad = 0;
        int waterLike = 0;
        int foliageLike = 0;
        int bottomTotal = 0;
        int bottomRoadOrWater = 0;

        int step = Math.max(2, Math.min(w, h) / 40);

        for (int y = 0; y < h; y += step) {
            for (int x = 0; x < w; x += step) {
                int rgb = img.getRGB(x, y);
                int r = (rgb >> 16) & 0xFF;
                int g = (rgb >> 8) & 0xFF;
                int b = rgb & 0xFF;
                int luma = (int) (0.299 * r + 0.587 * g + 0.114 * b);
                total++;

                boolean isFoliage = (g > r + 15 && g > b + 15 && g > 45);
                boolean isNeutral = (Math.abs(r - g) <= 20 && Math.abs(g - b) <= 20 && Math.abs(r - b) <= 20 && luma >= 30 && luma <= 220);
                boolean isWater = !isNeutral && !isFoliage && (
                        (r > b + 15 && g > b + 8 && (r - g) <= 30 && luma >= 50 && luma <= 225) ||
                        (b > r + 15 && b > g + 8 && luma >= 70 && y >= h * 0.35)
                );

                if (isFoliage) foliageLike++;
                else if (isWater) waterLike++;
                else if (isNeutral) neutralRoad++;

                if (y >= h * 0.40) {
                    bottomTotal++;
                    if (isNeutral || isWater) bottomRoadOrWater++;
                }
            }
        }

        if (total == 0) return false;
        float roadRatio = (float) neutralRoad / total;
        float waterRatio = (float) waterLike / total;
        float foliageRatio = (float) foliageLike / total;
        float bottomRoadRatio = bottomTotal > 0 ? (float) bottomRoadOrWater / bottomTotal : 0f;

        log.info("RoadEnv check: roadRatio={}% waterRatio={}% foliageRatio={}% bottomRoad={}%",
                Math.round(roadRatio * 100), Math.round(waterRatio * 100),
                Math.round(foliageRatio * 100), Math.round(bottomRoadRatio * 100));

        // CẢNH BÁO THỰC ĐỊA: Không được chặn các trường hợp cây đổ gãy chắn đường (Fallen Tree Obstacle)!
        // Khi cây cổ thụ hoặc cành lớn ngã đè mặt đường, tán lá xanh có thể chiếm 35-65% bức ảnh.
        // Chỉ từ chối nếu toàn bộ ảnh hầu như chỉ có rừng rậm/cây cối và đáy ảnh không hề có mặt đường (bottomRoad < 15%)
        if (foliageRatio >= 0.70f && bottomRoadRatio < 0.15f) {
            log.info("AI kiểm tra bối cảnh: Tán lá rậm rạp áp đảo hoàn toàn (>70%) và đáy ảnh không có mặt đường. Bỏ qua ảnh thiên nhiên.");
            return false;
        }

        // Bối cảnh đường giao thông: phần nửa dưới hoặc tổng thể có bề mặt đường/nước ngập tối thiểu
        boolean isRoad = (bottomRoadRatio >= 0.25f || (roadRatio + waterRatio) >= 0.18f);
        if (!isRoad) {
            log.info("AI kiểm tra bối cảnh: Không đủ đặc trưng mặt đường (bottomRoadRatio={}%, roadRatio+waterRatio={}%). Bỏ qua.",
                    Math.round(bottomRoadRatio * 100), Math.round((roadRatio + waterRatio) * 100));
        }
        return isRoad;
    }

    private boolean isLaneMarkingOrPaint(BufferedImage img, int x, int y, int w, int h) {
        if (w <= 0 || h <= 0) return false;

        int sampleStep = Math.max(1, Math.min(w, h) / 35);
        int totalSampled = 0;
        int brightPaintPixels = 0;
        int darkFissurePixels = 0;
        int deepBlackCrackCorePixels = 0;
        long totalLuma = 0;

        int maxX = Math.min(img.getWidth(), x + w);
        int maxY = Math.min(img.getHeight(), y + h);

        for (int py = y; py < maxY; py += sampleStep) {
            for (int px = x; px < maxX; px += sampleStep) {
                int rgb = img.getRGB(px, py);
                int r = (rgb >> 16) & 0xFF;
                int g = (rgb >> 8) & 0xFF;
                int b = rgb & 0xFF;
                totalLuma += (int) (0.299 * r + 0.587 * g + 0.114 * b);
                totalSampled++;
            }
        }

        if (totalSampled == 0) return false;
        int meanLuma = (int) (totalLuma / totalSampled);

        for (int py = y; py < maxY; py += sampleStep) {
            for (int px = x; px < maxX; px += sampleStep) {
                int rgb = img.getRGB(px, py);
                int r = (rgb >> 16) & 0xFF;
                int g = (rgb >> 8) & 0xFF;
                int b = rgb & 0xFF;
                int luma = (int) (0.299 * r + 0.587 * g + 0.114 * b);

                boolean isWhitePaint = (luma >= 185 && Math.abs(r - g) <= 20 && Math.abs(g - b) <= 24)
                        || (luma >= 160 && luma >= meanLuma + 18 && Math.abs(r - g) <= 18 && Math.abs(g - b) <= 20);
                boolean isYellowPaint = (r > 165 && g > 130 && (r - b) >= 30);

                if (isWhitePaint || isYellowPaint) {
                    brightPaintPixels++;
                }

                if (luma <= meanLuma - 22 || luma < 90) {
                    darkFissurePixels++;
                }

                if (luma < 50 && luma <= meanLuma - 28) {
                    deepBlackCrackCorePixels++;
                }
            }
        }

        float paintRatio = (float) brightPaintPixels / totalSampled;
        float darkRatio = (float) darkFissurePixels / totalSampled;

        if (deepBlackCrackCorePixels >= 3 || (darkRatio >= 0.015f && darkFissurePixels >= 4)) {
            return false;
        }

        float aspect = (float) w / h;
        boolean isStripeShape = (aspect <= 0.85f) || (aspect >= 1.15f);

        if (paintRatio >= 0.30f && darkRatio < 0.010f) {
            return true;
        }

        return isStripeShape && paintRatio >= 0.18f && darkRatio < 0.008f;
    }

    private boolean isBrightRoadMarking(BufferedImage img, int x, int y, int w, int h) {
        if (img == null || w <= 0 || h <= 0) return false;
        int imgW = img.getWidth();
        int imgH = img.getHeight();

        int rx = Math.max(0, Math.min(x, imgW - 1));
        int ry = Math.max(0, Math.min(y, imgH - 1));
        int rw = Math.min(w, imgW - rx);
        int rh = Math.min(h, imgH - ry);
        if (rw <= 8 || rh <= 8) return false;

        int step = Math.max(1, Math.min(rw, rh) / 25);
        int total = 0;
        int brightPaintCount = 0;
        long totalLuma = 0;

        for (int py = ry; py < ry + rh; py += step) {
            for (int px = rx; px < rx + rw; px += step) {
                int rgb = img.getRGB(px, py);
                int r = (rgb >> 16) & 0xFF;
                int g = (rgb >> 8) & 0xFF;
                int b = rgb & 0xFF;
                int luma = (int) (0.299 * r + 0.587 * g + 0.114 * b);
                totalLuma += luma;
                total++;

                boolean isWhiteStripe = (luma >= 150 && Math.abs(r - g) <= 25 && Math.abs(g - b) <= 25 && Math.abs(r - b) <= 25)
                        || (luma >= 120 && Math.abs(r - g) <= 15 && Math.abs(g - b) <= 15);
                boolean isYellowStripe = (r > 160 && g > 125 && (r - b) >= 30);
                if (isWhiteStripe || isYellowStripe) {
                    brightPaintCount++;
                }
            }
        }

        if (total == 0) return false;
        float paintRatio = (float) brightPaintCount / total;

        // Nếu hộp chứa vạch sơn rõ ràng (chiếm từ 8% đến 55% diện tích hộp)
        if (paintRatio >= 0.08f && paintRatio <= 0.55f) {
            int meanLuma = (int) (totalLuma / total);
            int d = Math.max(2, Math.min(rw, rh) / 20);
            int fissureValleys = 0;
            for (int py = ry + d; py < ry + rh - d; py += step * 2) {
                for (int px = rx + d; px < rx + rw - d; px += step * 2) {
                    int c = (int) (0.299 * ((img.getRGB(px, py) >> 16) & 0xFF) + 0.587 * ((img.getRGB(px, py) >> 8) & 0xFF) + 0.114 * (img.getRGB(px, py) & 0xFF));
                    int l = (int) (0.299 * ((img.getRGB(px - d, py) >> 16) & 0xFF) + 0.587 * ((img.getRGB(px - d, py) >> 8) & 0xFF) + 0.114 * (img.getRGB(px - d, py) & 0xFF));
                    int r = (int) (0.299 * ((img.getRGB(px + d, py) >> 16) & 0xFF) + 0.587 * ((img.getRGB(px + d, py) >> 8) & 0xFF) + 0.114 * (img.getRGB(px + d, py) & 0xFF));
                    int u = (int) (0.299 * ((img.getRGB(px, py - d) >> 16) & 0xFF) + 0.587 * ((img.getRGB(px, py - d) >> 8) & 0xFF) + 0.114 * (img.getRGB(px, py - d) & 0xFF));
                    int dn = (int) (0.299 * ((img.getRGB(px, py + d) >> 16) & 0xFF) + 0.587 * ((img.getRGB(px, py + d) >> 8) & 0xFF) + 0.114 * (img.getRGB(px, py + d) & 0xFF));

                    boolean isValleyH = (l - c >= 16 && r - c >= 16 && Math.abs(l - r) <= 25);
                    boolean isValleyV = (u - c >= 16 && dn - c >= 16 && Math.abs(u - dn) <= 25);
                    if ((isValleyH || isValleyV) && c < meanLuma - 25) {
                        fissureValleys++;
                    }
                }
            }
            if (fissureValleys < 10) {
                return true;
            }
        }

        return false;
    }

    private boolean isShadowArtifact(BufferedImage img, int x, int y, int w, int h) {
        if (img == null || w <= 0 || h <= 0) return false;

        int imgW = img.getWidth();
        int imgH = img.getHeight();
        int rx = Math.max(0, Math.min(x, imgW - 1));
        int ry = Math.max(0, Math.min(y, imgH - 1));
        int rw = Math.min(w, imgW - rx);
        int rh = Math.min(h, imgH - ry);
        if (rw <= 6 || rh <= 6) return false;

        int step = Math.max(1, Math.min(rw, rh) / 30);
        int totalSampled = 0;
        long sumLuma = 0;
        long sumSqLuma = 0;
        int extremeDarkCrackPixels = 0;

        for (int py = ry; py < ry + rh; py += step) {
            for (int px = rx; px < rx + rw; px += step) {
                int rgb = img.getRGB(px, py);
                int r = (rgb >> 16) & 0xFF;
                int g = (rgb >> 8) & 0xFF;
                int b = rgb & 0xFF;
                int luma = (int) (0.299 * r + 0.587 * g + 0.114 * b);

                totalSampled++;
                sumLuma += luma;
                sumSqLuma += ((long) luma * luma);

                if (luma < 75) {
                    extremeDarkCrackPixels++;
                }
            }
        }

        if (totalSampled == 0) return false;

        double mean = (double) sumLuma / totalSampled;
        double variance = ((double) sumSqLuma / totalSampled) - (mean * mean);
        double stdDev = Math.sqrt(Math.max(0, variance));

        return (mean < 115 && stdDev < 11.5 && extremeDarkCrackPixels < 2);
    }

    /**
     * ĐÃ SỬA: chỉ coi là vết nứt mảnh khi khung dài/hẹp và có đủ pixel tối.
     * Không còn trả true cho khung gần vuông (hố tròn / ổ gà).
     */
    private boolean isThinCrackPattern(BufferedImage img, int x, int y, int w, int h) {
        if (w <= 0 || h <= 0) return false;

        float aspect = (float) w / h;
        boolean isElongated = (aspect <= 0.80f) || (aspect >= 1.30f);

        int sampleStep = Math.max(1, Math.min(w, h) / 35);
        int totalSampled = 0;
        long totalLuma = 0;

        int maxX = Math.min(img.getWidth(), x + w);
        int maxY = Math.min(img.getHeight(), y + h);

        for (int py = y; py < maxY; py += sampleStep) {
            for (int px = x; px < maxX; px += sampleStep) {
                int rgb = img.getRGB(px, py);
                int r = (rgb >> 16) & 0xFF;
                int g = (rgb >> 8) & 0xFF;
                int b = rgb & 0xFF;
                totalLuma += (int) (0.299 * r + 0.587 * g + 0.114 * b);
                totalSampled++;
            }
        }

        if (totalSampled == 0) return false;

        int meanLuma = (int) (totalLuma / totalSampled);
        int darkThreshold = Math.max(70, Math.min(130, meanLuma - 18));

        int darkCavityPixels = 0;
        for (int py = y; py < maxY; py += sampleStep) {
            for (int px = x; px < maxX; px += sampleStep) {
                int rgb = img.getRGB(px, py);
                int r = (rgb >> 16) & 0xFF;
                int g = (rgb >> 8) & 0xFF;
                int b = rgb & 0xFF;
                int luma = (int) (0.299 * r + 0.587 * g + 0.114 * b);

                if (luma <= darkThreshold || luma < 100) {
                    darkCavityPixels++;
                }
            }
        }

        float darkRatio = (float) darkCavityPixels / totalSampled;
        return isElongated && darkRatio >= 0.008f;
    }

    private boolean isTruePotholeCavity(BufferedImage img, int x, int y, int w, int h) {
        if (img == null || w <= 0 || h <= 0) return false;

        float aspect = (float) w / h;
        if (aspect < 0.50f || aspect > 2.50f) {
            return false;
        }

        int imgW = img.getWidth();
        int imgH = img.getHeight();
        int rx = Math.max(0, Math.min(x, imgW - 1));
        int ry = Math.max(0, Math.min(y, imgH - 1));
        int rw = Math.min(w, imgW - rx);
        int rh = Math.min(h, imgH - ry);
        if (rw <= 6 || rh <= 6) return false;

        // Vạch kẻ đường / sơn giao thông phản quang không bao giờ là ổ gà
        if (isLaneMarkingOrPaint(img, rx, ry, rw, rh) || isBrightRoadMarking(img, rx, ry, rw, rh)) {
            return false;
        }

        // Lấy mẫu độ sáng viền mặt đường xung quanh bounding box
        int rimPad = Math.max(4, Math.min(rw, rh) / 6);
        int rimX1 = Math.max(0, rx - rimPad);
        int rimY1 = Math.max(0, ry - rimPad);
        int rimX2 = Math.min(imgW, rx + rw + rimPad);
        int rimY2 = Math.min(imgH, ry + rh + rimPad);

        long rimLumaTotal = 0;
        int rimSampled = 0;
        int rimStep = Math.max(1, rimPad / 2);

        for (int px = rimX1; px < rimX2; px += rimStep) {
            for (int py = rimY1; py < ry; py += rimStep) {
                int rgb = img.getRGB(px, py);
                rimLumaTotal += (int) (0.299 * ((rgb >> 16) & 0xFF) + 0.587 * ((rgb >> 8) & 0xFF) + 0.114 * (rgb & 0xFF));
                rimSampled++;
            }
            for (int py = ry + rh; py < rimY2; py += rimStep) {
                int rgb = img.getRGB(px, py);
                rimLumaTotal += (int) (0.299 * ((rgb >> 16) & 0xFF) + 0.587 * ((rgb >> 8) & 0xFF) + 0.114 * (rgb & 0xFF));
                rimSampled++;
            }
        }
        for (int py = ry; py < ry + rh; py += rimStep) {
            for (int px = rimX1; px < rx; px += rimStep) {
                int rgb = img.getRGB(px, py);
                rimLumaTotal += (int) (0.299 * ((rgb >> 16) & 0xFF) + 0.587 * ((rgb >> 8) & 0xFF) + 0.114 * (rgb & 0xFF));
                rimSampled++;
            }
            for (int px = rx + rw; px < rimX2; px += rimStep) {
                int rgb = img.getRGB(px, py);
                rimLumaTotal += (int) (0.299 * ((rgb >> 16) & 0xFF) + 0.587 * ((rgb >> 8) & 0xFF) + 0.114 * (rgb & 0xFF));
                rimSampled++;
            }
        }

        int rimMeanLuma = rimSampled > 0 ? (int) (rimLumaTotal / rimSampled) : 128;

        int step = Math.max(1, Math.min(rw, rh) / 25);
        int totalSampled = 0;
        int deepCavityPixels = 0;
        int waterInCavity = 0;

        int deepBowlThreshold = Math.max(45, rimMeanLuma - 20);

        for (int py = ry; py < ry + rh; py += step) {
            for (int px = rx; px < rx + rw; px += step) {
                int rgb = img.getRGB(px, py);
                int r = (rgb >> 16) & 0xFF;
                int g = (rgb >> 8) & 0xFF;
                int b = rgb & 0xFF;
                int luma = (int) (0.299 * r + 0.587 * g + 0.114 * b);
                totalSampled++;

                // Hố sâu có độ tối chìm rõ rệt so với mặt đường bao quanh
                if (luma <= deepBowlThreshold) {
                    deepCavityPixels++;
                }

                // Hoặc hố chứa nước/bùn đọng
                boolean isNeutralAsphalt = (Math.abs(r - g) <= 12 && Math.abs(g - b) <= 12);
                boolean isWaterCavity = !isNeutralAsphalt && (
                        (r > b + 16 && g > b + 8 && luma >= 60 && luma <= 210) || // Nước bùn
                        (b > r + 12 && b > g + 6 && luma >= 65) || // Nước xanh
                        (luma >= 210 && Math.abs(r - b) <= 20) // Nước lóa sáng
                );
                if (isWaterCavity) {
                    waterInCavity++;
                }
            }
        }

        if (totalSampled == 0) return false;

        float bowlRatio = (float) deepCavityPixels / totalSampled;
        float waterRatio = (float) waterInCavity / totalSampled;

        // Phải có độ trũng sâu so với mặt đường bao quanh (bowlRatio >= 0.22) hoặc chứa nước (waterRatio >= 0.15)
        return (bowlRatio >= 0.22f || waterRatio >= 0.15f);
    }

    private boolean isStandingTreeCanopy(BufferedImage img, int x, int y, int w, int h, int gy, int origH) {
        if (img == null || w <= 0 || h <= 0) return false;

        int imgW = img.getWidth();
        int imgH = img.getHeight();
        int rx = Math.max(0, Math.min(x, imgW - 1));
        int ry = Math.max(0, Math.min(y, imgH - 1));
        int rw = Math.min(w, imgW - rx);
        int rh = Math.min(h, imgH - ry);

        if (rw <= 4 || rh <= 4) return false;

        int step = Math.max(1, Math.min(rw, rh) / 20);
        int totalSampled = 0;
        int foliagePixels = 0;
        int skyPixels = 0;
        int woodPixels = 0;

        for (int py = ry; py < ry + rh; py += step) {
            for (int px = rx; px < rx + rw; px += step) {
                int rgb = img.getRGB(px, py);
                int r = (rgb >> 16) & 0xFF;
                int g = (rgb >> 8) & 0xFF;
                int b = rgb & 0xFF;

                totalSampled++;

                // Lá cây phải có sắc thái xanh lục đặc trưng
                boolean isFoliage = (g > r + 10 && g > b + 10 && g > 40)
                        || (g > 60 && g > (int)(r * 1.15) && g > (int)(b * 1.15));
                // Bầu trời
                boolean isSkyBackground = (b > r + 20 && b > g + 10 && b > 110)
                        || (gy < origH * 0.15f && r > 215 && g > 215 && b > 215);
                // Thân gỗ / cành cây gãy màu nâu đậm
                boolean isWood = (r > 60 && r < 165 && g > 40 && g < 130 && b < 100 && r > g && g > b);

                if (isFoliage) foliagePixels++;
                if (isSkyBackground) skyPixels++;
                if (isWood) woodPixels++;
            }
        }

        if (totalSampled == 0) return false;

        float foliageRatio = (float) foliagePixels / totalSampled;
        float skyRatio = (float) skyPixels / totalSampled;
        float woodRatio = (float) woodPixels / totalSampled;

        // Tán cây đứng trên không (nửa trên ảnh)
        if ((foliageRatio >= 0.28f || (foliageRatio >= 0.14f && (foliageRatio + skyRatio) >= 0.50f)) && gy < origH * 0.55f) {
            return true;
        }

        // Cây xanh đứng thẳng ở mép đường, vỉa hè, sườn đèo (không cắt ngang trung tâm làn đường)
        boolean isSidePosition = (rx + rw < (int) (imgW * 0.35f)) || (rx > (int) (imgW * 0.65f));
        if (foliageRatio >= 0.22f && isSidePosition && rw < (int) (imgW * 0.40f)) {
            return true;
        }

        return false;
    }

    private boolean isRoadsideGuardrailOrCurb(BufferedImage img, int x, int y, int w, int h, int gx, int origW) {
        if (img == null || w <= 0 || h <= 0) return false;

        // Hộ lan lề đường (Guardrail) luôn là thanh kim loại dẹp mỏng (chiều cao h nhỏ < 22% chiều cao ảnh)
        // Các chướng ngại vật lớn (cây đổ, rào chắn, xe cộ, đất đá) có chiều cao lớn không thể là hộ lan
        if (h >= (int) (img.getHeight() * 0.22f)) {
            return false;
        }

        boolean isRightShoulder = (gx + w) >= (int) (origW * 0.70f);
        boolean isLeftShoulder = (gx <= (int) (origW * 0.30f));
        if (!isRightShoulder && !isLeftShoulder) {
            return false;
        }

        float aspect = (float) w / h;
        // Hộ lan lề đường (Guardrail) luôn là dải thanh kim loại nằm ngang kéo dài (aspect >= 2.2)
        // Các vật thể riêng lẻ (cọc tiêu, đá, thùng hàng, rào chắn tạm thời) không bị coi là hộ lan
        if (aspect < 2.2f || w < (int) (origW * 0.15f)) {
            return false;
        }

        int imgW = img.getWidth();
        int imgH = img.getHeight();
        int rx = Math.max(0, Math.min(x, imgW - 1));
        int ry = Math.max(0, Math.min(y, imgH - 1));
        int rw = Math.min(w, imgW - rx);
        int rh = Math.min(h, imgH - ry);
        if (rw <= 6 || rh <= 6) return false;

        int step = Math.max(1, Math.min(rw, rh) / 25);
        int totalSampled = 0;
        int barrierStripePixels = 0;

        for (int py = ry; py < ry + rh; py += step) {
            for (int px = rx; px < rx + rw; px += step) {
                int rgb = img.getRGB(px, py);
                int r = (rgb >> 16) & 0xFF;
                int g = (rgb >> 8) & 0xFF;
                int b = rgb & 0xFF;
                int luma = (int) (0.299 * r + 0.587 * g + 0.114 * b);
                totalSampled++;

                boolean isRedStripe = (r > 140 && r > g + 28 && r > b + 28);
                boolean isWhitePaint = (luma >= 170 && Math.abs(r - g) <= 25 && Math.abs(g - b) <= 25);

                if (isRedStripe || isWhitePaint) {
                    barrierStripePixels++;
                }
            }
        }

        if (totalSampled == 0) return false;
        float barrierRatio = (float) barrierStripePixels / totalSampled;
        return (barrierRatio >= 0.15f);
    }

    private boolean isWaterCavity(BufferedImage img, int x, int y, int w, int h) {
        if (img == null || w <= 0 || h <= 0) return false;

        int imgW = img.getWidth();
        int imgH = img.getHeight();
        int rx = Math.max(0, Math.min(x, imgW - 1));
        int ry = Math.max(0, Math.min(y, imgH - 1));
        int rw = Math.min(w, imgW - rx);
        int rh = Math.min(h, imgH - ry);
        if (rw <= 6 || rh <= 6) return false;

        int step = Math.max(1, Math.min(rw, rh) / 20);
        int totalSampled = 0;
        int waterSurfacePixels = 0;

        for (int py = ry; py < ry + rh; py += step) {
            for (int px = rx; px < rx + rw; px += step) {
                int rgb = img.getRGB(px, py);
                int r = (rgb >> 16) & 0xFF;
                int g = (rgb >> 8) & 0xFF;
                int b = rgb & 0xFF;

                int luma = (int) (0.299 * r + 0.587 * g + 0.114 * b);
                totalSampled++;

                boolean isNeutralDryAsphalt = (Math.abs(r - g) <= 15 && Math.abs(g - b) <= 15 && Math.abs(r - b) <= 15 && luma <= 215);

                // Nước đọng lòng hố là chất lỏng có độ biến thiên cục bộ thấp (mặt nước phẳng)
                int grad = 0;
                if (px + 2 < imgW) {
                    int rgbR = img.getRGB(px + 2, py);
                    grad += Math.abs(luma - (int) (0.299 * ((rgbR >> 16) & 0xFF) + 0.587 * ((rgbR >> 8) & 0xFF) + 0.114 * (rgbR & 0xFF)));
                }
                if (py + 2 < imgH) {
                    int rgbD = img.getRGB(px, py + 2);
                    grad += Math.abs(luma - (int) (0.299 * ((rgbD >> 16) & 0xFF) + 0.587 * ((rgbD >> 8) & 0xFF) + 0.114 * (rgbD & 0xFF)));
                }
                boolean isSmoothLiquid = (grad <= 16);

                boolean isMirrorWater = !isNeutralDryAsphalt && (luma > 220 && Math.abs(r - b) < 25 && isSmoothLiquid);
                boolean isSkyBlueWater = (b > r + 15 && b > g + 8 && luma > 110);
                boolean isMuddyWater = isSmoothLiquid && (r > b + 18 && g > b + 10 && (r - g) <= 28 && luma >= 65 && luma <= 215);

                if (isMirrorWater || isSkyBlueWater || isMuddyWater) {
                    waterSurfacePixels++;
                }
            }
        }

        if (totalSampled == 0) return false;
        float waterRatio = (float) waterSurfacePixels / totalSampled;
        return (waterRatio >= 0.30f);
    }

    private boolean isDryAsphalt(BufferedImage img, int x, int y, int w, int h) {
        if (img == null || w <= 0 || h <= 0) return false;

        int imgW = img.getWidth();
        int imgH = img.getHeight();
        int rx = Math.max(0, Math.min(x, imgW - 1));
        int ry = Math.max(0, Math.min(y, imgH - 1));
        int rw = Math.min(w, imgW - rx);
        int rh = Math.min(h, imgH - ry);

        if (rw <= 8 || rh <= 8) return false;

        int step = Math.max(2, Math.min(rw, rh) / 25);
        int totalSampled = 0;
        int dryAsphaltPixels = 0;
        int waterLikePixels = 0;

        for (int py = ry; py < ry + rh; py += step) {
            for (int px = rx; px < rx + rw; px += step) {
                int rgb = img.getRGB(px, py);
                int r = (rgb >> 16) & 0xFF;
                int g = (rgb >> 8) & 0xFF;
                int b = rgb & 0xFF;

                int luma = (int) (0.299 * r + 0.587 * g + 0.114 * b);
                totalSampled++;

                int diffRG = Math.abs(r - g);
                int diffGB = Math.abs(g - b);
                int diffRB = Math.abs(r - b);
                boolean isNeutralGrayOrWhite = (diffRG <= 20 && diffGB <= 20 && diffRB <= 20);

                boolean isSkyTintWater = (b > r + 15 && b > g + 8 && luma > 105);
                boolean isMuddyFlood = (r > b + 25 && g > b + 10 && luma >= 50 && luma <= 165);
                boolean isWaterReflection = (luma >= 165 && Math.abs(r - b) <= 25);

                if (isSkyTintWater || isMuddyFlood || isWaterReflection) {
                    waterLikePixels++;
                } else if (isNeutralGrayOrWhite && luma >= 25 && luma <= 155) {
                    dryAsphaltPixels++;
                }
            }
        }

        if (totalSampled == 0) return false;

        float dryRatio = (float) dryAsphaltPixels / totalSampled;
        float waterRatio = (float) waterLikePixels / totalSampled;

        return (dryRatio >= 0.50f && waterRatio < 0.15f);
    }

    /**
     * Phân biệt ổ gà chứa nước (kể cả khi chụp cận cảnh chiếm 55-85% khung hình) với ngập úng diện rộng:
     * ổ gà cục bộ vẫn còn lòng hố chứa nước và dải mặt đường khô bao quanh bên ngoài hai bên + trên/dưới.
     */
    boolean isIsolatedWaterPothole(BufferedImage img, ImageTensorUtil.BoundingBox b, int origW, int origH) {
        if (img == null || b == null) return false;
        float wRatio = (float) b.getWidth() / Math.max(1, origW);
        float aRatio = (float) (b.getWidth() * b.getHeight()) / Math.max(1, (origW * origH));
        if (!isWaterCavity(img, b.getX(), b.getY(), b.getWidth(), b.getHeight())) {
            return false;
        }
        if (wRatio < 0.55f && aRatio < 0.22f) {
            return true;
        }
        return wRatio < 0.88f && aRatio < 0.65f
                && isEnclosedDryRoadPerimeter(img, b.getX(), b.getY(), b.getWidth(), b.getHeight(), origW, origH);
    }

    /**
     * Kiểm tra vùng viền ngoài hộp bao có phải mặt đường khô bao bọc ổ gà cục bộ hay không.
     * Yêu cầu khô ở cả hai mép trái/phải và ít nhất một mép trên/dưới để không nhầm ngập đường tràn mép.
     */
    boolean isEnclosedDryRoadPerimeter(BufferedImage img, int x, int y, int w, int h, int origW, int origH) {
        if (img == null || w <= 0 || h <= 0) return false;
        int minSideMargin = Math.max(12, Math.round(origW * 0.03f));
        int minVertMargin = Math.max(12, Math.round(origH * 0.03f));
        int rightSpace = origW - (x + w);
        int bottomSpace = origH - (y + h);
        if (x < minSideMargin || rightSpace < minSideMargin) {
            return false;
        }

        int padX = Math.max(minSideMargin, Math.round(origW * 0.08f));
        int padY = Math.max(minVertMargin, Math.round(origH * 0.08f));

        int leftStripW = Math.min(padX, x);
        int rightStripW = Math.min(padX, rightSpace);
        boolean hasLeftDry = isDryAsphalt(img, Math.max(0, x - leftStripW), y, leftStripW, h);
        boolean hasRightDry = isDryAsphalt(img, x + w, y, rightStripW, h);
        if (!hasLeftDry || !hasRightDry) {
            return false;
        }

        boolean hasTopDry = y >= minVertMargin
                && isDryAsphalt(img, x, Math.max(0, y - Math.min(padY, y)), w, Math.min(padY, y));
        boolean hasBottomDry = bottomSpace >= minVertMargin
                && isDryAsphalt(img, x, y + h, w, Math.min(padY, bottomSpace));
        return hasTopDry || hasBottomDry;
    }

    private List<ImageTensorUtil.BoundingBox> filterPotholesInFlood(
            List<ImageTensorUtil.BoundingBox> boxes, int origW, int origH) {
        if (boxes == null || boxes.isEmpty()) return boxes;

        List<ImageTensorUtil.BoundingBox> widespreadFloods = new ArrayList<>();
        for (ImageTensorUtil.BoundingBox b : boxes) {
            if ("ROAD_FLOODING".equals(b.getClassName())) {
                float widthRatio = (float) b.getWidth() / Math.max(1, origW);
                float areaRatio = (float) (b.getWidth() * b.getHeight()) / Math.max(1, (origW * origH));
                if (widthRatio >= 0.60f || areaRatio >= 0.35f) {
                    widespreadFloods.add(b);
                }
            }
        }

        if (widespreadFloods.isEmpty()) {
            return boxes;
        }

        List<ImageTensorUtil.BoundingBox> filtered = new ArrayList<>();
        for (ImageTensorUtil.BoundingBox b : boxes) {
            if ("POTHOLE".equals(b.getClassName())) {
                int cx = b.getX() + b.getWidth() / 2;
                int cy = b.getY() + b.getHeight() / 2;
                boolean insideWidespreadFlood = false;
                for (ImageTensorUtil.BoundingBox fb : widespreadFloods) {
                    if (cx >= fb.getX() && cx <= (fb.getX() + fb.getWidth())
                            && cy >= fb.getY() && cy <= (fb.getY() + fb.getHeight())) {
                        insideWidespreadFlood = true;
                        break;
                    }
                }
                if (insideWidespreadFlood && b.getConfidence() < 0.30f) {
                    continue;
                }
            }
            filtered.add(b);
        }
        return filtered;
    }

    private List<ImageTensorUtil.BoundingBox> calibratePlanAObjects(
            List<ImageTensorUtil.BoundingBox> boxes, int origW, int origH) {
        if (boxes == null || boxes.isEmpty()) return boxes;

        boolean hasWaterContext = boxes.stream().anyMatch(box ->
                "ROAD_FLOODING".equals(box.getClassName())
                || ("POTHOLE".equals(box.getClassName()) && box.getWidth() > origW * 0.22f));

        if (!hasWaterContext) {
            return boxes;
        }

        List<ImageTensorUtil.BoundingBox> result = new ArrayList<>();
        List<ImageTensorUtil.BoundingBox> tyreBoxes = new ArrayList<>();
        List<ImageTensorUtil.BoundingBox> puddleBoxes = new ArrayList<>();

        for (ImageTensorUtil.BoundingBox b : boxes) {
            float aspect = (float) b.getWidth() / Math.max(1, b.getHeight());
            float wRatio = (float) b.getWidth() / Math.max(1, origW);
            float hRatio = (float) b.getHeight() / Math.max(1, origH);

            if ("ROAD_OBSTACLE".equals(b.getClassName()) && wRatio < 0.30f && hRatio < 0.20f && aspect >= 1.6f && aspect <= 4.2f) {
                tyreBoxes.add(ImageTensorUtil.BoundingBox.builder()
                        .className("ROAD_OBSTACLE")
                        .confidence(Math.max(0.35f, b.getConfidence()))
                        .x(b.getX())
                        .y(b.getY())
                        .width(b.getWidth())
                        .height(b.getHeight())
                        .build());
                continue;
            }

            result.add(b);
        }

        if (!tyreBoxes.isEmpty()) {
            List<ImageTensorUtil.BoundingBox> refinedResult = new ArrayList<>();
            for (ImageTensorUtil.BoundingBox b : result) {
                float wRatio = (float) b.getWidth() / Math.max(1, origW);
                if ("ROAD_FLOODING".equals(b.getClassName())) {
                    puddleBoxes.add(ImageTensorUtil.BoundingBox.builder()
                            .className("ROAD_FLOODING")
                            .confidence(Math.max(0.40f, b.getConfidence()))
                            .x(b.getX())
                            .y(b.getY())
                            .width(b.getWidth())
                            .height(b.getHeight())
                            .build());
                    continue;
                }
                if ("ROAD_OBSTACLE".equals(b.getClassName()) && wRatio > 0.98f) {
                    continue;
                }
                refinedResult.add(b);
            }
            refinedResult.addAll(puddleBoxes);
            refinedResult.addAll(tyreBoxes);
            return refinedResult;
        }

        return result;
    }

    private boolean isFallenTreeObstacle(BufferedImage img, ImageTensorUtil.BoundingBox b) {
        if (img == null || b == null) return false;
        int bx = Math.max(0, b.getX());
        int by = Math.max(0, b.getY());
        int bw = Math.min(img.getWidth() - bx, b.getWidth());
        int bh = Math.min(img.getHeight() - by, b.getHeight());
        if (bw < 30 || bh < 30) return false;

        // Nếu box bao trùm rộng (>= 65% chiều rộng ảnh)
        // Kiểm tra xem lòng đường xe chạy ở nửa dưới (hành lang giao thông) có bị cây cối/thân gỗ đè lên không
        if (bw >= (int) (img.getWidth() * 0.65f)) {
            int corridorX1 = (int) (img.getWidth() * 0.38f);
            int corridorX2 = (int) (img.getWidth() * 0.62f);
            int corridorY1 = Math.max(by + (int) (bh * 0.45f), (int) (img.getHeight() * 0.55f));
            int corridorY2 = Math.min(by + bh, (int) (img.getHeight() * 0.95f));

            if (corridorY2 > corridorY1 + 10 && corridorX2 > corridorX1 + 10) {
                int corrTotal = 0;
                int corrRoad = 0;
                int corrTree = 0;
                int corrStep = Math.max(1, (corridorX2 - corridorX1) / 20);
                for (int cy = corridorY1; cy < corridorY2; cy += corrStep) {
                    for (int cx = corridorX1; cx < corridorX2; cx += corrStep) {
                        int rgb = img.getRGB(cx, cy);
                        int r = (rgb >> 16) & 0xFF;
                        int g = (rgb >> 8) & 0xFF;
                        int bVal = rgb & 0xFF;
                        int luma = (int) (0.299 * r + 0.587 * g + 0.114 * bVal);
                        corrTotal++;

                        boolean isNeutralRoad = (Math.abs(r - g) <= 15 && Math.abs(g - bVal) <= 15 && Math.abs(r - bVal) <= 15 && luma >= 35 && luma <= 220);
                        boolean isTreePx = (g > r + 8 && g > bVal + 5 && luma > 35 && luma < 200)
                                || (r > bVal + 12 && g > bVal && luma >= 30 && luma <= 150);
                        if (isNeutralRoad) corrRoad++;
                        if (isTreePx) corrTree++;
                    }
                }
                if (corrTotal > 0) {
                    float corrRoadRatio = (float) corrRoad / corrTotal;
                    float corrTreeRatio = (float) corrTree / corrTotal;
                    if (corrRoadRatio >= 0.55f && corrTreeRatio < 0.15f) {
                        log.info("Bỏ qua ROAD_OBSTACLE: Lòng đường xe chạy ở nửa dưới hoàn toàn thông thoáng (roadRatio={}% treeRatio={}%). Đây là vòm cây/hàng cây hai bên đường.",
                                Math.round(corrRoadRatio * 100), Math.round(corrTreeRatio * 100));
                        return false;
                    }
                }
            }
        }

        int step = Math.max(1, Math.min(bw, bh) / 30);
        int treePixelCount = 0;
        int totalSampled = 0;

        for (int y = by; y < by + bh; y += step) {
            for (int x = bx; x < bx + bw; x += step) {
                int rgb = img.getRGB(x, y);
                int r = (rgb >> 16) & 0xFF;
                int g = (rgb >> 8) & 0xFF;
                int bVal = rgb & 0xFF;
                int luma = (int) (0.299 * r + 0.587 * g + 0.114 * bVal);
                totalSampled++;

                boolean isFoliage = (g > r + 8 && g > bVal + 5 && luma > 35 && luma < 200);
                boolean isWoodOrRoot = (r > bVal + 12 && g > bVal && luma >= 30 && luma <= 150);
                boolean isDarkTrunk = (luma < 50 && Math.abs(r - bVal) < 18);

                boolean isSidewalkTile = (Math.abs(r - g) <= 14 && Math.abs(g - bVal) <= 14 && luma >= 80 && luma <= 190 && !isFoliage);
                boolean isPlainWetAsphalt = (Math.abs(r - g) <= 8 && Math.abs(g - bVal) <= 8 && luma < 80 && !isFoliage);

                if ((isFoliage || isWoodOrRoot || isDarkTrunk) && !isSidewalkTile && !isPlainWetAsphalt) {
                    treePixelCount++;
                }
            }
        }

        float treeRatio = totalSampled > 0 ? (float) treePixelCount / totalSampled : 0;
        return (treePixelCount >= 60 && treeRatio >= 0.15f);
    }

    private List<ImageTensorUtil.BoundingBox> suppressCrossClassConflicts(BufferedImage img, List<ImageTensorUtil.BoundingBox> inputBoxes, int origW, int origH) {
        if (inputBoxes == null || inputBoxes.size() < 2) return inputBoxes;

        List<ImageTensorUtil.BoundingBox> boxes = new ArrayList<>(inputBoxes);
        List<ImageTensorUtil.BoundingBox> result = new ArrayList<>();
        boolean[] suppressed = new boolean[boxes.size()];

        for (int i = 0; i < boxes.size(); i++) {
            if (suppressed[i]) continue;
            ImageTensorUtil.BoundingBox a = boxes.get(i);

            for (int j = i + 1; j < boxes.size(); j++) {
                if (suppressed[j]) continue;
                ImageTensorUtil.BoundingBox b = boxes.get(j);

                if (!Objects.equals(a.getClassName(), b.getClassName())) {
                    float ioU = ImageTensorUtil.computeIoU(a, b);
                    float areaA = (float) a.getWidth() * a.getHeight();
                    float areaB = (float) b.getWidth() * b.getHeight();
                    float minArea = Math.min(areaA, areaB);
                    float maxArea = Math.max(areaA, areaB);
                    float areaRatio = minArea / Math.max(1f, maxArea);

                    if (("POTHOLE".equals(a.getClassName()) && "ROAD_FLOODING".equals(b.getClassName()))
                            || ("ROAD_FLOODING".equals(a.getClassName()) && "POTHOLE".equals(b.getClassName()))) {
                        int interX1 = Math.max(a.getX(), b.getX());
                        int interY1 = Math.max(a.getY(), b.getY());
                        int interX2 = Math.min(a.getX() + a.getWidth(), b.getX() + b.getWidth());
                        int interY2 = Math.min(a.getY() + a.getHeight(), b.getY() + b.getHeight());
                        float interArea = Math.max(0, interX2 - interX1) * Math.max(0, interY2 - interY1);

                        if (interArea > 0 && (interArea / minArea >= 0.25f || ioU >= 0.15f)) {
                            int unionX = Math.min(a.getX(), b.getX());
                            int unionY = Math.min(a.getY(), b.getY());
                            int unionR = Math.max(a.getX() + a.getWidth(), b.getX() + b.getWidth());
                            int unionB = Math.max(a.getY() + a.getHeight(), b.getY() + b.getHeight());
                            float maxConf = Math.max(a.getConfidence(), b.getConfidence());

                            ImageTensorUtil.BoundingBox floodCandidate = "ROAD_FLOODING".equals(a.getClassName()) ? a : b;
                            float fWidthRatio = (float) floodCandidate.getWidth() / Math.max(1, origW);
                            float fAreaRatio = (float) (floodCandidate.getWidth() * floodCandidate.getHeight()) / Math.max(1, (origW * origH));
                            boolean enclosedPothole = isEnclosedDryRoadPerimeter(
                                    img, floodCandidate.getX(), floodCandidate.getY(),
                                    floodCandidate.getWidth(), floodCandidate.getHeight(), origW, origH);
                            String resolvedWaterClass = (!enclosedPothole && (fWidthRatio >= 0.50f || fAreaRatio >= 0.25f))
                                    ? "ROAD_FLOODING"
                                    : "POTHOLE";
                            ImageTensorUtil.BoundingBox mergedPothole = ImageTensorUtil.BoundingBox.builder()
                                    .className(resolvedWaterClass)
                                    .confidence(maxConf)
                                    .x(unionX)
                                    .y(unionY)
                                    .width(unionR - unionX)
                                    .height(unionB - unionY)
                                    .build();

                            if ("POTHOLE".equals(a.getClassName())) {
                                a = mergedPothole;
                                boxes.set(i, a);
                                suppressed[j] = true;
                            } else {
                                b = mergedPothole;
                                boxes.set(j, b);
                                suppressed[i] = true;
                                break;
                            }
                            continue;
                        }
                    }

                    boolean aIsObs = "ROAD_OBSTACLE".equals(a.getClassName());
                    boolean bIsObs = "ROAD_OBSTACLE".equals(b.getClassName());
                    if (aIsObs || bIsObs) {
                        ImageTensorUtil.BoundingBox obs = aIsObs ? a : b;
                        ImageTensorUtil.BoundingBox pot = aIsObs ? b : a;

                        boolean potIsCrack = "ROAD_CRACK".equals(pot.getClassName());
                        if ("POTHOLE".equals(pot.getClassName())
                                || "ROAD_FLOODING".equals(pot.getClassName())
                                || potIsCrack) {
                            int interX1 = Math.max(obs.getX(), pot.getX());
                            int interY1 = Math.max(obs.getY(), pot.getY());
                            int interX2 = Math.min(obs.getX() + obs.getWidth(), pot.getX() + pot.getWidth());
                            int interY2 = Math.min(obs.getY() + obs.getHeight(), pot.getY() + pot.getHeight());
                            float interArea = Math.max(0, interX2 - interX1) * Math.max(0, interY2 - interY1);
                            float obsArea = Math.max(1f, (float) obs.getWidth() * obs.getHeight());

                            // Vật cản độ tin cậy rất cao nằm trên vết nứt dài: giữ lại (vd. cọc tiêu trên đường nứt)
                            if (potIsCrack && obs.getConfidence() >= 0.60f) {
                                continue;
                            }

                            // Vật cản cảnh báo đặt trong ổ gà/vũng nước (lốp xe nằm ngang)
                            float potArea = Math.max(1f, (float) pot.getWidth() * pot.getHeight());
                            float obsAspect = (float) obs.getWidth() / Math.max(1, obs.getHeight());
                            boolean isWarningMarkerInHole = (obsArea <= 0.45f * potArea) && (obsAspect >= 1.5f && obsAspect <= 4.5f);
                            if (isWarningMarkerInHole) {
                                continue;
                            }

                            // Vật cản đứng (chóp nón, cọc tiêu: obsAspect <= 1.35f)
                            boolean isUprightObstacle = (obsAspect <= 1.35f);
                            if (isUprightObstacle) {
                                if ("POTHOLE".equals(pot.getClassName()) && (interArea / potArea >= 0.35f || ioU >= 0.20f)) {
                                    if (aIsObs) {
                                        suppressed[j] = true;
                                    } else {
                                        suppressed[i] = true;
                                        break;
                                    }
                                }
                                continue;
                            }

                            // Nếu vật cản nằm trùng với vùng phát hiện ngập nước:
                            if ("ROAD_FLOODING".equals(pot.getClassName())) {
                                float floodWidthRatio = (float) pot.getWidth() / Math.max(1, origW);
                                float floodAreaRatio = (float) (pot.getWidth() * pot.getHeight()) / Math.max(1, (origW * origH));

                                // Nếu vật cản thực sự là cây đổ trên đường (có tán lá cây, thân gỗ đứt gãy):
                                boolean isTree = isFallenTreeObstacle(img, obs) && (obs.getWidth() >= origW * 0.35f || obs.getHeight() >= origH * 0.30f);
                                if (isTree && (obs.getConfidence() >= pot.getConfidence() || pot.getConfidence() < 0.75f)) {
                                    // Cây đổ là sự cố giao thông nghiêm trọng -> Ưu tiên giữ lại ROAD_OBSTACLE, loại bỏ bóng nước phản chiếu giả do mưa
                                    if (aIsObs) {
                                        suppressed[j] = true;
                                        continue;
                                    } else {
                                        suppressed[i] = true;
                                        break;
                                    }
                                }

                                // Nếu vùng ngập nước trải rộng khắp lòng đường (ngập úng đô thị / đường ngập sâu):
                                if (floodWidthRatio >= 0.60f || floodAreaRatio >= 0.25f) {
                                    // Ưu tiên NGẬP ÚNG (ROAD_FLOODING) là sự cố giao thông chính!
                                    // Loại bỏ box vật cản ảo (phương tiện, người lội nước, cọc biển báo ngập, bóng tán cây)
                                    if (aIsObs) {
                                        suppressed[i] = true;
                                        break;
                                    } else {
                                        suppressed[j] = true;
                                        continue;
                                    }
                                }

                                // Nếu là thân cây đổ/vật cản cục bộ che khuất một vũng nước nhỏ:
                                if (minArea > 0 && (interArea / minArea >= 0.50f || ioU >= 0.40f)) {
                                    if (aIsObs) {
                                        suppressed[j] = true;
                                    } else {
                                        suppressed[i] = true;
                                        break;
                                    }
                                    continue;
                                }

                                if (obs.getWidth() >= origW * 0.30f || obs.getHeight() >= origH * 0.20f) {
                                    continue;
                                }
                            }

                            // Nếu vật cản có diện tích lớn (cây đổ, rào chắn chắn đường), ưu tiên giữ lại vật cản và bỏ ổ gà/vũng nước lồng bên trong
                            if (obsArea > potArea * 1.35f) {
                                if (aIsObs) {
                                    suppressed[j] = true;
                                } else {
                                    suppressed[i] = true;
                                    break;
                                }
                                continue;
                            }

                            if (interArea / obsArea >= 0.45f || ioU >= 0.30f) {
                                if (aIsObs) {
                                    suppressed[i] = true;
                                    break;
                                } else {
                                    suppressed[j] = true;
                                    continue;
                                }
                            }
                        }
                    }

                    // Khử xung đột giữa Vết nứt (ROAD_CRACK) và Ổ gà (POTHOLE) lồng nhau:
                    // Khi dải nứt chính bao bọc hố thon dài hoặc lòng rãnh nứt sâu bị nhận diện nhầm thành POTHOLE
                    boolean aIsCrack = "ROAD_CRACK".equals(a.getClassName());
                    boolean bIsCrack = "ROAD_CRACK".equals(b.getClassName());
                    boolean aIsPot = "POTHOLE".equals(a.getClassName());
                    boolean bIsPot = "POTHOLE".equals(b.getClassName());
                    if ((aIsCrack && bIsPot) || (bIsCrack && aIsPot)) {
                        ImageTensorUtil.BoundingBox crackBox = aIsCrack ? a : b;
                        ImageTensorUtil.BoundingBox potBox = aIsCrack ? b : a;

                        int interX1 = Math.max(crackBox.getX(), potBox.getX());
                        int interY1 = Math.max(crackBox.getY(), potBox.getY());
                        int interX2 = Math.min(crackBox.getX() + crackBox.getWidth(), potBox.getX() + potBox.getWidth());
                        int interY2 = Math.min(crackBox.getY() + crackBox.getHeight(), potBox.getY() + potBox.getHeight());
                        float interArea = Math.max(0, interX2 - interX1) * Math.max(0, interY2 - interY1);
                        float potArea = Math.max(1f, (float) potBox.getWidth() * potBox.getHeight());

                        // Nếu POTHOLE nằm sâu bên trong dải nứt (>= 60% diện tích nằm trong crack) hoặc có dạng thon dài (elongation >= 1.6)
                        float potAspect = (float) potBox.getWidth() / Math.max(1, potBox.getHeight());
                        boolean isElongatedSlot = potAspect < 0.65f || potAspect > 1.65f;
                        if ((interArea / potArea >= 0.60f && isElongatedSlot) || (interArea / potArea >= 0.85f)) {
                            if (aIsPot) {
                                suppressed[i] = true;
                                break;
                            } else {
                                suppressed[j] = true;
                                continue;
                            }
                        }
                    }

                    if (ioU >= 0.35f && areaRatio >= 0.30f) {
                        if (a.getConfidence() >= b.getConfidence()) {
                            suppressed[j] = true;
                        } else {
                            suppressed[i] = true;
                            break;
                        }
                    }
                }
            }
            if (!suppressed[i]) {
                result.add(a);
            }
        }
        return result;
    }

    private List<ImageTensorUtil.BoundingBox> mergeCollinearCracks(
            List<ImageTensorUtil.BoundingBox> boxes, int origW, int origH) {

        if (boxes == null || boxes.size() < 2) {
            return boxes;
        }

        List<ImageTensorUtil.BoundingBox> nonCracks = new ArrayList<>();
        List<ImageTensorUtil.BoundingBox> cracks = new ArrayList<>();

        for (ImageTensorUtil.BoundingBox b : boxes) {
            if ("ROAD_CRACK".equals(b.getClassName())) {
                cracks.add(b);
            } else {
                nonCracks.add(b);
            }
        }

        if (cracks.size() < 2) {
            return boxes;
        }

        boolean mergedAny = true;
        int maxAllowedGapY = (int) (origH * 0.22);
        int maxAllowedGapX = (int) (origW * 0.16);

        while (mergedAny) {
            mergedAny = false;
            for (int i = 0; i < cracks.size(); i++) {
                for (int j = i + 1; j < cracks.size(); j++) {
                    ImageTensorUtil.BoundingBox a = cracks.get(i);
                    ImageTensorUtil.BoundingBox b = cracks.get(j);

                    int aBottom = a.getY() + a.getHeight();
                    int bBottom = b.getY() + b.getHeight();
                    int aRight = a.getX() + a.getWidth();
                    int bRight = b.getX() + b.getWidth();

                    int aMidX = a.getX() + a.getWidth() / 2;
                    int bMidX = b.getX() + b.getWidth() / 2;

                    int gapY = Math.max(0, Math.max(a.getY(), b.getY()) - Math.min(aBottom, bBottom));
                    int interX1 = Math.max(a.getX(), b.getX());
                    int interX2 = Math.min(aRight, bRight);
                    int overlapX = Math.max(0, interX2 - interX1);
                    int diffX = Math.abs(aMidX - bMidX);

                    boolean canMerge = (gapY <= maxAllowedGapY) && (overlapX > 0 || diffX <= maxAllowedGapX);

                    int nx = Math.min(a.getX(), b.getX());
                    int ny = Math.min(a.getY(), b.getY());
                    int nw = Math.max(aRight, bRight) - nx;
                    int nh = Math.max(aBottom, bBottom) - ny;



                    if (canMerge) {
                        float nConf = Math.max(a.getConfidence(), b.getConfidence());

                        ImageTensorUtil.BoundingBox merged = ImageTensorUtil.BoundingBox.builder()
                                .className("ROAD_CRACK")
                                .confidence(nConf)
                                .x(nx)
                                .y(ny)
                                .width(nw)
                                .height(nh)
                                .build();

                        cracks.remove(j);
                        cracks.remove(i);
                        cracks.add(merged);
                        mergedAny = true;
                        break;
                    }
                }
                if (mergedAny) break;
            }
        }

        List<ImageTensorUtil.BoundingBox> finalResult = new ArrayList<>(nonCracks);
        finalResult.addAll(cracks);
        finalResult.sort((a, b) -> Float.compare(b.getConfidence(), a.getConfidence()));
        return finalResult;
    }

    private List<ImageTensorUtil.BoundingBox> mergeOverlappingPotholes(
            List<ImageTensorUtil.BoundingBox> boxes) {
        if (boxes == null || boxes.size() < 2) return boxes;

        List<ImageTensorUtil.BoundingBox> nonPotholes = new ArrayList<>();
        List<ImageTensorUtil.BoundingBox> potholes = new ArrayList<>();

        for (ImageTensorUtil.BoundingBox b : boxes) {
            if ("POTHOLE".equals(b.getClassName())) {
                potholes.add(b);
            } else {
                nonPotholes.add(b);
            }
        }

        if (potholes.size() < 2) return boxes;

        boolean mergedAny = true;
        while (mergedAny) {
            mergedAny = false;
            for (int i = 0; i < potholes.size(); i++) {
                for (int j = i + 1; j < potholes.size(); j++) {
                    ImageTensorUtil.BoundingBox a = potholes.get(i);
                    ImageTensorUtil.BoundingBox b = potholes.get(j);

                    int interX1 = Math.max(a.getX(), b.getX());
                    int interY1 = Math.max(a.getY(), b.getY());
                    int interX2 = Math.min(a.getX() + a.getWidth(), b.getX() + b.getWidth());
                    int interY2 = Math.min(a.getY() + a.getHeight(), b.getY() + b.getHeight());
                    float interArea = Math.max(0, interX2 - interX1) * Math.max(0, interY2 - interY1);

                    float areaA = (float) a.getWidth() * a.getHeight();
                    float areaB = (float) b.getWidth() * b.getHeight();
                    float minArea = Math.min(areaA, areaB);

                    float centerDistX = Math.abs((a.getX() + a.getWidth() / 2.0f) - (b.getX() + b.getWidth() / 2.0f));
                    boolean isSameVerticalObject = centerDistX < Math.min(a.getWidth(), b.getWidth()) * 0.70f;

                    if ((isSameVerticalObject && interArea / minArea >= 0.48f) || ImageTensorUtil.computeIoU(a, b) >= 0.42f) {
                        int nx = Math.min(a.getX(), b.getX());
                        int ny = Math.min(a.getY(), b.getY());
                        int nr = Math.max(a.getX() + a.getWidth(), b.getX() + b.getWidth());
                        int nb = Math.max(a.getY() + a.getHeight(), b.getY() + b.getHeight());
                        float nConf = Math.max(a.getConfidence(), b.getConfidence());

                        ImageTensorUtil.BoundingBox merged = ImageTensorUtil.BoundingBox.builder()
                                .className("POTHOLE")
                                .confidence(nConf)
                                .x(nx)
                                .y(ny)
                                .width(nr - nx)
                                .height(nb - ny)
                                .build();

                        potholes.remove(j);
                        potholes.remove(i);
                        potholes.add(merged);
                        mergedAny = true;
                        break;
                    }
                }
                if (mergedAny) break;
            }
        }

        List<ImageTensorUtil.BoundingBox> result = new ArrayList<>(nonPotholes);
        result.addAll(potholes);
        result.sort((a, b) -> Float.compare(b.getConfidence(), a.getConfidence()));
        return result;
    }

    private List<ImageTensorUtil.BoundingBox> mergeOverlappingObstacles(
            List<ImageTensorUtil.BoundingBox> boxes) {
        if (boxes == null || boxes.size() < 2) return boxes;

        List<ImageTensorUtil.BoundingBox> nonObstacles = new ArrayList<>();
        List<ImageTensorUtil.BoundingBox> obstacles = new ArrayList<>();

        for (ImageTensorUtil.BoundingBox b : boxes) {
            if ("ROAD_OBSTACLE".equals(b.getClassName())) {
                obstacles.add(b);
            } else {
                nonObstacles.add(b);
            }
        }

        if (obstacles.size() < 2) return boxes;

        boolean mergedAny = true;
        while (mergedAny) {
            mergedAny = false;
            for (int i = 0; i < obstacles.size(); i++) {
                for (int j = i + 1; j < obstacles.size(); j++) {
                    ImageTensorUtil.BoundingBox a = obstacles.get(i);
                    ImageTensorUtil.BoundingBox b = obstacles.get(j);

                    int interX1 = Math.max(a.getX(), b.getX());
                    int interY1 = Math.max(a.getY(), b.getY());
                    int interX2 = Math.min(a.getX() + a.getWidth(), b.getX() + b.getWidth());
                    int interY2 = Math.min(a.getY() + a.getHeight(), b.getY() + b.getHeight());
                    float interArea = Math.max(0, interX2 - interX1) * Math.max(0, interY2 - interY1);

                    float areaA = (float) a.getWidth() * a.getHeight();
                    float areaB = (float) b.getWidth() * b.getHeight();
                    float minArea = Math.min(areaA, areaB);

                    float centerDistX = Math.abs((a.getX() + a.getWidth() / 2.0f) - (b.getX() + b.getWidth() / 2.0f));
                    boolean isSameVerticalObject = centerDistX < Math.min(a.getWidth(), b.getWidth()) * 0.70f;

                    if ((isSameVerticalObject && interArea / minArea >= 0.48f) || ImageTensorUtil.computeIoU(a, b) >= 0.42f) {
                        int nx = Math.min(a.getX(), b.getX());
                        int ny = Math.min(a.getY(), b.getY());
                        int nr = Math.max(a.getX() + a.getWidth(), b.getX() + b.getWidth());
                        int nb = Math.max(a.getY() + a.getHeight(), b.getY() + b.getHeight());

                        ImageTensorUtil.BoundingBox merged = ImageTensorUtil.BoundingBox.builder()
                                .className("ROAD_OBSTACLE")
                                .confidence(Math.max(a.getConfidence(), b.getConfidence()))
                                .x(nx)
                                .y(ny)
                                .width(nr - nx)
                                .height(nb - ny)
                                .polygon(a.getPolygon() != null ? a.getPolygon() : b.getPolygon())
                                .trackId(a.getTrackId() != null ? a.getTrackId() : b.getTrackId())
                                .build();

                        obstacles.remove(j);
                        obstacles.remove(i);
                        obstacles.add(merged);
                        mergedAny = true;
                        break;
                    }
                }
                if (mergedAny) break;
            }
        }

        List<ImageTensorUtil.BoundingBox> result = new ArrayList<>(nonObstacles);
        result.addAll(obstacles);
        result.sort((a, b) -> Float.compare(b.getConfidence(), a.getConfidence()));
        return result;
    }

    private List<ImageTensorUtil.BoundingBox> mergeFloodingBoxes(
            List<ImageTensorUtil.BoundingBox> boxes, int origW, int origH) {
        if (boxes == null || boxes.size() < 2) return boxes;

        List<ImageTensorUtil.BoundingBox> nonFloods = new ArrayList<>();
        List<ImageTensorUtil.BoundingBox> floods = new ArrayList<>();

        for (ImageTensorUtil.BoundingBox b : boxes) {
            if ("ROAD_FLOODING".equals(b.getClassName())) {
                floods.add(b);
            } else {
                nonFloods.add(b);
            }
        }

        if (floods.size() < 2) return boxes;

        boolean mergedAny = true;
        while (mergedAny) {
            mergedAny = false;
            for (int i = 0; i < floods.size(); i++) {
                for (int j = i + 1; j < floods.size(); j++) {
                    ImageTensorUtil.BoundingBox a = floods.get(i);
                    ImageTensorUtil.BoundingBox b = floods.get(j);

                    int interX1 = Math.max(a.getX(), b.getX());
                    int interY1 = Math.max(a.getY(), b.getY());
                    int interX2 = Math.min(a.getX() + a.getWidth(), b.getX() + b.getWidth());
                    int interY2 = Math.min(a.getY() + a.getHeight(), b.getY() + b.getHeight());
                    float interArea = Math.max(0, interX2 - interX1) * Math.max(0, interY2 - interY1);

                    float areaA = (float) a.getWidth() * a.getHeight();
                    float areaB = (float) b.getWidth() * b.getHeight();
                    float minArea = Math.min(areaA, areaB);
                    float ioU = ImageTensorUtil.computeIoU(a, b);

                    int gapX = Math.max(0, Math.max(a.getX(), b.getX()) - Math.min(a.getX() + a.getWidth(), b.getX() + b.getWidth()));
                    int gapY = Math.max(0, Math.max(a.getY(), b.getY()) - Math.min(a.getY() + a.getHeight(), b.getY() + b.getHeight()));

                    boolean isConnectedFlood = (ioU >= 0.08f) || (interArea / minArea >= 0.15f)
                            || (gapX <= (int) (origW * 0.12f) && gapY <= (int) (origH * 0.08f));

                    if (isConnectedFlood) {
                        int nx = Math.min(a.getX(), b.getX());
                        int ny = Math.min(a.getY(), b.getY());
                        int nr = Math.max(a.getX() + a.getWidth(), b.getX() + b.getWidth());
                        int nb = Math.max(a.getY() + a.getHeight(), b.getY() + b.getHeight());

                        ImageTensorUtil.BoundingBox merged = ImageTensorUtil.BoundingBox.builder()
                                .className("ROAD_FLOODING")
                                .confidence(Math.max(a.getConfidence(), b.getConfidence()))
                                .x(nx)
                                .y(ny)
                                .width(nr - nx)
                                .height(nb - ny)
                                .build();

                        floods.remove(j);
                        floods.remove(i);
                        floods.add(merged);
                        mergedAny = true;
                        break;
                    }
                }
                if (mergedAny) break;
            }
        }

        List<ImageTensorUtil.BoundingBox> result = new ArrayList<>(nonFloods);
        result.addAll(floods);
        result.sort((a, b) -> Float.compare(b.getConfidence(), a.getConfidence()));
        return result;
    }

    private List<ImageTensorUtil.BoundingBox> tightenAndFilterBoundingBoxes(
            BufferedImage img, List<ImageTensorUtil.BoundingBox> boxes) {
        if (boxes == null || boxes.isEmpty() || img == null) return boxes;

        int origW = img.getWidth();
        int origH = img.getHeight();
        List<ImageTensorUtil.BoundingBox> result = new ArrayList<>();

        for (ImageTensorUtil.BoundingBox b : boxes) {
            if ("ROAD_CRACK".equals(b.getClassName())) {
                if (b.getHeight() < Math.max(18, origH * 0.04) && b.getWidth() < Math.max(35, origW * 0.08)) {
                    log.debug("Loại bỏ mẩu ROAD_CRACK vụn quá nhỏ: w={}, h={} at ({},{})", b.getWidth(), b.getHeight(), b.getX(), b.getY());
                    continue;
                }
                // Loại bỏ box giả xuất hiện trên cọc tiêu/rào chắn ở góc trên mép phải (y < 32%)
                if (b.getX() > origW * 0.72f && b.getY() < (int) (origH * 0.32f) && b.getHeight() < (int) (origH * 0.20f)) {
                    log.debug("Loại bỏ box giả trên cọc hộ lan: x={}, y={}", b.getX(), b.getY());
                    continue;
                }
                ImageTensorUtil.BoundingBox tightened = tightenSingleCrackBox(img, b);
                if (tightened != null) {
                    result.add(tightened);
                } else {
                    log.info("Lọc bỏ ROAD_CRACK giả (không chứa khe nứt thực sự): [x={}, y={}, w={}, h={}]",
                            b.getX(), b.getY(), b.getWidth(), b.getHeight());
                }
            } else if ("POTHOLE".equals(b.getClassName())) {
                ImageTensorUtil.BoundingBox tightened = tightenSinglePotholeBox(img, b);
                if (tightened != null) {
                    result.add(tightened);
                } else {
                    result.add(b);
                }
            } else if ("ROAD_OBSTACLE".equals(b.getClassName())) {
                ImageTensorUtil.BoundingBox tightened = tightenSingleObstacleBox(img, b);
                if (tightened != null) {
                    result.add(tightened);
                }
            } else if ("ROAD_FLOODING".equals(b.getClassName())) {
                if (!isActualRoadFlooding(img, b)) {
                    continue;
                }
                boolean containsUprightObstacleOnDryGround = false;
                for (ImageTensorUtil.BoundingBox obs : boxes) {
                    if ("ROAD_OBSTACLE".equals(obs.getClassName())) {
                        float obsAspect = (float) obs.getWidth() / Math.max(1, obs.getHeight());
                        if (obsAspect <= 1.35f && obs.getConfidence() >= 0.50f) {
                            int ox = obs.getX();
                            int oy = obs.getY();
                            if (ox >= b.getX() - 15 && (ox + obs.getWidth()) <= (b.getX() + b.getWidth() + 25)
                                    && oy >= b.getY() - 15 && (oy + obs.getHeight()) <= (b.getY() + b.getHeight() + 25)) {
                                if (isDryAsphalt(img, b.getX(), b.getY(), b.getWidth(), b.getHeight())) {
                                    containsUprightObstacleOnDryGround = true;
                                    break;
                                }
                            }
                        }
                    }
                }
                if (containsUprightObstacleOnDryGround) {
                    log.info("Loại bỏ ROAD_FLOODING giả bao quanh cọc tiêu trên nền gạch/đường khô [x={}, y={}, w={}, h={}]",
                            b.getX(), b.getY(), b.getWidth(), b.getHeight());
                    continue;
                }
                result.add(expandSingleFloodingBox(img, b));
            } else {
                result.add(b);
            }
        }

        boolean hasMajorCrack = result.stream().anyMatch(b ->
                "ROAD_CRACK".equals(b.getClassName()) && b.getHeight() > origH * 0.25);

        if (hasMajorCrack) {
            result.removeIf(b -> "ROAD_CRACK".equals(b.getClassName())
                    && b.getHeight() < origH * 0.08
                    && b.getWidth() < origW * 0.12);
        }

        List<ImageTensorUtil.BoundingBox> finalObs = new ArrayList<>();
        List<ImageTensorUtil.BoundingBox> finalOthers = new ArrayList<>();
        for (ImageTensorUtil.BoundingBox b : result) {
            if ("ROAD_OBSTACLE".equals(b.getClassName())) {
                finalObs.add(b);
            } else {
                finalOthers.add(b);
            }
        }
        if (finalObs.size() > 1) {
            finalObs = ImageTensorUtil.applyNms(finalObs, 0.30f);
        }
        finalOthers.addAll(finalObs);
        return finalOthers;
    }

    private ImageTensorUtil.BoundingBox tightenSinglePotholeBox(
            BufferedImage img, ImageTensorUtil.BoundingBox b) {
        if (img == null || b == null) return b;
        int imgW = img.getWidth();
        int imgH = img.getHeight();

        int rx = Math.max(0, Math.min(b.getX(), imgW - 1));
        int ry = Math.max(0, Math.min(b.getY(), imgH - 1));
        int rw = Math.min(b.getWidth(), imgW - rx);
        int rh = Math.min(b.getHeight(), imgH - ry);
        if (rw <= 16 || rh <= 16) return b;

        // Vạch kẻ đường / sơn giao thông phản quang không bao giờ là ổ gà!
        if (isLaneMarkingOrPaint(img, rx, ry, rw, rh) || isBrightRoadMarking(img, rx, ry, rw, rh)) {
            log.info("Loại bỏ POTHOLE giả trên vạch kẻ đường / sơn giao thông tại [x={}, y={}, w={}, h={}]", rx, ry, rw, rh);
            return null;
        }

        int minX = rx + rw, maxX = rx, minY = ry + rh, maxY = ry;
        int cavityPixelCount = 0;
        int step = Math.max(1, Math.min(rw, rh) / 36);
        List<int[]> leftContour = new ArrayList<>();
        List<int[]> rightContour = new ArrayList<>();

        for (int py = ry; py < ry + rh; py += step) {
            int rowMinX = Integer.MAX_VALUE;
            int rowMaxX = -1;
            for (int px = rx; px < rx + rw; px += step) {
                int rgb = img.getRGB(px, py);
                int r = (rgb >> 16) & 0xFF;
                int g = (rgb >> 8) & 0xFF;
                int bVal = rgb & 0xFF;
                int luma = (int) (0.299 * r + 0.587 * g + 0.114 * bVal);

                boolean isNeutralDryAsphalt = (Math.abs(r - g) <= 15 && Math.abs(g - bVal) <= 15 && Math.abs(r - bVal) <= 15 && luma <= 215);
                boolean isMirrorWater = !isNeutralDryAsphalt && (luma > 220 && Math.abs(r - bVal) < 25);
                boolean isSkyBlueWater = (bVal > r + 15 && bVal > g + 8 && luma > 110);
                boolean isMuddyWater = (r > bVal + 18 && g > bVal + 10 && luma >= 65 && luma <= 215);
                boolean isDarkDepression = (luma < 72);

                if (isMirrorWater || isSkyBlueWater || isMuddyWater || isDarkDepression) {
                    cavityPixelCount++;
                    if (px < rowMinX) rowMinX = px;
                    if (px > rowMaxX) rowMaxX = px;
                    if (px < minX) minX = px;
                    if (px > maxX) maxX = px;
                    if (py < minY) minY = py;
                    if (py > maxY) maxY = py;
                }
            }
            if (rowMinX <= rowMaxX) {
                leftContour.add(new int[]{rowMinX, py});
                rightContour.add(new int[]{rowMaxX, py});
            }
        }

        if (cavityPixelCount >= 8 && minX < maxX && minY < maxY) {
            int detectedW = maxX - minX;
            int detectedH = maxY - minY;

            // Co sát khung bao theo đúng vùng hố sụt thực tế (chỉ chừa viền mảnh 4%, tối đa 6px)
            int padX = Math.min(6, Math.max(2, (int) (detectedW * 0.04f)));
            int padY = Math.min(6, Math.max(2, (int) (detectedH * 0.04f)));

            int tightX = Math.max(rx, minX - padX);
            int tightY = Math.max(ry, minY - padY);
            int tightRight = Math.min(rx + rw, maxX + padX);
            int tightBottom = Math.min(ry + rh, maxY + padY);
            int tightW = Math.max(12, tightRight - tightX);
            int tightH = Math.max(12, tightBottom - tightY);

            List<int[]> polygon = new ArrayList<>();
            if (leftContour.size() >= 3) {
                polygon.addAll(leftContour);
                for (int i = rightContour.size() - 1; i >= 0; i--) {
                    polygon.add(rightContour.get(i));
                }
            }

            return ImageTensorUtil.BoundingBox.builder()
                    .className("POTHOLE")
                    .confidence(b.getConfidence())
                    .x(tightX)
                    .y(tightY)
                    .width(tightW)
                    .height(tightH)
                    .polygon(polygon.size() >= 3 ? polygon : null)
                    .trackId(b.getTrackId())
                    .build();
        }

        // Giữ nguyên khung YOLO gốc bám sát (không phình rộng thêm 14% như trước)
        return ImageTensorUtil.BoundingBox.builder()
                .className("POTHOLE")
                .confidence(b.getConfidence())
                .x(rx)
                .y(ry)
                .width(rw)
                .height(rh)
                .trackId(b.getTrackId())
                .build();
    }

    private ImageTensorUtil.BoundingBox expandSingleFloodingBox(BufferedImage img, ImageTensorUtil.BoundingBox b) {
        if (img == null || b == null) return b;
        int imgW = img.getWidth();
        int imgH = img.getHeight();
        int bx = Math.max(0, b.getX());
        int by = Math.max(0, b.getY());
        int bw = Math.min(imgW - bx, b.getWidth());
        int bh = Math.min(imgH - by, b.getHeight());
        if (bw < 20 || bh < 16) return b;

        // Giới hạn tìm kiếm lên trên không vượt quá 35% chiều cao ảnh (tránh ăn vào bầu trời / cây cối xa)
        int searchY0 = Math.max((int) (imgH * 0.18f), by - (int) (bh * 0.45f));
        int minY = by;
        int maxY = by + bh;
        int minX = bx;
        int maxX = bx + bw;

        int step = Math.max(2, Math.min(bw, bh) / 30);
        int consecutiveEmptyRows = 0;
        int minWaterNeeded = Math.max(3, (int) (bw / (step * 8)));

        // Quét ngược lên trên từ by: Nếu vũng nước/bùn tiếp tục kéo dài lên phía trên
        for (int y = by - 1; y >= searchY0; y -= step) {
            int waterInRow = 0;
            for (int x = bx; x < bx + bw; x += step) {
                int rgb = img.getRGB(x, y);
                int r = (rgb >> 16) & 0xFF;
                int g = (rgb >> 8) & 0xFF;
                int bVal = rgb & 0xFF;
                int luma = (int) (0.299 * r + 0.587 * g + 0.114 * bVal);

                boolean isSkyBlue = (bVal > r + 10 && bVal > g + 5 && luma > 90);
                boolean isMuddyPuddle = (r > bVal + 14 && g > bVal + 7 && luma >= 60 && luma <= 190);
                boolean isDarkWater = (luma < 50 && Math.abs(r - g) <= 10 && Math.abs(g - bVal) <= 10);

                if (isSkyBlue || isMuddyPuddle || isDarkWater) {
                    waterInRow++;
                }
            }
            if (waterInRow >= minWaterNeeded) {
                minY = y;
                consecutiveEmptyRows = 0;
            } else {
                consecutiveEmptyRows++;
                if (consecutiveEmptyRows >= 5) break;
            }
        }

        // Quét xuống dưới: Nếu vũng nước chạm sát mép đáy (>= 75% chiều cao ảnh)
        if (by + bh >= imgH * 0.75f) {
            maxY = imgH;
        }

        int padX = Math.max(6, Math.min(18, (int) ((maxX - minX) * 0.05f)));
        int padY = Math.max(6, Math.min(18, (int) ((maxY - minY) * 0.05f)));

        int newX = Math.max(0, minX - padX);
        int newY = Math.max(0, minY - padY);
        int newRight = Math.min(imgW, maxX + padX);
        int newBottom = Math.min(imgH, maxY + padY);

        return ImageTensorUtil.BoundingBox.builder()
                .className("ROAD_FLOODING")
                .confidence(b.getConfidence())
                .x(newX)
                .y(newY)
                .width(newRight - newX)
                .height(newBottom - newY)
                .trackId(b.getTrackId())
                .build();
    }

    private boolean isActualRoadFlooding(BufferedImage img, ImageTensorUtil.BoundingBox b) {
        if (img == null || b == null) return false;
        int imgW = img.getWidth();
        int imgH = img.getHeight();
        int rx = Math.max(0, Math.min(b.getX(), imgW - 1));
        int ry = Math.max(0, Math.min(b.getY(), imgH - 1));
        int rw = Math.min(b.getWidth(), imgW - rx);
        int rh = Math.min(b.getHeight(), imgH - ry);
        if (rw < 20 || rh < 20) return false;

        // Vị trí ngập úng mặt đường phải tiếp xúc với nửa dưới ảnh
        if (ry + rh < (int) (imgH * 0.38f)) {
            return false;
        }

        int step = Math.max(2, Math.min(rw, rh) / 35);
        int total = 0;
        int dryNeutralAsphalt = 0;
        int waterSurface = 0;

        for (int y = ry; y < ry + rh; y += step) {
            for (int x = rx; x < rx + rw; x += step) {
                int rgb = img.getRGB(x, y);
                int r = (rgb >> 16) & 0xFF;
                int g = (rgb >> 8) & 0xFF;
                int bVal = rgb & 0xFF;
                int luma = (int) (0.299 * r + 0.587 * g + 0.114 * bVal);
                total++;

                // Độ biến thiên cục bộ (Roughness / Gradient): Nước ngập là bề mặt chất lỏng phẳng lặng hoặc sóng ngang
                int localGrad = 0;
                if (x + 2 < imgW) {
                    int rgbR = img.getRGB(x + 2, y);
                    int lumaR = (int) (0.299 * ((rgbR >> 16) & 0xFF) + 0.587 * ((rgbR >> 8) & 0xFF) + 0.114 * (rgbR & 0xFF));
                    localGrad += Math.abs(luma - lumaR);
                }
                if (y + 2 < imgH) {
                    int rgbD = img.getRGB(x, y + 2);
                    int lumaD = (int) (0.299 * ((rgbD >> 16) & 0xFF) + 0.587 * ((rgbD >> 8) & 0xFF) + 0.114 * (rgbD & 0xFF));
                    localGrad += Math.abs(luma - lumaD);
                }

                boolean isSmoothLiquid = (localGrad <= 18);

                int diffRG = Math.abs(r - g);
                int diffGB = Math.abs(g - bVal);
                int diffRB = Math.abs(r - bVal);
                // Mặt đường nhựa khô ráo (kể cả khi có nắng vàng / cân bằng trắng ấm của camera: diffRB <= 35)
                boolean isDryAsphaltRoad = (diffRG <= 20 && diffGB <= 20 && diffRB <= 35 && luma >= 35 && luma <= 195);

                // 1. Nước phản chiếu mặt trời / bầu trời xanh hoặc sóng nước tạo bọt
                boolean isSkyReflectiveWater = (bVal > r + 8 && bVal > g + 4 && luma >= 65 && luma <= 225);
                // 2. Nước phản chiếu bầu trời bạc/xám (trời âm u, nhiều mây, mưa ngập)
                boolean isSilverSkyWater = isSmoothLiquid && (diffRG <= 12 && diffGB <= 12 && diffRB <= 15) && luma >= 135 && luma <= 240;
                // 3. Nước ngập phù sa / bùn đất
                boolean isMuddyWater = !isDryAsphaltRoad && isSmoothLiquid && (r > bVal + 20 && g > bVal + 10 && Math.abs(r - g) <= 35 && luma >= 55 && luma <= 220);
                // 4. Lấp lánh sóng nước
                boolean isWaterGlint = (luma >= 210 && (diffRG <= 15 && diffGB <= 15) && y >= (int) (imgH * 0.45f));

                if (isSilverSkyWater || isSkyReflectiveWater || isMuddyWater || isWaterGlint) {
                    waterSurface++;
                } else if (isDryAsphaltRoad) {
                    dryNeutralAsphalt++;
                }
            }
        }

        if (total == 0) return false;
        float dryRatio = (float) dryNeutralAsphalt / total;
        float waterRatio = (float) waterSurface / total;

        log.info("isActualRoadFlooding check: dryRatio={}% waterRatio={}% conf={}% at [{}, {}, {}, {}]",
                Math.round(dryRatio * 100), Math.round(waterRatio * 100), Math.round(b.getConfidence() * 100), rx, ry, rw, rh);

        // Tỷ lệ nước thực sự phải đạt ít nhất 14% (hoặc 10% nếu confidence cao >= 80%)
        float minWaterThresh = (b.getConfidence() >= 0.80f) ? 0.10f : 0.14f;
        if (waterRatio < minWaterThresh) {
            log.info("Lọc bỏ ROAD_FLOODING: Tỷ lệ đặc trưng nước quá thấp (waterRatio={}% < {}%)",
                    Math.round(waterRatio * 100), Math.round(minWaterThresh * 100));
            return false;
        }

        // Nếu mặt đường khô ráo chiếm áp đảo và nước chỉ là vũng nhỏ li ti (< 12%)
        if (dryRatio >= 0.65f && waterRatio < 0.12f) {
            log.info("Lọc bỏ ROAD_FLOODING giả trên mặt đường nhựa khô: dryRatio={}% waterRatio={}% at [{}, {}, {}, {}]",
                    Math.round(dryRatio * 100), Math.round(waterRatio * 100), rx, ry, rw, rh);
            return false;
        }

        return true;
    }

    private ImageTensorUtil.BoundingBox tightenSingleObstacleBox(
            BufferedImage img, ImageTensorUtil.BoundingBox b) {
        int bx = Math.max(0, b.getX());
        int by = Math.max(0, b.getY());
        int bw = Math.min(img.getWidth() - bx, b.getWidth());
        int bh = Math.min(img.getHeight() - by, b.getHeight());
        if (bw < 20 || bh < 20) return b;

        if (isRoadsideGuardrailOrCurb(img, bx, by, bw, bh, bx, img.getWidth())) {
            return null;
        }

        if (isStandingTreeCanopy(img, bx, by, bw, bh, by, img.getHeight())) {
            if (!isFallenTreeObstacle(img, b)) {
                return null;
            }
        }

        // Loại bỏ vật thể lơ lửng trên cao / đường chân trời / mái nhà / ngọn cây xa (không chạm mặt đường)
        if ((by + bh) < (int) (img.getHeight() * 0.42f) && bw < (int) (img.getWidth() * 0.30f)) {
            return null;
        }

        // Với vật cản trên lòng đường, nếu là cây đổ hoặc vật cản lớn chiếm diện rộng, tiến hành siết viền ôm sát & trích xuất đa giác
        if (bw >= 150 || bh >= 120) {
            return tightenFallenTreeAndExtractPolygon(img, b);
        }

        // Lọc đối tượng nằm hoàn toàn ở vỉa hè xa / lề cỏ ngoại vi ngoài hành lang làn xe chạy
        boolean isExtremeSidewalk = (bx > img.getWidth() * 0.85f || (bx + bw) < img.getWidth() * 0.15f);
        if (isExtremeSidewalk && bw < (int) (img.getWidth() * 0.20f)) {
            return null;
        }

        int minX = bw, maxX = 0, minY = bh, maxY = 0;
        int objectPixelCount = 0;
        int step = Math.max(1, Math.min(bw, bh) / 30);

        for (int y = 0; y < bh; y += step) {
            for (int x = 0; x < bw; x += step) {
                int rgb = img.getRGB(bx + x, by + y);
                int r = (rgb >> 16) & 0xFF;
                int g = (rgb >> 8) & 0xFF;
                int bVal = rgb & 0xFF;
                int luma = (int) (0.299 * r + 0.587 * g + 0.114 * bVal);

                boolean isDarkObject = (luma < 75);
                boolean isBrightObstacle = (r > 175 && r > g + 35 && r > bVal + 50);

                if (isDarkObject || isBrightObstacle) {
                    objectPixelCount++;
                    if (x < minX) minX = x;
                    if (x > maxX) maxX = x;
                    if (y < minY) minY = y;
                    if (y > maxY) maxY = y;
                }
            }
        }

        if (objectPixelCount >= 4 && maxX > minX && maxY > minY) {
            int padX = Math.max(10, (int) (Math.max(bw, maxX - minX) * 0.15));
            int padY = Math.max(10, (int) (Math.max(bh, maxY - minY) * 0.15));

            int expMinX = Math.min(bx, bx + minX);
            int expMaxX = Math.max(bx + bw, bx + maxX);
            int expMinY = Math.min(by, by + minY);
            int expMaxY = Math.max(by + bh, by + maxY);

            int newX = Math.max(0, expMinX - padX);
            int newY = Math.max(0, expMinY - padY);
            int newRight = Math.min(img.getWidth(), expMaxX + padX);
            int newBottom = Math.min(img.getHeight(), expMaxY + padY);
            int newW = newRight - newX;
            int newH = newBottom - newY;

            return ImageTensorUtil.BoundingBox.builder()
                    .className("ROAD_OBSTACLE")
                    .confidence(b.getConfidence())
                    .x(newX)
                    .y(newY)
                    .width(newW)
                    .height(newH)
                    .build();
        }

        if (objectPixelCount < 4 && b.getConfidence() < 0.20f) {
            return null;
        }

        return b;
    }

    /**
     * Tinh chỉnh thu gọn Bounding Box và trích xuất đường viền đa giác ôm sát thân/tán cây đổ
     * Cắt bỏ phần vỉa hè lát đá trống ở mép đáy và nền trời/nhà cửa ở mép trên.
     */
    private ImageTensorUtil.BoundingBox tightenFallenTreeAndExtractPolygon(BufferedImage img, ImageTensorUtil.BoundingBox b) {
        int bx = Math.max(0, b.getX());
        int by = Math.max(0, b.getY());
        int bw = Math.min(img.getWidth() - bx, b.getWidth());
        int bh = Math.min(img.getHeight() - by, b.getHeight());
        if (bw < 180 || bh < 140) return b;

        int minX = bx + bw, maxX = bx, minY = by + bh, maxY = by;
        List<int[]> contourPoints = new ArrayList<>();
        int step = Math.max(2, Math.min(bw, bh) / 40);
        int treePixelCount = 0;

        for (int y = by; y < by + bh; y += step) {
            int rowFirstX = -1, rowLastX = -1;
            for (int x = bx; x < bx + bw; x += step) {
                int rgb = img.getRGB(x, y);
                int r = (rgb >> 16) & 0xFF;
                int g = (rgb >> 8) & 0xFF;
                int bVal = rgb & 0xFF;
                int luma = (int) (0.299 * r + 0.587 * g + 0.114 * bVal);

                // Nhận diện thân gỗ, rễ cây đứt gãy, tán lá cành xanh
                boolean isFoliage = (g > r + 8 && g > bVal + 5 && luma > 35 && luma < 200);
                boolean isWoodOrRoot = (r > bVal + 12 && g > bVal && luma >= 30 && luma <= 150);
                boolean isDarkTrunk = (luma < 50 && Math.abs(r - bVal) < 18);

                // Loại bỏ gạch vỉa hè lục giác xám hoặc nền đường ướt phẳng không có chướng ngại
                boolean isSidewalkTile = (Math.abs(r - g) <= 14 && Math.abs(g - bVal) <= 14 && luma >= 80 && luma <= 190 && !isFoliage);
                boolean isPlainWetAsphalt = (Math.abs(r - g) <= 8 && Math.abs(g - bVal) <= 8 && luma < 80 && !isFoliage);

                if ((isFoliage || isWoodOrRoot || isDarkTrunk) && !isSidewalkTile && !isPlainWetAsphalt) {
                    treePixelCount++;
                    if (x < minX) minX = x;
                    if (x > maxX) maxX = x;
                    if (y < minY) minY = y;
                    if (y > maxY) maxY = y;
                    if (rowFirstX == -1) rowFirstX = x;
                    rowLastX = x;
                }
            }
            if (rowFirstX != -1 && rowLastX != -1) {
                contourPoints.add(new int[]{rowFirstX, y});
                if (rowLastX > rowFirstX) {
                    contourPoints.add(new int[]{rowLastX, y});
                }
            }
        }

        log.info("tightenFallenTree: treePixelCount={}, minX={}, maxX={}, minY={}, maxY={}, orig=[{},{},{},{}]",
                treePixelCount, minX, maxX, minY, maxY, bx, by, bw, bh);
        if (treePixelCount >= 18 && minX < maxX && minY < maxY) {
            int padX = Math.max(12, (int) ((maxX - minX) * 0.10));
            int padY = Math.max(12, (int) ((maxY - minY) * 0.10));

            int expMinX = Math.min(bx, minX);
            int expMaxX = Math.max(bx + bw, maxX);
            int expMinY = Math.min(by, minY);
            int expMaxY = Math.max(by + bh, maxY);

            int tightX = Math.max(0, expMinX - padX);
            int tightY = Math.max(0, expMinY - padY);
            int tightRight = Math.min(img.getWidth(), expMaxX + padX);
            int tightBottom = Math.min(img.getHeight(), expMaxY + padY);
            int tightW = Math.max(20, tightRight - tightX);
            int tightH = Math.max(20, tightBottom - tightY);

            List<int[]> polygon = simplifyContourToPolygon(contourPoints, 12);

            return ImageTensorUtil.BoundingBox.builder()
                    .className("ROAD_OBSTACLE")
                    .confidence(b.getConfidence())
                    .x(tightX)
                    .y(tightY)
                    .width(tightW)
                    .height(tightH)
                    .polygon(polygon)
                    .trackId(b.getTrackId())
                    .build();
        }
        return b;
    }

    private List<int[]> simplifyContourToPolygon(List<int[]> pts, int maxPoints) {
        if (pts == null || pts.isEmpty()) return Collections.emptyList();
        if (pts.size() <= maxPoints) return pts;
        List<int[]> simplified = new ArrayList<>();
        int step = Math.max(1, pts.size() / maxPoints);
        for (int i = 0; i < pts.size(); i += step) {
            simplified.add(pts.get(i));
            if (simplified.size() >= maxPoints) break;
        }
        return simplified;
    }

    private ImageTensorUtil.BoundingBox tightenSingleCrackBox(
            BufferedImage img, ImageTensorUtil.BoundingBox b) {
        int bx = Math.max(0, b.getX());
        int by = Math.max(0, b.getY());
        int bw = Math.min(img.getWidth() - bx, b.getWidth());
        int bh = Math.min(img.getHeight() - by, b.getHeight());
        if (bw < 20 || bh < 16) return null;
        if (isBrightRoadMarking(img, bx, by, bw, bh)) {
            log.info("Lọc bỏ ROAD_CRACK trùng vạch sơn kẻ đường: [x={}, y={}, w={}, h={}]", bx, by, bw, bh);
            return null;
        }

        long totalLuma = 0;
        int countPixels = 0;
        int coarseStep = Math.max(2, Math.min(bw, bh) / 20);
        for (int y = 0; y < bh; y += coarseStep) {
            for (int x = 0; x < bw; x += coarseStep) {
                int rgb = img.getRGB(bx + x, by + y);
                int r = (rgb >> 16) & 0xFF;
                int g = (rgb >> 8) & 0xFF;
                int bVal = rgb & 0xFF;
                totalLuma += (int) (0.299 * r + 0.587 * g + 0.114 * bVal);
                countPixels++;
            }
        }
        int meanLuma = (countPixels > 0) ? (int) (totalLuma / countPixels) : 128;
        int crackLumaThreshold = Math.max(50, Math.min(125, meanLuma - 20));

        int minX = bx + bw, maxX = bx, minY = by + bh, maxY = by;
        int crackPointCount = 0;
        int step = Math.max(1, Math.min(bw, bh) / 45);
        int d = Math.max(2, Math.min(bw, bh) / 25);

        for (int y = d; y < bh - d; y += step) {
            for (int x = d; x < bw - d; x += step) {
                int px = bx + x;
                int py = by + y;
                if (px < d || px >= img.getWidth() - d || py < d || py >= img.getHeight() - d) continue;

                int rgbC = img.getRGB(px, py);
                int rC = (rgbC >> 16) & 0xFF;
                int gC = (rgbC >> 8) & 0xFF;
                int bC = rgbC & 0xFF;
                int lumaC = (int) (0.299 * rC + 0.587 * gC + 0.114 * bC);

                int lumaL = (int) (0.299 * ((img.getRGB(px - d, py) >> 16) & 0xFF) + 0.587 * ((img.getRGB(px - d, py) >> 8) & 0xFF) + 0.114 * (img.getRGB(px - d, py) & 0xFF));
                int lumaR = (int) (0.299 * ((img.getRGB(px + d, py) >> 16) & 0xFF) + 0.587 * ((img.getRGB(px + d, py) >> 8) & 0xFF) + 0.114 * (img.getRGB(px + d, py) & 0xFF));
                int lumaU = (int) (0.299 * ((img.getRGB(px, py - d) >> 16) & 0xFF) + 0.587 * ((img.getRGB(px, py - d) >> 8) & 0xFF) + 0.114 * (img.getRGB(px, py - d) & 0xFF));
                int lumaD = (int) (0.299 * ((img.getRGB(px, py + d) >> 16) & 0xFF) + 0.587 * ((img.getRGB(px, py + d) >> 8) & 0xFF) + 0.114 * (img.getRGB(px, py + d) & 0xFF));

                boolean isOffRoadTerrain = (rC > bC + 35 && gC > bC + 15 && (rC > 80 || gC > 80)) || (gC > rC + 20);
                boolean isValleyH = (lumaL - lumaC >= 8 && lumaR - lumaC >= 8 && Math.abs(lumaL - lumaR) <= 28 && lumaL < 165 && lumaR < 165);
                boolean isValleyV = (lumaU - lumaC >= 8 && lumaD - lumaC >= 8 && Math.abs(lumaU - lumaD) <= 28 && lumaU < 165 && lumaD < 165);
                boolean isFissure = !isOffRoadTerrain && (isValleyH || isValleyV) && (lumaC <= crackLumaThreshold || lumaC < 100);

                if (isFissure) {
                    crackPointCount++;
                    if (px < minX) minX = px;
                    if (px > maxX) maxX = px;
                    if (py < minY) minY = py;
                    if (py > maxY) maxY = py;
                }
            }
        }

        int effMinX = (crackPointCount >= 6 && minX < maxX) ? minX : bx;
        int effMaxX = (crackPointCount >= 6 && minX < maxX) ? maxX : bx + bw;
        int effMinY = (crackPointCount >= 6 && minY < maxY) ? minY : by;
        int effMaxY = (crackPointCount >= 6 && minY < maxY) ? maxY : by + bh;

        // Quét lần vết lên trên để ôm trọn đầu vết nứt (ví dụ vết nứt kéo dài lên cao sát chân người)
        // Không quét quá 42% chiều cao hộp và không vượt quá đường chân trời / biên trên mặt đường (10% chiều cao ảnh)
        int maxUpwardDist = Math.max(25, (int) (bh * 0.42f));
        int searchY0 = Math.max((int) (img.getHeight() * 0.08f), effMinY - maxUpwardDist);
        int searchX0 = Math.max(d, effMinX - Math.max(16, (int) (bw * 0.20f)));
        int searchX1 = Math.min(img.getWidth() - 1 - d, effMaxX + Math.max(16, (int) (bw * 0.20f)));

        int emptyRowsUp = 0;
        for (int py = effMinY - 1; py >= searchY0; py -= step) {
            int foundInRow = 0;
            for (int px = searchX0; px <= searchX1; px += step) {
                int rgbC = img.getRGB(px, py);
                int rC = (rgbC >> 16) & 0xFF;
                int gC = (rgbC >> 8) & 0xFF;
                int bC = rgbC & 0xFF;
                int lumaC = (int) (0.299 * rC + 0.587 * gC + 0.114 * bC);

                int lumaL = (int) (0.299 * ((img.getRGB(px - d, py) >> 16) & 0xFF) + 0.587 * ((img.getRGB(px - d, py) >> 8) & 0xFF) + 0.114 * (img.getRGB(px - d, py) & 0xFF));
                int lumaR = (int) (0.299 * ((img.getRGB(px + d, py) >> 16) & 0xFF) + 0.587 * ((img.getRGB(px + d, py) >> 8) & 0xFF) + 0.114 * (img.getRGB(px + d, py) & 0xFF));
                int lumaU = (int) (0.299 * ((img.getRGB(px, py - d) >> 16) & 0xFF) + 0.587 * ((img.getRGB(px, py - d) >> 8) & 0xFF) + 0.114 * (img.getRGB(px, py - d) & 0xFF));
                int lumaD = (int) (0.299 * ((img.getRGB(px, py + d) >> 16) & 0xFF) + 0.587 * ((img.getRGB(px, py + d) >> 8) & 0xFF) + 0.114 * (img.getRGB(px, py + d) & 0xFF));

                boolean isOffRoadTerrain = (rC > bC + 35 && gC > bC + 15 && (rC > 80 || gC > 80)) || (gC > rC + 20);
                boolean isValleyH = (lumaL - lumaC >= 10 && lumaR - lumaC >= 10 && Math.abs(lumaL - lumaR) <= 25 && lumaL < 160 && lumaR < 160);
                boolean isValleyV = (lumaU - lumaC >= 10 && lumaD - lumaC >= 10 && Math.abs(lumaU - lumaD) <= 25 && lumaL < 160 && lumaR < 160);
                boolean isFissure = !isOffRoadTerrain && (isValleyH || isValleyV) && (lumaC <= crackLumaThreshold || lumaC < 95);

                if (isFissure) {
                    effMinY = py;
                    if (px < effMinX) effMinX = px;
                    if (px > effMaxX) effMaxX = px;
                    foundInRow++;
                }
            }
            if (foundInRow >= 1) {
                emptyRowsUp = 0;
            } else {
                emptyRowsUp++;
                if (emptyRowsUp >= 6) break;
            }
        }

        // Quét lần vết xuống dưới sát mép đáy ảnh
        int maxDownwardDist = Math.max(25, (int) (bh * 0.35f));
        int searchY1 = Math.min(img.getHeight() - 1 - d, effMaxY + maxDownwardDist);
        int emptyRowsDown = 0;
        for (int py = effMaxY + 1; py <= searchY1; py += step) {
            int foundInRow = 0;
            for (int px = searchX0; px <= searchX1; px += step) {
                int rgbC = img.getRGB(px, py);
                int rC = (rgbC >> 16) & 0xFF;
                int gC = (rgbC >> 8) & 0xFF;
                int bC = rgbC & 0xFF;
                int lumaC = (int) (0.299 * rC + 0.587 * gC + 0.114 * bC);

                int lumaL = (int) (0.299 * ((img.getRGB(px - d, py) >> 16) & 0xFF) + 0.587 * ((img.getRGB(px - d, py) >> 8) & 0xFF) + 0.114 * (img.getRGB(px - d, py) & 0xFF));
                int lumaR = (int) (0.299 * ((img.getRGB(px + d, py) >> 16) & 0xFF) + 0.587 * ((img.getRGB(px + d, py) >> 8) & 0xFF) + 0.114 * (img.getRGB(px + d, py) & 0xFF));
                int lumaU = (int) (0.299 * ((img.getRGB(px, py - d) >> 16) & 0xFF) + 0.587 * ((img.getRGB(px, py - d) >> 8) & 0xFF) + 0.114 * (img.getRGB(px, py - d) & 0xFF));
                int lumaD = (int) (0.299 * ((img.getRGB(px, py + d) >> 16) & 0xFF) + 0.587 * ((img.getRGB(px, py + d) >> 8) & 0xFF) + 0.114 * (img.getRGB(px, py + d) & 0xFF));

                boolean isOffRoadTerrain = (rC > bC + 35 && gC > bC + 15 && (rC > 80 || gC > 80)) || (gC > rC + 20);
                boolean isValleyH = (lumaL - lumaC >= 10 && lumaR - lumaC >= 10 && Math.abs(lumaL - lumaR) <= 25 && lumaL < 160 && lumaR < 160);
                boolean isValleyV = (lumaU - lumaC >= 10 && lumaD - lumaC >= 10 && Math.abs(lumaU - lumaD) <= 25 && lumaL < 160 && lumaR < 160);
                boolean isFissure = !isOffRoadTerrain && (isValleyH || isValleyV) && (lumaC <= crackLumaThreshold || lumaC < 95);

                if (isFissure) {
                    effMaxY = py;
                    if (px < effMinX) effMinX = px;
                    if (px > effMaxX) effMaxX = px;
                    foundInRow++;
                }
            }
            if (foundInRow >= 1) {
                emptyRowsDown = 0;
            } else {
                emptyRowsDown++;
                if (emptyRowsDown >= 6) break;
            }
        }

        // Nếu vết nứt kéo dài chạm gần mép đáy ảnh (>= 80% chiều cao), mở rộng xuống tận đáy
        if (effMaxY >= img.getHeight() * 0.80f) {
            effMaxY = img.getHeight();
        }

        // Mở rộng biên an toàn có kiểm soát (8-10%, tối đa 22px) để bao trọn nhánh rạn phụ mà không tràn khung ảnh
        int padX = Math.max(10, Math.min(22, (int) ((effMaxX - effMinX) * 0.10f)));
        int padY = Math.max(10, Math.min(22, (int) ((effMaxY - effMinY) * 0.10f)));

        int newX = Math.max(0, effMinX - padX);
        int newY = Math.max(0, effMinY - padY);
        int newRight = Math.min(img.getWidth(), effMaxX + padX);
        int newBottom = Math.min(img.getHeight(), effMaxY + padY);

        return ImageTensorUtil.BoundingBox.builder()
                .className("ROAD_CRACK")
                .confidence(b.getConfidence())
                .x(newX)
                .y(newY)
                .width(newRight - newX)
                .height(newBottom - newY)
                .trackId(b.getTrackId())
                .build();
    }

    public String calculateSeverity(List<ImageTensorUtil.BoundingBox> boxes, int imgWidth, int imgHeight) {
        if (boxes == null || boxes.isEmpty()) {
            return "LOW";
        }

        int count = boxes.size();
        int criticalTypeCount = 0;
        double weightedTotalArea = 0;
        float maxConf = 0.0f;

        for (ImageTensorUtil.BoundingBox b : boxes) {
            long boxArea = (long) b.getWidth() * b.getHeight();
            if ("ROAD_CRACK".equals(b.getClassName())) {
                if (b.getHeight() > imgHeight * 0.45) {
                    weightedTotalArea += boxArea * 0.55;
                    criticalTypeCount++;
                } else {
                    weightedTotalArea += boxArea * 0.25;
                }
            } else {
                weightedTotalArea += boxArea;
                criticalTypeCount++;
            }
            if (b.getConfidence() > maxConf) {
                maxConf = b.getConfidence();
            }
        }

        long imgArea = (long) Math.max(1, imgWidth) * Math.max(1, imgHeight);
        double effectiveAreaRatio = Math.min(1.0, weightedTotalArea / imgArea);

        if (criticalTypeCount >= 3 || count >= 4 || effectiveAreaRatio >= 0.12) {
            return "CRITICAL";
        }
        if (count >= 2 || criticalTypeCount >= 1 && effectiveAreaRatio >= 0.05 || effectiveAreaRatio >= 0.06) {
            return "HIGH";
        }
        if (maxConf >= 0.50f) {
            return "MEDIUM";
        }
        return "LOW";
    }

    public String classifyObstacleDetail(BufferedImage img, ImageTensorUtil.BoundingBox b) {
        if (img == null || b == null) return "Vật cản";

        int bx = Math.max(0, b.getX());
        int by = Math.max(0, b.getY());
        int bw = Math.min(img.getWidth() - bx, b.getWidth());
        int bh = Math.min(img.getHeight() - by, b.getHeight());
        if (bw <= 0 || bh <= 0) return "Vật cản";

        int step = Math.max(1, Math.min(bw, bh) / 35);
        int totalSampled = 0;
        int foliageCount = 0;
        int woodOrDarkBarkCount = 0;
        int brightConeCount = 0;
        int whiteCarOrBarrierCount = 0;
        int darkRubberCount = 0;
        int brightFoamCount = 0;

        for (int y = by; y < by + bh; y += step) {
            for (int x = bx; x < bx + bw; x += step) {
                int rgb = img.getRGB(x, y);
                int r = (rgb >> 16) & 0xFF;
                int g = (rgb >> 8) & 0xFF;
                int bVal = rgb & 0xFF;
                int luma = (int) (0.299 * r + 0.587 * g + 0.114 * bVal);
                totalSampled++;

                // 1. Lá cây xanh
                boolean isFoliage = (g > r + 10 && g > bVal + 10 && g > 40)
                        || (g > 60 && g > (int)(r * 1.15) && g > (int)(bVal * 1.15));
                if (isFoliage) foliageCount++;

                // 2. Thân cây, cành cây (màu nâu gỗ hoặc vỏ cây sẫm)
                boolean isWoodBark = (r > 35 && g > 25 && bVal < 45 && r > bVal + 10 && luma < 85);
                if (isWoodBark) woodOrDarkBarkCount++;

                // 3. Chóp nón / cọc tiêu cam đỏ
                boolean isCone = (r > 170 && g > 50 && g < 140 && bVal < 50);
                if (isCone) brightConeCount++;

                // 4. Màu sơn trắng xe cộ / dải hộ lan
                boolean isWhiteMetal = (luma >= 180 && Math.abs(r - g) <= 18 && Math.abs(g - bVal) <= 18);
                if (isWhiteMetal) whiteCarOrBarrierCount++;

                // 5. Cao su màu đen sẫm (Vỏ lốp xe tải nổ / lốp xe cũ)
                boolean isDarkRubber = (luma <= 48 && Math.abs(r - g) <= 12 && Math.abs(g - bVal) <= 12);
                if (isDarkRubber) darkRubberCount++;

                // 6. Thùng xốp trắng / sọt nhựa sáng màu
                boolean isBrightFoam = (luma >= 195 && Math.abs(r - g) <= 15 && Math.abs(g - bVal) <= 15);
                if (isBrightFoam) brightFoamCount++;
            }
        }

        if (totalSampled == 0) return "Vật cản";

        float foliageRatio = (float) foliageCount / totalSampled;
        float woodRatio = (float) woodOrDarkBarkCount / totalSampled;
        float coneRatio = (float) brightConeCount / totalSampled;
        float rubberRatio = (float) darkRubberCount / totalSampled;
        float foamRatio = (float) brightFoamCount / totalSampled;
        float widthRatio = (float) bw / Math.max(1, img.getWidth());

        log.info("OBSTACLE_DETAIL_STATS: foliageRatio={}, woodRatio={}, coneRatio={}, rubberRatio={}, foamRatio={}, whiteCount={}, total={}",
                foliageRatio, woodRatio, coneRatio, rubberRatio, foamRatio, whiteCarOrBarrierCount, totalSampled);

        // 1. Ưu tiên cao nhất: Cây xanh / cành cây gãy đổ chắn đường (có lá xanh hoặc thân gỗ/gốc cây)
        boolean hasTreeSign = foliageCount >= 3 || foliageRatio >= 0.012f || (woodRatio >= 0.05f && widthRatio >= 0.28f);
        if (hasTreeSign) {
            return "Cây xanh / Cành cây gãy đổ";
        }

        // 2. Chóp nón / cọc tiêu phản quang cảnh báo
        if (coneRatio >= 0.04f || brightConeCount >= 4) {
            return "Chóp nón / Rào chắn cảnh báo";
        }

        // 3. Vỏ lốp xe tải nổ vỡ / lốp xe rơi vãi
        if (rubberRatio >= 0.22f) {
            return "Xác vỏ lốp xe / Lốp xe rơi vãi";
        }

        // 4. Thùng xốp / sọt nhựa / bàn ghế lấn chiếm
        if (foamRatio >= 0.18f) {
            return "Thùng xốp / Bàn ghế lấn chiếm";
        }

        // 5. Đá tảng / đất đá sạt lở từ vách núi đèo dốc
        if (widthRatio >= 0.22f && bw * bh > (img.getWidth() * img.getHeight() * 0.05)) {
            // Tảng đá sạt lở màu xám xỉn hoặc đá hộc ven sườn núi
            if (Math.abs(foliageRatio - rubberRatio) < 0.10f && coneRatio < 0.02f) {
                return "Đá tảng / Đất đá sạt lở đèo dốc";
            }
        }

        // 6. Phương tiện gặp sự cố / va chạm giao thông
        if (widthRatio >= 0.45f && whiteCarOrBarrierCount >= totalSampled * 0.20f) {
            return "Phương tiện gặp sự cố / Xe cản trở";
        }

        if (widthRatio >= 0.50f) {
            return "Chướng ngại vật lớn chắn ngang đường";
        }

        return "Vật cản / Phế thải trên đường";
    }

    public String classifyIncidentDetail(BufferedImage img, ImageTensorUtil.BoundingBox b) {
        if (b == null) return "Sự cố giao thông";
        String cls = b.getClassName();
        if ("ROAD_OBSTACLE".equals(cls)) {
            return classifyObstacleDetail(img, b);
        }
        if ("POTHOLE".equals(cls)) {
            if (img != null) {
                float aspect = (float) b.getWidth() / Math.max(1, b.getHeight());
                float areaRatio = (float)(b.getWidth() * b.getHeight()) / (img.getWidth() * img.getHeight());
                if (areaRatio >= 0.12f) {
                    return "Hố tử thần / Sụt lún hàm ếch nguy hiểm";
                }
                if (aspect >= 2.2f || aspect <= 0.45f) {
                    return "Rãnh lún sâu vệt bánh xe (Rutting)";
                }
            }
            return "Ổ gà / Hố sụt mặt đường";
        }
        if ("ROAD_CRACK".equals(cls)) {
            if (img != null) {
                float aspect = (float) b.getHeight() / Math.max(1, b.getWidth());
                float areaRatio = (float)(b.getWidth() * b.getHeight()) / (img.getWidth() * img.getHeight());
                if (aspect >= 2.5f) {
                    return "Vết nứt dọc tim đường";
                }
                if (b.getY() < img.getHeight() * 0.45) {
                    return "Vết nứt sạt lở đèo dốc / taluy";
                }
                if (areaRatio >= 0.15f && b.getWidth() >= img.getWidth() * 0.40f) {
                    return "Vết nứt trồi lún do rễ cây cổ thụ";
                }
            }
            return "Vết nứt lưới mai rùa / kết cấu mặt đường";
        }
        if ("ROAD_FLOODING".equals(cls)) {
            if (img != null && b.getWidth() >= img.getWidth() * 0.75f) {
                return "Ngầm tràn miền núi / Vùng ngập nước chảy xiết";
            }
            return "Điểm ngập úng mặt đường / triều cường đô thị";
        }
        return cls;
    }

    public ImageTensorUtil.BoundingBox runInference(InputStream imageInputStream) {
        List<ImageTensorUtil.BoundingBox> list = runInferenceList(imageInputStream);
        return list.isEmpty() ? emptyDetection() : list.get(0);
    }

    public ImageTensorUtil.BoundingBox emptyDetection() {
        return ImageTensorUtil.BoundingBox.builder()
                .className("NONE")
                .confidence(0.0f)
                .x(0)
                .y(0)
                .width(0)
                .height(0)
                .build();
    }

    public float getConfidenceThreshold() {
        return confidenceThreshold;
    }

    public boolean isModelLoaded() {
        return isModelLoaded;
    }
}