package com.roadvision.service;

import ai.onnxruntime.*;
import com.roadvision.util.ImageTensorUtil;
import org.junit.jupiter.api.Test;
import org.springframework.core.io.DefaultResourceLoader;

import java.io.File;
import java.io.FileInputStream;
import java.io.InputStream;
import java.lang.reflect.Field;
import java.util.*;

import static org.junit.jupiter.api.Assertions.*;

public class NewModelVerificationTest {

    @Test
    public void testModelMetadataAndShapes() throws Exception {
        System.out.println("==================================================================");
        System.out.println("   KIỂM THỬ METADATA & CẤU TRÚC MODEL ONNX YOLO11 MỚI THAY THẾ   ");
        System.out.println("==================================================================");

        File modelFile = new File("src/main/resources/models/yolo11_multiclass_roadcare.onnx");
        if (!modelFile.exists()) {
            modelFile = new File("roadvision-backend/src/main/resources/models/yolo11_multiclass_roadcare.onnx");
        }
        assertTrue(modelFile.exists(), "Tệp mô hình ONNX mới phải tồn tại!");
        System.out.printf("📁 Tệp mô hình: %s (Kích thước: %.2f MB)%n",
                modelFile.getAbsolutePath(), modelFile.length() / (1024.0 * 1024.0));

        OrtEnvironment env = OrtEnvironment.getEnvironment();
        OrtSession.SessionOptions opts = new OrtSession.SessionOptions();
        opts.setOptimizationLevel(OrtSession.SessionOptions.OptLevel.ALL_OPT);

        try (OrtSession session = env.createSession(modelFile.getAbsolutePath(), opts)) {
            assertNotNull(session, "Khởi tạo OrtSession thành công!");
            System.out.println("✅ ONNX Runtime Session khởi tạo THÀNH CÔNG 100%!");

            // Kiểm tra Inputs
            System.out.println("\n--- THÔNG TIN INPUT TENSOR ---");
            for (Map.Entry<String, NodeInfo> entry : session.getInputInfo().entrySet()) {
                String name = entry.getKey();
                TensorInfo info = (TensorInfo) entry.getValue().getInfo();
                System.out.printf("  • Input Name: %s | Type: %s | Shape: %s%n",
                        name, info.type, Arrays.toString(info.getShape()));
            }

            // Kiểm tra Outputs
            System.out.println("\n--- THÔNG TIN OUTPUT TENSOR ---");
            for (Map.Entry<String, NodeInfo> entry : session.getOutputInfo().entrySet()) {
                String name = entry.getKey();
                TensorInfo info = (TensorInfo) entry.getValue().getInfo();
                System.out.printf("  • Output Name: %s | Type: %s | Shape: %s%n",
                        name, info.type, Arrays.toString(info.getShape()));
            }

            // Kiểm tra Metadata
            OnnxModelMetadata metadata = session.getMetadata();
            System.out.println("\n--- METADATA MÔ HÌNH ---");
            System.out.printf("  • Producer Name: %s%n", metadata.getProducerName());
            System.out.printf("  • Description: %s%n", metadata.getDescription());
            System.out.printf("  • Graph Name: %s%n", metadata.getGraphName());
            System.out.printf("  • Version: %d%n", metadata.getVersion());
            for (Map.Entry<String, String> prop : metadata.getCustomMetadata().entrySet()) {
                System.out.printf("  • Custom [%s]: %s%n", prop.getKey(), prop.getValue());
            }
        }
    }

