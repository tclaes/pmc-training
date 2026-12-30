import * as Notifications from 'expo-notifications';
import * as TaskManager from 'expo-task-manager';
import { FlexWidget, requestWidgetUpdate, TextWidget, type WidgetInfo, type WidgetTaskHandlerProps } from 'react-native-android-widget';
import { cached, load, savedGroups } from './api';
import { widgetText, type WidgetText } from './widgetText';

export const WIDGET = 'Status';
const REFRESH_TASK = 'refresh-widget';

const LIT = ['#E53935', '#FFB300', '#2DB24A'] as const;
const UNLIT = ['#3A4643', '#4B5A3C', '#2A5F45'] as const;
const INK = '#212529';

function Lights({ lamp, row, size, pad }: { lamp: WidgetText['lamp']; row: boolean; size: number; pad: number }) {
  return (
    <FlexWidget style={{ flexDirection: row ? 'row' : 'column', flexGap: 6, padding: pad, borderRadius: size / 2 + pad, backgroundColor: '#004F4A' }}>
      {LIT.map((lit, i) => <FlexWidget key={lit} style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: i === lamp ? lit : UNLIT[i] }} />)}
    </FlexWidget>
  );
}

/** Follows the traffic light card on the club site. */
function StatusWidget({ t, width, height }: { t: WidgetText; width: number; height: number }) {
  // One row high only has room for the status and today's training. Two columns wide only fits short lines.
  const tall = height >= 110;
  const wide = width >= 260;
  const roomy = width >= 305;
  return (
    <FlexWidget
      clickAction="OPEN_APP"
      accessibilityLabel={`BMX-training. ${t.title}. ${t.today}. ${t.checked}`}
      style={{ height: 'match_parent', width: 'match_parent', flexDirection: 'row', alignItems: 'center', backgroundColor: '#FFFFFF', borderRadius: 24, paddingHorizontal: tall && wide ? 18 : 12 }}
    >
      {(tall || wide) && <Lights lamp={t.lamp} row={!tall} size={tall ? (wide ? 34 : 24) : roomy ? 20 : 16} pad={tall ? 9 : 8} />}
      {!tall && !wide && t.lamp !== null && <FlexWidget style={{ width: 16, height: 16, borderRadius: 8, backgroundColor: LIT[t.lamp] }} />}
      <FlexWidget style={{ flex: 1, marginLeft: (tall && wide) || roomy ? 16 : 10 }}>
        {tall && wide && <TextWidget text="BMX TRAINING" maxLines={1} style={{ fontFamily: 'Inter_600SemiBold', fontSize: 12, letterSpacing: 0.7, color: '#5B6270' }} />}
        <TextWidget text={t.title} maxLines={tall ? 2 : 1} truncate="END" style={{ fontFamily: 'Inter_700Bold', fontSize: tall && roomy ? 22 : tall && wide ? 19 : 17, letterSpacing: -0.4, color: t.text }} />
        {!!t.today && <TextWidget text={t.today} maxLines={height >= 70 ? 2 : 1} truncate="END" style={{ fontFamily: 'Inter_500Medium', fontSize: tall && wide ? 14 : roomy ? 13 : 12, color: INK, marginTop: tall ? 4 : 0 }} />}
        {tall && <TextWidget text={t.checked} maxLines={2} truncate="END" style={{ fontFamily: 'Inter_400Regular', fontSize: 12, color: '#5B6270', marginTop: 3 }} />}
      </FlexWidget>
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

const draw = (t: WidgetText) => (info: WidgetInfo) => <StatusWidget t={t} width={info.width} height={info.height} />;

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
