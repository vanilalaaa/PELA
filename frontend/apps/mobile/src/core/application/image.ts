/** Ảnh người dùng chọn hoặc chụp (Profile.Edit.Avatar). Bản cài: core/infrastructure/image (expo-image-picker). */
export interface PickedImage {
  uri: string;
  /** MIME do hệ điều hành báo; null khi không xác định được. */
  mimeType: string | null;
}

export type PickImageResult = { status: 'picked'; image: PickedImage } | { status: 'cancelled' } | { status: 'denied' };

export interface ImagePickerPort {
  pick(source: 'library' | 'camera'): Promise<PickImageResult>;
}

/** Ảnh sau khi thu nhỏ + nén JPEG (expo-image-manipulator). */
export interface ProcessedImage {
  uri: string;
  /** Kích thước file sau nén (byte). */
  size: number;
}

export interface ImageProcessorPort {
  toJpeg(uri: string, maxSide: number, quality: number): Promise<ProcessedImage>;
}
