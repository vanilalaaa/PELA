// Cấu hình Metro mặc định của Expo, thêm một luật: bản production (expo export, bundle release) thay
// src/app/mockWiring.ts bằng src/app/mockWiring.stub.ts, để server giả, công cụ dev và fixture của chúng
// không vào bundle. Bản dev (expo start, run:android) giữ nguyên.
const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

const MOCK_WIRING = path.resolve(__dirname, 'src/app/mockWiring.ts');
const MOCK_WIRING_STUB = path.resolve(__dirname, 'src/app/mockWiring.stub.ts');
const isProduction = process.env.NODE_ENV === 'production';
const upstreamResolve = config.resolver.resolveRequest;

config.resolver.resolveRequest = (context, moduleName, platform) => {
  const resolved = upstreamResolve
    ? upstreamResolve(context, moduleName, platform)
    : context.resolveRequest(context, moduleName, platform);
  if (isProduction && resolved.type === 'sourceFile' && path.resolve(resolved.filePath) === MOCK_WIRING) {
    return { type: 'sourceFile', filePath: MOCK_WIRING_STUB };
  }
  return resolved;
};

module.exports = config;
