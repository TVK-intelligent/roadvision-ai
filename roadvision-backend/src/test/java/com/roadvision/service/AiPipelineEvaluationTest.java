package com.roadvision.service;

import com.roadvision.util.ImageTensorUtil;
import org.junit.jupiter.api.Test;
import org.springframework.core.io.DefaultResourceLoader;

import java.awt.*;
import java.awt.image.BufferedImage;
import javax.imageio.ImageIO;
import java.io.File;
import java.io.FileInputStream;
import java.io.InputStream;
import java.lang.reflect.Field;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Comparator;
import java.util.List;

public class AiPipelineEvaluationTest {

    @Test
    public void testPipelineOnDownloads() throws Exception {
        DefaultResourceLoader loader = new DefaultResourceLoader();
        AiInferenceService service = new AiInferenceService(loader);

        Field confField = AiInferenceService.class.getDeclaredField("confidenceThreshold");
        confField.setAccessible(true);
        confField.set(service, 0.20f);

        Field iouField = AiInferenceService.class.getDeclaredField("iouThreshold");
        iouField.setAccessible(true);
        iouField.set(service, 0.45f);

        service.init();

        List<File> imageList = new ArrayList<>();
        File downloadsDir = new File("C:/Users/trank/Downloads");
        collectImages(downloadsDir, imageList);

        System.out.println("\n========== AI PIPELINE EVALUATION ON " + imageList.size() + " DOWNLOADS IMAGES ==========\n");

        for (int i = 0; i < imageList.size(); i++) {
            File imgFile = imageList.get(i);
            try (InputStream is = new FileInputStream(imgFile)) {
                List<ImageTensorUtil.BoundingBox> boxes = service.runInferenceList(is, 0.20f);
                System.out.printf("[%d/%d] %-55s (%s) -> Detected: %d boxes%n",
                        i + 1, imageList.size(), imgFile.getName(), imgFile.getParentFile().getName(), boxes.size());
                for (ImageTensorUtil.BoundingBox b : boxes) {
                    System.out.printf("      * %-15s | Conf: %5.1f%% | Box: [x=%d, y=%d, w=%d, h=%d]%n",
                            b.getClassName(), b.getConfidence() * 100.0f, b.getX(), b.getY(), b.getWidth(), b.getHeight());
                }
            } catch (Exception e) {
                System.out.printf("[%d/%d] %-55s -> ERROR: %s%n", i + 1, imageList.size(), imgFile.getName(), e.getMessage());
            }
        }

        service.destroy();
    }

    @Test
    public void testStarbucksImage() throws Exception {
        DefaultResourceLoader loader = new DefaultResourceLoader();
        AiInferenceService service = new AiInferenceService(loader);

        Field confField = AiInferenceService.class.getDeclaredField("confidenceThreshold");
        confField.setAccessible(true);
        confField.set(service, 0.20f);

        Field iouField = AiInferenceService.class.getDeclaredField("iouThreshold");
        iouField.setAccessible(true);
        iouField.set(service, 0.45f);

        service.init();

        List<File> imageList = new ArrayList<>();
        collectImages(new File("C:/Users/trank/Downloads"), imageList);
        File imgFile = imageList.stream().filter(f -> f.getName().contains("106A1be3")).findFirst().orElse(null);
        if (imgFile != null && imgFile.exists()) {
            try (InputStream is = new FileInputStream(imgFile)) {
                List<ImageTensorUtil.BoundingBox> boxes = service.runInferenceList(is, 0.20f);
                System.out.printf("Starbucks image (%s) -> Detected: %d boxes%n", imgFile.getName(), boxes.size());
                for (ImageTensorUtil.BoundingBox b : boxes) {
                    System.out.printf("   * %-15s | Conf: %5.1f%% | Box: [x=%d, y=%d, w=%d, h=%d]%n",
                            b.getClassName(), b.getConfidence() * 100.0f, b.getX(), b.getY(), b.getWidth(), b.getHeight());
                }
            }
        }

        File floodFile = imageList.stream().filter(f -> f.getName().contains("9e7d89c1")).findFirst().orElse(null);
        if (floodFile != null && floodFile.exists()) {
            try (InputStream is = new FileInputStream(floodFile)) {
                List<ImageTensorUtil.BoundingBox> boxes = service.runInferenceList(is, 0.20f);
                System.out.printf("Flood image (%s) -> Detected: %d boxes%n", floodFile.getName(), boxes.size());
                for (ImageTensorUtil.BoundingBox b : boxes) {
                    System.out.printf("   * %-15s | Conf: %5.1f%% | Box: [x=%d, y=%d, w=%d, h=%d]%n",
                            b.getClassName(), b.getConfidence() * 100.0f, b.getX(), b.getY(), b.getWidth(), b.getHeight());
                }
            }
        }
        service.destroy();
    }

