import { registerRootComponent } from 'expo';

// Nhận thông báo đẩy kể cả khi app đã tắt: phải nạp trước App (xem pushTask.ts).
import './src/app/push/pushTask';
import App from './App';

// registerRootComponent calls AppRegistry.registerComponent('main', () => App);
// It also ensures that whether you load the app in Expo Go or in a native build,
// the environment is set up appropriately
registerRootComponent(App);
