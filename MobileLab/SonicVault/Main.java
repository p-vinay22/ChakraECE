package lab;

import android.content.*;
import android.graphics.*;
import android.media.*;
import android.os.Bundle;
import android.widget.*;
import java.io.*;

public class Main extends Lab {
  byte[] result;
  String title, type;
  ImageView plot;
  AudioTrack player;

  public void onCreate(Bundle b) {
    super.onCreate(b);
    screen(
        "01   •   AUDIO",
        "SonicVault",
        "Turn up to 64 KiB into four audio tones. Restore the original file from the unchanged"
            + " WAV.",
        0xff61edce);
    say("16 kHz   /   4-FSK   /   CRC-32");
    plot = new ImageView(this);
    plot.setBackground(box(0xff102039));
    add(plot, 124);
    primary("Encode a file", () -> pick("*/*", 1, false));
    action("Restore from WAV", () -> pick("*/*", 2, false));
    action("Play first 3 seconds", this::play);
    action(
        "Save result",
        () -> {
          if (result != null && !busy) save(result, type, title);
          else say("Encode or restore first.");
        });
    label(
        "Tone bands • 1 to 4 kHz, low to high. Start at low volume. Each byte becomes 384 audio"
            + " bytes. No encryption or microphone decoding.",
        14,
        muted);
  }

  void play() {
    if (result == null || !"audio/wav".equals(type)) {
      say("Encode a file first.");
      return;
    }
    stop();
    int size = Math.min(result.length - 44, 96000);
    player =
        new AudioTrack.Builder()
            .setAudioFormat(
                new AudioFormat.Builder()
                    .setSampleRate(16000)
                    .setChannelMask(AudioFormat.CHANNEL_OUT_MONO)
                    .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
                    .build())
            .setTransferMode(AudioTrack.MODE_STATIC)
            .setBufferSizeInBytes(Math.max(8192, size))
            .build();
    player.setVolume(.24f);
    player.write(result, 44, size);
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
    if (req == 99 || code != RESULT_OK) return;
    result = null;
    plot.setImageDrawable(null);
    job(
        () -> {
          int cap = req == 1 ? 65536 : 26000000;
          ByteArrayOutputStream buf = new ByteArrayOutputStream();
          try (InputStream in = getContentResolver().openInputStream(i.getData())) {
            byte[] block = new byte[8192];
            int n;
            while ((n = in.read(block)) > 0) {
              if (buf.size() + n > cap) throw new IOException("File too large");
              buf.write(block, 0, n);
            }
          }
          Modem m = new Modem();
          byte[] a = buf.toByteArray();
          String name = "file.bin";
          if (req == 1)
            try (android.database.Cursor c =
                getContentResolver()
                    .query(i.getData(), new String[] {"_display_name"}, null, null, null)) {
              if (c != null && c.moveToFirst()) name = c.getString(0);
            }
          byte[] data = req == 1 ? Modem.pack(name, a) : m.unpack(a);
          Bitmap chart = Bitmap.createBitmap(800, 200, Bitmap.Config.ARGB_8888);
          Canvas cv = new Canvas(chart);
          Paint pen = new Paint();
          pen.setColor(accent);
          byte[] w = req == 1 ? data : a;
          for (int x = 0; x < 200 && 44 + x * 96 < w.length; x++) {
            int k = 0;
            for (int j = 1; j < 16; j++)
              if (w[45 + x * 96 + 2 * j] < 0 && w[43 + x * 96 + 2 * j] >= 0) k++;
            cv.drawRect(x * 4, 202 - k * 50, x * 4 + 3, 247 - k * 50, pen);
          }
          runOnUiThread(
              () -> {
                plot.setImageBitmap(chart);
                result = data;
                title = req == 1 ? "vault.wav" : "restored-" + m.name;
                type = req == 1 ? "audio/wav" : "application/octet-stream";
                say(
                    title
                        + "  •  "
                        + data.length
                        + " bytes\n"
                        + (req == 1
                            ? "Duration • " + (data.length - 44) / 32000.0 + " s"
                            : "CRC passed • " + m.fixed + " corrected symbols"));
              });
        });
  }
}