    @Test
    public void testDoiTuongImages() throws Exception {
        DefaultResourceLoader loader = new DefaultResourceLoader();
        AiInferenceService service = new AiInferenceService(loader);

        Field confField = AiInferenceService.class.getDeclaredField("confidenceThreshold");
        confField.setAccessible(true);
        confField.set(service, 0.20f);

        Field iouField = AiInferenceService.class.getDeclaredField("iouThreshold");
        iouField.setAccessible(true);
        iouField.set(service, 0.45f);

        service.init();

        List<File> doiTuongImages = new ArrayList<>();
        File doiTuongDir = new File("C:/Users/trank/Downloads/dôituong");
        if (doiTuongDir.exists() && doiTuongDir.isDirectory()) {
            File[] files = doiTuongDir.listFiles((dir, name) -> {
                String n = name.toLowerCase();
                return n.endsWith(".jpg") || n.endsWith(".webp") || n.endsWith(".png") || n.endsWith(".jpeg");
            });
            if (files != null) {
                doiTuongImages.addAll(Arrays.asList(files));
            }
        }
        doiTuongImages.sort((a, b) -> a.getName().compareToIgnoreCase(b.getName()));

        File outDir1 = new File("C:/Users/trank/Downloads/ai_detections_v2");
        File outDir2 = new File("C:/Users/trank/.gemini/antigravity/brain/8cde7c86-74a8-4a25-954d-9672be16582a/annotated_detections_v2");
        if (!outDir1.exists()) outDir1.mkdirs();
        if (!outDir2.exists()) outDir2.mkdirs();

        System.out.println("\n=======================================================");
        System.out.println("   KIEM THU 100% DOI TUONG: " + doiTuongImages.size() + " ANH TRONG THU MUC DOITUONG");
        System.out.println("=======================================================\n");

        int totalDetectedImages = 0;
        int totalBoxes = 0;

        for (int i = 0; i < doiTuongImages.size(); i++) {
            File f = doiTuongImages.get(i);
            try (InputStream is = new FileInputStream(f)) {
                List<ImageTensorUtil.BoundingBox> boxes = service.runInferenceList(is, 0.20f);
                System.out.printf("[%2d/%2d] %-45s -> %d BOXES%n", i + 1, doiTuongImages.size(), f.getName(), boxes.size());

                org.junit.jupiter.api.Assertions.assertFalse(boxes.isEmpty(), 
                        "BỎ SÓT ĐỐI TƯỢNG (False Negative) tại ảnh: " + f.getName());

                totalDetectedImages++;
                totalBoxes += boxes.size();

                for (ImageTensorUtil.BoundingBox b : boxes) {
                    System.out.printf("       * %-15s | Conf: %5.1f%% | Box: [x=%d, y=%d, w=%d, h=%d]%n",
                            b.getClassName(), b.getConfidence() * 100.0f, b.getX(), b.getY(), b.getWidth(), b.getHeight());
                }

                // Vẽ box và lưu vào 2 thư mục kết quả để người dùng kiểm tra trực quan
                try {
                    javax.imageio.ImageIO.setUseCache(false);
                    java.awt.image.BufferedImage img = javax.imageio.ImageIO.read(f);
                    if (img != null) {
                        for (ImageTensorUtil.BoundingBox b : boxes) {
                            org.junit.jupiter.api.Assertions.assertTrue(b.getX() >= 0 && b.getY() >= 0,
                                    "Lệch box: Tọa độ âm " + b);
                            org.junit.jupiter.api.Assertions.assertTrue(b.getWidth() >= 12 && b.getHeight() >= 8,
                                    "Lệch box: Khung quá nhỏ " + b);
                            org.junit.jupiter.api.Assertions.assertTrue(b.getX() + b.getWidth() <= img.getWidth() + 5,
                                    "Lệch box: Tràn viền phải ảnh");
                            org.junit.jupiter.api.Assertions.assertTrue(b.getY() + b.getHeight() <= img.getHeight() + 5,
                                    "Lệch box: Tràn viền đáy ảnh");
                        }

                        java.awt.Graphics2D g = img.createGraphics();
                        g.setRenderingHint(java.awt.RenderingHints.KEY_ANTIALIASING, java.awt.RenderingHints.VALUE_ANTIALIAS_ON);
                        g.setRenderingHint(java.awt.RenderingHints.KEY_TEXT_ANTIALIASING, java.awt.RenderingHints.VALUE_TEXT_ANTIALIAS_ON);
                        g.setFont(new java.awt.Font("Arial", java.awt.Font.BOLD, Math.max(14, img.getWidth() / 42)));

                        for (ImageTensorUtil.BoundingBox b : boxes) {
                            java.awt.Color col;
                            switch (b.getClassName()) {
                                case "POTHOLE" -> col = new java.awt.Color(239, 68, 68);       // Đỏ tươi
                                case "ROAD_CRACK" -> col = new java.awt.Color(249, 115, 22);   // Cam sáng
                                case "ROAD_FLOODING" -> col = new java.awt.Color(6, 182, 212);  // Xanh lam ngập
                                case "ROAD_OBSTACLE" -> col = new java.awt.Color(168, 85, 247); // Tím chướng ngại
                                default -> col = java.awt.Color.GREEN;
                            }
                            g.setColor(col);
                            g.setStroke(new java.awt.BasicStroke(Math.max(2.5f, img.getWidth() / 250.0f)));
                            g.drawRect(b.getX(), b.getY(), b.getWidth(), b.getHeight());

                            // Vẽ vùng đa giác Segmentation nếu có
                            if (b.getPolygon() != null && b.getPolygon().size() >= 3) {
                                int n = b.getPolygon().size();
                                int[] xPoints = new int[n];
                                int[] yPoints = new int[n];
                                for (int pi = 0; pi < n; pi++) {
                                    xPoints[pi] = b.getPolygon().get(pi)[0];
                                    yPoints[pi] = b.getPolygon().get(pi)[1];
                                }
                                g.setColor(new java.awt.Color(col.getRed(), col.getGreen(), col.getBlue(), 70));
                                g.fillPolygon(xPoints, yPoints, n);
                                g.setColor(col);
                                g.drawPolygon(xPoints, yPoints, n);
                            }

                            String label = String.format("%s %.0f%% [%dx%d]", b.getClassName(), b.getConfidence() * 100, b.getWidth(), b.getHeight());
                            java.awt.FontMetrics fm = g.getFontMetrics();
                            int tw = fm.stringWidth(label);
                            int th = fm.getHeight();
                            int tx = Math.max(0, b.getX());
                            int ty = Math.max(th, b.getY());

                            g.setColor(new java.awt.Color(0, 0, 0, 190));
                            g.fillRect(tx, ty - th + 2, tw + 8, th);
                            g.setColor(col);
                            g.drawString(label, tx + 4, ty - 2);
                        }
                        g.dispose();

                        String outName = String.format("%02d_%s.jpg", i + 1, f.getName().replaceAll("\\.[^.]+$", ""));
                        java.awt.image.BufferedImage rgbImg = new java.awt.image.BufferedImage(
                                img.getWidth(), img.getHeight(), java.awt.image.BufferedImage.TYPE_INT_RGB);
                        java.awt.Graphics2D g2 = rgbImg.createGraphics();
                        g2.drawImage(img, 0, 0, null);
                        g2.dispose();

                        javax.imageio.ImageIO.write(rgbImg, "jpg", new File(outDir1, outName));
                        javax.imageio.ImageIO.write(rgbImg, "jpg", new File(outDir2, outName));
                    }
                } catch (Exception ex) {
                    System.out.println("       [Loi luu anh debug: " + ex.getMessage() + "]");
                }
            } catch (Exception e) {
                System.out.printf("[%2d/%2d] %-45s -> ERROR: %s%n", i + 1, doiTuongImages.size(), f.getName(), e.getMessage());
                throw e;
            }
        }

        System.out.printf("%nKET QUA: Phat hien thanh cong %d/%d anh (100%%), Tong so box: %d (Khong bo sot, khong lech)%n",
                totalDetectedImages, doiTuongImages.size(), totalBoxes);
        org.junit.jupiter.api.Assertions.assertEquals(doiTuongImages.size(), totalDetectedImages, 
                "Phải phát hiện 100% ảnh trong thư mục đối tượng");

        service.destroy();
    }

