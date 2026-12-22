# Chakra Mobile Lab

Three standalone Android 11+ experiments in Java. No backend, network permission, paid libraries or extra hardware. Version 0.2 uses test signing. Real phone validation is pending.

## SonicVault • file to audio and back

1. Choose Four tones for a small text file and play the preview at low volume. The plot shows the first 200 tone groups.
2. Save the WAV. Restore from that WAV, check the CRC message, then save the recovered copy.
3. Compare the restored contents with the original. Keep the original file until verified.

Compact mode streams up to 128 MiB of input through a temporary cache file. Each signed byte becomes a 16-bit PCM sample scaled by 32. The file contains a version tag, name length, UTF-8 name, original bytes and CRC-32. It sounds noise-like. Allow about four times the input size in free space for temporary and saved copies. This mode detects corruption without correcting it. A text demo and waveform preview are also available.

In Four tones mode each byte becomes four 2-bit symbols. A symbol selects a 1, 2, 3 or 4 kHz sine for 16 samples at 16 kHz, repeated three times. The receiver correlates each block against four templates and votes. CRC-32 checks the header, name and data. This format provides no secrecy. The WAV must remain sample-aligned. Microphone recordings, transcoding and trimmed audio are unsupported. Maximum input 65,536 bytes. A 1 KiB payload alone produces 12.288 s of audio.

## DeadZone • map radio readings

Use Check signal here for an instant snapshot without adding a point. Start recording a walk outdoors with precise location enabled. Walk with the app visible, then pause and export. The chart shows saved samples in order. Tap a bar for details. Switch to route view for a geographic plot. North is up and the plot fits the saved points. Compare routes using the CSV. Opening a point in a maps app shares its coordinates with that app. The app reads the default phone subscription's available signal snapshot on GPS updates, requesting a four-second interval. It prefers valid NR readings over LTE. The reported technology can differ from the status bar. Timing and availability depend on the device. Grey points use a zero sentinel in the dbm column. Exclude these from signal averages. Colours are experimental thresholds, not a carrier service rating.

Survey data is local and limited to 5,000 points. Clear history after export if desired. CSV files contain coordinates, timestamps and operator codes. Avoid publishing personal routes. The plot has no street tiles or interpolation. Background recording is disabled.

## PixelForge • image stacking

For one photo, choose Vivid or Monochrome and move the comparison slider. The left side shows the first image and the right shows edits. Export always saves the edited frame in JPEG or PNG. Exposure, warmth, tint, contrast and saturation update the preview.

For stacks, take multiple pictures from a steady support using Open camera. Original shots remain in the gallery. Select two to six photos together. Choose a mode, process, adjust exposure and warmth, compare with the first image, then export the JPEG. Single photos support tone adjustments.

- Average reduces independent noise across static scenes.
- Exposure blend weights middle luminance more than black or white. Use different exposures.
- Lighten and Darken select the brightest or darkest pixel by luminance.
- Focus blend weights local detail using a squared Laplacian. Use different focus distances.

Uses decoded RGB, capped at a 1,600 pixel long edge. No alignment or motion compensation. Misregistration produces ghosting. Camera controls depend on the external camera app. No RAW capture or automatic bracketing.

## Build and verify

On Linux with JDK 21, zip, Android platform 35 and build tools 35.0.0 installed, set ANDROID_HOME and run `bash MobileLab/build.sh` from the project root. The script runs JVM assertions, compiles each application, aligns, signs and verifies all three APKs. Build output lives in MobileLab/out. Keep the local test key private and outside version control. Fresh CI builds use temporary keys, so export data before uninstalling a differently signed build.

On GitHub from a phone, open Actions → Mobile Lab APKs → successful run → Android-Lab. Extract the ZIP and open the desired APK. Install only builds you trust.

The JVM tests cover boundary-size file round trips, one bad repetition, failed recovery, invalid signal rejection, colour boundaries, geographic projection and synthetic pixel blends. Hardware checks still needed include document picker round trips, GPS accuracy, cellular availability, camera capture, memory use and gallery export.
