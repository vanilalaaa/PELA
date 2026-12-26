import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { File } from 'expo-file-system';
import type { ImagePickerPort, ImageProcessorPort, PickImageResult } from '../../application/image';

/** Chọn ảnh từ thư viện hoặc chụp mới, cắt vuông. Từ chối quyền → `denied` để màn hướng dẫn mở Cài đặt máy. */
export function createExpoImagePicker(): ImagePickerPort {
  return {
    async pick(source): Promise<PickImageResult> {
      const perm =
        source === 'camera' ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) return { status: 'denied' };
      const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 1 };
      const result = source === 'camera' ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
      const asset = result.canceled ? null : result.assets[0];
      if (!asset) return { status: 'cancelled' };
      return { status: 'picked', image: { uri: asset.uri, mimeType: asset.mimeType ?? null } };
    },
  };
}

/** Thu nhỏ để cạnh dài ≤ maxSide (giải mã đã thu nhỏ, đỡ tốn bộ nhớ) rồi lưu JPEG; trả kích thước file sau nén. */
export function createExpoImageProcessor(): ImageProcessorPort {
  return {
    async toJpeg(uri, maxSide, quality) {
      const ref = await ImageManipulator.manipulate(uri, { maxWidth: maxSide, maxHeight: maxSide }).renderAsync();
      const saved = await ref.saveAsync({ compress: quality, format: SaveFormat.JPEG });
      return { uri: saved.uri, size: new File(saved.uri).size ?? 0 };
    },
  };
}

/**
 * Tệp ảnh trên máy để gửi multipart. `expo/fetch` (fetch mặc định từ Expo 58) đọc nội dung qua `bytes()` của `File`; tên và
 * kiểu (image/jpeg với ảnh đã nén) lấy theo tệp.
 */
export const toUploadFile = (uri: string): Blob => new File(uri);