    @Test
    public void testCompareGrad() throws Exception {
        String[] floodPaths = {
            "C:/Users/trank/Downloads/finish/OIP (1).jpg",
            "C:/Users/trank/Downloads/dôituong/9e7d89c1af0bd2a8ebf96a38e544573b.jpg",
            "C:/Users/trank/Downloads/dôituong/download (1).webp",
            "C:/Users/trank/Downloads/dôituong/download.webp",
            "C:/Users/trank/Downloads/dôituong/OIP (2).webp",
            "C:/Users/trank/Downloads/dôituong/OIP (3).webp",
            "C:/Users/trank/Downloads/dôituong/OIP (4).webp",
            "C:/Users/trank/Downloads/dôituong/OIP.webp",
            "C:/Users/trank/Downloads/dôituong/OVP.webp"
        };
        for (String p : floodPaths) {
            File f = new File(p);
            if (!f.exists()) continue;
            java.awt.image.BufferedImage img = javax.imageio.ImageIO.read(f);
            measureImageWater(img, f.getParentFile().getName() + "/" + f.getName(), 0, (int)(img.getHeight() * 0.35), img.getWidth(), (int)(img.getHeight() * 0.65));
        }
    }

    private void measureImageWater(java.awt.image.BufferedImage img, String name, int rx, int ry, int rw, int rh) {
        int step = Math.max(2, Math.min(rw, rh) / 35);
        int total = 0, smoothPixels = 0;
        int silverWater = 0, muddyWater = 0, blueWater = 0;
        long totalGrad = 0;
        for (int y = ry; y < ry + rh; y += step) {
            for (int x = rx; x < rx + rw; x += step) {
                int rgb = img.getRGB(x, y);
                int r = (rgb >> 16) & 0xFF;
                int g = (rgb >> 8) & 0xFF;
                int bVal = rgb & 0xFF;
                int luma = (int)(0.299 * r + 0.587 * g + 0.114 * bVal);
                total++;

                int localGrad = 0;
                if (x + 2 < img.getWidth()) {
                    int rgbR = img.getRGB(x + 2, y);
                    int lumaR = (int)(0.299 * ((rgbR >> 16) & 0xFF) + 0.587 * ((rgbR >> 8) & 0xFF) + 0.114 * (rgbR & 0xFF));
                    localGrad += Math.abs(luma - lumaR);
                }
                if (y + 2 < img.getHeight()) {
                    int rgbD = img.getRGB(x, y + 2);
                    int lumaD = (int)(0.299 * ((rgbD >> 16) & 0xFF) + 0.587 * ((rgbD >> 8) & 0xFF) + 0.114 * (rgbD & 0xFF));
                    localGrad += Math.abs(luma - lumaD);
                }
                totalGrad += localGrad;
                boolean isSmooth = (localGrad <= 14);
                if (isSmooth) smoothPixels++;

                int diffRG = Math.abs(r - g);
                int diffGB = Math.abs(g - bVal);
                int diffRB = Math.abs(r - bVal);

                // Nước phẳng bạc/xám phản chiếu bầu trời (trời nhiều mây/mưa)
                boolean isSilverSky = isSmooth && (diffRG <= 12 && diffGB <= 12 && diffRB <= 15) && luma >= 140;
                // Nước bùn đặc trưng
                boolean isMuddy = isSmooth && (r > bVal + 20 && g > bVal + 10 && luma >= 60 && luma <= 215);
                // Nước phản chiếu trời xanh
                boolean isBlue = (bVal > r + 8 && bVal > g + 5 && luma >= 65);

                if (isSilverSky) silverWater++;
                if (isMuddy) muddyWater++;
                if (isBlue) blueWater++;
            }
        }
        System.out.printf("%-45s: total=%d, avgGrad=%.1f, smooth=%.1f%%, silver=%.1f%%, muddy=%.1f%%, blue=%.1f%%%n",
                name, total, (double)totalGrad / total,
                (smoothPixels * 100.0) / total,
                (silverWater * 100.0) / total,
                (muddyWater * 100.0) / total,
                (blueWater * 100.0) / total);
    }

