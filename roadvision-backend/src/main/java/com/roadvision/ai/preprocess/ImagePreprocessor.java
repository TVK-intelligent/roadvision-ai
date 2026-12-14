package com.roadvision.ai.preprocess;

import org.springframework.stereotype.Component;

import java.awt.Color;
import java.awt.Graphics2D;
import java.awt.RenderingHints;
import java.awt.image.BufferedImage;
import java.awt.image.DataBufferInt;

/**
 * Fast letterbox resize and 0..1 RGB NCHW tensor packing without intermediate 3D float arrays.
 */
@Component
public class ImagePreprocessor {

    public record PreprocessedImage(
            float[] chwData,
            int origW,
            int origH,
            int targetSize,
            float scale,
            int padX,
            int padY
    ) {}

    public PreprocessedImage preprocess(BufferedImage src, int targetSize) {
        if (src == null) {
            throw new IllegalArgumentException("Input image must not be null");
        }
        int origW = src.getWidth();
        int origH = src.getHeight();
        float scale = Math.min((float) targetSize / origW, (float) targetSize / origH);
        int newW = Math.max(1, Math.round(origW * scale));
        int newH = Math.max(1, Math.round(origH * scale));
        int padX = (targetSize - newW) / 2;
        int padY = (targetSize - newH) / 2;

        BufferedImage canvas = new BufferedImage(targetSize, targetSize, BufferedImage.TYPE_INT_RGB);
        Graphics2D g = canvas.createGraphics();
        try {
            g.setColor(new Color(114, 114, 114));
            g.fillRect(0, 0, targetSize, targetSize);
            Object interp = (origW < 450 || origH < 350)
                    ? RenderingHints.VALUE_INTERPOLATION_BICUBIC
                    : RenderingHints.VALUE_INTERPOLATION_BILINEAR;
            g.setRenderingHint(RenderingHints.KEY_INTERPOLATION, interp);
            g.drawImage(src, padX, padY, newW, newH, null);
        } finally {
            g.dispose();
        }

        int[] pixels = ((DataBufferInt) canvas.getRaster().getDataBuffer()).getData();
        int planeSize = targetSize * targetSize;
        float[] chw = new float[3 * planeSize];
        final float inv255 = 1.0f / 255.0f;

        for (int i = 0; i < planeSize; i++) {
            int rgb = pixels[i];
            chw[i] = ((rgb >> 16) & 0xFF) * inv255;
            chw[planeSize + i] = ((rgb >> 8) & 0xFF) * inv255;
            chw[2 * planeSize + i] = (rgb & 0xFF) * inv255;
        }
        return new PreprocessedImage(chw, origW, origH, targetSize, scale, padX, padY);
    }
}
