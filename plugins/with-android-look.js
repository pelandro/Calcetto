/**
 * Cio' che Android non prende dalle schermate di React Native, scritto nel progetto nativo a ogni "expo prebuild":
 *  * le icone della barra in basso, disegni vettoriali (gli stessi di lucide, licenza ISC): pesano pochi byte
 *    e non servono librerie di icone con un intero carattere dentro;
 *  * i colori di sistema: finestre di conferma, data e ora in granata e oro invece del verde acqua di partenza,
 *    e il fondo scuro mentre l'app si apre di notte;
 *  * via dall'APK le risorse che nessuno usa.
 */
const fs = require('node:fs');
const path = require('node:path');
const { AndroidConfig, withAndroidColors, withAndroidColorsNight, withAndroidStyles, withDangerousMod, withGradleProperties } = require('expo/config-plugins');

const circle = (cx, cy, r) => `M${cx - r},${cy}a${r},${r} 0 1,0 ${2 * r},0a${r},${r} 0 1,0 ${-2 * r},0`;
const square = (x, y, s, r) => `M${x + r},${y}h${s - 2 * r}a${r},${r} 0 0 1 ${r},${r}v${s - 2 * r}a${r},${r} 0 0 1 ${-r},${r}h${2 * r - s}a${r},${r} 0 0 1 ${-r},${-r}v${2 * r - s}a${r},${r} 0 0 1 ${r},${-r}z`;

const ICONS = {
  tab_home: ['M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8', 'M3 10a2 2 0 0 1 .709-1.528l7-6a2 2 0 0 1 2.582 0l7 6A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z'],
  tab_matches: ['M8 2v3', 'M16 2v3', square(3, 3, 18, 2), 'M3 9h18', 'M8 13h.01', 'M12 13h.01', 'M16 13h.01', 'M8 17h.01', 'M12 17h.01', 'M16 17h.01'],
  tab_rankings: ['M10 14.66V17a1 1 0 0 1-1 1 2 2 0 0 0-2 2v2', 'M14 14.66V17a1 1 0 0 0 1 1 2 2 0 0 1 2 2v2', 'M17.916 10H19.5A2.5 2.5 0 0 0 22 7.5V5a1 1 0 0 0-1-1h-3', 'M4 22h16', 'M6 9a6 6 0 0 0 12 0V3a1 1 0 0 0-1-1H7a1 1 0 0 0-1 1z', 'M6.084 10H4.5A2.5 2.5 0 0 1 2 7.5V5a1 1 0 0 1 1-1h3'],
  tab_players: ['M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2', 'M16 3.128a4 4 0 0 1 0 7.744', 'M22 21v-2a4 4 0 0 0-3-3.87', circle(9, 7, 4)],
  tab_me: ['M17.925 20.056a6 6 0 0 0-11.851.001', circle(12, 11, 4), circle(12, 12, 10)],
};

const vector = (paths) => `<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="24dp" android:height="24dp" android:viewportWidth="24" android:viewportHeight="24">
${paths.map((d) => `  <path android:pathData="${d}" android:strokeColor="#FF000000" android:strokeWidth="2"
      android:strokeLineCap="round" android:strokeLineJoin="round" android:fillColor="#00000000" />`).join('\n')}
</vector>
`;

const withTabIcons = (config) => withDangerousMod(config, ['android', (cfg) => {
  const res = path.join(cfg.modRequest.platformProjectRoot, 'app/src/main/res');
  for (const dir of ['color', 'drawable', 'raw']) fs.mkdirSync(path.join(res, dir), { recursive: true });
  // in cima a data e ora la parte scelta e' bianca piena, l'altra un po' piu' tenue
  fs.writeFileSync(path.join(res, 'color', 'picker_header_text.xml'), `<selector xmlns:android="http://schemas.android.com/apk/res/android">
  <item android:state_activated="true" android:color="#FFFFFFFF" />
  <item android:color="#CCFFFFFF" />
</selector>
`);
  for (const [name, paths] of Object.entries(ICONS)) fs.writeFileSync(path.join(res, 'drawable', `${name}.xml`), vector(paths));
  // sono cercate per nome: chi toglie le risorse non usate non le vedrebbe e le butterebbe.
  // Il file non puo' chiamarsi keep.xml: quello lo scrive gia' Expo per le immagini dell'app.
  fs.writeFileSync(path.join(res, 'raw', 'keep_tabs.xml'), `<resources xmlns:tools="http://schemas.android.com/tools" tools:keep="@drawable/tab_*" />\n`);
  return cfg;
}]);

