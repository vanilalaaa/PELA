package com.pela.identity.adapter.out.image;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.pela.identity.application.port.out.ImageResizePort.InvalidImageException;
import com.pela.identity.domain.AvatarFormat;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import javax.imageio.ImageIO;
import org.junit.jupiter.api.Test;

class ImageIoResizeAdapterTest {

    private final ImageIoResizeAdapter adapter = new ImageIoResizeAdapter();

    static byte[] image(int w, int h, String format) throws IOException {
        BufferedImage img = new BufferedImage(w, h, BufferedImage.TYPE_INT_RGB);
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        ImageIO.write(img, format, out);
        return out.toByteArray();
    }

    @Test
    void shrinksLongestSideAndKeepsFormat() throws IOException {
        byte[] resized = adapter.fitWithin(image(1200, 600, "png"), AvatarFormat.PNG, 512);

        assertThat(AvatarFormat.detect(resized)).contains(AvatarFormat.PNG);
        BufferedImage out = ImageIO.read(new ByteArrayInputStream(resized));
        assertThat(out.getWidth()).isEqualTo(512);
        assertThat(out.getHeight()).isEqualTo(256);
    }

    @Test
    void neverUpscales() throws IOException {
        byte[] resized = adapter.fitWithin(image(100, 80, "jpeg"), AvatarFormat.JPEG, 512);

        assertThat(AvatarFormat.detect(resized)).contains(AvatarFormat.JPEG);
        assertThat(ImageIO.read(new ByteArrayInputStream(resized)).getWidth()).isEqualTo(100);
    }

    @Test
    void garbageIsRejected() {
        byte[] fake = {(byte) 0xFF, (byte) 0xD8, (byte) 0xFF, 1, 2, 3};
        assertThatThrownBy(() -> adapter.fitWithin(fake, AvatarFormat.JPEG, 512))
                .isInstanceOf(InvalidImageException.class);
    }

    @Test
    void detectsByMagicBytes() throws IOException {
        assertThat(AvatarFormat.detect(image(2, 2, "png"))).contains(AvatarFormat.PNG);
        assertThat(AvatarFormat.detect(image(2, 2, "jpeg"))).contains(AvatarFormat.JPEG);
        assertThat(AvatarFormat.detect(image(2, 2, "gif"))).isEmpty();
        assertThat(AvatarFormat.detect(new byte[0])).isEmpty();
    }
}
