import { registerRootComponent } from 'expo';
import { registerWidgetTaskHandler } from 'react-native-android-widget';

import App from './App';
import { startWidgetRefresh, widgetTaskHandler } from './src/widget';

registerRootComponent(App);
registerWidgetTaskHandler(widgetTaskHandler);
// Must run here: Android starts this file without a screen when a silent message arrives.
startWidgetRefresh();
