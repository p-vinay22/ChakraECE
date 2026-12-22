package lab;

import android.content.*;
import android.graphics.*;
import android.media.*;
import android.os.Bundle;
import android.widget.*;
import java.io.*;

public class Main extends Lab {
  File result;
  String title, type;
  ImageView plot;
  AudioTrack player;
  Button playButton, saveButton;

  public void onCreate(Bundle b) {
    super.onCreate(b);
    screen(
        "01   •   AUDIO",
        "SonicVault",
        "Choose a document, photo or recording. Save the WAV unchanged to recover your file later.",
        0xff61edce);
    say("Compact • up to 128 MiB\nFour tones • up to 64 KiB");
    primary(
        "Choose file to encode",
        () -> {
          if (!busy) pick("*/*", 1, false);
        });
    action(
        "Restore a SonicVault WAV",
        () -> {
          if (!busy) pick("*/*", 2, false);
        });
    action(
        "Try a text message",
        () -> {
          if (busy) return;
          EditText e = new EditText(this);
          e.setHint("Type a message");
          e.setText("Hello from SonicVault!");
          new android.app.AlertDialog.Builder(this)
              .setTitle("Text to tones")
              .setView(e)
              .setPositiveButton(
                  "Encode",
                  (d, w) -> {
                    byte[] a =
                        e.getText().toString().getBytes(java.nio.charset.StandardCharsets.UTF_8);
                    convert(3, null, "message.txt", a);
                  })
              .setNegativeButton("Cancel", null)
              .show();
        });
    plot = new ImageView(this);
    plot.setBackground(box(0xff102039));
    add(plot, 104);
    plot.setVisibility(8);
    playButton =
        action(
            "Preview up to 3 seconds",
            () -> {
              try {
                play();
              } catch (Exception e) {
                say("Cannot play preview");
              }
            });
    saveButton =
        primary(
            "Save result",
            () -> {
              if (!busy && result != null)
                startActivityForResult(
                    new Intent(Intent.ACTION_CREATE_DOCUMENT)
                        .addCategory(Intent.CATEGORY_OPENABLE)
                        .setType(type)
                        .putExtra(Intent.EXTRA_TITLE, title),
                    9);
            });
    action(
        "Clear temporary result",
        () -> {
          if (!busy) {
            clear();
            say("Ready for a new file");
          }
        });
    clear();
    label(
        "Compact converts bytes directly into quiet samples. It can sound like static. Four tones"
            + " uses repetition to repair some errors. Both modes check integrity. Neither encrypts"
            + " your file. Keep volume low.",
        14,
        muted);
  }

  void clear() {
    stop();
    if (result != null) result.delete();
    result = null;
    plot.setVisibility(8);
    saveButton.setVisibility(8);
    playButton.setVisibility(8);
  }

  protected void onDestroy() {
    clear();
    super.onDestroy();
  }

  String size(long x) {
    return android.text.format.Formatter.formatFileSize(this, x);
  }

  void play() throws IOException {
    stop();
    if (result == null) return;
    byte[] buf = new byte[96000];
    int n = (int) Math.min(result.length() - 44, buf.length);
    try (RandomAccessFile f = new RandomAccessFile(result, "r")) {
      f.seek(44);
      f.readFully(buf, 0, n);
    }
    player =
        new AudioTrack.Builder()
            .setAudioFormat(
                new AudioFormat.Builder()
                    .setSampleRate(16000)
                    .setChannelMask(AudioFormat.CHANNEL_OUT_MONO)
                    .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
                    .build())
            .setTransferMode(AudioTrack.MODE_STATIC)
            .setBufferSizeInBytes(Math.max(8192, n))
            .build();
    player.setVolume(.25f);
    player.write(buf, 0, n);
    player.play();
  }

  void stop() {
    if (player != null) {
      player.release();
      player = null;
    }
  }

  protected void onPause() {
    stop();
    super.onPause();
  }

