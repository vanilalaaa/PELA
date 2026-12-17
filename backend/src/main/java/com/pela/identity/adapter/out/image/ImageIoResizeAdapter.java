package com.pela.identity.adapter.out.image;

import com.pela.identity.application.port.out.ImageResizePort;
import com.pela.identity.domain.AvatarFormat;
import java.awt.Graphics2D;
import java.awt.RenderingHints;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.util.Iterator;
import javax.imageio.ImageIO;
import javax.imageio.ImageReader;
import javax.imageio.stream.ImageInputStream;
import org.springframework.stereotype.Component;

/** Thu nhỏ ảnh bằng ImageIO của JDK (không thêm thư viện). Siêu dữ liệu (EXIF, vị trí…) bị bỏ khi ghi lại. */
@Component
public class ImageIoResizeAdapter implements ImageResizePort {

    /** Chặn ảnh "bom giải nén": kích thước khai báo quá lớn thì không giải mã. */
    static final long MAX_SOURCE_PIXELS = 40_000_000L;

    @Override
    public byte[] fitWithin(byte[] content, AvatarFormat format, int maxPx) {
        BufferedImage source = read(content);
        int width = source.getWidth();
        int height = source.getHeight();
        double scale = Math.min(1.0, (double) maxPx / Math.max(width, height));
        int targetW = Math.max(1, (int) Math.round(width * scale));
        int targetH = Math.max(1, (int) Math.round(height * scale));
        // JPEG không có kênh alpha: vẽ lên nền RGB
        int type = format == AvatarFormat.PNG ? BufferedImage.TYPE_INT_ARGB : BufferedImage.TYPE_INT_RGB;
        BufferedImage target = new BufferedImage(targetW, targetH, type);
        Graphics2D g = target.createGraphics();
        try {
            g.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BILINEAR);
            g.setRenderingHint(RenderingHints.KEY_RENDERING, RenderingHints.VALUE_RENDER_QUALITY);
            if (type == BufferedImage.TYPE_INT_RGB) {
                g.setColor(java.awt.Color.WHITE);
                g.fillRect(0, 0, targetW, targetH);
            }
            g.drawImage(source, 0, 0, targetW, targetH, null);
        } finally {
            g.dispose();
        }
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        try {
            if (!ImageIO.write(target, format == AvatarFormat.PNG ? "png" : "jpeg", out)) {
                throw new InvalidImageException("No writer for " + format);
            }
        } catch (IOException ex) {
            throw new InvalidImageException("Cannot encode image", ex);
        }
        return out.toByteArray();
    }

    private static BufferedImage read(byte[] content) {
        try (ImageInputStream in = ImageIO.createImageInputStream(new ByteArrayInputStream(content))) {
            Iterator<ImageReader> readers = in == null ? null : ImageIO.getImageReaders(in);
            if (readers == null || !readers.hasNext()) {
                throw new InvalidImageException("Unsupported image");
            }
            ImageReader reader = readers.next();
            try {
                reader.setInput(in, true, true);
                long pixels = (long) reader.getWidth(0) * reader.getHeight(0);
                if (pixels <= 0 || pixels > MAX_SOURCE_PIXELS) {
                    throw new InvalidImageException("Image dimensions are out of range");
                }
                BufferedImage image = reader.read(0);
                if (image == null) {
                    throw new InvalidImageException("Unreadable image");
                }
                return image;
            } finally {
                reader.dispose();
            }
        } catch (IOException | RuntimeException ex) {
            if (ex instanceof InvalidImageException invalid) {
                throw invalid;
            }
            throw new InvalidImageException("Unreadable image", ex);
        }
    }
}
