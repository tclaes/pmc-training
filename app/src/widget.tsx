import * as Notifications from 'expo-notifications';
import * as TaskManager from 'expo-task-manager';
import { FlexWidget, requestWidgetUpdate, TextWidget, type WidgetInfo, type WidgetTaskHandlerProps } from 'react-native-android-widget';
import { cached, load, savedGroups } from './api';
import { widgetText, type WidgetText } from './widgetText';

export const WIDGET = 'Status';
const REFRESH_TASK = 'refresh-widget';

function StatusWidget({ t, height }: { t: WidgetText; height: number }) {
  // A one-row widget only has room for the status and today's training.
  const roomy = height >= 100;
  return (
    <FlexWidget
      clickAction="OPEN_APP"
      accessibilityLabel={`PMC Training. ${t.title}. ${t.today}. ${t.checked}`}
      style={{ height: 'match_parent', width: 'match_parent', backgroundColor: t.bg, borderRadius: 20, paddingHorizontal: 16, paddingVertical: 8, justifyContent: 'center' }}
    >
      {roomy && <TextWidget text="PMC Training · BMX" maxLines={1} truncate="END" style={{ fontSize: 13, color: '#FFFFFF' }} />}
      <TextWidget text={t.title} maxLines={1} truncate="END" style={{ fontSize: roomy ? 22 : 18, fontWeight: 'bold', color: '#FFFFFF' }} />
      {!!t.today && <TextWidget text={t.today} maxLines={1} truncate="END" style={{ fontSize: 14, color: '#FFFFFF' }} />}
      {roomy && <TextWidget text={t.checked} maxLines={2} truncate="END" style={{ fontSize: 12, color: '#FFFFFF', marginTop: 4 }} />}
    </FlexWidget>
  );
}

async function fetchText(): Promise<WidgetText> {
  const groups = await savedGroups();
  try {
    return widgetText(await load(), groups, false);
  } catch {
    return widgetText(await cached(), groups, true);
  }
}

const draw = (t: WidgetText) => (info: WidgetInfo) => <StatusWidget t={t} height={info.height} />;

/** Redraws every placed widget from what the app just loaded. */
export async function redrawWidget(offline = false) {
  const t = widgetText(await cached(), await savedGroups(), offline);
  await requestWidgetUpdate({ widgetName: WIDGET, renderWidget: draw(t) });
}

/** Android calls this when the widget is placed, resized or due for its half-hourly refresh. */
export async function widgetTaskHandler({ widgetAction, widgetInfo, renderWidget }: WidgetTaskHandlerProps) {
  if (widgetAction === 'WIDGET_DELETED' || widgetAction === 'WIDGET_CLICK') return;
  renderWidget(draw(await fetchText())(widgetInfo));
}

/** The server sends a silent message on every status change, so the widget doesn't wait half an hour. */
export function startWidgetRefresh() {
  TaskManager.defineTask(REFRESH_TASK, async () => {
    await requestWidgetUpdate({ widgetName: WIDGET, renderWidget: draw(await fetchText()) });
  });
  Notifications.registerTaskAsync(REFRESH_TASK).catch((e) => console.warn('Widget refresh not registered', e));
}