    @Test
    public void testInferenceAcrossAllDamageClasses() throws Exception {
        System.out.println("\n==================================================================");
        System.out.println("   KIỂM THỬ SUY LUẬN THỰC TẾ TRÊN 4 LỚP HƯ HẠI & MẪU ÂM BẢN       ");
        System.out.println("==================================================================");

        DefaultResourceLoader loader = new DefaultResourceLoader();
        AiInferenceService service = new AiInferenceService(loader);

        Field confField = AiInferenceService.class.getDeclaredField("confidenceThreshold");
        confField.setAccessible(true);
        confField.set(service, 0.20f);

        Field iouField = AiInferenceService.class.getDeclaredField("iouThreshold");
        iouField.setAccessible(true);
        iouField.set(service, 0.45f);

        service.init();
        assertTrue(service.isModelLoaded(), "AiInferenceService phải nạp mô hình thành công!");
        System.out.println("✅ AiInferenceService đã nạp mô hình mới thành công!\n");

        // Thu thập ảnh mẫu kiểm thử từ workflow/ai_training và Downloads
        Map<String, String> testCases = new LinkedHashMap<>();
        
        // 1. Chướng ngại vật / Dị vật
        testCases.put("OBSTACLE_CONES", "workflow/ai_training/custom_vietnam_obstacles/images/");
        testCases.put("OBSTACLE_FALLEN_TREE", "workflow/ai_training/custom_vietnam_tree_fallen/images/");
        testCases.put("POTHOLE", "workflow/ai_training/custom_vietnam_potholes/images/");
        testCases.put("CRACK", "workflow/ai_training/custom_vietnam_cracks/images/");
        testCases.put("FLOODING", "workflow/ai_training/custom_vietnam_flood/images/");
        testCases.put("NEGATIVE_SAMPLES", "workflow/ai_training/custom_vietnam_negatives/images/");

        int totalEvaluated = 0;
        int totalDetectedBoxes = 0;

        for (Map.Entry<String, String> entry : testCases.entrySet()) {
            String category = entry.getKey();
            File dir = new File(entry.getValue());
            if (!dir.exists()) {
                dir = new File("roadvision-backend/" + entry.getValue());
            }
            if (!dir.exists()) {
                dir = new File("../" + entry.getValue());
            }

            System.out.printf("📁 [%s] Thư mục kiểm thử: %s%n", category, dir.getPath());
            if (!dir.exists() || !dir.isDirectory()) {
                System.out.println("   ⚠️ Thư mục không tồn tại, bỏ qua.");
                continue;
            }

            File[] files = dir.listFiles((d, name) -> {
                String lower = name.toLowerCase();
                return lower.endsWith(".jpg") || lower.endsWith(".png") || lower.endsWith(".jpeg") || lower.endsWith(".webp");
            });

            if (files == null || files.length == 0) {
                System.out.println("   ⚠️ Không có file ảnh nào!");
                continue;
            }

            // Chọn tối đa 3 ảnh mẫu mỗi phân hệ để kiểm thử
            int sampleCount = Math.min(3, files.length);
            for (int i = 0; i < sampleCount; i++) {
                File sampleFile = files[i];
                totalEvaluated++;
                try (InputStream is = new FileInputStream(sampleFile)) {
                    long t0 = System.currentTimeMillis();
                    List<ImageTensorUtil.BoundingBox> boxes = service.runInferenceList(is, 0.20f);
                    long elapsed = System.currentTimeMillis() - t0;

                    totalDetectedBoxes += boxes.size();
                    System.out.printf("   • [%d/%d] Ảnh: %-40s | Thời gian: %3d ms | Phát hiện: %d boxes%n",
                            i + 1, sampleCount, sampleFile.getName(), elapsed, boxes.size());

                    for (ImageTensorUtil.BoundingBox b : boxes) {
                        System.out.printf("       -> %-15s | Conf: %5.1f%% | Box: [x=%d, y=%d, w=%d, h=%d]%n",
                                b.getClassName(), b.getConfidence() * 100.0f, b.getX(), b.getY(), b.getWidth(), b.getHeight());
                    }
                }
            }
            System.out.println();
        }

        System.out.println("==================================================================");
        System.out.printf("   KẾT QUẢ ĐÁNH GIÁ MÔ HÌNH MỚI: Đã kiểm thử %d ảnh, phát hiện %d boxes%n",
                totalEvaluated, totalDetectedBoxes);
        System.out.println("==================================================================");

        service.destroy();
    }

    @Test
    public void testCloseUpWaterPotholeVsWidespreadFloodPerimeter() {
        AiInferenceService service = new AiInferenceService(new DefaultResourceLoader());

        // 1. Chụp cận cảnh ổ gà đọng nước (chiếm 65% chiều rộng ảnh, viền nhựa khô xung quanh) -> nhận diện là ổ gà cục bộ
        java.awt.image.BufferedImage closeUpImg = new java.awt.image.BufferedImage(400, 400, java.awt.image.BufferedImage.TYPE_INT_RGB);
        java.awt.Graphics2D g1 = closeUpImg.createGraphics();
        g1.setColor(new java.awt.Color(95, 95, 95)); // Mặt đường nhựa khô xung quanh
        g1.fillRect(0, 0, 400, 400);
        g1.setColor(new java.awt.Color(150, 185, 225)); // Lòng hố chứa nước phản chiếu sáng
        g1.fillRect(70, 80, 260, 240);
        g1.dispose();

        ImageTensorUtil.BoundingBox closeUpWaterBox = ImageTensorUtil.BoundingBox.builder()
                .className("ROAD_FLOODING").confidence(0.85f).x(70).y(80).width(260).height(240).build();
        assertTrue(service.isIsolatedWaterPothole(closeUpImg, closeUpWaterBox, 400, 400),
                "Ổ gà đọng nước chụp cận cảnh có viền nhựa khô bao quanh phải được nhận diện là ổ gà cục bộ");

        // 2. Ngập úng tràn ra sát 2 bên mép đường -> giữ nguyên là ngập úng diện rộng
        java.awt.image.BufferedImage floodImg = new java.awt.image.BufferedImage(400, 400, java.awt.image.BufferedImage.TYPE_INT_RGB);
        java.awt.Graphics2D g2 = floodImg.createGraphics();
        g2.setColor(new java.awt.Color(95, 95, 95));
        g2.fillRect(0, 0, 400, 120);
        g2.setColor(new java.awt.Color(150, 185, 225)); // Biển nước tràn toàn bộ chiều ngang lòng đường
        g2.fillRect(0, 120, 400, 280);
        g2.dispose();

        ImageTensorUtil.BoundingBox streetFloodBox = ImageTensorUtil.BoundingBox.builder()
                .className("ROAD_FLOODING").confidence(0.85f).x(0).y(120).width(400).height(260).build();
        assertFalse(service.isIsolatedWaterPothole(floodImg, streetFloodBox, 400, 400),
                "Ngập úng tràn toàn bộ bề ngang mặt đường không được chuyển nhầm thành ổ gà");
    }
}