const MAROON = '#7E1518';
/** Di giorno tutto granata. Di notte il testo dei tasti e' oro, che sul fondo scuro si legge; cerchi e intestazioni restano granata. */
const COLORS = {
  light: { colorAccent: MAROON, colorPrimary: MAROON, pickerFill: MAROON, pickerFace: '#EEE9E2', activityBackground: '#F4F1EC' },
  night: { colorAccent: '#E9B666', colorPrimary: '#A5272D', pickerFill: '#A5272D', pickerFace: '#2E2A28', activityBackground: '#100D0C' },
};

const paint = (colors, values) => Object.entries(values).reduce((all, [name, value]) => AndroidConfig.Colors.assignColorValue(all, { name, value }), colors);

const withColors = (config) => withAndroidColorsNight(withAndroidColors(config, (cfg) => {
  cfg.modResults = paint(cfg.modResults, COLORS.light);
  return cfg;
}), (cfg) => {
  cfg.modResults = paint(cfg.modResults, COLORS.night);
  return cfg;
});

/**
 * Le finestre di data e ora hanno un tema loro, figlio di quello dell'app. La finestra e' larga quanto il suo
 * contenuto (di suo resterebbe una striscia bianca accanto all'intestazione) e il testo sul granata e' bianco:
 * il colore si prende da "header...TextAppearance", l'unica strada pubblica.
 */
const fit = { 'android:windowMinWidthMajor': '0dp', 'android:windowMinWidthMinor': '0dp' };
const STYLES = [
  ['ClubPickerHeader', 'android:TextAppearance.Material', { 'android:textColor': '@color/picker_header_text' }],
  ['ClubDatePickerDialog', 'Theme.AppCompat.DayNight.Dialog.Alert', { colorAccent: '@color/colorAccent', colorControlActivated: '@color/pickerFill', 'android:datePickerStyle': '@style/ClubDatePicker', ...fit }],
  ['ClubDatePicker', 'android:Widget.Material.DatePicker', { 'android:headerBackground': '@color/pickerFill', 'android:headerMonthTextAppearance': '@style/ClubPickerHeader' }],
  ['ClubTimePickerDialog', 'Theme.AppCompat.DayNight.Dialog.Alert', { colorAccent: '@color/colorAccent', colorControlActivated: '@color/pickerFill', 'android:timePickerStyle': '@style/ClubTimePicker', ...fit }],
  ['ClubTimePicker', 'android:Widget.Material.TimePicker', { 'android:headerBackground': '@color/pickerFill', 'android:numbersSelectorColor': '@color/pickerFill', 'android:numbersBackgroundColor': '@color/pickerFace', 'android:headerTimeTextAppearance': '@style/ClubPickerHeader' }],
];

const withStyles = (config) => withAndroidStyles(config, (cfg) => {
  const { assignStylesValue, getAppThemeGroup } = AndroidConfig.Styles;
  const set = (parent, name, value) => { cfg.modResults = assignStylesValue(cfg.modResults, { add: true, parent, name, value }); };
  for (const [name, parent, items] of STYLES) for (const [item, value] of Object.entries(items)) set({ name, parent }, item, value);
  set(getAppThemeGroup(), 'colorAccent', '@color/colorAccent');
  set(getAppThemeGroup(), 'android:datePickerDialogTheme', '@style/ClubDatePickerDialog');
  set(getAppThemeGroup(), 'android:timePickerDialogTheme', '@style/ClubTimePickerDialog');
  return cfg;
});

const withShrink = (config) => withGradleProperties(config, (cfg) => {
  const key = 'android.enableShrinkResourcesInReleaseBuilds';
  cfg.modResults = [...cfg.modResults.filter((i) => i.type !== 'property' || i.key !== key), { type: 'property', key, value: 'true' }];
  return cfg;
});

module.exports = (config) => withShrink(withStyles(withColors(withTabIcons(config))));