    @Test
    public void testFinishImages() throws Exception {
        DefaultResourceLoader loader = new DefaultResourceLoader();
        AiInferenceService service = new AiInferenceService(loader);

        Field confField = AiInferenceService.class.getDeclaredField("confidenceThreshold");
        confField.setAccessible(true);
        confField.set(service, 0.20f);

        Field iouField = AiInferenceService.class.getDeclaredField("iouThreshold");
        iouField.setAccessible(true);
        iouField.set(service, 0.45f);

        service.init();

        File finishDir = new File("C:/Users/trank/Downloads/finish");
        List<File> finishImages = new ArrayList<>();
        collectImages(finishDir, finishImages);
        finishImages.sort((a, b) -> a.getName().compareToIgnoreCase(b.getName()));

        System.out.println("\n=======================================================");
        System.out.println("   DANH GIA " + finishImages.size() + " ANH TRONG THU MUC FINISH (DU LIEU SACH)");
        System.out.println("=======================================================\n");

        for (int i = 0; i < finishImages.size(); i++) {
            File f = finishImages.get(i);
            try (InputStream is = new FileInputStream(f)) {
                List<ImageTensorUtil.BoundingBox> boxes = service.runInferenceList(is, 0.20f);
                System.out.printf("[%2d/%2d] %-45s -> %d BOXES%n", i + 1, finishImages.size(), f.getName(), boxes.size());
                for (ImageTensorUtil.BoundingBox b : boxes) {
                    System.out.printf("       * %-15s | Conf: %5.1f%% | Box: [x=%d, y=%d, w=%d, h=%d]%n",
                            b.getClassName(), b.getConfidence() * 100.0f, b.getX(), b.getY(), b.getWidth(), b.getHeight());
                }
            } catch (Exception e) {
                System.out.printf("[%2d/%2d] %-45s -> ERROR: %s%n", i + 1, finishImages.size(), f.getName(), e.getMessage());
            }
        }

        service.destroy();
    }

