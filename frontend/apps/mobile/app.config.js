const fs = require('fs');
const path = require('path');

const GOOGLE_SERVICES_FILE = './google-services.json';

/**
 * Cấu hình gốc nằm ở app.json. google-services.json bị gitignore, nên chỉ khai báo khi máy có tệp:
 * thiếu tệp thì vẫn build được Android, chỉ là bản build không có cấu hình Firebase.
 */
module.exports = ({ config }) => {
  if (!fs.existsSync(path.join(__dirname, GOOGLE_SERVICES_FILE))) return config;
  return { ...config, android: { ...config.android, googleServicesFile: GOOGLE_SERVICES_FILE } };
};
