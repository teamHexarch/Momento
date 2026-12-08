// The release build's code shrinker (R8) removes the constructor of Room's generated databases, which are created
// by reflection. WorkManager (used by expo-background-task) has one, so the app crashed as soon as it opened:
// NoSuchMethodException: androidx.work.impl.WorkDatabase_Impl.<init>
const fs = require('node:fs');
const path = require('node:path');
const { withDangerousMod } = require('expo/config-plugins');

const RULE = '-keep class * extends androidx.room.RoomDatabase { <init>(); }';

module.exports = (config) =>
  withDangerousMod(config, [
    'android',
    (cfg) => {
      const file = path.join(cfg.modRequest.platformProjectRoot, 'app', 'proguard-rules.pro');
      const rules = fs.readFileSync(file, 'utf8');
      if (!rules.includes(RULE)) fs.writeFileSync(file, `${rules.trimEnd()}\n\n${RULE}\n`);
      return cfg;
    },
  ]);