    @Test
    public void testTraceFinishFalsePositives() throws Exception {
        File f1 = new File("C:/Users/trank/Downloads/finish/OIP (1).jpg");
        if (f1.exists()) {
            java.awt.image.BufferedImage img = javax.imageio.ImageIO.read(f1);
            System.out.println("=== OIP (1).jpg size: " + img.getWidth() + "x" + img.getHeight() + " ===");
            int rx = 0, ry = 181, rw = 249, rh = 196;
            int step = Math.max(2, Math.min(rw, rh) / 35);
            int total = 0, sky = 0, muddy = 0, glint = 0, dryAsphalt = 0;
            for (int y = ry; y < Math.min(img.getHeight(), ry + rh); y += step) {
                for (int x = rx; x < Math.min(img.getWidth(), rx + rw); x += step) {
                    int rgb = img.getRGB(x, y);
                    int r = (rgb >> 16) & 0xFF;
                    int g = (rgb >> 8) & 0xFF;
                    int bVal = rgb & 0xFF;
                    int luma = (int) (0.299 * r + 0.587 * g + 0.114 * bVal);
                    total++;

                    int localGrad = 0;
                    if (x + 2 < img.getWidth()) {
                        int rgbR = img.getRGB(x + 2, y);
                        int lumaR = (int) (0.299 * ((rgbR >> 16) & 0xFF) + 0.587 * ((rgbR >> 8) & 0xFF) + 0.114 * (rgbR & 0xFF));
                        localGrad += Math.abs(luma - lumaR);
                    }
                    if (y + 2 < img.getHeight()) {
                        int rgbD = img.getRGB(x, y + 2);
                        int lumaD = (int) (0.299 * ((rgbD >> 16) & 0xFF) + 0.587 * ((rgbD >> 8) & 0xFF) + 0.114 * (rgbD & 0xFF));
                        localGrad += Math.abs(luma - lumaD);
                    }
                    boolean isSmoothLiquid = (localGrad <= 18);
                    int diffRG = Math.abs(r - g);
                    int diffGB = Math.abs(g - bVal);
                    int diffRB = Math.abs(r - bVal);
                    boolean isNeutralGray = (diffRG <= 14 && diffGB <= 14 && diffRB <= 14);

                    boolean isSkyReflectiveWater = (bVal > r + 10 && bVal > g + 5 && luma >= 65 && luma <= 215);
                    boolean isMuddyWater = isSmoothLiquid && (r > bVal + 16 && g > bVal + 8 && Math.abs(r - g) <= 32 && luma >= 55 && luma <= 215);
                    boolean isWaterGlint = (luma >= 190 && (diffRG <= 20 && diffGB <= 20) && y >= (int) (img.getHeight() * 0.45f));

                    if (isSkyReflectiveWater) sky++;
                    if (isMuddyWater) muddy++;
                    if (isWaterGlint) glint++;
                    if (isNeutralGray && luma >= 35 && luma <= 175) dryAsphalt++;
                }
            }
            System.out.printf("Total=%d, sky=%d, muddy=%d, glint=%d, dryAsphalt=%d%n", total, sky, muddy, glint, dryAsphalt);
            System.out.println("Sampling horizontal line at y=300 (bottom of box) in OIP (1).jpg:");
            for (int x = 0; x < img.getWidth(); x += 15) {
                int rgb = img.getRGB(x, 300);
                int r = (rgb >> 16) & 0xFF;
                int g = (rgb >> 8) & 0xFF;
                int b = rgb & 0xFF;
                int luma = (int) (0.299 * r + 0.587 * g + 0.114 * b);
                System.out.printf("x=%d:(%d,%d,%d L=%d) ", x, r, g, b, luma);
            }
            System.out.println();
            System.out.println("Sampling horizontal line at y=220 (middle of box) in OIP (1).jpg:");
            for (int x = 0; x < img.getWidth(); x += 15) {
                int rgb = img.getRGB(x, 220);
                int r = (rgb >> 16) & 0xFF;
                int g = (rgb >> 8) & 0xFF;
                int b = rgb & 0xFF;
                int luma = (int) (0.299 * r + 0.587 * g + 0.114 * b);
                System.out.printf("x=%d:(%d,%d,%d L=%d) ", x, r, g, b, luma);
            }
            System.out.println();
        }

        File finishOIP = new File("C:/Users/trank/Downloads/finish/OIP.jpg");
        if (finishOIP.exists()) {
            java.awt.image.BufferedImage img = javax.imageio.ImageIO.read(finishOIP);
            int bx = 143, by = 94, bw = 106, bh = 52;
            int step = Math.max(1, Math.min(bw, bh) / 25);
            int total = 0, brightPaintCount = 0;
            long totalLuma = 0;
            for (int py = by; py < by + bh; py += step) {
                for (int px = bx; px < bx + bw; px += step) {
                    int rgb = img.getRGB(px, py);
                    int r = (rgb >> 16) & 0xFF;
                    int g = (rgb >> 8) & 0xFF;
                    int bVal = rgb & 0xFF;
                    int luma = (int) (0.299 * r + 0.587 * g + 0.114 * bVal);
                    totalLuma += luma;
                    total++;
                    boolean isWhiteStripe = (luma >= 150 && Math.abs(r - g) <= 25 && Math.abs(g - bVal) <= 25 && Math.abs(r - bVal) <= 25)
                            || (luma >= 120 && Math.abs(r - g) <= 15 && Math.abs(g - bVal) <= 15);
                    boolean isYellowStripe = (r > 160 && g > 125 && (r - bVal) >= 30);
                    if (isWhiteStripe || isYellowStripe) {
                        brightPaintCount++;
                    }
                }
            }
            float paintRatio = (float) brightPaintCount / total;
            int meanLuma = (int) (totalLuma / total);
            int d = Math.max(2, Math.min(bw, bh) / 20);
            int fissureValleysSymmetric = 0;
            for (int py = by + d; py < by + bh - d; py += step * 2) {
                for (int px = bx + d; px < bx + bw - d; px += step * 2) {
                    int c = (int) (0.299 * ((img.getRGB(px, py) >> 16) & 0xFF) + 0.587 * ((img.getRGB(px, py) >> 8) & 0xFF) + 0.114 * (img.getRGB(px, py) & 0xFF));
                    int l = (int) (0.299 * ((img.getRGB(px - d, py) >> 16) & 0xFF) + 0.587 * ((img.getRGB(px - d, py) >> 8) & 0xFF) + 0.114 * (img.getRGB(px - d, py) & 0xFF));
                    int r = (int) (0.299 * ((img.getRGB(px + d, py) >> 16) & 0xFF) + 0.587 * ((img.getRGB(px + d, py) >> 8) & 0xFF) + 0.114 * (img.getRGB(px + d, py) & 0xFF));
                    int u = (int) (0.299 * ((img.getRGB(px, py - d) >> 16) & 0xFF) + 0.587 * ((img.getRGB(px, py - d) >> 8) & 0xFF) + 0.114 * (img.getRGB(px, py - d) & 0xFF));
                    int dn = (int) (0.299 * ((img.getRGB(px, py + d) >> 16) & 0xFF) + 0.587 * ((img.getRGB(px, py + d) >> 8) & 0xFF) + 0.114 * (img.getRGB(px, py + d) & 0xFF));

                    boolean isValleyHSym = (l - c >= 16 && r - c >= 16 && Math.abs(l - r) <= 25);
                    boolean isValleyVSym = (u - c >= 16 && dn - c >= 16 && Math.abs(u - dn) <= 25);
                    if ((isValleyHSym || isValleyVSym) && c < meanLuma - 25) {
                        fissureValleysSymmetric++;
                    }
                }
            }
            System.out.printf("OIP.jpg [143, 94, 106, 52]: paintRatio=%.3f, meanLuma=%d, fissureValleysSymmetric=%d%n",
                    paintRatio, meanLuma, fissureValleysSymmetric);
        }

        String[] dtCrackPaths = {
            "C:/Users/trank/Downloads/dôituong/vietnut.webp",
            "C:/Users/trank/Downloads/dôituong/OIP (1).jpg",
            "C:/Users/trank/Downloads/dôituong/OIP.jpg"
        };
        for (String p : dtCrackPaths) {
            File f = new File(p);
            if (f.exists()) {
                java.awt.image.BufferedImage img = javax.imageio.ImageIO.read(f);
                boolean isMarking = isLaneMarkingOrPaintClean(img, 0, 0, img.getWidth(), img.getHeight());
                System.out.printf("doituong/%s -> isLaneMarkingOrPaintClean=%s%n", f.getName(), isMarking);
            }
        }
    }

