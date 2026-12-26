/** Tệp tải lên cho test chạy trên Node (không có expo-file-system): nội dung là đường dẫn, kiểu image/jpeg. */
export const testUploadFile = (uri: string): Blob => new Blob([uri], { type: 'image/jpeg' });