  protected void onActivityResult(int req, int code, Intent i) {
    super.onActivityResult(req, code, i);
    if (code != RESULT_OK || i == null) return;
    android.net.Uri u = i.getData();
    if (req == 9) {
      File f = result;
      if (f == null) {
        say("Choose the input again.");
        return;
      }
      job(
          () -> {
            try (InputStream in = new FileInputStream(f);
                OutputStream out = getContentResolver().openOutputStream(u, "wt")) {
              byte[] a = new byte[65536];
              int n;
              while ((n = in.read(a)) != -1) out.write(a, 0, n);
            }
            say("Saved • " + size(f.length()));
          });
      return;
    }
    if (req == 2) {
      convert(2, u, "", null);
      return;
    }
    String filename = "file.bin";
    long len = -1;
    try (android.database.Cursor c =
        getContentResolver().query(u, new String[] {"_display_name", "_size"}, null, null, null)) {
      if (c != null && c.moveToFirst()) {
        if (!c.isNull(0)) filename = c.getString(0);
        if (!c.isNull(1)) len = c.getLong(1);
      }
    } catch (Exception ignored) {
    }
    if (len > Compact.MAX) {
      say(size(len) + " exceeds 128 MiB. Choose a smaller file.");
      return;
    }
    final String fn = filename;
    String hint =
        len < 0
            ? "Size unknown"
            : size(len) + " input • about " + size(2 * len + 64) + " compact WAV";
    android.app.AlertDialog.Builder d =
        new android.app.AlertDialog.Builder(this)
            .setTitle(fn)
            .setMessage(
                hint
                    + "\n\n"
                    + "Compact works up to 128 MiB. Allow room for both a temporary WAV and the"
                    + " saved copy."
                    + (len > 65536
                        ? "\nFour tones unavailable above 64 KiB."
                        : "\nFour tones makes a WAV about 384× larger."))
            .setPositiveButton("Compact", (v, w) -> convert(1, u, fn, null))
            .setNegativeButton("Cancel", null);
    if (len <= 65536) d.setNeutralButton("Four tones", (v, w) -> convert(3, u, fn, null));
    d.show();
  }

  void convert(int mode, android.net.Uri u, String fn, byte[] message) {
    clear();
    job(
        () -> {
          File tmp = File.createTempFile("vault-", ".tmp", getCacheDir());
          String target = fn + ".wav";
          String detail = "Compact";
          boolean ok = false;
          try (BufferedInputStream in =
              new BufferedInputStream(
                  message != null
                      ? new ByteArrayInputStream(message)
                      : getContentResolver().openInputStream(u))) {
            if (mode == 1) Compact.pack(fn, in, tmp);
            else if (mode == 3) {
              byte[] a = limited(in, 65536);
              try (FileOutputStream out = new FileOutputStream(tmp)) {
                out.write(Modem.pack(fn, a));
              }
              detail = "Four tones";
            } else {
              in.mark(64);
              byte[] h = new byte[48];
              new DataInputStream(in).readFully(h);
              in.reset();
              try (FileOutputStream out = new FileOutputStream(tmp)) {
                if (h[44] == 0 && h[45] == 0) {
                  Modem m = new Modem();
                  out.write(m.unpack(limited(in, 26000000)));
                  target = "restored-" + m.name;
                  detail = "CRC passed • " + m.fixed + " corrections";
                } else {
                  target = "restored-" + Compact.unpack(in, out);
                  detail = "CRC passed • compact";
                }
              }
            }
            ok = true;
          } catch (EOFException e) {
            throw new IOException("Incomplete WAV. Select the original SonicVault file.");
          } finally {
            if (!ok) tmp.delete();
          }
          String finalTitle = target, info = detail;
          Bitmap chart = Bitmap.createBitmap(800, 200, Bitmap.Config.ARGB_8888);
          Canvas cv = new Canvas(chart);
          Paint p = new Paint();
          p.setColor(accent);
          if (mode != 2)
            try (RandomAccessFile f = new RandomAccessFile(tmp, "r")) {
              f.seek(44);
              for (int x = 0; x < 800 && f.getFilePointer() < f.length(); x++) {
                int y = Short.reverseBytes(f.readShort()) / 70;
                cv.drawLine(x, 100, x, 100 + y, p);
              }
            }
          runOnUiThread(
              () -> {
                if (isDestroyed()) {
                  tmp.delete();
                  return;
                }
                result = tmp;
                title = finalTitle;
                type = mode == 2 ? "application/octet-stream" : "audio/wav";
                saveButton.setText(mode == 2 ? "Save restored file" : "Save WAV");
                saveButton.setVisibility(0);
                if (mode != 2) {
                  plot.setImageBitmap(chart);
                  plot.setVisibility(0);
                  playButton.setVisibility(0);
                }
                say(info + " • " + size(tmp.length()) + "\n" + title);
              });
        });
  }

  byte[] limited(InputStream in, int limit) throws IOException {
    ByteArrayOutputStream buf = new ByteArrayOutputStream();
    byte[] a = new byte[8192];
    int n;
    while ((n = in.read(a)) != -1) {
      if (buf.size() + n > limit) throw new IOException("Use Compact mode for files over 64 KiB.");
      buf.write(a, 0, n);
    }
    return buf.toByteArray();
  }
}
