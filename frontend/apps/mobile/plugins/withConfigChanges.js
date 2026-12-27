// Config plugin: thêm giá trị vào android:configChanges của MainActivity (repo dùng CNG, android/ không commit).
//
// GAP-98: thiếu `fontScale` thì đổi cỡ chữ hệ thống làm Android tạo lại Activity; MainActivity gọi super.onCreate(null)
// nên cây React dựng lại từ đầu và app quay về Trang chủ. Khai `fontScale` thì Activity nhận onConfigurationChanged,
// React Native cập nhật số đo màn hình và cỡ chữ mà không dựng lại.
// Không khai `density`: đã thử, đổi cỡ hiển thị lúc app đang chạy thì React Native cập nhật không hết, vỡ bố cục.
const { AndroidConfig, withAndroidManifest } = require('expo/config-plugins');

const DEFAULT_VALUES = ['fontScale'];

/** Thêm `values` vào chuỗi configChanges: giữ thứ tự và giá trị cũ, không lặp (chạy nhiều lần cho cùng kết quả). */
function mergeConfigChanges(current, values) {
  const parts = (current ?? '').split('|').filter(Boolean);
  for (const value of values) if (!parts.includes(value)) parts.push(value);
  return parts.join('|');
}

/** Sửa manifest (dạng JSON của xml2js) tại chỗ cho MainActivity; trả lại chính manifest đó. */
function addConfigChanges(manifest, values = DEFAULT_VALUES) {
  const activity = AndroidConfig.Manifest.getMainActivityOrThrow(manifest);
  activity.$['android:configChanges'] = mergeConfigChanges(activity.$['android:configChanges'], values);
  return manifest;
}

function withConfigChanges(config, props = {}) {
  const values = props.values ?? DEFAULT_VALUES;
  return withAndroidManifest(config, (mod) => {
    addConfigChanges(mod.modResults, values);
    return mod;
  });
}

module.exports = withConfigChanges;
module.exports.mergeConfigChanges = mergeConfigChanges;
module.exports.addConfigChanges = addConfigChanges;
module.exports.DEFAULT_VALUES = DEFAULT_VALUES;
