// Capacitor recreates android/ during CI. Apply these customisations after each sync.
import { copyFileSync, readFileSync, writeFileSync } from 'node:fs';

if (process.env.CAPACITOR_PLATFORM_NAME === 'android') {
  const main = 'android/app/src/main';
  const packageDir = main + '/java/com/bandquest/ielts';
  const activity = packageDir + '/MainActivity.java';
  const source = readFileSync(activity, 'utf8');
  const registered = 'registerPlugin(BackupPlugin.class);';
  if (!source.includes(registered)) {
    const updated = source.replace(/extends BridgeActivity\s*\{\s*\}/, `extends BridgeActivity {
    @Override
    protected void onCreate(android.os.Bundle state) {
        ${registered}
        super.onCreate(state);
    }
}`);
    if (updated === source) throw new Error('Register BackupPlugin in the custom MainActivity before syncing.');
    writeFileSync(activity, updated);
  }
  copyFileSync('native/BackupPlugin.java', packageDir + '/BackupPlugin.java');

  const styles = main + '/res/values/styles.xml';
  const theme = readFileSync(styles, 'utf8').replace(
    '<item name="android:background">@drawable/splash</item>',
    `<item name="windowSplashScreenBackground">#F3FAF9</item>
        <item name="windowSplashScreenAnimatedIcon">@mipmap/ic_launcher</item>
        <item name="postSplashScreenTheme">@style/AppTheme.NoActionBar</item>`
  );
  writeFileSync(styles, theme);
}