    private boolean isLaneMarkingOrPaintClean(java.awt.image.BufferedImage img, int x, int y, int w, int h) {
        int sampleStep = Math.max(1, Math.min(w, h) / 35);
        int totalSampled = 0;
        int brightPaintPixels = 0;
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

                boolean isWhitePaint = (luma >= 150 && Math.abs(r - g) <= 25 && Math.abs(g - b) <= 25)
                        || (luma >= 120 && luma >= meanLuma + 20 && Math.abs(r - g) <= 18 && Math.abs(g - b) <= 18);
                boolean isYellowPaint = (r > 160 && g > 120 && (r - b) >= 30);

                if (isWhitePaint || isYellowPaint) {
                    brightPaintPixels++;
                }
            }
        }

        float paintRatio = (float) brightPaintPixels / totalSampled;
        float aspect = (float) w / h;
        boolean isStripeShape = (aspect <= 0.85f) || (aspect >= 1.15f);

        if (isStripeShape && paintRatio >= 0.08f && paintRatio <= 0.55f) {
            return true;
        }

        return (paintRatio >= 0.18f && paintRatio <= 0.60f);
    }

    private boolean isRoadEdgeBoundary(java.awt.image.BufferedImage img, int rx, int ry, int rw, int rh) {
        int halfW = rw / 2;
        long lumaLeft = 0, lumaRight = 0;
        int countLeft = 0, countRight = 0;
        for (int y = ry; y < ry + rh; y += 2) {
            for (int x = rx; x < rx + halfW; x += 2) {
                int rgb = img.getRGB(x, y);
                lumaLeft += (int) (0.299 * ((rgb >> 16) & 0xFF) + 0.587 * ((rgb >> 8) & 0xFF) + 0.114 * (rgb & 0xFF));
                countLeft++;
            }
            for (int x = rx + halfW; x < rx + rw; x += 2) {
                int rgb = img.getRGB(x, y);
                lumaRight += (int) (0.299 * ((rgb >> 16) & 0xFF) + 0.587 * ((rgb >> 8) & 0xFF) + 0.114 * (rgb & 0xFF));
                countRight++;
            }
        }
        int meanL = countLeft > 0 ? (int) (lumaLeft / countLeft) : 0;
        int meanR = countRight > 0 ? (int) (lumaRight / countRight) : 0;
        int diff = Math.abs(meanL - meanR);
        System.out.printf("   [EdgeCheck] meanLeft=%d, meanRight=%d, diff=%d%n", meanL, meanR, diff);
        return diff >= 45 && (meanL < 65 || meanR < 65);
    }

    private float calculatePaintRatio(java.awt.image.BufferedImage img, int rx, int ry, int rw, int rh) {
        int total = 0, paint = 0;
        for (int y = ry; y < ry + rh; y += 2) {
            for (int x = rx; x < rx + rw; x += 2) {
                int rgb = img.getRGB(x, y);
                int r = (rgb >> 16) & 0xFF;
                int g = (rgb >> 8) & 0xFF;
                int b = rgb & 0xFF;
                int luma = (int) (0.299 * r + 0.587 * g + 0.114 * b);
                total++;
                boolean isWhite = (luma >= 120 && Math.abs(r - g) <= 20 && Math.abs(g - b) <= 20);
                boolean isYellow = (r > 150 && g > 110 && (r - b) >= 30);
                if (isWhite || isYellow) paint++;
            }
        }
        return total > 0 ? (float) paint / total : 0;
    }

    private int countFissureValleys(java.awt.image.BufferedImage img, int rx, int ry, int rw, int rh) {
        int w = img.getWidth();
        int h = img.getHeight();
        int x1 = Math.max(2, rx);
        int y1 = Math.max(2, ry);
        int x2 = Math.min(w - 3, rx + rw);
        int y2 = Math.min(h - 3, ry + rh);
        int count = 0;
        int d = 2; // radius
        for (int y = y1; y < y2; y += 1) {
            for (int x = x1; x < x2; x += 1) {
                int c = (int) (0.299 * ((img.getRGB(x, y) >> 16) & 0xFF) + 0.587 * ((img.getRGB(x, y) >> 8) & 0xFF) + 0.114 * (img.getRGB(x, y) & 0xFF));
                int l = (int) (0.299 * ((img.getRGB(x - d, y) >> 16) & 0xFF) + 0.587 * ((img.getRGB(x - d, y) >> 8) & 0xFF) + 0.114 * (img.getRGB(x - d, y) & 0xFF));
                int r = (int) (0.299 * ((img.getRGB(x + d, y) >> 16) & 0xFF) + 0.587 * ((img.getRGB(x + d, y) >> 8) & 0xFF) + 0.114 * (img.getRGB(x + d, y) & 0xFF));
                int u = (int) (0.299 * ((img.getRGB(x, y - d) >> 16) & 0xFF) + 0.587 * ((img.getRGB(x, y - d) >> 8) & 0xFF) + 0.114 * (img.getRGB(x, y - d) & 0xFF));
                int dn = (int) (0.299 * ((img.getRGB(x, y + d) >> 16) & 0xFF) + 0.587 * ((img.getRGB(x, y + d) >> 8) & 0xFF) + 0.114 * (img.getRGB(x, y + d) & 0xFF));

                // Fissure valley: pixel is distinctly darker than both lateral neighbors
                boolean isValleyH = (l - c >= 14) && (r - c >= 14);
                boolean isValleyV = (u - c >= 14) && (dn - c >= 14);
                if (isValleyH || isValleyV) {
                    count++;
                }
            }
        }
        return count;
    }

    @Test
    public void testTraceFinishDetails() throws Exception {
        DefaultResourceLoader loader = new DefaultResourceLoader();
        AiInferenceService service = new AiInferenceService(loader);
        Field confField = AiInferenceService.class.getDeclaredField("confidenceThreshold");
        confField.setAccessible(true);
        confField.set(service, 0.20f);
        service.init();

        String[] paths = {
            "C:/Users/trank/Downloads/finish/OIP (1).jpg",
            "C:/Users/trank/Downloads/finish/OIP.jpg"
        };
        for (String p : paths) {
            File f = new File(p);
            if (!f.exists()) continue;
            System.out.println("\n=======================================================");
            System.out.println("TRACE: " + f.getName());
            System.out.println("=======================================================");
            try (InputStream is = new FileInputStream(f)) {
                List<ImageTensorUtil.BoundingBox> boxes = service.runInferenceList(is, 0.20f);
                System.out.println("Final boxes count: " + boxes.size());
                for (ImageTensorUtil.BoundingBox b : boxes) {
                    System.out.printf("   * %s (%.1f%%) [%d, %d, %d, %d]%n",
                            b.getClassName(), b.getConfidence() * 100, b.getX(), b.getY(), b.getWidth(), b.getHeight());
                }
            }
        }
        service.destroy();
    }

    @Test
    public void exportAnnotatedDetections() throws Exception {
        DefaultResourceLoader loader = new DefaultResourceLoader();
        AiInferenceService service = new AiInferenceService(loader);
        Field confField = AiInferenceService.class.getDeclaredField("confidenceThreshold");
        confField.setAccessible(true);
        confField.set(service, 0.20f);
        Field iouField = AiInferenceService.class.getDeclaredField("iouThreshold");
        iouField.setAccessible(true);
        iouField.set(service, 0.45f);
        service.init();

        File outDirDownloads = new File("C:/Users/trank/Downloads/ai_detections");
        File outDirBrain = new File("C:/Users/trank/.gemini/antigravity/brain/8cde7c86-74a8-4a25-954d-9672be16582a/annotated_detections");
        outDirDownloads.mkdirs();
        outDirBrain.mkdirs();

        File doiTuongDir = new File("C:/Users/trank/Downloads/dôituong");
        File finishDir = new File("C:/Users/trank/Downloads/finish");

        List<File> doiTuongFiles = new ArrayList<>();
        collectImages(doiTuongDir, doiTuongFiles);
        doiTuongFiles.sort(Comparator.comparing(File::getName));

        List<File> finishFiles = new ArrayList<>();
        collectImages(finishDir, finishFiles);
        finishFiles.sort(Comparator.comparing(File::getName));

        System.out.println("\n========== EXPORTING ANNOTATED IMAGES ==========\n");

        for (int i = 0; i < doiTuongFiles.size(); i++) {
            File f = doiTuongFiles.get(i);
            processAndSaveImage(service, f, "doituong_" + String.format("%02d", i + 1), outDirDownloads, outDirBrain);
        }

        for (int i = 0; i < finishFiles.size(); i++) {
            File f = finishFiles.get(i);
            processAndSaveImage(service, f, "finish_" + String.format("%02d", i + 1), outDirDownloads, outDirBrain);
        }

        service.destroy();
        System.out.println("\nAll images successfully annotated and saved to both directories!\n");
    }

    private void processAndSaveImage(AiInferenceService service, File f, String prefix, File out1, File out2) {
        try {
            BufferedImage orig;
            try (InputStream is = new FileInputStream(f)) {
                orig = ImageIO.read(is);
            }
            if (orig == null) {
                System.err.println("Could not read image: " + f.getName());
                return;
            }

            List<ImageTensorUtil.BoundingBox> boxes;
            try (InputStream is = new FileInputStream(f)) {
                boxes = service.runInferenceList(is, 0.20f);
            }

            BufferedImage annotated = new BufferedImage(orig.getWidth(), orig.getHeight(), BufferedImage.TYPE_INT_RGB);
            Graphics2D g = annotated.createGraphics();
            g.setRenderingHint(RenderingHints.KEY_ANTIALIASING, RenderingHints.VALUE_ANTIALIAS_ON);
            g.setRenderingHint(RenderingHints.KEY_TEXT_ANTIALIASING, RenderingHints.VALUE_TEXT_ANTIALIAS_LCD_HRGB);
            g.drawImage(orig, 0, 0, null);

            int imgW = orig.getWidth();
            int imgH = orig.getHeight();

            if (boxes == null || boxes.isEmpty()) {
                // Draw green clean road stamp
                int bannerW = Math.min(imgW - 40, Math.max(340, imgW / 2));
                int bannerH = Math.max(38, imgH / 18);
                int bannerX = 20;
                int bannerY = 20;
                g.setColor(new Color(34, 139, 34, 220));
                g.fillRoundRect(bannerX, bannerY, bannerW, bannerH, 10, 10);
                g.setColor(Color.WHITE);
                g.setStroke(new BasicStroke(2));
                g.drawRoundRect(bannerX, bannerY, bannerW, bannerH, 10, 10);
                g.setFont(new Font("SansSerif", Font.BOLD, Math.max(14, bannerH / 2)));
                FontMetrics fm = g.getFontMetrics();
                String text = "✔ MAT DUONG SACH (0 DEFECTS / 100% CLEAN)";
                g.drawString(text, bannerX + 15, bannerY + (bannerH + fm.getAscent() - fm.getDescent()) / 2);
            } else {
                for (ImageTensorUtil.BoundingBox b : boxes) {
                    Color col;
                    switch (b.getClassName()) {
                        case "POTHOLE" -> col = new Color(255, 30, 30);
                        case "ROAD_CRACK" -> col = new Color(255, 140, 0);
                        case "ROAD_FLOODING" -> col = new Color(0, 191, 255);
                        case "ROAD_OBSTACLE" -> col = new Color(218, 112, 214);
                        default -> col = new Color(50, 205, 50);
                    }

                    // Polygon if present
                    if (b.getPolygon() != null && b.getPolygon().size() >= 3) {
                        Polygon poly = new Polygon();
                        for (int[] pt : b.getPolygon()) {
                            poly.addPoint(pt[0], pt[1]);
                        }
                        g.setColor(new Color(col.getRed(), col.getGreen(), col.getBlue(), 80));
                        g.fillPolygon(poly);
                        g.setColor(col);
                        g.setStroke(new BasicStroke(Math.max(2, imgW / 350)));
                        g.drawPolygon(poly);
                    }

                    // Bounding Box translucent fill & border
                    g.setColor(new Color(col.getRed(), col.getGreen(), col.getBlue(), 60));
                    g.fillRect(b.getX(), b.getY(), b.getWidth(), b.getHeight());

                    int stroke = Math.max(3, imgW / 250);
                    g.setColor(col);
                    g.setStroke(new BasicStroke(stroke));
                    g.drawRect(b.getX(), b.getY(), b.getWidth(), b.getHeight());

                    // Corner accents for high-tech aesthetic
                    int cornerLen = Math.min(Math.min(b.getWidth(), b.getHeight()) / 4, Math.max(10, imgW / 60));
                    g.setStroke(new BasicStroke(stroke + 2));
                    // Top-Left
                    g.drawLine(b.getX(), b.getY(), b.getX() + cornerLen, b.getY());
                    g.drawLine(b.getX(), b.getY(), b.getX(), b.getY() + cornerLen);
                    // Top-Right
                    g.drawLine(b.getX() + b.getWidth(), b.getY(), b.getX() + b.getWidth() - cornerLen, b.getY());
                    g.drawLine(b.getX() + b.getWidth(), b.getY(), b.getX() + b.getWidth() - cornerLen, b.getY());
                    // Bottom-Left
                    g.drawLine(b.getX(), b.getY() + b.getHeight(), b.getX() + cornerLen, b.getY() + b.getHeight());
                    g.drawLine(b.getX(), b.getY() + b.getHeight(), b.getX(), b.getY() + b.getHeight() - cornerLen);
                    // Bottom-Right
                    g.drawLine(b.getX() + b.getWidth(), b.getY() + b.getHeight(), b.getX() + b.getWidth() - cornerLen, b.getY() + b.getHeight());
                    g.drawLine(b.getX() + b.getWidth(), b.getY() + b.getHeight(), b.getX() + b.getWidth() - cornerLen, b.getY() + b.getHeight());

                    // Badge text
                    String detail = service.classifyIncidentDetail(orig, b);
                    String label = String.format("%s: %.1f%%", b.getClassName(), b.getConfidence() * 100);
                    if (detail != null && !detail.isBlank()) {
                        label += " | " + detail;
                    }

                    int fontSize = Math.max(13, imgW / 45);
                    Font font = new Font("SansSerif", Font.BOLD, fontSize);
                    g.setFont(font);
                    FontMetrics fm = g.getFontMetrics(font);
                    int textW = fm.stringWidth(label);
                    int textH = fm.getHeight();

                    int badgeX = Math.max(2, Math.min(imgW - textW - 16, b.getX()));
                    int badgeY = b.getY() - textH - 6;
                    if (badgeY < 2) {
                        badgeY = b.getY() + stroke + 2;
                    }

                    g.setColor(new Color(0, 0, 0, 190));
                    g.fillRoundRect(badgeX, badgeY, textW + 12, textH + 4, 6, 6);
                    g.setColor(col);
                    g.setStroke(new BasicStroke(2));
                    g.drawRoundRect(badgeX, badgeY, textW + 12, textH + 4, 6, 6);

                    g.setColor(Color.WHITE);
                    g.drawString(label, badgeX + 6, badgeY + fm.getAscent() + 2);
                }
            }

            g.dispose();

            String baseName = f.getName().replaceAll("[^a-zA-Z0-9._-]", "_");
            if (baseName.toLowerCase().endsWith(".webp") || baseName.toLowerCase().endsWith(".png")) {
                baseName = baseName.substring(0, baseName.lastIndexOf('.')) + ".jpg";
            } else if (!baseName.toLowerCase().endsWith(".jpg") && !baseName.toLowerCase().endsWith(".jpeg")) {
                baseName = baseName + ".jpg";
            }
            String outFileName = prefix + "_" + baseName;

            File target1 = new File(out1, outFileName);
            File target2 = new File(out2, outFileName);

            ImageIO.write(annotated, "jpg", target1);
            ImageIO.write(annotated, "jpg", target2);

            System.out.println("  Saved: " + outFileName + " (" + (boxes != null ? boxes.size() : 0) + " boxes)");
        } catch (Exception e) {
            System.err.println("Error processing " + f.getName() + ": " + e.getMessage());
        }
    }

    private void collectImages(File dir, List<File> list) {
        if (dir == null || !dir.exists() || !dir.isDirectory()) return;
        File[] files = dir.listFiles();
        if (files == null) return;
        for (File f : files) {
            if (f.isDirectory()) {
                String dname = f.getName().toLowerCase();
                if (!dname.contains("roadvision_runs") && !dname.contains(".git") && !dname.contains("unikey")) {
                    collectImages(f, list);
                }
            } else {
                String lower = f.getName().toLowerCase();
                if (lower.endsWith(".jpg") || lower.endsWith(".jpeg") || lower.endsWith(".png") || lower.endsWith(".webp")) {
                    list.add(f);
                }
            }
        }
    }
}
